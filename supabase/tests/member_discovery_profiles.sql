-- Run only in the disposable PostgreSQL migration replay harness.
begin;
set local search_path = extensions, public;
create extension if not exists pgtap with schema extensions;
select extensions.plan(24);

select extensions.ok(to_regclass('public.profile_featured_discoveries') is not null, 'featured discovery table exists');
select extensions.ok(to_regclass('public.profile_likes') is not null, 'profile likes table exists');
select extensions.ok(to_regclass('public.profile_follows') is not null, 'profile follows table exists');
select extensions.ok(to_regclass('public.profile_impressions') is not null, 'profile impressions table exists');

select extensions.ok(
  (select count(*) = 4 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname in ('profile_featured_discoveries','profile_likes','profile_follows','profile_impressions') and c.relrowsecurity),
  'all four member discovery engagement tables enforce row-level security'
);

select extensions.ok(
  has_table_privilege('anon','public.profile_featured_discoveries','SELECT')
  and has_table_privilege('authenticated','public.profile_featured_discoveries','SELECT')
  and not has_table_privilege('anon','public.profile_featured_discoveries','INSERT')
  and not has_table_privilege('authenticated','public.profile_featured_discoveries','INSERT')
  and not has_table_privilege('authenticated','public.profile_featured_discoveries','UPDATE')
  and not has_table_privilege('authenticated','public.profile_featured_discoveries','DELETE'),
  'featured discovery rows are publicly readable only through their RLS policy and writable only through the guarded RPC'
);

select extensions.ok(
  has_table_privilege('authenticated','public.profile_likes','SELECT')
  and has_table_privilege('authenticated','public.profile_likes','INSERT')
  and has_table_privilege('authenticated','public.profile_likes','DELETE')
  and not has_table_privilege('anon','public.profile_likes','SELECT')
  and not has_table_privilege('anon','public.profile_likes','INSERT')
  and not has_table_privilege('authenticated','public.profile_likes','UPDATE'),
  'profile likes allow only authenticated select, insert and delete subject to RLS'
);

select extensions.ok(
  has_table_privilege('authenticated','public.profile_follows','SELECT')
  and has_table_privilege('authenticated','public.profile_follows','INSERT')
  and has_table_privilege('authenticated','public.profile_follows','DELETE')
  and not has_table_privilege('anon','public.profile_follows','SELECT')
  and not has_table_privilege('anon','public.profile_follows','INSERT')
  and not has_table_privilege('authenticated','public.profile_follows','UPDATE'),
  'profile follows allow only authenticated select, insert and delete subject to RLS'
);

select extensions.ok(
  not has_table_privilege('anon','public.profile_impressions','SELECT')
  and not has_table_privilege('authenticated','public.profile_impressions','SELECT')
  and not has_table_privilege('anon','public.profile_impressions','INSERT')
  and not has_table_privilege('authenticated','public.profile_impressions','INSERT'),
  'impression viewer identities are never directly readable or writable'
);

select extensions.ok(
  (select prosecdef from pg_proc where oid='public.can_view_discovery_profile(uuid)'::regprocedure)
  and has_function_privilege('anon','public.can_view_discovery_profile(uuid)','EXECUTE')
  and has_function_privilege('authenticated','public.can_view_discovery_profile(uuid)','EXECUTE'),
  'the shared privacy guard is security definer and available to public profile readers'
);

select extensions.ok(
  (select prosecdef from pg_proc where oid='public.save_profile_featured_discoveries(jsonb)'::regprocedure)
  and has_function_privilege('authenticated','public.save_profile_featured_discoveries(jsonb)','EXECUTE')
  and not has_function_privilege('anon','public.save_profile_featured_discoveries(jsonb)','EXECUTE'),
  'featured selections can be saved only by authenticated members through the guarded RPC'
);

select extensions.ok(
  (select prosecdef from pg_proc where oid='public.record_profile_impression(uuid)'::regprocedure)
  and has_function_privilege('authenticated','public.record_profile_impression(uuid)','EXECUTE')
  and not has_function_privilege('anon','public.record_profile_impression(uuid)','EXECUTE'),
  'profile impressions can be recorded only by authenticated viewers'
);

