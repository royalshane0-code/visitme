-- Run in the isolated PostgreSQL test harness, never against production.
begin;
set local search_path = extensions, public;

create extension if not exists pgtap with schema extensions;
select extensions.plan(14);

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

select extensions.ok(
  not has_table_privilege('anon', 'public.profiles', 'SELECT')
  and has_column_privilege('anon', 'public.profiles', 'id', 'SELECT')
  and has_column_privilege('anon', 'public.profiles', 'display_name', 'SELECT')
  and has_column_privilege('anon', 'public.profiles', 'username', 'SELECT')
  and has_column_privilege('anon', 'public.profiles', 'bio', 'SELECT')
  and has_column_privilege('anon', 'public.profiles', 'avatar_path', 'SELECT')
  and has_column_privilege('anon', 'public.profiles', 'city', 'SELECT')
  and has_column_privilege('anon', 'public.profiles', 'country_code', 'SELECT')
  and has_column_privilege('anon', 'public.profiles', 'is_discoverable', 'SELECT')
  and has_column_privilege('anon', 'public.profiles', 'profile_visibility', 'SELECT')
  and not has_column_privilege('anon', 'public.profiles', 'cover_path', 'SELECT')
  and not has_table_privilege('anon', 'public.profiles', 'INSERT')
  and not has_table_privilege('anon', 'public.profiles', 'UPDATE')
  and not has_table_privilege('anon', 'public.profiles', 'DELETE')
  and exists (
    select 1 from pg_policies where schemaname='public' and tablename='profiles'
      and policyname='anon_read_public_discovery_profiles' and cmd='SELECT'
      and coalesce(qual,'') like '%can_view_discovery_profile%'
  ),
  'guests can read only the approved public profile fields for discoverable members'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.member_places', 'SELECT')
  and has_column_privilege('anon', 'public.member_places', 'id', 'SELECT')
  and has_column_privilege('anon', 'public.member_places', 'user_id', 'SELECT')
  and has_column_privilege('anon', 'public.member_places', 'place_name', 'SELECT')
  and has_column_privilege('anon', 'public.member_places', 'location_label', 'SELECT')
  and has_column_privilege('anon', 'public.member_places', 'kind', 'SELECT')
  and has_column_privilege('anon', 'public.member_places', 'category', 'SELECT')
  and has_column_privilege('anon', 'public.member_places', 'description', 'SELECT')
  and has_column_privilege('anon', 'public.member_places', 'visibility', 'SELECT')
  and has_column_privilege('anon', 'public.member_places', 'created_at', 'SELECT')
  and not has_column_privilege('anon', 'public.member_places', 'place_id', 'SELECT')
  and not has_column_privilege('anon', 'public.member_places', 'updated_at', 'SELECT')
  and not has_table_privilege('anon', 'public.member_places', 'INSERT')
  and not has_table_privilege('anon', 'public.member_places', 'UPDATE')
  and not has_table_privilege('anon', 'public.member_places', 'DELETE')
  and exists (
    select 1 from pg_policies where schemaname='public' and tablename='member_places'
      and policyname='anon_read_public_discovery_places' and cmd='SELECT'
      and coalesce(qual,'') like '%visibility%'
      and coalesce(qual,'') like '%can_view_discovery_profile%'
  ),
  'guests can read only public discovery places belonging to public discoverable profiles'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.profile_interests', 'SELECT')
  and has_column_privilege('anon', 'public.profile_interests', 'profile_id', 'SELECT')
  and has_column_privilege('anon', 'public.profile_interests', 'interest_id', 'SELECT')
  and has_column_privilege('anon', 'public.profile_interests', 'created_at', 'SELECT')
  and not has_column_privilege('anon', 'public.profile_interests', 'profile_id', 'INSERT')
  and not has_table_privilege('anon', 'public.profile_interests', 'UPDATE')
  and not has_table_privilege('anon', 'public.profile_interests', 'DELETE')
  and not has_table_privilege('anon', 'public.interests', 'SELECT')
  and not has_table_privilege('anon', 'public.interests', 'INSERT')
  and not has_table_privilege('anon', 'public.interests', 'UPDATE')
  and not has_table_privilege('anon', 'public.interests', 'DELETE')
  and has_column_privilege('anon', 'public.interests', 'id', 'SELECT')
  and has_column_privilege('anon', 'public.interests', 'name', 'SELECT')
  and has_column_privilege('anon', 'public.interests', 'category', 'SELECT')
  and not has_column_privilege('anon', 'public.interests', 'slug', 'SELECT')
  and exists (
    select 1 from pg_policies where schemaname='public' and tablename='profile_interests'
      and policyname='anon_read_public_discovery_interests' and cmd='SELECT'
      and coalesce(qual,'') like '%can_view_discovery_profile%'
  )
  and exists (
    select 1 from pg_policies where schemaname='public' and tablename='interests'
      and policyname='anon_read_interest_catalogue' and cmd='SELECT'
  ),
  'guests can read public profile interests and only the public interest catalogue fields'
);

select * from extensions.finish();
rollback;
