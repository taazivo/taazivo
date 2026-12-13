-- Import the products already listed on Taazivo into the public catalog.
-- Existing product IDs, availability flags, variants, prices and history are preserved.
begin;

alter table public.products
  add column if not exists display_name text,
  add column if not exists hindi_name text,
  add column if not exists subcategory text,
  add column if not exists is_seasonal boolean,
  add column if not exists popular_rank integer;

insert into public.categories (slug, name, description, image_url, sort_order, is_active)
values
    ('vegetables', 'Vegetables', 'Farm-fresh, quality-checked vegetables for your daily meals, delivered fresh to your home.', '/images/taazivo/category-vegetables.jpg', 1, true),
    ('fruits', 'Fruits', 'Naturally sweet, handpicked orchard fruits sourced fresh for your family fruit bowl.', '/images/taazivo/category-fruits.jpg', 2, true),
    ('leafy-greens', 'Leafy Greens', 'Crisp, morning-harvested leafy greens packed with natural nutrition and freshness.', '/images/taazivo/category-leafy-greens.jpg', 3, true),
    ('seasonal-picks', 'Seasonal Picks', 'Peak-season harvests brought straight from partner farms at fair market-linked prices.', '/images/taazivo/category-seasonal.jpg', 4, true),
    ('farm-boxes', 'Farm Boxes', 'Curated weekly produce boxes balanced for everyday cooking and family nutrition.', '/images/taazivo/category-farm-box.jpg', 5, true),
    ('herbs-essentials', 'Herbs & Essentials', 'Fragrant culinary herbs and kitchen essentials sourced fresh each morning.', '/images/taazivo/category-herbs.jpg', 6, true),
    ('exotic-fruits', 'Exotic Fruits', 'Vibrant specialty fruits selected for peak ripeness, colour, and flavour.', '/images/taazivo/category-exotic-fruits.jpg', 7, true)
on conflict (slug) do update set description = excluded.description
where public.categories.description is null;

create temporary table storefront_import (
  slug text primary key, name text not null, category_slug text not null,
  subcategory text, seasonal boolean, popular_rank integer,
  display_name text, hindi_name text, image_url text not null, original_seed_image text,
  variant_label text not null, variant_unit text not null, variant_quantity integer not null,
  price_paise integer not null, previous_price_paise integer
) on commit drop;

