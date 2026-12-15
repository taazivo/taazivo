begin;
-- Store additional permissions on the profile, including pending invitations.
alter table public.taazivo_team_profiles add column modules text[] not null default '{}',
 add constraint taazivo_operational_modules check(modules <@ array['catalog','orders','packing','procurement','support','reviews','release']::text[]
 and (role<>'website_manager' or cardinality(modules)=0)
 and (role<>'delivery_agent' or modules <@ array['procurement','packing','release']::text[])
 and (role='delivery_agent' or not ('release'=any(modules))));
create function public.taazivo_modules(p_user uuid default auth.uid())
returns text[] language sql stable security definer set search_path='' as $$
 select coalesce((select p.modules from public.taazivo_team_profiles p where p.user_id=p_user and (
  exists(select from public.taazivo_staff_roles a where a.user_id=auth.uid() and a.role='super_admin')
  or (p_user=auth.uid() and p.active and not p.invitation_pending and exists(
   select from public.taazivo_staff_roles r where r.user_id=p_user and r.role=p.role))
 )),array[]::text[])
$$;
revoke all on function public.taazivo_modules(uuid) from public,anon;
grant execute on function public.taazivo_modules(uuid) to authenticated;

create or replace function public.taazivo_stage_team_invite(p_owner uuid,p_user uuid,p_entry jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare confirmed boolean; zone_ids uuid[];
begin
  if not exists(select 1 from public.taazivo_staff_roles where user_id=p_owner and role='super_admin')
    or p_user=p_owner or exists(select 1 from public.taazivo_staff_roles where user_id=p_user)
    or exists(select 1 from public.taazivo_team_profiles where user_id=p_user) then
    raise exception 'This account cannot be invited' using errcode='42501';
  end if;
  select email_confirmed_at is not null into strict confirmed from auth.users
    where id=p_user and lower(email)=lower(p_entry->>'email') for update;
  select array(select distinct value::uuid from jsonb_array_elements_text(p_entry->'zones')) into zone_ids;
  if exists (select 1 from unnest(zone_ids) z(id) where not exists (
      select 1 from public.taazivo_delivery_zones d where d.id=z.id and d.is_active)) then
    raise exception 'Choose active delivery areas' using errcode='22023';
  end if;
  insert into public.taazivo_team_profiles(user_id,display_name,employee_code,phone,role,active,invitation_pending,assigned_zones)
  values(p_user,p_entry->>'display_name',upper(p_entry->>'employee_code'),nullif(p_entry->>'phone',''),
    p_entry->>'role',confirmed,not confirmed,zone_ids);
  if confirmed then
    insert into public.taazivo_staff_roles(user_id,role) values(p_user,p_entry->>'role');
  end if;
  update public.taazivo_team_profiles set modules=array(select distinct jsonb_array_elements_text(p_entry->'modules')) where user_id=p_user;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
  values(p_owner,'team_member_invited','{}',jsonb_build_object('user_id',p_user,'active',confirmed,'modules',p_entry->'modules'));
end;
$$;
create or replace function public.taazivo_save_team_member(member jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  previous_role text;
  email_confirmed boolean;
  submitted_role text := member->>'role';
  enabled boolean := (member->>'active')::boolean;
begin
  if not exists (select 1 from public.taazivo_staff_roles r where r.user_id = auth.uid() and r.role = 'super_admin') then
    raise exception 'Owner access required' using errcode = '42501';
  end if;

  select u.id,u.email_confirmed_at is not null into target,email_confirmed from auth.users u
  where lower(u.email) = lower(trim(member->>'email'))
  for update;
  if target is null then
    raise exception 'The employee needs a confirmed Taazivo account before access can be assigned' using errcode = '22023';
  end if;

  select r.role into previous_role from public.taazivo_staff_roles r where r.user_id = target for update;
  if target = auth.uid() or previous_role = 'super_admin' or submitted_role = 'super_admin' then
    raise exception 'Owner accounts cannot be changed from Team' using errcode = '42501';
  end if;
  if enabled is null or submitted_role not in ('website_manager','product_manager','order_manager',
    'procurement_manager','packing_staff','delivery_agent','support_executive') then
    raise exception 'Select a staff role and account status' using errcode = '22023';
  end if;

  if not email_confirmed and (enabled or not exists(select 1 from public.taazivo_team_profiles where user_id=target)) then
    raise exception 'The employee must confirm their account before access can be restored' using errcode='22023';
  end if;

  insert into public.taazivo_team_profiles(user_id, display_name, employee_code, phone, role, active, modules)
  values (target, trim(member->>'display_name'), upper(trim(member->>'employee_code')), nullif(trim(member->>'phone'), ''), submitted_role, enabled, array(select distinct jsonb_array_elements_text(member->'modules')))
  on conflict (user_id) do update set display_name = excluded.display_name, employee_code = excluded.employee_code,
    phone = excluded.phone, role = excluded.role, active = excluded.active, modules = excluded.modules, invitation_pending=false, updated_at = now();

  if enabled then
    insert into public.taazivo_staff_roles(user_id, role)
    values (target, submitted_role) on conflict (user_id) do update set role = excluded.role;
  else
    delete from public.taazivo_staff_roles r where r.user_id = target;
  end if;
  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
  values (auth.uid(), 'team_member_saved', jsonb_build_object('user_id',target,'role',previous_role),
    jsonb_build_object('user_id',target,'role',submitted_role,'active',enabled,'modules',member->'modules'));
end;
$$;
create or replace function public.taazivo_can_manage_catalog()
returns boolean language sql stable security invoker set search_path = '' as $$
  select 'catalog'=any(public.taazivo_modules()) or exists (
    select 1 from public.taazivo_staff_roles
    where user_id = (select auth.uid()) and role in ('super_admin','product_manager')
  );
$$;
create or replace function public.taazivo_can_manage_orders()
returns boolean language sql stable security invoker set search_path = '' as $$
  select 'orders'=any(public.taazivo_modules()) or exists (select 1 from public.taazivo_staff_roles
    where user_id=(select auth.uid()) and role in ('super_admin','order_manager'));
$$;
create or replace function public.taazivo_phase6_access(scope text)
returns boolean language sql stable security invoker set search_path='' as $$
  select (scope in ('support','reviews') and scope=any(public.taazivo_modules())) or (scope='customers' and 'orders'=any(public.taazivo_modules())) or exists(select 1 from public.taazivo_staff_roles where user_id=(select auth.uid()) and (
    role='super_admin' or (scope in ('blog','reviews') and role='website_manager')
    or (scope in ('support','reviews') and role='support_executive')
    or (scope='customers' and role='order_manager')
  ));
$$;
create or replace function public.taazivo_fulfillment_access(p_scope text)
returns boolean language sql stable security invoker set search_path='' as $$
  select (p_scope in ('stock','procurement') and 'procurement'=any(public.taazivo_modules()))
    or (p_scope in ('dispatch','packing') and 'orders'=any(public.taazivo_modules()))
    or (p_scope='packing' and 'packing'=any(public.taazivo_modules())) or exists(select 1 from public.taazivo_staff_roles
  where user_id=(select auth.uid()) and (
    role='super_admin' or (p_scope in ('stock','procurement') and role='procurement_manager')
    or (p_scope='packing' and role in ('packing_staff','order_manager'))
    or (p_scope='dispatch' and role='order_manager')
    or (p_scope='agent' and role='delivery_agent')
  ));
$$;

-- Manual testimonials require provenance. Staff never set the verified-order flag.
revoke all on function public.taazivo_add_admin_review(text,integer,text,text,text,text,text,boolean) from public,anon,authenticated;
create function public.taazivo_save_testimonial(p_product text,p_rating integer,p_body text,p_author_name text,p_author_location text,
 p_author_photo text,p_response text,p_source text,p_consent boolean,p_publish boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
 if p_consent is not true or length(trim(coalesce(p_source,''))) not between 2 and 300 then
  raise exception 'Record the source and customer permission' using errcode='22023';end if;
 saved:=public.taazivo_add_admin_review(p_product,p_rating,p_body,p_author_name,p_author_location,p_author_photo,p_response,coalesce(p_publish,false));
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value) values(auth.uid(),'testimonial_consent','{}',
  jsonb_build_object('review_id',saved,'source',trim(p_source),'consent',true));
 return saved;
end; $$;
revoke all on function public.taazivo_save_testimonial(text,integer,text,text,text,text,text,text,boolean,boolean) from public,anon;
grant execute on function public.taazivo_save_testimonial(text,integer,text,text,text,text,text,text,boolean,boolean) to authenticated;

-- Field managers may release only their assigned paid, packed stops.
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
      and (o.status in ('ready_for_dispatch','out_for_delivery','delivered') or ((is_dispatch or 'release'=any(public.taazivo_modules())) and o.status='packed'))
  ) x;
  return output;
end; $$;
create or replace function public.taazivo_delivery_step(p_order uuid,p_request uuid,p_event text,p_note text,p_cash integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); office boolean:=public.taazivo_fulfillment_access('dispatch'); o public.taazivo_orders%rowtype;
  next_status text; next_day date; next_batch uuid; cutoff time; previous_event text;
begin
  if not office and not public.taazivo_fulfillment_access('agent') then raise exception 'Delivery access required' using errcode='42501'; end if;
  if p_cash is not null or p_event='cod_collected' then
    raise exception 'Delivery staff cannot collect payments' using errcode='42501';
  end if;
  if p_request is null or coalesce(p_event,'') not in ('ready_for_dispatch','out_for_delivery','delivered','failed','customer_unavailable','rescheduled')
    or coalesce(length(trim(p_note)),0)>500 then raise exception 'Check the selected delivery action' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(184237,4);
  select orders.* into o from public.taazivo_orders orders join public.taazivo_order_ops ops on ops.order_id=orders.id
    where orders.id=p_order and orders.payment_status='collected' and orders.payment_method='upi' and (office or ops.agent_id=actor) for update of orders;
  if not found then raise exception 'This delivery is not assigned to you' using errcode='42501'; end if;
  if exists(select 1 from public.taazivo_delivery_events where request_key=p_request and order_id=p_order and actor_id=actor) then return; end if;
  next_status:=o.status;
  next_day:=o.delivery_date;
  next_batch:=o.batch_id;
  if p_event='ready_for_dispatch' then
    if exists(select from public.taazivo_admin_audit where action='dispatch_released' and actor_id=actor
       and new_value->>'order_id'=p_order::text and new_value->>'request'=p_request::text) then return;end if;
    if (not office and not ('release'=any(public.taazivo_modules()))) or o.status<>'packed' then raise exception 'Only dispatch staff can release a packed order' using errcode='22023'; end if;
    update public.taazivo_orders set status='ready_for_dispatch',updated_at=now() where id=p_order;
    insert into public.taazivo_order_history(order_id,actor_id,from_status,to_status)
      values(p_order,actor,'packed','ready_for_dispatch');
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
      values(actor,'dispatch_released','{}',jsonb_build_object('order_id',p_order,'request',p_request));
    return;
  elsif p_event='out_for_delivery' then
    if o.status<>'ready_for_dispatch' then raise exception 'The order is not ready for dispatch' using errcode='22023'; end if;
    next_status:='out_for_delivery';
  elsif p_event='delivered' then
    if o.status<>'out_for_delivery' then raise exception 'Start the delivery before marking it delivered' using errcode='22023'; end if;
    next_status:='delivered';
  elsif p_event in ('failed','customer_unavailable') then
    if o.status<>'out_for_delivery' or coalesce(length(trim(p_note)),0)=0 then raise exception 'Record a reason for the unsuccessful delivery' using errcode='22023'; end if;
    next_status:='ready_for_dispatch';
  elsif p_event='rescheduled' then
    select event into previous_event from public.taazivo_delivery_events where order_id=p_order order by id desc limit 1;
    if o.status not in ('ready_for_dispatch','out_for_delivery') or (not office and o.status='ready_for_dispatch' and
      coalesce(previous_event,'') not in ('failed','customer_unavailable')) or coalesce(length(trim(p_note)),0)=0 then
      raise exception 'Record a delivery issue before rescheduling' using errcode='22023'; end if;
    select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
    next_day:=greatest(o.delivery_date+1,public.taazivo_first_delivery_day(clock_timestamp(),cutoff));
    if o.address_snapshot->>'locality_id' is null then
      next_day:=public.taazivo_next_zone_date(o.zone_id,next_day);
    else
      select public.taazivo_area_day(r.id,next_day) into next_day from public.taazivo_delivery_rules r
       where r.id=(o.address_snapshot->>'locality_id')::uuid and r.zone_id=o.zone_id and r.enabled;
    end if;
    if next_day is null then raise exception 'No upcoming delivery batch has space' using errcode='22023'; end if;
    insert into public.taazivo_delivery_batches(zone_id,delivery_date) values(o.zone_id,next_day)
      on conflict(zone_id,delivery_date) do update set delivery_date=excluded.delivery_date returning id into next_batch;
    next_status:='ready_for_dispatch';
  end if;
  update public.taazivo_orders set status=next_status,delivery_date=next_day,batch_id=next_batch,
    delivery_slot=case when p_event='rescheduled' and not (delivery_slot=any(z.slots)) then z.slots[1] else delivery_slot end,
    updated_at=now()
    from public.taazivo_delivery_zones z where taazivo_orders.id=p_order and z.id=o.zone_id;
  if next_status<>o.status then
    insert into public.taazivo_order_history(order_id,actor_id,from_status,to_status) values(p_order,actor,o.status,next_status);
  end if;
  insert into public.taazivo_delivery_events(order_id,request_key,actor_id,event,note,previous_delivery_date,delivery_date)
  values(p_order,p_request,actor,p_event,coalesce(trim(p_note),''),o.delivery_date,next_day);
  if next_batch<>o.batch_id then
    perform public.taazivo_refresh_batch_requirements(o.batch_id);
    perform public.taazivo_refresh_batch_requirements(next_batch);
  end if;
end; $$;
notify pgrst,'reload schema';
commit;
