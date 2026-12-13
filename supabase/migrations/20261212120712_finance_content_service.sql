begin;

create function public.taazivo_phase6_access(scope text)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.taazivo_staff_roles where user_id=(select auth.uid()) and (
    role='super_admin' or (scope in ('blog','reviews') and role='website_manager')
    or (scope in ('support','reviews') and role='support_executive')
    or (scope='customers' and role='order_manager')
  ));
$$;
revoke all on function public.taazivo_phase6_access(text) from public,anon,authenticated;
grant execute on function public.taazivo_phase6_access(text) to authenticated;

alter table public.taazivo_orders add column settled_method text check(settled_method in ('cod','upi'));
update public.taazivo_orders set settled_method='cod' where payment_status='collected';

create table public.taazivo_payment_entries (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.taazivo_orders(id),
 kind text not null check(kind in ('receipt','refund','failed')), method text not null check(method in ('cod','upi')),
 amount_paise integer not null check(amount_paise>0), reference text check(length(reference)<=100),
 note text not null default '' check(length(note)<=500), actor_id uuid references auth.users(id) on delete set null,
 recorded_at timestamptz not null default now(), request_key uuid unique
);
create unique index taazivo_one_order_receipt on public.taazivo_payment_entries(order_id) where kind='receipt';
create unique index taazivo_payment_reference_idx on public.taazivo_payment_entries(lower(reference)) where reference is not null and kind in ('receipt','refund');
create index taazivo_payment_entries_date_idx on public.taazivo_payment_entries(recorded_at,kind);
create index taazivo_payment_entries_order_idx on public.taazivo_payment_entries(order_id);
insert into public.taazivo_payment_entries(order_id,kind,method,amount_paise,recorded_at)
select id,'receipt','cod',total_paise,coalesce(payment_collected_at,updated_at) from public.taazivo_orders
where payment_status='collected' and total_paise>0 on conflict do nothing;

create table public.taazivo_operating_expenses (
 id uuid primary key default gen_random_uuid(), expense_date date not null,
 category text not null check(category in ('packaging','delivery','wastage','other')),
 amount_paise integer not null check(amount_paise between 1 and 100000000), description text not null check(length(description) between 1 and 500),
 reference text check(length(reference)<=100), actor_id uuid references auth.users(id) on delete set null, request_key uuid not null unique,
 created_at timestamptz not null default now()
);
create index taazivo_operating_expenses_date_idx on public.taazivo_operating_expenses(expense_date);

alter table public.taazivo_payment_entries enable row level security;
alter table public.taazivo_operating_expenses enable row level security;
revoke all on public.taazivo_payment_entries,public.taazivo_operating_expenses from public,anon,authenticated;
grant select on public.taazivo_payment_entries,public.taazivo_operating_expenses to authenticated;
create policy taazivo_finance_read_payments on public.taazivo_payment_entries for select to authenticated using ((select public.taazivo_phase6_access('finance')));
create policy taazivo_finance_read_expenses on public.taazivo_operating_expenses for select to authenticated using ((select public.taazivo_phase6_access('finance')));

create function public.taazivo_settled_method_default()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.payment_status='collected' then new.settled_method:=coalesce(new.settled_method,'cod'); end if;
  return new;
end; $$;
create trigger taazivo_set_settled_method before update of payment_status on public.taazivo_orders
 for each row execute function public.taazivo_settled_method_default();

create function public.taazivo_post_cod_entry()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.payment_status<>'collected' and new.payment_status='collected' and new.settled_method='cod' and new.total_paise>0 then
    insert into public.taazivo_payment_entries(order_id,kind,method,amount_paise,actor_id,recorded_at)
    values(new.id,'receipt','cod',new.total_paise,auth.uid(),coalesce(new.payment_collected_at,now()));
  end if;
  return new;
end; $$;
create trigger taazivo_ledger_payment_collected after update of payment_status on public.taazivo_orders
 for each row execute function public.taazivo_post_cod_entry();

