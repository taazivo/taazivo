-- Run on a disposable database after the fulfillment migration. All fixture changes roll back.
begin;
insert into public.taazivo_upi_settings values(true,'taazivo@fixture','Taazivo sample merchant',true,true);
insert into auth.users(id,email,email_confirmed_at) values
 ('50500000-0000-4000-8000-000000000001','phase5-manager@example.test',now()),
 ('50500000-0000-4000-8000-000000000002','phase5-customer@example.test',now()),
 ('50500000-0000-4000-8000-000000000003','phase5-procure@example.test',now()),
 ('50500000-0000-4000-8000-000000000004','phase5-packer@example.test',now()),
 ('50500000-0000-4000-8000-000000000005','phase5-agent@example.test',now()),
 ('50500000-0000-4000-8000-000000000006','phase5-other-agent@example.test',now());
insert into public.taazivo_staff_roles(user_id,role) values
 ('50500000-0000-4000-8000-000000000001','super_admin'),('50500000-0000-4000-8000-000000000003','procurement_manager'),
 ('50500000-0000-4000-8000-000000000004','packing_staff'),('50500000-0000-4000-8000-000000000005','delivery_agent'),
 ('50500000-0000-4000-8000-000000000006','delivery_agent');
insert into public.categories(id,name,slug,is_active) values('50500000-0000-4000-8000-000000000010','Fixture greens','phase5-greens',true);
insert into public.products(id,category_id,name,slug,is_active) values
 ('50500000-0000-4000-8000-000000000011','50500000-0000-4000-8000-000000000010','Test spinach','phase5-spinach',true);
insert into public.product_variants(id,product_id,sku,label,unit,quantity,is_active,stock,preorder_capacity) values
 ('50500000-0000-4000-8000-000000000012','50500000-0000-4000-8000-000000000011','PHASE5-500','500 g','g',500,true,null,2),
 ('50500000-0000-4000-8000-000000000013','50500000-0000-4000-8000-000000000011','PHASE5-KG','1 kg','kg',1,true,3,null);
insert into public.product_prices(product_variant_id,price_paise,effective_on) values
 ('50500000-0000-4000-8000-000000000012',2100,(now() at time zone 'Asia/Kolkata')::date),
 ('50500000-0000-4000-8000-000000000013',3900,(now() at time zone 'Asia/Kolkata')::date);

set local role authenticated;
select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000001',true);
select public.taazivo_save_zone(null,'{"name":"Test service","city":"Jaipur","state":"Rajasthan","slots":["Standard delivery"],"rules":[{"pin":"302026","locality":"Bhankrota"}],"fee_paise":0,"minimum_paise":0,"is_active":true}');
select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000002',true);
do $$
declare addr uuid; order_id uuid; quote jsonb;
 lines jsonb:='[{"variant_id":"50500000-0000-4000-8000-000000000012","quantity":2},{"variant_id":"50500000-0000-4000-8000-000000000013","quantity":1}]';
