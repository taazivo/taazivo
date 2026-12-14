alter table public.taazivo_reviews alter column order_id drop not null;

create or replace function public.taazivo_add_admin_review(
  p_product text,
  p_rating integer,
  p_body text,
  p_response text default '',
  p_publish boolean default true
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  slug text := nullif(btrim(coalesce(p_product, '')), '');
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
  if coalesce(length(btrim(p_response)), 0) > 1000 then
    raise exception 'Public reply must be up to 1,000 characters' using errcode = '22023';
  end if;
  if slug is not null and not exists (select 1 from public.products p where p.slug = slug and not p.is_demo) then
    raise exception 'Select a valid product' using errcode = '22023';
  end if;

  insert into public.taazivo_reviews(order_id, author_id, product_slug, rating, body, status, response)
  values (
    null,
    auth.uid(),
    slug,
    p_rating,
    btrim(p_body),
    case when coalesce(p_publish, true) then 'published' else 'pending' end,
    coalesce(btrim(p_response), '')
  )
  returning id into saved;

  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
  values (auth.uid(), 'admin_review_added', '{}', jsonb_build_object('review_id', saved, 'product_slug', slug, 'rating', p_rating));

  return saved;
end;
$$;

revoke all on function public.taazivo_add_admin_review(text, integer, text, text, boolean) from public, anon;
grant execute on function public.taazivo_add_admin_review(text, integer, text, text, boolean) to authenticated;
