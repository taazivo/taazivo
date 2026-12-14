alter table public.taazivo_team_tasks
  add column description text not null default '' check (length(description) <= 3000),
  add column business_module text not null default 'general' check (business_module in ('general','catalog','pricing','orders','procurement','inventory','packing','dispatch','delivery','support','payments')),
  add column internal_notes text not null default '' check (length(internal_notes) <= 3000);

create function public.taazivo_save_task(p_id uuid, p_version integer, p_entry jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare employee text; previous public.taazivo_team_tasks; saved public.taazivo_team_tasks;
  assignee uuid := (p_entry->>'assignee')::uuid;
begin
  if not exists (select 1 from public.taazivo_staff_roles where user_id = auth.uid() and role = 'super_admin') then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  select display_name into employee from public.taazivo_team_directory() where user_id = assignee and active;
  if employee is null then raise exception 'Choose an active staff member' using errcode = '22023'; end if;
  if p_version is null then
    insert into public.taazivo_team_tasks(id,title,assignee_id,assignee_name,due_at,priority,description,business_module,internal_notes)
    values(p_id,btrim(p_entry->>'title'),assignee,employee,(p_entry->>'due')::timestamptz,p_entry->>'priority',
      p_entry->>'description',p_entry->>'module',p_entry->>'notes')
    on conflict (id) do nothing returning * into saved;
    if not found then return; end if;
  else
    select * into previous from public.taazivo_team_tasks where id=p_id for update;
    if not found or previous.version <> p_version then
      raise exception 'Task was updated' using errcode = '40001';
    end if;
    update public.taazivo_team_tasks set title=btrim(p_entry->>'title'),assignee_id=assignee,assignee_name=employee,
      due_at=(p_entry->>'due')::timestamptz,priority=p_entry->>'priority',description=p_entry->>'description',
      business_module=p_entry->>'module',internal_notes=p_entry->>'notes',version=version+1
    where id=p_id returning * into saved;
  end if;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
  values(auth.uid(), case when p_version is null then 'team_task_assigned' else 'team_task_edited' end,
    jsonb_build_object('user_id',previous.assignee_id,'status',previous.status),
    jsonb_build_object('task_id',saved.id,'user_id',saved.assignee_id,'title',saved.title,'status',saved.status));
end;
$$;

create function public.taazivo_task_activity(p_id uuid)
returns table(id bigint, action text, created_at timestamptz, status text)
language sql stable security definer set search_path = '' as $$
  select a.id,a.action,a.created_at,a.new_value->>'status'
  from public.taazivo_admin_audit a
  where a.new_value->>'task_id'=p_id::text
    and a.action in ('team_task_assigned','team_task_edited','team_task_status_changed')
    and exists(select 1 from public.taazivo_team_tasks t join public.taazivo_staff_roles r
      on r.user_id=auth.uid() and (r.role='super_admin' or r.user_id=t.assignee_id) where t.id=p_id)
  order by a.created_at desc,a.id desc limit 30;
$$;

revoke all on function public.taazivo_save_task(uuid,integer,jsonb), public.taazivo_task_activity(uuid) from public,anon;
grant execute on function public.taazivo_save_task(uuid,integer,jsonb), public.taazivo_task_activity(uuid) to authenticated;

alter table public.taazivo_team_tasks add column source_batch_id uuid unique references public.taazivo_delivery_batches(id) on delete set null;
create function public.taazivo_create_batch_task()
returns trigger language plpgsql security definer set search_path='' as $$
declare owner_id uuid; owner_name text;
begin
  if old.closed_at is not null or new.closed_at is null or not exists(
    select 1 from public.taazivo_orders o where o.batch_id=new.id and o.status in ('confirmed','procurement_pending')
  ) then return new; end if;
  select u.id,coalesce(p.display_name,nullif(u.raw_user_meta_data->>'display_name',''),'Owner')
    into owner_id,owner_name from public.taazivo_staff_roles r join auth.users u on u.id=r.user_id
    left join public.taazivo_team_profiles p on p.user_id=u.id
    where r.role='super_admin' order by r.created_at,r.user_id limit 1;
  if owner_id is not null then
    insert into public.taazivo_team_tasks(title,assignee_id,assignee_name,due_at,priority,business_module,description,source_batch_id)
    values('Review procurement for closed batch',owner_id,owner_name,greatest(new.closed_at,now())+interval '1 hour',
      'normal','procurement','Review the confirmed orders and procurement requirements for this delivery batch.',new.id)
    on conflict (source_batch_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.taazivo_create_batch_task() from public,anon,authenticated;
create trigger taazivo_create_batch_task after update of closed_at on public.taazivo_delivery_batches
  for each row execute function public.taazivo_create_batch_task();
