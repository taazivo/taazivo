begin;

create function public.taazivo_can_manage_orders()
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.taazivo_staff_roles
    where user_id=(select auth.uid()) and role in ('super_admin','order_manager'));
$$;
revoke all on function public.taazivo_can_manage_orders() from public, anon, authenticated;
grant execute on function public.taazivo_can_manage_orders() to authenticated;

create table public.taazivo_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null check (length(full_name) between 1 and 100),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  house text not null check (length(house) between 1 and 120),
  building text not null default '',
  street text not null default '',
  landmark text not null default '',
  locality text not null check (length(locality) between 1 and 100),
  city text not null check (length(city) between 1 and 100),
  state text not null check (length(state) between 1 and 100),
  pin text not null check (pin ~ '^[1-9][0-9]{5}$'),
  kind text not null check (kind in ('Home','Work','Other')),
  instructions text not null default '',
  latitude numeric check (latitude between -90 and 90),
  longitude numeric check (longitude between -180 and 180),
  is_default boolean not null default false,
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null))
);
create unique index taazivo_addresses_default_idx on public.taazivo_addresses(customer_id) where is_default;
create index taazivo_addresses_customer_idx on public.taazivo_addresses(customer_id,updated_at desc);

create table public.taazivo_delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 100),
  city text not null check (length(city) between 1 and 100),
  state text not null check (length(state) between 1 and 100),
  fee_paise integer not null default 0 check (fee_paise between 0 and 100000),
  minimum_paise integer not null default 0 check (minimum_paise between 0 and 10000000),
  free_above_paise integer check (free_above_paise between 0 and 10000000),
  capacity integer check (capacity between 1 and 10000),
  slots text[] not null default array['Standard delivery'] check (cardinality(slots) between 1 and 12),
  holidays date[] not null default '{}',
  agent_ids uuid[] not null default '{}',
  is_active boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.taazivo_delivery_rules (
  zone_id uuid not null references public.taazivo_delivery_zones(id) on delete cascade,
  pin text not null check (pin ~ '^[1-9][0-9]{5}$'),
  locality text not null default '' check (length(locality) <= 100),
  primary key (zone_id,pin,locality)
);
create index taazivo_delivery_rules_pin_idx on public.taazivo_delivery_rules(pin,locality);
with zone as (
  insert into public.taazivo_delivery_zones(name,city,state,is_active)
  values ('Jaipur · 302026','Jaipur','Rajasthan',true) returning id
) insert into public.taazivo_delivery_rules(zone_id,pin) select id,'302026' from zone;

create table public.taazivo_delivery_batches (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.taazivo_delivery_zones(id),
  delivery_date date not null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(zone_id,delivery_date)
);
create index taazivo_delivery_batches_date_idx on public.taazivo_delivery_batches(delivery_date) where closed_at is null;

