-- 1. Add 15-minute verification buffer before daily order cutoff so near-cutoff UPI orders
--    schedule for the following delivery cycle instead of risking immediate auto-cancellation.
create or replace function public.taazivo_first_delivery_day(p_now timestamptz, p_cutoff time)
returns date language sql stable set search_path = '' as $$
  select (p_now at time zone 'Asia/Kolkata')::date +
    case when (p_now at time zone 'Asia/Kolkata')::time < (p_cutoff - interval '15 minutes') then 1 else 2 end;
$$;

-- 2. Allow customers to cancel their own 'new' or 'confirmed' orders before batch closure.
create or replace function public.taazivo_cancel_order(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  o public.taazivo_orders%rowtype;
  batch_closed timestamptz;
begin
  if actor is null then raise exception 'Sign in to cancel an order' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(184237, 4);
  select * into o from public.taazivo_orders where id = p_order and customer_id = actor for update;
  if not found then raise exception 'Order not found' using errcode = '42501'; end if;
  if o.status not in ('new', 'confirmed') then
    raise exception 'Orders in packing or delivery cannot be cancelled online. Contact support.' using errcode = '22023';
  end if;
  select closed_at into batch_closed from public.taazivo_delivery_batches where id = o.batch_id;
  if batch_closed is not null then
    raise exception 'The order cutoff for this delivery batch has passed. Contact support.' using errcode = '22023';
  end if;
  update public.product_variants v set stock = v.stock + i.quantity
    from public.taazivo_order_items i
    where i.order_id = o.id and i.variant_id = v.id and i.stock_reserved and v.stock is not null;
  update public.taazivo_orders
    set status = 'cancelled',
        payment_status = case when payment_status = 'collected' then 'collected' else 'cancelled' end,
        updated_at = now()
    where id = o.id;
  insert into public.taazivo_order_history(order_id, actor_id, from_status, to_status)
    values (o.id, actor, o.status, 'cancelled');
  perform public.taazivo_refresh_batch_requirements(o.batch_id);
end;
$$;

revoke all on function public.taazivo_cancel_order(uuid) from public, anon;
grant execute on function public.taazivo_cancel_order(uuid) to authenticated;

-- 3. Add covering indexes for key unindexed foreign keys flagged by Performance Advisor.
create index if not exists categories_parent_id_idx on public.categories(parent_id);
create index if not exists taazivo_orders_zone_id_idx on public.taazivo_orders(zone_id);
create index if not exists taazivo_order_items_variant_id_idx on public.taazivo_order_items(variant_id);
create index if not exists taazivo_support_tickets_order_id_idx on public.taazivo_support_tickets(order_id);
create index if not exists taazivo_support_tickets_assigned_to_idx on public.taazivo_support_tickets(assigned_to);
create index if not exists taazivo_reviews_author_id_idx on public.taazivo_reviews(author_id);
create index if not exists taazivo_payment_entries_actor_id_idx on public.taazivo_payment_entries(actor_id);
create index if not exists taazivo_inventory_movements_order_id_idx on public.taazivo_inventory_movements(order_id);
create index if not exists taazivo_batch_requirements_variant_id_idx on public.taazivo_batch_requirements(variant_id);
create index if not exists taazivo_purchase_receipts_variant_id_idx on public.taazivo_purchase_receipts(variant_id);
create index if not exists taazivo_purchase_receipts_supplier_id_idx on public.taazivo_purchase_receipts(supplier_id);
