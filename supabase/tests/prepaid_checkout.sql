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
 if (public.taazivo_check_delivery('302026')->>'available')::boolean is not true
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
 addr:=public.taazivo_save_address(null,payload,false);
 if not (select is_default from public.taazivo_addresses where id=addr) then raise exception 'First address not default'; end if;
 unsupported:=public.taazivo_save_address(null,payload||'{"pin":"999999","kind":"Work"}',false);
 begin perform public.taazivo_checkout_quote(unsupported,lines); raise exception 'Unsupported checkout was allowed';
 exception when invalid_parameter_value then null; end;
 quoted:=public.taazivo_checkout_quote(addr,lines);
 if quoted->>'zone_id'<>current_setting('taazivo_test.zone') or (quoted->>'total_paise')::integer<>4500 then
   raise exception 'Order total or exact locality did not match';
 end if;
 begin perform public.taazivo_start_prepaid(addr,lines,'Morning',request,quoted||'{"total_paise":3}'); raise exception 'Changed total was accepted';
 exception when serialization_failure then null; end;
 order_id:=public.taazivo_start_prepaid(addr,lines,'Morning',request,quoted);
 if public.taazivo_start_prepaid(addr,lines,'Morning',request,quoted) is distinct from order_id then raise exception 'Retry created another order'; end if;
 second_quote:=public.taazivo_checkout_quote(addr,lines);
 if (second_quote->>'delivery_date')::date<>(quoted->>'delivery_date')::date+1 then raise exception 'Full batch did not advance delivery'; end if;
 if exists(select 1 from public.taazivo_order_ops) then raise exception 'Internal operations appeared in customer data'; end if;
 if (select stock from public.product_variants where id='50400000-0000-4000-8000-000000000012')<>3 then raise exception 'Stock reserved more or less than once'; end if;
 perform public.taazivo_save_address(addr,payload||'{"house":"99"}',false);
 if (select address_snapshot->>'house' from public.taazivo_orders where id=order_id)<>'14' then raise exception 'Changing an address changed a placed order'; end if;
 perform set_config('taazivo_test.order',order_id::text,true);
end $$;


do $$
begin
  if has_function_privilege(current_user,'public.taazivo_place_order(uuid,jsonb,text,uuid,jsonb)','execute') then
    raise exception 'Legacy checkout is still callable';
  end if;
  begin
    perform public.taazivo_verify_prepaid(current_setting('taazivo_test.order')::uuid, gen_random_uuid(),4500,'TESTUTR12345');
    raise exception 'Customer verified their own payment';
  exception when insufficient_privilege then null; end;
end;
$$;
select set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000001',true);
do $$
declare target uuid:=current_setting('taazivo_test.order')::uuid; attempt uuid;
begin
  select (public.taazivo_prepaid_view(target)->>'id')::uuid into strict attempt;
  if attempt is null then raise exception 'No payment attempt'; end if;
  begin
    perform public.taazivo_change_orders(array[target],'{"status":"confirmed"}');
    raise exception 'Unverified order released';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.taazivo_verify_prepaid(target,attempt,4499,'TESTUTR12345');
    raise exception 'Wrong amount verified';
  exception when invalid_parameter_value then null; end;
  perform public.taazivo_verify_prepaid(target,attempt,4500,'TESTUTR12345');
  perform public.taazivo_verify_prepaid(target,attempt,4500,'TESTUTR12345');
  if not exists(select 1 from public.taazivo_orders where id=target and status='confirmed' and payment_method='upi' and payment_status='collected') then
    raise exception 'Verified payment did not confirm order'; end if;
end;
$$;
reset role;
do $$ begin
  if (select count(*) from public.taazivo_payment_entries where order_id=current_setting('taazivo_test.order')::uuid) <> 1 then
    raise exception 'Bank verification retry created a duplicate receipt';
  end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000002',true);
do $$
declare address uuid; saved uuid; quote jsonb;
 lines jsonb:='[{"variant_id":"50400000-0000-4000-8000-000000000012","quantity":1}]';
begin
  select id into address from public.taazivo_addresses where is_default;
  quote:=public.taazivo_checkout_quote(address,lines);
  saved:=public.taazivo_start_prepaid(address,lines,'Morning',gen_random_uuid(),quote);
  perform set_config('taazivo_test.late_order',saved::text,true);
end;
$$;
reset role;
update public.taazivo_upi_attempts set expires_at=now()-interval '1 second'
  where order_id=current_setting('taazivo_test.late_order')::uuid;
update public.taazivo_delivery_batches set closed_at=now()
  where id=(select batch_id from public.taazivo_orders where id=current_setting('taazivo_test.late_order')::uuid);
set local role authenticated;
select set_config('request.jwt.claim.sub','50400000-0000-4000-8000-000000000001',true);
do $$
declare target uuid:=current_setting('taazivo_test.late_order')::uuid; attempt uuid;
begin
  select (public.taazivo_prepaid_view(target)->>'id')::uuid into attempt;
  if not exists(select 1 from public.taazivo_orders where id=target and status='cancelled' and payment_status='cancelled')
    or (select stock from public.product_variants where id='50400000-0000-4000-8000-000000000012')<>3 then
    raise exception 'Expired checkout did not cancel and release stock'; end if;
  begin
    perform public.taazivo_verify_prepaid(target,attempt,2400,'TESTUTR12345',true);
    raise exception 'Duplicate bank reference was accepted';
  exception when unique_violation then null; end;
  perform public.taazivo_verify_prepaid(target,attempt,2400,'TESTLATE67890',true);
  if not exists(select 1 from public.taazivo_orders where id=target and status='cancelled' and payment_status='collected') then
    raise exception 'Late receipt released a cancelled order or was not recorded'; end if;
  perform public.taazivo_record_payment(target,gen_random_uuid(),'refund','upi',2400,'REFUND67890','Bank refund issued');

end;
$$;
rollback;
