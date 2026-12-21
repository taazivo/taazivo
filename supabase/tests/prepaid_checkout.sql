-- Isolated checkout, bank verification and order release.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('50400000-0000-4000-8000-000000000001','phase4-manager@example.test',now()),
 ('50400000-0000-4000-8000-000000000002','phase4-customer@example.test',now()),
 ('50400000-0000-4000-8000-000000000003','phase4-other@example.test',now()),
 ('50400000-0000-4000-8000-000000000004','phase4-agent@example.test',now());
insert into public.taazivo_staff_roles(user_id,role) values
 ('50400000-0000-4000-8000-000000000001','super_admin'),('50400000-0000-4000-8000-000000000004','delivery_agent');
insert into public.categories(id,name,slug,is_active) values('50400000-0000-4000-8000-000000000010','Test fruit','phase4-fruit',true);
insert into public.products(id,category_id,name,slug,is_active) values
 ('50400000-0000-4000-8000-000000000011','50400000-0000-4000-8000-000000000010','Test apple','phase4-apple',true);
insert into public.product_variants(id,product_id,sku,label,unit,quantity,is_active,stock) values
 ('50400000-0000-4000-8000-000000000012','50400000-0000-4000-8000-000000000011','PHASE4-APPLE','500 g','g',500,true,5);
insert into public.product_prices(product_variant_id,price_paise,effective_on) values
 ('50400000-0000-4000-8000-000000000012',2100,(now() at time zone 'Asia/Kolkata')::date);
do $$ begin
 if public.taazivo_first_delivery_day('2026-12-12T21:59:59+05:30','22:00')<>date '2026-12-13'
    or public.taazivo_first_delivery_day('2026-12-12T22:00:00+05:30','22:00')<>date '2026-12-14' then
   raise exception 'Cutoff scheduling is wrong at the boundary';
 end if;
end $$;

insert into public.taazivo_upi_settings values(true,'taazivo@fixture','Taazivo sample merchant',true,true);
set local role anon;
do $$ begin
 if (public.taazivo_check_delivery('302026')->>'available')::boolean is not false
    or (public.taazivo_check_delivery('999999')->>'available')::boolean is not false then raise exception 'PIN serviceability mismatch'; end if;
 begin perform 1 from public.taazivo_addresses; raise exception 'Anonymous address access was allowed';
 exception when insufficient_privilege then null; end;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000001',true);
do $$
declare zone uuid;
begin
 zone:=public.taazivo_save_zone(null,jsonb_build_object('name','Phase 4 exact locality','city','Jaipur','state','Rajasthan',
  'fee_paise',300,'minimum_paise',1000,'free_above_paise',10000,'capacity',1,'slots',jsonb_build_array('Morning'),
  'rules',jsonb_build_array(jsonb_build_object('pin','302026','locality','Test locality')),
  'agent_ids',jsonb_build_array('50400000-0000-4000-8000-000000000004'),'is_active',true));
 perform set_config('taazivo_test.zone',zone::text,true);
end $$;

select set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000002',true);
do $$
declare addr uuid; unsupported uuid; order_id uuid; quoted jsonb; second_quote jsonb;
 lines jsonb:='[{"variant_id":"50400000-0000-4000-8000-000000000012","quantity":2}]';
 payload jsonb:='{"full_name":"Fixture Customer","phone":"9876543210","house":"14","locality":"Test locality","city":"Jaipur","state":"Rajasthan","pin":"302026","kind":"Home"}';
 request uuid:='50400000-0000-4000-8000-000000000020';
