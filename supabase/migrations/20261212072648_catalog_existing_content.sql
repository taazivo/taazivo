-- Give the existing storefront category shortcuts and tomato gallery editable records.
begin;
with existing_shortcuts(slug,name,parent_slug,description,image_url,sort_order) as (
  values
    ('root-vegetables','Root Vegetables','vegetables','Fresh roots for everyday cooking.','/images/taazivo/categories/roots.webp',21),
    ('salad-vegetables','Salad Vegetables','leafy-greens','Crisp leaves and greens for fresh salads.','/images/taazivo/home/salad-vegetables.webp',22),
    ('daily-essentials','Daily Essentials','vegetables','Everyday produce for your kitchen.','/images/taazivo/categories/essentials.webp',23),
    ('weekly-specials','Weekly Specials','seasonal-picks','Selected seasonal produce from Taazivo.','/images/taazivo/home/category-vegetables.webp',24)
)
insert into public.categories(slug,name,parent_id,description,image_url,sort_order,is_active)
select s.slug,s.name,p.id,s.description,s.image_url,s.sort_order,true
from existing_shortcuts s join public.categories p on p.slug=s.parent_slug
on conflict(slug) do nothing;

insert into public.taazivo_product_categories(product_id,category_id)
select p.id,c.id
from public.products p
join public.categories parent on parent.id=p.category_id
join public.categories c on c.parent_id=parent.id
where not p.is_demo and (
  (c.slug='root-vegetables' and p.subcategory='Root Vegetables') or
  (c.slug='salad-vegetables' and p.subcategory='Salad Greens') or
  (c.slug='daily-essentials' and p.subcategory='Daily Staples') or
  c.slug='weekly-specials'
)
on conflict do nothing;

insert into public.product_images(product_id,image_url,alt_text,sort_order,is_primary)
select p.id, photo.path, p.name, photo.position, false
from public.products p
cross join (values
 ('/images/taazivo/product/tomato-main.webp',1),
 ('/images/taazivo/product/tomato-vine.webp',2),
 ('/images/taazivo/product/tomato-wedges.webp',3),
 ('/images/taazivo/product/tomato-cluster.webp',4)
) photo(path,position)
where p.slug='tomato'
  and exists (select 1 from public.product_images image where image.product_id=p.id and image.is_primary and image.image_url='/images/taazivo/home/tomato.webp')
  and not exists (select 1 from public.product_images image where image.product_id=p.id and image.image_url=photo.path);
commit;
