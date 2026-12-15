begin;
-- A claim is evidence for review only. An unverified claim cannot reserve a
-- reference globally and block another customer's legitimate bank payment.
create function public.taazivo_submit_checkout_reference(p_session uuid,p_utr text default '')
returns void language plpgsql security definer set search_path='' as $$
declare s public.taazivo_checkout_sessions; ref text:=trim(p_utr);
begin
 select * into s from public.taazivo_checkout_sessions where id=p_session and customer_id=auth.uid() for update;
 if not found then raise exception 'Checkout session not found' using errcode='42501'; end if;
 if ref is null or ref !~ '^[A-Za-z0-9-]{8,100}$' then raise exception 'Enter a valid bank reference' using errcode='22023'; end if;
 if s.status in ('paid_claimed','completed') and lower(s.customer_utr)=lower(ref) then return; end if;
 if s.status<>'pending' or s.verified_at is not null or s.expires_at<=clock_timestamp() then
   raise exception 'This checkout is closed or already under review. Contact support if debited.' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||lower(ref),0));
 if exists(select from public.taazivo_checkout_sessions where customer_id=auth.uid() and id<>s.id and lower(customer_utr)=lower(ref)) then
   raise exception 'You already submitted this reference. Contact support.' using errcode='22023'; end if;
 update public.taazivo_checkout_sessions set status='paid_claimed',customer_utr=ref,claimed_paid_at=clock_timestamp(),updated_at=now() where id=s.id;
end; $$;
revoke all on function public.taazivo_submit_checkout_reference(uuid,text) from public,anon;
grant execute on function public.taazivo_submit_checkout_reference(uuid,text) to authenticated;

-- The deployed storefront still offers an optional reference. A blank submission
-- only queues a manual review. It cannot create an order or erase a prior claim.
create or replace function public.taazivo_mark_checkout_paid(p_session uuid,p_utr text default '')
returns void language plpgsql security definer set search_path='' as $$
declare
  s public.taazivo_checkout_sessions;
begin
  if nullif(trim(p_utr),'') is not null then
    perform public.taazivo_submit_checkout_reference(p_session,p_utr);
    return;
  end if;
  select * into s from public.taazivo_checkout_sessions
    where id=p_session and customer_id=auth.uid() for update;
  if not found then raise exception 'Checkout session not found' using errcode='42501'; end if;
  if s.status in ('paid_claimed','completed') then return; end if;
  if s.status<>'pending' or s.verified_at is not null or s.expires_at<=clock_timestamp() then
    raise exception 'Checkout closed. Contact support if debited.' using errcode='22023';
  end if;
  update public.taazivo_checkout_sessions set status='paid_claimed',
    claimed_paid_at=clock_timestamp(),updated_at=now() where id=s.id;
end; $$;
notify pgrst,'reload schema';
commit;
