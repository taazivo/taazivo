-- Disposable database only. All test fixtures roll back.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('60600000-0000-4000-8000-000000000001','phase6-admin@example.test',now()),
 ('60600000-0000-4000-8000-000000000002','phase6-customer@example.test',now()),
 ('60600000-0000-4000-8000-000000000003','phase6-other@example.test',now()),
 ('60600000-0000-4000-8000-000000000004','phase6-support@example.test',now()),
 ('60600000-0000-4000-8000-000000000005','phase6-editor@example.test',now());
insert into public.taazivo_staff_roles(user_id,role) values
 ('60600000-0000-4000-8000-000000000001','super_admin'),
 ('60600000-0000-4000-8000-000000000004','support_executive'),
 ('60600000-0000-4000-8000-000000000005','website_manager');
insert into public.taazivo_delivery_batches(zone_id,delivery_date)
 select id,(now() at time zone 'Asia/Kolkata')::date from public.taazivo_delivery_zones limit 1;
insert into public.taazivo_orders(id,customer_id,request_key,address_snapshot,zone_id,batch_id,delivery_date,delivery_slot,subtotal_paise,delivery_fee_paise,status,payment_method)
 select n::uuid,'60600000-0000-4000-8000-000000000002',n::uuid,'{}',zone_id,id,delivery_date,'Standard delivery',10000,0,'delivered','cod'
 from public.taazivo_delivery_batches
 cross join unnest(array['60600000-0000-4000-8000-000000000011','60600000-0000-4000-8000-000000000012']) n;
update public.taazivo_orders set payment_status='collected' where id='60600000-0000-4000-8000-000000000011';

set local role anon;
do $$
begin
 if (select count(*) from public.taazivo_blog_posts)<>5 then raise exception 'Blog seed incomplete'; end if;
 if (public.taazivo_public_reviews(null)->>'count')::int<>0 then raise exception 'Fake reviews seeded'; end if;
 perform public.taazivo_open_ticket('60600000-0000-4000-8000-000000000013',null,'general','Test contact','phase6-guest@example.test','','A guest enquiry');
end; $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','60600000-0000-4000-8000-000000000002',true);
do $$
declare t uuid;
begin
 t:=public.taazivo_open_ticket('60600000-0000-4000-8000-000000000014','60600000-0000-4000-8000-000000000011','replacement','Test customer','untrusted@example.test','','A genuine order issue');
 if t is distinct from public.taazivo_open_ticket('60600000-0000-4000-8000-000000000014','60600000-0000-4000-8000-000000000011','replacement','Test customer','untrusted@example.test','','A genuine order issue') then
   raise exception 'Ticket retry duplicated the thread'; end if;
 perform set_config('taazivo_test.ticket',t::text,true);
 perform public.taazivo_submit_review('60600000-0000-4000-8000-000000000011',null,4,'Real test review');
 begin
   perform public.taazivo_submit_review('60600000-0000-4000-8000-000000000011',null,4,'Duplicate review');
   raise exception 'Duplicate review accepted';
 exception when unique_violation then null; end;
 begin
   perform public.taazivo_submit_review('60600000-0000-4000-8000-000000000011','non-purchased-product',5,'Unverified product');
   raise exception 'A review for an unpurchased product was accepted';
 exception when invalid_parameter_value then null; end;
 if (public.taazivo_public_reviews(null)->>'count')::int<>0 then raise exception 'Unmoderated reviews visible'; end if;
 if exists(select 1 from public.taazivo_notification_feed()) then raise exception 'Customer saw staff notifications'; end if;
end; $$;

select set_config('request.jwt.claim.sub','60600000-0000-4000-8000-000000000003',true);
do $$
begin
 if exists(select 1 from public.taazivo_support_tickets) or exists(select 1 from public.taazivo_support_messages) then
   raise exception 'Customer saw another customer’s support history'; end if;
 begin
   perform public.taazivo_submit_review('60600000-0000-4000-8000-000000000011',null,5,'Wrong customer');
   raise exception 'A different customer reviewed the order';
 exception when insufficient_privilege then null; end;
end; $$;

select set_config('request.jwt.claim.sub','60600000-0000-4000-8000-000000000004',true);
do $$
declare t uuid:=current_setting('taazivo_test.ticket')::uuid;
begin
 if not exists(select 1 from public.taazivo_notification_feed() where href='/admin/support/'||t and title='Customer replacement request' and unread) then
   raise exception 'Support did not get replacement notification'; end if;
 if exists(select 1 from public.taazivo_notification_feed() where key like 'order:%') then raise exception 'Support saw orders feed'; end if;
 perform public.taazivo_read_notification(null);
 if exists(select 1 from public.taazivo_notification_feed() where unread) then raise exception 'Unread state did not update'; end if;
 perform public.taazivo_support_reply(t,'60600000-0000-4000-8000-000000000015','Staff-only details',true);
 perform public.taazivo_support_reply(t,'60600000-0000-4000-8000-000000000016','Your replacement is available.',false);
 perform public.taazivo_update_ticket(t,'resolved','60600000-0000-4000-8000-000000000004','Replacement agreed with customer');
 if public.taazivo_support_order(t)->>'status'<>'delivered' then raise exception 'Linked order did not load'; end if;
 perform public.taazivo_moderate_review((select id from public.taazivo_reviews limit 1),'published','Thank you for reviewing.');
 begin
   perform public.taazivo_finance_report(current_date,current_date,'day');
   raise exception 'Support accessed financial data';
 exception when insufficient_privilege then null; end;