create sequence public.taazivo_order_number_seq;
create table public.taazivo_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('TZ-' || nextval('public.taazivo_order_number_seq'::regclass)),
  customer_id uuid references auth.users(id) on delete set null,
  request_key uuid not null,
  address_snapshot jsonb not null,
  search_text text generated always as (
    order_number || ' ' || coalesce(address_snapshot->>'full_name','') || ' ' || coalesce(address_snapshot->>'phone','') || ' ' ||
    coalesce(address_snapshot->>'house','') || ' ' || coalesce(address_snapshot->>'building','') || ' ' ||
    coalesce(address_snapshot->>'street','') || ' ' || coalesce(address_snapshot->>'locality','') || ' ' ||
    coalesce(address_snapshot->>'city','') || ' ' || coalesce(address_snapshot->>'pin','')
  ) stored,
  zone_id uuid not null references public.taazivo_delivery_zones(id),
  batch_id uuid not null references public.taazivo_delivery_batches(id),
  delivery_date date not null,
  delivery_slot text not null,
  subtotal_paise integer not null check (subtotal_paise>0),
  delivery_fee_paise integer not null check (delivery_fee_paise>=0),
  discount_paise integer not null default 0 check (discount_paise>=0 and discount_paise<=subtotal_paise),
  total_paise integer generated always as (subtotal_paise+delivery_fee_paise-discount_paise) stored,
  payment_method text not null default 'cod' check (payment_method='cod'),
  payment_status text not null default 'pending' check (payment_status in ('pending','collected','cancelled')),
  payment_collected_at timestamptz,
  status text not null default 'new' check (status in ('new','confirmed','procurement_pending','ready_for_packing','packed','ready_for_dispatch','out_for_delivery','delivered','cancelled','replacement_requested')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(customer_id, request_key)
);
create index taazivo_orders_customer_idx on public.taazivo_orders(customer_id,created_at desc);
create index taazivo_orders_batch_idx on public.taazivo_orders(batch_id,status);
create index taazivo_orders_date_idx on public.taazivo_orders(delivery_date,zone_id);
create index taazivo_orders_created_idx on public.taazivo_orders(created_at desc);
create table public.taazivo_order_items (
  order_id uuid not null references public.taazivo_orders(id),
  variant_id uuid not null references public.product_variants(id),
  product_slug text not null,
  product_name text not null,
  pack_label text not null,
  unit text not null,
  pack_size integer not null,
  quantity integer not null check (quantity>0),
  price_paise integer not null check (price_paise>0),
  stock_reserved boolean not null,
  primary key(order_id,variant_id)
);
create table public.taazivo_order_ops (
  order_id uuid primary key references public.taazivo_orders(id),
  agent_id uuid references auth.users(id) on delete set null,
  delivery_sequence integer check (delivery_sequence>0),
  internal_notes text not null default ''
);
create index taazivo_order_ops_agent_idx on public.taazivo_order_ops(agent_id);
create table public.taazivo_order_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.taazivo_orders(id),
  actor_id uuid references auth.users(id) on delete set null,
  from_status text,
  to_status text not null,
  created_at timestamptz not null default now()
);
create index taazivo_order_history_order_idx on public.taazivo_order_history(order_id,created_at desc);
create table public.taazivo_batch_requirements (
  batch_id uuid not null references public.taazivo_delivery_batches(id),
  variant_id uuid not null references public.product_variants(id),
  product_name text not null,
  pack_label text not null,
  packs bigint not null,
  primary key(batch_id,variant_id)
);

alter table public.taazivo_addresses enable row level security;
alter table public.taazivo_delivery_zones enable row level security;
alter table public.taazivo_delivery_rules enable row level security;
alter table public.taazivo_delivery_batches enable row level security;
alter table public.taazivo_orders enable row level security;
alter table public.taazivo_order_items enable row level security;
alter table public.taazivo_order_ops enable row level security;
alter table public.taazivo_order_history enable row level security;
alter table public.taazivo_batch_requirements enable row level security;

revoke all on public.taazivo_addresses,public.taazivo_delivery_zones,public.taazivo_delivery_rules,public.taazivo_delivery_batches,
  public.taazivo_orders,public.taazivo_order_items,public.taazivo_order_ops,public.taazivo_order_history,public.taazivo_batch_requirements from public,anon,authenticated;
revoke all on sequence public.taazivo_order_number_seq from public,anon,authenticated;
grant select on public.taazivo_addresses,public.taazivo_delivery_zones,public.taazivo_delivery_rules,public.taazivo_delivery_batches,
  public.taazivo_orders,public.taazivo_order_items,public.taazivo_order_ops,public.taazivo_order_history,public.taazivo_batch_requirements to authenticated;

create policy taazivo_own_addresses on public.taazivo_addresses for select to authenticated using (customer_id=(select auth.uid()));
create policy taazivo_read_zones on public.taazivo_delivery_zones for select to authenticated using ((select public.taazivo_can_manage_orders()));
create policy taazivo_read_delivery_rules on public.taazivo_delivery_rules for select to authenticated using ((select public.taazivo_can_manage_orders()));
create policy taazivo_read_delivery_batches on public.taazivo_delivery_batches for select to authenticated using ((select public.taazivo_can_manage_orders()));
create policy taazivo_read_orders on public.taazivo_orders for select to authenticated using (customer_id=(select auth.uid()) or (select public.taazivo_can_manage_orders()));
create policy taazivo_read_order_items on public.taazivo_order_items for select to authenticated using (exists (select 1 from public.taazivo_orders o where o.id=order_id));
create policy taazivo_read_order_ops on public.taazivo_order_ops for select to authenticated using ((select public.taazivo_can_manage_orders()));
create policy taazivo_read_order_history on public.taazivo_order_history for select to authenticated using ((select public.taazivo_can_manage_orders()));
create policy taazivo_read_batch_requirements on public.taazivo_batch_requirements for select to authenticated using ((select public.taazivo_can_manage_orders()));

