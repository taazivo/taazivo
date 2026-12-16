begin;

-- Sparse changes for today's packs. Future selling prices keep their existing scheduler.
create function public.taazivo_daily_pack_rates(p_day date, p_version integer, p_entries jsonb, p_publish boolean)
returns integer language plpgsql security definer set search_path='' as $$
declare
  draft public.taazivo_price_drafts%rowtype;
  changes jsonb;
  selling jsonb := '[]';
  change jsonb;
  pack uuid;
  old_market integer;
  old_cost integer;
  cost integer;
  version_after integer;
begin
  if public.taazivo_can_manage_catalog() is not true then
    raise exception 'Catalog access required' using errcode='42501';
  end if;
  if p_day is distinct from (now() at time zone 'Asia/Kolkata')::date or p_publish is null then
    raise exception 'Open today’s price editor to update these rates.' using errcode='22023';
  end if;
  insert into public.taazivo_price_drafts(effective_on) values(p_day) on conflict do nothing;
  select * into strict draft from public.taazivo_price_drafts where effective_on=p_day for update;
  if draft.version is distinct from p_version then
    raise exception 'Pricing changed. Reload the current draft.' using errcode='40001';
  end if;
  changes := case when p_publish then draft.entries else p_entries end;
  if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes)>1000
    or (p_publish and changes='[]'::jsonb)
    or exists (select 1 from jsonb_array_elements(changes) e group by (e->>'variant_id')::uuid having count(*)>1) then
    raise exception 'Check the price changes and duplicate packs.' using errcode='22023';
  end if;
  for change in select value from jsonb_array_elements(changes) order by value->>'variant_id' loop
    pack := (change->>'variant_id')::uuid;
    if not (change ?| array['price_paise','market_paise','cost_paise'])
      or exists (select 1 from jsonb_each(change) e where e.key not in ('variant_id','price_paise','market_paise','cost_paise','previous_market','previous_cost'))
      or (change ? 'price_paise' and coalesce((change->>'price_paise')::integer,0) not between 1 and 100000000)
      or (change ? 'market_paise' and (change->>'market_paise')::integer not between 1 and 100000000)
      or (change ? 'cost_paise' and (change->>'cost_paise')::integer not between 0 and 100000000) then
      raise exception 'Check selling price, market price and cost.' using errcode='22023';
    end if;
    select v.market_price_paise into old_market from public.product_variants v
      join public.products p on p.id=v.product_id where v.id=pack and not v.is_demo and not p.is_demo for update of v;
    if not found then raise exception 'Pack unavailable.' using errcode='22023'; end if;
    if change ? 'price_paise' then
      selling := selling || jsonb_build_array(jsonb_build_object('variant_id',pack,'price_paise',(change->>'price_paise')::integer));
    end if;
    if change ? 'market_paise' then
      if old_market is distinct from (change->>'previous_market')::integer then
        raise exception 'Market price changed. Refresh and review the pack.' using errcode='40001';
      end if;
      if p_publish then perform public.taazivo_set_market_price(pack,(change->>'market_paise')::integer,old_market); end if;
    end if;
    if change ? 'cost_paise' then
      select cost_paise into old_cost from public.taazivo_variant_costs where variant_id=pack for update;
      if old_cost is distinct from (change->>'previous_cost')::integer then
        raise exception 'Cost changed. Refresh and review the pack.' using errcode='40001';
      end if;
      cost := (change->>'cost_paise')::integer;
      if p_publish and cost is distinct from old_cost then
        if cost is null then
          delete from public.taazivo_variant_costs where variant_id=pack;
        else
          insert into public.taazivo_variant_costs(variant_id,cost_paise) values(pack,cost)
            on conflict(variant_id) do update set cost_paise=excluded.cost_paise;
        end if;
        insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
          values(auth.uid(),'pack_cost_updated',jsonb_build_object('variant_id',pack,'paise',old_cost),
                 jsonb_build_object('variant_id',pack,'paise',cost));
      end if;
    end if;
  end loop;
  if p_publish and selling <> '[]'::jsonb then
    -- Only selling prices may reach public history and the checkout quote.
    update public.taazivo_price_drafts set entries=selling where effective_on=p_day;
    return public.taazivo_change_daily_prices(p_day,p_version,selling,true);
  end if;
  update public.taazivo_price_drafts set entries=case when p_publish then '[]'::jsonb else changes end,
    version=version+1,updated_at=now() where effective_on=p_day returning version into version_after;
  return version_after;
end;
$$;
revoke all on function public.taazivo_daily_pack_rates(date,integer,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.taazivo_daily_pack_rates(date,integer,jsonb,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
