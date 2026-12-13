begin;

create function public.taazivo_fulfillment_access(p_scope text)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.taazivo_staff_roles
  where user_id=(select auth.uid()) and (
    role='super_admin' or (p_scope in ('stock','procurement') and role='procurement_manager')
    or (p_scope='packing' and role in ('packing_staff','order_manager'))
    or (p_scope='dispatch' and role='order_manager')
    or (p_scope='agent' and role='delivery_agent')
  ));
$$;
revoke all on function public.taazivo_fulfillment_access(text) from public,anon,authenticated;
grant execute on function public.taazivo_fulfillment_access(text) to authenticated;

alter table public.product_variants
  add column low_stock_threshold integer not null default 5 check(low_stock_threshold between 0 and 100000),
  add column preorder_capacity integer check(preorder_capacity between 0 and 100000);
alter table public.products add column wastage_bps integer not null default 0 check(wastage_bps between 0 and 10000);

create table public.taazivo_suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 1 and 120),
  phone text check(length(phone)<=25),
  notes text check(length(notes)<=600),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create unique index taazivo_suppliers_name_idx on public.taazivo_suppliers(lower(name));

create table public.taazivo_purchase_receipts (
  id uuid primary key default gen_random_uuid(),
  request_key uuid not null unique,
  variant_id uuid not null references public.product_variants(id),
  supplier_id uuid not null references public.taazivo_suppliers(id),
  delivery_date date not null,
  receive_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  packs integer not null check(packs between 1 and 100000),
  unusable_packs integer not null check(unusable_packs between 0 and packs),
  base_unit text not null,
  purchased_base bigint not null,
  usable_base bigint not null,
  cost_paise integer not null check(cost_paise between 0 and 100000000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index taazivo_purchase_receipts_daily_idx on public.taazivo_purchase_receipts(delivery_date,supplier_id);

create table public.taazivo_inventory_movements (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  order_id uuid references public.taazivo_orders(id),
  reason text not null,
  packs integer not null,
  stock_before integer,
  stock_after integer,
  reference text not null default '',
  actor_id uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now()
);
create index taazivo_inventory_movements_recent_idx on public.taazivo_inventory_movements(recorded_at desc,id desc);
create index taazivo_inventory_movements_variant_idx on public.taazivo_inventory_movements(variant_id,recorded_at desc);

create table public.taazivo_packing_lines (
  order_id uuid not null,
  variant_id uuid not null,
  packed_quantity integer not null check(packed_quantity>=0),
  quality text not null check(quality in ('pending','passed','rejected')),
  issue text not null default '' check(length(issue)<=500),
  shortage_approved_at timestamptz,
  shortage_approved_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  primary key(order_id,variant_id),
  foreign key(order_id,variant_id) references public.taazivo_order_items(order_id,variant_id)
);

create table public.taazivo_agent_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  available boolean not null default true,
  zone_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);
create table public.taazivo_delivery_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.taazivo_orders(id),
  request_key uuid not null unique,
  actor_id uuid references auth.users(id) on delete set null,
  event text not null check(event in ('out_for_delivery','delivered','failed','customer_unavailable','rescheduled','cod_collected')),
  note text not null default '' check(length(note)<=500),
  previous_delivery_date date,
  delivery_date date not null,
  created_at timestamptz not null default now()
);
create index taazivo_delivery_events_order_idx on public.taazivo_delivery_events(order_id,id desc);

alter table public.taazivo_suppliers enable row level security;
alter table public.taazivo_purchase_receipts enable row level security;
alter table public.taazivo_inventory_movements enable row level security;
alter table public.taazivo_packing_lines enable row level security;
alter table public.taazivo_agent_profiles enable row level security;
alter table public.taazivo_delivery_events enable row level security;
revoke all on public.taazivo_suppliers,public.taazivo_purchase_receipts,public.taazivo_inventory_movements,public.taazivo_packing_lines,
  public.taazivo_agent_profiles,public.taazivo_delivery_events from public,anon,authenticated;
grant select on public.taazivo_suppliers,public.taazivo_purchase_receipts,public.taazivo_inventory_movements,public.taazivo_delivery_events to authenticated;
create policy taazivo_procure_suppliers on public.taazivo_suppliers for select to authenticated using((select public.taazivo_fulfillment_access('procurement')));
create policy taazivo_procure_receipts on public.taazivo_purchase_receipts for select to authenticated using((select public.taazivo_fulfillment_access('procurement')));
create policy taazivo_stock_ledger on public.taazivo_inventory_movements for select to authenticated using((select public.taazivo_fulfillment_access('stock')));
create policy taazivo_dispatch_events on public.taazivo_delivery_events for select to authenticated using((select public.taazivo_fulfillment_access('dispatch')));

create function public.taazivo_base_unit(unit text)
returns text language sql immutable set search_path='' as $$select case when unit='kg' then 'g' else unit end$$;
create function public.taazivo_pack_base(unit text,size integer)
returns bigint language sql immutable set search_path='' as $$select size::bigint*case when unit='kg' then 1000 else 1 end$$;

