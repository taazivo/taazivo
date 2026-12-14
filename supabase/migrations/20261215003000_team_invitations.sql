alter table public.taazivo_team_profiles add column invitation_pending boolean not null default false;
alter table public.taazivo_team_profiles add column assigned_zones uuid[] not null default '{}';

create function public.taazivo_stage_team_invite(p_owner uuid,p_user uuid,p_entry jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare confirmed boolean; zone_ids uuid[];
begin
  if not exists(select 1 from public.taazivo_staff_roles where user_id=p_owner and role='super_admin')
    or p_user=p_owner or exists(select 1 from public.taazivo_staff_roles where user_id=p_user)
    or exists(select 1 from public.taazivo_team_profiles where user_id=p_user) then
    raise exception 'This account cannot be invited' using errcode='42501';
  end if;
  select email_confirmed_at is not null into strict confirmed from auth.users
    where id=p_user and lower(email)=lower(p_entry->>'email') for update;
  select array(select distinct value::uuid from jsonb_array_elements_text(p_entry->'zones')) into zone_ids;
  if exists (select 1 from unnest(zone_ids) z(id) where not exists (
      select 1 from public.taazivo_delivery_zones d where d.id=z.id and d.is_active)) then
    raise exception 'Choose active delivery areas' using errcode='22023';
  end if;
  insert into public.taazivo_team_profiles(user_id,display_name,employee_code,phone,role,active,invitation_pending,assigned_zones)
  values(p_user,p_entry->>'display_name',upper(p_entry->>'employee_code'),nullif(p_entry->>'phone',''),
    p_entry->>'role',confirmed,not confirmed,zone_ids);
  if confirmed then
    insert into public.taazivo_staff_roles(user_id,role) values(p_user,p_entry->>'role');
  end if;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
  values(p_owner,'team_member_invited','{}',jsonb_build_object('user_id',p_user,'active',confirmed));
end;
$$;

create function public.taazivo_activate_team_invite()
returns trigger language plpgsql security definer set search_path='' as $$
declare staff_role text;
begin
  update public.taazivo_team_profiles set active=true, invitation_pending=false, updated_at=now()
    where user_id=new.id and invitation_pending returning role into staff_role;
  if found then
    insert into public.taazivo_staff_roles(user_id,role) values(new.id,staff_role) on conflict (user_id) do nothing;
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
      values(new.id,'team_invitation_accepted','{}',jsonb_build_object('user_id',new.id,'active',true));
  end if;
  return new;
end;
$$;
create trigger taazivo_activate_team_invite after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.taazivo_activate_team_invite();

create function public.taazivo_team_invite_status()
returns table(user_id uuid, invitation_pending boolean, assigned_zones uuid[])
language sql stable security definer set search_path='' as $$
  select p.user_id,p.invitation_pending,p.assigned_zones from public.taazivo_team_profiles p
  where exists(select 1 from public.taazivo_staff_roles r where r.user_id=auth.uid() and r.role='super_admin');
$$;
revoke all on function public.taazivo_stage_team_invite(uuid,uuid,jsonb),public.taazivo_activate_team_invite(),
  public.taazivo_team_invite_status() from public,anon,authenticated;
grant execute on function public.taazivo_stage_team_invite(uuid,uuid,jsonb) to service_role;
grant execute on function public.taazivo_team_invite_status() to authenticated;

create or replace function public.taazivo_save_team_member(member jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  previous_role text;
  email_confirmed boolean;
  submitted_role text := member->>'role';
  enabled boolean := (member->>'active')::boolean;
begin
  if not exists (select 1 from public.taazivo_staff_roles r where r.user_id = auth.uid() and r.role = 'super_admin') then
    raise exception 'Owner access required' using errcode = '42501';
  end if;

  select u.id,u.email_confirmed_at is not null into target,email_confirmed from auth.users u
  where lower(u.email) = lower(trim(member->>'email'))
  for update;
  if target is null then
    raise exception 'The employee needs a confirmed Taazivo account before access can be assigned' using errcode = '22023';
  end if;

  select r.role into previous_role from public.taazivo_staff_roles r where r.user_id = target for update;
  if target = auth.uid() or previous_role = 'super_admin' or submitted_role = 'super_admin' then
    raise exception 'Owner accounts cannot be changed from Team' using errcode = '42501';
  end if;
  if enabled is null or submitted_role not in ('website_manager','product_manager','order_manager',
    'procurement_manager','packing_staff','delivery_agent','support_executive') then
    raise exception 'Select a staff role and account status' using errcode = '22023';
  end if;

  if not email_confirmed and (enabled or not exists(select 1 from public.taazivo_team_profiles where user_id=target)) then
    raise exception 'The employee must confirm their account before access can be restored' using errcode='22023';
  end if;

  insert into public.taazivo_team_profiles(user_id, display_name, employee_code, phone, role, active)
  values (target, trim(member->>'display_name'), upper(trim(member->>'employee_code')), nullif(trim(member->>'phone'), ''), submitted_role, enabled)
  on conflict (user_id) do update set display_name = excluded.display_name, employee_code = excluded.employee_code,
    phone = excluded.phone, role = excluded.role, active = excluded.active, invitation_pending=false, updated_at = now();

  if enabled then
    insert into public.taazivo_staff_roles(user_id, role)
    values (target, submitted_role) on conflict (user_id) do update set role = excluded.role;
  else
    delete from public.taazivo_staff_roles r where r.user_id = target;
  end if;
  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
  values (auth.uid(), 'team_member_saved', jsonb_build_object('user_id',target,'role',previous_role),
    jsonb_build_object('user_id',target,'role',submitted_role,'active',enabled));
end;
$$;

