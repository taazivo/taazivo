-- Taazivo catalog and public selling-price foundation.
-- This migration is additive. Internal procurement, supplier cost, and margin
-- data are intentionally outside the public catalog schema.

create extension if not exists pgcrypto;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null,
  slug text not null unique,
  description text,
  is_active boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  alt_text text,
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text unique,
  label text not null,
  unit text not null check (unit in ('g', 'kg', 'piece', 'bunch')),
  quantity integer not null check (quantity > 0),
  is_active boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per variant keeps the public current price separate from its history.
-- Monetary values are integer paise to avoid floating point rounding.
create table if not exists public.product_prices (
  product_variant_id uuid primary key references public.product_variants(id) on delete cascade,
  price_paise integer not null check (price_paise > 0),
  previous_price_paise integer check (previous_price_paise is null or previous_price_paise > 0),
  effective_on date not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  product_variant_id uuid not null references public.product_variants(id) on delete cascade,
  effective_on date not null,
  price_paise integer not null check (price_paise > 0),
  created_at timestamptz not null default now(),
  unique (product_variant_id, effective_on)
);

create index if not exists products_category_active_idx
  on public.products (category_id, is_active) where is_demo = false;
create index if not exists product_images_product_sort_idx
  on public.product_images (product_id, sort_order);
create index if not exists product_variants_product_active_idx
  on public.product_variants (product_id, is_active) where is_demo = false;
create index if not exists price_history_variant_date_idx
  on public.price_history (product_variant_id, effective_on desc);

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_prices enable row level security;
alter table public.price_history enable row level security;

drop policy if exists "Public can read active categories" on public.categories;
create policy "Public can read active categories" on public.categories
  for select to anon, authenticated using (is_active and not is_demo);

drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products" on public.products
  for select to anon, authenticated using (
    is_active and not is_demo and exists (
      select 1 from public.categories c
      where c.id = category_id and c.is_active and not c.is_demo
    )
  );

drop policy if exists "Public can read active product images" on public.product_images;
create policy "Public can read active product images" on public.product_images
  for select to anon, authenticated using (exists (
    select 1 from public.products p
    where p.id = product_id and p.is_active and not p.is_demo
  ));

drop policy if exists "Public can read active product variants" on public.product_variants;
create policy "Public can read active product variants" on public.product_variants
  for select to anon, authenticated using (
    is_active and not is_demo and exists (
      select 1 from public.products p
      where p.id = product_id and p.is_active and not p.is_demo
    )
  );

drop policy if exists "Public can read prices for active variants" on public.product_prices;
create policy "Public can read prices for active variants" on public.product_prices
  for select to anon, authenticated using (exists (
    select 1 from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = product_variant_id and v.is_active and not v.is_demo
      and p.is_active and not p.is_demo
  ));

drop policy if exists "Public can read price history for active variants" on public.price_history;
create policy "Public can read price history for active variants" on public.price_history
  for select to anon, authenticated using (exists (
    select 1 from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = product_variant_id and v.is_active and not v.is_demo
      and p.is_active and not p.is_demo
  ));

grant select on public.categories, public.products, public.product_images,
  public.product_variants, public.product_prices, public.price_history
  to anon, authenticated;

-- Intentionally no public insert/update/delete policies. Admin writes must go
-- through an authenticated, role-checked server-side path.
