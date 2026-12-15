begin;
do $$
declare
  manager uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); pack uuid; product uuid; entry jsonb; variant jsonb;
  today date:=(now() at time zone 'Asia/Kolkata')::date;
begin
  insert into auth.users(id,email_confirmed_at) values(manager,now()),(buyer,now());
  insert into public.taazivo_staff_roles(user_id,role) values(manager,'super_admin');
  assert not has_function_privilege('anon','public.taazivo_save_product_rates(jsonb,text[])','execute');
  assert not has_table_privilege('anon','public.taazivo_variant_costs','select');
  perform set_config('request.jwt.claim.sub',buyer::text,true);
  begin perform public.taazivo_save_product_rates('{}',null);
    raise exception 'Customer saved product'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',manager::text,true);
  variant := '{"sku":"TEST-RATES","label":"1 kg","unit":"kg","quantity":1,"minimum_order":1,"maximum_order":10,"is_active":true,"selling_paise":2400,"market_paise":2700,"cost_paise":1731}';
  entry:= jsonb_build_object('slug','test-rates','name','Rates','is_active',true,'category_id',(select id from public.categories where not is_demo limit 1),
    'images','["/images/taazivo/home/potato.webp"]'::jsonb,'variants',jsonb_build_array(variant));
  perform public.taazivo_save_product_rates(entry,array['Potato']);
  select id,product_id into strict pack,product from public.product_variants where sku='TEST-RATES';
  assert (select market_price_paise from public.product_variants where id=pack)=2700;
  assert (select price_paise from public.taazivo_effective_prices where product_variant_id=pack)=2400;
  assert (select cost_paise from public.taazivo_variant_costs where variant_id=pack)=1731;
  assert (select alt_text from public.product_images where product_id=product)='Potato';
  perform set_config('request.jwt.claim.sub',buyer::text,true);
  set local role authenticated;
  assert not exists(select 1 from public.taazivo_variant_costs where variant_id=pack);
  reset role;
  perform set_config('request.jwt.claim.sub',manager::text,true);
  variant:=variant || jsonb_build_object('id',pack,'selling_paise',2500,'market_paise',2900,'cost_paise',1900,'previous_market',2700,'previous_selling',1000);
  entry:=entry || jsonb_build_object('id',product,'variants',jsonb_build_array(variant));
  begin perform public.taazivo_save_product_rates(entry,null);
    raise exception 'Stale selling price accepted'; exception when serialization_failure then null; end;
  assert (select cost_paise from public.taazivo_variant_costs where variant_id=pack)=1731;
  assert (select market_price_paise from public.product_variants where id=pack)=2700;
  entry:=jsonb_set(entry,'{variants,0,previous_selling}','2400');
  perform public.taazivo_save_product_rates(entry,null);
  assert (select price_paise from public.taazivo_effective_prices where product_variant_id=pack)=2500;
  -- The saved daily draft stays private until publication. A new daily price wins
  -- over the product editor price without rewriting market comparisons or costs.
  perform public.taazivo_change_daily_prices(today, (select version from public.taazivo_price_drafts where effective_on=today),
    jsonb_build_array(jsonb_build_object('variant_id',pack,'price_paise',2200)), false);
  assert (select price_paise from public.taazivo_effective_prices where product_variant_id=pack)=2500;
  perform public.taazivo_change_daily_prices(today, (select version from public.taazivo_price_drafts where effective_on=today),'[]',true);
  assert (select price_paise from public.taazivo_effective_prices where product_variant_id=pack)=2200;
  assert (select market_price_paise from public.product_variants where id=pack)=2900;
  assert (select cost_paise from public.taazivo_variant_costs where variant_id=pack)=1900;
  update public.taazivo_price_drafts set entries=jsonb_build_array(jsonb_build_object('variant_id',pack,'price_paise',2600)) where effective_on=today;
  begin perform public.taazivo_save_product_rates(entry,null);
    raise exception 'Existing draft overwritten'; exception when serialization_failure then null; end;
  assert (select entries->0->>'price_paise' from public.taazivo_price_drafts where effective_on=today)='2600';
end $$;
rollback;