insert into storefront_import values
    ('potato', 'Potato / Aaloo', 'vegetables', 'Root Vegetables', false, 1, 'Potato / Aloo', 'आलू', '/images/taazivo/home/potato.webp', '/images/taazivo/potato.jpg', '1 kg', 'kg', 1, 2400, 2700),
    ('tomato', 'Tomato', 'vegetables', 'Daily Staples', false, 2, 'Tomato / Tamatar', 'टमाटर', '/images/taazivo/home/tomato.webp', '/images/taazivo/tomato.jpg', '1 kg', 'kg', 1, 3600, 4200),
    ('onion', 'Onion', 'vegetables', 'Root Vegetables', false, 3, 'Onion / Pyaz', 'प्याज़', '/images/taazivo/home/onion.webp', '/images/taazivo/onion.jpg', '1 kg', 'kg', 1, 2800, 3100),
    ('carrot', 'Carrot', 'vegetables', 'Root Vegetables', true, 4, 'Carrot / Gajar', 'गाजर', '/images/taazivo/home/carrot.webp', '/images/taazivo/category-vegetables.jpg', '1 kg', 'kg', 1, 4200, 4500),
    ('cauliflower', 'Cauliflower', 'vegetables', 'Flower Vegetables', true, 5, null, null, '/images/taazivo/cauliflower.jpg', null, '1 kg', 'kg', 1, 4800, 5000),
    ('broccoli', 'Broccoli', 'vegetables', 'Flower Vegetables', true, 6, null, null, '/images/taazivo/product/broccoli.webp', null, '500 g', 'g', 500, 6400, 6900),
    ('capsicum-green', 'Capsicum (Green)', 'vegetables', 'Others', false, 7, null, null, '/images/taazivo/product/capsicum-green.webp', null, '1 kg', 'kg', 1, 7600, 8000),
    ('capsicum-red', 'Capsicum (Red)', 'vegetables', 'Others', false, 8, null, null, '/images/taazivo/product/capsicum-red.webp', null, '1 kg', 'kg', 1, 12000, 11100),
    ('french-beans', 'French Beans', 'vegetables', 'Pods & Beans', true, 9, null, null, '/images/taazivo/french-beans.jpg', null, '500 g', 'g', 500, 4800, 5100),
    ('okra', 'Okra / Bhindi', 'vegetables', 'Pods & Beans', true, 10, null, null, '/images/taazivo/product/okra.webp', null, '1 kg', 'kg', 1, 5800, 6000),
    ('bitter-gourd', 'Bitter Gourd / Karela', 'vegetables', 'Gourds', false, 11, null, null, '/images/taazivo/product/bitter-gourd.webp', null, '1 kg', 'kg', 1, 6600, 6000),
    ('cabbage', 'Cabbage / Patta Gobhi', 'vegetables', 'Others', true, 12, null, null, '/images/taazivo/product/cabbage.webp', null, '1 kg', 'kg', 1, 3200, 3400),
    ('cucumber', 'Cucumber', 'vegetables', 'Gourds', false, 13, null, null, '/images/taazivo/product/cucumber.webp', null, '500 g', 'g', 500, 3400, 3600),
    ('beetroot', 'Beetroot', 'vegetables', 'Root Vegetables', true, 14, null, null, '/images/taazivo/product/beetroot.webp', null, '500 g', 'g', 500, 4400, 4800),
    ('banana', 'Banana', 'fruits', 'Everyday Fruits', false, 15, 'Banana / Kela', 'केला', '/images/taazivo/home/banana.webp', '/images/taazivo/banana.jpg', '1 kg', 'kg', 1, 5200, 5600),
    ('apple', 'Apple (Himachal)', 'fruits', 'Orchard Picks', true, 16, 'Apple / Seb', 'सेब', '/images/taazivo/home/apple.webp', '/images/taazivo/category-fruits.jpg', '1 kg', 'kg', 1, 12000, 12500),
    ('orange', 'Nagpur Orange', 'fruits', 'Citrus & Juicy', true, 17, null, null, '/images/taazivo/product/orange.webp', null, '1 kg', 'kg', 1, 6800, 7200),
    ('pomegranate', 'Pomegranate / Anar', 'fruits', 'Orchard Picks', false, 18, null, null, '/images/taazivo/product/pomegranate.webp', null, '1 kg', 'kg', 1, 13800, 14500),
    ('papaya', 'Ripe Papaya', 'fruits', 'Everyday Fruits', false, 19, null, null, '/images/taazivo/product/papaya.webp', null, '1 kg', 'kg', 1, 4800, 5200),
    ('watermelon', 'Watermelon', 'fruits', 'Melons & Berries', true, 20, null, null, '/images/taazivo/product/watermelon.webp', null, '1 kg', 'kg', 1, 3800, 4000),
    ('spinach', 'Spinach / Palak', 'leafy-greens', 'Cooking Greens', true, 21, 'Spinach / Palak', 'पालक', '/images/taazivo/home/category-leafy-greens.webp', '/images/taazivo/category-leafy-greens.jpg', '1 bunch', 'bunch', 1, 3200, 3400),
    ('fenugreek', 'Methi / Fenugreek', 'leafy-greens', 'Cooking Greens', true, 22, null, null, '/images/taazivo/product/fenugreek.webp', null, '1 bunch', 'bunch', 1, 2800, 3000),
    ('lettuce', 'Crisp Green Lettuce', 'leafy-greens', 'Salad Greens', false, 23, null, null, '/images/taazivo/product/lettuce.webp', null, '250 g', 'g', 250, 5400, 5800),
    ('kale', 'Fresh Kale Leaves', 'leafy-greens', 'Salad Greens', true, 24, null, null, '/images/taazivo/product/kale.webp', null, '250 g', 'g', 250, 6800, 7200),
    ('mango-alphonso', 'Alphonso Mango', 'seasonal-picks', 'Summer Mangoes', true, 25, null, null, '/images/taazivo/category-seasonal.jpg', null, '1 kg', 'kg', 1, 16500, 18000),
    ('mango-kesar', 'Kesar Mango', 'seasonal-picks', 'Summer Mangoes', true, 26, null, null, '/images/taazivo/product/mango-kesar.webp', null, '1 kg', 'kg', 1, 11800, 12800),
    ('guava', 'Allahabadi Guava', 'seasonal-picks', 'Regional Favourites', true, 27, null, null, '/images/taazivo/product/guava.webp', null, '1 kg', 'kg', 1, 6400, 6800),
    ('weekly-family-box', 'Weekly Family Veggie Box', 'farm-boxes', 'Family Boxes', false, 28, null, null, '/images/taazivo/product/weekly-family-box.webp', null, '1 box', 'piece', 1, 29900, 33500),
    ('salad-greens-box', 'Fresh Salad & Greens Box', 'farm-boxes', 'Salad & Detox', true, 29, null, null, '/images/taazivo/product/salad-greens-box.webp', null, '1 box', 'piece', 1, 21500, 24000),
    ('daily-fruit-basket', 'Morning Fruit Assortment', 'farm-boxes', 'Fruit Assortments', false, 30, null, null, '/images/taazivo/category-fruits.jpg', null, '1 box', 'piece', 1, 34900, 38000),
    ('coriander', 'Fresh Coriander / Dhaniya', 'herbs-essentials', 'Fresh Herbs', false, 31, 'Coriander / Dhaniya', 'धनिया', '/images/taazivo/home/herbs.webp', '/images/taazivo/category-herbs.jpg', '1 bunch', 'bunch', 1, 1800, 2000),
    ('mint', 'Fresh Mint / Pudina', 'herbs-essentials', 'Fresh Herbs', false, 32, null, null, '/images/taazivo/product/mint.webp', null, '1 bunch', 'bunch', 1, 1600, 1800),
    ('ginger', 'Farm Ginger / Adrak', 'herbs-essentials', 'Aromatics', false, 33, null, null, '/images/taazivo/product/ginger.webp', null, '250 g', 'g', 250, 4200, 4600),
    ('dragon-fruit', 'Dragon Fruit', 'exotic-fruits', 'Tropical Exotics', true, 34, null, null, '/images/taazivo/product/dragon-fruit.webp', null, '500 g', 'g', 500, 13500, 14500),
    ('avocado', 'Hass Avocado', 'exotic-fruits', 'Imported & Specialty', false, 35, null, null, '/images/taazivo/product/avocado.webp', null, '500 g', 'g', 500, 18500, 19500),
    ('kiwi', 'Green Kiwi Pack', 'exotic-fruits', 'Imported & Specialty', false, 36, null, null, '/images/taazivo/product/kiwi.webp', null, '500 g', 'g', 500, 12800, 13600);

