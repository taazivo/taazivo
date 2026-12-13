begin;

create table public.taazivo_cms_drafts (
  key text primary key check (key ~ '^[a-z][a-z0-9:-]{0,80}$'),
  content jsonb not null check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 150000),
  version integer not null check (version > 0),
  updated_at timestamptz not null default now()
);
create table public.taazivo_cms_live (
  key text primary key references public.taazivo_cms_drafts(key),
  content jsonb not null,
  version integer not null,
  published_at timestamptz not null default now()
);
create table public.taazivo_cms_revisions (
  id uuid primary key default gen_random_uuid(),
  key text not null references public.taazivo_cms_drafts(key),
  content jsonb not null,
  version integer not null,
  created_at timestamptz not null default now(),
  actor_id uuid references auth.users(id) on delete set null,
  event text not null check (event in ('save', 'publish', 'restore')),
  unique (key, version, event)
);
create index taazivo_cms_recent_revisions on public.taazivo_cms_revisions(key, created_at desc);
create table public.taazivo_cms_media (
  id uuid primary key,
  object_path text not null unique check (object_path = id::text || '.webp'),
  file_name text not null check (char_length(file_name) between 1 and 160),
  alt_text text not null default '' check (char_length(alt_text) <= 240),
  collection text not null check (collection in ('Banners','Products','Categories','Farmers','Blog','Logos','Other')),
  bytes integer not null check (bytes between 1 and 6291456),
  width integer not null check (width between 1 and 1920),
  height integer not null check (height between 1 and 1920),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.taazivo_cms_live_assets (
  key text not null references public.taazivo_cms_live(key),
  media_id uuid not null references public.taazivo_cms_media(id),
  primary key (key, media_id)
);
create index taazivo_cms_live_asset_media on public.taazivo_cms_live_assets(media_id);

create function public.taazivo_cms_editor() returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from public.taazivo_staff_roles
    where user_id=(select auth.uid()) and role in ('super_admin','website_manager'));
$$;

alter table public.taazivo_cms_drafts enable row level security;
alter table public.taazivo_cms_live enable row level security;
alter table public.taazivo_cms_revisions enable row level security;
alter table public.taazivo_cms_media enable row level security;
alter table public.taazivo_cms_live_assets enable row level security;

revoke all on public.taazivo_cms_drafts, public.taazivo_cms_live, public.taazivo_cms_revisions, public.taazivo_cms_media, public.taazivo_cms_live_assets from public, anon, authenticated;
grant select on public.taazivo_cms_live, public.taazivo_cms_live_assets, public.taazivo_cms_media to anon, authenticated;
grant select on public.taazivo_cms_drafts, public.taazivo_cms_revisions to authenticated;
grant insert (id,object_path,file_name,alt_text,collection,bytes,width,height) on public.taazivo_cms_media to authenticated;
grant update (alt_text,collection) on public.taazivo_cms_media to authenticated;

