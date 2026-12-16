begin;
do $$
declare
  manager uuid:=gen_random_uuid(); staff uuid:=gen_random_uuid(); visitor uuid:=gen_random_uuid();
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
  d uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); f uuid:=gen_random_uuid();
  pack uuid:=gen_random_uuid(); protected_pack uuid:=gen_random_uuid();
  cat uuid; selection jsonb; entry jsonb;
begin
  insert into auth.users(id,email_confirmed_at) values(manager,now()),(staff,now()),(visitor,now());
  insert into public.taazivo_staff_roles(user_id,role) values(manager,'super_admin'),(staff,'product_manager');
  select id into cat from public.categories where not is_demo limit 1;
  insert into public.products(id,category_id,name,slug,is_active) values
    (a,cat,'Manual','retention-manual',true),(b,cat,'Empty','retention-empty',false),
    (c,cat,'Due','retention-due',true),(d,cat,'Recent','retention-recent',true),
    (e,cat,'Stock','retention-stock',true),(f,cat,'Restore','retention-restore',true);
  insert into public.product_variants(id,product_id,sku,label,unit,quantity,is_active) values
    (pack,a,'RETENTION-A','1 kg','kg',1,true),(protected_pack,e,'RETENTION-E','1 kg','kg',1,true);
  insert into public.taazivo_inventory_movements(variant_id,reason,packs) values(protected_pack,'fixture',1);
  entry:=jsonb_build_object('variant_id',protected_pack,'price_paise',2500);
  insert into public.taazivo_price_drafts(effective_on,entries) values(current_date+25,
    jsonb_build_array(jsonb_build_object('variant_id',pack,'price_paise',1300),entry));

  assert not has_function_privilege('anon','public.taazivo_delete_archived_products(jsonb)','execute');
  assert not has_function_privilege('authenticated','public.taazivo_expire_products()','execute');
  assert not has_function_privilege('authenticated','public.taazivo_remove_archived_product(uuid,timestamptz,boolean)','execute');
  perform set_config('request.jwt.claim.sub',manager::text,true);
  assert public.taazivo_bulk_delete('product',jsonb_build_array(a,b,c,d,e,f))=6;
  select jsonb_agg(jsonb_build_object('id',id,'archived_at',archived_at)) into selection
    from public.products where id in (a,b);
  assert exists(select from public.taazivo_product_archive() where product_id=e and protected);
  assert exists(select from public.taazivo_product_archive() where product_id=a and not protected and delete_after=now()+interval '720 hours');
  perform set_config('request.jwt.claim.sub',visitor::text,true);
  assert not exists(select from public.taazivo_product_archive());
  begin perform public.taazivo_delete_archived_products(selection);
    raise exception 'Customer could permanently delete'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',staff::text,true);
  begin perform public.taazivo_delete_archived_products(selection);
    raise exception 'Catalog staff could permanently delete'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',manager::text,true);
  perform public.taazivo_product_status(jsonb_build_array(f),'active');
  begin perform public.taazivo_delete_archived_products(selection||jsonb_build_object('id',f,'archived_at',now()));
    raise exception 'Restored row deleted'; exception when invalid_parameter_value then null; end;
  begin perform public.taazivo_delete_archived_products(selection||selection);
    raise exception 'Duplicate selection allowed'; exception when invalid_parameter_value then null; end;
  begin perform public.taazivo_delete_archived_products(jsonb_build_array(jsonb_build_object('id',a,'archived_at',now()-interval '1 second')));
    raise exception 'Stale timestamp accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.taazivo_delete_archived_products(selection||jsonb_build_object('id',e,'archived_at',now()));
    raise exception 'Stock history removed'; exception when invalid_parameter_value then null; end;
  assert (select count(*) from public.products where id in (a,b,e,f))=4;
  assert public.taazivo_delete_archived_products(selection)=2;
  assert not exists(select from public.products where id in(a,b));
  assert not exists(select from public.product_variants where id=pack);
  assert (select version=1 and entries=jsonb_build_array(entry) from public.taazivo_price_drafts where effective_on=current_date+25);
  assert (select count(*) from public.taazivo_admin_audit where actor_id=manager and action='product_permanently_deleted')=2;

  update public.products set archived_at=now()-interval '720 hours' where id in (c,e);
  update public.products set archived_at=now()-interval '720 hours'+interval '1 second' where id=d;
  perform public.taazivo_bulk_delete('product',jsonb_build_array(c));
  assert public.taazivo_expire_products()=1;
  assert public.taazivo_expire_products()=0;
  assert not exists(select from public.products where id=c);
  assert (select count(*) from public.products where id in (d,e,f))=3;
  assert exists(select from public.taazivo_inventory_movements where variant_id=protected_pack);
  assert exists(select from public.taazivo_admin_audit where actor_id is null and action='product_permanently_deleted'
    and previous_value->>'id'=c::text and new_value->>'automatic'='true');
end $$;
rollback;
