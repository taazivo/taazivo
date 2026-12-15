create table public.taazivo_checkout_sessions (
  id uuid primary key,
  customer_id uuid not null references auth.users(id),
  request_key uuid not null,
  address_snapshot jsonb not null,
  zone_id uuid not null references public.taazivo_delivery_zones(id),
  zone_name text not null,
  delivery_date date not null,
  delivery_slot text not null,
  items jsonb not null,
  subtotal_paise integer not null check (subtotal_paise > 0),
  delivery_fee_paise integer not null check (delivery_fee_paise >= 0),
  total_paise integer not null check (total_paise > 0),
  merchant_id text not null,
  merchant_name text not null,
  app_enabled boolean not null,
  qr_enabled boolean not null,
  expires_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','paid_claimed','completed','abandoned','expired')),
  customer_utr text not null default '' check (length(customer_utr) <= 100),
  claimed_paid_at timestamptz,
  order_id uuid references public.taazivo_orders(id),
  bank_reference text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, request_key)
);

create index taazivo_checkout_sessions_status_idx on public.taazivo_checkout_sessions(status, created_at desc);
create index taazivo_checkout_sessions_customer_idx on public.taazivo_checkout_sessions(customer_id, created_at desc);
alter table public.taazivo_checkout_sessions enable row level security;
revoke all on public.taazivo_checkout_sessions from public, anon, authenticated;

