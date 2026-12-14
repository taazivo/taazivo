create table public.taazivo_team_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  assignee_id uuid not null references auth.users(id) on delete cascade,
  assignee_name text not null,
  due_at timestamptz not null,
  priority text not null check (priority in ('normal', 'high')),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed')),
  version integer not null default 1
);

create index taazivo_team_tasks_assignee_due on public.taazivo_team_tasks (assignee_id, due_at, id);
alter table public.taazivo_team_tasks enable row level security;
revoke all on public.taazivo_team_tasks from public, anon, authenticated;
grant select on public.taazivo_team_tasks to authenticated;
create policy team_tasks_read on public.taazivo_team_tasks for select to authenticated using (
  exists (select 1 from public.taazivo_staff_roles r where r.user_id = (select auth.uid())
    and (r.role = 'super_admin' or taazivo_team_tasks.assignee_id = r.user_id))
);

create function public.taazivo_assign_team_task(p_id uuid, p_title text, p_assignee uuid, p_due timestamptz, p_priority text)
returns void language plpgsql security definer set search_path = '' as $$
declare employee text;
begin
  if not exists (select 1 from public.taazivo_staff_roles where user_id = auth.uid() and role = 'super_admin') then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  select display_name into employee from public.taazivo_team_directory() where user_id = p_assignee and active;
  if employee is null then raise exception 'Choose an active staff member' using errcode = '22023'; end if;
  insert into public.taazivo_team_tasks(id, title, assignee_id, assignee_name, due_at, priority)
    values (p_id, btrim(p_title), p_assignee, employee, p_due, p_priority)
    on conflict (id) do nothing;
  if found then
    insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
      values (auth.uid(), 'team_task_assigned', '{}'::jsonb, jsonb_build_object('task_id',p_id,'user_id',p_assignee,'title',btrim(p_title)));
  end if;
end;
$$;

create function public.taazivo_update_team_task(p_id uuid, p_version integer, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare task public.taazivo_team_tasks;
begin
  select t.* into task from public.taazivo_team_tasks t
    where t.id = p_id and exists (select 1 from public.taazivo_staff_roles r
      where r.user_id = auth.uid() and (r.role = 'super_admin' or r.user_id = t.assignee_id))
    for update;
  if not found then raise exception 'Task access required' using errcode = '42501'; end if;
  if task.status = p_status then return; end if;
  if task.version is distinct from p_version then raise exception 'Task was updated' using errcode = '40001'; end if;
  update public.taazivo_team_tasks set status = p_status, version = version + 1 where id = p_id;
  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
    values (auth.uid(), 'team_task_status_changed', jsonb_build_object('status',task.status),
      jsonb_build_object('task_id',p_id,'user_id',task.assignee_id,'title',task.title,'status',p_status));
end;
$$;
revoke all on function public.taazivo_assign_team_task(uuid,text,uuid,timestamptz,text),
  public.taazivo_update_team_task(uuid,integer,text) from public, anon;
grant execute on function public.taazivo_assign_team_task(uuid,text,uuid,timestamptz,text),
  public.taazivo_update_team_task(uuid,integer,text) to authenticated;
