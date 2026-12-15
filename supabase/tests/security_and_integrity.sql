begin;
do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r'
      and (c.relname like 'taazivo_%' or c.relname in ('products','categories','product_variants','product_images','product_prices','price_history'))
      and not c.relrowsecurity
  ) then
    raise exception 'A Taazivo table is missing RLS';
  end if;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'taazivo_%'
      and has_function_privilege('anon',p.oid,'EXECUTE')
      and p.proname not in ('taazivo_check_delivery','taazivo_open_ticket','taazivo_public_reviews')
  ) then
    raise exception 'An internal RPC is executable by guests';
  end if;
  if has_table_privilege('authenticated','public.taazivo_payment_entries','INSERT')
    or has_table_privilege('authenticated','public.taazivo_orders','UPDATE')
    or has_table_privilege('anon','public.taazivo_support_messages','SELECT') then
    raise exception 'Protected writes or support data have broad grants';
  end if;
end; $$;

insert into auth.users(id,email,email_confirmed_at) values
 ('70700000-0000-4000-8000-000000000001','phase7-admin@example.test',now()),
 ('70700000-0000-4000-8000-000000000002','phase7-customer@example.test',now()),
 ('70700000-0000-4000-8000-000000000003','phase7-order-manager@example.test',now());
insert into public.taazivo_staff_roles(user_id,role) values
 ('70700000-0000-4000-8000-000000000001','super_admin'),
 ('70700000-0000-4000-8000-000000000003','order_manager');
insert into public.taazivo_delivery_batches(zone_id,delivery_date)
 select id,(now() at time zone 'Asia/Kolkata')::date from public.taazivo_delivery_zones order by id limit 1;
insert into public.taazivo_orders(id,customer_id,request_key,address_snapshot,zone_id,batch_id,delivery_date,delivery_slot,
 subtotal_paise,delivery_fee_paise,status,payment_method)
 select '70700000-0000-4000-8000-000000000004','70700000-0000-4000-8000-000000000002',gen_random_uuid(),'{}',
 zone_id,id,delivery_date,'Standard delivery',10000,0,'packed','cod'
 from public.taazivo_delivery_batches order by id limit 1;

set local role anon;
do $$
begin
  for i in 1..5 loop
    perform public.taazivo_open_ticket(gen_random_uuid(),null,'general','Guest enquiry','phase7-customer@example.test','','Seeded guest enquiries');
  end loop;
  begin
    perform public.taazivo_open_ticket(gen_random_uuid(),null,'general','Guest enquiry','phase7-customer@example.test','','A sixth guest enquiry');
    raise exception 'Guest intake limit missing';
  exception when invalid_parameter_value then null;
  end;
end; $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','70700000-0000-4000-8000-000000000002',true);
do $$
begin
  perform public.taazivo_open_ticket(gen_random_uuid(),null,'general','Customer enquiry','phase7-customer@example.test','','A signed-in request');
  if (select count(*) from public.taazivo_support_tickets)<>1 then
    raise exception 'A verified customer should see only their own ticket';
  end if;
end; $$;

select set_config('request.jwt.claim.sub','70700000-0000-4000-8000-000000000001',true);
select public.taazivo_record_payment('70700000-0000-4000-8000-000000000004',gen_random_uuid(),'receipt','upi',10000,'PHASE7-VERIFIED','Confirmed receipt');
select set_config('request.jwt.claim.sub','70700000-0000-4000-8000-000000000003',true);
do $$
declare purchase uuid:='70700000-0000-4000-8000-000000000004';
begin
  perform public.taazivo_change_orders(array[purchase],'{"status":"cancelled"}');
  if not exists(select 1 from public.taazivo_orders where id=purchase and status='cancelled'
    and payment_status='collected' and settled_method='upi') then
    raise exception 'Cancellation lost a verified payment state';
  end if;
  if exists(select 1 from public.taazivo_payment_entries) then raise exception 'Finance ledger leaked to order management'; end if;
end; $$;

select set_config('request.jwt.claim.sub','70700000-0000-4000-8000-000000000001',true);
do $$
declare purchase uuid:='70700000-0000-4000-8000-000000000004';
begin
  perform public.taazivo_approve_refund(purchase,purchase,false,10000,'Cancellation');
  perform public.taazivo_issue_refund(purchase,10000,'PHASE7-REFUND');
  if (select count(*) from public.taazivo_payment_entries where order_id=purchase)<>2 then
    raise exception 'Cancelled order did not keep its receipt and refund history';
  end if;
end; $$;
rollback;
