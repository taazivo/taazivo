-- Run after applying the catalog management migration on a disposable database.
begin;
insert into auth.users(id,email,email_confirmed_at) values
  ('50300000-0000-4000-8000-000000000001','phase3-pricing@example.test',now()),
  ('50300000-0000-4000-8000-000000000002','phase3-content@example.test',now());
insert into public.taazivo_staff_roles(user_id,role) values
  ('50300000-0000-4000-8000-000000000001','product_manager'),
  ('50300000-0000-4000-8000-000000000002','website_manager');

set local role authenticated;
select set_config('request.jwt.claim.sub','50300000-0000-4000-8000-000000000002',true);
do $$ begin
  begin
    perform public.taazivo_save_category('{"slug":"phase3-category","name":"Test category"}');
    raise exception 'Website Manager could change catalog';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','50300000-0000-4000-8000-000000000001',true);
do $$
declare
  day date := (now() at time zone 'Asia/Kolkata')::date;
  cat uuid;
  pack uuid;
  entry jsonb;
  v integer;
begin
  cat := public.taazivo_save_category('{"slug":"phase3-category","name":"Test category","is_active":true}');
  perform public.taazivo_save_products(jsonb_build_array(jsonb_build_object(
    'slug','phase3-pear','name','Pear','category_id',cat,'is_active',true,
    'variants','[{"sku":"PHASE3-PEAR","label":"500 g","unit":"g","quantity":500,"stock":5,"minimum_order":2,"maximum_order":4,"is_active":true,"cost_paise":1600}]'::jsonb
  )));
  select id into strict pack from public.product_variants where sku='PHASE3-PEAR';
  entry := jsonb_build_array(jsonb_build_object('variant_id',pack,'price_paise',2500));
  v := public.taazivo_change_daily_prices(day,coalesce((select version from public.taazivo_price_drafts where effective_on=day),0),entry,false);
  if exists (select 1 from public.taazivo_effective_prices where product_variant_id=pack) then raise exception 'Draft became public'; end if;
  begin
    perform public.taazivo_change_daily_prices(day,v-1,'[]',true);
    raise exception 'Stale publication was allowed';
  exception when serialization_failure then null;
  end;
  perform public.taazivo_change_daily_prices(day,v,'[]',true);
  if (select price_paise from public.taazivo_effective_prices where product_variant_id=pack) is distinct from 2500 then raise exception 'Price did not become effective'; end if;
  v := public.taazivo_change_daily_prices(day+1,coalesce((select version from public.taazivo_price_drafts where effective_on=day+1),0),entry,false);
  perform public.taazivo_change_daily_prices(day+1,v,'[]',true);
  if not exists (select 1 from public.taazivo_admin_audit where actor_id=auth.uid() and action='prices_scheduled') then raise exception 'Missing audit event'; end if;
end $$;

set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
  begin
    perform 1 from public.taazivo_variant_costs;
    raise exception 'Anonymous cost access was allowed';
  exception when insufficient_privilege then null;
  end;
  if exists (
    select 1 from public.price_history h join public.product_variants v on v.id=h.product_variant_id
    where v.sku='PHASE3-PEAR' and h.effective_on > (now() at time zone 'Asia/Kolkata')::date
  ) then raise exception 'Scheduled price became public early'; end if;
end $$;
rollback;
