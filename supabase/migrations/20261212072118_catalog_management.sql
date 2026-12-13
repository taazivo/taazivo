begin;

alter table public.categories
  add column parent_id uuid references public.categories(id),
  add column desktop_banner text,
  add column mobile_banner text,
  add column seo_title text,
  add column meta_description text;

alter table public.products
  add column aliases text not null default '',
  add column featured boolean not null default false,
  add column seo_title text,
  add column meta_description text;

alter table public.product_variants
  add column stock integer check (stock >= 0),
  add column minimum_order integer not null default 1 check (minimum_order > 0),
  add column maximum_order integer not null default 99 check (maximum_order >= minimum_order and maximum_order <= 9999);

create table public.taazivo_product_categories (
  product_id uuid not null references public.products(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  primary key (product_id, category_id)
);
create index taazivo_product_categories_category_idx on public.taazivo_product_categories(category_id);

create table public.taazivo_variant_costs (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  cost_paise integer not null check (cost_paise >= 0)
);

create table public.taazivo_price_drafts (
  effective_on date primary key,
  version integer not null default 0,
  entries jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create function public.taazivo_can_manage_catalog()
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.taazivo_staff_roles
    where user_id = (select auth.uid()) and role in ('super_admin','product_manager')
  );
$$;
revoke all on function public.taazivo_can_manage_catalog() from public, anon, authenticated;
grant execute on function public.taazivo_can_manage_catalog() to authenticated;

alter table public.taazivo_product_categories enable row level security;
alter table public.taazivo_variant_costs enable row level security;
alter table public.taazivo_price_drafts enable row level security;
revoke all on public.taazivo_product_categories, public.taazivo_variant_costs, public.taazivo_price_drafts from public, anon, authenticated;
grant select on public.taazivo_product_categories to anon, authenticated;
grant select on public.taazivo_variant_costs, public.taazivo_price_drafts to authenticated;
create policy taazivo_public_category_links on public.taazivo_product_categories for select to anon, authenticated using (
  exists (select 1 from public.products p where p.id = product_id and p.is_active and not p.is_demo)
  and exists (select 1 from public.categories c where c.id = category_id and c.is_active and not c.is_demo)
);
create policy taazivo_staff_variant_costs on public.taazivo_variant_costs for select to authenticated
  using ((select public.taazivo_can_manage_catalog()));
create policy taazivo_staff_price_drafts on public.taazivo_price_drafts for select to authenticated
  using ((select public.taazivo_can_manage_catalog()));

create policy taazivo_staff_categories on public.categories for select to authenticated using ((select public.taazivo_can_manage_catalog()));
create policy taazivo_staff_products on public.products for select to authenticated using ((select public.taazivo_can_manage_catalog()));
create policy taazivo_staff_product_images on public.product_images for select to authenticated using ((select public.taazivo_can_manage_catalog()));
create policy taazivo_staff_variants on public.product_variants for select to authenticated using ((select public.taazivo_can_manage_catalog()));
create policy taazivo_staff_prices on public.product_prices for select to authenticated using ((select public.taazivo_can_manage_catalog()));
create policy taazivo_staff_history on public.price_history for select to authenticated using ((select public.taazivo_can_manage_catalog()));
create policy taazivo_catalog_read_pricing_audit on public.taazivo_admin_audit
  for select to authenticated using ((select public.taazivo_can_manage_catalog()) and action in ('prices_published','prices_scheduled'));
create policy taazivo_staff_category_links on public.taazivo_product_categories for select to authenticated using ((select public.taazivo_can_manage_catalog()));

drop policy "Public can read price history for active variants" on public.price_history;
create policy "Public can read price history for active variants" on public.price_history
  for select to anon, authenticated using (
    effective_on <= (now() at time zone 'Asia/Kolkata')::date
    and exists (
      select 1 from public.product_variants v join public.products p on p.id=v.product_id
      where v.id=product_variant_id and v.is_active and not v.is_demo and p.is_active and not p.is_demo
    )
  );

-- Published future dates become visible at midnight IST. The legacy current
-- rows remain a baseline for prices imported before daily publishing existed.
create view public.taazivo_effective_prices with (security_invoker = true) as
select v.id as product_variant_id, latest.price_paise,
       coalesce(previous.price_paise, latest.baseline_previous) as previous_price_paise,
       previous.effective_on as previous_effective_on,
       latest.effective_on, latest.updated_at
from public.product_variants v
left join public.product_prices base on base.product_variant_id = v.id
cross join lateral (
  select t.* from (
    select h.price_paise, h.effective_on, h.created_at as updated_at, case when h.effective_on=base.effective_on and h.price_paise=base.price_paise then base.previous_price_paise end as baseline_previous, 0 as priority
    from public.price_history h where h.product_variant_id = v.id
    union all
    select base.price_paise, base.effective_on, base.updated_at, base.previous_price_paise, 1
    where base.product_variant_id is not null
  ) t
  where t.effective_on <= (now() at time zone 'Asia/Kolkata')::date
  order by t.effective_on desc, t.priority limit 1
) latest
left join lateral (
  select t.* from (
    select h.price_paise, h.effective_on, 0 as priority
    from public.price_history h where h.product_variant_id = v.id
    union all
    select base.price_paise, base.effective_on, 1 where base.product_variant_id is not null
  ) t
  where t.effective_on < latest.effective_on
  order by t.effective_on desc, t.priority limit 1
) previous on true;
grant select on public.taazivo_effective_prices to anon, authenticated;

create function public.taazivo_save_category(entry jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target uuid := nullif(entry->>'id','')::uuid;
  parent uuid := nullif(entry->>'parent_id','')::uuid;
  saved uuid;
  old_row jsonb;
begin
  if not public.taazivo_can_manage_catalog() then raise exception 'Catalog access required' using errcode='42501'; end if;
  if coalesce(entry->>'slug','') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(entry->>'slug') > 80
     or coalesce(char_length(trim(entry->>'name')),0) not between 1 and 120 then
    raise exception 'Enter a category name and a valid slug' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(184237, 1);
  if parent is not null and (not exists (select 1 from public.categories where id=parent and not is_demo)
    or exists (with recursive ancestors as (
      select id,parent_id from public.categories where id=parent
      union all select c.id,c.parent_id from public.categories c join ancestors a on a.parent_id=c.id
    ) select 1 from ancestors where id=target)) then
    raise exception 'Choose a valid parent category' using errcode='22023';
  end if;
  if target is not null then
    select to_jsonb(c) into old_row from public.categories c where c.id=target and not c.is_demo for update;
    if old_row is null then raise exception 'Category unavailable' using errcode='22023'; end if;
  end if;
  insert into public.categories (id, slug, name, description, image_url, desktop_banner, mobile_banner, seo_title, meta_description, parent_id, sort_order, is_active)
  values (coalesce(target,gen_random_uuid()), entry->>'slug', trim(entry->>'name'), nullif(entry->>'description',''),
    nullif(entry->>'image_url',''), nullif(entry->>'desktop_banner',''), nullif(entry->>'mobile_banner',''),
    nullif(entry->>'seo_title',''), nullif(entry->>'meta_description',''), parent,
    coalesce((entry->>'sort_order')::integer,0), coalesce((entry->>'is_active')::boolean,false))
  on conflict (id) do update set slug=excluded.slug, name=excluded.name, description=excluded.description,
    image_url=excluded.image_url, desktop_banner=excluded.desktop_banner, mobile_banner=excluded.mobile_banner,
    seo_title=excluded.seo_title, meta_description=excluded.meta_description, parent_id=excluded.parent_id,
    sort_order=excluded.sort_order, is_active=excluded.is_active, updated_at=now()
  returning id into saved;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
  select auth.uid(),'category_saved',coalesce(old_row,'{}'),to_jsonb(c) from public.categories c where c.id=saved;
  return saved;
end;
$$;

create function public.taazivo_save_products(entries jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  entry jsonb;
  pack jsonb;
  target uuid;
  saved uuid;
  pack_id uuid;
  image record;
  old_row jsonb;
  availability_only boolean;
begin
  if not public.taazivo_can_manage_catalog() then raise exception 'Catalog access required' using errcode='42501'; end if;
  if jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) not between 1 and 250 then
    raise exception 'Submit between 1 and 250 products' using errcode='22023';
  end if;
  for entry in select value from jsonb_array_elements(entries) order by value->>'slug' loop
    target := nullif(entry->>'id','')::uuid;
    availability_only := coalesce((entry->>'availability_only')::boolean,false);
    old_row := null;
    if target is not null or coalesce((entry->>'by_slug')::boolean,false) then
      select to_jsonb(p) into old_row from public.products p where not p.is_demo and
        (p.id=target or (target is null and p.slug=entry->>'slug')) for update;
      if target is not null and old_row is null then raise exception 'Product unavailable' using errcode='22023'; end if;
      target := (old_row->>'id')::uuid;
    end if;
    if availability_only then
      if target is null then raise exception 'Product unavailable' using errcode='22023'; end if;
      update public.products set is_active=(entry->>'is_active')::boolean, updated_at=now() where id=target;
      saved := target;
    else
      if coalesce(entry->>'slug','') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(entry->>'slug') > 80
         or coalesce(char_length(trim(entry->>'name')),0) not between 1 and 120
         or not exists (select 1 from public.categories c where c.id=(entry->>'category_id')::uuid and not c.is_demo) then
        raise exception 'Enter a name, slug and valid category' using errcode='22023';
      end if;
      insert into public.products(id,slug,name,display_name,hindi_name,aliases,category_id,subcategory,description,
        is_seasonal,featured,is_active,popular_rank,seo_title,meta_description)
      values (coalesce(target,gen_random_uuid()),entry->>'slug',trim(entry->>'name'),nullif(entry->>'display_name',''),
        nullif(entry->>'hindi_name',''),coalesce(entry->>'aliases',''),(entry->>'category_id')::uuid,nullif(entry->>'subcategory',''),
        nullif(entry->>'description',''),coalesce((entry->>'is_seasonal')::boolean,false),coalesce((entry->>'featured')::boolean,false),
        coalesce((entry->>'is_active')::boolean,false),coalesce((entry->>'popular_rank')::integer,99),
        nullif(entry->>'seo_title',''),nullif(entry->>'meta_description',''))
      on conflict (id) do update set slug=excluded.slug,name=excluded.name,display_name=excluded.display_name,
        hindi_name=excluded.hindi_name,aliases=excluded.aliases,category_id=excluded.category_id,
        subcategory=excluded.subcategory,description=excluded.description,is_seasonal=excluded.is_seasonal,
        featured=excluded.featured,is_active=excluded.is_active,popular_rank=excluded.popular_rank,
        seo_title=excluded.seo_title,meta_description=excluded.meta_description,updated_at=now()
      returning id into saved;
      if entry ? 'additional_categories' then
        delete from public.taazivo_product_categories where product_id=saved;
        insert into public.taazivo_product_categories(product_id,category_id)
        select saved,c.id from public.categories c join jsonb_array_elements_text(entry->'additional_categories') ids
          on c.id=ids.value::uuid where not c.is_demo and c.id<>(entry->>'category_id')::uuid on conflict do nothing;
      end if;
      if entry ? 'images' then
        delete from public.product_images where product_id=saved;
        for image in select * from jsonb_array_elements_text(entry->'images') with ordinality loop
          if image.value !~ '^(/images/[^[:space:]]+|https://[^[:space:]]+)$' or length(image.value)>1000 then
            raise exception 'Use an HTTPS image URL or a storefront image path' using errcode='22023';
          end if;
          insert into public.product_images (product_id,image_url,alt_text,sort_order,is_primary)
          values (saved,image.value,entry->>'name',image.ordinality-1,image.ordinality=1);
        end loop;
      end if;
      for pack in select value from jsonb_array_elements(coalesce(entry->'variants','[]')) loop
        pack_id := nullif(pack->>'id','')::uuid;
        if pack_id is not null and not exists (
          select 1 from public.product_variants where id=pack_id and product_id=saved and not is_demo
        ) then raise exception 'Pack unavailable for this product' using errcode='22023'; end if;
        if coalesce(length(trim(pack->>'label')),0) not between 1 and 60 or coalesce(length(trim(pack->>'sku')),0) not between 1 and 80
          or (pack->>'quantity')::integer not between 1 and 50000 then
          raise exception 'Enter a pack label, SKU and positive pack size' using errcode='22023';
        end if;
        insert into public.product_variants(id,product_id,sku,label,unit,quantity,stock,minimum_order,maximum_order,is_active)
        values (coalesce(pack_id,gen_random_uuid()),saved,trim(pack->>'sku'),trim(pack->>'label'),pack->>'unit',
          (pack->>'quantity')::integer,nullif(pack->>'stock','')::integer,(pack->>'minimum_order')::integer,
          (pack->>'maximum_order')::integer,(pack->>'is_active')::boolean)
        on conflict (id) do update set sku=excluded.sku,label=excluded.label,unit=excluded.unit,quantity=excluded.quantity,
          stock=excluded.stock,minimum_order=excluded.minimum_order,maximum_order=excluded.maximum_order,is_active=excluded.is_active,
          updated_at=now()
        returning id into pack_id;
        if pack ? 'cost_paise' then
          if nullif(pack->>'cost_paise','') is null then
            delete from public.taazivo_variant_costs where variant_id=pack_id;
          else
            insert into public.taazivo_variant_costs(variant_id,cost_paise) values (pack_id,(pack->>'cost_paise')::integer)
            on conflict (variant_id) do update set cost_paise=excluded.cost_paise;
          end if;
        end if;
      end loop;
    end if;
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
    select auth.uid(),'product_saved',coalesce(old_row,'{}'),
      to_jsonb(p) || jsonb_build_object('packs',coalesce(entry->'variants','[]')) from public.products p where p.id=saved;
  end loop;
  return jsonb_array_length(entries);
end;
$$;

create function public.taazivo_change_daily_prices(
  p_day date, p_version integer, p_entries jsonb, p_publish boolean
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  draft public.taazivo_price_drafts%rowtype;
  previous jsonb;
begin
  if not public.taazivo_can_manage_catalog() then raise exception 'Catalog access required' using errcode='42501'; end if;
  if p_day is null or p_day not between today and today+365 then
    raise exception 'Choose today or a date within the next year' using errcode='22023';
  end if;
  insert into public.taazivo_price_drafts(effective_on) values (p_day) on conflict do nothing;
  select * into strict draft from public.taazivo_price_drafts where effective_on=p_day for update;
  if p_version is distinct from draft.version then raise exception 'Pricing changed. Reload to get the current draft.' using errcode='40001'; end if;
  if p_publish then
    p_entries := draft.entries;
  end if;
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries)>1000 or (p_publish and jsonb_array_length(p_entries)=0)
    or exists (select 1 from jsonb_to_recordset(p_entries) e(variant_id uuid,price_paise integer)
      left join public.product_variants v on v.id=e.variant_id
      left join public.products p on p.id=v.product_id
      where v.id is null or v.is_demo or p.is_demo or e.price_paise is null or e.price_paise not between 1 and 100000000)
    or exists (select 1 from jsonb_to_recordset(p_entries) e(variant_id uuid) group by e.variant_id having count(*)>1) then
    raise exception 'Submit valid selling prices for unique packs' using errcode='22023';
  end if;
  if p_publish then
    select coalesce(jsonb_agg(jsonb_build_object('variant_id',h.product_variant_id,'price_paise',h.price_paise)),'[]')
      into previous from public.price_history h join jsonb_to_recordset(p_entries) e(variant_id uuid)
      on e.variant_id=h.product_variant_id where h.effective_on=p_day;
    insert into public.price_history(product_variant_id,effective_on,price_paise)
    select variant_id,p_day,price_paise from jsonb_to_recordset(p_entries) e(variant_id uuid,price_paise integer)
    on conflict (product_variant_id,effective_on) do update set price_paise=excluded.price_paise, created_at=now();
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
    values (auth.uid(),case when p_day=today then 'prices_published' else 'prices_scheduled' end,
      jsonb_build_object('effective_on',p_day,'entries',previous),jsonb_build_object('effective_on',p_day,'entries',p_entries));
  end if;
  update public.taazivo_price_drafts set entries=case when p_publish then '[]'::jsonb else p_entries end,
    version=version+1,updated_at=now() where effective_on=p_day returning version into draft.version;
  return draft.version;
end;
$$;

revoke all on function public.taazivo_save_category(jsonb), public.taazivo_save_products(jsonb),
  public.taazivo_change_daily_prices(date,integer,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.taazivo_save_category(jsonb), public.taazivo_save_products(jsonb),
  public.taazivo_change_daily_prices(date,integer,jsonb,boolean) to authenticated;

create function public.taazivo_pricing_context(p_day date)
returns table(product_variant_id uuid, price_paise integer, effective_on date, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select h.product_variant_id,h.price_paise,h.effective_on,h.created_at
  from public.product_variants v
  cross join lateral (
    (select a.* from public.price_history a
     where a.product_variant_id=v.id and a.effective_on=p_day)
    union all
    (select b.* from public.price_history b
     where b.product_variant_id=v.id and b.effective_on<p_day
     order by b.effective_on desc limit 1)
  ) h
  where not v.is_demo and public.taazivo_can_manage_catalog();
$$;
revoke all on function public.taazivo_pricing_context(date) from public, anon, authenticated;
grant execute on function public.taazivo_pricing_context(date) to authenticated;

create or replace function public.taazivo_catalog_overview()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  totals jsonb;
begin
  if not public.taazivo_can_manage_catalog() then raise exception 'Catalog access required' using errcode='42501'; end if;
  with active_products as (
    select p.id from public.products p join public.categories c on c.id=p.category_id
    where p.is_active and not p.is_demo and c.is_active and not c.is_demo
  ), price_status as (
    select pr.effective_on,pr.updated_at
    from public.product_variants v join active_products p on p.id=v.product_id
    left join public.taazivo_effective_prices pr on pr.product_variant_id=v.id
    where v.is_active and not v.is_demo
  )
  select jsonb_build_object(
    'active_products',(select count(*) from active_products),
    'active_categories',(select count(*) from public.categories where is_active and not is_demo),
    'active_variants',count(*),'priced_variants',count(effective_on),
    'variants_due',count(*) filter(where effective_on is null or effective_on<today),
    'last_price_update',max(updated_at)) into totals from price_status;
  return totals;
end;
$$;
commit;