begin
 addr:=public.taazivo_save_address(null,'{"full_name":"Test Buyer","phone":"9876543210","house":"5","locality":"Bhankrota","city":"Jaipur","state":"Rajasthan","pin":"302026","kind":"Home"}'::jsonb||jsonb_build_object('locality_id',public.taazivo_check_delivery('302026')#>>'{areas,0,id}'),false);
 quote:=public.taazivo_checkout_quote(addr,lines);
 order_id:=public.taazivo_start_checkout_session(addr,lines,'Standard delivery','50500000-0000-4000-8000-000000000021',quote);
 perform public.taazivo_submit_checkout_reference(order_id,'FULFILL-UTR-6000');
 perform set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000001',true);
 assert public.taazivo_customer_directory()->>'total'='0', 'Unpaid checkout counted';
 order_id:=public.taazivo_review_credit(order_id,(quote->>'total_paise')::integer,'FULFILL-UTR-6000',false,clock_timestamp(),'',false);
 assert public.taazivo_customer_directory()->>'total'='1', 'Paid customer missing';
 assert public.taazivo_customer_directory()#>>'{rows,0,paid}'='1';
 perform set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000002',true);
 begin
  perform public.taazivo_start_checkout_session(addr,lines,'Standard delivery','50500000-0000-4000-8000-000000000022',public.taazivo_checkout_quote(addr,lines));
  raise exception 'Preorder capacity was exceeded';
 exception when invalid_parameter_value then null; end;
 perform set_config('taazivo_test.fulfillment_order',order_id::text,true);
 perform set_config('taazivo_test.fulfillment_day',quote->>'delivery_date',true);
end $$;

select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000001',true);
reset role;
update public.taazivo_delivery_batches set closed_at=now()
where id=(select batch_id from public.taazivo_orders where id=current_setting('taazivo_test.fulfillment_order')::uuid);

set local role authenticated;
select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000003',true);
do $$
declare line jsonb; receipt uuid; next_receipt uuid; vendor uuid;
 day date:=current_setting('taazivo_test.fulfillment_day')::date;
 v uuid:='50500000-0000-4000-8000-000000000012';
 request uuid:='50500000-0000-4000-8000-000000000090';
begin
 line:=public.taazivo_procurement(day,null)->0;
 if (line->>'required')::integer<>2000 or line->>'base_unit'<>'g' or (line->>'reserved')::integer<>1000 then
   raise exception 'Mixed selling-pack normalization was wrong: %',line;
 end if;
 vendor:=public.taazivo_save_supplier(null,'{"name":"Fixture supplier","active":true}');
 receipt:=public.taazivo_receive_purchase(request,v,vendor,day,4,1,9900);
 next_receipt:=public.taazivo_receive_purchase(request,v,vendor,day,4,1,9900);
 if next_receipt is distinct from receipt or (select count(*) from public.taazivo_purchase_receipts where id=receipt)<>1 then
   raise exception 'Receipt retry was not idempotent';
 end if;
 if (select stock from public.product_variants where id=v)<>1 then raise exception 'Receipt wastage and allocation produced incorrect stock'; end if;
 if not exists(select 1 from public.taazivo_inventory_movements where variant_id=v and reason='receipt_waste' and packs=-1) then
  raise exception 'Receipt loss missing in stock history';
 end if;
 begin perform public.taazivo_packing_workspace(day,null); raise exception 'Procurement staff saw packing information';
 exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000001',true);
select public.taazivo_change_orders(array[current_setting('taazivo_test.fulfillment_order')::uuid],'{"status":"ready_for_packing"}');
do $$ begin
 begin perform public.taazivo_change_orders(array[current_setting('taazivo_test.fulfillment_order')::uuid],'{"status":"packed"}');
   raise exception 'Generic status update bypassed the packing checklist';
 exception when invalid_parameter_value then null; end;
end $$;

select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000004',true);
do $$
declare target uuid:=current_setting('taazivo_test.fulfillment_order')::uuid;
 lines jsonb:='[{"variant_id":"50500000-0000-4000-8000-000000000012","packed_quantity":1,"quality":"passed","issue":"One pack damaged"},{"variant_id":"50500000-0000-4000-8000-000000000013","packed_quantity":1,"quality":"passed","issue":""}]';
begin
 if public.taazivo_packing_workspace(null,target)->0 ? 'address_snapshot' then raise exception 'Packing agent got full addresses'; end if;
 perform public.taazivo_save_packing(target,lines,false);
 begin perform public.taazivo_save_packing(target,'[]',true);raise exception 'Unapproved shortage was accepted';
 exception when invalid_parameter_value then null;end;
 begin perform public.taazivo_approve_shortage(target,'50500000-0000-4000-8000-000000000012',1,'One pack damaged');
   raise exception 'Packer was able to approve their own shortage';
 exception when insufficient_privilege then null;end;
end $$;

select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000001',true);
select public.taazivo_approve_shortage(current_setting('taazivo_test.fulfillment_order')::uuid,'50500000-0000-4000-8000-000000000012',1,'One pack damaged');
select public.taazivo_save_packing(current_setting('taazivo_test.fulfillment_order')::uuid,'[]',true);
do $$ begin
 begin perform public.taazivo_save_packing(current_setting('taazivo_test.fulfillment_order')::uuid,'[]',true);
 raise exception 'Duplicate packing accepted'; exception when invalid_parameter_value then null; end;
end $$;
do $$
declare
  day date:=current_setting('taazivo_test.fulfillment_day')::date;
  chosen jsonb:=jsonb_build_array(jsonb_build_object('id',current_setting('taazivo_test.fulfillment_order'),'status','packed','agent_id',null));
  agent uuid:='50500000-0000-4000-8000-000000000005';
begin
  begin
    perform public.taazivo_dispatch_selection(day,chosen||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'status','packed','agent_id',null)),agent,false);
    raise exception 'Unavailable order was ignored';
  exception when serialization_failure then null; end;
  assert public.taazivo_dispatch_selection(day,chosen,agent,false)=1;
  begin
    perform public.taazivo_dispatch_selection(day,chosen,agent,true);
    raise exception 'Stale assignment allowed';
  exception when serialization_failure then null; end;
  chosen:=jsonb_set(chosen,'{0,agent_id}',to_jsonb(agent));
  begin
    assert public.taazivo_dispatch_selection(day,chosen,null,true)=1;
    assert public.taazivo_delivery_workspace(day)#>>'{0,status}'='ready_for_dispatch';
    raise exception 'rollback test release' using errcode='ZX001';
  exception when sqlstate 'ZX001' then null; end;
