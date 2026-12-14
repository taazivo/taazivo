alter table public.taazivo_orders drop constraint taazivo_orders_payment_method_check,
  alter column payment_method set default 'upi',
  add constraint taazivo_orders_payment_method_check check (payment_method in ('cod','upi'));

create table public.taazivo_upi_settings (
  singleton boolean primary key default true check (singleton),
  merchant_id text not null check (merchant_id ~ '^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,40}$'),
  merchant_name text not null check (length(btrim(merchant_name)) between 1 and 100),
  app_enabled boolean not null,
  qr_enabled boolean not null
);
create table public.taazivo_upi_attempts (
  id uuid primary key,
  order_id uuid not null references public.taazivo_orders(id),
  merchant_id text not null,
  merchant_name text not null,
  app_enabled boolean not null,
  qr_enabled boolean not null,
  amount_paise integer not null check (amount_paise > 0),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  bank_reference text
);
create index taazivo_upi_attempt_order on public.taazivo_upi_attempts(order_id,created_at desc);
create unique index taazivo_upi_verified_order on public.taazivo_upi_attempts(order_id) where verified_at is not null;
alter table public.taazivo_upi_settings enable row level security;
alter table public.taazivo_upi_attempts enable row level security;
revoke all on public.taazivo_upi_settings,public.taazivo_upi_attempts from public,anon,authenticated;

create or replace function public.taazivo_place_order(p_address uuid,p_lines jsonb,p_slot text,p_request uuid,p_expected jsonb)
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
  if not exists(select 1 from public.taazivo_upi_settings where singleton and (app_enabled or qr_enabled)) then
    raise exception 'Online payment is temporarily unavailable' using errcode='22023';
  end if;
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
  insert into public.taazivo_orders(customer_id,request_key,address_snapshot,zone_id,batch_id,delivery_date,delivery_slot,subtotal_paise,delivery_fee_paise,payment_method)
  values(actor,p_request,quote->'address_snapshot',(quote->>'zone_id')::uuid,batch,(quote->>'delivery_date')::date,p_slot,
    (quote->>'subtotal_paise')::integer,(quote->>'delivery_fee_paise')::integer,'upi') returning id into saved;
  insert into public.taazivo_order_items(order_id,variant_id,product_slug,product_name,pack_label,unit,pack_size,quantity,price_paise,stock_reserved)
  select saved,r.* from jsonb_to_recordset(quote->'items')
    r(variant_id uuid,product_slug text,product_name text,pack_label text,unit text,pack_size integer,quantity integer,price_paise integer,stock_reserved boolean);
  update public.product_variants v set stock=v.stock-i.quantity
  from public.taazivo_order_items i where i.order_id=saved and i.variant_id=v.id and i.stock_reserved;
  insert into public.taazivo_order_ops(order_id) values(saved);
  insert into public.taazivo_order_history(order_id,actor_id,to_status) values(saved,actor,'new');
  return saved;
end; $$;


-- Checkout creates the order and its first attempt in one transaction.
revoke execute on function public.taazivo_place_order(uuid,jsonb,text,uuid,jsonb) from public,anon,authenticated;

