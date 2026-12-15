begin;
-- Customers see only their own totals. Do not expose internal notes or staff identifiers.
create function public.taazivo_my_refunds(p_order uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('issued',e.refunded,'outstanding',greatest(0,e.paid-e.refunded-
  case when o.status='cancelled' then 0 else o.total_paise end,coalesce((
   select amount_paise from public.taazivo_refund_decisions where order_id=o.id and issued_at is null),0)))
 from public.taazivo_orders o cross join lateral (
  select coalesce(sum(amount_paise) filter(where kind='receipt'),0) paid,
         coalesce(sum(amount_paise) filter(where kind='refund'),0) refunded
  from public.taazivo_payment_entries where order_id=o.id
 ) e where o.id=p_order and o.customer_id=auth.uid()
$$;
revoke all on function public.taazivo_my_refunds(uuid) from public,anon;
grant execute on function public.taazivo_my_refunds(uuid) to authenticated;

create table public.taazivo_request_reviews (
 ticket_id uuid primary key references public.taazivo_support_tickets(id),
 deferred boolean not null, updated_at timestamptz not null, updated_by uuid not null
);
alter table public.taazivo_request_reviews enable row level security;
revoke all on public.taazivo_request_reviews from public,anon,authenticated;
grant select on public.taazivo_request_reviews to authenticated;
create policy taazivo_owner_demand on public.taazivo_request_reviews for select to authenticated using (public.taazivo_phase6_access('finance'));
create function public.taazivo_defer_requests(p_tickets uuid[],p_defer boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Owner required' using errcode='42501';end if;
 if coalesce(cardinality(p_tickets),0) not between 1 and 1000 or exists(
  select from unnest(p_tickets) as t(id) where not exists(select from public.taazivo_support_messages m where m.ticket_id=t.id
   and kind='customer' and m.body like 'Join the delivery waitlist (PIN %')) then
  raise exception 'Choose valid requests' using errcode='22023';end if;
 insert into public.taazivo_request_reviews(ticket_id,deferred,updated_at,updated_by)
 select distinct unnest(p_tickets),p_defer,now(),auth.uid()
 on conflict(ticket_id) do update set deferred=excluded.deferred,updated_at=now(),updated_by=auth.uid();
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
 values(auth.uid(),'area_requests_reviewed','{}',jsonb_build_object('tickets',p_tickets,'deferred',p_defer));
end; $$;
revoke all on function public.taazivo_defer_requests(uuid[],boolean) from public,anon;
grant execute on function public.taazivo_defer_requests(uuid[],boolean) to authenticated;
create or replace function public.taazivo_checkout_session_view(p_session uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id,
    'status', case when s.status in ('pending','paid_claimed') and s.expires_at <= now() then 'expired' else s.status end,
    'late_credit',s.verified_at is not null and s.order_id is null,
    'refunded',coalesce((select sum(d.amount_paise) from public.taazivo_refund_decisions d where d.session_id=s.id and d.issued_at is not null),0),
    'payable', s.status='pending' and s.expires_at > now(),
    'merchant_id', s.merchant_id,
    'merchant_name', s.merchant_name,
    'app_enabled', s.app_enabled,
    'qr_enabled', s.qr_enabled,
    'expires_at', s.expires_at,
    'delivery_date', s.delivery_date,
    'delivery_slot', s.delivery_slot,
    'zone_name', s.zone_name,
    'address_snapshot', s.address_snapshot,
    'items', s.items,
    'subtotal_paise', s.subtotal_paise,
    'delivery_fee_paise', s.delivery_fee_paise,
    'total_paise', s.total_paise,
    'customer_utr', s.customer_utr,
    'claimed_paid_at', s.claimed_paid_at,
    'order_id', s.order_id
  )
  from public.taazivo_checkout_sessions s
  where s.id = p_session and (s.customer_id = auth.uid() or public.taazivo_phase6_access('finance'));
$$;
notify pgrst,'reload schema';
commit;
