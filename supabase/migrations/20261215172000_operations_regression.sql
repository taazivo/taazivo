begin;
-- Only settled prepaid orders belong in the workday counts.
create or replace function public.taazivo_schedule_summary(p_day date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with counts as (
  select o.zone_id,o.status,count(*) n,
   count(*) filter(where ops.agent_id is null and o.status not in ('new','delivered','replacement_requested')) unassigned,
   coalesce(sum(o.total_paise) filter(where o.payment_status='pending' and o.status not in ('new','delivered','replacement_requested')),0) pending
  from public.taazivo_orders o left join public.taazivo_order_ops ops on ops.order_id=o.id
  where public.taazivo_can_manage_orders() and o.delivery_date=p_day and o.payment_method='upi' and o.payment_status='collected' and o.status not in ('new','cancelled') and o.archived_at is null
  group by o.zone_id,o.status
 )
 select coalesce(jsonb_agg(to_jsonb(counts)),'[]') from counts;
$$;
create or replace function public.taazivo_pending_checkouts()
returns table(
  session_id uuid,
  customer_name text,
  customer_phone text,
  delivery_date date,
  total_paise integer,
  expires_at timestamptz,
  status text,
  customer_utr text,
  claimed_paid_at timestamptz,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select
    s.id,
    coalesce(s.address_snapshot->>'full_name', 'Customer'),
    coalesce(s.address_snapshot->>'phone', ''),
    s.delivery_date,
    s.total_paise,
    s.expires_at,
    case when (case when s.claimed_paid_at<s.expires_at then coalesce(s.review_until,s.expires_at) else s.expires_at end) <= now() then 'expired' else s.status end,
    s.customer_utr,
    s.claimed_paid_at,
    s.created_at
  from public.taazivo_checkout_sessions s
  where public.taazivo_phase6_access('finance')
    and s.status in ('pending', 'paid_claimed', 'expired')
    and s.verified_at is null and (s.claimed_paid_at is not null or s.review_note is not null or s.created_at > now() - interval '30 days')
  order by (s.status = 'paid_claimed') desc, (s.expires_at > now()) desc, s.created_at desc, s.id;
$$;
create or replace function public.taazivo_save_zone(target uuid, entry jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare saved uuid; previous jsonb; rules jsonb := entry->'rules'; agents uuid[];
begin
  if not public.taazivo_can_manage_orders() then raise exception 'Order management access required' using errcode='42501'; end if;
  if entry is null or octet_length(entry::text)>150000 or jsonb_typeof(rules) is distinct from 'array'
    or jsonb_array_length(rules) not between 1 and 150
    or exists(select 1 from jsonb_to_recordset(rules) r(pin text,locality text) where coalesce(r.pin,'') !~ '^[1-9][0-9]{5}$' or length(trim(coalesce(r.locality,''))) not between 1 and 100 or r.locality ~ '[[:cntrl:]]')
    or exists(select 1 from jsonb_array_elements_text(entry->'slots') s where length(trim(s)) not between 1 and 80) then
    raise exception 'Enter valid zone rules and delivery slots' using errcode='22023';
  end if;
  agents := array(select value::uuid from jsonb_array_elements_text(entry->'agent_ids') with ordinality as input(value,n)
   group by value::uuid order by min(n));
  if exists (select 1 from unnest(agents) source(agent) where not exists(select 1 from public.taazivo_delivery_agents() a where a.id=source.agent)) then
    raise exception 'Select an active delivery agent' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(184237,4);
  if target is not null then
    select to_jsonb(z) into previous from public.taazivo_delivery_zones z where z.id=target and archived_at is null for update;
    if previous is null then raise exception 'Zone unavailable' using errcode='22023'; end if;
  end if;
  insert into public.taazivo_delivery_zones(id,name,city,state,fee_paise,minimum_paise,free_above_paise,capacity,slots,holidays,agent_ids,is_active)
  values(coalesce(target,gen_random_uuid()),trim(entry->>'name'),trim(entry->>'city'),trim(entry->>'state'),
    (entry->>'fee_paise')::integer,(entry->>'minimum_paise')::integer,(entry->>'free_above_paise')::integer,(entry->>'capacity')::integer,
    array(select trim(s) from jsonb_array_elements_text(entry->'slots') s),
    array(select distinct s::date from jsonb_array_elements_text(entry->'holidays') s),agents,coalesce((entry->>'is_active')::boolean,false))
  on conflict(id) do update set name=excluded.name,city=excluded.city,state=excluded.state,fee_paise=excluded.fee_paise,
    minimum_paise=excluded.minimum_paise,free_above_paise=excluded.free_above_paise,capacity=excluded.capacity,slots=excluded.slots,
    holidays=excluded.holidays,agent_ids=excluded.agent_ids,is_active=excluded.is_active,updated_at=now()
  returning id into saved;
  if exists(select 1 from jsonb_to_recordset(rules) r(agent_id uuid)
    where r.agent_id is not null and not exists(select 1 from public.taazivo_delivery_agents() a where a.id=r.agent_id))
    then raise exception 'Select an active delivery agent' using errcode='22023'; end if;
  -- Preserve IDs for retained rules, including when changing charges or pausing delivery.
  delete from public.taazivo_delivery_rules d where d.zone_id=saved and not exists (
    select 1 from jsonb_to_recordset(rules) r(pin text,locality text)
    where d.pin=r.pin and d.locality=lower(trim(r.locality)));
  begin
    insert into public.taazivo_delivery_rules(zone_id,pin,locality,enabled,fee_paise,minimum_paise,free_above_paise,capacity,slot,agent_id)
    select saved,r.pin,lower(trim(r.locality)),coalesce(r.enabled,true),r.fee_paise,r.minimum_paise,r.free_above_paise,r.capacity,nullif(trim(r.slot),''),r.agent_id
    from jsonb_to_recordset(rules) r(pin text,locality text,enabled boolean,fee_paise integer,minimum_paise integer,free_above_paise integer,capacity integer,slot text,agent_id uuid)
    on conflict(zone_id,pin,locality) do update set enabled=excluded.enabled,fee_paise=excluded.fee_paise,
      minimum_paise=excluded.minimum_paise,free_above_paise=excluded.free_above_paise,capacity=excluded.capacity,
      slot=excluded.slot,agent_id=excluded.agent_id;
  exception when unique_violation or cardinality_violation then
    raise exception 'Duplicate locality. Disable it in its previous zone first.' using errcode='22023';
  end;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
  select auth.uid(),'delivery_zone_saved',coalesce(previous,'{}'),to_jsonb(z) || jsonb_build_object('rules',rules)
  from public.taazivo_delivery_zones z where z.id=saved;
  return saved;
end; $$;
create or replace function public.taazivo_customer_directory(p_query text default '',p_area text default '',p_group text default '',p_page integer default 1,p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.taazivo_can_manage_orders() then raise exception 'Order access required' using errcode='42501'; end if;
 if p_page not between 1 and 100000 or length(p_query)>100 or length(p_area)>100 then raise exception 'Invalid filters' using errcode='22023'; end if;
 with people as (
  select u.id,u.created_at,
    coalesce(nullif(left(u.raw_user_meta_data->>'display_name',100),''),nullif(left(u.raw_user_meta_data->>'full_name',100),''),a.full_name,o.latest->>'full_name','Customer') as name,
    coalesce(a.phone,left(u.raw_user_meta_data->>'phone_number',24),o.latest->>'phone','') as phone,
    coalesce(a.locality,o.latest->>'locality','') as locality,coalesce(a.pin,o.latest->>'pin','') as pin,
    o.orders,o.paid,o.delivered,o.last_order
  from auth.users u
  left join lateral (select * from public.taazivo_addresses where customer_id=u.id order by is_default desc,updated_at desc,id limit 1) a on true
  cross join lateral (
    select count(*) orders,count(*) filter(where payment_status='collected' and status not in ('new','cancelled')) paid,
      coalesce(sum(total_paise) filter(where status in ('delivered','replacement_requested') and payment_status='collected'),0) delivered,
      max(created_at) last_order,(array_agg(address_snapshot order by created_at desc,id))[1] latest
    from public.taazivo_orders where customer_id=u.id
  ) o
  where (p_id is null or u.id=p_id)
   and (o.orders>0 or (not exists(select from public.taazivo_staff_roles where user_id=u.id)
     and not exists(select from public.taazivo_team_profiles where user_id=u.id)))
 ), filtered as (
  select * from people where (p_query='' or position(lower(trim(p_query)) in lower(concat_ws(' ',name,phone,id)))>0)
   and (p_area='' or locality=p_area) and case p_group when 'repeat' then paid>=2 when 'none' then orders=0 when 'orders' then orders>0 else true end
 ), page as (select * from filtered order by last_order desc nulls last,created_at desc,id limit 25 offset (p_page-1)*25)
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'),
   'count',(select count(*) from filtered),'total',count(*),'buyers',count(*) filter(where orders>0),
   'repeat',count(*) filter(where paid>=2),'areas',coalesce(jsonb_agg(distinct locality order by locality) filter(where locality<>''),'[]'),
   'addresses',case when p_id is not null then (select coalesce(jsonb_agg(to_jsonb(a) order by is_default desc),'[]') from public.taazivo_addresses a where customer_id=p_id) end,
   'tickets',case when p_id is not null and public.taazivo_phase6_access('support') then
    (select coalesce(jsonb_agg(jsonb_build_object('id',id,'status',status,'category',category) order by updated_at desc),'[]')
      from public.taazivo_support_tickets where owner_id=p_id) end)
 into result from people;
 return result;
end; $$;

-- Private staff notes never appear in address snapshots or the customer account.
create table public.taazivo_customer_notes (
 id uuid primary key, customer_id uuid not null references auth.users(id), author uuid not null,
 body text check(length(trim(body)) between 1 and 1200) not null, created_at timestamptz not null default now()
);
create index taazivo_note_customer on public.taazivo_customer_notes(customer_id,created_at desc);
alter table public.taazivo_customer_notes enable row level security;
revoke all on public.taazivo_customer_notes from public,anon,authenticated;
grant select on public.taazivo_customer_notes to authenticated;
create policy taazivo_order_staff_notes on public.taazivo_customer_notes for select to authenticated using(public.taazivo_can_manage_orders());
create function public.taazivo_add_customer_note(p_customer uuid,p_body text,p_request uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.taazivo_can_manage_orders() then raise exception 'Order access required' using errcode='42501';end if;
 if length(trim(coalesce(p_body,''))) not between 1 and 1200 or not exists(select from auth.users where id=p_customer) then
  raise exception 'Check customer and note' using errcode='22023';end if;
 insert into public.taazivo_customer_notes(id,customer_id,author,body) values(p_request,p_customer,auth.uid(),trim(p_body))
  on conflict(id) do nothing;
 if found then
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
   values(auth.uid(),'customer_note_added','{}',jsonb_build_object('customer_id',p_customer,'note_id',p_request));
 end if;
end; $$;
revoke all on function public.taazivo_add_customer_note(uuid,text,uuid) from public,anon;
grant execute on function public.taazivo_add_customer_note(uuid,text,uuid) to authenticated;

-- The ledger index covers order payments. Also exclude standalone late credits
-- and their bank refunds when a reference arrives through a legacy order.
create function public.taazivo_check_standalone_reference() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.kind in ('receipt','refund') and new.reference is not null then
  perform pg_advisory_xact_lock(184237,4);
  if exists(select from public.taazivo_checkout_sessions where verified_at is not null and order_id is null and lower(bank_reference)=lower(new.reference))
    or exists(select from public.taazivo_refund_decisions where session_id is not null and lower(reference)=lower(new.reference)) then
   raise exception 'Reference already recorded' using errcode='23505';end if;
 end if;
 return new;
end; $$;
revoke all on function public.taazivo_check_standalone_reference() from public,anon,authenticated;
create trigger taazivo_exclude_late_references before insert on public.taazivo_payment_entries
 for each row execute function public.taazivo_check_standalone_reference();
notify pgrst,'reload schema';
commit;
