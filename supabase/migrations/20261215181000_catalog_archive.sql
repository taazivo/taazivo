begin;
-- Existing inactive products stay hidden. An archive is always inactive.
alter table public.products add column archived_at timestamptz,
  add constraint taazivo_archive_hidden check (archived_at is null or not is_active);

create function public.taazivo_product_status(p_ids jsonb,p_status text)
returns integer language plpgsql security definer set search_path='' as $$
declare
  product record;
  changed integer:=0;
  archived timestamptz;
begin
  if public.taazivo_can_manage_catalog() is not true then
    raise exception 'Catalog access required' using errcode='42501';
  end if;
  if p_status is null or p_status not in ('active','draft','archived') or jsonb_typeof(p_ids) is distinct from 'array' then
    raise exception 'Select a product status' using errcode='22023';
  end if;
  if jsonb_array_length(p_ids) not between 1 and 250 then
    raise exception 'Choose between 1 and 250 products' using errcode='22023';
  end if;
  for product in
    select id,is_active,archived_at from public.products
    where id in (select value::uuid from jsonb_array_elements_text(p_ids)) and not is_demo
    order by id for update
  loop
    archived:=case when p_status='archived' then coalesce(product.archived_at,now()) end;
    update public.products set is_active=(p_status='active'),archived_at=archived,updated_at=now()
      where id=product.id;
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
      values(auth.uid(),'product_status_changed',to_jsonb(product),jsonb_build_object('id',product.id,'status',p_status));
    changed:=changed+1;
  end loop;
  if changed<>jsonb_array_length(p_ids) then
    raise exception 'A selected product is unavailable or duplicated' using errcode='22023';
  end if;
  return changed;
end; $$;
revoke all on function public.taazivo_product_status(jsonb,text) from public,anon,authenticated;
grant execute on function public.taazivo_product_status(jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
