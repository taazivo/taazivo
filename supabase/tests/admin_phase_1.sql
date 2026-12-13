-- Run on a disposable database after applying both migrations.
begin;
insert into auth.users (id, email, email_confirmed_at) values
  ('73000000-0000-4000-8000-000000000001', 'phase1-admin@example.test', now()),
  ('73000000-0000-4000-8000-000000000002', 'phase1-customer@example.test', now()),
  ('73000000-0000-4000-8000-000000000003', 'phase1-product@example.test', now()),
  ('73000000-0000-4000-8000-000000000004', 'phase1-agent@example.test', now());
insert into public.taazivo_staff_roles(user_id,role) values
  ('73000000-0000-4000-8000-000000000001','super_admin'),
  ('73000000-0000-4000-8000-000000000003','product_manager'),
  ('73000000-0000-4000-8000-000000000004','delivery_agent');

set local role anon;
do $$ begin
  begin
    perform 1 from public.taazivo_business_settings;
    raise exception 'anonymous settings access was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.taazivo_catalog_overview();
    raise exception 'anonymous catalog RPC access was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000002',true);
do $$ begin
  if exists(select 1 from public.taazivo_staff_roles) then raise exception 'customer can read staff identities'; end if;
  if exists(select 1 from public.taazivo_business_settings) then raise exception 'customer can read settings'; end if;
  begin
    perform public.taazivo_catalog_overview();
    raise exception 'customer can read admin catalog summary';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.taazivo_update_cutoff('21:15',1);
    raise exception 'customer can change cutoff';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000003',true);
do $$ begin
  if (select count(*) from public.taazivo_staff_roles) <> 1 then raise exception 'staff role is not limited to self'; end if;
  if (public.taazivo_catalog_overview()->>'active_products') is null then raise exception 'catalog data is missing'; end if;
  if exists(select 1 from public.taazivo_admin_audit) then raise exception 'non-admin can read cutoff history'; end if;
  begin
    perform public.taazivo_update_cutoff('21:15',1);
    raise exception 'product manager can change cutoff';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000004',true);
do $$ begin
  begin
    perform public.taazivo_catalog_overview();
    raise exception 'delivery agent can read admin catalog summary';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000001',true);
do $$
declare v integer; original time;
begin
  select version, order_cutoff into v, original from public.taazivo_business_settings;
  begin
    perform public.taazivo_update_cutoff('24:00',v);
    raise exception '24:00 cutoff was allowed';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.taazivo_business_settings set order_cutoff = '19:30';
    raise exception 'direct mutation bypassed auditing';
  exception when insufficient_privilege then null;
  end;
  perform public.taazivo_update_cutoff((case when original = '21:15' then '21:16' else '21:15' end)::time,v);
  if (select version from public.taazivo_business_settings) <> v+1 then raise exception 'settings version did not advance'; end if;
  if not exists(select 1 from public.taazivo_admin_audit where actor_id = '73000000-0000-4000-8000-000000000001' and action='order_cutoff_updated') then
    raise exception 'audit event missing';
  end if;
  begin
    perform public.taazivo_update_cutoff('20:00',v);
    raise exception 'stale setting update was allowed';
  exception when serialization_failure then null;
  end;
end $$;

rollback;