create function public.taazivo_save_address(target uuid, entry jsonb, remove boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); saved uuid; make_default boolean;
begin
  if actor is null then raise exception 'Sign in to manage addresses' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,1704));
  if target is not null and not exists(select 1 from public.taazivo_addresses where id=target and customer_id=actor) then
    raise exception 'Address unavailable' using errcode='22023';
  end if;
  if remove then
    delete from public.taazivo_addresses where id=target and customer_id=actor;
    update public.taazivo_addresses set is_default=true where id=(
      select id from public.taazivo_addresses where customer_id=actor order by updated_at desc,id limit 1
    ) and not exists(select 1 from public.taazivo_addresses where customer_id=actor and is_default);
    return target;
  end if;
  if entry is null or octet_length(entry::text)>6000 then raise exception 'Check the address fields' using errcode='22023'; end if;
  make_default := coalesce((entry->>'is_default')::boolean,false) or
    exists(select 1 from public.taazivo_addresses where id=target and is_default) or
    not exists(select 1 from public.taazivo_addresses where customer_id=actor);
  if make_default then update public.taazivo_addresses set is_default=false where customer_id=actor and is_default; end if;
  insert into public.taazivo_addresses(id,customer_id,full_name,phone,house,building,street,landmark,locality,city,state,pin,kind,instructions,latitude,longitude,is_default)
  values(coalesce(target,gen_random_uuid()),actor,trim(entry->>'full_name'),entry->>'phone',trim(entry->>'house'),
    coalesce(trim(entry->>'building'),''),coalesce(trim(entry->>'street'),''),coalesce(trim(entry->>'landmark'),''),
    trim(entry->>'locality'),trim(entry->>'city'),trim(entry->>'state'),entry->>'pin',entry->>'kind',
    coalesce(trim(entry->>'instructions'),''),(entry->>'latitude')::numeric,(entry->>'longitude')::numeric,make_default)
  on conflict(id) do update set full_name=excluded.full_name,phone=excluded.phone,house=excluded.house,building=excluded.building,
    street=excluded.street,landmark=excluded.landmark,locality=excluded.locality,city=excluded.city,state=excluded.state,
    pin=excluded.pin,kind=excluded.kind,instructions=excluded.instructions,latitude=excluded.latitude,longitude=excluded.longitude,
    is_default=excluded.is_default,updated_at=now()
  returning id into saved;
  return saved;
end; $$;

-- Exact locality rules take priority over PIN-wide rules. More than one
-- remaining match needs clarification before a checkout can be placed.
create function public.taazivo_match_delivery(p_pin text, p_locality text, p_city text, p_state text)
returns setof public.taazivo_delivery_zones language sql stable security invoker set search_path='' as $$
  with matched as (
    select distinct z.id, (r.locality<>'') as exact_match
    from public.taazivo_delivery_rules r join public.taazivo_delivery_zones z on z.id=r.zone_id
    where r.pin=p_pin and z.is_active and (r.locality='' or r.locality=lower(trim(p_locality)))
      and (p_city is null or lower(z.city)=lower(trim(p_city)))
      and (p_state is null or lower(z.state)=lower(trim(p_state)))
  )
  select z.* from public.taazivo_delivery_zones z where z.id in (
    select id from matched where exact_match or not exists(select 1 from matched where exact_match)
  );
$$;

create function public.taazivo_first_delivery_day(p_now timestamptz, p_cutoff time)
returns date language sql immutable set search_path='' as $$
  select (p_now at time zone 'Asia/Kolkata')::date+
    case when (p_now at time zone 'Asia/Kolkata')::time<p_cutoff then 1 else 2 end;
$$;
create function public.taazivo_next_zone_date(p_zone uuid, p_first date)
returns date language sql stable security invoker set search_path='' as $$
  select p_first+n
  from public.taazivo_delivery_zones z cross join generate_series(0,30) n
  left join public.taazivo_delivery_batches b on b.zone_id=z.id and b.delivery_date=p_first+n
  where z.id=p_zone and z.is_active and not (p_first+n=any(z.holidays)) and b.closed_at is null
    and (z.capacity is null or (select count(*) from public.taazivo_orders o where o.batch_id=b.id and o.status<>'cancelled')<z.capacity)
  order by n limit 1;
$$;