create policy cms_live_read on public.taazivo_cms_live for select to anon, authenticated using (true);
create policy cms_live_assets_read on public.taazivo_cms_live_assets for select to anon, authenticated using (true);
create policy cms_draft_read on public.taazivo_cms_drafts for select to authenticated using ((select public.taazivo_cms_editor()));
create policy cms_revision_read on public.taazivo_cms_revisions for select to authenticated using ((select public.taazivo_cms_editor()));
create policy cms_media_live_read on public.taazivo_cms_media for select to anon, authenticated using (
  exists (select 1 from public.taazivo_cms_live_assets a where a.media_id = id)
);
create policy cms_media_editor_read on public.taazivo_cms_media for select to authenticated using ((select public.taazivo_cms_editor()));
create policy cms_media_editor_insert on public.taazivo_cms_media for insert to authenticated with check ((select public.taazivo_cms_editor()));
create policy cms_media_editor_update on public.taazivo_cms_media for update to authenticated
  using ((select public.taazivo_cms_editor())) with check ((select public.taazivo_cms_editor()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('taazivo-website-media','taazivo-website-media',false,6291456,array['image/webp']);

create policy cms_storage_live_read on storage.objects for select to anon, authenticated using (
  bucket_id='taazivo-website-media' and exists (
    select 1 from public.taazivo_cms_media m join public.taazivo_cms_live_assets l on l.media_id=m.id
    where m.object_path=name
  )
);
create policy cms_storage_staff_read on storage.objects for select to authenticated using (
  bucket_id='taazivo-website-media' and (select public.taazivo_cms_editor())
);
create policy cms_storage_staff_upload on storage.objects for insert to authenticated with check (
  bucket_id='taazivo-website-media' and name ~ '^[0-9a-f-]{36}\.webp$' and (select public.taazivo_cms_editor())
);
create policy cms_storage_staff_clean_unregistered on storage.objects for delete to authenticated using (
  bucket_id='taazivo-website-media' and (select public.taazivo_cms_editor()) and
  not exists (select 1 from public.taazivo_cms_media m where m.object_path=name)
);

create function public.taazivo_cms_change(p_key text, p_version integer, p_action text, p_content jsonb, p_revision uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare current_draft public.taazivo_cms_drafts%rowtype;
  next_content jsonb; next_version integer; media uuid; raw_media jsonb; is_archived boolean;
begin
  if not public.taazivo_cms_editor() then raise exception 'Website editor access required' using errcode='42501'; end if;
  if p_key is null or p_key !~ '^[a-z][a-z0-9:-]{0,80}$'
     or p_action is null or p_action not in ('save','publish','restore') or p_version is null or p_version < 0 then
    raise exception 'Invalid CMS operation' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('taazivo-cms-' || p_key));
  select * into current_draft from public.taazivo_cms_drafts where key=p_key for update;
  if coalesce(current_draft.version,0) <> p_version then raise exception 'Draft changed' using errcode='40001'; end if;
  if p_action='restore' then
    select content into next_content from public.taazivo_cms_revisions where id=p_revision and key=p_key;
  elsif p_action='publish' then
    next_content := current_draft.content;
  else
    next_content := p_content;
  end if;
  if next_content is null or jsonb_typeof(next_content) <> 'object' or octet_length(next_content::text)>150000 then
    raise exception 'Invalid CMS content' using errcode='22023';
  end if;
  if p_action='publish' and exists (
    select 1 from public.taazivo_cms_live where key=p_key and version=p_version
  ) then return p_version; end if;

  if p_action='publish' then
    next_version := p_version;
    insert into public.taazivo_cms_live(key,content,version) values(p_key,next_content,next_version)
      on conflict(key) do update set content=excluded.content,version=excluded.version,published_at=now();
    delete from public.taazivo_cms_live_assets where key=p_key;
    for raw_media in select distinct value from jsonb_path_query(next_content, '$.**.mediaId') as x(value) order by value loop
      media := (raw_media #>> '{}')::uuid;
      select archived into is_archived from public.taazivo_cms_media where id=media for share;
      if not found or is_archived then raise exception 'Replace archived or missing media before publishing' using errcode='22023'; end if;
      insert into public.taazivo_cms_live_assets(key,media_id) values(p_key,media) on conflict do nothing;
    end loop;
  else
    next_version := p_version+1;
    insert into public.taazivo_cms_drafts(key,content,version) values(p_key,next_content,next_version)
      on conflict(key) do update set content=excluded.content,version=excluded.version,updated_at=now();
  end if;
  insert into public.taazivo_cms_revisions(key,content,version,actor_id,event)
    values(p_key,next_content,next_version,auth.uid(),p_action);
  if p_action in ('publish','restore') then
    insert into public.taazivo_admin_audit(actor_id,action,previous_value,new_value)
      values(auth.uid(),'cms_' || p_action,jsonb_build_object('version',p_version),jsonb_build_object('key',p_key,'version',next_version));
  end if;
  return next_version;
end;
$$;

create function public.taazivo_cms_archive_media(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.taazivo_cms_editor() then raise exception 'Website editor access required' using errcode='42501'; end if;
  perform 1 from public.taazivo_cms_media where id=p_id for update;
  if not found then raise exception 'Media not found' using errcode='22023'; end if;
  if exists(select 1 from public.taazivo_cms_live_assets where media_id=p_id) then
    raise exception 'Media is used on a published page' using errcode='22023';
  end if;
  update public.taazivo_cms_media set archived=true where id=p_id;
end;
$$;

revoke execute on function public.taazivo_cms_editor(), public.taazivo_cms_change(text,integer,text,jsonb,uuid), public.taazivo_cms_archive_media(uuid)
  from public,anon,authenticated;
grant execute on function public.taazivo_cms_editor(), public.taazivo_cms_change(text,integer,text,jsonb,uuid), public.taazivo_cms_archive_media(uuid)
  to authenticated;

commit;
