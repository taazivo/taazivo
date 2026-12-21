begin;
alter table public.taazivo_upi_settings add column instructions text not null default '' check(length(instructions)<=300);
alter table public.taazivo_checkout_sessions
 add column instructions text not null default '',
 add column claim_decision text check(claim_decision in ('rejected','correction')),
 add column upi_channel text check(upi_channel in ('gpay','phonepe','paytm','qr'));

-- Preserve the original session and order creation routines, including stock and cutoff checks.
create function taazivo_internal.guard_checkout() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
   select instructions into strict new.instructions from public.taazivo_upi_settings
    where singleton and merchant_id=new.merchant_id and merchant_name=new.merchant_name;
   return new;
 end if;
 if (new.merchant_id,new.merchant_name,new.items,new.total_paise,new.subtotal_paise,new.delivery_fee_paise,new.customer_id,new.instructions)
 is distinct from (old.merchant_id,old.merchant_name,old.items,old.total_paise,old.subtotal_paise,old.delivery_fee_paise,old.customer_id,old.instructions)
 then raise exception 'Checkout snapshot is immutable' using errcode='22023'; end if;
 if new.order_id is not null and old.order_id is null and
   (old.claim_decision is not null or old.claimed_paid_at is null or nullif(old.customer_utr,'') is null
    or lower(old.customer_utr) is distinct from lower(new.bank_reference)) then
   raise exception 'A matching submitted UTR is required. Request a correction or record a refund.' using errcode='22023';
 end if;
 if old.verified_at is null and new.verified_at is not null then
   insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
   values(auth.uid(),'checkout_bank_match','{}',jsonb_build_object('session',new.id,'order',new.order_id,
     'paise',new.total_paise,'bank',new.bank_reference,'utr',new.customer_utr));
 end if;
 return new;
end $$;
revoke all on function taazivo_internal.guard_checkout() from public,anon,authenticated;
create trigger guard_checkout before insert or update on public.taazivo_checkout_sessions
 for each row execute function taazivo_internal.guard_checkout();

-- Serialize claims with bank review. An owner can release a mistaken claim without erasing its audit trail.
create index taazivo_checkout_utr_lookup on public.taazivo_checkout_sessions(lower(customer_utr));
create function public.taazivo_claim_upi(p_session uuid,p_utr text,p_channel text)
returns void language plpgsql security definer set search_path='' as $$
declare s public.taazivo_checkout_sessions; ref text:=trim(p_utr);
begin
 if coalesce(ref,'') !~ '^[0-9]{12}$' and not (ref ~ '^[A-Za-z0-9][A-Za-z0-9-]{6,33}[A-Za-z0-9]$' and ref ~ '[0-9]' and ref ~ '[A-Za-z]') then
  raise exception 'Enter the 12-digit UTR or alphanumeric bank reference.' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(184237,4);
 select * into s from public.taazivo_checkout_sessions where id=p_session and customer_id=auth.uid() for update;
 if not found then raise exception 'Checkout session not found' using errcode='42501'; end if;
 if s.claimed_paid_at is not null and lower(s.customer_utr)=lower(ref) and s.claim_decision is null then return; end if;
 if s.verified_at is not null or s.claim_decision='rejected' or
   (s.claim_decision is null and (s.status<>'pending' or s.expires_at<=clock_timestamp())) then
   raise exception 'Checkout closed or under review. Contact support if debited.' using errcode='22023'; end if;
 if (p_channel is not null and p_channel not in ('gpay','phonepe','paytm','qr')) or (p_channel='qr' and not s.qr_enabled) or (p_channel<>'qr' and not s.app_enabled) then
  raise exception 'Payment method unavailable' using errcode='22023'; end if;
 if exists(select from public.taazivo_checkout_sessions where id<>s.id and
     ((claim_decision is null and lower(customer_utr)=lower(ref)) or lower(bank_reference)=lower(ref)))
    or exists(select from public.taazivo_payment_entries where lower(reference)=lower(ref))
    or exists(select from public.taazivo_refund_decisions where lower(reference)=lower(ref))
    or exists(select from public.taazivo_upi_attempts where lower(bank_reference)=lower(ref)) then
   raise exception 'Reference already used. Contact support if debited.' using errcode='22023'; end if;
 update public.taazivo_checkout_sessions set status='paid_claimed',customer_utr=ref,upi_channel=p_channel,
   claim_decision=null,claimed_paid_at=clock_timestamp(),updated_at=now() where id=s.id;
