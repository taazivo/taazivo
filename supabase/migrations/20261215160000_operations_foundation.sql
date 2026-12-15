begin;
create schema if not exists taazivo_internal;
-- A public image policy must not require SELECT on private review records.
create function taazivo_internal.published_review_photo(p_object text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.taazivo_reviews where status='published'
   and p_object ~ '^[0-9a-f-]{36}\.webp$'
   and author_photo='/api/website-media/' || left(p_object,36));
$$;
revoke all on function taazivo_internal.published_review_photo(text) from public;
grant execute on function taazivo_internal.published_review_photo(text) to anon,authenticated;
alter policy taazivo_review_media_public_read on storage.objects using (
 bucket_id='taazivo-website-media' and taazivo_internal.published_review_photo(name)
);

-- Do not advance the advertised cutoff to make room for review.
create or replace function public.taazivo_first_delivery_day(p_now timestamptz,p_cutoff time)
returns date language sql immutable set search_path='' as $$
 select (p_now at time zone 'Asia/Kolkata')::date +
   case when (p_now at time zone 'Asia/Kolkata')::time < p_cutoff then 1 else 2 end;
$$;

alter table public.taazivo_business_settings
 add column review_minutes integer not null default 0 check(review_minutes between 0 and 1440);
create function public.taazivo_update_schedule(p_cutoff time,p_version integer,p_minutes integer)
returns void language plpgsql security definer set search_path='' as $$
declare previous integer;
begin
 perform pg_advisory_xact_lock(184237,4);
 perform public.taazivo_update_cutoff(p_cutoff,p_version);
 select review_minutes into strict previous from public.taazivo_business_settings where singleton;
 if p_minutes is distinct from previous then
   update public.taazivo_business_settings set review_minutes=p_minutes,version=p_version+1,
     updated_at=now(),updated_by=auth.uid() where singleton;
   insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
     values(auth.uid(),'payment_review_window',jsonb_build_object('minutes',previous),jsonb_build_object('minutes',p_minutes));
 end if;
end; $$;
revoke all on function public.taazivo_update_schedule(time,integer,integer) from public,anon;
grant execute on function public.taazivo_update_schedule(time,integer,integer) to authenticated;

-- Legacy orders stay on hold for explicit reconciliation. The batch job must
-- never infer that money did not arrive from the absence of a verification.
alter table public.taazivo_delivery_batches disable trigger taazivo_expire_batch_prepayments;
create or replace function public.taazivo_process_due_batches()
returns integer language plpgsql security definer set search_path='' as $$
declare b uuid; count_closed integer:=0; cutoff time; grace integer;
begin
 perform pg_advisory_xact_lock(184237,4);
 select order_cutoff,review_minutes into strict cutoff,grace from public.taazivo_business_settings where singleton;
 for b in update public.taazivo_delivery_batches set closed_at=clock_timestamp()
   where closed_at is null and ((delivery_date-1+cutoff) at time zone 'Asia/Kolkata')
     + make_interval(mins=>grace)<=clock_timestamp() returning id loop
   with moved as (
    update public.taazivo_orders set status='procurement_pending',updated_at=now()
     where batch_id=b and status='confirmed' and payment_status='collected' returning id
   )
   insert into public.taazivo_order_history(order_id,from_status,to_status)
     select id,'confirmed','procurement_pending' from moved;
   perform public.taazivo_refresh_batch_requirements(b);
   count_closed:=count_closed+1;
 end loop;
 return count_closed;
