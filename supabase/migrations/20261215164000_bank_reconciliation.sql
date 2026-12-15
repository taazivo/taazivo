begin;
-- Cost is private and immutable. Missing historic costs remain unknown.
create table public.taazivo_sale_costs (
 order_id uuid references public.taazivo_orders, variant_id uuid references public.product_variants,
 cost_paise integer not null, primary key(order_id,variant_id)
);
alter table public.taazivo_sale_costs enable row level security;
revoke all on public.taazivo_sale_costs from anon,authenticated,public;
create function public.taazivo_snapshot_cost() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.taazivo_sale_costs
 select new.order_id,new.variant_id,cost_paise from public.taazivo_variant_costs
 where variant_id=new.variant_id and cost_paise is not null;
 return new;
end; $$;
revoke all on function public.taazivo_snapshot_cost() from public,anon,authenticated;
create trigger taazivo_snapshot_cost after insert on public.taazivo_order_items
 for each row execute function public.taazivo_snapshot_cost();

create table public.taazivo_refund_decisions (
 id uuid primary key, order_id uuid references public.taazivo_orders,
 session_id uuid references public.taazivo_checkout_sessions,
 amount_paise integer not null check(amount_paise>0), reason text not null,
 approved_by uuid not null, approved_at timestamptz default now() not null,
 issued_at timestamptz, issued_by uuid, reference text,
 check(num_nonnulls(order_id,session_id)=1)
);
create unique index taazivo_pending_order_refund on public.taazivo_refund_decisions(order_id) where issued_at is null;
create unique index taazivo_pending_session_refund on public.taazivo_refund_decisions(session_id) where issued_at is null;
create unique index taazivo_issued_reference on public.taazivo_refund_decisions(lower(reference));
alter table public.taazivo_refund_decisions enable row level security;
revoke all on public.taazivo_refund_decisions from public,anon,authenticated;

