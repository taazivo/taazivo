begin;

create table public.taazivo_staff_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in (
    'super_admin', 'website_manager', 'product_manager', 'order_manager',
    'procurement_manager', 'packing_staff', 'delivery_agent', 'support_executive'
  )),
  created_at timestamptz not null default now()
);

create table public.taazivo_business_settings (
  singleton boolean primary key default true check (singleton),
  order_cutoff time(0) without time zone not null default '22:00'
    check (order_cutoff < '24:00' and extract(second from order_cutoff) = 0),
  timezone text not null default 'Asia/Kolkata' check (timezone = 'Asia/Kolkata'),
  version integer not null default 1 check (version > 0),
  updated_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.taazivo_business_settings(singleton) values (true);

create table public.taazivo_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  previous_value jsonb not null,
  new_value jsonb not null,
  created_at timestamptz not null default now()
);
create index taazivo_admin_audit_recent_idx on public.taazivo_admin_audit (created_at desc, id desc);

alter table public.taazivo_staff_roles enable row level security;
alter table public.taazivo_business_settings enable row level security;
alter table public.taazivo_admin_audit enable row level security;

revoke all on public.taazivo_staff_roles, public.taazivo_business_settings, public.taazivo_admin_audit
  from public, anon, authenticated;
grant select on public.taazivo_staff_roles, public.taazivo_business_settings, public.taazivo_admin_audit to authenticated;

create policy taazivo_read_own_staff_role on public.taazivo_staff_roles
  for select to authenticated using (user_id = (select auth.uid()));

create policy taazivo_staff_read_settings on public.taazivo_business_settings
  for select to authenticated using (exists (
    select 1 from public.taazivo_staff_roles where user_id = (select auth.uid())
  ));

create policy taazivo_super_admin_read_audit on public.taazivo_admin_audit
  for select to authenticated using (exists (
    select 1 from public.taazivo_staff_roles where user_id = (select auth.uid()) and role = 'super_admin'
  ));

create function public.taazivo_update_cutoff(p_cutoff time without time zone, p_version integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  previous public.taazivo_business_settings%rowtype;
begin
  if not exists (
    select 1 from public.taazivo_staff_roles where user_id = actor and role = 'super_admin'
  ) then
    raise exception 'Business settings require Super Admin access' using errcode = '42501';
  end if;

  if p_cutoff is null or p_cutoff = '24:00' or extract(second from p_cutoff) <> 0 then
    raise exception 'Cutoff must use minutes within the day' using errcode = '22023';
  end if;

  select * into strict previous from public.taazivo_business_settings where singleton for update;
  if p_version is distinct from previous.version then
    raise exception 'The settings have changed. Reload and try again.' using errcode = '40001';
  end if;
  if previous.order_cutoff = p_cutoff then return; end if;

  update public.taazivo_business_settings set order_cutoff = p_cutoff,
    version = previous.version + 1, updated_at = now(), updated_by = actor
    where singleton;

  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
    values (actor, 'order_cutoff_updated', jsonb_build_object('order_cutoff', previous.order_cutoff),
      jsonb_build_object('order_cutoff', p_cutoff));
end;
$$;

create function public.taazivo_catalog_overview()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  business_date date := (now() at time zone 'Asia/Kolkata')::date;
  totals jsonb;
begin
  if not exists (
    select 1 from public.taazivo_staff_roles
    where user_id = (select auth.uid()) and role in ('super_admin', 'product_manager')
  ) then
    raise exception 'Catalog overview requires catalog access' using errcode = '42501';
  end if;

  with active_products as (
    select p.id from public.products p
    join public.categories c on c.id = p.category_id
    where p.is_active and not p.is_demo and c.is_active and not c.is_demo
  ), price_status as (
    select pp.effective_on, pp.updated_at
    from public.product_variants v join active_products p on p.id = v.product_id
    left join public.product_prices pp on pp.product_variant_id = v.id and pp.effective_on <= business_date
    where v.is_active and not v.is_demo
  )
  select jsonb_build_object(
    'active_products', (select count(*) from active_products),
    'active_categories', (select count(*) from public.categories where is_active and not is_demo),
    'active_variants', count(*),
    'priced_variants', count(effective_on),
    'variants_due', count(*) filter (where effective_on is null or effective_on < business_date),
    'last_price_update', max(updated_at)
  ) into totals
  from price_status;
  return totals;
end;
$$;

revoke execute on function public.taazivo_update_cutoff(time without time zone, integer),
  public.taazivo_catalog_overview() from public, anon, authenticated;
grant execute on function public.taazivo_update_cutoff(time without time zone, integer),
  public.taazivo_catalog_overview() to authenticated;

commit;
