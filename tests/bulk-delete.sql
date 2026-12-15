begin;
do $$
declare
 manager uuid:=gen_random_uuid(); visitor uuid:=gen_random_uuid(); k text;
 c uuid:=gen_random_uuid(); child uuid:=gen_random_uuid(); busy uuid; product uuid;
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); z uuid; rule uuid;
begin
 insert into auth.users(id,email_confirmed_at) values(manager,now()),(visitor,now());
 insert into public.taazivo_staff_roles(user_id,role) values(manager,'super_admin');
 assert not has_function_privilege('anon','public.taazivo_bulk_delete(text,jsonb)','execute');
 perform set_config('request.jwt.claim.sub',visitor::text,true);
 foreach k in array array['product','category','review','area','zone'] loop
   begin perform public.taazivo_bulk_delete(k,jsonb_build_array(c));
     raise exception 'Customer could delete %',k; exception when insufficient_privilege then null; end;
 end loop;
 perform set_config('request.jwt.claim.sub',manager::text,true);
 insert into public.categories(id,name,slug) values(c,'Empty','fixture-empty'),(child,'Child','fixture-child');
 update public.categories set parent_id=c where id=child;
 select id,category_id into product,busy from public.products where not is_demo limit 1;
 begin perform public.taazivo_bulk_delete('category',jsonb_build_array(child,busy));
   raise exception 'In-use category removed'; exception when invalid_parameter_value then null; end;
 begin perform public.taazivo_bulk_delete('category',jsonb_build_array(c));
   raise exception 'Parent removed alone'; exception when invalid_parameter_value then null; end;
 assert public.taazivo_bulk_delete('category',jsonb_build_array(c,child))=2;
 assert not exists(select from public.categories where id in(c,child));
 assert public.taazivo_bulk_delete('product',jsonb_build_array(product))=1;
 assert exists(select from public.products where id=product and archived_at is not null and not is_active);
 insert into public.taazivo_reviews(id,rating,body) values(a,5,'Test one'),(b,4,'Test two');
 begin perform public.taazivo_bulk_delete('review',jsonb_build_array(a,b,gen_random_uuid()));
   raise exception 'Stale selection accepted'; exception when invalid_parameter_value then null; end;
 assert (select count(*) from public.taazivo_reviews where id in(a,b))=2;
 assert public.taazivo_bulk_delete('review',jsonb_build_array(a,b))=2;
 assert not exists(select from public.taazivo_reviews where id in(a,b));
 z:=public.taazivo_save_zone(null,'{"name":"Removal test","city":"Jaipur","state":"Rajasthan","slots":["Morning"],"rules":[{"pin":"302026","locality":"First area"},{"pin":"302026","locality":"Second area"}],"fee_paise":0,"minimum_paise":0,"is_active":true}');
 select id into rule from public.taazivo_delivery_rules where zone_id=z and locality='first area';
 assert public.taazivo_bulk_delete('area',jsonb_build_array(rule))=1;
 assert (select count(*) from public.taazivo_delivery_rules where zone_id=z and enabled)=1;
 assert public.taazivo_bulk_delete('zone',jsonb_build_array(z))=1;
 assert exists(select from public.taazivo_delivery_zones where id=z and archived_at is not null and not is_active);
 assert not exists(select from public.taazivo_delivery_rules where zone_id=z and enabled);
end $$;
rollback;