begin
 payload:=payload||jsonb_build_object('locality_id',public.taazivo_check_delivery('302026')#>>'{areas,0,id}');
 addr:=public.taazivo_save_address(null,payload,false);
 if not (select is_default from public.taazivo_addresses where id=addr) then raise exception 'First address not default'; end if;
 begin unsupported:=public.taazivo_save_address(null,payload||'{"pin":"999999","kind":"Work"}',false);
 raise exception 'Unsupported checkout was allowed';
 exception when invalid_parameter_value then null; end;
 quoted:=public.taazivo_checkout_quote(addr,lines);
 if quoted->>'zone_id'<>current_setting('taazivo_test.zone') or (quoted->>'total_paise')::integer<>4500 then
   raise exception 'Order total or exact locality did not match';
 end if;
 begin perform public.taazivo_start_checkout_session(addr,lines,'Morning',request,quoted||'{"total_paise":3}'); raise exception 'Changed total was accepted';
 exception when serialization_failure then null; end;
 order_id:=public.taazivo_start_checkout_session(addr,lines,'Morning',request,quoted);
 if public.taazivo_start_checkout_session(addr,lines,'Morning',request,quoted) is distinct from order_id then raise exception 'Retry created another order'; end if;
 if exists(select from public.taazivo_orders) then raise exception 'Unpaid order created'; end if;
 -- Exercise the currently deployed API and roll back its test order.
 begin
   begin perform public.taazivo_mark_checkout_paid(order_id,'');
   raise exception 'Missing UTR accepted'; exception when invalid_parameter_value then null; end;
   perform public.taazivo_mark_checkout_paid(order_id,'LEGACY123456');
   assert public.taazivo_checkout_session_view(order_id)->>'status'='paid_claimed';
   assert not exists(select from public.taazivo_orders);
   assert not has_function_privilege(current_user,'public.taazivo_post_verified_checkout(uuid,integer,text,boolean)','execute');
   begin perform public.taazivo_verify_checkout_session(order_id,4500,'LEGACY123456',false);
     raise exception 'Buyer confirmed own payment';
   exception when insufficient_privilege then null; end;
   perform set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000001',true);
   begin perform public.taazivo_verify_checkout_session(order_id,4499,'LEGACY123456',false);
     raise exception 'Legacy amount mismatch accepted';
   exception when invalid_parameter_value then null; end;
   assert public.taazivo_verify_checkout_session(order_id,4500,'LEGACY123456',false) is not null;
   raise exception 'rollback compatibility test' using errcode='ZX001';
 exception when sqlstate 'ZX001' then null; end;
 begin perform public.taazivo_submit_checkout_reference(order_id,'');
 raise exception 'Empty claim accepted'; exception when invalid_parameter_value then null; end;
 perform set_config('taazivo_test.buyer',auth.uid()::text,true);
 begin perform public.taazivo_claim_upi(order_id,'12345678','gpay');
 raise exception 'Invalid numeric UTR accepted'; exception when invalid_parameter_value then null; end;
 perform public.taazivo_claim_upi(order_id,'TESTUTR12345','gpay');
 assert exists(select from public.taazivo_my_checkouts() where id=order_id and state='Pending verification');
 assert not exists(select from public.taazivo_checkout_register());
 begin perform public.taazivo_decide_claim(order_id,'rejected','Buyer');
 raise exception 'Buyer changed claim';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000003',true);
 assert public.taazivo_checkout_session_view(order_id) is null;
 assert not exists(select from public.taazivo_my_checkouts());
 unsupported:=public.taazivo_save_address(null,payload,false);
 second_quote:=public.taazivo_checkout_quote(unsupported,lines);
 unsupported:=public.taazivo_start_checkout_session(unsupported,lines,'Morning',gen_random_uuid(),second_quote);
 begin perform public.taazivo_claim_upi(unsupported,'testutr12345','paytm');
 raise exception 'Duplicate claim from another customer allowed'; exception when invalid_parameter_value then null;end;
 perform set_config('request.jwt.claim.sub',current_setting('taazivo_test.buyer'),true);
 perform public.taazivo_submit_checkout_reference(order_id,'testutr12345');
 begin perform public.taazivo_submit_checkout_reference(order_id,'CHANGED12345');
 raise exception 'Claim overwritten'; exception when invalid_parameter_value then null; end;
 perform public.taazivo_save_address(addr,payload||'{"house":"99"}',false);
 assert public.taazivo_checkout_session_view(order_id)#>>'{address_snapshot,house}'='14';
 perform set_config('taazivo_test.session',order_id::text,true);
 assert not has_function_privilege(current_user,'public.taazivo_place_order(uuid,jsonb,text,uuid,jsonb)','execute');
 assert not has_function_privilege(current_user,'public.taazivo_start_prepaid(uuid,jsonb,text,uuid,jsonb)','execute');
 begin
  perform public.taazivo_review_credit(order_id,4500,'TESTUTR12345',false,clock_timestamp(),'',false);
  raise exception 'Customer verified own payment';
 exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000001',true);
do $$
declare target uuid:=current_setting('taazivo_test.session')::uuid; placed uuid;
begin
 begin
  perform public.taazivo_review_credit(target,4499,'TESTUTR12345',false,clock_timestamp(),'',false);
  raise exception 'Wrong amount verified';
 exception when invalid_parameter_value then null; end;
 begin perform public.taazivo_review_credit(target,4500,'WRONG123456',false,clock_timestamp(),'',false);
 raise exception 'Unmatched bank reference accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.taazivo_review_credit(target,4501,'TESTUTR12345',false,clock_timestamp(),'',false);
 raise exception 'Overpayment verified'; exception when invalid_parameter_value then null;end;
 perform public.taazivo_decide_claim(target,'rejected','Cannot match');
 begin perform public.taazivo_review_credit(target,4500,'TESTUTR12345',false,clock_timestamp(),'',false);
 raise exception 'Rejected payment approved'; exception when invalid_parameter_value then null; end;
 perform public.taazivo_decide_claim(target,'correction','Check the receipt');
 perform set_config('request.jwt.claim.sub',current_setting('taazivo_test.buyer'),true);
 perform public.taazivo_submit_checkout_reference(target,'TESTUTR12345');
 perform set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000001',true);
 perform public.taazivo_review_credit(target,null,null,false,null,'Cannot match yet',true);
 assert exists(select from public.taazivo_review_flags() where session_id=target);
 begin perform public.taazivo_review_credit(target,4500,'TESTUTR12345',false,now()+interval '1 hour','',false);
 raise exception 'Future bank credit allowed';exception when invalid_parameter_value then null;end;
 placed:=public.taazivo_review_credit(target,4500,'TESTUTR12345',false,clock_timestamp(),'',false);
 assert public.taazivo_review_credit(target,4500,'TESTUTR12345',false,clock_timestamp(),'',false)=placed;
 assert exists(select from public.taazivo_orders where id=placed and status='confirmed' and payment_status='collected');
 assert exists(select from public.taazivo_checkout_register() where session_id=target and status='verified');
 assert jsonb_array_length(public.taazivo_payment_history(target))>=3;
 perform set_config('request.jwt.claims',jsonb_build_object('amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from now())))))::text,true);
 perform public.taazivo_merchant_upi('{"merchant_id":"new@fixture","merchant_name":"New shop","instructions":"Check receipt","app_enabled":false,"qr_enabled":true}');
 assert public.taazivo_checkout_session_view(target)->>'merchant_id'='taazivo@fixture';
 perform set_config('taazivo_test.order',placed::text,true);
end $$;
reset role;
do $$ begin
 assert (select count(*) from public.taazivo_payment_entries where order_id=current_setting('taazivo_test.order')::uuid)=1;
 assert (select stock from public.product_variants where id='50400000-0000-4000-8000-000000000012')=3;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000002',true);
do $$
declare address uuid; saved uuid; quote jsonb;
 lines jsonb:='[{"variant_id":"50400000-0000-4000-8000-000000000012","quantity":1}]';
begin
 select id into address from public.taazivo_addresses where is_default;
 quote:=public.taazivo_checkout_quote(address,lines);
 assert (quote->>'delivery_date')::date=(select delivery_date+1 from public.taazivo_orders where id=current_setting('taazivo_test.order')::uuid);
 saved:=public.taazivo_start_checkout_session(address,lines,'Morning',gen_random_uuid(),quote);
 assert public.taazivo_checkout_session_view(saved)->>'merchant_id'='new@fixture';
 assert public.taazivo_checkout_session_view(saved)->>'instructions'='Check receipt';
 begin perform public.taazivo_submit_checkout_reference(saved,'testutr12345');
 raise exception 'Duplicate claim allowed'; exception when invalid_parameter_value then null; end;
 perform set_config('taazivo_test.late_order',saved::text,true);
end $$;

reset role;
update public.taazivo_checkout_sessions set expires_at=now()-interval '1 second'
 where id=current_setting('taazivo_test.late_order')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000001',true);
do $$
declare late uuid:=current_setting('taazivo_test.late_order')::uuid;
begin
 begin
  perform public.taazivo_review_credit(late,2400,'LATEUTR12345',false,clock_timestamp(),'',false);
  raise exception 'Expired checkout released';
 exception when invalid_parameter_value then null; end;
 begin
  perform public.taazivo_review_credit(late,2400,'testutr12345',true,clock_timestamp(),'',false);
  raise exception 'Duplicate late receipt';
 exception when invalid_parameter_value then assert sqlerrm like '%already recorded%'; end;
 assert public.taazivo_review_credit(late,2400,'LATEUTR12345',true,clock_timestamp(),'',false) is null;
 perform public.taazivo_approve_refund(late,late,true,2400,'Expired payment');
 assert public.taazivo_refund_register()#>>'{0,refunded}'='0';
 perform public.taazivo_issue_refund(late,2400,'LATE-REFUND-TEST');
 assert public.taazivo_refund_register()#>>'{0,refunded}'='2400';
 assert not exists(select from public.taazivo_pending_checkouts() where session_id=late);
 assert (select count(*) from public.taazivo_orders)=1;
end $$;
rollback;