create function public.taazivo_check_delivery(p_pin text,p_locality text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare found_rules integer; zone_count integer; next_day date; cutoff time;
begin
  if coalesce(p_pin,'') !~ '^[1-9][0-9]{5}$' or length(coalesce(p_locality,''))>100 then raise exception 'Enter a valid PIN code' using errcode='22023'; end if;
  select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
  select count(*) into found_rules from public.taazivo_delivery_rules r
    join public.taazivo_delivery_zones z on r.zone_id=z.id where z.is_active and r.pin=p_pin;
  select count(*),min(public.taazivo_next_zone_date(z.id,public.taazivo_first_delivery_day(now(),cutoff))) into zone_count,next_day
  from public.taazivo_match_delivery(p_pin,p_locality,null,null) z;
  return jsonb_build_object('pin',p_pin,'available',case when p_locality is null then found_rules>0 else zone_count>0 end,
    'needsLocality',zone_count<>1 and found_rules>0,'deliveryDate',case when zone_count=1 then next_day end,'cutoff',to_char(cutoff,'HH24:MI'));
end; $$;

create function public.taazivo_checkout_quote(p_address uuid,p_lines jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  address public.taazivo_addresses%rowtype;
  zone public.taazivo_delivery_zones%rowtype;
  cutoff time; matched integer; day date; line_count integer; priced_count integer;
  subtotal bigint; fee integer; lines jsonb;
begin
  if actor is null then raise exception 'Sign in to check out' using errcode='42501'; end if;
  select * into address from public.taazivo_addresses where id=p_address and customer_id=actor;
  if not found then raise exception 'Select a saved delivery address' using errcode='22023'; end if;
  select count(*) into matched from public.taazivo_match_delivery(address.pin,address.locality,address.city,address.state);
  if matched=0 then raise exception 'We do not deliver to this address' using errcode='22023'; end if;
  if matched>1 then raise exception 'This address matches multiple zones. Contact support to clarify the locality.' using errcode='22023'; end if;
  select * into strict zone from public.taazivo_match_delivery(address.pin,address.locality,address.city,address.state);
  select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
  day := public.taazivo_next_zone_date(zone.id,public.taazivo_first_delivery_day(clock_timestamp(),cutoff));
  if day is null then raise exception 'No delivery slot is available for this address' using errcode='22023'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then
    raise exception 'Add 1–100 different selling packs before checkout' using errcode='22023';
  end if;
  line_count := jsonb_array_length(p_lines);
  with requested as (select * from jsonb_to_recordset(p_lines) as r(variant_id uuid,quantity integer)),
  valid as (
    select v.id as variant_id,p.slug as product_slug,coalesce(p.display_name,p.name) as product_name,v.label as pack_label,
      v.unit,v.quantity as pack_size,r.quantity,ep.price_paise,(v.stock is not null) as stock_reserved
    from requested r join public.product_variants v on v.id=r.variant_id
    join public.products p on p.id=v.product_id join public.categories c on c.id=p.category_id
    join public.taazivo_effective_prices ep on ep.product_variant_id=v.id
    where v.is_active and p.is_active and c.is_active and not v.is_demo and not p.is_demo and not c.is_demo
      and r.quantity between v.minimum_order and v.maximum_order and (v.stock is null or r.quantity<=v.stock)
  )
  select count(distinct variant_id),coalesce(sum(quantity::bigint*price_paise),0),jsonb_agg(to_jsonb(valid) order by variant_id)
  into priced_count,subtotal,lines from valid;
  if priced_count<>line_count or subtotal>100000000 then
    raise exception 'A pack, quantity or price is no longer available. Review your basket.' using errcode='22023';
  end if;
  if subtotal<zone.minimum_paise then raise exception 'This zone has a minimum subtotal of ₹%',zone.minimum_paise/100.0 using errcode='22023'; end if;
  fee := case when zone.free_above_paise is not null and subtotal>=zone.free_above_paise then 0 else zone.fee_paise end;
  return jsonb_build_object('zone_id',zone.id,'zone_name',zone.name,'delivery_date',day,'slots',zone.slots,
    'items',lines,'subtotal_paise',subtotal,'delivery_fee_paise',fee,'total_paise',subtotal+fee,
    'address_snapshot',to_jsonb(address)-'customer_id'-'updated_at'-'is_default'-'id');
end; $$;

create function public.taazivo_place_order(p_address uuid,p_lines jsonb,p_slot text,p_request uuid,p_expected jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); quote jsonb; existing uuid; saved uuid; batch uuid; lock_ids uuid[];
begin
  if actor is null then raise exception 'Sign in to place an order' using errcode='42501'; end if;
  if p_request is null or coalesce(length(p_slot),0) not between 1 and 80 then raise exception 'Select a delivery slot' using errcode='22023'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then
    raise exception 'Your basket is empty or too large' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(184237,4);
  select id into existing from public.taazivo_orders where customer_id=actor and request_key=p_request;
  if existing is not null then return existing; end if;
  -- Hold the source address and listed packs while validating and reserving.
  perform 1 from public.taazivo_addresses where id=p_address and customer_id=actor for share;
  select array_agg(variant_id) into lock_ids from jsonb_to_recordset(p_lines) r(variant_id uuid);
  perform 1 from public.product_variants where id=any(lock_ids) order by id for update;
  quote := public.taazivo_checkout_quote(p_address,p_lines);
  if quote is distinct from p_expected then raise exception 'Prices or delivery details changed. Review the updated checkout.' using errcode='40001'; end if;
  if not (quote->'slots' ? p_slot) then raise exception 'Select an available delivery slot' using errcode='22023'; end if;
  insert into public.taazivo_delivery_batches(zone_id,delivery_date)
  values((quote->>'zone_id')::uuid,(quote->>'delivery_date')::date)
  on conflict(zone_id,delivery_date) do update set delivery_date=excluded.delivery_date returning id into batch;
  insert into public.taazivo_orders(customer_id,request_key,address_snapshot,zone_id,batch_id,delivery_date,delivery_slot,subtotal_paise,delivery_fee_paise)
  values(actor,p_request,quote->'address_snapshot',(quote->>'zone_id')::uuid,batch,(quote->>'delivery_date')::date,p_slot,
    (quote->>'subtotal_paise')::integer,(quote->>'delivery_fee_paise')::integer) returning id into saved;
  insert into public.taazivo_order_items(order_id,variant_id,product_slug,product_name,pack_label,unit,pack_size,quantity,price_paise,stock_reserved)
  select saved,r.* from jsonb_to_recordset(quote->'items')
    r(variant_id uuid,product_slug text,product_name text,pack_label text,unit text,pack_size integer,quantity integer,price_paise integer,stock_reserved boolean);
  update public.product_variants v set stock=v.stock-i.quantity
  from public.taazivo_order_items i where i.order_id=saved and i.variant_id=v.id and i.stock_reserved;
  insert into public.taazivo_order_ops(order_id) values(saved);
  insert into public.taazivo_order_history(order_id,actor_id,to_status) values(saved,actor,'new');
  return saved;
end; $$;

create function public.taazivo_delivery_agents()
returns table(id uuid,name text) language sql stable security definer set search_path='' as $$
  select u.id,coalesce(nullif(u.raw_user_meta_data->>'display_name',''),split_part(u.email,'@',1),'Delivery agent')
  from auth.users u join public.taazivo_staff_roles r on r.user_id=u.id
  where r.role='delivery_agent' and u.email_confirmed_at is not null and public.taazivo_can_manage_orders()
  order by 2,1;
$$;

create function public.taazivo_save_zone(target uuid, entry jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare saved uuid; previous jsonb; rules jsonb := entry->'rules'; agents uuid[];
begin
  if not public.taazivo_can_manage_orders() then raise exception 'Order management access required' using errcode='42501'; end if;
  if entry is null or octet_length(entry::text)>25000 or jsonb_typeof(rules) is distinct from 'array'
    or jsonb_array_length(rules) not between 1 and 150
    or exists(select 1 from jsonb_to_recordset(rules) r(pin text,locality text) where coalesce(r.pin,'') !~ '^[1-9][0-9]{5}$' or length(r.locality)>100)
    or exists(select 1 from jsonb_array_elements_text(entry->'slots') s where length(trim(s)) not between 1 and 80) then
    raise exception 'Enter valid zone rules and delivery slots' using errcode='22023';
  end if;
  agents := array(select distinct value::uuid from jsonb_array_elements_text(entry->'agent_ids'));
  if exists (select 1 from unnest(agents) source(agent) where not exists(select 1 from public.taazivo_delivery_agents() a where a.id=source.agent)) then
    raise exception 'Select an active delivery agent' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(184237,4);
  if target is not null then
    select to_jsonb(z) into previous from public.taazivo_delivery_zones z where z.id=target for update;
    if previous is null then raise exception 'Zone unavailable' using errcode='22023'; end if;
  end if;
  insert into public.taazivo_delivery_zones(id,name,city,state,fee_paise,minimum_paise,free_above_paise,capacity,slots,holidays,agent_ids,is_active)
  values(coalesce(target,gen_random_uuid()),trim(entry->>'name'),trim(entry->>'city'),trim(entry->>'state'),
    (entry->>'fee_paise')::integer,(entry->>'minimum_paise')::integer,(entry->>'free_above_paise')::integer,(entry->>'capacity')::integer,
    array(select trim(s) from jsonb_array_elements_text(entry->'slots') s),
    array(select distinct s::date from jsonb_array_elements_text(entry->'holidays') s),agents,coalesce((entry->>'is_active')::boolean,false))
  on conflict(id) do update set name=excluded.name,city=excluded.city,state=excluded.state,fee_paise=excluded.fee_paise,
    minimum_paise=excluded.minimum_paise,free_above_paise=excluded.free_above_paise,capacity=excluded.capacity,slots=excluded.slots,
    holidays=excluded.holidays,agent_ids=excluded.agent_ids,is_active=excluded.is_active,updated_at=now()
  returning id into saved;
  delete from public.taazivo_delivery_rules where zone_id=saved;
  insert into public.taazivo_delivery_rules(zone_id,pin,locality)
  select distinct saved,r.pin,lower(trim(coalesce(r.locality,''))) from jsonb_to_recordset(rules) r(pin text,locality text);
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
  select auth.uid(),'delivery_zone_saved',coalesce(previous,'{}'),to_jsonb(z) || jsonb_build_object('rules',rules)
  from public.taazivo_delivery_zones z where z.id=saved;
  return saved;
end; $$;

create function public.taazivo_refresh_batch_requirements(p_batch uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.taazivo_delivery_batches where id=p_batch and closed_at is not null) then return; end if;
  update public.taazivo_batch_requirements set packs=0 where batch_id=p_batch;
  insert into public.taazivo_batch_requirements(batch_id,variant_id,product_name,pack_label,packs)
  select p_batch,i.variant_id,max(i.product_name),max(i.pack_label),sum(i.quantity)
  from public.taazivo_orders o join public.taazivo_order_items i on i.order_id=o.id
  where o.batch_id=p_batch and o.status in ('confirmed','procurement_pending','ready_for_packing','packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
  group by i.variant_id
  on conflict(batch_id,variant_id) do update set packs=excluded.packs;
end; $$;

create function public.taazivo_process_due_batches()
returns integer language plpgsql security definer set search_path='' as $$
declare b uuid; count_closed integer:=0; first_day date; cutoff time;
begin
  perform pg_advisory_xact_lock(184237,4);
  select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
  first_day:=public.taazivo_first_delivery_day(clock_timestamp(),cutoff);
  for b in update public.taazivo_delivery_batches set closed_at=clock_timestamp()
    where closed_at is null and delivery_date<first_day returning id loop
    insert into public.taazivo_order_history(order_id,from_status,to_status)
    select id,status,'procurement_pending' from public.taazivo_orders where batch_id=b and status='confirmed';
    update public.taazivo_orders set status='procurement_pending',updated_at=now() where batch_id=b and status='confirmed';
    perform public.taazivo_refresh_batch_requirements(b);
    count_closed := count_closed+1;
  end loop;
  return count_closed;
end; $$;

create function public.taazivo_manage_batches(p_zone uuid,p_day date)
returns integer language plpgsql security definer set search_path='' as $$
declare cutoff time; first_day date;
begin
  if not public.taazivo_can_manage_orders() then raise exception 'Order management access required' using errcode='42501'; end if;
  if p_zone is null then return public.taazivo_process_due_batches(); end if;
  perform pg_advisory_xact_lock(184237,4);
  select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
  first_day:=public.taazivo_first_delivery_day(clock_timestamp(),cutoff);
  if p_day is null or p_day not between first_day and first_day+31 or not exists(
    select 1 from public.taazivo_delivery_zones where id=p_zone and is_active and not (p_day=any(holidays))
  ) then raise exception 'Select an open service date for an active zone' using errcode='22023'; end if;
  insert into public.taazivo_delivery_batches(zone_id,delivery_date) values(p_zone,p_day) on conflict do nothing;
  return 1;
end; $$;

create function public.taazivo_change_orders(p_orders uuid[],p_change jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); o public.taazivo_orders%rowtype; next_status text;
  zone public.taazivo_delivery_zones%rowtype; batch uuid; agent uuid; count_changed integer:=0; old_batch uuid;
begin
  if not public.taazivo_can_manage_orders() then raise exception 'Order management access required' using errcode='42501'; end if;
  if coalesce(cardinality(p_orders),0) not between 1 and 100 or p_change is null or octet_length(p_change::text)>6000 then
    raise exception 'Select up to 100 orders' using errcode='22023'; end if;
  agent := (p_change->>'agent_id')::uuid;
  if agent is not null and not exists(select 1 from public.taazivo_delivery_agents() a where a.id=agent) then
    raise exception 'Select an active delivery agent' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(184237,4);
  for o in select * from public.taazivo_orders where id=any(p_orders) order by id for update loop
    old_batch:=o.batch_id;
    if p_change ? 'zone_id' and (p_change->>'zone_id')::uuid is distinct from o.zone_id then
      select * into zone from public.taazivo_delivery_zones where id=(p_change->>'zone_id')::uuid and is_active;
      if not found or o.status in ('delivered','cancelled','replacement_requested','out_for_delivery') or o.delivery_date=any(zone.holidays) then
        raise exception 'This order cannot move to the selected zone' using errcode='22023'; end if;
      insert into public.taazivo_delivery_batches(zone_id,delivery_date) values(zone.id,o.delivery_date)
      on conflict(zone_id,delivery_date) do update set delivery_date=excluded.delivery_date returning id into batch;
      if zone.capacity is not null and (select count(*) from public.taazivo_orders where batch_id=batch and status<>'cancelled')>=zone.capacity then
        raise exception 'The selected zone is at capacity for this date' using errcode='22023'; end if;
      update public.taazivo_orders set zone_id=zone.id,batch_id=batch,
        delivery_slot=case when o.delivery_slot=any(zone.slots) then o.delivery_slot else zone.slots[1] end,updated_at=now()
        where id=o.id;
      insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
      values(actor,'order_zone_corrected',jsonb_build_object('order_id',o.id,'zone_id',o.zone_id),jsonb_build_object('order_id',o.id,'zone_id',zone.id));
      o.batch_id:=batch;
    end if;
    next_status := coalesce(p_change->>'status',o.status);
    if next_status<>o.status then
      if not (case o.status
        when 'new' then next_status in ('confirmed','cancelled')
        when 'confirmed' then next_status in ('procurement_pending','ready_for_packing','cancelled')
        when 'procurement_pending' then next_status in ('ready_for_packing','cancelled')
        when 'ready_for_packing' then next_status in ('packed','cancelled')
        when 'packed' then next_status in ('ready_for_dispatch','cancelled')
        when 'ready_for_dispatch' then next_status in ('out_for_delivery','cancelled')
        when 'out_for_delivery' then next_status in ('delivered','ready_for_dispatch')
        when 'delivered' then next_status='replacement_requested'
        when 'replacement_requested' then next_status='delivered'
        else false end) then raise exception 'This status change is invalid for one or more orders' using errcode='22023'; end if;
      if next_status='confirmed' and exists(select 1 from public.taazivo_delivery_batches where id=o.batch_id and closed_at is not null) then
        next_status:='procurement_pending';
      end if;
      if next_status='cancelled' then
        update public.product_variants v set stock=v.stock+i.quantity from public.taazivo_order_items i
          where i.order_id=o.id and i.variant_id=v.id and i.stock_reserved and v.stock is not null;
      end if;
      update public.taazivo_orders set status=next_status,payment_status=case when next_status='cancelled' then 'cancelled' else payment_status end,updated_at=now() where id=o.id;
      insert into public.taazivo_order_history(order_id,actor_id,from_status,to_status) values(o.id,actor,o.status,next_status);
    end if;
    if p_change->>'payment_status'='collected' then
      if next_status not in ('delivered','replacement_requested') then raise exception 'Record collection after delivery' using errcode='22023'; end if;
      update public.taazivo_orders set payment_status='collected',payment_collected_at=coalesce(payment_collected_at,now()),updated_at=now() where id=o.id;
    end if;
    update public.taazivo_order_ops set
      agent_id=case when p_change ? 'agent_id' then agent else agent_id end,
      internal_notes=coalesce(p_change->>'internal_notes',internal_notes),
      delivery_sequence=case when p_change ? 'delivery_sequence' then (p_change->>'delivery_sequence')::integer else delivery_sequence end
    where order_id=o.id and (p_change ? 'agent_id' or p_change ? 'internal_notes' or p_change ? 'delivery_sequence');
    if p_change ? 'agent_id' or p_change ? 'payment_status' or p_change ? 'delivery_sequence' then
      insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
      values(actor,'order_operations_updated',jsonb_build_object('order_id',o.id),
        jsonb_build_object('agent_id',agent,'payment_status',p_change->>'payment_status','delivery_sequence',p_change->>'delivery_sequence'));
    end if;
    perform public.taazivo_refresh_batch_requirements(o.batch_id);
    if old_batch<>o.batch_id then perform public.taazivo_refresh_batch_requirements(old_batch); end if;
    count_changed:=count_changed+1;
  end loop;
  if count_changed<>(select count(distinct id) from unnest(p_orders) id) then raise exception 'One of the selected orders is unavailable' using errcode='22023'; end if;
  return count_changed;
end; $$;

create function public.taazivo_assign_area(p_zone uuid,p_day date,p_agent uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare ids uuid[]; changed integer:=0;
begin
  if not public.taazivo_can_manage_orders() then raise exception 'Order management access required' using errcode='42501'; end if;
  if p_zone is null or p_day is null or p_agent is null or not exists(select 1 from public.taazivo_delivery_agents() where id=p_agent) then
    raise exception 'Select a zone, delivery date and active agent' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(184237,4);
  for ids in select array_agg(id) from (
    select id,(row_number() over(order by id)-1)/100 as chunk
    from public.taazivo_orders where zone_id=p_zone and delivery_date=p_day and status not in ('new','cancelled','delivered','replacement_requested')
  ) grouped group by chunk loop
    changed:=changed+public.taazivo_change_orders(ids,jsonb_build_object('agent_id',p_agent));
  end loop;
  return changed;
end; $$;

create function public.taazivo_operations_summary()
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare day date:=(now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.taazivo_can_manage_orders() then raise exception 'Order management access required' using errcode='42501'; end if;
  return jsonb_build_object(
    'today_orders',(select count(*) from public.taazivo_orders where created_at>=day::timestamp at time zone 'Asia/Kolkata' and status<>'cancelled'),
    'tomorrow_deliveries',(select count(*) from public.taazivo_orders where delivery_date=day+1 and status<>'cancelled'),
    'cod_today_paise',(select coalesce(sum(total_paise),0) from public.taazivo_orders where payment_collected_at>=day::timestamp at time zone 'Asia/Kolkata' and payment_status='collected'));
end; $$;

-- Internal helpers are reachable only from the app-facing entry points.
revoke all on function public.taazivo_match_delivery(text,text,text,text),public.taazivo_first_delivery_day(timestamptz,time),
  public.taazivo_next_zone_date(uuid,date),public.taazivo_refresh_batch_requirements(uuid),public.taazivo_process_due_batches()
  from public,anon,authenticated;
revoke all on function public.taazivo_check_delivery(text,text),public.taazivo_save_address(uuid,jsonb,boolean),public.taazivo_checkout_quote(uuid,jsonb),
  public.taazivo_place_order(uuid,jsonb,text,uuid,jsonb),public.taazivo_delivery_agents(),public.taazivo_save_zone(uuid,jsonb),
  public.taazivo_change_orders(uuid[],jsonb),public.taazivo_manage_batches(uuid,date),public.taazivo_assign_area(uuid,date,uuid),public.taazivo_operations_summary() from public,anon,authenticated;
grant execute on function public.taazivo_check_delivery(text,text) to anon,authenticated;
grant execute on function public.taazivo_save_address(uuid,jsonb,boolean),public.taazivo_checkout_quote(uuid,jsonb),
  public.taazivo_place_order(uuid,jsonb,text,uuid,jsonb),public.taazivo_delivery_agents(),public.taazivo_save_zone(uuid,jsonb),
  public.taazivo_change_orders(uuid[],jsonb),public.taazivo_manage_batches(uuid,date),public.taazivo_assign_area(uuid,date,uuid),public.taazivo_operations_summary() to authenticated;

commit;
