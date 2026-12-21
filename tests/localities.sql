-- Disposable local database only, after migrations. Test transaction never commits.
begin;
do $$
declare
 owner_id uuid:=gen_random_uuid(); driver uuid:=gen_random_uuid(); customer uuid:=gen_random_uuid();
 zone uuid; other_zone uuid; area uuid; addr uuid; cat uuid; prod uuid; pack uuid;
 config jsonb; payload jsonb; lines jsonb; quote jsonb; session_id uuid; placed uuid;
begin
 insert into auth.users(id,email_confirmed_at) values(owner_id,now()),(driver,now()),(customer,now());
 insert into public.taazivo_staff_roles(user_id,role) values(owner_id,'super_admin'),(driver,'delivery_agent');
 perform set_config('test.uid',owner_id::text,true);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 config:='{"name":"Test","city":"Jaipur","state":"Rajasthan","slots":["Morning"],"is_active":true,"fee_paise":2500,"minimum_paise":1000,"rules":[{"pin":"302026","locality":"Test Colony","fee_paise":1500,"capacity":1,"minimum_paise":7000,"free_above_paise":15000,"slot":"Early"}]}';
 config:=jsonb_set(config,'{rules,0,agent_id}',to_jsonb(driver));
 zone:=public.taazivo_save_zone(null,config);
 select id into area from public.taazivo_delivery_rules where zone_id=zone;
 perform public.taazivo_save_zone(zone,config);
 assert exists(select from public.taazivo_delivery_rules where id=area);
 begin
  perform public.taazivo_save_zone(null,jsonb_set(config,'{rules,0,locality}','" test  COLONY "'));
  raise exception 'Duplicate accepted';
 exception when sqlstate '22023' then null; end;
 other_zone:=public.taazivo_save_zone(null,jsonb_set(config,'{rules,0,locality}','"Test Society"'));
 assert jsonb_array_length(public.taazivo_check_delivery('302026')->'areas')=2;
 assert not (public.taazivo_check_delivery('302026')->>'available')::boolean;
 assert not (public.taazivo_check_delivery('302025',area::text)->>'available')::boolean;
 assert (public.taazivo_check_delivery('302026',area::text)->>'available')::boolean;
 perform public.taazivo_save_zone(other_zone,jsonb_set(jsonb_set(config,'{rules,0,locality}','"Test Society"'),'{rules,0,enabled}','false'));
 assert jsonb_array_length(public.taazivo_check_delivery('302026')->'areas')=1;
 assert public.taazivo_first_delivery_day('2026-12-12T21:59:59+05:30','22:00')=date '2026-12-13';
 assert public.taazivo_first_delivery_day('2026-12-12T22:00:00+05:30','22:00')=date '2026-12-14';
 insert into public.categories(name,slug,is_active) values('test','test-cat',true) returning id into cat;
 insert into public.products(category_id,name,slug,is_active) values(cat,'test','test-product',true) returning id into prod;
 insert into public.product_variants(product_id,label,unit,quantity,is_active,stock) values(prod,'1kg','kg',1,true,10) returning id into pack;
 insert into public.product_prices(product_variant_id,price_paise,effective_on) values(pack,5000,current_date-1);
 insert into public.taazivo_upi_settings values(true,'shop@test','Test',true,true) on conflict(singleton) do update set app_enabled=true;
 perform set_config('test.uid',customer::text,true);
 perform set_config('request.jwt.claim.sub',customer::text,true);
 begin
  perform public.taazivo_archive('zone',zone);
  raise exception 'Customer archive accepted';
 exception when insufficient_privilege then null; end;
 payload:=jsonb_build_object('full_name','Test','phone','9000000000','kind','Home','house','1','pin','302026','locality_id',area,'city','Fake','locality','Fake');
 begin
  perform public.taazivo_save_address(null,payload-'locality_id',false);
  raise exception 'Unsupported address accepted';
 exception when sqlstate '22023' then null; end;
 addr:=public.taazivo_save_address(null,payload,false);
 lines:=jsonb_build_array(jsonb_build_object('variant_id',pack,'quantity',1));
 begin
  perform public.taazivo_checkout_quote(addr,lines);
  raise exception 'Minimum ignored';
 exception when sqlstate '22023' then assert sqlerrm like '%minimum%'; end;
 assert public.taazivo_checkout_quote(addr,jsonb_set(lines,'{0,quantity}','3'))->>'delivery_fee_paise'='0';
 lines:=jsonb_set(lines,'{0,quantity}','2');
 quote:=public.taazivo_checkout_quote(addr,lines);
 assert quote->>'total_paise'='11500' and quote->>'zone_id'=zone::text and quote#>>'{address_snapshot,city}'='Jaipur';
 begin
  perform public.taazivo_start_checkout_session(addr,lines,'Early',gen_random_uuid(),quote-'delivery_fee_paise');
  raise exception 'Tampered quote accepted';
 exception when serialization_failure then null; end;
 session_id:=public.taazivo_start_checkout_session(addr,lines,'Early',gen_random_uuid(),quote);
 perform public.taazivo_submit_checkout_reference(session_id,'TESTPAY1234');
 perform set_config('test.uid',owner_id::text,true);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 placed:=public.taazivo_review_credit(session_id,11500,'TESTPAY1234',false,clock_timestamp(),'',false);
 assert exists(select from public.taazivo_order_ops where order_id=placed and agent_id=driver);
 assert exists(select from public.taazivo_orders where id=placed and batch_id is not null and payment_status='collected' and zone_id=zone);
 assert public.taazivo_check_delivery('302026',area::text)->>'deliveryDate' <> quote->>'delivery_date';
 begin
  perform public.taazivo_archive('order',placed);
  raise exception 'Active order archived';
 exception when sqlstate '22023' then null; end;
 assert jsonb_array_length(public.taazivo_schedule_summary((quote->>'delivery_date')::date))=1;
 begin
  update public.taazivo_checkout_sessions set verified_at=null where id=session_id;
  update public.taazivo_orders set status='ready_for_packing' where id=placed;
  raise exception 'Unverified payment allowed';
 exception when sqlstate '22023' then null; end;
 perform public.taazivo_change_orders(array[placed],'{"status":"ready_for_packing"}');
 update public.taazivo_orders set status='delivered' where id=placed;
 perform public.taazivo_archive('order',placed);
 perform public.taazivo_archive('zone',zone);
 assert not (public.taazivo_check_delivery('302026',area::text)->>'available')::boolean;
 perform set_config('test.uid',customer::text,true);
 perform set_config('request.jwt.claim.sub',customer::text,true);
 update public.taazivo_addresses set locality_id=null where id=addr;
 begin
  perform public.taazivo_checkout_quote(addr,lines);
  raise exception 'Legacy address accepted';
 exception when sqlstate '22023' then assert sqlerrm like 'Edit your address%'; end;
 assert exists(select from public.taazivo_orders where id=placed and archived_at is not null and total_paise=11500 and address_snapshot=quote->'address_snapshot');
end $$;
rollback;
