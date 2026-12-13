begin;

insert into auth.users(id,email,email_confirmed_at) values
  ('90000000-0000-0000-0000-000000000001','cms-editor@example.test',now()),
  ('90000000-0000-0000-0000-000000000002','cms-visitor@example.test',now());
insert into public.taazivo_staff_roles(user_id,role) values ('90000000-0000-0000-0000-000000000001','website_manager');

set local role authenticated;
select set_config('request.jwt.claim.sub','90000000-0000-0000-0000-000000000001',true);
insert into storage.objects(bucket_id,name) values
  ('taazivo-website-media','90000000-0000-0000-0000-000000000101.webp'),
  ('taazivo-website-media','90000000-0000-0000-0000-000000000102.webp');
insert into public.taazivo_cms_media(id,object_path,file_name,collection,bytes,width,height)
  values ('90000000-0000-0000-0000-000000000101','90000000-0000-0000-0000-000000000101.webp','test.webp','Banners',500,120,60);
select public.taazivo_cms_change('home',0,'save',
  '{"hero":{"heading":"First Draft","desktop":{"mediaId":"90000000-0000-0000-0000-000000000101"}}}',null);

set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
  if exists (select 1 from public.taazivo_cms_live) then raise exception 'Draft became public'; end if;
  if exists (select 1 from public.taazivo_cms_media) then raise exception 'Draft media metadata became public'; end if;
  if exists (select 1 from storage.objects where bucket_id='taazivo-website-media') then raise exception 'Draft media became public'; end if;
  begin
    perform 1 from public.taazivo_cms_drafts;
    raise exception 'An anonymous user can read drafts';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','90000000-0000-0000-0000-000000000002',true);
do $$ begin
  if exists (select 1 from public.taazivo_cms_drafts) then raise exception 'Customer can see drafts'; end if;
  begin
    perform public.taazivo_cms_change('home',1,'publish',null,null);
    raise exception 'Customer can publish drafts';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','90000000-0000-0000-0000-000000000001',true);
select public.taazivo_cms_change('home',1,'publish',null,null);
do $$ begin
  begin
    perform public.taazivo_cms_archive_media('90000000-0000-0000-0000-000000000101');
    raise exception 'Published media can be archived';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.taazivo_cms_change('home',0,'save','{}',null);
    raise exception 'A stale session could overwrite the draft';
  exception when serialization_failure then null;
  end;
end $$;

select public.taazivo_cms_change('home',1,'save','{"hero":{"heading":"Second Draft"}}',null);
select public.taazivo_cms_change('home',2,'restore',null,
  (select id from public.taazivo_cms_revisions where key='home' and version=1 and event='save'));
do $$ begin
  if not exists (select 1 from public.taazivo_cms_drafts where key='home' and version=3 and content #>> '{hero,heading}'='First Draft') then
    raise exception 'Restore did not create a new draft';
  end if;
end $$;

set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
  if not exists (select 1 from public.taazivo_cms_live where key='home' and version=1 and content #>> '{hero,heading}'='First Draft') then
    raise exception 'Saved or restored draft changed the public version';
  end if;
  if (select count(*) from storage.objects where bucket_id='taazivo-website-media') <> 1 then
    raise exception 'Exactly the referenced asset should be public';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','90000000-0000-0000-0000-000000000001',true);
select public.taazivo_cms_change('home',3,'save',
  '{"hero":{"desktop":{"mediaId":"90000000-0000-0000-0000-000000000102"}}}',null);
do $$ begin
  begin
    perform public.taazivo_cms_change('home',4,'publish',null,null);
    raise exception 'Publish accepted a missing asset';
  exception when invalid_parameter_value then null;
  end;
  if not exists (select 1 from public.taazivo_cms_live where key='home' and version=1) then raise exception 'Failed publish updated live state'; end if;
end $$;

rollback;
