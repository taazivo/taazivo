create function public.taazivo_admin_order_value()
returns table(day date, orders bigint, total_paise bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.taazivo_can_manage_orders() then
    raise exception 'Order management access required' using errcode = '42501';
  end if;
  return query
    with ordered as (
      select (o.created_at at time zone 'Asia/Kolkata')::date as business_day,
        count(*) as order_count, sum(o.total_paise)::bigint as value_paise
      from public.taazivo_orders o
      where o.created_at >= ((today - 6)::timestamp at time zone 'Asia/Kolkata')
        and o.created_at < ((today + 1)::timestamp at time zone 'Asia/Kolkata')
        and o.status <> 'cancelled'
      group by 1
    )
    select today - days.ago, coalesce(ordered.order_count, 0), coalesce(ordered.value_paise, 0)
    from generate_series(6, 0, -1) as days(ago)
    left join ordered on ordered.business_day = today - days.ago
    order by 1;
end;
$$;

revoke all on function public.taazivo_admin_order_value() from public, anon;
grant execute on function public.taazivo_admin_order_value() to authenticated;