end $$;
select public.taazivo_change_orders(array[current_setting('taazivo_test.fulfillment_order')::uuid],
 '{"agent_id":"50500000-0000-4000-8000-000000000005","delivery_sequence":1}');
select public.taazivo_save_team_member('{"email":"phase5-agent@example.test","display_name":"Field manager","role":"delivery_agent","employee_code":"FIELD01","active":true,"modules":["procurement","packing","release"]}');
select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000005',true);
do $$ declare target uuid:=current_setting('taazivo_test.fulfillment_order')::uuid; key uuid:=gen_random_uuid();
begin
 assert public.taazivo_fulfillment_access('packing') and public.taazivo_fulfillment_access('procurement');
 begin
   perform public.taazivo_dispatch_selection(current_date,'[]'::jsonb,null,true);
   raise exception 'Field agent allowed bulk changes';
 exception when insufficient_privilege then null; end;
 assert not public.taazivo_fulfillment_access('dispatch') and not public.taazivo_can_manage_orders();
 assert public.taazivo_delivery_workspace(current_setting('taazivo_test.fulfillment_day')::date)#>>'{0,status}'='packed';
 perform public.taazivo_delivery_step(target,key,'ready_for_dispatch','',null);
 perform public.taazivo_delivery_step(target,key,'ready_for_dispatch','',null);
end $$;
select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000001',true);
do $$ begin
 if (select total_paise from public.taazivo_orders where id=current_setting('taazivo_test.fulfillment_order')::uuid)<>6000 then
   raise exception 'Packing adjustment did not update prepaid total';
 end if;
 assert public.taazivo_my_refunds(current_setting('taazivo_test.fulfillment_order')::uuid) is null;
 perform set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000002',true);
 assert public.taazivo_my_refunds(current_setting('taazivo_test.fulfillment_order')::uuid)->>'outstanding'='2100';
end $$;

select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000006',true);
do $$ begin
 if public.taazivo_delivery_workspace(current_setting('taazivo_test.fulfillment_day')::date)<>'[]' then
   raise exception 'Another agent received private route data'; end if;
 begin perform public.taazivo_delivery_step(current_setting('taazivo_test.fulfillment_order')::uuid,'50500000-0000-4000-8000-000000000040','out_for_delivery','',null);
   raise exception 'Another agent could update a delivery';
 exception when insufficient_privilege then null;end;
end $$;

select set_config('request.jwt.claim.sub','50500000-0000-4000-8000-000000000005',true);
do $$
declare target uuid:=current_setting('taazivo_test.fulfillment_order')::uuid;
 day date:=current_setting('taazivo_test.fulfillment_day')::date;
begin
 if not (public.taazivo_delivery_workspace(day)->0->'address_snapshot' ? 'phone') then raise exception 'Assigned agent cannot contact customer';end if;
 perform public.taazivo_delivery_step(target,'50500000-0000-4000-8000-000000000041','out_for_delivery','',null);
 perform public.taazivo_delivery_step(target,'50500000-0000-4000-8000-000000000042','customer_unavailable','No response',null);
 perform public.taazivo_delivery_step(target,'50500000-0000-4000-8000-000000000043','rescheduled','Retry tomorrow',null);
 if public.taazivo_delivery_workspace(day)<>'[]' or jsonb_array_length(public.taazivo_delivery_workspace(day+1))<>1 then
   raise exception 'Delivery did not appear on rescheduled date';end if;
 perform public.taazivo_delivery_step(target,'50500000-0000-4000-8000-000000000044','out_for_delivery','',null);
 begin perform public.taazivo_delivery_step(target,'50500000-0000-4000-8000-000000000045','delivered','',1);
   raise exception 'Cash collection was accepted';
 exception when insufficient_privilege then null;end;
 perform public.taazivo_delivery_step(target,'50500000-0000-4000-8000-000000000045','delivered','',null);
 perform public.taazivo_delivery_step(target,'50500000-0000-4000-8000-000000000045','delivered','',null);
end $$;
reset role;
do $$ begin
 if (select count(*) from public.taazivo_delivery_events where request_key='50500000-0000-4000-8000-000000000045')<>1 then
   raise exception 'Agent retry added duplicate events';end if;
 if not exists(select 1 from public.taazivo_orders where id=current_setting('taazivo_test.fulfillment_order')::uuid and status='delivered' and payment_status='collected') then
   raise exception 'Prepaid order delivery was not recorded';end if;
end $$;
rollback;
