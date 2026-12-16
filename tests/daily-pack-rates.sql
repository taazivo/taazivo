begin;
do $$
declare
  manager uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid();
  today date:=(now() at time zone 'Asia/Kolkata')::date;
  a uuid; b uuid; c uuid; original integer; other integer; v integer:=0; changes jsonb;
begin
  insert into auth.users(id,email_confirmed_at) values(manager,now()),(buyer,now());
  insert into public.taazivo_staff_roles(user_id,role) values(manager,'super_admin');
  assert not has_function_privilege('anon','public.taazivo_daily_pack_rates(date,integer,jsonb,boolean)','execute');
  perform set_config('request.jwt.claim.sub',buyer::text,true);
  begin perform public.taazivo_daily_pack_rates(today,0,'[]',false);
    raise exception 'Buyer changed rates'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',manager::text,true);
  select id into a from product_variants where sku='STOREFRONT-POTATO';
  select id into b from product_variants where sku='STOREFRONT-TOMATO';
  select id into c from product_variants where sku='STOREFRONT-ONION';
  select price_paise into strict original from taazivo_effective_prices where product_variant_id=b;
  select price_paise into strict other from taazivo_effective_prices where product_variant_id=c;
  changes:=jsonb_build_array(jsonb_build_object('variant_id',a,'price_paise',2175,'market_paise',2900,'cost_paise',1453),
    jsonb_build_object('variant_id',b,'cost_paise',1123));
  v:=taazivo_daily_pack_rates(today,v,changes,false);
  assert not exists(select 1 from taazivo_variant_costs where variant_id in(a,b));
  assert (select market_price_paise from product_variants where id=a) is null;
  begin perform taazivo_daily_pack_rates(today,0,'[]',true);
    raise exception 'Stale publish'; exception when serialization_failure then null; end;
  v:=taazivo_daily_pack_rates(today,v,'[]',true);
  assert (select price_paise from taazivo_effective_prices where product_variant_id=a)=2175;
  assert (select market_price_paise from product_variants where id=a)=2900;
  assert (select cost_paise from taazivo_variant_costs where variant_id=a)=1453;
  assert (select cost_paise from taazivo_variant_costs where variant_id=b)=1123;
  assert (select price_paise from taazivo_effective_prices where product_variant_id=b)=original;
  assert (select price_paise from taazivo_effective_prices where product_variant_id=c)=other;
  v:=taazivo_daily_pack_rates(today,v,jsonb_build_array(jsonb_build_object('variant_id',a,'previous_market',2900,'market_paise',3010)),false);
  v:=taazivo_daily_pack_rates(today,v,'[]',true);
  assert (select price_paise from taazivo_effective_prices where product_variant_id=a)=2175;
  assert (select cost_paise from taazivo_variant_costs where variant_id=a)=1453;
  assert (select market_price_paise from product_variants where id=a)=3010;
  begin perform taazivo_daily_pack_rates(today,v,jsonb_build_array(jsonb_build_object('variant_id',a,'cost_paise',-1)),false);
    raise exception 'Negative cost'; exception when invalid_parameter_value then null; end;
  perform set_config('request.jwt.claim.sub',buyer::text,true);
  set local role authenticated;
  assert not exists(select 1 from public.taazivo_variant_costs);
  assert not exists(select 1 from public.taazivo_price_drafts);
end $$;
rollback;
