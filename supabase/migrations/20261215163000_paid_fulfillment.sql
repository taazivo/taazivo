begin;
-- Only release verified prepaid orders into physical fulfillment.
create or replace function public.taazivo_packing_workspace(p_day date,p_order uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
  if not public.taazivo_fulfillment_access('packing') then raise exception 'Packing access required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.zone_name,x.delivery_slot,x.order_number),'[]') into output from (
    select o.id,o.order_number,o.delivery_date,o.delivery_slot,o.status,z.name as zone_name,
      o.address_snapshot->>'full_name' as customer_name,o.address_snapshot->>'locality' as locality,o.address_snapshot->>'pin' as pin,
      (select jsonb_agg(jsonb_build_object('variant_id',i.variant_id,'product_name',i.product_name,'pack_label',i.pack_label,'quantity',i.quantity,
        'packed_quantity',pl.packed_quantity,'quality',coalesce(pl.quality,'pending'),'issue',coalesce(pl.issue,''),
        'approved',pl.shortage_approved_at is not null) order by i.product_name,i.variant_id)
       from public.taazivo_order_items i left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
       where i.order_id=o.id) as lines
    from public.taazivo_orders o join public.taazivo_delivery_zones z on z.id=o.zone_id
    where o.payment_method='upi' and o.payment_status='collected' and o.status in ('ready_for_packing','packed','ready_for_dispatch')
      and (p_order is not null and o.id=p_order or p_order is null and o.delivery_date=p_day)
  ) x;
  return output;
end; $$;
create or replace function public.taazivo_delivery_workspace(p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare is_dispatch boolean:=public.taazivo_fulfillment_access('dispatch'); output jsonb;
begin
  if not is_dispatch and not public.taazivo_fulfillment_access('agent') then raise exception 'Delivery access required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.delivery_sequence nulls last,x.order_number),'[]') into output from (
    select o.id,o.order_number,o.delivery_date,o.delivery_slot,o.status,o.payment_status,o.total_paise,z.name as zone_name,
      ops.agent_id,ops.delivery_sequence,
      (o.address_snapshot - 'kind') as address_snapshot,
      (select e.event from public.taazivo_delivery_events e where e.order_id=o.id order by e.id desc limit 1) as last_event
    from public.taazivo_orders o join public.taazivo_order_ops ops on ops.order_id=o.id join public.taazivo_delivery_zones z on z.id=o.zone_id
    where o.payment_method='upi' and o.payment_status='collected' and o.delivery_date=p_day and (is_dispatch or ops.agent_id=auth.uid())
      and (o.status in ('ready_for_dispatch','out_for_delivery','delivered') or (is_dispatch and o.status='packed'))
  ) x;
  return output;
end; $$;
create or replace function public.taazivo_save_packing(p_order uuid,p_lines jsonb,p_finish boolean)
returns void language plpgsql security definer set search_path='' as $$
declare o public.taazivo_orders%rowtype; line record; required integer;
begin
  if not public.taazivo_fulfillment_access('packing') then raise exception 'Packing access required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(184237,4);
  select * into o from public.taazivo_orders where id=p_order for update;
  if not found or o.payment_method<>'upi' or o.payment_status<>'collected' or o.status<>'ready_for_packing' then raise exception 'This order is not ready for packing' using errcode='22023'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines)>100 or
    exists(select 1 from jsonb_to_recordset(p_lines) l(variant_id uuid) group by variant_id having count(*)>1) then
    raise exception 'Submit each ordered pack once' using errcode='22023'; end if;
  for line in select * from jsonb_to_recordset(p_lines) l(variant_id uuid,packed_quantity integer,quality text,issue text) loop
    select quantity into required from public.taazivo_order_items where order_id=p_order and variant_id=line.variant_id;
    if not found or line.packed_quantity is null or line.packed_quantity not between 0 and required or coalesce(line.quality,'') not in ('pending','passed','rejected')
      or coalesce(length(trim(line.issue)),0)>500 or
      (line.packed_quantity<required and line.quality<>'pending' and coalesce(length(trim(line.issue)),0)=0) then
      raise exception 'Check packed quantities and provide a reason for any shortage' using errcode='22023'; end if;
    insert into public.taazivo_packing_lines(order_id,variant_id,packed_quantity,quality,issue,updated_by)
    values(p_order,line.variant_id,line.packed_quantity,line.quality,coalesce(trim(line.issue),''),auth.uid())
    on conflict(order_id,variant_id) do update set packed_quantity=excluded.packed_quantity,quality=excluded.quality,issue=excluded.issue,
      shortage_approved_at=null,shortage_approved_by=null,updated_at=now(),updated_by=auth.uid()
    where (taazivo_packing_lines.packed_quantity,taazivo_packing_lines.quality,taazivo_packing_lines.issue) is distinct from
          (excluded.packed_quantity,excluded.quality,excluded.issue);
  end loop;
  if p_finish then
    update public.taazivo_orders set status='packed',updated_at=now() where id=p_order;
    insert into public.taazivo_order_history(order_id,actor_id,from_status,to_status) values(p_order,auth.uid(),o.status,'packed');
    perform public.taazivo_refresh_batch_requirements(o.batch_id);
  end if;
end; $$;
notify pgrst,'reload schema';
commit;
