-- VISITME: member discovery profiles, featured public moments and safe profile engagement.
create table if not exists public.profile_featured_discoveries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  member_place_id uuid not null references public.member_places(id) on delete cascade,
  position smallint not null check (position between 1 and 4),
  created_at timestamptz not null default now(),
  constraint profile_featured_discoveries_profile_position_key unique (profile_id, position),
  constraint profile_featured_discoveries_profile_post_key unique (profile_id, post_id)
);

create index if not exists profile_featured_discoveries_profile_idx
  on public.profile_featured_discoveries (profile_id, position);

create or replace function public.can_view_discovery_profile(_profile_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $visitme$
declare _viewer uuid := auth.uid();
begin
  if _viewer = _profile_id then return true; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = _profile_id and p.is_discoverable = true and p.profile_visibility = 'public'
  ) then return false; end if;
  if _viewer is null then return true; end if;
  return not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = _viewer and b.blocked_id = _profile_id)
       or (b.blocker_id = _profile_id and b.blocked_id = _viewer)
  ) and not exists (
    select 1 from public.user_account_controls c
    where c.owner_id = _profile_id and c.target_id = _viewer and c.control_type = 'restrict'
  );
end;
$visitme$;

revoke all on function public.can_view_discovery_profile(uuid) from public;
grant execute on function public.can_view_discovery_profile(uuid) to anon, authenticated;

alter table public.profile_featured_discoveries enable row level security;
revoke all on public.profile_featured_discoveries from public, anon, authenticated;
grant select on public.profile_featured_discoveries to anon, authenticated;

drop policy if exists profile_featured_discoveries_read_visible_profile on public.profile_featured_discoveries;
create policy profile_featured_discoveries_read_visible_profile
on public.profile_featured_discoveries for select to anon, authenticated
using (public.can_view_discovery_profile(profile_id));