select extensions.ok(
  (select prosecdef from pg_proc where oid='public.can_view_featured_discovery_media(text)'::regprocedure)
  and has_function_privilege('anon','public.can_view_featured_discovery_media(text)','EXECUTE')
  and exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname='anon_read_featured_public_post_media' and cmd='SELECT'
      and roles::text like '%anon%'
      and coalesce(qual,'') like '%can_view_featured_discovery_media%'
  )
  and pg_get_functiondef('public.can_view_featured_discovery_media(text)'::regprocedure) like '%moderation_status%'
  and pg_get_functiondef('public.can_view_featured_discovery_media(text)'::regprocedure) like '%visibility%',
  'guests can access only approved public photos deliberately featured on public member profiles'
);

select extensions.ok(
  (select prosecdef from pg_proc where oid='public.get_profile_social_summary(uuid)'::regprocedure)
  and has_function_privilege('anon','public.get_profile_social_summary(uuid)','EXECUTE')
  and has_function_privilege('authenticated','public.get_profile_social_summary(uuid)','EXECUTE'),
  'public profile readers receive aggregate counts without viewer identities'
);

select extensions.ok(
  exists(select 1 from pg_policies where schemaname='public' and tablename='profile_featured_discoveries'
    and policyname='profile_featured_discoveries_read_visible_profile' and cmd='SELECT'),
  'featured profile content is filtered by the shared visibility and safety guard'
);

select extensions.ok(
  exists(select 1 from pg_policies where schemaname='public' and tablename='profile_likes'
    and policyname='profile_likes_read_own' and cmd='SELECT')
  and exists(select 1 from pg_policies where schemaname='public' and tablename='profile_likes'
    and policyname='profile_likes_insert_visible_member' and cmd='INSERT')
  and exists(select 1 from pg_policies where schemaname='public' and tablename='profile_likes'
    and policyname='profile_likes_delete_own' and cmd='DELETE'),
  'profile likes are restricted to the acting member and visible target profiles'
);

select extensions.ok(
  exists(select 1 from pg_policies where schemaname='public' and tablename='profile_follows'
    and policyname='profile_follows_read_own' and cmd='SELECT')
  and exists(select 1 from pg_policies where schemaname='public' and tablename='profile_follows'
    and policyname='profile_follows_insert_visible_member' and cmd='INSERT')
  and exists(select 1 from pg_policies where schemaname='public' and tablename='profile_follows'
    and policyname='profile_follows_delete_own' and cmd='DELETE'),
  'profile follows are restricted to the acting member and visible target profiles'
);

select extensions.ok(
  exists(select 1 from pg_constraint where conrelid='public.profile_featured_discoveries'::regclass
    and conname='profile_featured_discoveries_profile_position_key' and contype='u'),
  'a member cannot assign more than one photo to the same featured slot'
);

select extensions.ok(
  exists(select 1 from pg_constraint where conrelid='public.profile_featured_discoveries'::regclass
    and conname='profile_featured_discoveries_profile_post_key' and contype='u'),
  'a member cannot feature the same photo more than once'
);

select extensions.ok(
  exists(select 1 from pg_constraint where conrelid='public.profile_likes'::regclass
    and conname='profile_likes_no_self_like' and contype='c'),
  'members cannot like their own profiles'
);

select extensions.ok(
  exists(select 1 from pg_constraint where conrelid='public.profile_follows'::regclass
    and conname='profile_follows_no_self_follow' and contype='c'),
  'members cannot follow their own profiles'
);

select extensions.ok(
  exists(select 1 from pg_constraint where conrelid='public.profile_impressions'::regclass
    and conname='profile_impressions_no_self_view' and contype='c'),
  'members cannot create impressions on their own profiles'
);

select extensions.ok(
  exists(select 1 from pg_constraint where conrelid='public.profile_impressions'::regclass
    and contype='p' and pg_get_constraintdef(oid) like '%profile_id, viewer_id, viewed_on%'),
  'profile impressions are deduplicated per viewer per day'
);

select extensions.ok(
  not exists(select 1 from pg_policies where schemaname='public' and tablename='profile_impressions'),
  'no direct row-level policy exposes impression identities'
);

select * from extensions.finish();
rollback;
