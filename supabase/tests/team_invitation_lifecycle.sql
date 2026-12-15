begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('78010000-0000-4000-8000-000000000001','team-owner@example.test',now()),
 ('78010000-0000-4000-8000-000000000002','team-invite@example.test',null);
insert into public.taazivo_staff_roles(user_id,role) values ('78010000-0000-4000-8000-000000000001','super_admin');

set local role service_role;
select public.taazivo_stage_team_invite('78010000-0000-4000-8000-000000000001','78010000-0000-4000-8000-000000000002',
 '{"email":"team-invite@example.test","display_name":"Test Employee","employee_code":"FIXTURE01","role":"order_manager","zones":[],"modules":["procurement","support"]}');
reset role;

do $$ begin
  if exists(select 1 from public.taazivo_staff_roles where user_id='78010000-0000-4000-8000-000000000002') then
    raise exception 'Invite granted access before email confirmation'; end if;
end $$;
update auth.users set email_confirmed_at=now() where id='78010000-0000-4000-8000-000000000002';

set local role authenticated;
select set_config('request.jwt.claim.sub','78010000-0000-4000-8000-000000000001',true);
select public.taazivo_save_task('78010000-0000-4000-8000-000000000003',null,
 jsonb_build_object('assignee','78010000-0000-4000-8000-000000000002','title','Check orders','due',now(),
 'priority','high','description','Review outstanding orders','notes','Confirm payment first','module','orders'));
select set_config('request.jwt.claim.sub','78010000-0000-4000-8000-000000000002',true);
do $$ begin
  assert public.taazivo_fulfillment_access('procurement') and public.taazivo_phase6_access('support');
  assert not public.taazivo_phase6_access('finance') and not public.taazivo_phase6_access('blog');
  begin perform public.taazivo_save_team_member('{"active":true,"role":"super_admin"}');
   raise exception 'Self promotion allowed';exception when insufficient_privilege then null;end;
  if not public.taazivo_can_manage_orders() then raise exception 'Employee did not get order access'; end if;
  perform public.taazivo_update_team_task('78010000-0000-4000-8000-000000000003',1,'in_progress');
end $$;

select set_config('request.jwt.claim.sub','78010000-0000-4000-8000-000000000001',true);
do $$ begin
  if (select count(*) from public.taazivo_task_activity('78010000-0000-4000-8000-000000000003')) <> 2 then
    raise exception 'Owner did not see task activity'; end if;
  perform public.taazivo_save_team_member('{"email":"team-invite@example.test","display_name":"Test Employee","employee_code":"FIXTURE01","role":"delivery_agent","active":true,"modules":["packing","release"]}');
  perform public.taazivo_save_team_member('{"email":"team-invite@example.test","display_name":"Test Employee","employee_code":"FIXTURE01","role":"product_manager","active":true}');
end $$;
select set_config('request.jwt.claim.sub','78010000-0000-4000-8000-000000000002',true);
do $$ begin
  assert not public.taazivo_fulfillment_access('procurement') and not public.taazivo_phase6_access('support');
  if public.taazivo_can_manage_orders() or not public.taazivo_can_manage_catalog() then
    raise exception 'Employee role change did not take effect'; end if;
end $$;

select set_config('request.jwt.claim.sub','78010000-0000-4000-8000-000000000001',true);
select public.taazivo_save_team_member('{"email":"team-invite@example.test","display_name":"Test Employee","employee_code":"FIXTURE01","role":"product_manager","active":false}');
select set_config('request.jwt.claim.sub','78010000-0000-4000-8000-000000000002',true);
do $$ begin
  assert cardinality(public.taazivo_modules())=0;
  if public.taazivo_can_manage_catalog() or exists(select 1 from public.taazivo_team_tasks) then
    raise exception 'Suspended employee retained access'; end if;
end $$;
select set_config('request.jwt.claim.sub','78010000-0000-4000-8000-000000000001',true);
select public.taazivo_save_team_member('{"email":"team-invite@example.test","display_name":"Test Employee","employee_code":"FIXTURE01","role":"product_manager","active":true}');
select public.taazivo_save_task('78010000-0000-4000-8000-000000000003',2,
 jsonb_build_object('assignee','78010000-0000-4000-8000-000000000001','title','Check orders','due',now(),
 'priority','normal','description','Review outstanding orders','notes','Confirm bank payment','module','orders'));
select set_config('request.jwt.claim.sub','78010000-0000-4000-8000-000000000002',true);
do $$ begin
  if not public.taazivo_can_manage_catalog() or exists (select 1 from public.taazivo_team_tasks) then
    raise exception 'Restored employee permissions or reassignment are incorrect';
  end if;
end $$;
rollback;
