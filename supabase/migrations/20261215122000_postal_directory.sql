begin;
create table public.taazivo_postal_areas (
 pin text not null check(pin ~ '^[1-9][0-9]{5}$'),
 office text not null check(length(office) between 1 and 100),
 district text not null, state text not null,
 primary key(pin,office,district,state)
);
alter table public.taazivo_postal_areas enable row level security;
revoke all on public.taazivo_postal_areas from public, anon, authenticated;
grant select on public.taazivo_postal_areas to authenticated;
create policy postal_staff on public.taazivo_postal_areas for select to authenticated
 using ((select public.taazivo_can_manage_orders()));

grant select,insert,update on public.taazivo_postal_areas to service_role;
notify pgrst, 'reload schema';
commit;