create or replace function public.taazivo_start_checkout_session(
  p_address uuid,
  p_lines jsonb,
  p_slot text,
  p_request uuid,
  p_expected jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  existing uuid;
  merchant public.taazivo_upi_settings;
  quote jsonb;
  deadline timestamptz;
  session_id uuid;
begin
  if actor is null then raise exception 'Sign in to place an order' using errcode = '42501'; end if;
  if p_request is null or coalesce(length(p_slot), 0) not between 1 and 80 then
    raise exception 'Select a delivery slot' using errcode = '22023';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then
    raise exception 'Your basket is empty or too large' using errcode = '22023';
  end if;

  select id into existing from public.taazivo_checkout_sessions where customer_id = actor and request_key = p_request;
  if existing is not null then return existing; end if;

  select * into merchant from public.taazivo_upi_settings where singleton and (app_enabled or qr_enabled);
  if not found then raise exception 'Online payment is temporarily unavailable' using errcode = '22023'; end if;

  quote := public.taazivo_checkout_quote(p_address, p_lines);
  if quote is distinct from p_expected then
    raise exception 'Prices or delivery details changed. Review the updated checkout.' using errcode = '40001';
  end if;
  if not (quote->'slots' ? p_slot) then
    raise exception 'Select an available delivery slot' using errcode = '22023';
  end if;

  select (((quote->>'delivery_date')::date - 1) + order_cutoff) at time zone 'Asia/Kolkata'
    into strict deadline from public.taazivo_business_settings where singleton;
  if deadline <= clock_timestamp() then
    raise exception 'The verification deadline has passed. Review a new delivery slot.' using errcode = '40001';
  end if;

  session_id := gen_random_uuid();
  insert into public.taazivo_checkout_sessions(
    id, customer_id, request_key, address_snapshot, zone_id, zone_name, delivery_date, delivery_slot,
    items, subtotal_paise, delivery_fee_paise, total_paise,
    merchant_id, merchant_name, app_enabled, qr_enabled, expires_at
  )
  values (
    session_id, actor, p_request, quote->'address_snapshot', (quote->>'zone_id')::uuid, quote->>'zone_name',
    (quote->>'delivery_date')::date, p_slot, quote->'items',
    (quote->>'subtotal_paise')::integer, (quote->>'delivery_fee_paise')::integer, (quote->>'total_paise')::integer,
    merchant.merchant_id, merchant.merchant_name, merchant.app_enabled, merchant.qr_enabled, deadline
  );
  return session_id;
end;
$$;

create or replace function public.taazivo_checkout_session_view(p_session uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id,
    'status', case when s.status in ('pending','paid_claimed') and s.expires_at <= now() then 'expired' else s.status end,
    'payable', s.status in ('pending','paid_claimed') and s.expires_at > now(),
    'merchant_id', s.merchant_id,
    'merchant_name', s.merchant_name,
    'app_enabled', s.app_enabled,
    'qr_enabled', s.qr_enabled,
    'expires_at', s.expires_at,
    'delivery_date', s.delivery_date,
    'delivery_slot', s.delivery_slot,
    'zone_name', s.zone_name,
    'address_snapshot', s.address_snapshot,
    'items', s.items,
    'subtotal_paise', s.subtotal_paise,
    'delivery_fee_paise', s.delivery_fee_paise,
    'total_paise', s.total_paise,
    'customer_utr', s.customer_utr,
    'claimed_paid_at', s.claimed_paid_at,
    'order_id', s.order_id
  )
  from public.taazivo_checkout_sessions s
  where s.id = p_session and (s.customer_id = auth.uid() or public.taazivo_phase6_access('finance'));
$$;

create or replace function public.taazivo_mark_checkout_paid(p_session uuid, p_utr text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  clean_utr text := btrim(coalesce(p_utr, ''));
  s public.taazivo_checkout_sessions;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if length(clean_utr) > 100 then raise exception 'Enter a valid UPI reference' using errcode = '22023'; end if;
  select * into s from public.taazivo_checkout_sessions where id = p_session and customer_id = auth.uid() for update;
  if not found then raise exception 'Checkout session not found' using errcode = '42501'; end if;
  if s.status = 'completed' then return; end if;
  if s.expires_at <= clock_timestamp() then raise exception 'This payment window has expired' using errcode = '22023'; end if;
  update public.taazivo_checkout_sessions
    set status = 'paid_claimed',
        customer_utr = case when clean_utr <> '' then clean_utr else customer_utr end,
        claimed_paid_at = coalesce(claimed_paid_at, now()),
        updated_at = now()
    where id = p_session;
end;
$$;

create or replace function public.taazivo_pending_checkouts()
returns table(
  session_id uuid,
  customer_name text,
  customer_phone text,
  delivery_date date,
  total_paise integer,
  expires_at timestamptz,
  status text,
  customer_utr text,
  claimed_paid_at timestamptz,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select
    s.id,
    coalesce(s.address_snapshot->>'full_name', 'Customer'),
    coalesce(s.address_snapshot->>'phone', ''),
    s.delivery_date,
    s.total_paise,
    s.expires_at,
    case when s.status in ('pending','paid_claimed') and s.expires_at <= now() then 'expired' else s.status end,
    s.customer_utr,
    s.claimed_paid_at,
    s.created_at
  from public.taazivo_checkout_sessions s
  where public.taazivo_phase6_access('finance')
    and s.status in ('pending', 'paid_claimed', 'expired')
    and s.created_at > now() - interval '30 days'
  order by (s.status = 'paid_claimed') desc, (s.expires_at > now()) desc, s.created_at desc
  limit 100;
$$;

create or replace function public.taazivo_verify_checkout_session(
  p_session uuid,
  p_amount integer,
  p_reference text,
  p_late boolean default false
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.taazivo_checkout_sessions;
  batch uuid;
  saved uuid;
  lock_ids uuid[];
begin
  p_late := coalesce(p_late, false);
  if not public.taazivo_phase6_access('finance') then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if coalesce(btrim(p_reference), '') !~ '^[A-Za-z0-9-]{8,100}$' then
    raise exception 'Enter the verified bank reference' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(184237, 4);
  select * into s from public.taazivo_checkout_sessions where id = p_session for update;
  if not found then raise exception 'Checkout session not found' using errcode = '22023'; end if;
  if s.status = 'completed' and s.order_id is not null then
    return s.order_id;
  end if;
  if p_amount is distinct from s.total_paise then
    raise exception 'Amount must match the full checkout total' using errcode = '22023';
  end if;
  if not p_late and s.expires_at <= clock_timestamp() then
    raise exception 'The payment window has expired. Mark as late payment if refunding.' using errcode = '22023';
  end if;

  if p_late then
    update public.taazivo_checkout_sessions
      set status = 'expired', bank_reference = btrim(p_reference), verified_at = now(), updated_at = now()
      where id = s.id;
    insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
      values (auth.uid(), 'late_checkout_recorded', '{}', jsonb_build_object('session_id', s.id, 'amount_paise', s.total_paise, 'reference', btrim(p_reference)));
    return null;
  end if;

  select array_agg((r->>'variant_id')::uuid) into lock_ids from jsonb_array_elements(s.items) r;
  perform 1 from public.product_variants where id = any(lock_ids) order by id for update;

  insert into public.taazivo_delivery_batches(zone_id, delivery_date)
    values (s.zone_id, s.delivery_date)
    on conflict (zone_id, delivery_date) do update set delivery_date = excluded.delivery_date
    returning id into batch;

  insert into public.taazivo_orders(
    customer_id, request_key, address_snapshot, zone_id, batch_id,
    delivery_date, delivery_slot, subtotal_paise, delivery_fee_paise,
    payment_method, status, payment_status, settled_method, payment_collected_at
  )
  values (
    s.customer_id, s.request_key, s.address_snapshot, s.zone_id, batch,
    s.delivery_date, s.delivery_slot, s.subtotal_paise, s.delivery_fee_paise,
    'upi', 'confirmed', 'collected', 'upi', now()
  )
  returning id into saved;

  insert into public.taazivo_order_items(order_id, variant_id, product_slug, product_name, pack_label, unit, pack_size, quantity, price_paise, stock_reserved)
  select saved, r.* from jsonb_to_recordset(s.items)
    r(variant_id uuid, product_slug text, product_name text, pack_label text, unit text, pack_size integer, quantity integer, price_paise integer, stock_reserved boolean);

  update public.product_variants v set stock = greatest(0, v.stock - i.quantity)
    from public.taazivo_order_items i where i.order_id = saved and i.variant_id = v.id and i.stock_reserved and v.stock is not null;

  insert into public.taazivo_order_ops(order_id) values (saved);
  insert into public.taazivo_order_history(order_id, actor_id, from_status, to_status) values (saved, auth.uid(), null, 'confirmed');
  insert into public.taazivo_payment_entries(order_id, kind, method, amount_paise, reference, note, actor_id, request_key)
    values (saved, 'receipt', 'upi', s.total_paise, btrim(p_reference), 'Verified against bank transaction', auth.uid(), s.id);
  perform public.taazivo_refresh_batch_requirements(batch);

  update public.taazivo_checkout_sessions
    set status = 'completed', order_id = saved, bank_reference = btrim(p_reference), verified_at = now(), updated_at = now()
    where id = s.id;

  insert into public.taazivo_admin_audit(actor_id, action, previous_value, new_value)
    values (auth.uid(), 'checkout_payment_verified', '{}', jsonb_build_object('session_id', s.id, 'order_id', saved, 'amount_paise', s.total_paise));

  return saved;
end;
$$;

create or replace function public.taazivo_abandoned_checkouts(p_limit integer default 100)
returns table(
  session_id uuid,
  customer_name text,
  customer_phone text,
  zone_name text,
  delivery_date date,
  delivery_slot text,
  items jsonb,
  total_paise integer,
  status text,
  customer_utr text,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select
    s.id,
    coalesce(s.address_snapshot->>'full_name', 'Customer'),
    coalesce(s.address_snapshot->>'phone', ''),
    s.zone_name,
    s.delivery_date,
    s.delivery_slot,
    s.items,
    s.total_paise,
    case when s.status in ('pending','paid_claimed') and s.expires_at <= now() then 'expired' else s.status end,
    s.customer_utr,
    s.created_at
  from public.taazivo_checkout_sessions s
  where public.taazivo_can_manage_orders()
    and s.status <> 'completed'
  order by s.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 250);
$$;

revoke all on function public.taazivo_start_checkout_session(uuid, jsonb, text, uuid, jsonb),
  public.taazivo_checkout_session_view(uuid),
  public.taazivo_mark_checkout_paid(uuid, text),
  public.taazivo_pending_checkouts(),
  public.taazivo_verify_checkout_session(uuid, integer, text, boolean),
  public.taazivo_abandoned_checkouts(integer) from public, anon;
grant execute on function public.taazivo_start_checkout_session(uuid, jsonb, text, uuid, jsonb),
  public.taazivo_checkout_session_view(uuid),
  public.taazivo_mark_checkout_paid(uuid, text),
  public.taazivo_pending_checkouts(),
  public.taazivo_verify_checkout_session(uuid, integer, text, boolean),
  public.taazivo_abandoned_checkouts(integer) to authenticated;

notify pgrst, 'reload schema';