create function public.taazivo_approve_refund(p_request uuid,p_target uuid,p_late boolean,p_amount integer,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare balance bigint;
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Owner required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(184237,4);
 if exists(select from public.taazivo_refund_decisions where id=p_request and coalesce(order_id,session_id)=p_target
   and (session_id is not null)=p_late and amount_paise=p_amount and reason=trim(p_reason)) then return;end if;
 if p_late then
  select total_paise-coalesce((select sum(amount_paise) from public.taazivo_refund_decisions where session_id=p_target),0)
   into balance from public.taazivo_checkout_sessions where id=p_target and verified_at is not null and order_id is null and status='expired';
 else
  select sum(case kind when 'receipt' then amount_paise when 'refund' then -amount_paise else 0 end)
   into balance from public.taazivo_payment_entries where order_id=p_target;
 end if;
 if p_amount is null or p_amount not between 1 and coalesce(balance,0) or length(trim(coalesce(p_reason,''))) not between 1 and 500 then
  raise exception 'Check the refund balance and reason' using errcode='22023';end if;
 insert into public.taazivo_refund_decisions(id,order_id,session_id,amount_paise,reason,approved_by)
 values(p_request,case when not p_late then p_target end,case when p_late then p_target end,p_amount,trim(p_reason),auth.uid());
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
 values(auth.uid(),'refund_approved','{}',jsonb_build_object('target',p_target,'approval',p_request,'amount_paise',p_amount));
end; $$;

create function public.taazivo_issue_refund(p_id uuid,p_amount integer,p_reference text)
returns void language plpgsql security definer set search_path='' as $$
declare d public.taazivo_refund_decisions; ref text:=trim(p_reference);
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Owner required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(184237,4);
 select * into d from public.taazivo_refund_decisions where id=p_id for update;
 if not found or p_amount is distinct from d.amount_paise or coalesce(ref,'') !~ '^[A-Za-z0-9-]{8,100}$' then
  raise exception 'Match the approval amount and enter the bank refund reference' using errcode='22023';end if;
 if d.issued_at is not null and lower(d.reference)=lower(ref) then return;end if;
 if d.issued_at is not null or exists(select from public.taazivo_payment_entries where lower(reference)=lower(ref))
    or exists(select from public.taazivo_checkout_sessions where lower(bank_reference)=lower(ref) and verified_at is not null) then
  raise exception 'Refund or reference already recorded' using errcode='22023';end if;
 if d.order_id is not null then
  perform public.taazivo_write_payment(d.order_id,p_id,'refund','upi',p_amount,ref,d.reason);
 end if;
 update public.taazivo_refund_decisions set issued_by=auth.uid(),issued_at=now(),reference=ref where id=p_id;
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
 values(auth.uid(),'refund_issued','{}',jsonb_build_object('approval',p_id,'amount_paise',p_amount));
end; $$;

create function public.taazivo_refund_register()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Owner required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(t) order by t.recorded_at desc) from (
  select o.id, o.order_number as label,false as late,e.amount_paise as paid,
    case when o.status='cancelled' then 0 else o.total_paise end as net,e.recorded_at,
    coalesce((select sum(amount_paise) from public.taazivo_payment_entries where order_id=o.id and kind='refund'),0) as refunded,
    (select jsonb_agg(to_jsonb(d) order by approved_at desc) from public.taazivo_refund_decisions d where d.order_id=o.id) as decisions
  from public.taazivo_orders o join public.taazivo_payment_entries e on e.order_id=o.id and e.kind='receipt'
  where o.status='cancelled' or o.total_paise<e.amount_paise or exists(select from public.taazivo_refund_decisions where order_id=o.id)
     or exists(select from public.taazivo_payment_entries where kind='refund' and order_id=o.id)
  union all
  select s.id, 'Late · '||s.bank_reference,true,s.total_paise,0,s.verified_at,
    coalesce((select sum(amount_paise) from public.taazivo_refund_decisions where session_id=s.id and issued_at is not null),0),
    (select jsonb_agg(to_jsonb(d) order by approved_at desc) from public.taazivo_refund_decisions d where d.session_id=s.id)
  from public.taazivo_checkout_sessions s where s.verified_at is not null and s.status='expired' and s.order_id is null
 ) t),'[]'::jsonb);
end; $$;

