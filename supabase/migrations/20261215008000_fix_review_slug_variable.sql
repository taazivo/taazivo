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
  target_slug text := nullif(btrim(coalesce(p_product, '')), '');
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
  if target_slug is not null and not exists (select 1 from public.products p where p.slug = target_slug and not p.is_demo) then
    raise exception 'Select a valid product' using errcode = '22023';
  end if;

  insert into public.taazivo_reviews(
    order_id, author_id, product_slug, rating, body, status, response,
    author_name, author_location, author_photo
  )
  values (
    null,
    auth.uid(),
    target_slug,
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
  values (auth.uid(), 'admin_review_added', '{}', jsonb_build_object('review_id', saved, 'product_slug', target_slug, 'rating', p_rating));

  return saved;
end;
$$;

create or replace function public.taazivo_update_admin_review(
  p_id uuid,
  p_product text,
  p_rating integer,
  p_body text,
  p_author_name text default '',
  p_author_location text default '',
  p_author_photo text default '',
  p_response text default '',
  p_status text default 'published'
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_slug text := nullif(btrim(coalesce(p_product, '')), '');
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
  if coalesce(p_status, '') not in ('pending', 'published', 'hidden') then
    raise exception 'Invalid review status' using errcode = '22023';
  end if;
  if length(clean_name) > 80 or length(clean_location) > 80 or length(clean_photo) > 500 then
    raise exception 'Check the customer name, city or photo length' using errcode = '22023';
  end if;
  if clean_photo <> '' and clean_photo !~ '^(/|https://)' then
    raise exception 'Photo URL must start with / or https://' using errcode = '22023';
  end if;
  if coalesce(length(btrim(p_response)), 0) > 1000 then
    raise exception 'Public reply must be up to 1,000 characters' using errcode = '22023';
  end if;
  if target_slug is not null and not exists (select 1 from public.products p where p.slug = target_slug and not p.is_demo) then
    raise exception 'Select a valid product' using errcode = '22023';
  end if;

  update public.taazivo_reviews
  set product_slug = target_slug,
      rating = p_rating,
      body = btrim(p_body),
      author_name = clean_name,
      author_location = clean_location,
      author_photo = clean_photo,
      response = coalesce(btrim(p_response), ''),
      status = p_status
  where id = p_id;

  if not found then
    raise exception 'Review not found' using errcode = '22023';
  end if;

  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
  values (auth.uid(), 'admin_review_updated', '{}', jsonb_build_object('review_id', p_id, 'status', p_status));
end;
$$;
