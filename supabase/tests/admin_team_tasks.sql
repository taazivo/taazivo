begin;

insert into auth.users(id,email,email_confirmed_at) values
  ('78000000-0000-4000-8000-000000000001','task-owner@example.test',now()),
  ('78000000-0000-4000-8000-000000000002','task-assignee@example.test',now()),
  ('78000000-0000-4000-8000-000000000003','task-staff@example.test',now()),
  ('78000000-0000-4000-8000-000000000004','task-customer@example.test',now());

insert into public.taazivo_staff_roles(user_id,role) values
  ('78000000-0000-4000-8000-000000000001','super_admin'),
  ('78000000-0000-4000-8000-000000000002','delivery_agent'),
  ('78000000-0000-4000-8000-000000000003','product_manager');

set local role authenticated;
select set_config('request.jwt.claim.sub','78000000-0000-4000-8000-000000000001',true);
do $$
declare
  task constant uuid := '78000000-0000-4000-8000-000000000005';
  assignee constant uuid := '78000000-0000-4000-8000-000000000002';
begin
  perform public.taazivo_assign_team_task(task,'Check loaded boxes',assignee,now(),'high');
  perform public.taazivo_assign_team_task(task,'Check loaded boxes',assignee,now(),'high');
  if (select count(*) from public.taazivo_team_tasks where id = task) <> 1 or
      (select count(*) from public.taazivo_admin_audit where new_value->>'task_id' = task::text) <> 1 then
    raise exception 'Assignment retry created duplicate records';
  end if;

  perform set_config('request.jwt.claim.sub','78000000-0000-4000-8000-000000000003',true);
  if exists (select 1 from public.taazivo_team_tasks where id = task) then
    raise exception 'Other staff can read an assigned task';
  end if;
  begin
    perform public.taazivo_update_team_task(task,1,'completed');
    raise exception 'Other staff can edit an assigned task';
  exception when insufficient_privilege then null; end;
  begin
    perform public.taazivo_assign_team_task(gen_random_uuid(),'Unauthorized',assignee,now(),'high');
    raise exception 'Other staff can assign a task';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub',assignee::text,true);
  if not exists (select 1 from public.taazivo_team_tasks where id = task) then
    raise exception 'Assignee cannot read their task';
  end if;
  perform public.taazivo_update_team_task(task,1,'in_progress');
  perform public.taazivo_update_team_task(task,1,'in_progress');
  begin
    perform public.taazivo_update_team_task(task,1,'completed');
    raise exception 'Stale change overwrote current status';
  exception when serialization_failure then null; end;
  perform public.taazivo_update_team_task(task,2,'completed');
  if not exists (select 1 from public.taazivo_team_tasks where id = task and status = 'completed' and version = 3) then
    raise exception 'Task update failed';
  end if;

  perform set_config('request.jwt.claim.sub','78000000-0000-4000-8000-000000000004',true);
  if exists (select 1 from public.taazivo_team_tasks where id = task) then
    raise exception 'Customer can see team tasks';
  end if;
end;
$$;

set local role anon;
do $$
begin
  if has_table_privilege(current_user,'public.taazivo_team_tasks','SELECT') or
     has_function_privilege(current_user,'public.taazivo_update_team_task(uuid,integer,text)','EXECUTE') then
    raise exception 'Anonymous task access';
  end if;
end;
$$;
rollback;
