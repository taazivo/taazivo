begin;

insert into auth.users(id,email,email_confirmed_at) values
  ('72000000-0000-4000-8000-000000000001','desktop-owner@example.test',now()),
  ('72000000-0000-4000-8000-000000000002','desktop-catalog@example.test',now()),
  ('72000000-0000-4000-8000-000000000003','desktop-customer@example.test',now());
insert into public.taazivo_staff_roles(user_id,role) values
  ('72000000-0000-4000-8000-000000000001','super_admin'),
  ('72000000-0000-4000-8000-000000000002','product_manager');

set local role anon;
do $$
begin
  if has_function_privilege(current_user, 'public.taazivo_team_directory()', 'EXECUTE')
    or has_function_privilege(current_user, 'public.taazivo_assign_catalog_category(uuid,uuid[])', 'EXECUTE')
    or has_function_privilege(current_user, 'public.taazivo_admin_order_value()', 'EXECUTE') then
    raise exception 'Guest admin RPC access';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000003',true);
do $$
begin
  begin
    if (select count(*) from public.taazivo_admin_order_value()) <> 7 then
    raise exception 'The order value chart did not return seven business days';
  end if;
  perform public.taazivo_save_team_member('{}');
    raise exception 'Customer modified staff access';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.taazivo_save_product_with_media('{}',array[]::text[]);
    raise exception 'Customer changed catalog media';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000002',true);
do $$
declare
  primary_category uuid;
  secondary_category uuid;
  product uuid;
begin
  begin
    perform public.taazivo_team_directory();
    raise exception 'Catalog staff accessed the team directory';
  exception when insufficient_privilege then null;
  end;
  primary_category := public.taazivo_save_category('{"slug":"desktop-primary","name":"Sample Primary","is_active":true}');
  secondary_category := public.taazivo_save_category('{"slug":"desktop-secondary","name":"Sample Secondary","is_active":false}');
  perform public.taazivo_save_product_with_media(
    jsonb_build_object('slug','desktop-pears','name','Sample Pears','category_id',primary_category,
      'is_active',true,'images','["/images/taazivo/home/potato.webp","/images/taazivo/home/tomato.webp"]'::jsonb),
    array['A group of fresh pears','A pear from the side']);
  select id into strict product from public.products where slug = 'desktop-pears';
  if (select alt_text from public.product_images where product_id=product and is_primary) is distinct from 'A group of fresh pears' then
    raise exception 'Alternative text was not committed';
  end if;
  if public.taazivo_assign_catalog_category(secondary_category,array[product,product]) <> 1
    or public.taazivo_assign_catalog_category(secondary_category,array[product]) <> 0 then
    raise exception 'Assignment is not idempotent';
  end if;
  if not exists(select 1 from public.taazivo_product_categories where product_id=product and category_id=secondary_category) then
    raise exception 'Assignment was not saved';
  end if;
  if (select category_id from public.products where id=product) is distinct from primary_category then
    raise exception 'Additional assignment overwrote primary category';
  end if;
  insert into storage.objects(bucket_id,name) values ('taazivo-catalog-images','72000000-0000-4000-8000-000000000004.webp');
  perform public.taazivo_save_category(jsonb_build_object('id',primary_category,'slug','desktop-primary','name','Sample Primary','is_active',true,
    'image_url','/images/catalog/72000000-0000-4000-8000-000000000004.webp'));
  delete from storage.objects where name='72000000-0000-4000-8000-000000000004.webp';
  if not exists(select 1 from storage.objects where name='72000000-0000-4000-8000-000000000004.webp') then
    raise exception 'A referenced category photo was deleted';
  end if;
end;
$$;

set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$
begin
  if not exists(select 1 from storage.objects where name='72000000-0000-4000-8000-000000000004.webp') then
    raise exception 'Active category images should be public';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000001',true);
do $$
begin
  perform public.taazivo_save_team_member('{"email":"desktop-catalog@example.test","display_name":"Sample Catalog Staff","employee_code":"TZ-020","role":"product_manager","active":false}');
  if not exists (select 1 from public.taazivo_team_directory() d where d.employee_code='TZ-020' and not d.active) then
    raise exception 'Suspended staff profile was not retained';
  end if;
  begin
    perform public.taazivo_save_team_member('{"email":"desktop-owner@example.test","display_name":"Sample Owner","employee_code":"TZ-021","role":"order_manager","active":false}');
    raise exception 'Owner role was editable';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000002',true);
do $$
begin
  if public.taazivo_can_manage_catalog() then raise exception 'Suspended employee retained catalog access'; end if;
end;
$$;
rollback;
