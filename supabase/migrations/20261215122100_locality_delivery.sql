begin;
alter table public.taazivo_delivery_zones add column archived_at timestamptz;
alter table public.taazivo_orders add column archived_at timestamptz;
alter table public.taazivo_delivery_rules
 add column id uuid not null default gen_random_uuid() unique,
 add column enabled boolean not null default false,
 add column fee_paise integer check(fee_paise between 0 and 100000),
 add column minimum_paise integer check(minimum_paise between 0 and 10000000),
 add column free_above_paise integer check(free_above_paise between 0 and 10000000),
 add column capacity integer check(capacity between 1 and 10000),
 add column slot text check(length(slot) between 1 and 80),
 add column agent_id uuid references auth.users(id) on delete set null,
 add constraint locality_required check(not enabled or btrim(locality)<>'');
alter table public.taazivo_addresses add column locality_id uuid references public.taazivo_delivery_rules(id) on delete set null;
create index address_locality on public.taazivo_addresses(locality_id);
create index orders_by_area_day on public.taazivo_orders(zone_id,delivery_date,(address_snapshot->>'locality_id')) where status<>'cancelled';
create index staff_current_orders on public.taazivo_orders(created_at desc,id) where archived_at is null;

-- Quarantine all ambiguous and wildcard rules. Keep their rows for manual review.
with candidates as (
 select r.id,count(*) over(partition by pin,lower(regexp_replace(trim(locality),'[[:space:]]+',' ','g'))) as n
 from public.taazivo_delivery_rules r join public.taazivo_delivery_zones z on z.id=r.zone_id
 where z.is_active and trim(locality)<>''
)
update public.taazivo_delivery_rules set enabled=true where id in(select id from candidates where n=1);
create unique index one_enabled_locality on public.taazivo_delivery_rules
 (pin,lower(regexp_replace(trim(locality),'[[:space:]]+',' ','g'))) where enabled;

update public.taazivo_addresses a set locality_id=r.id
from public.taazivo_delivery_rules r join public.taazivo_delivery_zones z on z.id=r.zone_id
where r.enabled and a.pin=r.pin and lower(trim(a.locality))=lower(r.locality)
 and lower(a.city)=lower(z.city) and lower(a.state)=lower(z.state);