create function public.taazivo_stock_snapshot()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
  if not public.taazivo_fulfillment_access('stock') then raise exception 'Inventory access required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.name,x.label),'[]') into output from (
    select v.id,v.sku,v.label,p.name,c.name as category,v.stock,v.low_stock_threshold,v.preorder_capacity,v.unit,v.quantity,v.is_active and p.is_active as active,
      coalesce((select sum(i.quantity) from public.taazivo_order_items i join public.taazivo_orders o on o.id=i.order_id
        where i.variant_id=v.id and i.stock_reserved and o.status in ('new','confirmed','procurement_pending','ready_for_packing','packed','ready_for_dispatch','out_for_delivery')),0) as reserved,
      coalesce((select sum(i.quantity) from public.taazivo_order_items i join public.taazivo_orders o on o.id=i.order_id
        where i.variant_id=v.id and not i.stock_reserved and o.status in ('new','confirmed','procurement_pending','ready_for_packing')),0) as awaiting_stock,
      coalesce((select sum(packs) from public.taazivo_purchase_receipts where variant_id=v.id),0) as purchased,
      coalesce((select sum(packed_quantity) from public.taazivo_packing_lines pl join public.taazivo_orders o on o.id=pl.order_id
        where pl.variant_id=v.id and o.status in ('packed','ready_for_dispatch','out_for_delivery')),0) as packed,
      coalesce((select sum(coalesce(pl.packed_quantity,i.quantity)) from public.taazivo_order_items i join public.taazivo_orders o on o.id=i.order_id
        left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
        where i.variant_id=v.id and o.status in ('delivered','replacement_requested')),0) as sold
    from public.product_variants v join public.products p on p.id=v.product_id join public.categories c on c.id=p.category_id
    where not v.is_demo and not p.is_demo
  ) x;
  return output;
end; $$;

create function public.taazivo_track_stock()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.stock is distinct from old.stock then
    insert into public.taazivo_inventory_movements(variant_id,reason,packs,stock_before,stock_after,reference,actor_id)
    values(new.id,coalesce(nullif(current_setting('taazivo.movement_reason',true),''),'balance_change'),
      coalesce(new.stock,0)-coalesce(old.stock,0),old.stock,new.stock,coalesce(current_setting('taazivo.movement_ref',true),''),auth.uid());
  end if;
  return new;
end; $$;
create trigger taazivo_stock_movement after update of stock on public.product_variants for each row execute function public.taazivo_track_stock();

-- Phase 4 reservations are authoritative. For untracked packs the configured
-- preorder cap is enforced per delivery date, under the checkout transaction.
create function public.taazivo_guard_preorders()
returns trigger language plpgsql security definer set search_path='' as $$
declare v public.product_variants%rowtype; day date; used bigint;
begin
  select * into strict v from public.product_variants where id=new.variant_id for update;
  if v.stock is null and v.preorder_capacity is not null then
    select delivery_date into strict day from public.taazivo_orders where id=new.order_id;
    select coalesce(sum(i.quantity),0) into used from public.taazivo_order_items i join public.taazivo_orders o on o.id=i.order_id
      where i.variant_id=new.variant_id and o.delivery_date=day and o.status<>'cancelled';
    if used+new.quantity>v.preorder_capacity then raise exception 'Preorder capacity is full for this pack on the delivery date' using errcode='22023'; end if;
  elsif v.stock is not null then
    select coalesce(sum(i.quantity),0) into used from public.taazivo_order_items i join public.taazivo_orders o on o.id=i.order_id
      where i.variant_id=new.variant_id and not i.stock_reserved and o.status in ('new','confirmed','procurement_pending','ready_for_packing');
    if used+new.quantity>v.stock then raise exception 'Existing orders need the remaining stock for this pack' using errcode='22023'; end if;
  end if;
  if new.stock_reserved then perform set_config('taazivo.movement_reason','order_reserved',true); end if;
  return new;
end; $$;
create trigger taazivo_order_stock_guard before insert on public.taazivo_order_items for each row execute function public.taazivo_guard_preorders();

