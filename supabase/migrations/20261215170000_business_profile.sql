begin;
alter table public.taazivo_business_settings add column city text not null default '',
 add column support_email text not null default '',add column support_phone text not null default '';
create function public.taazivo_save_business(p_cutoff time,p_minutes integer,p_version integer,p_city text,p_phone text,p_email text)
returns void language plpgsql security definer set search_path='' as $$
declare old_profile jsonb; new_profile jsonb;
begin
 perform public.taazivo_update_schedule(p_cutoff,p_version,p_minutes);
 if length(p_city)>100 or (p_phone<>'' and p_phone !~ '^[+]?[0-9]{10,14}$')
    or (p_email<>'' and (p_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or length(p_email)>254)) then
   raise exception 'Check the business city, support phone and email' using errcode='22023';end if;
 select jsonb_build_object('city',city,'phone',support_phone,'email',support_email) into strict old_profile
  from public.taazivo_business_settings where singleton;
 new_profile:=jsonb_build_object('city',p_city,'phone',p_phone,'email',p_email);
 if old_profile<>new_profile then
  update public.taazivo_business_settings set city=p_city,support_email=p_email,support_phone=p_phone,
   updated_at=now(),updated_by=auth.uid(),version=p_version+1 where singleton;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value) values(auth.uid(),'business_profile_updated',old_profile,new_profile);
 end if;
end; $$;
revoke all on function public.taazivo_save_business(time,integer,integer,text,text,text) from public,anon;
grant execute on function public.taazivo_save_business(time,integer,integer,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