end $$;
create or replace function public.taazivo_submit_checkout_reference(p_session uuid,p_utr text default '')
returns void language sql security definer set search_path='' as $$
 select public.taazivo_claim_upi(p_session,p_utr,null);
$$;
create or replace function public.taazivo_mark_checkout_paid(p_session uuid,p_utr text default '')
returns void language sql security definer set search_path='' as $$
 select public.taazivo_claim_upi(p_session,p_utr,null);
$$;
create function public.taazivo_decide_claim(p_session uuid,p_decision text,p_note text)
returns void language plpgsql security definer set search_path='' as $$
declare s public.taazivo_checkout_sessions;
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Owner required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(184237,4);
 select * into s from public.taazivo_checkout_sessions where id=p_session for update;
 if not found or s.claimed_paid_at is null or s.verified_at is not null or coalesce(p_decision,'') not in ('rejected','correction')
   or coalesce(length(trim(p_note)),0) not between 1 and 500 then
   raise exception 'Select a submitted transfer and explain the decision' using errcode='22023'; end if;
 update public.taazivo_checkout_sessions set claim_decision=p_decision,review_note=trim(p_note),updated_at=now() where id=s.id;
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
 values(auth.uid(),'checkout_'||p_decision,jsonb_build_object('utr',s.customer_utr,'submitted',s.claimed_paid_at),
 jsonb_build_object('session',s.id,'note',trim(p_note),'paise',s.total_paise));
end $$;
create function public.taazivo_my_checkouts() returns table(id uuid,total_paise integer,state text)
language sql stable security definer set search_path='' as $$
 select s.id,s.total_paise,case when s.verified_at is not null then
  case when (select sum(d.amount_paise) from public.taazivo_refund_decisions d where d.session_id=s.id and d.issued_at is not null)>=s.total_paise then 'Refunded' else 'Refund pending' end
 when s.claim_decision='rejected' then 'Rejected' when s.claim_decision='correction' then 'Correction requested'
 when s.claimed_paid_at is not null and now()>=coalesce(s.review_until,s.expires_at) then 'Expired · bank review' when s.claimed_paid_at is not null then 'Pending verification' else 'Awaiting payment' end
 from public.taazivo_checkout_sessions s where s.customer_id=auth.uid() and s.order_id is null
 and (s.claimed_paid_at is not null or (s.status='pending' and s.expires_at>now()) or s.verified_at is not null) order by s.created_at desc
