begin;
do $$
declare employee uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); data jsonb; category uuid; product uuid;
begin
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values(employee,'order@example.test',now(),'{}'),(buyer,'buyer@example.test',now(),'{"display_name":"Test Person"}');
 insert into public.taazivo_staff_roles(user_id,role) values(employee,'super_admin');
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 begin perform public.taazivo_customer_directory();
 raise exception 'Customer accessed directory';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',employee::text,true);
 data:=public.taazivo_customer_directory('person','','none');
 assert data->>'count'='1' and data#>>'{rows,0,name}'='Test Person' and data#>>'{rows,0,delivered}'='0';
 select id into product from public.products where not is_demo limit 1;
 select id into category from public.categories where not is_demo and id<>(select category_id from public.products where id=product) limit 1;
 perform public.taazivo_category_membership(category,array[product],'{}');
 assert exists(select from public.taazivo_product_categories where category_id=category and product_id=product);
 perform public.taazivo_category_membership(category,'{}',array[product]);
 assert not exists(select from public.taazivo_product_categories where category_id=category and product_id=product);
end $$;
rollback;