end; $$;

select set_config('request.jwt.claim.sub','60600000-0000-4000-8000-000000000002',true);
do $$
declare review jsonb:=public.taazivo_public_reviews(null)->'items'->0;
begin
 if (select count(*) from public.taazivo_support_messages)<>2 or exists(select 1 from public.taazivo_support_messages where kind='internal') then
   raise exception 'Customer support thread isolation failed'; end if;
 if (review->>'rating')::int<>4 or review ? 'author_id' or review ? 'order_id' or review->>'response'<>'Thank you for reviewing.' then
   raise exception 'Public review projection incorrect'; end if;
 perform public.taazivo_report_review((review->>'id')::uuid,'A test moderation report');
end; $$;

select set_config('request.jwt.claim.sub','60600000-0000-4000-8000-000000000005',true);
do $$
declare post jsonb:=jsonb_build_object('title','Draft fixture','slug','phase6-test-post','category','Fruits',
 'image','/images/taazivo/blog/fruit-bowl.webp','alt','Fruit','description','Draft excerpt','author','Taazivo',
 'tags','[]'::jsonb,'related','[]'::jsonb,'seo_title','','seo_description','',
 'status','scheduled','publish_at',now()+interval '1 day','featured',false,'blocks','[{"type":"p","text":"A future post."}]'::jsonb);
begin
 perform public.taazivo_save_blog(null,post);
 if not exists(select 1 from public.taazivo_blog_posts where slug='phase6-test-post') then raise exception 'Editor could not see schedule'; end if;
end; $$;

set local role anon;
do $$
begin
 if exists(select 1 from public.taazivo_blog_posts where slug='phase6-test-post') then raise exception 'Scheduled article leaked'; end if;
end; $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','60600000-0000-4000-8000-000000000001',true);
do $$
declare order_id uuid:='60600000-0000-4000-8000-000000000012'; r uuid; report jsonb;
 day date:=(now() at time zone 'Asia/Kolkata')::date;
begin
 perform public.taazivo_record_payment(order_id,'60600000-0000-4000-8000-000000000017','failed','upi',10000,null,'Bank declined transfer');
 r:=public.taazivo_record_payment(order_id,'60600000-0000-4000-8000-000000000018','receipt','upi',10000,'PHASE6-UPI-REF','Verified');
 if r is distinct from public.taazivo_record_payment(order_id,'60600000-0000-4000-8000-000000000018','receipt','upi',10000,'PHASE6-UPI-REF','Verified') then
   raise exception 'Payment retry failed'; end if;
 begin perform public.taazivo_record_payment(order_id,gen_random_uuid(),'refund','upi',2500,'BYPASS-REFUND','Bypass');
 raise exception 'Refund bypassed approval';exception when invalid_parameter_value then null;end;
 perform public.taazivo_approve_refund('60600000-0000-4000-8000-000000000019',order_id,false,2500,'Missing item');
 begin perform public.taazivo_issue_refund('60600000-0000-4000-8000-000000000019',2501,'PHASE6-REFUND-REF');
 raise exception 'Wrong transfer matched';exception when invalid_parameter_value then null;end;
 perform public.taazivo_issue_refund('60600000-0000-4000-8000-000000000019',2500,'PHASE6-REFUND-REF');
 perform public.taazivo_issue_refund('60600000-0000-4000-8000-000000000019',2500,'PHASE6-REFUND-REF');
 assert jsonb_array_length(public.taazivo_refund_register())=1;

 begin
   perform public.taazivo_approve_refund(gen_random_uuid(),order_id,false,7501,'Over amount');
   raise exception 'Refund above outstanding balance accepted';
 exception when invalid_parameter_value then null; end;
 perform public.taazivo_record_expense('60600000-0000-4000-8000-000000000020',day,'packaging',700,'Packaging fixture',null);
 report:=public.taazivo_finance_report(day,day,'week');
 if (report->>'receipts')::int<>20000 or (report->>'cod')::int<>10000 or
    (report->>'refunds')::int<>2500 or (report->>'operating_expenses')::int<>700 then
     raise exception 'Wrong totals in financial reports %',report; end if;
 if not exists(select 1 from public.taazivo_notification_feed() where key like 'payment:%' and unread) then
   raise exception 'Finance did not get payment failure notification'; end if;
 if not exists(select 1 from public.taazivo_review_reports) then raise exception 'Abuse report unavailable'; end if;
 if jsonb_array_length(public.taazivo_payment_workspace(day,day,null))<>2 then raise exception 'Wrong payment workspace count'; end if;
 if jsonb_array_length(public.taazivo_customer_report(day,day))<>1 then raise exception 'Customer report incorrect'; end if;
end; $$;
rollback;
