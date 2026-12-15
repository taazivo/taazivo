begin;
do $$
declare actor uuid:=gen_random_uuid(); v integer; proposed time;
begin
 insert into auth.users(id,email_confirmed_at) values(actor,now());
 perform set_config('request.jwt.claim.sub',actor::text,true);
 select version,order_cutoff into v,proposed from public.taazivo_business_settings;
 begin
   perform public.taazivo_update_schedule(proposed,v,15);
   raise exception 'Customer modified the schedule';
 exception when insufficient_privilege then null; end;
 insert into public.taazivo_staff_roles(user_id,role) values(actor,'super_admin');
 perform public.taazivo_update_schedule(proposed,v,15);
 assert (select version=v+1 and review_minutes=15 from public.taazivo_business_settings);
 assert exists(select from public.taazivo_admin_audit where actor_id=actor and action='payment_review_window');
 begin
   perform public.taazivo_update_schedule(proposed,v,30);
   raise exception 'Stale update was accepted';
 exception when serialization_failure then null; end;
 assert public.taazivo_first_delivery_day('2026-12-15T21:59:59+05:30','22:00')='2026-12-16';
 assert public.taazivo_first_delivery_day('2026-12-15T22:00:00+05:30','22:00')='2026-12-17';
end $$;
rollback;
