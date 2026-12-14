create table public.taazivo_team_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 100),
  employee_code text not null unique check (employee_code ~ '^[A-Za-z0-9_-]{1,32}$'),
  phone text check (phone is null or phone ~ '^\+?[0-9]{10,14}$'),
  role text not null check (role in (
    'website_manager', 'product_manager', 'order_manager', 'procurement_manager',
    'packing_staff', 'delivery_agent', 'support_executive'
  )),
  active boolean not null,
  updated_at timestamptz not null default now()
);

alter table public.taazivo_team_profiles enable row level security;
revoke all on public.taazivo_team_profiles from public, anon, authenticated;

create function public.taazivo_team_directory()
returns table(user_id uuid, email text, display_name text, employee_code text, phone text, role text, active boolean, updated_at timestamptz)
language plpgsql security definer stable set search_path = '' as $$
begin
  if not exists (select 1 from public.taazivo_staff_roles r where r.user_id = auth.uid() and r.role = 'super_admin') then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, coalesce(p.display_name, nullif(u.raw_user_meta_data->>'display_name', ''), split_part(u.email, '@', 1)),
      p.employee_code, p.phone, coalesce(r.role, p.role), r.user_id is not null, coalesce(p.updated_at, r.created_at)
    from auth.users u
    left join public.taazivo_team_profiles p on p.user_id = u.id
    left join public.taazivo_staff_roles r on r.user_id = u.id
    where p.user_id is not null or r.user_id is not null
    order by (r.role = 'super_admin') desc nulls last, u.email;
end;
$$;

create function public.taazivo_save_team_member(member jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  previous_role text;
  submitted_role text := member->>'role';
  enabled boolean := (member->>'active')::boolean;
begin
  if not exists (select 1 from public.taazivo_staff_roles r where r.user_id = auth.uid() and r.role = 'super_admin') then
    raise exception 'Owner access required' using errcode = '42501';
  end if;

  select u.id into target from auth.users u
  where lower(u.email) = lower(trim(member->>'email')) and u.email_confirmed_at is not null
  for update;
  if target is null then
    raise exception 'The employee needs a confirmed Taazivo account before access can be assigned' using errcode = '22023';
  end if;

  select r.role into previous_role from public.taazivo_staff_roles r where r.user_id = target for update;
  if target = auth.uid() or previous_role = 'super_admin' or submitted_role = 'super_admin' then
    raise exception 'Owner accounts cannot be changed from Team' using errcode = '42501';
  end if;
  if enabled is null or submitted_role not in ('website_manager','product_manager','order_manager',
    'procurement_manager','packing_staff','delivery_agent','support_executive') then
    raise exception 'Select a staff role and account status' using errcode = '22023';
  end if;

  insert into public.taazivo_team_profiles(user_id, display_name, employee_code, phone, role, active)
  values (target, trim(member->>'display_name'), upper(trim(member->>'employee_code')), nullif(trim(member->>'phone'), ''), submitted_role, enabled)
  on conflict (user_id) do update set display_name = excluded.display_name, employee_code = excluded.employee_code,
    phone = excluded.phone, role = excluded.role, active = excluded.active, updated_at = now();

  if enabled then
    insert into public.taazivo_staff_roles(user_id, role)
    values (target, submitted_role) on conflict (user_id) do update set role = excluded.role;
  else
    delete from public.taazivo_staff_roles r where r.user_id = target;
  end if;
  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
  values (auth.uid(), 'team_member_saved', jsonb_build_object('user_id',target,'role',previous_role),
    jsonb_build_object('user_id',target,'role',submitted_role,'active',enabled));
end;
$$;

revoke all on function public.taazivo_team_directory(), public.taazivo_save_team_member(jsonb) from public, anon;
grant execute on function public.taazivo_team_directory(), public.taazivo_save_team_member(jsonb) to authenticated;
