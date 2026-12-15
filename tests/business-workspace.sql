begin;
do $$
declare actor uuid:=gen_random_uuid(); v integer; r uuid;
begin
 insert into auth.users(id,email_confirmed_at) values(actor,now());
 perform set_config('request.jwt.claim.sub',actor::text,true);
 insert into public.taazivo_staff_roles(user_id,role) values(actor,'super_admin');
 select version into v from public.taazivo_business_settings;
 perform public.taazivo_save_business('22:00',15,v,'Test city','9876543210','staff@example.test');
 assert (select support_email='staff@example.test' and version=v+1 and review_minutes=15 from public.taazivo_business_settings);
 begin perform public.taazivo_save_business('21:30',10,v+1,'Test city','invalid','staff@example.test');
 raise exception 'Bad phone accepted';exception when invalid_parameter_value then null;end;
 assert (select version=v+1 and order_cutoff='22:00' from public.taazivo_business_settings);
 begin perform public.taazivo_merchant_upi('{"merchant_id":"test@fixture","merchant_name":"Test","app_enabled":true,"qr_enabled":true}');
 raise exception 'Merchant saved without reauth'; exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',floor(extract(epoch from now())))))::text,true);
 perform public.taazivo_merchant_upi('{"merchant_id":"test@fixture","merchant_name":"Test","app_enabled":true,"qr_enabled":true}');
 assert public.taazivo_merchant_upi()->>'merchant_id'='test@fixture';
 begin perform public.taazivo_save_testimonial(null,4,'Test only','Test customer','','','','',false);
 raise exception 'Testimonial saved without consent';exception when invalid_parameter_value then null;end;
 r:=public.taazivo_save_testimonial(null,4,'Test only','Test customer','','','','Fixture only',true);
 assert exists(select from public.taazivo_reviews where id=r and order_id is null and status='pending');
 assert (public.taazivo_public_reviews(null)->>'count')::int=0;
end $$;
rollback;

begin;
do $$
declare actor uuid:=gen_random_uuid(); t uuid;
begin
 insert into auth.users(id,email,email_confirmed_at) values(actor,'example@example.test',now());
 perform set_config('request.jwt.claim.sub',actor::text,true);
 t:=public.taazivo_open_ticket(gen_random_uuid(),null,'general','Local test','example@example.test','','Join the delivery waitlist (PIN 302026): Test colony');
 begin perform public.taazivo_defer_requests(array[t],true);raise exception 'Customer deferred their own request';
 exception when insufficient_privilege then null;end;
 insert into public.taazivo_staff_roles(user_id,role) values(actor,'super_admin');
 perform public.taazivo_defer_requests(array[t],true);
 assert (select deferred from public.taazivo_request_reviews where ticket_id=t);
 perform public.taazivo_defer_requests(array[t],false);
 assert not (select deferred from public.taazivo_request_reviews where ticket_id=t);
 assert not (public.taazivo_check_delivery('302026')->>'available')::boolean;
end $$;
rollback;
