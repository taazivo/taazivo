create or replace function public.taazivo_check_delivery(p_pin text,p_locality text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  found_rules integer;
  zone_count integer;
  next_day date;
  cutoff time;
  area_labels text[];
begin
  if coalesce(p_pin,'') !~ '^[1-9][0-9]{5}$' or length(coalesce(p_locality,''))>100 then
    raise exception 'Enter a valid PIN code' using errcode='22023';
  end if;
  select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
  select count(*),array_agg(distinct initcap(r.locality) order by initcap(r.locality)) filter (where r.locality<>'')
  into found_rules,area_labels
  from public.taazivo_delivery_rules r join public.taazivo_delivery_zones z on r.zone_id=z.id
  where z.is_active and r.pin=p_pin;
  select count(*),min(public.taazivo_next_zone_date(z.id,public.taazivo_first_delivery_day(now(),cutoff))) into zone_count,next_day
  from public.taazivo_match_delivery(p_pin,p_locality,null,null) z;
  return jsonb_build_object('pin',p_pin,'available',case when p_locality is null then found_rules>0 else zone_count>0 end,
    'needsLocality',zone_count<>1 and found_rules>0,'deliveryDate',case when zone_count=1 then next_day end,
    'cutoff',to_char(cutoff,'HH24:MI'),'localities',coalesce(area_labels,'{}'::text[]));
end;
$$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('taazivo-profile-photos','taazivo-profile-photos',false,262144,array['image/webp']);

create policy taazivo_read_own_profile_photo on storage.objects for select to authenticated
using (bucket_id='taazivo-profile-photos' and name=(select auth.uid())::text || '/avatar.webp');

create policy taazivo_create_own_profile_photo on storage.objects for insert to authenticated
with check (bucket_id='taazivo-profile-photos' and name=(select auth.uid())::text || '/avatar.webp');

create policy taazivo_update_own_profile_photo on storage.objects for update to authenticated
using (bucket_id='taazivo-profile-photos' and name=(select auth.uid())::text || '/avatar.webp')
with check (bucket_id='taazivo-profile-photos' and name=(select auth.uid())::text || '/avatar.webp');