end; $$;
create or replace function public.taazivo_refresh_batch_requirements(p_batch uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.taazivo_delivery_batches where id=p_batch and closed_at is not null) then return; end if;
  update public.taazivo_batch_requirements set packs=0 where batch_id=p_batch;
  insert into public.taazivo_batch_requirements(batch_id,variant_id,product_name,pack_label,packs)
  select p_batch,i.variant_id,max(i.product_name),max(i.pack_label),
    sum(case when pl.shortage_approved_at is not null and o.status in ('packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
      then pl.packed_quantity else i.quantity end)
  from public.taazivo_orders o join public.taazivo_order_items i on i.order_id=o.id
    left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
  where o.batch_id=p_batch and o.payment_status='collected' and o.status in ('confirmed','procurement_pending','ready_for_packing','packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
  group by i.variant_id
  on conflict(batch_id,variant_id) do update set packs=excluded.packs;
end; $$;

create or replace function public.taazivo_procurement(p_day date,p_zone uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
  if not public.taazivo_fulfillment_access('procurement') then raise exception 'Procurement access required' using errcode='42501'; end if;
  with demand as (
    select v.product_id,p.name,c.name as category,p.wastage_bps,public.taazivo_base_unit(i.unit) as base_unit,
      sum((case when pl.shortage_approved_at is not null and o.status in ('packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
        then pl.packed_quantity else i.quantity end)*public.taazivo_pack_base(i.unit,i.pack_size)) as required,
      coalesce(sum(i.quantity*public.taazivo_pack_base(i.unit,i.pack_size)) filter(where i.stock_reserved and o.status not in ('delivered','replacement_requested')),0) as reserved,
      sum(case when o.status in ('packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
        then coalesce(pl.packed_quantity,i.quantity) when i.stock_reserved then i.quantity else 0 end*public.taazivo_pack_base(i.unit,i.pack_size)) as covered
    from public.taazivo_delivery_batches b join public.taazivo_orders o on o.batch_id=b.id join public.taazivo_order_items i on i.order_id=o.id
    join public.product_variants v on v.id=i.variant_id join public.products p on p.id=v.product_id join public.categories c on c.id=p.category_id
    left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
    where b.closed_at is not null and o.payment_status='collected' and b.delivery_date=p_day and (p_zone is null or p_zone=b.zone_id)
      and o.status in ('confirmed','procurement_pending','ready_for_packing','packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
    group by v.product_id,p.name,c.name,p.wastage_bps,public.taazivo_base_unit(i.unit)
  ), computed as (
    select demand.*,coalesce(stock.available,0) as available,stock.unit_cost,coalesce(buys.purchased,0) as purchased,coalesce(buys.actual_cost,0) as actual_cost,
      ceil(greatest(required-covered,0)*(10000+wastage_bps)/10000.0)::bigint as remaining_with_waste
    from demand
    left join lateral (
      select sum(coalesce(v.stock,0)*public.taazivo_pack_base(v.unit,v.quantity)) as available,
        min(cost.cost_paise::numeric/public.taazivo_pack_base(v.unit,v.quantity)) as unit_cost
      from public.product_variants v left join public.taazivo_variant_costs cost on cost.variant_id=v.id
      where v.product_id=demand.product_id and v.is_active and not v.is_demo and public.taazivo_base_unit(v.unit)=demand.base_unit
    ) stock on true
    left join lateral (
      select sum(r.usable_base) as purchased,sum(r.cost_paise) as actual_cost from public.taazivo_purchase_receipts r
      join public.product_variants v on v.id=r.variant_id
      where v.product_id=demand.product_id and r.base_unit=demand.base_unit and r.delivery_date=p_day
    ) buys on p_zone is null
  )
  select coalesce(jsonb_agg(to_jsonb(x) order by x.category,x.name),'[]') into output from (
    select product_id,name,category,wastage_bps,base_unit,required,reserved,available,purchased,actual_cost,
      greatest(remaining_with_waste-available,0) as purchase_required,greatest(required-covered-available,0) as shortage,
      round(unit_cost*greatest(remaining_with_waste-available,0)) as estimated_cost
    from computed
  ) x;
  return output;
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
      and (v.stock is not null or v.preorder_capacity is null or r.quantity + (
        select coalesce(sum(i.quantity),0) from public.taazivo_order_items i
        join public.taazivo_orders o on o.id=i.order_id
        where i.variant_id=v.id and o.delivery_date=day and o.status<>'cancelled'
      )<=v.preorder_capacity)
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


-- Snapshot the review deadline. Extending review must never extend the customer's payment window.
alter table public.taazivo_checkout_sessions add column review_until timestamptz;
create function taazivo_internal.set_review_window() returns trigger language plpgsql set search_path='' as $$
begin
 select new.expires_at + make_interval(mins=>review_minutes) into strict new.review_until
   from public.taazivo_business_settings where singleton;
 return new;
end; $$;
create trigger set_review_window before insert on public.taazivo_checkout_sessions
 for each row execute function taazivo_internal.set_review_window();

create or replace function public.taazivo_verify_checkout_session(
  p_session uuid,
  p_amount integer,
  p_reference text,
  p_late boolean default false
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.taazivo_checkout_sessions;
  batch uuid; assigned uuid;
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
    if p_amount is distinct from s.total_paise or lower(trim(p_reference)) is distinct from lower(s.bank_reference) then
      raise exception 'This checkout was reconciled with different details' using errcode='22023';
    end if;
    return s.order_id;
  end if;
  if p_amount is distinct from s.total_paise then
    raise exception 'Amount must match the full checkout total' using errcode = '22023';
  end if;
  if exists(select 1 from public.taazivo_checkout_sessions where verified_at is not null and lower(bank_reference)=lower(trim(p_reference)))
     or exists(select 1 from public.taazivo_upi_attempts where verified_at is not null and lower(bank_reference)=lower(trim(p_reference))) then
    raise exception 'Bank reference already recorded' using errcode='22023';
  end if;
  if not p_late and (s.status not in ('pending','paid_claimed') or
    clock_timestamp() >= case when s.claimed_paid_at<s.expires_at then coalesce(s.review_until,s.expires_at) else s.expires_at end) then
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

  select coalesce(r.agent_id,z.agent_ids[1]) into assigned from public.taazivo_delivery_rules r
    join public.taazivo_delivery_zones z on z.id=r.zone_id
    where r.id=(s.address_snapshot->>'locality_id')::uuid and r.zone_id=s.zone_id and r.pin=s.address_snapshot->>'pin'
    and r.enabled and z.is_active and s.delivery_slot=any(case when r.slot is null then z.slots else array[r.slot] end)
    and public.taazivo_area_day(r.id,s.delivery_date)=s.delivery_date;
  if not found then
    raise exception 'Delivery no longer available. Review this payment for refund.' using errcode='22023';
  end if;
  if not exists(select 1 from public.taazivo_staff_roles where user_id=assigned and role='delivery_agent') then assigned:=null; end if;
  select array_agg((r->>'variant_id')::uuid) into lock_ids from jsonb_array_elements(s.items) r;
  perform 1 from public.product_variants where id = any(lock_ids) order by id for update;

  if exists(select 1 from jsonb_to_recordset(s.items) i(variant_id uuid,quantity integer,stock_reserved boolean)
    left join public.product_variants v on v.id=i.variant_id where v.id is null or v.stock<i.quantity or (v.stock is not null) is distinct from i.stock_reserved) then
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

create or replace function public.taazivo_pending_checkouts()
returns table(
  session_id uuid,
  customer_name text,
  customer_phone text,
  delivery_date date,
  total_paise integer,
  expires_at timestamptz,
  status text,
  customer_utr text,
  claimed_paid_at timestamptz,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select
    s.id,
    coalesce(s.address_snapshot->>'full_name', 'Customer'),
    coalesce(s.address_snapshot->>'phone', ''),
    s.delivery_date,
    s.total_paise,
    s.expires_at,
    case when (case when s.claimed_paid_at<s.expires_at then coalesce(s.review_until,s.expires_at) else s.expires_at end) <= now() then 'expired' else s.status end,
    s.customer_utr,
    s.claimed_paid_at,
    s.created_at
  from public.taazivo_checkout_sessions s
  where public.taazivo_phase6_access('finance')
    and s.status in ('pending', 'paid_claimed', 'expired')
    and s.verified_at is null and (s.claimed_paid_at is not null or s.created_at > now() - interval '30 days')
  order by (s.status = 'paid_claimed') desc, (s.expires_at > now()) desc, s.created_at desc
  limit 100;
$$;

-- Match the original charge. An approved shortage changes net value only.
create or replace function public.taazivo_guard_prepaid_fulfillment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.payment_method='upi' and (new.status not in ('new','cancelled') or new.payment_status='collected')
    and not exists(select from public.taazivo_upi_attempts a where a.order_id=new.id and a.verified_at is not null)
    and not exists(select from public.taazivo_checkout_sessions s where s.order_id=new.id and s.status='completed'
       and s.verified_at is not null and s.total_paise=new.subtotal_paise+new.delivery_fee_paise) then
   raise exception 'Verify the bank payment before releasing this order' using errcode='22023';
 end if;
 return new;
end; $$;
notify pgrst,'reload schema'; commit;
