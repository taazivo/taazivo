begin;
-- Lock the same order set as the individual editor and reject stale queue selections as a unit.
create function public.taazivo_dispatch_selection(p_day date,p_rows jsonb,p_agent uuid,p_release boolean)
returns integer language plpgsql security definer set search_path='' as $$
declare
  picked uuid[]:='{}';
  item record;
  changes jsonb:='{}';
begin
  if public.taazivo_can_manage_orders() is not true then
    raise exception 'Order management access required' using errcode='42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or p_day is null or
    (p_agent is null and p_release is not true) then
    raise exception 'Choose a delivery date and action' using errcode='22023';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 100 or octet_length(p_rows::text)>22000 then
    raise exception 'Select up to 100 packed orders' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(184237,4);
  for item in
    select o.id,o.zone_id,coalesce(p_agent,ops.agent_id) as assigned
    from jsonb_to_recordset(p_rows) as s(id uuid,status text,agent_id uuid)
    join public.taazivo_orders o on o.id=s.id
    join public.taazivo_order_ops ops on ops.order_id=o.id
    where o.status=s.status and ops.agent_id is not distinct from s.agent_id
      and o.delivery_date=p_day and o.archived_at is null
      and o.status in ('packed','ready_for_dispatch')
      and o.payment_method='upi' and o.payment_status='collected'
    order by o.id for update of o,ops
  loop
    if item.id=any(picked) then raise exception 'Duplicate order' using errcode='22023'; end if;
    if not exists(
      select 1 from public.taazivo_delivery_agents() a
      left join public.taazivo_agent_profiles ap on ap.user_id=a.id
      where a.id=item.assigned and coalesce(ap.available,true)
        and (coalesce(cardinality(ap.zone_ids),0)=0 or item.zone_id=any(ap.zone_ids))
    ) then
      raise exception 'Assign an available agent for each selected area' using errcode='22023';
    end if;
    picked:=array_append(picked,item.id);
  end loop;
  if cardinality(picked)<>jsonb_array_length(p_rows) then
    raise exception 'The delivery queue changed. Refresh and select the orders again.' using errcode='40001';
  end if;
  if p_agent is not null then changes:=jsonb_build_object('agent_id',p_agent); end if;
  if p_release then changes:=changes||'{"status":"ready_for_dispatch"}'::jsonb; end if;
  return public.taazivo_change_orders(picked,changes);
end; $$;
revoke all on function public.taazivo_dispatch_selection(date,jsonb,uuid,boolean) from public,anon,authenticated;
grant execute on function public.taazivo_dispatch_selection(date,jsonb,uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