create function public.taazivo_record_payment(p_order uuid,p_request uuid,p_kind text,p_method text,p_amount integer,p_reference text,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare o public.taazivo_orders%rowtype; result uuid; residual bigint;
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Finance access required' using errcode='42501'; end if;
 if p_request is null or p_amount is null or p_amount not between 1 and 100000000
   or coalesce(p_kind,'') not in ('receipt','refund','failed') or coalesce(p_method,'') not in ('cod','upi')
   or length(coalesce(p_reference,''))>100 or length(coalesce(p_note,''))>500 then
   raise exception 'Check the amount and transaction details' using errcode='22023'; end if;
 select * into o from public.taazivo_orders where id=p_order for update;
 if not found then raise exception 'Order unavailable' using errcode='22023'; end if;
 select id into result from public.taazivo_payment_entries where request_key=p_request and order_id=p_order;
 if found then return result; end if;
 if p_kind='receipt' then
   if p_method<>'upi' or p_reference is null or p_reference !~ '^[[:alnum:]-]{8,100}$'
     or o.payment_status<>'pending' or o.status not in ('packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested') or p_amount<>o.total_paise then
     raise exception 'Record only a bank-verified UPI receipt for the full pending amount' using errcode='22023'; end if;
   update public.taazivo_orders set payment_status='collected',settled_method='upi',payment_collected_at=now(),updated_at=now() where id=p_order;
 elsif p_kind='refund' then
   select coalesce(sum(case when kind='receipt' then amount_paise when kind='refund' then -amount_paise else 0 end),0) into residual from public.taazivo_payment_entries where order_id=p_order;
   if p_amount>residual or length(trim(coalesce(p_note,'')))=0 or
     (p_method='upi' and (p_reference is null or p_reference !~ '^[[:alnum:]-]{8,100}$')) then
     raise exception 'Refund exceeds the available balance or is missing its reason or UPI reference' using errcode='22023'; end if;
 elsif o.payment_status<>'pending' or length(trim(coalesce(p_note,'')))=0 then
   raise exception 'Record a failure reason on a pending order' using errcode='22023';
 end if;
 insert into public.taazivo_payment_entries(order_id,kind,method,amount_paise,reference,note,actor_id,request_key)
 values(p_order,p_kind,p_method,p_amount,nullif(trim(p_reference),''),coalesce(trim(p_note),''),auth.uid(),p_request)
 returning id into result;
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
 values(auth.uid(),'payment_'||p_kind,'{}',jsonb_build_object('order_id',p_order,'entry_id',result,'amount_paise',p_amount,'method',p_method));
 return result;
end; $$;

create function public.taazivo_record_expense(p_request uuid,p_date date,p_category text,p_amount integer,p_description text,p_reference text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Finance access required' using errcode='42501'; end if;
 if p_request is null or p_date is null or p_date>(now() at time zone 'Asia/Kolkata')::date or p_amount is null or p_amount not between 1 and 100000000
   or coalesce(p_category,'') not in ('packaging','delivery','wastage','other') or coalesce(length(trim(p_description)),0) not between 1 and 500
   or length(coalesce(p_reference,''))>100 then raise exception 'Check the expense date, category and amount' using errcode='22023'; end if;
 insert into public.taazivo_operating_expenses(expense_date,category,amount_paise,description,reference,actor_id,request_key)
 values(p_date,p_category,p_amount,trim(p_description),nullif(trim(p_reference),''),auth.uid(),p_request)
 on conflict(request_key) do nothing returning id into result;
 if result is null then
   select id into result from public.taazivo_operating_expenses where request_key=p_request;
 else
   insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
   values(auth.uid(),'expense_recorded','{}',jsonb_build_object('expense_id',result,'amount_paise',p_amount,'category',p_category));
 end if;
 return result;
end; $$;

create function public.taazivo_payment_workspace(p_from date,p_to date,p_order text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Finance access required' using errcode='42501'; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]') into output from (
   select o.id,o.order_number,o.created_at,o.status,o.total_paise,o.payment_status,o.settled_method,
     coalesce((select jsonb_agg(to_jsonb(e)-'actor_id'-'request_key' order by recorded_at desc) from public.taazivo_payment_entries e where e.order_id=o.id),'[]') as entries
   from public.taazivo_orders o
   where ((p_order is not null and upper(o.order_number)=upper(trim(p_order)))
     or (p_order is null and ((o.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to or exists (
      select 1 from public.taazivo_payment_entries e where e.order_id=o.id and
      e.recorded_at>=p_from::timestamp at time zone 'Asia/Kolkata' and e.recorded_at<(p_to+1)::timestamp at time zone 'Asia/Kolkata'))))
   order by o.created_at desc,o.id limit 250
 ) x;
 return output;
end; $$;

create function public.taazivo_finance_report(p_from date,p_to date,p_period text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
 if not public.taazivo_phase6_access('finance') then raise exception 'Finance access required' using errcode='42501'; end if;
 if p_from is null or p_to is null or p_to-p_from not between 0 and 366 or coalesce(p_period,'') not in ('day','week','month') then
   raise exception 'Select a reporting range up to 367 days' using errcode='22023'; end if;
 with entries as (
   select amount_paise,kind,method,(recorded_at at time zone 'Asia/Kolkata')::date as day from public.taazivo_payment_entries
   where recorded_at>=p_from::timestamp at time zone 'Asia/Kolkata' and recorded_at<(p_to+1)::timestamp at time zone 'Asia/Kolkata'
 ), expenses as (select * from public.taazivo_operating_expenses where expense_date between p_from and p_to),
 purchases as (select * from public.taazivo_purchase_receipts where receive_date between p_from and p_to),
 sales as (
   select o.id,o.zone_id,o.discount_paise,o.total_paise,o.subtotal_paise,o.delivery_fee_paise
   from public.taazivo_orders o where o.delivery_date between p_from and p_to and o.status in ('delivered','replacement_requested')
 ), sold_items as (
   select i.product_slug,i.product_name,coalesce(pl.packed_quantity,i.quantity) as packs,i.price_paise,cost.cost_paise
   from sales s join public.taazivo_order_items i on i.order_id=s.id
   left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
   left join public.taazivo_variant_costs cost on cost.variant_id=i.variant_id
 ), movements as (
   select m.reason,m.packs,v.sku,m.recorded_at from public.taazivo_inventory_movements m join public.product_variants v on v.id=m.variant_id
   where m.recorded_at>=p_from::timestamp at time zone 'Asia/Kolkata' and m.recorded_at<(p_to+1)::timestamp at time zone 'Asia/Kolkata'
 )
 select jsonb_build_object(
   'receipts',coalesce((select sum(amount_paise) from entries where kind='receipt'),0),
   'cod',coalesce((select sum(amount_paise) from entries where kind='receipt' and method='cod'),0),
   'refunds',coalesce((select sum(amount_paise) from entries where kind='refund'),0),
   'procurement',coalesce((select sum(cost_paise) from purchases),0),
   'wastage_allocated',coalesce((select sum(round(cost_paise::numeric*unusable_packs/packs)) from purchases),0),
   'operating_expenses',coalesce((select sum(amount_paise) from expenses),0),
   'discounts',coalesce((select sum(discount_paise) from sales),0),
   'delivered_sales',coalesce((select sum(total_paise) from sales),0),
   'delivered_produce',coalesce((select sum(packs::bigint*price_paise) from sold_items),0),
   'estimated_cogs',case when not exists(select 1 from sold_items where cost_paise is null and packs>0)
      then coalesce((select sum(packs::bigint*cost_paise) from sold_items),0) end,
   'uncosted_packs',coalesce((select sum(packs) from sold_items where cost_paise is null),0),
   'periods',coalesce((select jsonb_agg(to_jsonb(d) order by period) from (
      select date_trunc(p_period,day::timestamp)::date as period,
      coalesce(sum(amount_paise) filter(where kind='receipt'),0) as receipts,
      coalesce(sum(amount_paise) filter(where kind='receipt' and method='cod'),0) as cod,
      coalesce(sum(amount_paise) filter(where kind='refund'),0) as refunds
      from entries group by 1
    ) d),'[]'),
   'products',coalesce((select jsonb_agg(to_jsonb(d) order by sales desc) from (
     select product_slug,max(product_name) as product_name,sum(packs) as packs,sum(packs::bigint*price_paise) as sales
     from sold_items group by product_slug
    ) d),'[]'),
   'areas',coalesce((select jsonb_agg(to_jsonb(d) order by sales desc) from (
     select z.name as zone,count(*) as delivered,sum(s.total_paise) as sales
     from sales s join public.taazivo_delivery_zones z on z.id=s.zone_id group by z.id,z.name
    ) d),'[]'),
   'expenses',coalesce((select jsonb_agg(to_jsonb(d) order by category) from (
      select category,sum(amount_paise) as total from expenses group by category
    ) d),'[]'),
   'movements',coalesce((select jsonb_agg(to_jsonb(d) order by sku,reason) from (
      select sku,reason,count(*) as entries,sum(packs) as packs from movements group by sku,reason
    ) d),'[]'),
   'deliveries',coalesce((select jsonb_agg(to_jsonb(d) order by event) from (
     select event,count(*) as entries from public.taazivo_delivery_events
     where (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to group by event
    ) d),'[]'),
   'requirements',coalesce((select jsonb_agg(to_jsonb(d) order by delivery_date,product_name) from (
     select b.delivery_date,r.product_name,r.pack_label,sum(r.packs) as packs from public.taazivo_batch_requirements r
     join public.taazivo_delivery_batches b on b.id=r.batch_id where r.packs>0 and b.delivery_date between p_from and p_to
     group by b.delivery_date,r.product_name,r.pack_label
    ) d),'[]'),
   'prices',coalesce((select jsonb_agg(to_jsonb(d) order by effective_on,sku) from (
     select h.effective_on,v.sku,h.price_paise from public.price_history h join public.product_variants v on v.id=h.product_variant_id
     where h.effective_on between p_from and p_to and h.effective_on<=(now() at time zone 'Asia/Kolkata')::date
    ) d),'[]')
 ) into output;
 return output;
end; $$;

create table public.taazivo_blog_posts (
 slug text primary key check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug)<=120 and slug<>'new'),
 title text not null check(length(title) between 1 and 150),
 category text not null check(category in ('Fruits','Healthy Eating','Nutrition','Sustainable Living')),
 image text not null check(image ~ '^/images/[a-zA-Z0-9_/-]+\.(webp|jpg|jpeg|png|avif)$' or image ~ '^/api/website-media/[0-9a-f-]{36}$'),
 alt text not null check(length(alt) between 1 and 200),
 description text not null check(length(description) between 1 and 500),
 author text not null check(length(author) between 1 and 100),
 tags text[] not null default '{}' check(cardinality(tags)<=12),
 related text[] not null default '{}' check(cardinality(related)<=6),
 seo_title text not null default '' check(length(seo_title)<=150),
 seo_description text not null default '' check(length(seo_description)<=300),
 blocks jsonb not null check(jsonb_typeof(blocks)='array' and jsonb_array_length(blocks) between 1 and 40 and octet_length(blocks::text)<=40000),
 status text not null check(status in ('draft','scheduled','published')),
 publish_at timestamptz not null default now(),
 featured boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.taazivo_blog_posts enable row level security;
revoke all on public.taazivo_blog_posts from public,anon,authenticated;
grant select on public.taazivo_blog_posts to anon,authenticated;
create policy blog_public on public.taazivo_blog_posts for select to anon,authenticated using(status in ('published','scheduled') and publish_at<=now());
create policy blog_staff on public.taazivo_blog_posts for select to authenticated using((select public.taazivo_phase6_access('blog')));

create function public.taazivo_save_blog(p_slug text,p_post jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare post public.taazivo_blog_posts; result text;
begin
 if not public.taazivo_phase6_access('blog') then raise exception 'Blog access required' using errcode='42501'; end if;
 post:=jsonb_populate_record(null::public.taazivo_blog_posts,p_post);
 if post.image like '/api/website-media/%' then
   perform 1 from public.taazivo_cms_media where id=substring(post.image from 20)::uuid and not archived for share;
   if not found then raise exception 'Choose an available image' using errcode='22023'; end if;
 end if;
 if post.status='scheduled' and (post.publish_at is null or post.publish_at<=now()) then
   raise exception 'Select a future publishing time' using errcode='22023'; end if;
 if exists(select 1 from jsonb_array_elements(post.blocks) b where
   jsonb_typeof(b)<>'object' or coalesce(b->>'type','') not in ('h2','p','ul','quote') or
   coalesce(jsonb_typeof(b->'text'),'')<>'string' or length(trim(b->>'text')) not between 1 and 5000) then
   raise exception 'Check the article content blocks' using errcode='22023'; end if;
 if p_slug is null then
   insert into public.taazivo_blog_posts values(post.slug,post.title,post.category,post.image,post.alt,post.description,post.author,
     post.tags,post.related,post.seo_title,post.seo_description,post.blocks,post.status,
     case when post.status='published' then now() else coalesce(post.publish_at,now()) end,post.featured,now()) returning slug into result;
 else
   update public.taazivo_blog_posts b set slug=post.slug,title=post.title,category=post.category,image=post.image,
     alt=post.alt,description=post.description,author=post.author,tags=post.tags,related=post.related,
     seo_title=post.seo_title,seo_description=post.seo_description,blocks=post.blocks,status=post.status,
     publish_at=case when post.status='published' then case when b.status in ('published','scheduled') then least(b.publish_at,now()) else now() end
       else coalesce(post.publish_at,now()) end,featured=post.featured,updated_at=now()
   where b.slug=p_slug returning b.slug into result;
 end if;
 if result is null then raise exception 'Blog post no longer exists' using errcode='22023'; end if;
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
 values(auth.uid(),'blog_saved',jsonb_build_object('slug',p_slug),jsonb_build_object('slug',result,'status',post.status));
 return result;
end; $$;

create table public.taazivo_reviews (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.taazivo_orders(id),
 author_id uuid references auth.users(id) on delete set null,
 product_slug text,
 rating integer not null check(rating between 1 and 5),
 body text not null check(length(body) between 5 and 1400),
 status text not null default 'pending' check(status in ('pending','published','hidden')),
 response text not null default '' check(length(response)<=1000),
 created_at timestamptz not null default now()
);
create unique index taazivo_review_once on public.taazivo_reviews(order_id,coalesce(product_slug,''));
create index taazivo_review_public on public.taazivo_reviews(product_slug,created_at desc) where status='published';
create table public.taazivo_review_reports (
 review_id uuid not null references public.taazivo_reviews(id),
 reporter_id uuid not null references auth.users(id) on delete cascade,
 reason text not null check(length(reason) between 5 and 500),
 created_at timestamptz not null default now(),
 primary key(review_id,reporter_id)
);
alter table public.taazivo_reviews enable row level security;
alter table public.taazivo_review_reports enable row level security;
revoke all on public.taazivo_reviews,public.taazivo_review_reports from public,anon,authenticated;
grant select on public.taazivo_reviews,public.taazivo_review_reports to authenticated;
create policy review_staff on public.taazivo_reviews for select to authenticated using((select public.taazivo_phase6_access('reviews')));
create policy review_report_staff on public.taazivo_review_reports for select to authenticated using((select public.taazivo_phase6_access('reviews')));

create function public.taazivo_submit_review(p_order uuid,p_product text,p_rating integer,p_body text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.taazivo_orders where id=p_order and customer_id=auth.uid()
   and status in ('delivered','replacement_requested')) then raise exception 'Choose a delivered order from your account' using errcode='42501'; end if;
 if p_product is not null and not exists(select 1 from public.taazivo_order_items i
   left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
   where i.order_id=p_order and i.product_slug=p_product and coalesce(pl.packed_quantity,i.quantity)>0) then
   raise exception 'Choose a product delivered in this order' using errcode='22023'; end if;
 insert into public.taazivo_reviews(order_id,author_id,product_slug,rating,body)
 values(p_order,auth.uid(),p_product,p_rating,trim(p_body)) on conflict do nothing;
 if not found then raise exception 'A review already exists for this purchase' using errcode='23505'; end if;
end; $$;

create function public.taazivo_public_reviews(p_product text default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('count',count(*),'average',round(avg(rating),1),'items',(
   select coalesce(jsonb_agg(to_jsonb(x) order by created_at desc),'[]') from (
     select id,rating,body,response,created_at from public.taazivo_reviews
       where status='published' and product_slug is not distinct from p_product order by created_at desc,id limit 12
   ) x))
 from public.taazivo_reviews where status='published' and product_slug is not distinct from p_product;
$$;

create function public.taazivo_moderate_review(p_id uuid,p_status text,p_response text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.taazivo_phase6_access('reviews') then raise exception 'Review access required' using errcode='42501'; end if;
 update public.taazivo_reviews set status=p_status,response=coalesce(trim(p_response),'') where id=p_id;
 if not found then raise exception 'Review unavailable' using errcode='22023'; end if;
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
 values(auth.uid(),'review_moderated','{}',jsonb_build_object('review_id',p_id,'status',p_status));
end; $$;

create function public.taazivo_report_review(p_id uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in to report a review' using errcode='42501'; end if;
 if not exists(select 1 from public.taazivo_reviews where id=p_id and status='published') then
   raise exception 'Review unavailable' using errcode='22023'; end if;
 insert into public.taazivo_review_reports(review_id,reporter_id,reason) values(p_id,auth.uid(),trim(p_reason))
 on conflict(review_id,reporter_id) do update set reason=excluded.reason;
end; $$;

create table public.taazivo_support_tickets (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid references auth.users(id) on delete set null,
 order_id uuid references public.taazivo_orders(id),
 request_key uuid not null unique,
 name text not null check(length(name) between 1 and 100),
 email text not null check(length(email) between 3 and 180),
 phone text not null check(length(phone)<=30),
 category text not null check(category in ('general','complaint','missing','damaged','quality','replacement','refund')),
 status text not null default 'open' check(status in ('open','in_progress','resolved','closed')),
 assigned_to uuid references auth.users(id) on delete set null,
 resolution text not null default '' check(length(resolution)<=2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index taazivo_ticket_owner_idx on public.taazivo_support_tickets(owner_id,updated_at desc);
create index taazivo_ticket_email_idx on public.taazivo_support_tickets(lower(email),created_at);
create index taazivo_ticket_inbox_idx on public.taazivo_support_tickets(status,updated_at desc);
create table public.taazivo_support_messages (
 id uuid primary key default gen_random_uuid(),
 ticket_id uuid not null references public.taazivo_support_tickets(id),
 request_key uuid not null unique,
 body text not null check(length(body) between 5 and 2000),
 kind text not null check(kind in ('customer','staff','internal')),
 created_at timestamptz not null default now()
);
create index taazivo_support_thread_idx on public.taazivo_support_messages(ticket_id,created_at);
alter table public.taazivo_support_tickets enable row level security;
alter table public.taazivo_support_messages enable row level security;
revoke all on public.taazivo_support_tickets,public.taazivo_support_messages from public,anon,authenticated;
grant select on public.taazivo_support_tickets,public.taazivo_support_messages to authenticated;
create policy support_tickets_read on public.taazivo_support_tickets for select to authenticated using(
 owner_id=(select auth.uid()) or (select public.taazivo_phase6_access('support')));
create policy support_messages_read on public.taazivo_support_messages for select to authenticated using(
 (select public.taazivo_phase6_access('support')) or (kind<>'internal' and exists(
 select 1 from public.taazivo_support_tickets t where t.id=ticket_id and t.owner_id=(select auth.uid()))));

create function public.taazivo_open_ticket(p_request uuid,p_order uuid,p_category text,p_name text,p_email text,p_phone text,p_body text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; actor uuid:=auth.uid(); contact_email text;
begin
 if coalesce(length(trim(p_body)),0) not between 5 and 2000 or p_request is null then
   raise exception 'Enter a message between 5 and 2,000 characters' using errcode='22023'; end if;
 if actor is not null then select email into contact_email from auth.users where id=actor; end if;
 contact_email:=lower(trim(coalesce(contact_email,p_email,'')));
 if contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid contact email' using errcode='22023'; end if;
 if p_order is not null and not exists(select 1 from public.taazivo_orders where id=p_order and customer_id=actor) then
   raise exception 'Choose an order from your account' using errcode='42501'; end if;
 if p_order is null and coalesce(p_category,'')<>'general' then raise exception 'Choose an order for this issue' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(184237,hashtext(contact_email));
 select id into result from public.taazivo_support_tickets where request_key=p_request and owner_id is not distinct from actor and email=contact_email;
 if found then return result; end if;
 if (select count(*) from public.taazivo_support_tickets where lower(email)=contact_email
   and (actor is not null or owner_id is null) and created_at>now()-interval '1 hour')>=5 then
   raise exception 'Please wait before opening another ticket' using errcode='22023'; end if;
 insert into public.taazivo_support_tickets(request_key,owner_id,order_id,category,name,email,phone)
 values(p_request,actor,p_order,p_category,trim(p_name),contact_email,coalesce(trim(p_phone),'')) returning id into result;
 insert into public.taazivo_support_messages(ticket_id,request_key,body,kind) values(result,p_request,trim(p_body),'customer');
 return result;
end; $$;

create function public.taazivo_support_reply(p_ticket uuid,p_request uuid,p_body text,p_internal boolean)
returns void language plpgsql security definer set search_path='' as $$
declare t public.taazivo_support_tickets; staff boolean:=public.taazivo_phase6_access('support');
begin
 select * into t from public.taazivo_support_tickets where id=p_ticket for update;
 if not found or auth.uid() is null or (not staff and (t.owner_id is distinct from auth.uid() or p_internal or t.status in ('resolved','closed'))) then
   raise exception 'Reply unavailable for this ticket' using errcode='42501'; end if;
 if exists(select 1 from public.taazivo_support_messages where request_key=p_request and ticket_id=p_ticket) then return; end if;
 if not staff and (select count(*) from public.taazivo_support_messages where ticket_id=p_ticket and kind='customer'
   and created_at>now()-interval '1 hour')>=12 then raise exception 'Please wait before sending another message' using errcode='22023'; end if;
 insert into public.taazivo_support_messages(ticket_id,request_key,body,kind)
 values(p_ticket,p_request,trim(p_body),case when p_internal then 'internal' when staff then 'staff' else 'customer' end);
 update public.taazivo_support_tickets set updated_at=now() where id=p_ticket;
end; $$;

create function public.taazivo_support_staff()
returns table(user_id uuid,email text) language plpgsql stable security definer set search_path='' as $$
begin
 if not public.taazivo_phase6_access('support') then raise exception 'Support access required' using errcode='42501'; end if;
 return query select r.user_id,u.email::text from public.taazivo_staff_roles r join auth.users u on u.id=r.user_id
  where r.role in ('super_admin','support_executive') and u.email_confirmed_at is not null order by u.email;
end; $$;

create function public.taazivo_update_ticket(p_ticket uuid,p_status text,p_agent uuid,p_resolution text)
returns void language plpgsql security definer set search_path='' as $$
declare previous text;
begin
 if not public.taazivo_phase6_access('support') then raise exception 'Support access required' using errcode='42501'; end if;
 if p_agent is not null and not exists(select 1 from public.taazivo_support_staff() where user_id=p_agent) then
   raise exception 'Choose an active support team member' using errcode='22023'; end if;
 if p_status in ('resolved','closed') and length(trim(coalesce(p_resolution,'')))<5 then
   raise exception 'Enter how the issue was resolved' using errcode='22023'; end if;
 select status into strict previous from public.taazivo_support_tickets where id=p_ticket for update;
 update public.taazivo_support_tickets set status=p_status,assigned_to=p_agent,resolution=coalesce(trim(p_resolution),''),updated_at=now() where id=p_ticket;
 insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
 values(auth.uid(),'ticket_updated',jsonb_build_object('status',previous),jsonb_build_object('ticket_id',p_ticket,'status',p_status,'assigned_to',p_agent));
end; $$;

create table public.taazivo_notifications (
 key text primary key,
 audience text not null,
 title text not null,
 href text not null,
 created_at timestamptz not null default now()
);
create index taazivo_notifications_feed_idx on public.taazivo_notifications(created_at desc);
create table public.taazivo_notification_reads (
 user_id uuid not null references auth.users(id) on delete cascade,
 key text not null,
 primary key(user_id,key)
);
alter table public.taazivo_notifications enable row level security;
alter table public.taazivo_notification_reads enable row level security;
revoke all on public.taazivo_notifications,public.taazivo_notification_reads from public,anon,authenticated;

create function public.taazivo_operational_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare target text; title text; audience text; event_key text; order_ref text;
begin
 case tg_table_name
 when 'taazivo_orders' then
   if tg_op='INSERT' then
     event_key:='order:'||new.id; title:='New order '||new.order_number; audience:='orders';
   elsif old.status<>'replacement_requested' and new.status='replacement_requested' then
     event_key:='replacement:'||new.id; title:='Replacement requested for '||new.order_number; audience:='replacement';
   end if;
   target:='/admin/orders/'||new.id;
 when 'taazivo_delivery_batches' then
   if old.closed_at is null and new.closed_at is not null then
     event_key:='cutoff:'||new.id; title:='Order cutoff closed for '||new.delivery_date; audience:='cutoff';
     target:='/admin/delivery-batches';
   end if;
 when 'taazivo_delivery_events' then
   if new.event in ('failed','customer_unavailable') then
     select order_number into order_ref from public.taazivo_orders where id=new.order_id;
     event_key:='delivery:'||new.id; title:='Delivery issue for '||order_ref; audience:='orders'; target:='/admin/orders/'||new.order_id;
   end if;
 when 'taazivo_inventory_movements' then
   if new.reason='packing_shortage' then
     event_key:='shortage:'||new.id; title:='Packing shortage for '||new.reference; audience:='shortage'; target:='/admin/packing';
   end if;
 when 'taazivo_payment_entries' then
   if new.kind='failed' then
     select order_number into order_ref from public.taazivo_orders where id=new.order_id;
     event_key:='payment:'||new.id; title:='Payment failure for '||order_ref; audience:='finance'; target:='/admin/payments?order='||order_ref;
   end if;
 when 'taazivo_support_messages' then
   if new.kind='customer' then
     event_key:='support:'||new.id; audience:='support'; target:='/admin/support/'||new.ticket_id;
     select case category when 'replacement' then 'Customer replacement request' else 'Customer support message' end
       into title from public.taazivo_support_tickets where id=new.ticket_id;
   end if;
 end case;
 if event_key is not null then
   insert into public.taazivo_notifications(key,audience,title,href) values(event_key,audience,title,target) on conflict(key) do nothing;
 end if;
 return new;
end; $$;
create trigger taazivo_order_notice after insert or update of status on public.taazivo_orders
 for each row execute function public.taazivo_operational_notice();
create trigger taazivo_cutoff_notice after update of closed_at on public.taazivo_delivery_batches
 for each row execute function public.taazivo_operational_notice();
create trigger taazivo_delivery_notice after insert on public.taazivo_delivery_events
 for each row execute function public.taazivo_operational_notice();
create trigger taazivo_packing_notice after insert on public.taazivo_inventory_movements
 for each row execute function public.taazivo_operational_notice();
create trigger taazivo_payment_notice after insert on public.taazivo_payment_entries
 for each row execute function public.taazivo_operational_notice();
create trigger taazivo_support_notice after insert on public.taazivo_support_messages
 for each row execute function public.taazivo_operational_notice();

create function public.taazivo_notification_feed()
returns table(key text,title text,href text,created_at timestamptz,unread boolean) language sql stable security definer set search_path='' as $$
 with staff as (select role from public.taazivo_staff_roles where user_id=auth.uid()),
 day as (select (now() at time zone 'Asia/Kolkata')::date as today),
 candidates as (
   select n.key,n.title,n.href,n.created_at from public.taazivo_notifications n cross join staff s
   where s.role='super_admin' or
     (n.audience in ('orders','replacement','cutoff','shortage') and s.role='order_manager') or
     (n.audience in ('cutoff','shortage') and s.role='procurement_manager') or
     (n.audience='shortage' and s.role='packing_staff') or
     (n.audience='support' and s.role='support_executive')
   union all select 'procurement:'||today,'Procurement is pending','/admin/procurement',now() from day cross join staff s
     where s.role in ('super_admin','procurement_manager') and exists(select 1 from public.taazivo_orders where status='procurement_pending' and delivery_date>=today)
   union all select 'pricing:'||today,'Daily price updates are pending','/admin/pricing',now() from day cross join staff s
     where s.role in ('super_admin','product_manager') and exists(
       select 1 from public.product_variants v join public.products p on p.id=v.product_id where v.is_active and p.is_active and not v.is_demo and not p.is_demo
       and not exists(select 1 from public.price_history h where h.product_variant_id=v.id and h.effective_on=today))
   union all select 'dispatch:'||today,'Orders are awaiting delivery assignment','/admin/dispatch',now() from day cross join staff s
     where s.role in ('super_admin','order_manager') and exists(
       select 1 from public.taazivo_orders o join public.taazivo_order_ops ops on ops.order_id=o.id
       where ops.agent_id is null and o.status in ('packed','ready_for_dispatch'))
 )
 select c.key,c.title,c.href,c.created_at,r.key is null from candidates c
 left join public.taazivo_notification_reads r on r.key=c.key and r.user_id=auth.uid()
 order by c.created_at desc,c.key limit 100;
$$;

create function public.taazivo_read_notification(p_key text)
returns void language sql security definer set search_path='' as $$
 insert into public.taazivo_notification_reads(user_id,key) select auth.uid(),f.key
 from public.taazivo_notification_feed() f where p_key is null or f.key=p_key on conflict do nothing;
$$;

create function public.taazivo_customer_report(p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
 if not public.taazivo_phase6_access('customers') then raise exception 'Customer reporting access required' using errcode='42501'; end if;
 if p_from is null or p_to is null or p_to-p_from not between 0 and 366 then
   raise exception 'Select a reporting range up to 367 days' using errcode='22023'; end if;
 with orders as (
   select o.customer_id,o.zone_id,o.total_paise,o.status from public.taazivo_orders o
   where (o.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to
 ), counts as (
   select zone_id,count(*) as orders,count(distinct customer_id) as customers,
     count(*) filter(where status in ('delivered','replacement_requested')) as delivered,
     count(*) filter(where status='cancelled') as cancelled
   from orders group by zone_id
 )
 select coalesce(jsonb_agg(to_jsonb(c)-'zone_id'||jsonb_build_object('area',z.name) order by z.name),'[]')
 into output from counts c join public.taazivo_delivery_zones z on z.id=c.zone_id;
 return output;
end; $$;

revoke all on function public.taazivo_operational_notice(),public.taazivo_settled_method_default(),public.taazivo_post_cod_entry()
 from public,anon,authenticated;
revoke all on function public.taazivo_record_payment(uuid,uuid,text,text,integer,text,text),
 public.taazivo_record_expense(uuid,date,text,integer,text,text),public.taazivo_payment_workspace(date,date,text),public.taazivo_finance_report(date,date,text),
 public.taazivo_save_blog(text,jsonb),public.taazivo_submit_review(uuid,text,integer,text),public.taazivo_moderate_review(uuid,text,text),
 public.taazivo_report_review(uuid,text),public.taazivo_support_reply(uuid,uuid,text,boolean),public.taazivo_update_ticket(uuid,text,uuid,text),
 public.taazivo_support_staff(),public.taazivo_notification_feed(),public.taazivo_read_notification(text),public.taazivo_customer_report(date,date),
 public.taazivo_open_ticket(uuid,uuid,text,text,text,text,text),public.taazivo_public_reviews(text) from public,anon,authenticated;
grant execute on function public.taazivo_record_payment(uuid,uuid,text,text,integer,text,text),
 public.taazivo_record_expense(uuid,date,text,integer,text,text),public.taazivo_payment_workspace(date,date,text),public.taazivo_finance_report(date,date,text),
 public.taazivo_save_blog(text,jsonb),public.taazivo_submit_review(uuid,text,integer,text),public.taazivo_moderate_review(uuid,text,text),
 public.taazivo_report_review(uuid,text),public.taazivo_support_reply(uuid,uuid,text,boolean),public.taazivo_update_ticket(uuid,text,uuid,text),
 public.taazivo_support_staff(),public.taazivo_notification_feed(),public.taazivo_read_notification(text),public.taazivo_customer_report(date,date) to authenticated;
grant execute on function public.taazivo_open_ticket(uuid,uuid,text,text,text,text,text),public.taazivo_public_reviews(text) to anon,authenticated;

create index taazivo_blog_media_idx on public.taazivo_blog_posts(image);
create policy cms_blog_media_read on public.taazivo_cms_media for select to anon,authenticated using (
 not archived and exists(select 1 from public.taazivo_blog_posts b where
   b.image='/api/website-media/'||id::text and b.status in ('published','scheduled') and b.publish_at<=now())
);
create policy cms_blog_storage_read on storage.objects for select to anon,authenticated using (
 bucket_id='taazivo-website-media' and exists(select 1 from public.taazivo_cms_media m join public.taazivo_blog_posts b
   on b.image='/api/website-media/'||m.id::text where m.object_path=name and not m.archived
   and b.status in ('published','scheduled') and b.publish_at<=now())
);
create or replace function public.taazivo_cms_archive_media(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.taazivo_cms_editor() then raise exception 'Website editor access required' using errcode='42501'; end if;
 perform 1 from public.taazivo_cms_media where id=p_id for update;
 if not found then raise exception 'Media not found' using errcode='22023'; end if;
 if exists(select 1 from public.taazivo_cms_live_assets where media_id=p_id) or
    exists(select 1 from public.taazivo_blog_posts where image='/api/website-media/'||p_id::text) then
   raise exception 'Media is used by a published page or blog article' using errcode='22023'; end if;
 update public.taazivo_cms_media set archived=true where id=p_id;
end; $$;

create function public.taazivo_support_order(p_ticket uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
 if not public.taazivo_phase6_access('support') then raise exception 'Support access required' using errcode='42501'; end if;
 select jsonb_build_object('order_number',o.order_number,'status',o.status,'delivery_date',o.delivery_date,
   'payment_status',o.payment_status,'items',(select jsonb_agg(jsonb_build_object('name',i.product_name,'pack',i.pack_label,'qty',i.quantity))
   from public.taazivo_order_items i where i.order_id=o.id))
 into output from public.taazivo_support_tickets t join public.taazivo_orders o on o.id=t.order_id where t.id=p_ticket;
 return output;
end; $$;
revoke all on function public.taazivo_support_order(uuid) from public,anon,authenticated;
grant execute on function public.taazivo_support_order(uuid) to authenticated;

insert into public.taazivo_blog_posts(slug,title,category,image,alt,description,author,blocks,status,publish_at,featured) values
('add-more-fruits-to-your-daily-diet','5 Easy Ways to Add More Fruits to Your Daily Diet','Healthy Eating','/images/taazivo/blog/fruit-bowl.webp','A bowl of kiwi, mango, strawberries and blueberries','Simple, practical tips to enjoy more fruits every day.','Taazivo','[{"type":"h2","text":"Start with breakfast"},{"type":"p","text":"Slice a banana over porridge, add apple to curd, or top toast with strawberries. Pairing fruit with a meal you already eat is easier than creating a new routine."},{"type":"h2","text":"Pack fruit before you leave"},{"type":"p","text":"An apple, banana, or orange makes an easy snack for work or school. Pack it where you can see it when you open your bag."},{"type":"h2","text":"Add fruit to a savoury meal"},{"type":"p","text":"Try pomegranate seeds in a cucumber salad or slices of tart apple with cabbage. A little fruit adds sweetness and texture to a familiar dish."},{"type":"h2","text":"Keep a few options ready"},{"type":"p","text":"Put whole fruit somewhere visible and keep washed, cut fruit in a covered container in the refrigerator. Choose an amount you can finish comfortably."},{"type":"h2","text":"Choose what’s in season"},{"type":"p","text":"Try guava or oranges one week and mango or watermelon another, depending on what is available near you. A changing fruit basket keeps these habits interesting."}]','published','2025-01-20',true),
('seasonal-fruits','Seasonal Fruits: What’s Fresh This Month?','Fruits','/images/taazivo/blog/seasonal-apples.webp','Red apples in a wicker basket beside a sliced apple','What to look for when you shop for seasonal fruit and how to use what you bring home.','Taazivo','[{"type":"h2","text":"Shop your region’s harvest"},{"type":"p","text":"Seasonality varies across India. In cooler months, ask what citrus and guava have arrived nearby. In warmer months, look for local watermelon and mango as their harvests come in."},{"type":"h2","text":"Pick for when you will eat it"},{"type":"p","text":"Buy a mix of ripe and firmer fruit if you are shopping for several days. Eat the ripe pieces first and check the rest regularly."},{"type":"h2","text":"Use the whole basket"},{"type":"p","text":"Try firm fruit in salads and snacks. Use ripe fruit in breakfast bowls, smoothies, or quick fruit compotes."}]','published','2025-01-18',false),
('healthy-breakfast-with-fresh-fruits','Healthy Breakfast Ideas with Fresh Fruits','Healthy Eating','/images/taazivo/blog/banana-breakfast.webp','A banana smoothie beside bananas and almonds','Quick breakfast ideas you can make with fresh fruit and everyday pantry ingredients.','Taazivo','[{"type":"h2","text":"Banana and oat smoothie"},{"type":"p","text":"Blend banana, oats, and plain curd or milk. Add a pinch of cinnamon if you like and adjust the thickness with a little water."},{"type":"h2","text":"Apple and curd bowl"},{"type":"p","text":"Top plain curd with chopped apple, toasted oats, and a sprinkle of nuts or seeds if you eat them. Keep the toppings separate until serving for more crunch."},{"type":"h2","text":"Fresh fruit with breakfast favourites"},{"type":"p","text":"Serve orange segments, sliced guava, or seasonal berries alongside the breakfast you already enjoy. A small bowl of fruit is often all you need to change things up."}]','published','2025-01-15',false),
('five-fruits-for-a-varied-diet','5 Fruits for a Varied Diet','Nutrition','/images/taazivo/blog/fresh-berries.webp','Strawberries, raspberries and blueberries in a white bowl','Bring more colour, texture, and variety to everyday meals with five fruit favourites.','Taazivo','[{"type":"h2","text":"Guava and oranges"},{"type":"p","text":"Guava adds a fragrant crunch, while oranges bring a bright citrus flavour. Serve either as a snack or add pieces to a fresh salad."},{"type":"h2","text":"Apples and berries"},{"type":"p","text":"Apples work well in porridge, packed lunches, and salads. Berries bring a contrasting texture to curd and breakfast bowls when they are in season."},{"type":"h2","text":"Bananas"},{"type":"p","text":"Keep bananas on hand for quick snacks or to sweeten a bowl of oats. Use soft, ripe bananas in a smoothie or a simple pancake batter."}]','published','2025-01-10',false),
('why-fresh-local-produce-matters','Why Fresh, Local Produce Matters','Sustainable Living','/images/taazivo/blog/local-greens.webp','A basket of fresh leafy vegetables in a green field','How shopping with the seasons can make it easier to enjoy local harvests and waste less.','Taazivo','[{"type":"h2","text":"Start with what is available"},{"type":"p","text":"Local markets reflect changes in weather and harvest. Plan a meal around the greens or fruit that arrived recently instead of relying on the same list each week."},{"type":"h2","text":"Ask about the source"},{"type":"p","text":"A grower or market vendor can often tell you where a crop came from and how to use it. Knowing the source helps you compare options and builds a better connection to the people supplying your food."},{"type":"h2","text":"Buy what you will use"},{"type":"p","text":"Choose smaller amounts of delicate leaves or very ripe fruit. Plan to use these first and keep longer-lasting produce for later in the week."}]','published','2025-01-05',false);

commit;
