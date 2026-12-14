create function public.taazivo_save_product_with_media(entry jsonb, image_alt text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  saved_count integer;
begin
  if not public.taazivo_can_manage_catalog() then
    raise exception 'Catalog access required' using errcode = '42501';
  end if;
  if jsonb_typeof(entry->'images') is distinct from 'array'
    or cardinality(image_alt) is distinct from jsonb_array_length(entry->'images')
    or exists (select 1 from unnest(image_alt) as alt where char_length(alt) > 240) then
    raise exception 'Check the alternative text for each product image' using errcode = '22023';
  end if;
  saved_count := public.taazivo_save_products(jsonb_build_array(entry));
  update public.product_images as image
  set alt_text = nullif(image_alt[image.sort_order + 1], '')
  from public.products as product
  where product.id = image.product_id and product.slug = entry->>'slug' and not product.is_demo;
  return saved_count;
end;
$$;

create function public.taazivo_assign_catalog_category(category_id uuid, product_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  assigned integer;
begin
  if not public.taazivo_can_manage_catalog() then
    raise exception 'Catalog access required' using errcode = '42501';
  end if;
  if coalesce(cardinality(product_ids), 0) not between 1 and 250
    or not exists (select 1 from public.categories c where c.id = category_id and not c.is_demo)
    or exists (select 1 from unnest(product_ids) chosen(id)
      where not exists (select 1 from public.products p where p.id = chosen.id and not p.is_demo)) then
    raise exception 'Select a category and between 1 and 250 catalog products' using errcode = '22023';
  end if;
  perform p.id from public.products p where p.id = any(product_ids) order by p.id for update;
  insert into public.taazivo_product_categories(product_id, category_id)
    select p.id, $1 from public.products p where p.id = any(product_ids) and p.category_id <> $1
    on conflict do nothing;
  get diagnostics assigned = row_count;
  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
    values (auth.uid(), 'category_products_assigned', '{}'::jsonb, jsonb_build_object('category_id', $1, 'assigned', assigned));
  return assigned;
end;
$$;

revoke all on function public.taazivo_save_product_with_media(jsonb, text[]),
  public.taazivo_assign_catalog_category(uuid, uuid[]) from public, anon;
grant execute on function public.taazivo_save_product_with_media(jsonb, text[]),
  public.taazivo_assign_catalog_category(uuid, uuid[]) to authenticated;

create policy taazivo_catalog_images_read_active_category on storage.objects for select to anon, authenticated using (
  bucket_id = 'taazivo-catalog-images' and exists (
    select 1 from public.categories c
    where c.is_active and not c.is_demo and '/images/catalog/' || storage.objects.name in (c.image_url, c.desktop_banner, c.mobile_banner)
  )
);

alter policy taazivo_catalog_images_delete_unused on storage.objects using (
  bucket_id = 'taazivo-catalog-images' and (select public.taazivo_can_manage_catalog())
  and not exists (select 1 from public.product_images i where i.image_url = '/images/catalog/' || storage.objects.name)
  and not exists (select 1 from public.categories c where '/images/catalog/' || storage.objects.name in (c.image_url, c.desktop_banner, c.mobile_banner))
);
