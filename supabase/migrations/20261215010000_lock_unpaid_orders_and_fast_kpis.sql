-- 1. Ensure no client can ever call taazivo_start_prepaid directly to create unpaid orders.
revoke all on function public.taazivo_start_prepaid(uuid,jsonb,text,uuid,jsonb) from public, anon, authenticated;

-- 2. Single-query aggregate for Orders page KPI cards (replaces scanning rows in JS).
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
    where delivery_date = p_day
  ) end;
$$;

revoke all on function public.taazivo_order_kpis(date) from public, anon;
grant execute on function public.taazivo_order_kpis(date) to authenticated;

notify pgrst, 'reload schema';
