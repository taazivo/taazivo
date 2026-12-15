begin;
-- Use recorded receipts, including prior purchases subsequently refunded.
create or replace function public.taazivo_customer_directory(p_query text default '',p_area text default '',p_group text default '',p_page integer default 1,p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.taazivo_can_manage_orders() then raise exception 'Order access required' using errcode='42501'; end if;
 if p_page not between 1 and 100000 or length(p_query)>100 or length(p_area)>100 then raise exception 'Invalid filters' using errcode='22023'; end if;
 with purchases as (
  select t.customer_id,count(*) orders,count(*) paid,
    coalesce(sum(t.total_paise) filter(where t.status in ('delivered','replacement_requested')),0) delivered,
    max(t.created_at) last_order,(array_agg(t.address_snapshot order by t.created_at desc,t.id))[1] latest
  from public.taazivo_orders t
  where (p_id is null or t.customer_id=p_id) and exists (
    select from public.taazivo_payment_entries e where e.order_id=t.id and e.kind='receipt' and e.amount_paise>0
  )
  group by t.customer_id
 ), people as (
  select u.id,u.created_at,
    coalesce(nullif(left(u.raw_user_meta_data->>'display_name',100),''),nullif(left(u.raw_user_meta_data->>'full_name',100),''),a.full_name,o.latest->>'full_name','Customer') as name,
    coalesce(a.phone,left(u.raw_user_meta_data->>'phone_number',24),o.latest->>'phone','') as phone,
    coalesce(a.locality,o.latest->>'locality','') as locality,coalesce(a.pin,o.latest->>'pin','') as pin,
    o.orders,o.paid,o.delivered,o.last_order
  from purchases o join auth.users u on u.id=o.customer_id
  left join lateral (select * from public.taazivo_addresses where customer_id=u.id order by is_default desc,updated_at desc,id limit 1) a on true
 ), filtered as (
  select * from people where (p_query='' or position(lower(trim(p_query)) in lower(concat_ws(' ',name,phone,id)))>0)
   and (p_area='' or locality=p_area) and case p_group when 'repeat' then paid>=2 when 'none' then orders=0 when 'orders' then orders>0 else true end
 ), page as (select * from filtered order by last_order desc nulls last,created_at desc,id limit 25 offset (p_page-1)*25)
 select jsonb_build_object('paid_only',true,'rows',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'),
   'count',(select count(*) from filtered),'total',count(*),'buyers',count(*) filter(where orders>0),
   'repeat',count(*) filter(where paid>=2),'areas',coalesce(jsonb_agg(distinct locality order by locality) filter(where locality<>''),'[]'),
   'addresses',case when p_id is not null and count(*)>0 then (select coalesce(jsonb_agg(to_jsonb(a) order by is_default desc),'[]') from public.taazivo_addresses a where customer_id=p_id) end,
   'tickets',case when p_id is not null and count(*)>0 and public.taazivo_phase6_access('support') then
    (select coalesce(jsonb_agg(jsonb_build_object('id',id,'status',status,'category',category) order by updated_at desc),'[]')
      from public.taazivo_support_tickets where owner_id=p_id) end)
 into result from people;
 return result;
end; $$;

create or replace function public.taazivo_customer_report(p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
 if not public.taazivo_phase6_access('customers') then raise exception 'Customer reporting access required' using errcode='42501'; end if;
 if p_from is null or p_to is null or p_to-p_from not between 0 and 366 then
   raise exception 'Select a reporting range up to 367 days' using errcode='22023'; end if;
 with orders as (
   select o.customer_id,o.zone_id,o.total_paise,o.status,exists(
     select from public.taazivo_payment_entries e where e.order_id=o.id and e.kind='receipt' and e.amount_paise>0
   ) paid from public.taazivo_orders o
   where (o.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to
 ), counts as (
   select zone_id,count(*) as orders,count(distinct customer_id) filter(where paid) as customers,
     count(*) filter(where status in ('delivered','replacement_requested')) as delivered,
     count(*) filter(where status='cancelled') as cancelled
   from orders group by zone_id
 )
 select coalesce(jsonb_agg(to_jsonb(c)-'zone_id'||jsonb_build_object('area',z.name) order by z.name),'[]')
 into output from counts c join public.taazivo_delivery_zones z on z.id=c.zone_id;
 return output;
end; $$;

-- One authorization check and one transaction per selection. Never trust client counts.
create function public.taazivo_bulk_delete(p_kind text,p_ids jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare ids uuid[]; target uuid; n integer; previous jsonb;
begin
  if (case p_kind
    when 'product' then public.taazivo_can_manage_catalog()
    when 'category' then public.taazivo_can_manage_catalog()
    when 'review' then public.taazivo_phase6_access('reviews')
    when 'area' then public.taazivo_can_manage_orders()
    when 'zone' then public.taazivo_can_manage_orders()
    else false end) is not true then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if jsonb_typeof(p_ids) is distinct from 'array' then
    raise exception 'Invalid selection' using errcode='22023';
  end if;
  n:=jsonb_array_length(p_ids);
  if n not between 1 and 250 then raise exception 'Select 1 to 250 records' using errcode='22023'; end if;
  select array_agg(distinct value::uuid order by value::uuid) into ids from jsonb_array_elements_text(p_ids);
  if cardinality(ids)<>n or array_position(ids,null) is not null then
    raise exception 'Invalid selection' using errcode='22023';
  end if;

  case p_kind
    when 'product' then
      return public.taazivo_product_status(p_ids,'archived');
    when 'zone' then
      foreach target in array ids loop perform public.taazivo_archive('zone',target); end loop;
    when 'review' then
      perform 1 from public.taazivo_reviews where id=any(ids) order by id for update;
      if exists(select from public.taazivo_review_reports where review_id=any(ids)) then
        raise exception 'Hide reported reviews to preserve their reports.' using errcode='22023';
      end if;
      foreach target in array ids loop perform public.taazivo_delete_admin_review(target); end loop;
    when 'category' then
      perform 1 from public.categories where id=any(ids) and not is_demo order by id for update;
      if exists(select from public.products where category_id=any(ids)) or
         exists(select from public.taazivo_product_categories where category_id=any(ids)) then
        raise exception 'Move linked products, including archived products, before deleting categories.' using errcode='22023';
      end if;
      if exists(select from public.categories where parent_id=any(ids) and not id=any(ids)) then
        raise exception 'Include subcategories or move them first.' using errcode='22023';
      end if;
      with removed as (delete from public.categories where id=any(ids) and not is_demo returning id,name,slug,parent_id)
      select jsonb_agg(to_jsonb(removed)) into previous from removed;
    when 'area' then
      perform pg_advisory_xact_lock(184237,4);
      with removed as (
        delete from public.taazivo_delivery_rules r using public.taazivo_delivery_zones z
        where r.id=any(ids) and z.id=r.zone_id and z.archived_at is null returning r.*
      ) select jsonb_agg(to_jsonb(removed)) into previous from removed;
  end case;
  if p_kind in ('category','area') then
    if jsonb_array_length(previous) is distinct from n then
      raise exception 'Selection changed. Refresh and select again.' using errcode='22023';
    end if;
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
      values(auth.uid(),p_kind||'_deleted',jsonb_build_object('records',previous),'{}');
  end if;
  return n;
end; $$;
revoke all on function public.taazivo_bulk_delete(text,jsonb) from public,anon,authenticated;
grant execute on function public.taazivo_bulk_delete(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
