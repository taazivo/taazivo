begin;

create index taazivo_product_retention_idx on public.products(archived_at,id)
  where archived_at is not null and not is_active and not is_demo;

-- Preserve operational history, including stock movements (which would otherwise
-- cascade) and payment sessions whose pack references are stored in JSON.
create function public.taazivo_archive_protected(p_product uuid)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select from public.product_variants v where v.product_id=p_product and (
      exists (select from public.taazivo_order_items where variant_id=v.id)
      or exists (select from public.taazivo_batch_requirements where variant_id=v.id)
      or exists (select from public.taazivo_purchase_receipts where variant_id=v.id)
      or exists (select from public.taazivo_sale_costs where variant_id=v.id)
      or exists (select from public.taazivo_inventory_movements where variant_id=v.id)
      or exists (select from public.taazivo_checkout_sessions s
        where s.verified_at is null and (s.status='paid_claimed' or (s.status='pending' and s.expires_at>now()))
          and s.items @> jsonb_build_array(jsonb_build_object('variant_id',v.id)))
    )
  );
$$;
revoke all on function public.taazivo_archive_protected(uuid) from public,anon,authenticated,service_role;

create function public.taazivo_product_archive()
returns table(product_id uuid,delete_after timestamptz,protected boolean)
language sql stable security definer set search_path='' as $$
  select p.id,p.archived_at+interval '720 hours',public.taazivo_archive_protected(p.id)
  from public.products p
  where (select public.taazivo_can_manage_catalog()) and p.archived_at is not null
    and not p.is_active and not p.is_demo;
$$;
revoke all on function public.taazivo_product_archive() from public,anon,authenticated,service_role;
grant execute on function public.taazivo_product_archive() to authenticated;

-- Only the two entry points below can invoke this helper. Match the exact
-- archive timestamp so an old selection cannot delete a restored/rearchived row.
create function public.taazivo_remove_archived_product(p_id uuid,p_archived_at timestamptz,p_automatic boolean)
returns boolean language plpgsql set search_path='' as $$
declare
  target record;
  packs text[];
begin
  select id,slug,archived_at into target from public.products
    where id=p_id and archived_at=p_archived_at and not is_demo and not is_active
      and (not p_automatic or archived_at<=now()-interval '720 hours')
    for update;
  if not found then return false; end if;
  packs:=array(select id::text from public.product_variants where product_id=p_id order by id for update);
  if public.taazivo_archive_protected(p_id) then return false; end if;

  -- Remove only these packs from shared drafts and invalidate stale editors.
  update public.taazivo_price_drafts d set version=d.version+1,updated_at=now(),
    entries=coalesce((select jsonb_agg(e.item order by e.pos)
      from jsonb_array_elements(d.entries) with ordinality e(item,pos)
      where (lower(e.item->>'variant_id')=any(packs)) is not true),'[]'::jsonb)
    where exists (select from jsonb_array_elements(d.entries) e where lower(e->>'variant_id')=any(packs));

  delete from public.products where id=p_id;
  insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
    values(case when not p_automatic then auth.uid() end,'product_permanently_deleted',
      to_jsonb(target),jsonb_build_object('automatic',p_automatic));
  return true;
end;
$$;
revoke all on function public.taazivo_remove_archived_product(uuid,timestamptz,boolean) from public,anon,authenticated,service_role;

create function public.taazivo_delete_archived_products(p_selection jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
  item record;
begin
  if not exists (select from public.taazivo_staff_roles where user_id=auth.uid() and role='super_admin') then
    raise exception 'Super Admin access required' using errcode='42501';
  end if;
  if jsonb_typeof(p_selection) is distinct from 'array' or jsonb_array_length(p_selection) not between 1 and 250 then
    raise exception 'Select between 1 and 250 archived products.' using errcode='22023';
  end if;
  for item in select * from jsonb_to_recordset(p_selection) as s(id uuid,archived_at timestamptz) order by id loop
    if not public.taazivo_remove_archived_product(item.id,item.archived_at,false) then
      raise exception 'A selected product changed or is protected. Nothing was deleted. Refresh and check the selection.' using errcode='22023';
    end if;
  end loop;
  return jsonb_array_length(p_selection);
end;
$$;
revoke all on function public.taazivo_delete_archived_products(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.taazivo_delete_archived_products(jsonb) to authenticated;

-- Run as the scheduling database owner only. Protected rows do not consume
-- the batch limit. Any temporarily locked rows are retried on the next run.
create function public.taazivo_expire_products()
returns integer language plpgsql set search_path='' as $$
declare
  item record;
  removed integer:=0;
begin
  for item in select id,archived_at from public.products
    where not is_demo and not is_active and archived_at<=now()-interval '720 hours'
      and not public.taazivo_archive_protected(id)
    order by archived_at,id limit 250 for update skip locked
  loop
    if public.taazivo_remove_archived_product(item.id,item.archived_at,true) then
      removed:=removed+1;
    end if;
  end loop;
  return removed;
end;
$$;
revoke all on function public.taazivo_expire_products() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
