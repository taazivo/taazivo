begin;
-- Restrict account fields to order staff. Staff-only identities are not customers.
create function public.taazivo_customer_directory(p_query text default '',p_area text default '',p_group text default '',p_page integer default 1,p_id uuid default null)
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
   and (o.orders>0 or not exists(select from public.taazivo_staff_roles where user_id=u.id))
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

create function public.taazivo_category_membership(p_category uuid,p_add uuid[],p_remove uuid[])
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.taazivo_can_manage_catalog() then raise exception 'Catalog access required' using errcode='42501'; end if;
 if cardinality(p_add)+cardinality(p_remove) not between 1 and 250 or p_add && p_remove or
   not exists(select from public.categories where id=p_category and not is_demo) then
   raise exception 'Invalid membership change' using errcode='22023'; end if;
 perform id from public.products where id=any(p_add||p_remove) order by id for update;
 if exists(select from public.products where category_id=p_category and id=any(p_remove)) then
   raise exception 'Change the primary category on the product first' using errcode='22023'; end if;
 if cardinality(p_add)>0 then perform public.taazivo_assign_catalog_category(p_category,p_add); end if;
 delete from public.taazivo_product_categories where category_id=p_category and product_id=any(p_remove);
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
   values(auth.uid(),'category_membership_changed','{}',jsonb_build_object('category',p_category,'added',p_add,'removed',p_remove));
end; $$;

create or replace function public.taazivo_order_kpis(p_day date)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when public.taazivo_can_manage_orders() then jsonb_build_object(
  'new_orders',(select count(*) from public.taazivo_checkout_sessions where status='paid_claimed' and verified_at is null and delivery_date=p_day),
  'confirmed',count(*) filter(where status='confirmed'),
  'ready_to_pack',count(*) filter(where status='ready_for_packing'),
  'out_for_delivery',count(*) filter(where status='out_for_delivery')) end
 from public.taazivo_orders where delivery_date=p_day and archived_at is null and payment_status='collected';
$$;
revoke all on function public.taazivo_customer_directory(text,text,text,integer,uuid),public.taazivo_category_membership(uuid,uuid[],uuid[]) from public,anon;
grant execute on function public.taazivo_customer_directory(text,text,text,integer,uuid),public.taazivo_category_membership(uuid,uuid[],uuid[]) to authenticated;
notify pgrst,'reload schema';
commit;
