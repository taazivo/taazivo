begin;
do $$
declare
  manager uuid:=gen_random_uuid(); visitor uuid:=gen_random_uuid(); pack uuid; selling integer;
begin
  insert into auth.users(id,email_confirmed_at) values(manager,now()),(visitor,now());
  insert into public.taazivo_staff_roles(user_id,role) values(manager,'super_admin');
  select v.id,p.price_paise into strict pack,selling from public.product_variants v
    join public.taazivo_effective_prices p on p.product_variant_id=v.id
    where v.is_active and not v.is_demo limit 1;
  assert not has_function_privilege('anon','public.taazivo_set_market_price(uuid,integer,integer)','execute');
  perform set_config('request.jwt.claim.sub',visitor::text,true);
  begin perform public.taazivo_set_market_price(pack,2700,null);
    raise exception 'Customer wrote a market price'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',manager::text,true);
  begin perform public.taazivo_set_market_price(pack,0,null);
    raise exception 'Zero accepted'; exception when invalid_parameter_value then null; end;
  perform public.taazivo_set_market_price(pack,2700,null);
  set local role anon;
  assert (select market_price_paise from public.product_variants where id=pack)=2700;
  reset role;
  assert (select price_paise from public.taazivo_effective_prices where product_variant_id=pack)=selling;
  begin perform public.taazivo_set_market_price(pack,2900,null);
    raise exception 'Stale update accepted'; exception when serialization_failure then null; end;
  perform public.taazivo_set_market_price(pack,null,2700);
  assert (select market_price_paise from public.product_variants where id=pack) is null;
  assert (select count(*) from public.taazivo_admin_audit where actor_id=manager and action='market_price_updated')=2;
end $$;
rollback;