create function public.taazivo_allocate_pending(p_variant uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare balance integer; row record;
begin
  select stock into balance from public.product_variants where id=p_variant for update;
  if balance is null or balance<=0 then return; end if;
  for row in select i.order_id,i.quantity from public.taazivo_order_items i join public.taazivo_orders o on o.id=i.order_id
    where i.variant_id=p_variant and not i.stock_reserved and o.status in ('new','confirmed','procurement_pending','ready_for_packing')
    order by o.delivery_date,o.created_at,o.id for update of i loop
    exit when row.quantity>balance;
    balance:=balance-row.quantity;
    update public.taazivo_order_items set stock_reserved=true where order_id=row.order_id and variant_id=p_variant;
  end loop;
  perform set_config('taazivo.movement_reason','allocate_to_orders',true);
  update public.product_variants set stock=balance where id=p_variant and stock<>balance;
end; $$;

create function public.taazivo_adjust_stock(p_variant uuid,p_entry jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v public.product_variants%rowtype; mode text:=p_entry->>'mode'; amount integer:=(p_entry->>'packs')::integer;
  threshold integer:=(p_entry->>'low_stock_threshold')::integer; cap integer:=(p_entry->>'preorder_capacity')::integer; next_stock integer;
begin
  if not public.taazivo_fulfillment_access('stock') then raise exception 'Inventory access required' using errcode='42501'; end if;
  if coalesce(mode,'') not in ('settings','count','damage','waste','addition','untracked')
    or threshold is null or threshold not between 0 and 100000 or (cap is not null and cap not between 0 and 100000)
    or (mode not in ('settings','untracked') and (amount is null or amount not between 0 and 100000))
    or (mode in ('damage','waste','addition') and amount=0)
    or coalesce(length(trim(p_entry->>'note')),0)>500 then raise exception 'Enter valid stock quantities and settings' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(184237,4);
  select * into v from public.product_variants where id=p_variant and not is_demo for update;
  if not found then raise exception 'Selling pack unavailable' using errcode='22023'; end if;
  if mode in ('damage','waste') and (v.stock is null or v.stock<amount) then raise exception 'Loss exceeds the tracked available stock' using errcode='22023'; end if;
  if mode='untracked' and exists (select 1 from public.taazivo_order_items i join public.taazivo_orders o on o.id=i.order_id
    where i.variant_id=v.id and i.stock_reserved and o.status not in ('delivered','replacement_requested','cancelled')) then
    raise exception 'Resolve existing reservations before turning off stock tracking' using errcode='22023'; end if;
  next_stock:=case mode when 'count' then amount when 'damage' then v.stock-amount when 'waste' then v.stock-amount
    when 'addition' then coalesce(v.stock,0)+amount when 'untracked' then null else v.stock end;
  perform set_config('taazivo.movement_reason',mode,true);
  perform set_config('taazivo.movement_ref',coalesce(trim(p_entry->>'note'),''),true);
  update public.product_variants set stock=next_stock,low_stock_threshold=threshold,preorder_capacity=cap,updated_at=now() where id=v.id;
  if mode in ('count','addition') then perform public.taazivo_allocate_pending(v.id); end if;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value) values(auth.uid(),'stock_settings_updated',
    jsonb_build_object('variant_id',v.id,'low_stock_threshold',v.low_stock_threshold,'preorder_capacity',v.preorder_capacity),
    jsonb_build_object('variant_id',v.id,'low_stock_threshold',threshold,'preorder_capacity',cap,'mode',mode));
end; $$;

create function public.taazivo_save_supplier(p_id uuid,p_entry jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
  if not public.taazivo_fulfillment_access('procurement') then raise exception 'Procurement access required' using errcode='42501'; end if;
  if coalesce(length(trim(p_entry->>'name')),0) not between 1 and 120 or length(p_entry->>'phone')>25
    or length(p_entry->>'notes')>600 then raise exception 'Enter a valid supplier' using errcode='22023'; end if;
  if p_id is not null and not exists(select 1 from public.taazivo_suppliers where id=p_id) then raise exception 'Supplier unavailable' using errcode='22023'; end if;
  insert into public.taazivo_suppliers(id,name,phone,notes,active)
  values(coalesce(p_id,gen_random_uuid()),trim(p_entry->>'name'),nullif(trim(p_entry->>'phone'),''),nullif(trim(p_entry->>'notes'),''),coalesce((p_entry->>'active')::boolean,true))
  on conflict(id) do update set name=excluded.name,phone=excluded.phone,notes=excluded.notes,active=excluded.active,updated_at=now()
  returning id into saved;
  return saved;
end; $$;

create function public.taazivo_set_wastage(p_product uuid,p_bps integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.taazivo_fulfillment_access('procurement') then raise exception 'Procurement access required' using errcode='42501'; end if;
  if p_bps is null or p_bps not between 0 and 10000 then raise exception 'Enter wastage from 0 to 100 percent' using errcode='22023'; end if;
  update public.products set wastage_bps=p_bps where id=p_product and not is_demo;
  if not found then raise exception 'Product unavailable' using errcode='22023'; end if;
end; $$;

create function public.taazivo_receive_purchase(p_request uuid,p_variant uuid,p_supplier uuid,p_day date,p_packs integer,p_unusable integer,p_cost integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.product_variants%rowtype; result uuid; base bigint; today date:=(now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.taazivo_fulfillment_access('procurement') then raise exception 'Procurement access required' using errcode='42501'; end if;
  if p_request is null or p_day is null or p_day not between today-30 and today+90 or p_packs is null or p_packs not between 1 and 100000
    or p_unusable is null or p_unusable not between 0 and p_packs or p_cost is null or p_cost not between 0 and 100000000 then
    raise exception 'Check the receipt date, quantities and total cost' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(184237,4);
  select id into result from public.taazivo_purchase_receipts where request_key=p_request;
  if found then return result; end if;
  if not exists(select 1 from public.taazivo_suppliers where id=p_supplier and active) then raise exception 'Select an active supplier' using errcode='22023'; end if;
  select * into v from public.product_variants where id=p_variant and not is_demo for update;
  if not found then raise exception 'Selling pack unavailable' using errcode='22023'; end if;
  base:=public.taazivo_pack_base(v.unit,v.quantity);
  insert into public.taazivo_purchase_receipts(request_key,variant_id,supplier_id,delivery_date,packs,unusable_packs,base_unit,purchased_base,usable_base,cost_paise,created_by)
  values(p_request,p_variant,p_supplier,p_day,p_packs,p_unusable,public.taazivo_base_unit(v.unit),base*p_packs,base*(p_packs-p_unusable),p_cost,auth.uid())
  returning id into result;
  if p_packs>p_unusable then
    perform set_config('taazivo.movement_reason','purchase_received',true);
    perform set_config('taazivo.movement_ref',result::text,true);
    update public.product_variants set stock=coalesce(stock,0)+p_packs-p_unusable,updated_at=now() where id=p_variant;
    perform public.taazivo_allocate_pending(p_variant);
  end if;
  if p_unusable>0 then
    insert into public.taazivo_inventory_movements(variant_id,reason,packs,reference,actor_id)
    values(p_variant,'receipt_waste',-p_unusable,result::text,auth.uid());
  end if;
  return result;
end; $$;

create function public.taazivo_procurement_zones()
returns table(id uuid,name text) language sql stable security definer set search_path='' as $$
  select z.id,z.name from public.taazivo_delivery_zones z
  where public.taazivo_fulfillment_access('procurement') order by z.name;
$$;
revoke all on function public.taazivo_procurement_zones() from public,anon,authenticated;
grant execute on function public.taazivo_procurement_zones() to authenticated;

create function public.taazivo_procurement(p_day date,p_zone uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
  if not public.taazivo_fulfillment_access('procurement') then raise exception 'Procurement access required' using errcode='42501'; end if;
  with demand as (
    select v.product_id,p.name,c.name as category,p.wastage_bps,public.taazivo_base_unit(i.unit) as base_unit,
      sum((case when pl.shortage_approved_at is not null and o.status in ('packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
        then pl.packed_quantity else i.quantity end)*public.taazivo_pack_base(i.unit,i.pack_size)) as required,
      coalesce(sum(i.quantity*public.taazivo_pack_base(i.unit,i.pack_size)) filter(where i.stock_reserved and o.status not in ('delivered','replacement_requested')),0) as reserved,
      sum(case when o.status in ('packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
        then coalesce(pl.packed_quantity,i.quantity) when i.stock_reserved then i.quantity else 0 end*public.taazivo_pack_base(i.unit,i.pack_size)) as covered
    from public.taazivo_delivery_batches b join public.taazivo_orders o on o.batch_id=b.id join public.taazivo_order_items i on i.order_id=o.id
    join public.product_variants v on v.id=i.variant_id join public.products p on p.id=v.product_id join public.categories c on c.id=p.category_id
    left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
    where b.closed_at is not null and b.delivery_date=p_day and (p_zone is null or p_zone=b.zone_id)
      and o.status in ('confirmed','procurement_pending','ready_for_packing','packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
    group by v.product_id,p.name,c.name,p.wastage_bps,public.taazivo_base_unit(i.unit)
  ), computed as (
    select demand.*,coalesce(stock.available,0) as available,stock.unit_cost,coalesce(buys.purchased,0) as purchased,coalesce(buys.actual_cost,0) as actual_cost,
      ceil(greatest(required-covered,0)*(10000+wastage_bps)/10000.0)::bigint as remaining_with_waste
    from demand
    left join lateral (
      select sum(coalesce(v.stock,0)*public.taazivo_pack_base(v.unit,v.quantity)) as available,
        min(cost.cost_paise::numeric/public.taazivo_pack_base(v.unit,v.quantity)) as unit_cost
      from public.product_variants v left join public.taazivo_variant_costs cost on cost.variant_id=v.id
      where v.product_id=demand.product_id and v.is_active and not v.is_demo and public.taazivo_base_unit(v.unit)=demand.base_unit
    ) stock on true
    left join lateral (
      select sum(r.usable_base) as purchased,sum(r.cost_paise) as actual_cost from public.taazivo_purchase_receipts r
      join public.product_variants v on v.id=r.variant_id
      where v.product_id=demand.product_id and r.base_unit=demand.base_unit and r.delivery_date=p_day
    ) buys on p_zone is null
  )
  select coalesce(jsonb_agg(to_jsonb(x) order by x.category,x.name),'[]') into output from (
    select product_id,name,category,wastage_bps,base_unit,required,reserved,available,purchased,actual_cost,
      greatest(remaining_with_waste-available,0) as purchase_required,greatest(required-covered-available,0) as shortage,
      round(unit_cost*greatest(remaining_with_waste-available,0)) as estimated_cost
    from computed
  ) x;
  return output;
end; $$;

-- Keep closed-batch planning aligned with approved quantities without rewriting purchase snapshots.
create or replace function public.taazivo_refresh_batch_requirements(p_batch uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.taazivo_delivery_batches where id=p_batch and closed_at is not null) then return; end if;
  update public.taazivo_batch_requirements set packs=0 where batch_id=p_batch;
  insert into public.taazivo_batch_requirements(batch_id,variant_id,product_name,pack_label,packs)
  select p_batch,i.variant_id,max(i.product_name),max(i.pack_label),
    sum(case when pl.shortage_approved_at is not null and o.status in ('packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
      then pl.packed_quantity else i.quantity end)
  from public.taazivo_orders o join public.taazivo_order_items i on i.order_id=o.id
    left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
  where o.batch_id=p_batch and o.status in ('confirmed','procurement_pending','ready_for_packing','packed','ready_for_dispatch','out_for_delivery','delivered','replacement_requested')
  group by i.variant_id
  on conflict(batch_id,variant_id) do update set packs=excluded.packs;
end; $$;

alter table public.taazivo_packing_lines add column deducted_on_completion integer not null default 0 check(deducted_on_completion>=0);

create function public.taazivo_packing_workspace(p_day date,p_order uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
  if not public.taazivo_fulfillment_access('packing') then raise exception 'Packing access required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.zone_name,x.delivery_slot,x.order_number),'[]') into output from (
    select o.id,o.order_number,o.delivery_date,o.delivery_slot,o.status,z.name as zone_name,
      o.address_snapshot->>'full_name' as customer_name,o.address_snapshot->>'locality' as locality,o.address_snapshot->>'pin' as pin,
      (select jsonb_agg(jsonb_build_object('variant_id',i.variant_id,'product_name',i.product_name,'pack_label',i.pack_label,'quantity',i.quantity,
        'packed_quantity',pl.packed_quantity,'quality',coalesce(pl.quality,'pending'),'issue',coalesce(pl.issue,''),
        'approved',pl.shortage_approved_at is not null) order by i.product_name,i.variant_id)
       from public.taazivo_order_items i left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
       where i.order_id=o.id) as lines
    from public.taazivo_orders o join public.taazivo_delivery_zones z on z.id=o.zone_id
    where o.status in ('ready_for_packing','packed','ready_for_dispatch')
      and (p_order is not null and o.id=p_order or p_order is null and o.delivery_date=p_day)
  ) x;
  return output;
end; $$;

create function public.taazivo_finish_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare count_packed bigint; credit bigint; line record;
begin
  if old.status<>new.status and new.status='packed' then
    if exists(select 1 from public.taazivo_order_items i left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
      where i.order_id=new.id and (pl.variant_id is null or (pl.packed_quantity>0 and pl.quality<>'passed')
      or pl.packed_quantity>i.quantity or (pl.packed_quantity<i.quantity and pl.shortage_approved_at is null))) then
      raise exception 'Complete each quality check and resolve every shortage before packing' using errcode='22023'; end if;
    select coalesce(sum(pl.packed_quantity),0),coalesce(sum((i.quantity-pl.packed_quantity)::bigint*i.price_paise),0)
      into count_packed,credit from public.taazivo_order_items i join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id where i.order_id=new.id;
    if count_packed=0 then raise exception 'Cancel the order if no items can be packed' using errcode='22023'; end if;
    perform set_config('taazivo.movement_reason','packed_from_stock',true);
    perform set_config('taazivo.movement_ref',new.order_number,true);
    for line in select i.variant_id,i.stock_reserved,i.quantity as requested,pl.packed_quantity from public.taazivo_order_items i
      join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
      where i.order_id=new.id order by i.variant_id loop
      if not line.stock_reserved and line.packed_quantity>0 then
        perform 1 from public.product_variants where id=line.variant_id for update;
        if exists(select 1 from public.product_variants where id=line.variant_id and stock is not null) then
          update public.product_variants set stock=stock-line.packed_quantity where id=line.variant_id and stock>=line.packed_quantity;
          if not found then raise exception 'Available stock is too low for a packed quantity' using errcode='22023'; end if;
          update public.taazivo_packing_lines set deducted_on_completion=line.packed_quantity
            where order_id=new.id and variant_id=line.variant_id;
        end if;
      end if;
      if line.packed_quantity>0 then
        insert into public.taazivo_inventory_movements(variant_id,order_id,reason,packs,actor_id)
        values(line.variant_id,new.id,'packed',line.packed_quantity,auth.uid());
      end if;
      if line.stock_reserved and line.packed_quantity<line.requested then
        insert into public.taazivo_inventory_movements(variant_id,order_id,reason,packs,actor_id)
        values(line.variant_id,new.id,'packing_shortage',line.packed_quantity-line.requested,auth.uid());
      end if;
    end loop;
    new.discount_paise:=least(new.subtotal_paise,new.discount_paise+credit);
  elsif old.status<>new.status and new.status='cancelled' then
    -- Phase 4 releases the full reservation. Remove any packs that were
    -- previously confirmed missing, or release unreserved stock used at packing.
    perform set_config('taazivo.movement_reason','cancelled_pack_reconciled',true);
    perform set_config('taazivo.movement_ref',new.order_number,true);
    update public.product_variants v set stock=v.stock+
      case when i.stock_reserved and pl.shortage_approved_at is not null then pl.packed_quantity-i.quantity
           when not i.stock_reserved then pl.deducted_on_completion else 0 end
    from public.taazivo_order_items i join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
    where i.order_id=new.id and i.variant_id=v.id and v.stock is not null
      and (i.stock_reserved and pl.shortage_approved_at is not null or not i.stock_reserved and pl.deducted_on_completion>0);
  elsif old.status='out_for_delivery' and new.status='delivered' then
    insert into public.taazivo_inventory_movements(variant_id,order_id,reason,packs,actor_id)
    select i.variant_id,new.id,'sold',coalesce(pl.packed_quantity,i.quantity),auth.uid()
    from public.taazivo_order_items i left join public.taazivo_packing_lines pl on pl.order_id=i.order_id and pl.variant_id=i.variant_id
    where i.order_id=new.id and coalesce(pl.packed_quantity,i.quantity)>0;
  end if;
  return new;
end; $$;
create trigger taazivo_order_finish_guard before update of status on public.taazivo_orders for each row execute function public.taazivo_finish_guard();

create function public.taazivo_save_packing(p_order uuid,p_lines jsonb,p_finish boolean)
returns void language plpgsql security definer set search_path='' as $$
declare o public.taazivo_orders%rowtype; line record; required integer;
begin
  if not public.taazivo_fulfillment_access('packing') then raise exception 'Packing access required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(184237,4);
  select * into o from public.taazivo_orders where id=p_order for update;
  if not found or o.status<>'ready_for_packing' then raise exception 'This order is not ready for packing' using errcode='22023'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines)>100 or
    exists(select 1 from jsonb_to_recordset(p_lines) l(variant_id uuid) group by variant_id having count(*)>1) then
    raise exception 'Submit each ordered pack once' using errcode='22023'; end if;
  for line in select * from jsonb_to_recordset(p_lines) l(variant_id uuid,packed_quantity integer,quality text,issue text) loop
    select quantity into required from public.taazivo_order_items where order_id=p_order and variant_id=line.variant_id;
    if not found or line.packed_quantity is null or line.packed_quantity not between 0 and required or coalesce(line.quality,'') not in ('pending','passed','rejected')
      or coalesce(length(trim(line.issue)),0)>500 or
      (line.packed_quantity<required and line.quality<>'pending' and coalesce(length(trim(line.issue)),0)=0) then
      raise exception 'Check packed quantities and provide a reason for any shortage' using errcode='22023'; end if;
    insert into public.taazivo_packing_lines(order_id,variant_id,packed_quantity,quality,issue,updated_by)
    values(p_order,line.variant_id,line.packed_quantity,line.quality,coalesce(trim(line.issue),''),auth.uid())
    on conflict(order_id,variant_id) do update set packed_quantity=excluded.packed_quantity,quality=excluded.quality,issue=excluded.issue,
      shortage_approved_at=null,shortage_approved_by=null,updated_at=now(),updated_by=auth.uid()
    where (taazivo_packing_lines.packed_quantity,taazivo_packing_lines.quality,taazivo_packing_lines.issue) is distinct from
          (excluded.packed_quantity,excluded.quality,excluded.issue);
  end loop;
  if p_finish then
    update public.taazivo_orders set status='packed',updated_at=now() where id=p_order;
    insert into public.taazivo_order_history(order_id,actor_id,from_status,to_status) values(p_order,auth.uid(),o.status,'packed');
    perform public.taazivo_refresh_batch_requirements(o.batch_id);
  end if;
end; $$;

create function public.taazivo_approve_shortage(p_order uuid,p_variant uuid,p_quantity integer,p_issue text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.taazivo_fulfillment_access('dispatch') then raise exception 'Order Manager approval required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(184237,4);
  update public.taazivo_packing_lines pl set shortage_approved_at=now(),shortage_approved_by=auth.uid()
    from public.taazivo_orders o, public.taazivo_order_items i
    where pl.order_id=p_order and pl.variant_id=p_variant and o.id=pl.order_id and o.status='ready_for_packing'
      and i.order_id=pl.order_id and i.variant_id=pl.variant_id and pl.packed_quantity<i.quantity
      and pl.packed_quantity=p_quantity and pl.issue=p_issue and pl.issue<>'' and pl.quality<>'pending';
  if not found then raise exception 'The packing issue changed. Review the checklist again.' using errcode='40001'; end if;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
  values(auth.uid(),'packing_shortage_approved','{}',jsonb_build_object('order_id',p_order,'variant_id',p_variant,'packed_quantity',p_quantity,'issue',p_issue));
end; $$;

create function public.taazivo_agent_roster()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
  if not public.taazivo_fulfillment_access('dispatch') then raise exception 'Dispatch access required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.name),'[]') into output from (
    select u.id,u.email,coalesce(nullif(u.raw_user_meta_data->>'display_name',''),split_part(u.email,'@',1),'Delivery agent') as name,
      coalesce(a.available,true) as available,coalesce(a.zone_ids,'{}') as zone_ids
    from public.taazivo_staff_roles r join auth.users u on u.id=r.user_id
    left join public.taazivo_agent_profiles a on a.user_id=u.id
    where r.role='delivery_agent' and u.email_confirmed_at is not null
  ) x;
  return output;
end; $$;

create function public.taazivo_save_agent(p_id uuid,p_email text,p_available boolean,p_zones uuid[])
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=p_id; role_name text;
begin
  if not public.taazivo_fulfillment_access('dispatch') then raise exception 'Dispatch access required' using errcode='42501'; end if;
  if p_available is null or coalesce(cardinality(p_zones),0)>150 or exists(
    select 1 from unnest(p_zones) z(id) where not exists(select 1 from public.taazivo_delivery_zones d where d.id=z.id)
  ) then raise exception 'Check agent availability and assigned zones' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(184237,4);
  if uid is null then
    if not exists(select 1 from public.taazivo_staff_roles where user_id=auth.uid() and role='super_admin') then
      raise exception 'Super Admin access required to add an agent' using errcode='42501'; end if;
    select u.id into uid from auth.users u where lower(u.email)=lower(trim(p_email)) and u.email_confirmed_at is not null limit 1;
    if uid is null then raise exception 'Use an existing email-confirmed Taazivo account' using errcode='22023'; end if;
    insert into public.taazivo_staff_roles(user_id,role) values(uid,'delivery_agent') on conflict(user_id) do nothing;
  end if;
  select role into role_name from public.taazivo_staff_roles where user_id=uid;
  if role_name is distinct from 'delivery_agent' then raise exception 'This account has a different staff role' using errcode='22023'; end if;
  insert into public.taazivo_agent_profiles(user_id,available,zone_ids)
  values(uid,p_available,coalesce(p_zones,'{}'))
  on conflict(user_id) do update set available=excluded.available,zone_ids=excluded.zone_ids,updated_at=now();
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
  values(auth.uid(),'delivery_agent_configured','{}',jsonb_build_object('agent_id',uid,'available',p_available,'zones',p_zones));
  return uid;
end; $$;

create function public.taazivo_check_agent_assignment()
returns trigger language plpgsql security definer set search_path='' as $$
declare zone uuid; a public.taazivo_agent_profiles%rowtype;
begin
  if new.agent_id is null or new.agent_id is not distinct from old.agent_id then return new; end if;
  select * into a from public.taazivo_agent_profiles where user_id=new.agent_id;
  if found then
    select zone_id into zone from public.taazivo_orders where id=new.order_id;
    if not a.available or (cardinality(a.zone_ids)>0 and not (zone=any(a.zone_ids))) then
      raise exception 'This agent is unavailable for the order zone' using errcode='22023'; end if;
  end if;
  return new;
end; $$;
create trigger taazivo_assignment_check before update of agent_id on public.taazivo_order_ops for each row execute function public.taazivo_check_agent_assignment();

create function public.taazivo_delivery_workspace(p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare is_dispatch boolean:=public.taazivo_fulfillment_access('dispatch'); output jsonb;
begin
  if not is_dispatch and not public.taazivo_fulfillment_access('agent') then raise exception 'Delivery access required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.delivery_sequence nulls last,x.order_number),'[]') into output from (
    select o.id,o.order_number,o.delivery_date,o.delivery_slot,o.status,o.payment_status,o.total_paise,z.name as zone_name,
      ops.agent_id,ops.delivery_sequence,
      (o.address_snapshot - 'kind') as address_snapshot,
      (select e.event from public.taazivo_delivery_events e where e.order_id=o.id order by e.id desc limit 1) as last_event
    from public.taazivo_orders o join public.taazivo_order_ops ops on ops.order_id=o.id join public.taazivo_delivery_zones z on z.id=o.zone_id
    where o.delivery_date=p_day and (is_dispatch or ops.agent_id=auth.uid())
      and (o.status in ('ready_for_dispatch','out_for_delivery','delivered') or (is_dispatch and o.status='packed'))
  ) x;
  return output;
end; $$;

create function public.taazivo_delivery_step(p_order uuid,p_request uuid,p_event text,p_note text,p_cash integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); office boolean:=public.taazivo_fulfillment_access('dispatch'); o public.taazivo_orders%rowtype;
  next_status text; next_day date; next_batch uuid; cutoff time; previous_event text;
begin
  if not office and not public.taazivo_fulfillment_access('agent') then raise exception 'Delivery access required' using errcode='42501'; end if;
  if p_request is null or coalesce(p_event,'') not in ('ready_for_dispatch','out_for_delivery','delivered','failed','customer_unavailable','rescheduled','cod_collected')
    or coalesce(length(trim(p_note)),0)>500 then raise exception 'Check the selected delivery action' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(184237,4);
  select orders.* into o from public.taazivo_orders orders join public.taazivo_order_ops ops on ops.order_id=orders.id
    where orders.id=p_order and (office or ops.agent_id=actor) for update of orders;
  if not found then raise exception 'This delivery is not assigned to you' using errcode='42501'; end if;
  if exists(select 1 from public.taazivo_delivery_events where request_key=p_request and order_id=p_order and actor_id=actor) then return; end if;
  next_status:=o.status;
  next_day:=o.delivery_date;
  next_batch:=o.batch_id;
  if p_event='ready_for_dispatch' then
    if not office or o.status<>'packed' then raise exception 'Only dispatch staff can release a packed order' using errcode='22023'; end if;
    perform public.taazivo_change_orders(array[p_order],'{"status":"ready_for_dispatch"}');
    return;
  elsif p_event='out_for_delivery' then
    if o.status<>'ready_for_dispatch' then raise exception 'The order is not ready for dispatch' using errcode='22023'; end if;
    next_status:='out_for_delivery';
  elsif p_event='delivered' then
    if o.status<>'out_for_delivery' then raise exception 'Start the delivery before marking it delivered' using errcode='22023'; end if;
    next_status:='delivered';
  elsif p_event in ('failed','customer_unavailable') then
    if o.status<>'out_for_delivery' or coalesce(length(trim(p_note)),0)=0 then raise exception 'Record a reason for the unsuccessful delivery' using errcode='22023'; end if;
    next_status:='ready_for_dispatch';
  elsif p_event='rescheduled' then
    select event into previous_event from public.taazivo_delivery_events where order_id=p_order order by id desc limit 1;
    if o.status not in ('ready_for_dispatch','out_for_delivery') or (not office and o.status='ready_for_dispatch' and
      coalesce(previous_event,'') not in ('failed','customer_unavailable')) or coalesce(length(trim(p_note)),0)=0 then
      raise exception 'Record a delivery issue before rescheduling' using errcode='22023'; end if;
    select order_cutoff into strict cutoff from public.taazivo_business_settings where singleton;
    next_day:=public.taazivo_next_zone_date(o.zone_id,greatest(o.delivery_date+1,public.taazivo_first_delivery_day(clock_timestamp(),cutoff)));
    if next_day is null then raise exception 'No upcoming delivery batch has space' using errcode='22023'; end if;
    insert into public.taazivo_delivery_batches(zone_id,delivery_date) values(o.zone_id,next_day)
      on conflict(zone_id,delivery_date) do update set delivery_date=excluded.delivery_date returning id into next_batch;
    next_status:='ready_for_dispatch';
  end if;
  if p_cash is not null or p_event='cod_collected' then
    if p_event not in ('delivered','cod_collected') or next_status<>'delivered' or o.payment_status<>'pending' or p_cash is distinct from o.total_paise then
      raise exception 'Record the exact pending COD total after delivery' using errcode='22023'; end if;
  end if;
  update public.taazivo_orders set status=next_status,delivery_date=next_day,batch_id=next_batch,
    delivery_slot=case when p_event='rescheduled' and not (delivery_slot=any(z.slots)) then z.slots[1] else delivery_slot end,
    payment_status=case when p_cash is not null then 'collected' else payment_status end,
    payment_collected_at=case when p_cash is not null then now() else payment_collected_at end,updated_at=now()
    from public.taazivo_delivery_zones z where taazivo_orders.id=p_order and z.id=o.zone_id;
  if next_status<>o.status then
    insert into public.taazivo_order_history(order_id,actor_id,from_status,to_status) values(p_order,actor,o.status,next_status);
  end if;
  insert into public.taazivo_delivery_events(order_id,request_key,actor_id,event,note,previous_delivery_date,delivery_date)
  values(p_order,p_request,actor,p_event,coalesce(trim(p_note),''),o.delivery_date,next_day);
  if p_cash is not null then
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
    values(actor,'delivery_cod_collected',jsonb_build_object('order_id',p_order,'payment_status',o.payment_status),jsonb_build_object('amount_paise',p_cash));
  end if;
  if next_batch<>o.batch_id then
    perform public.taazivo_refresh_batch_requirements(o.batch_id);
    perform public.taazivo_refresh_batch_requirements(next_batch);
  end if;
end; $$;

revoke all on function public.taazivo_base_unit(text),public.taazivo_pack_base(text,integer),public.taazivo_track_stock(),
  public.taazivo_guard_preorders(),public.taazivo_allocate_pending(uuid),public.taazivo_finish_guard(),public.taazivo_check_agent_assignment()
from public,anon,authenticated;
revoke all on function public.taazivo_stock_snapshot(),public.taazivo_adjust_stock(uuid,jsonb),public.taazivo_save_supplier(uuid,jsonb),
  public.taazivo_set_wastage(uuid,integer),public.taazivo_receive_purchase(uuid,uuid,uuid,date,integer,integer,integer),public.taazivo_procurement(date,uuid),
  public.taazivo_packing_workspace(date,uuid),public.taazivo_save_packing(uuid,jsonb,boolean),public.taazivo_approve_shortage(uuid,uuid,integer,text),
  public.taazivo_agent_roster(),public.taazivo_save_agent(uuid,text,boolean,uuid[]),public.taazivo_delivery_workspace(date),
  public.taazivo_delivery_step(uuid,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.taazivo_stock_snapshot(),public.taazivo_adjust_stock(uuid,jsonb),public.taazivo_save_supplier(uuid,jsonb),
  public.taazivo_set_wastage(uuid,integer),public.taazivo_receive_purchase(uuid,uuid,uuid,date,integer,integer,integer),public.taazivo_procurement(date,uuid),
  public.taazivo_packing_workspace(date,uuid),public.taazivo_save_packing(uuid,jsonb,boolean),public.taazivo_approve_shortage(uuid,uuid,integer,text),
  public.taazivo_agent_roster(),public.taazivo_save_agent(uuid,text,boolean,uuid[]),public.taazivo_delivery_workspace(date),
  public.taazivo_delivery_step(uuid,uuid,text,text,integer) to authenticated;
commit;
