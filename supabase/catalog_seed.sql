-- Initial Taazivo storefront products based on the supplied homepage reference.
-- Prices below are the values shown in that reference and should be updated to
-- the seller's verified selling prices before taking paid orders.

with category_seed(name, slug, image_url, sort_order) as (
  values
    ('Vegetables', 'vegetables', '/images/taazivo/category-vegetables.jpg', 1),
    ('Fruits', 'fruits', '/images/taazivo/category-fruits.jpg', 2),
    ('Leafy Greens', 'leafy-greens', '/images/taazivo/category-leafy-greens.jpg', 3),
    ('Seasonal Picks', 'seasonal-picks', '/images/taazivo/category-fruits.jpg', 4),
    ('Farm Boxes', 'farm-boxes', '/images/taazivo/category-farm-box.jpg', 5),
    ('Herbs & Essentials', 'herbs-essentials', '/images/taazivo/category-herbs.jpg', 6),
    ('Exotic Fruits', 'exotic-fruits', '/images/taazivo/category-exotic-fruits.jpg', 7)
), category_upsert as (
  insert into public.categories (name, slug, image_url, sort_order, is_active, is_demo)
  select name, slug, image_url, sort_order, true, false from category_seed
  on conflict (slug) do update set
    name = excluded.name,
    image_url = excluded.image_url,
    sort_order = excluded.sort_order,
    is_active = true,
    is_demo = false,
    updated_at = now()
  returning id, slug
), product_seed(name, slug, description, category_slug, image_url, price_paise, previous_price_paise, unit, quantity, sku) as (
  values
    ('Potato', 'potato', 'Fresh potatoes, sold per kilogram.', 'vegetables', '/images/taazivo/potato.jpg', 2400, 2700, 'kg', 1, 'POTATO-1KG'),
    ('Tomato', 'tomato', 'Fresh tomatoes, sold per kilogram.', 'vegetables', '/images/taazivo/tomato.jpg', 3600, 3800, 'kg', 1, 'TOMATO-1KG'),
    ('Onion', 'onion', 'Fresh onions, sold per kilogram.', 'vegetables', '/images/taazivo/onion.jpg', 2800, 2500, 'kg', 1, 'ONION-1KG'),
    ('Banana', 'banana', 'Fresh bananas, sold per kilogram.', 'fruits', '/images/taazivo/banana.jpg', 5200, 5400, 'kg', 1, 'BANANA-1KG'),
    ('Apple', 'apple', 'Fresh apples, sold per kilogram.', 'fruits', '/images/taazivo/category-fruits.jpg', 12000, 12500, 'kg', 1, 'APPLE-1KG'),
    ('Spinach', 'spinach', 'Fresh leafy spinach, sold per bunch.', 'leafy-greens', '/images/taazivo/category-leafy-greens.jpg', 3200, 3400, 'bunch', 1, 'SPINACH-1BUNCH'),
    ('Carrot', 'carrot', 'Fresh carrots, sold per kilogram.', 'vegetables', '/images/taazivo/category-vegetables.jpg', 4400, 4800, 'kg', 1, 'CARROT-1KG'),
    ('Mango', 'mango', 'Seasonal mangoes, sold per kilogram.', 'seasonal-picks', '/images/taazivo/category-fruits.jpg', 11000, 12000, 'kg', 1, 'MANGO-1KG'),
    ('Coriander', 'coriander', 'Fresh coriander leaves, sold per bunch.', 'herbs-essentials', '/images/taazivo/category-herbs.jpg', 1800, 2000, 'bunch', 1, 'CORIANDER-1BUNCH')
), product_upsert as (
  insert into public.products (category_id, name, slug, description, is_active, is_demo)
  select c.id, p.name, p.slug, p.description, true, false
  from product_seed p
  join category_upsert c on c.slug = p.category_slug
  on conflict (slug) do update set
    category_id = excluded.category_id,
    name = excluded.name,
    description = excluded.description,
    is_active = true,
    is_demo = false,
    updated_at = now()
  returning id, slug
), variant_upsert as (
  insert into public.product_variants (product_id, sku, label, unit, quantity, is_active, is_demo)
  select pr.id, p.sku, case when p.unit = 'bunch' then '1 bunch' else '1 kg' end, p.unit, p.quantity, true, false
  from product_seed p
  join product_upsert pr on pr.slug = p.slug
  on conflict (sku) do update set
    product_id = excluded.product_id,
    label = excluded.label,
    unit = excluded.unit,
    quantity = excluded.quantity,
    is_active = true,
    is_demo = false,
    updated_at = now()
  returning id, sku
), image_insert as (
  insert into public.product_images (product_id, image_url, alt_text, sort_order, is_primary)
  select pr.id, p.image_url, p.name || ' — Taazivo fresh produce', 0, true
  from product_seed p
  join product_upsert pr on pr.slug = p.slug
  where not exists (
    select 1 from public.product_images old
    where old.product_id = pr.id and old.image_url = p.image_url
  )
  returning id
), price_upsert as (
  insert into public.product_prices (product_variant_id, price_paise, previous_price_paise, effective_on)
  select v.id, p.price_paise, p.previous_price_paise, current_date
  from product_seed p
  join variant_upsert v on v.sku = p.sku
  on conflict (product_variant_id) do update set
    price_paise = excluded.price_paise,
    previous_price_paise = excluded.previous_price_paise,
    effective_on = excluded.effective_on,
    updated_at = now()
  returning product_variant_id, price_paise
), history_upsert as (
  insert into public.price_history (product_variant_id, effective_on, price_paise)
  select product_variant_id, current_date, price_paise from price_upsert
  on conflict (product_variant_id, effective_on) do update set price_paise = excluded.price_paise
  returning id
)
select count(*) as seeded_products from product_upsert;