$$;
create function public.taazivo_payment_history(p_session uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_agg(jsonb_build_object('at',a.created_at,'staff',coalesce(t.display_name,u.raw_user_meta_data->>'full_name',u.email,'Owner'),
 'action',a.action,'details',a.new_value,'previous',a.previous_value) order by a.id desc)
 from public.taazivo_admin_audit a left join public.taazivo_team_profiles t on t.user_id=a.actor_id left join auth.users u on u.id=a.actor_id
 where public.taazivo_phase6_access('finance') and a.new_value->>'session'=p_session::text and a.action like 'checkout_%'
$$;
revoke all on function public.taazivo_payment_history(uuid),public.taazivo_my_checkouts(),public.taazivo_claim_upi(uuid,text,text),public.taazivo_decide_claim(uuid,text,text) from public,anon;
grant execute on function public.taazivo_payment_history(uuid),public.taazivo_my_checkouts(),public.taazivo_claim_upi(uuid,text,text),public.taazivo_decide_claim(uuid,text,text) to authenticated;
create or replace function public.taazivo_merchant_upi(p_entry jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; previous jsonb;
begin
  if not public.taazivo_phase6_access('finance') then raise exception 'Owner access required' using errcode='42501'; end if;
  if p_entry is not null then
    if not exists(select from jsonb_array_elements(coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->'amr','[]'::jsonb)) m
      where m->>'method'='password' and to_timestamp((m->>'timestamp')::bigint) between now()-interval '5 minutes' and now()+interval '10 seconds') then
      raise exception 'Sign in again before changing the payment destination' using errcode='42501';
    end if;
    select to_jsonb(s) into previous from public.taazivo_upi_settings s where singleton for update;
    insert into public.taazivo_upi_settings(singleton,merchant_id,merchant_name,app_enabled,qr_enabled,instructions) values(true,btrim(p_entry->>'merchant_id'),btrim(p_entry->>'merchant_name'),
      (p_entry->>'app_enabled')::boolean,(p_entry->>'qr_enabled')::boolean,coalesce(trim(p_entry->>'instructions'),''))
    on conflict (singleton) do update set merchant_id=excluded.merchant_id, merchant_name=excluded.merchant_name,
      app_enabled=excluded.app_enabled, qr_enabled=excluded.qr_enabled, instructions=excluded.instructions;
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
      values(auth.uid(),'merchant_upi_updated',coalesce(previous,'{}'),jsonb_build_object('merchant_id',p_entry->>'merchant_id','merchant_name',p_entry->>'merchant_name','app_enabled',p_entry->'app_enabled','qr_enabled',p_entry->'qr_enabled','instructions',p_entry->>'instructions'));
  end if;
  select to_jsonb(s) into result from public.taazivo_upi_settings s where singleton;
  return result;
end;
$$;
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
    'order_id',s.order_id,'instructions',s.instructions,'channel',s.upi_channel,'decision',s.claim_decision,
    'review_closed',s.claimed_paid_at is not null and now()>=coalesce(s.review_until,s.expires_at),
    'review_note',case when public.taazivo_phase6_access('finance') then s.review_note end,
    'bank_received_at',case when public.taazivo_phase6_access('finance') then s.bank_received_at end,'bank_reference',case when public.taazivo_phase6_access('finance') then s.bank_reference end
  )
  from public.taazivo_checkout_sessions s
  where s.id = p_session and (s.customer_id = auth.uid() or public.taazivo_phase6_access('finance'));
$$;
-- Owner register includes matched and outstanding sessions. Keep the workday queue unchanged.
create function public.taazivo_checkout_register()
returns table(session_id uuid, customer_name text,customer_phone text,delivery_date date,total_paise integer,
 expires_at timestamptz,status text,customer_utr text,claimed_paid_at timestamptz,created_at timestamptz,
 channel text,order_number text,bank_reference text)
language sql stable security definer set search_path='' as $$
 select s.id,s.address_snapshot->>'full_name',s.address_snapshot->>'phone',s.delivery_date,s.total_paise,
 s.expires_at,case when s.order_id is not null then 'verified' when s.verified_at is not null then 'late'
 when s.claim_decision is not null then s.claim_decision
 when (case when s.claimed_paid_at<s.expires_at then coalesce(s.review_until,s.expires_at) else s.expires_at end)<=now() then 'expired'
 else s.status end,s.customer_utr,s.claimed_paid_at,s.created_at,s.upi_channel,o.order_number,s.bank_reference
 from public.taazivo_checkout_sessions s left join public.taazivo_orders o on o.id=s.order_id
 where public.taazivo_phase6_access('finance') order by s.created_at desc,s.id
$$;
revoke all on function public.taazivo_checkout_register() from public,anon;
grant execute on function public.taazivo_checkout_register() to authenticated;
notify pgrst,'reload schema';
commit;
