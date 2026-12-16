begin;

-- Save the product, media, private cost and confirmed public prices atomically.
-- Older product forms and imports keep their existing save functions.
create function public.taazivo_save_product_rates(entry jsonb, image_alt text[])
returns integer language plpgsql security definer set search_path='' as $$
declare
  pack jsonb;
  pack_id uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  prices jsonb := '[]';
  draft public.taazivo_price_drafts%rowtype;
  next_version integer;
begin
  if public.taazivo_can_manage_catalog() is not true then
    raise exception 'Catalog access required' using errcode='42501';
  end if;
  if jsonb_typeof(entry->'variants') is distinct from 'array'
     or jsonb_array_length(entry->'variants') not between 1 and 40 then
    raise exception 'Check the selling packs.' using errcode='22023';
  end if;
  if image_alt is null then
    perform public.taazivo_save_products(jsonb_build_array(entry));
  else
    perform public.taazivo_save_product_with_media(entry,image_alt);
  end if;
  if exists (select 1 from jsonb_array_elements(entry->'variants') v where v ? 'selling_paise') then
    insert into public.taazivo_price_drafts(effective_on) values(today) on conflict do nothing;
    select * into strict draft from public.taazivo_price_drafts where effective_on=today for update;
    if draft.entries <> '[]'::jsonb then
      raise exception 'Finish today’s saved draft in Daily Pricing before changing a selling price here.' using errcode='40001';
    end if;
  end if;
  for pack in select value from jsonb_array_elements(entry->'variants') loop
    if not (pack ? 'market_paise' or pack ? 'selling_paise') then continue; end if;
    select v.id into strict pack_id from public.product_variants v
      join public.products p on v.product_id=p.id
      where p.slug=entry->>'slug' and v.sku=trim(pack->>'sku') and not v.is_demo and not p.is_demo
      and (nullif(pack->>'id','') is null or v.id=(pack->>'id')::uuid);
    if pack ? 'market_paise' then
      perform public.taazivo_set_market_price(pack_id,(pack->>'market_paise')::integer,(pack->>'previous_market')::integer);
    end if;
    if pack ? 'selling_paise' then
      if (select price_paise from public.taazivo_effective_prices where product_variant_id=pack_id)
          is distinct from (pack->>'previous_selling')::integer then
        raise exception 'Selling price changed. Refresh to see the latest price.' using errcode='40001';
      end if;
      prices := prices || jsonb_build_array(jsonb_build_object('variant_id',pack_id,'price_paise',(pack->>'selling_paise')::integer));
    end if;
  end loop;
  if prices <> '[]'::jsonb then
    next_version := public.taazivo_change_daily_prices(today,draft.version,prices,false);
    perform public.taazivo_change_daily_prices(today,next_version,prices,true);
  end if;
  return 1;
end;
$$;
revoke all on function public.taazivo_save_product_rates(jsonb,text[]) from public,anon,authenticated;
grant execute on function public.taazivo_save_product_rates(jsonb,text[]) to authenticated;
notify pgrst,'reload schema';
commit;