-- Only the issuance RPC can call the original ledger writer for refunds.
alter function public.taazivo_record_payment(uuid,uuid,text,text,integer,text,text) rename to taazivo_write_payment;
revoke all on function public.taazivo_write_payment(uuid,uuid,text,text,integer,text,text) from public,anon,authenticated;
create function public.taazivo_record_payment(p_order uuid,p_request uuid,p_kind text,p_method text,p_amount integer,p_reference text,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 if p_kind='refund' or p_method<>'upi' then raise exception 'Use an approved prepaid refund' using errcode='22023';end if;
 return public.taazivo_write_payment(p_order,p_request,p_kind,p_method,p_amount,p_reference,p_note);
end; $$;
create or replace function public.taazivo_finance_report(p_from date,p_to date,p_period text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Finance access required' using errcode='42501'; end if;
 if p_from is null or p_to is null or p_to-p_from not between 0 and 366 or coalesce(p_period,'') not in ('day','week','month') then
   raise exception 'Select a reporting range up to 367 days' using errcode='22023'; end if;
 with entries as (
   select amount_paise,kind,method,(recorded_at at time zone 'Asia/Kolkata')::date as day from public.taazivo_payment_entries
   where recorded_at>=p_from::timestamp at time zone 'Asia/Kolkata' and recorded_at<(p_to+1)::timestamp at time zone 'Asia/Kolkata'
  union all select total_paise,'receipt','upi',(verified_at at time zone 'Asia/Kolkata')::date from public.taazivo_checkout_sessions
   where order_id is null and status='expired' and (verified_at at time zone 'Asia/Kolkata')::date between p_from and p_to
  union all select amount_paise,'refund','upi',(issued_at at time zone 'Asia/Kolkata')::date from public.taazivo_refund_decisions
   where session_id is not null and (issued_at at time zone 'Asia/Kolkata')::date between p_from and p_to
 ), expenses as (select * from public.taazivo_operating_expenses where expense_date between p_from and p_to),
 purchases as (select * from public.taazivo_purchase_receipts where receive_date between p_from and p_to),
 sales as (
   select o.id,o.zone_id,o.discount_paise,o.total_paise,o.subtotal_paise,o.delivery_fee_paise
   from public.taazivo_orders o where o.delivery_date between p_from and p_to and o.status in ('delivered','replacement_requested')
 ), sold_items as (
   select i.product_slug,i.product_name,coalesce(pl.packed_quantity,i.quantity) as packs,i.price_paise,cost.cost_paise
   from sales s join public.taazivo_order_items i on i.order_id=s.id
   left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
   left join public.taazivo_sale_costs cost on cost.variant_id=i.variant_id and cost.order_id=i.order_id
 ), movements as (
   select m.reason,m.packs,v.sku,m.recorded_at from public.taazivo_inventory_movements m join public.product_variants v on v.id=m.variant_id
   where m.recorded_at>=p_from::timestamp at time zone 'Asia/Kolkata' and m.recorded_at<(p_to+1)::timestamp at time zone 'Asia/Kolkata'
 )
 select jsonb_build_object(
   'receipts',coalesce((select sum(amount_paise) from entries where kind='receipt'),0),
   'cod',coalesce((select sum(amount_paise) from entries where kind='receipt' and method='cod'),0),
   'refunds',coalesce((select sum(amount_paise) from entries where kind='refund'),0),
   'procurement',coalesce((select sum(cost_paise) from purchases),0),
   'wastage_allocated',coalesce((select sum(round(cost_paise::numeric*unusable_packs/packs)) from purchases),0),
   'operating_expenses',coalesce((select sum(amount_paise) from expenses),0),
   'discounts',coalesce((select sum(discount_paise) from sales),0),
   'delivered_sales',coalesce((select sum(total_paise) from sales),0),
   'delivered_produce',coalesce((select sum(packs::bigint*price_paise) from sold_items),0),
   'estimated_cogs',case when not exists(select 1 from sold_items where cost_paise is null and packs>0)
      then coalesce((select sum(packs::bigint*cost_paise) from sold_items),0) end,
   'uncosted_packs',coalesce((select sum(packs) from sold_items where cost_paise is null),0),
   'periods',coalesce((select jsonb_agg(to_jsonb(d) order by period) from (
      select date_trunc(p_period,day::timestamp)::date as period,
      coalesce(sum(amount_paise) filter(where kind='receipt'),0) as receipts,
      coalesce(sum(amount_paise) filter(where kind='receipt' and method='cod'),0) as cod,
      coalesce(sum(amount_paise) filter(where kind='refund'),0) as refunds
      from entries group by 1
    ) d),'[]'),
   'products',coalesce((select jsonb_agg(to_jsonb(d) order by sales desc) from (
     select product_slug,max(product_name) as product_name,sum(packs) as packs,sum(packs::bigint*price_paise) as sales
     from sold_items group by product_slug
    ) d),'[]'),
   'areas',coalesce((select jsonb_agg(to_jsonb(d) order by sales desc) from (
     select z.name as zone,count(*) as delivered,sum(s.total_paise) as sales
     from sales s join public.taazivo_delivery_zones z on z.id=s.zone_id group by z.id,z.name
    ) d),'[]'),
   'expenses',coalesce((select jsonb_agg(to_jsonb(d) order by category) from (
      select category,sum(amount_paise) as total from expenses group by category
    ) d),'[]'),
   'movements',coalesce((select jsonb_agg(to_jsonb(d) order by sku,reason) from (
      select sku,reason,count(*) as entries,sum(packs) as packs from movements group by sku,reason
    ) d),'[]'),
   'deliveries',coalesce((select jsonb_agg(to_jsonb(d) order by event) from (
     select event,count(*) as entries from public.taazivo_delivery_events
     where (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to group by event
    ) d),'[]'),
   'requirements',coalesce((select jsonb_agg(to_jsonb(d) order by delivery_date,product_name) from (
     select b.delivery_date,r.product_name,r.pack_label,sum(r.packs) as packs from public.taazivo_batch_requirements r
     join public.taazivo_delivery_batches b on b.id=r.batch_id where r.packs>0 and b.delivery_date between p_from and p_to
     group by b.delivery_date,r.product_name,r.pack_label
    ) d),'[]'),
   'prices',coalesce((select jsonb_agg(to_jsonb(d) order by effective_on,sku) from (
     select h.effective_on,v.sku,h.price_paise from public.price_history h join public.product_variants v on v.id=h.product_variant_id
     where h.effective_on between p_from and p_to and h.effective_on<=(now() at time zone 'Asia/Kolkata')::date
    ) d),'[]')
 ) into output;
 return output;
end; $$;
create or replace function public.taazivo_payment_workspace(p_from date,p_to date,p_order text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Finance access required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]') into output from (
   select o.id,o.order_number,o.created_at,o.status,o.total_paise,o.payment_status,o.settled_method,
     coalesce((select jsonb_agg(to_jsonb(e)-'actor_id'-'request_key' order by recorded_at desc) from public.taazivo_payment_entries e where e.order_id=o.id),'[]') as entries
   from public.taazivo_orders o
   where ((p_order is not null and (upper(o.order_number)=upper(trim(p_order)) or exists(select from public.taazivo_payment_entries e where e.order_id=o.id and lower(e.reference)=lower(trim(p_order)))))
     or (p_order is null and ((o.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to or exists (
      select 1 from public.taazivo_payment_entries e where e.order_id=o.id and
      e.recorded_at>=p_from::timestamp at time zone 'Asia/Kolkata' and e.recorded_at<(p_to+1)::timestamp at time zone 'Asia/Kolkata'))))
   order by o.created_at desc,o.id limit 250
 ) x;
 return output;
end; $$;
revoke all on function public.taazivo_record_payment(uuid,uuid,text,text,integer,text,text), public.taazivo_approve_refund(uuid,uuid,boolean,integer,text), public.taazivo_issue_refund(uuid,integer,text),public.taazivo_refund_register() from public,anon,authenticated;
grant execute on function public.taazivo_record_payment(uuid,uuid,text,text,integer,text,text), public.taazivo_approve_refund(uuid,uuid,boolean,integer,text), public.taazivo_issue_refund(uuid,integer,text),public.taazivo_refund_register() to authenticated;
create or replace function public.taazivo_merchant_upi(p_entry jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if not public.taazivo_phase6_access('finance') then raise exception 'Owner access required' using errcode='42501'; end if;
  if p_entry is not null then
    if not exists(select from jsonb_array_elements(coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->'amr','[]'::jsonb)) m
      where m->>'method'='password' and to_timestamp((m->>'timestamp')::bigint) between now()-interval '5 minutes' and now()+interval '10 seconds') then
      raise exception 'Sign in again before changing the payment destination' using errcode='42501';
    end if;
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
alter table public.taazivo_checkout_sessions add column bank_received_at timestamptz, add column review_note text;
-- Both deployed clients share the same permission, ledger and capacity checks.
-- Only the V2 client collects a separate bank transaction timestamp.
alter function public.taazivo_verify_checkout_session(uuid,integer,text,boolean) rename to taazivo_post_verified_checkout;
revoke all on function public.taazivo_post_verified_checkout(uuid,integer,text,boolean) from public,anon,authenticated;

create function taazivo_internal.review_credit(p_session uuid,p_amount integer,p_reference text,p_late boolean,
 p_received timestamptz,p_note text,p_flag boolean,p_legacy boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare s public.taazivo_checkout_sessions; result uuid;
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Owner required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(184237,4);
 select * into s from public.taazivo_checkout_sessions where id=p_session for update;
 if not found or length(trim(coalesce(p_note,'')))>500 then raise exception 'Check checkout and note' using errcode='22023';end if;
 if p_flag then
  if s.verified_at is not null or nullif(trim(p_note),'') is null then raise exception 'Explain the issue on an open checkout' using errcode='22023';end if;
  update public.taazivo_checkout_sessions set review_note=trim(p_note) where id=p_session;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
   values(auth.uid(),'checkout_flagged','{}',jsonb_build_object('session',p_session,'reason',trim(p_note)));
  return null;
 end if;
 if p_legacy and s.verified_at is null and not coalesce(p_late,false) and clock_timestamp()>=s.expires_at then
   raise exception 'Use bank review with a transaction time for expired attempts' using errcode='22023';
 end if;
 if not p_legacy and (p_received is null or p_received<date_trunc('minute',s.created_at) or p_received>clock_timestamp()) then
   raise exception 'Check the bank transaction time' using errcode='22023';end if;
 if p_received>=s.expires_at and not coalesce(p_late,false) then
  raise exception 'This credit arrived after expiry. Record it for refund.' using errcode='22023';end if;
 if s.verified_at is null and (exists(select from public.taazivo_payment_entries where lower(reference)=lower(trim(p_reference)))
    or exists(select from public.taazivo_refund_decisions where lower(reference)=lower(trim(p_reference)))) then
  raise exception 'Bank reference already recorded' using errcode='22023';end if;
 if s.verified_at is null and not coalesce(p_late,false) and exists(
   select from jsonb_to_recordset(s.items) i(variant_id uuid,quantity integer)
   join public.product_variants v on v.id=i.variant_id
   where v.stock is null and v.preorder_capacity is not null and i.quantity+(
    select coalesce(sum(oi.quantity),0) from public.taazivo_order_items oi join public.taazivo_orders o on o.id=oi.order_id
    where oi.variant_id=v.id and o.delivery_date=s.delivery_date and o.status<>'cancelled'
   )>v.preorder_capacity
 ) then raise exception 'Preorder capacity changed. Record credit for refund.' using errcode='22023';end if;
 result:=public.taazivo_post_verified_checkout(p_session,p_amount,p_reference,coalesce(p_late,false));
 if p_legacy or s.verified_at is not null then return result; end if;
 update public.taazivo_checkout_sessions set bank_received_at=p_received,review_note=nullif(trim(p_note),'') where id=p_session and bank_received_at is null;
 return result;
end; $$;
revoke all on function taazivo_internal.review_credit(uuid,integer,text,boolean,timestamptz,text,boolean,boolean) from public,anon,authenticated;

create function public.taazivo_review_credit(p_session uuid,p_amount integer,p_reference text,p_late boolean,p_received timestamptz,p_note text,p_flag boolean)
returns uuid language sql security definer set search_path='' as $$
 select taazivo_internal.review_credit(p_session,p_amount,p_reference,coalesce(p_late,false),p_received,p_note,p_flag,false);
$$;
create function public.taazivo_verify_checkout_session(p_session uuid,p_amount integer,p_reference text,p_late boolean default false)
returns uuid language sql security definer set search_path='' as $$
 select taazivo_internal.review_credit(p_session,p_amount,p_reference,coalesce(p_late,false),null,'',false,true);
$$;
revoke all on function public.taazivo_review_credit(uuid,integer,text,boolean,timestamptz,text,boolean) from public,anon,authenticated;
grant execute on function public.taazivo_review_credit(uuid,integer,text,boolean,timestamptz,text,boolean) to authenticated;
create function public.taazivo_review_flags()
returns table(session_id uuid,reason text) language sql stable security definer set search_path='' as $$
 select id,review_note from public.taazivo_checkout_sessions where verified_at is null and review_note is not null and public.taazivo_phase6_access('finance')
$$;
revoke all on function public.taazivo_review_flags() from public,anon;
grant execute on function public.taazivo_review_flags() to authenticated;
revoke all on function public.taazivo_verify_checkout_session(uuid,integer,text,boolean) from public,anon;
grant execute on function public.taazivo_verify_checkout_session(uuid,integer,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
