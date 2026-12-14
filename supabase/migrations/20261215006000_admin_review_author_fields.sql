drop index if exists public.taazivo_review_once;
create unique index taazivo_review_once on public.taazivo_reviews(order_id, coalesce(product_slug, '')) where order_id is not null;

alter table public.taazivo_reviews
  add column if not exists author_name text not null default '' check (length(author_name) <= 80),
  add column if not exists author_location text not null default '' check (length(author_location) <= 80),
  add column if not exists author_photo text not null default '' check (length(author_photo) <= 500);

create or replace function public.taazivo_public_reviews(p_product text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'count', count(*),
    'average', round(avg(rating), 1),
    'items', (
      select coalesce(jsonb_agg(to_jsonb(x) order by created_at desc), '[]')
      from (
        select id, rating, body, response, created_at, author_name, author_location, author_photo
        from public.taazivo_reviews
        where status = 'published' and product_slug is not distinct from p_product
        order by created_at desc, id
        limit 12
      ) x
    )
  )
  from public.taazivo_reviews
  where status = 'published' and product_slug is not distinct from p_product;
$$;

drop function if exists public.taazivo_add_admin_review(text, integer, text, text, boolean);
create or replace function public.taazivo_add_admin_review(
  p_product text,
  p_rating integer,
  p_body text,
  p_author_name text default '',
  p_author_location text default '',
  p_author_photo text default '',
  p_response text default '',
  p_publish boolean default true
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  slug text := nullif(btrim(coalesce(p_product, '')), '');
  clean_name text := btrim(coalesce(p_author_name, ''));
  clean_location text := btrim(coalesce(p_author_location, ''));
  clean_photo text := btrim(coalesce(p_author_photo, ''));
begin
  if not public.taazivo_phase6_access('reviews') then
    raise exception 'Review moderation access required' using errcode = '42501';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Rating must be between 1 and 5' using errcode = '22023';
  end if;
  if coalesce(length(btrim(p_body)), 0) not between 5 and 1400 then
    raise exception 'Enter a review between 5 and 1,400 characters' using errcode = '22023';
  end if;
  if length(clean_name) > 80 or length(clean_location) > 80 or length(clean_photo) > 500 then
    raise exception 'Check the customer name, city or photo URL length' using errcode = '22023';
  end if;
  if clean_photo <> '' and clean_photo !~ '^(/|https://)' then
    raise exception 'Photo URL must start with / or https://' using errcode = '22023';
  end if;
  if coalesce(length(btrim(p_response)), 0) > 1000 then
    raise exception 'Public reply must be up to 1,000 characters' using errcode = '22023';
  end if;
  if slug is not null and not exists (select 1 from public.products p where p.slug = slug and not p.is_demo) then
    raise exception 'Select a valid product' using errcode = '22023';
  end if;

  insert into public.taazivo_reviews(
    order_id, author_id, product_slug, rating, body, status, response,
    author_name, author_location, author_photo
  )
  values (
    null,
    auth.uid(),
    slug,
    p_rating,
    btrim(p_body),
    case when coalesce(p_publish, true) then 'published' else 'pending' end,
    coalesce(btrim(p_response), ''),
    clean_name,
    clean_location,
    clean_photo
  )
  returning id into saved;

  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
  values (auth.uid(), 'admin_review_added', '{}', jsonb_build_object('review_id', saved, 'product_slug', slug, 'rating', p_rating));

  return saved;
end;
$$;

revoke all on function public.taazivo_add_admin_review(text, integer, text, text, text, text, text, boolean) from public, anon;
grant execute on function public.taazivo_add_admin_review(text, integer, text, text, text, text, text, boolean) to authenticated;

notify pgrst, 'reload schema';