create function public.taazivo_archive(p_kind text,p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.taazivo_can_manage_orders() then raise exception 'Order access required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(184237,4);
 if p_kind='order' then
  update public.taazivo_orders set archived_at=now() where id=p_id and archived_at is null and status in ('delivered','cancelled');
  if not found then raise exception 'Deliver or cancel this order before deleting it.' using errcode='22023'; end if;
 elsif p_kind='zone' then
  update public.taazivo_delivery_zones set archived_at=now(),is_active=false where id=p_id and archived_at is null;
  if not found then raise exception 'Zone unavailable' using errcode='22023'; end if;
  update public.taazivo_delivery_rules set enabled=false where zone_id=p_id;
 else raise exception 'Unknown record' using errcode='22023';
 end if;
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
 values(auth.uid(),p_kind||'_archived',jsonb_build_object('id',p_id),jsonb_build_object('archived',true));
end; $$;
revoke all on function public.taazivo_archive(text,uuid) from public,anon;
grant execute on function public.taazivo_archive(text,uuid) to authenticated;

create or replace function public.taazivo_save_zone(target uuid, entry jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare saved uuid; previous jsonb; rules jsonb := entry->'rules'; agents uuid[];
begin
  if not public.taazivo_can_manage_orders() then raise exception 'Order management access required' using errcode='42501'; end if;
  if entry is null or octet_length(entry::text)>150000 or jsonb_typeof(rules) is distinct from 'array'
    or jsonb_array_length(rules) not between 1 and 150
    or exists(select 1 from jsonb_to_recordset(rules) r(pin text,locality text) where coalesce(r.pin,'') !~ '^[1-9][0-9]{5}$' or length(trim(coalesce(r.locality,''))) not between 1 and 100 or r.locality ~ '[[:cntrl:]]')
    or exists(select 1 from jsonb_array_elements_text(entry->'slots') s where length(trim(s)) not between 1 and 80) then
    raise exception 'Enter valid zone rules and delivery slots' using errcode='22023';
  end if;
  agents := array(select distinct value::uuid from jsonb_array_elements_text(entry->'agent_ids'));
  if exists (select 1 from unnest(agents) source(agent) where not exists(select 1 from public.taazivo_delivery_agents() a where a.id=source.agent)) then
    raise exception 'Select an active delivery agent' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(184237,4);
  if target is not null then
    select to_jsonb(z) into previous from public.taazivo_delivery_zones z where z.id=target and archived_at is null for update;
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
  if exists(select 1 from jsonb_to_recordset(rules) r(agent_id uuid)
    where r.agent_id is not null and not exists(select 1 from public.taazivo_delivery_agents() a where a.id=r.agent_id))
    then raise exception 'Select an active delivery agent' using errcode='22023'; end if;
  -- Preserve IDs for retained rules, including when changing charges or pausing delivery.
  delete from public.taazivo_delivery_rules d where d.zone_id=saved and not exists (
    select 1 from jsonb_to_recordset(rules) r(pin text,locality text)
    where d.pin=r.pin and d.locality=lower(trim(r.locality)));
  begin
    insert into public.taazivo_delivery_rules(zone_id,pin,locality,enabled,fee_paise,minimum_paise,free_above_paise,capacity,slot,agent_id)
    select saved,r.pin,lower(trim(r.locality)),coalesce(r.enabled,true),r.fee_paise,r.minimum_paise,r.free_above_paise,r.capacity,nullif(trim(r.slot),''),r.agent_id
    from jsonb_to_recordset(rules) r(pin text,locality text,enabled boolean,fee_paise integer,minimum_paise integer,free_above_paise integer,capacity integer,slot text,agent_id uuid)
    on conflict(zone_id,pin,locality) do update set enabled=excluded.enabled,fee_paise=excluded.fee_paise,
      minimum_paise=excluded.minimum_paise,free_above_paise=excluded.free_above_paise,capacity=excluded.capacity,
      slot=excluded.slot,agent_id=excluded.agent_id;
  exception when unique_violation or cardinality_violation then
    raise exception 'Duplicate locality. Disable it in its previous zone first.' using errcode='22023';
  end;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
  select auth.uid(),'delivery_zone_saved',coalesce(previous,'{}'),to_jsonb(z) || jsonb_build_object('rules',rules)
  from public.taazivo_delivery_zones z where z.id=saved;
  return saved;
end; $$;

create or replace function public.taazivo_save_address(target uuid, entry jsonb, remove boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); saved uuid; area record; make_default boolean;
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
  select r.id,r.locality,z.city,z.state into area from public.taazivo_delivery_rules r
  join public.taazivo_delivery_zones z on z.id=r.zone_id
  where r.pin=entry->>'pin' and r.id::text=entry->>'locality_id' and r.enabled and z.is_active for share of r,z;
  if not found then raise exception 'Select an active locality for this PIN' using errcode='22023'; end if;
  make_default := coalesce((entry->>'is_default')::boolean,false) or
    exists(select 1 from public.taazivo_addresses where id=target and is_default) or
    not exists(select 1 from public.taazivo_addresses where customer_id=actor);
  if make_default then update public.taazivo_addresses set is_default=false where customer_id=actor and is_default; end if;
  insert into public.taazivo_addresses(id,customer_id,full_name,phone,house,building,street,landmark,locality_id,locality,city,state,pin,kind,instructions,latitude,longitude,is_default)
  values(coalesce(target,gen_random_uuid()),actor,trim(entry->>'full_name'),entry->>'phone',trim(entry->>'house'),
    coalesce(trim(entry->>'building'),''),coalesce(trim(entry->>'street'),''),coalesce(trim(entry->>'landmark'),''),
    area.id,area.locality,area.city,area.state,entry->>'pin',entry->>'kind',
    coalesce(trim(entry->>'instructions'),''),null,null,make_default)
  on conflict(id) do update set full_name=excluded.full_name,phone=excluded.phone,house=excluded.house,building=excluded.building,
    street=excluded.street,landmark=excluded.landmark,locality_id=excluded.locality_id,locality=excluded.locality,city=excluded.city,state=excluded.state,
    pin=excluded.pin,kind=excluded.kind,instructions=excluded.instructions,
    is_default=excluded.is_default,updated_at=now()
  returning id into saved;
  return saved;
end; $$;


create function public.taazivo_area_day(p_id uuid,p_first date)
returns date language sql stable set search_path='' as $$
 select p_first+n from public.taazivo_delivery_rules r
 join public.taazivo_delivery_zones z on z.id=r.zone_id cross join generate_series(0,30) n
 left join public.taazivo_delivery_batches b on b.zone_id=z.id and b.delivery_date=p_first+n
 where r.id=p_id and r.enabled and z.is_active and not (p_first+n=any(z.holidays)) and b.closed_at is null
 and (z.capacity is null or (select count(*) from public.taazivo_orders o where o.zone_id=z.id and o.delivery_date=p_first+n and o.status<>'cancelled')<z.capacity)
 and (r.capacity is null or (select count(*) from public.taazivo_orders o where o.zone_id=z.id and o.delivery_date=p_first+n and o.status<>'cancelled'
 and o.address_snapshot->>'locality_id'=r.id::text)<r.capacity)
 order by n limit 1;
$$;
revoke all on function public.taazivo_area_day(uuid,date) from public,anon,authenticated;

create or replace function public.taazivo_check_delivery(p_pin text,p_locality text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare areas jsonb; selected_id uuid; next_day date; cutoff time;
begin
 if coalesce(p_pin,'') !~ '^[1-9][0-9]{5}$' then raise exception 'Invalid PIN' using errcode='22023'; end if;
 select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
 select jsonb_agg(jsonb_build_object('id',r.id,'name',r.locality,'city',z.city,'state',z.state) order by r.locality)
 into areas from public.taazivo_delivery_rules r join public.taazivo_delivery_zones z on z.id=r.zone_id
 where r.pin=p_pin and r.enabled and z.is_active;
 select (a->>'id')::uuid into selected_id from jsonb_array_elements(areas) a where a->>'id'=p_locality;
 if selected_id is not null then
   next_day:=public.taazivo_area_day(selected_id,public.taazivo_first_delivery_day(now(),cutoff));
 end if;
 return jsonb_build_object('pin',p_pin,'areas',coalesce(areas,'[]'),'available',next_day is not null,
 'needsLocality',areas is not null and p_locality is null,'deliveryDate',next_day,'cutoff',to_char(cutoff,'HH24:MI'));
end; $$;

create or replace function public.taazivo_checkout_quote(p_address uuid,p_lines jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  address public.taazivo_addresses%rowtype;
  zone public.taazivo_delivery_zones%rowtype;
  cutoff time; area public.taazivo_delivery_rules; day date; line_count integer; priced_count integer;
  subtotal bigint; fee integer; lines jsonb;
begin
  if actor is null then raise exception 'Sign in to check out' using errcode='42501'; end if;
  select * into address from public.taazivo_addresses where id=p_address and customer_id=actor;
  if not found then raise exception 'Select a saved delivery address' using errcode='22023'; end if;
  select * into area from public.taazivo_delivery_rules where id=address.locality_id and pin=address.pin and enabled;
  select * into zone from public.taazivo_delivery_zones where id=area.zone_id and is_active;
  if not found then raise exception 'Edit your address and select a supported locality before checkout.' using errcode='22023'; end if;
  address.locality:=area.locality; address.city:=zone.city; address.state:=zone.state;
  zone.minimum_paise:=coalesce(area.minimum_paise,zone.minimum_paise);
  zone.fee_paise:=coalesce(area.fee_paise,zone.fee_paise);
  zone.free_above_paise:=coalesce(area.free_above_paise,zone.free_above_paise);
  if area.slot is not null then zone.slots:=array[area.slot]; end if;
  select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
  day := public.taazivo_area_day(area.id,public.taazivo_first_delivery_day(clock_timestamp(),cutoff));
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
    'address_snapshot',to_jsonb(address)-'customer_id'-'updated_at'-'is_default'-'id'-'latitude'-'longitude');
end; $$;

create or replace function public.taazivo_verify_checkout_session(
  p_session uuid,
  p_amount integer,
  p_reference text,
  p_late boolean default false
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.taazivo_checkout_sessions;
  batch uuid; assigned uuid; cutoff time;
  saved uuid;
  lock_ids uuid[];
begin
  p_late := coalesce(p_late, false);
  if not public.taazivo_phase6_access('finance') then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if coalesce(btrim(p_reference), '') !~ '^[A-Za-z0-9-]{8,100}$' then
    raise exception 'Enter the verified bank reference' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(184237, 4);
  select * into s from public.taazivo_checkout_sessions where id = p_session for update;
  if not found then raise exception 'Checkout session not found' using errcode = '22023'; end if;
  if s.status = 'completed' and s.order_id is not null then
    return s.order_id;
  end if;
  if p_amount is distinct from s.total_paise then
    raise exception 'Amount must match the full checkout total' using errcode = '22023';
  end if;
  if not p_late and s.expires_at <= clock_timestamp() then
    raise exception 'The payment window has expired. Mark as late payment if refunding.' using errcode = '22023';
  end if;

  if s.verified_at is not null then raise exception 'Payment already reviewed' using errcode='22023'; end if;
  if p_late then
    update public.taazivo_checkout_sessions
      set status = 'expired', bank_reference = btrim(p_reference), verified_at = now(), updated_at = now()
      where id = s.id;
    insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
      values (auth.uid(), 'late_checkout_recorded', '{}', jsonb_build_object('session_id', s.id, 'amount_paise', s.total_paise, 'reference', btrim(p_reference)));
    return null;
  end if;

  -- Recheck after acquiring the same lock as zone edits and batch close.
  select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
  select coalesce(r.agent_id,z.agent_ids[1]) into assigned from public.taazivo_delivery_rules r
    join public.taazivo_delivery_zones z on z.id=r.zone_id
    where r.id=(s.address_snapshot->>'locality_id')::uuid and r.zone_id=s.zone_id and r.pin=s.address_snapshot->>'pin'
    and r.enabled and z.is_active and s.delivery_slot=any(case when r.slot is null then z.slots else array[r.slot] end)
    and public.taazivo_area_day(r.id,s.delivery_date)=s.delivery_date;
  if not found or clock_timestamp() >= ((s.delivery_date - 1 + cutoff) at time zone 'Asia/Kolkata') then
    raise exception 'Delivery no longer available. Review this payment for refund.' using errcode='22023';
  end if;
  if not exists(select 1 from public.taazivo_staff_roles where user_id=assigned and role='delivery_agent') then assigned:=null; end if;
  if exists(select 1 from public.taazivo_checkout_sessions where verified_at is not null and lower(bank_reference)=lower(trim(p_reference)))
     or exists(select 1 from public.taazivo_upi_attempts where verified_at is not null and lower(bank_reference)=lower(trim(p_reference))) then
    raise exception 'Bank reference already recorded' using errcode='22023';
  end if;
  select array_agg((r->>'variant_id')::uuid) into lock_ids from jsonb_array_elements(s.items) r;
  perform 1 from public.product_variants where id = any(lock_ids) order by id for update;

  if exists(select 1 from jsonb_to_recordset(s.items) i(variant_id uuid,quantity integer)
    left join public.product_variants v on v.id=i.variant_id where v.id is null or v.stock<i.quantity) then
    raise exception 'Stock changed. Review this payment for refund.' using errcode='22023';
  end if;
  insert into public.taazivo_delivery_batches(zone_id, delivery_date)
    values (s.zone_id, s.delivery_date)
    on conflict (zone_id, delivery_date) do update set delivery_date = excluded.delivery_date
    returning id into batch;

  insert into public.taazivo_orders(
    customer_id, request_key, address_snapshot, zone_id, batch_id,
    delivery_date, delivery_slot, subtotal_paise, delivery_fee_paise,
    payment_method, status, payment_status, settled_method, payment_collected_at
  )
  values (
    s.customer_id, s.request_key, s.address_snapshot, s.zone_id, batch,
    s.delivery_date, s.delivery_slot, s.subtotal_paise, s.delivery_fee_paise,
    'upi', 'confirmed', 'collected', 'upi', now()
  )
  returning id into saved;

  insert into public.taazivo_order_items(order_id, variant_id, product_slug, product_name, pack_label, unit, pack_size, quantity, price_paise, stock_reserved)
  select saved, r.* from jsonb_to_recordset(s.items)
    r(variant_id uuid, product_slug text, product_name text, pack_label text, unit text, pack_size integer, quantity integer, price_paise integer, stock_reserved boolean);

  update public.product_variants v set stock = greatest(0, v.stock - i.quantity)
    from public.taazivo_order_items i where i.order_id = saved and i.variant_id = v.id and i.stock_reserved and v.stock is not null;

  insert into public.taazivo_order_ops(order_id,agent_id) values (saved,assigned);
  insert into public.taazivo_order_history(order_id, actor_id, from_status, to_status) values (saved, auth.uid(), null, 'confirmed');
  insert into public.taazivo_payment_entries(order_id, kind, method, amount_paise, reference, note, actor_id, request_key)
    values (saved, 'receipt', 'upi', s.total_paise, btrim(p_reference), 'Verified against bank transaction', auth.uid(), s.id);
  perform public.taazivo_refresh_batch_requirements(batch);

  update public.taazivo_checkout_sessions
    set status = 'completed', order_id = saved, bank_reference = btrim(p_reference), verified_at = now(), updated_at = now()
    where id = s.id;

  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
    values (auth.uid(), 'checkout_payment_verified', '{}', jsonb_build_object('session_id', s.id, 'order_id', saved, 'amount_paise', s.total_paise));

  return saved;
end;
$$;

create or replace function public.taazivo_order_kpis(p_day date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when not public.taazivo_can_manage_orders() then null else (
    select jsonb_build_object(
      'new_orders', count(*) filter (where status = 'new'),
      'confirmed', count(*) filter (where status <> 'new' and status <> 'cancelled'),
      'ready_to_pack', count(*) filter (where status = 'ready_for_packing'),
      'out_for_delivery', count(*) filter (where status in ('out_for_delivery', 'delivered', 'replacement_requested'))
    )
    from public.taazivo_orders
    where delivery_date = p_day and archived_at is null
  ) end;
$$;

create index checkout_reference_lookup on public.taazivo_checkout_sessions(lower(bank_reference)) where verified_at is not null;
create index prepaid_reference_lookup on public.taazivo_upi_attempts(lower(bank_reference)) where verified_at is not null;
create index checkout_verified_order on public.taazivo_checkout_sessions(order_id) where status='completed';
create or replace function public.taazivo_guard_prepaid_fulfillment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.payment_method='upi' and (new.status not in ('new','cancelled') or new.payment_status='collected')
    and not exists(select from public.taazivo_upi_attempts a where a.order_id=new.id and a.verified_at is not null)
    and not exists(select from public.taazivo_checkout_sessions s where s.order_id=new.id and s.status='completed'
       and s.verified_at is not null and s.total_paise=new.subtotal_paise+new.delivery_fee_paise-new.discount_paise) then
   raise exception 'Verify the bank payment before releasing this order' using errcode='22023';
 end if;
 return new;
end; $$;

-- Aggregate at source so the dashboard does not transfer every order and assignment.
create function public.taazivo_schedule_summary(p_day date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with counts as (
  select o.zone_id,o.status,count(*) n,
   count(*) filter(where ops.agent_id is null and o.status not in ('new','delivered','replacement_requested')) unassigned,
   coalesce(sum(o.total_paise) filter(where o.payment_status='pending' and o.status not in ('new','delivered','replacement_requested')),0) pending
  from public.taazivo_orders o left join public.taazivo_order_ops ops on ops.order_id=o.id
  where public.taazivo_can_manage_orders() and o.delivery_date=p_day and o.status<>'cancelled' and o.archived_at is null
  group by o.zone_id,o.status
 )
 select coalesce(jsonb_agg(to_jsonb(counts)),'[]') from counts;
$$;
revoke all on function public.taazivo_schedule_summary(date) from public,anon;
grant execute on function public.taazivo_schedule_summary(date) to authenticated;

notify pgrst, 'reload schema';
commit;
