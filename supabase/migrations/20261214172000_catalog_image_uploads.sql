insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('taazivo-catalog-images', 'taazivo-catalog-images', false, 6291456, array['image/webp']);

create index product_images_image_url_idx on public.product_images (image_url);

create policy taazivo_catalog_images_read_published
on storage.objects for select to anon, authenticated using (
  bucket_id = 'taazivo-catalog-images' and exists (
    select 1 from public.product_images i
    join public.products p on p.id = i.product_id
    join public.categories c on c.id = p.category_id
    where i.image_url = '/images/catalog/' || storage.objects.name
      and p.is_active and not p.is_demo and c.is_active and not c.is_demo
  )
);

create policy taazivo_catalog_images_read_staff
on storage.objects for select to authenticated using (
  bucket_id = 'taazivo-catalog-images' and (select public.taazivo_can_manage_catalog())
);

create policy taazivo_catalog_images_insert_staff
on storage.objects for insert to authenticated with check (
  bucket_id = 'taazivo-catalog-images'
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
  and (select public.taazivo_can_manage_catalog())
);

create policy taazivo_catalog_images_delete_unused
on storage.objects for delete to authenticated using (
  bucket_id = 'taazivo-catalog-images' and (select public.taazivo_can_manage_catalog())
  and not exists (select 1 from public.product_images i where i.image_url = '/images/catalog/' || storage.objects.name)
);