with inserted_products as (
  insert into public.products (slug, name, category_id, display_name, hindi_name, subcategory, is_seasonal, popular_rank, is_active)
  select s.slug, s.name, c.id, s.display_name, s.hindi_name, s.subcategory, s.seasonal, s.popular_rank, true
  from storefront_import s
  join public.categories c on c.slug = s.category_slug
  on conflict (slug) do nothing
  returning id, slug
), inserted_variants as (
  insert into public.product_variants (product_id, sku, label, unit, quantity, is_active)
  select p.id, 'STOREFRONT-' || upper(s.slug), s.variant_label, s.variant_unit, s.variant_quantity, true
  from inserted_products p
  join storefront_import s on s.slug = p.slug
  returning id, product_id
)
insert into public.product_prices (product_variant_id, price_paise, previous_price_paise, effective_on)
select v.id, s.price_paise, s.previous_price_paise, (now() at time zone 'Asia/Kolkata')::date
from inserted_variants v
join inserted_products p on p.id = v.product_id
join storefront_import s on s.slug = p.slug;

update public.products p
set display_name = coalesce(p.display_name, s.display_name),
    hindi_name = coalesce(p.hindi_name, s.hindi_name),
    subcategory = coalesce(p.subcategory, s.subcategory),
    is_seasonal = coalesce(p.is_seasonal, s.seasonal),
    popular_rank = coalesce(p.popular_rank, s.popular_rank)
from storefront_import s
where p.slug = s.slug
  and (p.subcategory is null or p.is_seasonal is null or p.popular_rank is null
       or (p.display_name is null and s.display_name is not null)
       or (p.hindi_name is null and s.hindi_name is not null));

-- Use the same storefront artwork for initially seeded products. Preserve any
-- product whose image list has been managed since the original seed.
insert into public.product_images (product_id, image_url, alt_text, sort_order, is_primary)
select p.id, s.image_url, coalesce(s.display_name, p.name), -1, true
from storefront_import s
join public.products p on p.slug = s.slug
where p.is_active and not p.is_demo and not exists (
  select 1 from public.product_images i where i.product_id = p.id
    and (i.image_url = s.image_url or i.image_url is distinct from s.original_seed_image)
);

commit;
