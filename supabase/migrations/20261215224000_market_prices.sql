begin;
-- A comparison price is optional, per selling pack, and never part of a checkout quote.
alter table public.product_variants add column market_price_paise integer
  check (market_price_paise between 1 and 100000000);

create function public.taazivo_set_market_price(p_variant uuid, p_paise integer, p_previous integer)
returns void language plpgsql security definer set search_path='' as $$
declare old_price integer;
begin
  if public.taazivo_can_manage_catalog() is not true then
    raise exception 'Catalog access required' using errcode='42501';
  end if;
  if p_paise is not null and p_paise not between 1 and 100000000 then
    raise exception 'Enter a positive market price or clear the field.' using errcode='22023';
  end if;
  select market_price_paise into old_price from public.product_variants
    where id=p_variant and not is_demo for update;
  if not found then raise exception 'Pack unavailable.' using errcode='22023'; end if;
  if old_price is distinct from p_previous then
    raise exception 'Market price has changed. Refresh to see the latest value.' using errcode='40001';
  end if;
  if old_price is not distinct from p_paise then return; end if;
  update public.product_variants set market_price_paise=p_paise where id=p_variant;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
    values(auth.uid(),'market_price_updated',jsonb_build_object('variant_id',p_variant,'paise',old_price),
           jsonb_build_object('variant_id',p_variant,'paise',p_paise));
end; $$;
revoke all on function public.taazivo_set_market_price(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.taazivo_set_market_price(uuid,integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;
