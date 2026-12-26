-- Run in the isolated PostgreSQL test harness, never against production.
begin;
set local search_path = extensions, public;

create extension if not exists pgtap with schema extensions;
select extensions.plan(11);

select extensions.ok(
  not has_table_privilege('anon', 'public.user_blocks', 'SELECT'),
  'anonymous users cannot read member block records'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.user_blocks', 'INSERT'),
  'anonymous users cannot create member blocks'
);
select extensions.ok(
  has_table_privilege('authenticated', 'public.user_blocks', 'SELECT'),
  'members can read their own block records subject to RLS'
);
select extensions.ok(
  has_table_privilege('authenticated', 'public.user_blocks', 'INSERT'),
  'members can create block records subject to RLS'
);
select extensions.ok(
  has_table_privilege('authenticated', 'public.user_blocks', 'DELETE'),
  'members can remove their own block records subject to RLS'
);
select extensions.ok(
  not has_table_privilege('authenticated', 'public.user_blocks', 'UPDATE'),
  'members cannot update block ownership or targets'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.reports', 'SELECT')
  and not has_table_privilege('anon', 'public.reports', 'INSERT'),
  'anonymous users cannot read or submit reports'
);
select extensions.ok(
  not has_table_privilege('authenticated', 'public.reports', 'SELECT')
  and not has_table_privilege('authenticated', 'public.reports', 'INSERT')
  and not has_table_privilege('authenticated', 'public.reports', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.reports', 'DELETE'),
  'members use the privacy-limited status RPC and secure endpoint instead of direct report table access'
);
select extensions.ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'authenticated_read_visible_post_media'
      and cmd = 'SELECT'
      and coalesce(qual, '') like '%moderation_status%'
      and coalesce(qual, '') like '%visibility%'
      and coalesce(qual, '') like '%group_members%'
      and coalesce(qual, '') like '%connections%'
  ),
  'post-media read policy requires moderation and audience visibility checks'
);

select extensions.ok(
  has_column_privilege('anon', 'public.post_media', 'object_path', 'SELECT')
  and exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'post_media'
      and policyname = 'anon_read_featured_discovery_media'
      and cmd = 'SELECT'
      and roles::text like '%anon%'
      and coalesce(qual, '') like '%post-media%'
      and coalesce(qual, '') like '%media_type%'
      and coalesce(qual, '') like '%can_view_featured_discovery_media%'
  ),
  'guests can read only approved public images attached to deliberately featured discoveries'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.post_media', 'SELECT')
  and not has_table_privilege('anon', 'public.post_media', 'INSERT')
  and not has_table_privilege('anon', 'public.post_media', 'UPDATE')
  and not has_table_privilege('anon', 'public.post_media', 'DELETE')
  and has_column_privilege('anon', 'public.post_media', 'post_id', 'SELECT')
  and has_column_privilege('anon', 'public.post_media', 'object_path', 'SELECT')
  and has_column_privilege('anon', 'public.post_media', 'sort_order', 'SELECT')
  and has_column_privilege('anon', 'public.post_media', 'created_at', 'SELECT')
  and has_column_privilege('anon', 'public.post_media', 'media_type', 'SELECT')
  and has_column_privilege('anon', 'public.post_media', 'bucket_id', 'SELECT')
  and not has_column_privilege('anon', 'public.post_media', 'uploader_id', 'SELECT')
  and not has_column_privilege('anon', 'public.post_media', 'alt_text', 'SELECT'),
  'guest media metadata access is column-limited and read-only'
);

select * from extensions.finish();
rollback;