create or replace function public.can_view_featured_discovery_media(_object_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $media$
  select exists (
    select 1
    from public.post_media pm
    join public.posts p on p.id = pm.post_id
    join public.profile_featured_discoveries fd on fd.post_id = p.id
    join public.member_places mp on mp.id = fd.member_place_id
    where pm.bucket_id = 'post-media'
      and pm.object_path = _object_path
      and pm.media_type = 'image'
      and p.visibility = 'public'
      and p.moderation_status = 'approved'
      and mp.visibility = 'public'
      and public.can_view_discovery_profile(fd.profile_id)
  );
$media$;

revoke all on function public.can_view_featured_discovery_media(text) from public;
grant execute on function public.can_view_featured_discovery_media(text) to anon, authenticated;

drop policy if exists anon_read_featured_public_post_media on storage.objects;
create policy anon_read_featured_public_post_media
on storage.objects for select to anon
using (
  bucket_id = 'post-media'
  and public.can_view_featured_discovery_media(name)
);

create table if not exists public.profile_likes (
  actor_id uuid not null references public.profiles(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (actor_id, profile_id),
  constraint profile_likes_no_self_like check (actor_id <> profile_id)
);
create index if not exists profile_likes_profile_idx on public.profile_likes (profile_id, created_at desc);
alter table public.profile_likes enable row level security;
revoke all on public.profile_likes from public, anon, authenticated;
grant select, insert, delete on public.profile_likes to authenticated;

drop policy if exists profile_likes_read_own on public.profile_likes;
create policy profile_likes_read_own on public.profile_likes
for select to authenticated using (actor_id = (select auth.uid()));

drop policy if exists profile_likes_insert_visible_member on public.profile_likes;
create policy profile_likes_insert_visible_member on public.profile_likes
for insert to authenticated
with check (
  actor_id = (select auth.uid())
  and profile_id <> (select auth.uid())
  and public.can_view_discovery_profile(profile_id)
);

drop policy if exists profile_likes_delete_own on public.profile_likes;
create policy profile_likes_delete_own on public.profile_likes
for delete to authenticated using (actor_id = (select auth.uid()));

create table if not exists public.profile_follows (
  actor_id uuid not null references public.profiles(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (actor_id, profile_id),
  constraint profile_follows_no_self_follow check (actor_id <> profile_id)
);
create index if not exists profile_follows_profile_idx on public.profile_follows (profile_id, created_at desc);
alter table public.profile_follows enable row level security;
revoke all on public.profile_follows from public, anon, authenticated;
grant select, insert, delete on public.profile_follows to authenticated;

drop policy if exists profile_follows_read_own on public.profile_follows;
create policy profile_follows_read_own on public.profile_follows
for select to authenticated using (actor_id = (select auth.uid()));

drop policy if exists profile_follows_insert_visible_member on public.profile_follows;
create policy profile_follows_insert_visible_member on public.profile_follows
for insert to authenticated
with check (
  actor_id = (select auth.uid())
  and profile_id <> (select auth.uid())
  and public.can_view_discovery_profile(profile_id)
);

drop policy if exists profile_follows_delete_own on public.profile_follows;
create policy profile_follows_delete_own on public.profile_follows
for delete to authenticated using (actor_id = (select auth.uid()));

create table if not exists public.profile_impressions (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_on date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (profile_id, viewer_id, viewed_on),
  constraint profile_impressions_no_self_view check (profile_id <> viewer_id)
);
create index if not exists profile_impressions_profile_idx
  on public.profile_impressions (profile_id, viewed_on desc);
alter table public.profile_impressions enable row level security;
revoke all on public.profile_impressions from public, anon, authenticated;

create or replace function public.save_profile_featured_discoveries(_items jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _actor uuid := auth.uid();
  _item jsonb;
  _position integer;
  _post_id uuid;
  _place_id uuid;
  _count integer;
begin
  if _actor is null then raise exception 'Sign in to manage your featured discoveries.'; end if;
  if jsonb_typeof(_items) <> 'array' then raise exception 'Featured discoveries must be a list.'; end if;
  _count := jsonb_array_length(_items);
  if _count > 4 then raise exception 'You can feature up to four photographs.'; end if;

  for _item in select value from jsonb_array_elements(_items) loop
    _position := (_item->>'position')::integer;
    _post_id := (_item->>'post_id')::uuid;
    _place_id := (_item->>'member_place_id')::uuid;
    if _position < 1 or _position > 4 then raise exception 'Featured positions must be between 1 and 4.'; end if;
    if not exists (
      select 1 from public.posts p
      join public.post_media pm on pm.post_id = p.id and pm.media_type = 'image'
      where p.id = _post_id and p.author_id = _actor
        and p.visibility = 'public' and p.moderation_status = 'approved'
    ) then raise exception 'Choose one of your approved public photo posts.'; end if;
    if not exists (
      select 1 from public.member_places mp
      where mp.id = _place_id and mp.user_id = _actor and mp.visibility = 'public'
    ) then raise exception 'Each featured photograph must link to one of your public Discovery places or experiences.'; end if;
  end loop;

  if exists (
    select 1 from jsonb_array_elements(_items) item
    group by (item->>'position')::integer having count(*) > 1
  ) then raise exception 'Each featured slot can only be used once.'; end if;
  if exists (
    select 1 from jsonb_array_elements(_items) item
    group by (item->>'post_id') having count(*) > 1
  ) then raise exception 'Choose a different photograph for each featured slot.'; end if;

  delete from public.profile_featured_discoveries where profile_id = _actor;
  insert into public.profile_featured_discoveries (profile_id, post_id, member_place_id, position)
  select _actor, (item->>'post_id')::uuid, (item->>'member_place_id')::uuid, (item->>'position')::smallint
  from jsonb_array_elements(_items) item;
end;
$$;

create or replace function public.record_profile_impression(_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare _viewer uuid := auth.uid();
begin
  if _viewer is null or _viewer = _profile_id then return; end if;
  if not public.can_view_discovery_profile(_profile_id) then return; end if;
  insert into public.profile_impressions (profile_id, viewer_id, viewed_on)
  values (_profile_id, _viewer, current_date)
  on conflict (profile_id, viewer_id, viewed_on) do nothing;
end;
$$;

create or replace function public.get_profile_social_summary(_profile_id uuid)
returns table (
  like_count bigint,
  follower_count bigint,
  impression_count bigint,
  viewer_liked boolean,
  viewer_follows boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare _viewer uuid := auth.uid();
begin
  if not public.can_view_discovery_profile(_profile_id) then return; end if;
  return query select
    (select count(*) from public.profile_likes l where l.profile_id = _profile_id),
    (select count(*) from public.profile_follows f where f.profile_id = _profile_id),
    (select count(*) from public.profile_impressions i where i.profile_id = _profile_id),
    coalesce(exists(select 1 from public.profile_likes l where l.profile_id = _profile_id and l.actor_id = _viewer), false),
    coalesce(exists(select 1 from public.profile_follows f where f.profile_id = _profile_id and f.actor_id = _viewer), false);
end;
$$;

revoke all on function public.save_profile_featured_discoveries(jsonb) from public, anon;
grant execute on function public.save_profile_featured_discoveries(jsonb) to authenticated;
revoke all on function public.record_profile_impression(uuid) from public, anon;
grant execute on function public.record_profile_impression(uuid) to authenticated;
revoke all on function public.get_profile_social_summary(uuid) from public;
grant execute on function public.get_profile_social_summary(uuid) to anon, authenticated;

comment on table public.profile_featured_discoveries is
  'Up to four member-selected public photo posts, each linked to a public member Discovery place or experience.';
comment on table public.profile_likes is 'Member likes on public VISITME discovery profiles.';
comment on table public.profile_follows is 'Member follows on public VISITME discovery profiles.';
comment on table public.profile_impressions is 'Daily deduplicated profile impressions; viewer identities are never exposed.';