create function public.taazivo_start_prepaid(p_address uuid,p_lines jsonb,p_slot text,p_request uuid,p_expected jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare saved uuid; checkout public.taazivo_orders; merchant public.taazivo_upi_settings; deadline timestamptz;
begin
  select * into merchant from public.taazivo_upi_settings where singleton and (app_enabled or qr_enabled);
  if not found then raise exception 'Online payment is temporarily unavailable' using errcode='22023'; end if;
  saved := public.taazivo_place_order(p_address,p_lines,p_slot,p_request,p_expected);
  select * into strict checkout from public.taazivo_orders where id=saved and customer_id=auth.uid();
  if checkout.payment_method <> 'upi' then raise exception 'Start a new prepaid checkout' using errcode='22023'; end if;
  select ((checkout.delivery_date-1)+order_cutoff) at time zone 'Asia/Kolkata' into strict deadline
    from public.taazivo_business_settings where singleton;
  if deadline <= clock_timestamp() then raise exception 'The verification deadline has passed. Review a new delivery slot.' using errcode='40001'; end if;
  insert into public.taazivo_upi_attempts(id,order_id,merchant_id,merchant_name,app_enabled,qr_enabled,amount_paise,expires_at)
    select gen_random_uuid(),saved,merchant.merchant_id,merchant.merchant_name,merchant.app_enabled,merchant.qr_enabled,checkout.total_paise,deadline
    where not exists(select 1 from public.taazivo_upi_attempts where order_id=saved);
  -- A repeated submission with the same request returns its existing attempt.
  return saved;
end;
$$;

create function public.taazivo_prepaid_view(p_order uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',a.id,'merchant_id',a.merchant_id,'merchant_name',a.merchant_name,
    'app_enabled',a.app_enabled,'qr_enabled',a.qr_enabled,'expires_at',a.expires_at,'amount_paise',a.amount_paise,
    'verified',a.verified_at is not null,'payable',o.status='new' and a.expires_at>now() and a.amount_paise=o.total_paise)
  from public.taazivo_orders o join public.taazivo_upi_attempts a on a.order_id=o.id
  where o.id=p_order and (o.customer_id=auth.uid() or public.taazivo_phase6_access('finance'))
  order by a.created_at desc,a.id desc limit 1;
$$;

create function public.taazivo_merchant_upi(p_entry jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if not public.taazivo_phase6_access('finance') then raise exception 'Owner access required' using errcode='42501'; end if;
  if p_entry is not null then
    insert into public.taazivo_upi_settings values(true,btrim(p_entry->>'merchant_id'),btrim(p_entry->>'merchant_name'),
      (p_entry->>'app_enabled')::boolean,(p_entry->>'qr_enabled')::boolean)
    on conflict (singleton) do update set merchant_id=excluded.merchant_id, merchant_name=excluded.merchant_name,
      app_enabled=excluded.app_enabled, qr_enabled=excluded.qr_enabled;
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
      values(auth.uid(),'merchant_upi_updated','{}',jsonb_build_object('app_enabled',p_entry->'app_enabled','qr_enabled',p_entry->'qr_enabled'));
  end if;
  select to_jsonb(s) into result from public.taazivo_upi_settings s where singleton;
  return result;
end;
$$;

create function public.taazivo_guard_prepaid_fulfillment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.payment_method='upi' and new.status not in ('new','cancelled') and not exists(
    select 1 from public.taazivo_upi_attempts a where a.order_id=new.id and a.verified_at is not null
  ) then raise exception 'Verify the bank payment before releasing this order' using errcode='22023'; end if;
  if new.payment_method='upi' and new.payment_status='collected' and not exists(
    select 1 from public.taazivo_upi_attempts a where a.order_id=new.id and a.verified_at is not null
  ) then raise exception 'Verify the bank payment first' using errcode='22023'; end if;
  return new;
end;
$$;
create trigger taazivo_guard_prepaid_fulfillment before update of status,payment_status on public.taazivo_orders
  for each row execute function public.taazivo_guard_prepaid_fulfillment();

create function public.taazivo_verify_prepaid(p_order uuid,p_attempt uuid,p_amount integer,p_reference text,p_late boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare o public.taazivo_orders; a public.taazivo_upi_attempts;
begin
  p_late := coalesce(p_late,false);
  if not public.taazivo_phase6_access('finance') then raise exception 'Owner access required' using errcode='42501'; end if;
  if coalesce(btrim(p_reference),'') !~ '^[A-Za-z0-9-]{8,100}$' then raise exception 'Enter the verified bank reference' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(184237,4);
  select * into o from public.taazivo_orders where id=p_order and payment_method='upi' for update;
  select * into a from public.taazivo_upi_attempts where id=p_attempt and order_id=p_order for update;
  if a.verified_at is not null and lower(a.bank_reference)=lower(btrim(p_reference)) and p_amount=o.total_paise then return; end if;
  if a.id is null or p_amount is distinct from a.amount_paise or p_amount is distinct from o.total_paise
    or (not p_late and (o.status <> 'new' or o.payment_status <> 'pending' or a.expires_at<=clock_timestamp()
      or exists(select 1 from public.taazivo_delivery_batches where id=o.batch_id and closed_at is not null)))
    or (p_late and (o.status <> 'cancelled' or o.payment_status <> 'cancelled')) then
    raise exception 'Payment must match the full order total and be verified before the deadline' using errcode='22023';
  end if;
  insert into public.taazivo_payment_entries(order_id,kind,method,amount_paise,reference,note,actor_id,request_key)
    values(o.id,'receipt','upi',o.total_paise,btrim(p_reference),case when p_late then 'Late payment verified. Refund separately.' else 'Verified against bank transaction' end,auth.uid(),a.id);
  update public.taazivo_upi_attempts set verified_at=now(),bank_reference=btrim(p_reference) where id=a.id;
  update public.taazivo_orders set status=case when p_late then 'cancelled' else 'confirmed' end,
    payment_status='collected',settled_method='upi',payment_collected_at=now(),updated_at=now() where id=o.id;
  if not p_late then
    insert into public.taazivo_order_history(order_id,actor_id,from_status,to_status) values(o.id,auth.uid(),'new','confirmed');
  end if;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
    values(auth.uid(),'prepaid_verified','{}',jsonb_build_object('order_id',o.id,'attempt_id',a.id,'amount_paise',o.total_paise));
end;
$$;

revoke all on function public.taazivo_guard_prepaid_fulfillment(),public.taazivo_start_prepaid(uuid,jsonb,text,uuid,jsonb),
  public.taazivo_prepaid_view(uuid),public.taazivo_merchant_upi(jsonb),public.taazivo_verify_prepaid(uuid,uuid,integer,text,boolean) from public,anon;
grant execute on function public.taazivo_start_prepaid(uuid,jsonb,text,uuid,jsonb),
  public.taazivo_prepaid_view(uuid),public.taazivo_merchant_upi(jsonb),public.taazivo_verify_prepaid(uuid,uuid,integer,text,boolean) to authenticated;

create function public.taazivo_expire_batch_prepayments()
returns trigger language plpgsql security definer set search_path='' as $$
declare pending_id uuid;
begin
  if old.closed_at is not null or new.closed_at is null then return new; end if;
  for pending_id in select id from public.taazivo_orders
    where batch_id=new.id and payment_method='upi' and status='new' and payment_status='pending' for update loop
    update public.product_variants v set stock=v.stock+i.quantity
      from public.taazivo_order_items i where i.order_id=pending_id and i.variant_id=v.id and i.stock_reserved and v.stock is not null;
    update public.taazivo_orders set status='cancelled',payment_status='cancelled',updated_at=now() where id=pending_id;
    insert into public.taazivo_order_history(order_id,from_status,to_status) values(pending_id,'new','cancelled');
  end loop;
  return new;
end;
$$;
revoke all on function public.taazivo_expire_batch_prepayments() from public,anon,authenticated;
create trigger taazivo_expire_batch_prepayments after update of closed_at on public.taazivo_delivery_batches
  for each row execute function public.taazivo_expire_batch_prepayments();

create function public.taazivo_pending_prepayments()
returns table(order_id uuid, order_number text, attempt_id uuid, total_paise integer, expires_at timestamptz, late boolean)
language sql stable security definer set search_path='' as $$
  select o.id,o.order_number::text,a.id,o.total_paise,a.expires_at,o.status='cancelled'
  from public.taazivo_orders o join public.taazivo_upi_attempts a on o.id=a.order_id
  where public.taazivo_phase6_access('finance')
    and ((o.status='new' and o.payment_status='pending')
      or (o.status='cancelled' and o.payment_status='cancelled' and a.expires_at>now()-interval '30 days'))
  order by (o.status='cancelled'),a.expires_at,a.created_at desc limit 100;
$$;
revoke all on function public.taazivo_pending_prepayments() from public,anon;
grant execute on function public.taazivo_pending_prepayments() to authenticated;

create or replace function public.taazivo_delivery_step(p_order uuid,p_request uuid,p_event text,p_note text,p_cash integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); office boolean:=public.taazivo_fulfillment_access('dispatch'); o public.taazivo_orders%rowtype;
  next_status text; next_day date; next_batch uuid; cutoff time; previous_event text;
begin
  if not office and not public.taazivo_fulfillment_access('agent') then raise exception 'Delivery access required' using errcode='42501'; end if;
  if p_cash is not null or p_event='cod_collected' then
    raise exception 'Delivery staff cannot collect payments' using errcode='42501';
  end if;
  if p_request is null or coalesce(p_event,'') not in ('ready_for_dispatch','out_for_delivery','delivered','failed','customer_unavailable','rescheduled')
    or coalesce(length(trim(p_note)),0)>500 then raise exception 'Check the selected delivery action' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(184237,4);
  select orders.* into o from public.taazivo_orders orders join public.taazivo_order_ops ops on ops.order_id=orders.id
    where orders.id=p_order and (office or ops.agent_id=actor) for update of orders;
  if not found then raise exception 'This delivery is not assigned to you' using errcode='42501'; end if;
  if exists(select 1 from public.taazivo_delivery_events where request_key=p_request and order_id=p_order and actor_id=actor) then return; end if;
  next_status:=o.status;
  next_day:=o.delivery_date;
  next_batch:=o.batch_id;
  if p_event='ready_for_dispatch' then
    if not office or o.status<>'packed' then raise exception 'Only dispatch staff can release a packed order' using errcode='22023'; end if;
    perform public.taazivo_change_orders(array[p_order],'{"status":"ready_for_dispatch"}');
    return;
  elsif p_event='out_for_delivery' then
    if o.status<>'ready_for_dispatch' then raise exception 'The order is not ready for dispatch' using errcode='22023'; end if;
    next_status:='out_for_delivery';
  elsif p_event='delivered' then
    if o.status<>'out_for_delivery' then raise exception 'Start the delivery before marking it delivered' using errcode='22023'; end if;
    next_status:='delivered';
  elsif p_event in ('failed','customer_unavailable') then
    if o.status<>'out_for_delivery' or coalesce(length(trim(p_note)),0)=0 then raise exception 'Record a reason for the unsuccessful delivery' using errcode='22023'; end if;
    next_status:='ready_for_dispatch';
  elsif p_event='rescheduled' then
    select event into previous_event from public.taazivo_delivery_events where order_id=p_order order by id desc limit 1;
    if o.status not in ('ready_for_dispatch','out_for_delivery') or (not office and o.status='ready_for_dispatch' and
      coalesce(previous_event,'') not in ('failed','customer_unavailable')) or coalesce(length(trim(p_note)),0)=0 then
      raise exception 'Record a delivery issue before rescheduling' using errcode='22023'; end if;
    select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
    next_day:=public.taazivo_next_zone_date(o.zone_id,greatest(o.delivery_date+1,public.taazivo_first_delivery_day(clock_timestamp(),cutoff)));
    if next_day is null then raise exception 'No upcoming delivery batch has space' using errcode='22023'; end if;
    insert into public.taazivo_delivery_batches(zone_id,delivery_date) values(o.zone_id,next_day)
      on conflict(zone_id,delivery_date) do update set delivery_date=excluded.delivery_date returning id into next_batch;
    next_status:='ready_for_dispatch';
  end if;
  update public.taazivo_orders set status=next_status,delivery_date=next_day,batch_id=next_batch,
    delivery_slot=case when p_event='rescheduled' and not (delivery_slot=any(z.slots)) then z.slots[1] else delivery_slot end,
    updated_at=now()
    from public.taazivo_delivery_zones z where taazivo_orders.id=p_order and z.id=o.zone_id;
  if next_status<>o.status then
    insert into public.taazivo_order_history(order_id,actor_id,from_status,to_status) values(p_order,actor,o.status,next_status);
  end if;
  insert into public.taazivo_delivery_events(order_id,request_key,actor_id,event,note,previous_delivery_date,delivery_date)
  values(p_order,p_request,actor,p_event,coalesce(trim(p_note),''),o.delivery_date,next_day);
  if next_batch<>o.batch_id then
    perform public.taazivo_refresh_batch_requirements(o.batch_id);
    perform public.taazivo_refresh_batch_requirements(next_batch);
  end if;
end; $$;

create function public.taazivo_retry_prepaid(p_order uuid,p_request uuid)
returns void language plpgsql security definer set search_path='' as $$
declare latest public.taazivo_upi_attempts; o public.taazivo_orders;
begin
  select * into o from public.taazivo_orders where id=p_order and customer_id=auth.uid() for update;
  if o.id is null then raise exception 'Order access required' using errcode='42501'; end if;
  if exists(select 1 from public.taazivo_upi_attempts where id=p_request and order_id=p_order) then return; end if;
  select * into latest from public.taazivo_upi_attempts where order_id=p_order order by created_at desc,id desc limit 1;
  if latest.id is null or o.status <> 'new' or latest.amount_paise <> o.total_paise or latest.expires_at<=clock_timestamp() then
    raise exception 'This order is no longer payable' using errcode='22023';
  end if;
  if latest.created_at>clock_timestamp()-interval '20 seconds' then
    raise exception 'Wait twenty seconds before generating another payment reference' using errcode='22023';
  end if;
  insert into public.taazivo_upi_attempts(id,order_id,merchant_id,merchant_name,app_enabled,qr_enabled,amount_paise,expires_at)
    values(p_request,p_order,latest.merchant_id,latest.merchant_name,latest.app_enabled,latest.qr_enabled,latest.amount_paise,latest.expires_at);
end;
$$;
revoke all on function public.taazivo_retry_prepaid(uuid,uuid) from public,anon;
grant execute on function public.taazivo_retry_prepaid(uuid,uuid) to authenticated;
