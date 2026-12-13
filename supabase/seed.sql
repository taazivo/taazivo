-- Development-only examples. Rows remain inactive and are excluded from public
-- reads unless a developer explicitly activates them in a local dev database.
-- Do not apply this seed to a production project.

with dev_category as (
  insert into public.categories (name, slug, sort_order, is_active, is_demo)
  values ('Development Vegetables', 'dev-vegetables', 999, false, true)
  on conflict (slug) do update set name = excluded.name
  returning id
), dev_product as (
  insert into public.products (category_id, name, slug, is_active, is_demo)
  select id, 'Development Potato', 'dev-potato', false, true from dev_category
  on conflict (slug) do update set name = excluded.name
  returning id
), dev_variant as (
  insert into public.product_variants (product_id, sku, label, unit, quantity, is_active, is_demo)
  select id, 'DEV-POTATO-1KG', '1 kg', 'kg', 1, false, true from dev_product
  on conflict (sku) do update set label = excluded.label
  returning id
)
insert into public.product_prices (product_variant_id, price_paise, effective_on)
select id, 2400, current_date from dev_variant
on conflict (product_variant_id) do nothing;
