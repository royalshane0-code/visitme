
create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null default '',
  bio text not null default '',
  avatar_path text,
  cover_path text,
  country_code text,
  city text,
  is_discoverable boolean not null default false,
  profile_visibility text not null default 'private' check (profile_visibility in ('private','connections','public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_length check (username is null or char_length(username) between 3 and 30)
);

create table public.interests (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  category text not null,
  created_at timestamptz not null default now()
);

create table public.profile_interests (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  interest_id uuid not null references public.interests(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, interest_id)
);

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> recipient_id),
  unique (requester_id, recipient_id)
);

create table public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.places (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  category text not null,
  country_code text,
  region text,
  city text,
  latitude double precision,
  longitude double precision,
  website_url text,
  cover_image_path text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  place_id uuid references public.places(id) on delete set null,
  group_id uuid,
  body text not null default '',
  category text not null default 'Places & Travel',
  visibility text not null default 'public' check (visibility in ('public','connections','private','group')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(body) <= 10000)
);

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  uploader_id uuid not null references public.profiles(id) on delete cascade,
  bucket_id text not null default 'post-media',
  object_path text not null,
  media_type text not null check (media_type in ('image','video','audio')),
  alt_text text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (bucket_id, object_path)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_comment_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.post_reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null default 'like' check (reaction in ('like','love','celebrate','insightful')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.saved_places (
  user_id uuid not null references public.profiles(id) on delete cascade,
  place_id uuid not null references public.places(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);

create table public.community_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text not null default '',
  category text not null default 'Culture',
  visibility text not null default 'public' check (visibility in ('public','private')),
  cover_image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.posts add constraint posts_group_id_fkey
  foreign key (group_id) references public.community_groups(id) on delete set null;

create table public.group_members (
  group_id uuid not null references public.community_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','moderator','member')),
  status text not null default 'active' check (status in ('pending','active','left','banned')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  is_group boolean not null default false,
  title text,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '',
  attachment_path text,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  check (char_length(body) <= 10000)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null,
  entity_type text,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete set null,
  post_id uuid references public.posts(id) on delete set null,
  comment_id uuid references public.comments(id) on delete set null,
  reason text not null,
  details text not null default '',
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create index profiles_discovery_idx on public.profiles (is_discoverable, country_code, city);
create index profile_interests_interest_idx on public.profile_interests (interest_id);
create index connections_recipient_status_idx on public.connections (recipient_id, status);
create index connections_requester_status_idx on public.connections (requester_id, status);
create index places_published_category_idx on public.places (is_published, category);
create index posts_feed_idx on public.posts (created_at desc);
create index posts_author_created_idx on public.posts (author_id, created_at desc);
create index posts_group_created_idx on public.posts (group_id, created_at desc);
create index comments_post_created_idx on public.comments (post_id, created_at);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index group_members_user_idx on public.group_members (user_id, status);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, '');
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','interests','profile_interests','connections','user_blocks','places',
    'posts','post_media','comments','post_reactions','saved_places','community_groups',
    'group_members','conversations','conversation_members','messages','notifications','reports'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy "profiles_select_discoverable_or_self" on public.profiles
for select to authenticated using (
  id = (select auth.uid()) or
  (is_discoverable = true and profile_visibility = 'public')
);
create policy "profiles_insert_self" on public.profiles
for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_self" on public.profiles
for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "interests_read_all" on public.interests
for select to authenticated using (true);
create policy "profile_interests_read_discoverable" on public.profile_interests
for select to authenticated using (
  profile_id = (select auth.uid()) or exists (
    select 1 from public.profiles p where p.id = profile_id
    and p.is_discoverable and p.profile_visibility = 'public'
  )
);
create policy "profile_interests_manage_self" on public.profile_interests
for all to authenticated using (profile_id = (select auth.uid()))
with check (profile_id = (select auth.uid()));

create policy "connections_read_participants" on public.connections
for select to authenticated using (
  requester_id = (select auth.uid()) or recipient_id = (select auth.uid())
);
create policy "connections_request_self" on public.connections
for insert to authenticated with check (requester_id = (select auth.uid()));
create policy "connections_update_participants" on public.connections
for update to authenticated using (
  requester_id = (select auth.uid()) or recipient_id = (select auth.uid())
) with check (
  requester_id = (select auth.uid()) or recipient_id = (select auth.uid())
);
create policy "blocks_manage_blocker" on public.user_blocks
for all to authenticated using (blocker_id = (select auth.uid()))
with check (blocker_id = (select auth.uid()));

create policy "places_read_published" on public.places
for select to authenticated using (is_published = true);
create policy "posts_read_visible" on public.posts
for select to authenticated using (
  author_id = (select auth.uid()) or
  (visibility = 'public') or
  (visibility = 'connections' and exists (
    select 1 from public.connections c
    where c.status = 'accepted'
    and ((c.requester_id = (select auth.uid()) and c.recipient_id = author_id)
      or (c.recipient_id = (select auth.uid()) and c.requester_id = author_id))
  )) or
  (visibility = 'group' and group_id in (
    select gm.group_id from public.group_members gm
    where gm.user_id = (select auth.uid()) and gm.status = 'active'
  ))
);
create policy "posts_insert_self" on public.posts
for insert to authenticated with check (author_id = (select auth.uid()));
create policy "posts_update_author" on public.posts
for update to authenticated using (author_id = (select auth.uid()))
with check (author_id = (select auth.uid()));
create policy "posts_delete_author" on public.posts
for delete to authenticated using (author_id = (select auth.uid()));

create policy "post_media_read_post_visible" on public.post_media
for select to authenticated using (exists (
  select 1 from public.posts p where p.id = post_id
));
create policy "post_media_insert_uploader" on public.post_media
for insert to authenticated with check (uploader_id = (select auth.uid()));
create policy "post_media_delete_uploader" on public.post_media
for delete to authenticated using (uploader_id = (select auth.uid()));

create policy "comments_read_visible_posts" on public.comments
for select to authenticated using (exists (select 1 from public.posts p where p.id = post_id));
create policy "comments_insert_self" on public.comments
for insert to authenticated with check (author_id = (select auth.uid()));
create policy "comments_update_author" on public.comments
for update to authenticated using (author_id = (select auth.uid()))
with check (author_id = (select auth.uid()));
create policy "comments_delete_author" on public.comments
for delete to authenticated using (author_id = (select auth.uid()));

create policy "reactions_read_visible_posts" on public.post_reactions
for select to authenticated using (exists (select 1 from public.posts p where p.id = post_id));
create policy "reactions_manage_self" on public.post_reactions
for all to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "saved_places_manage_self" on public.saved_places
for all to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "groups_read_public_or_member" on public.community_groups
for select to authenticated using (
  visibility = 'public' or owner_id = (select auth.uid()) or exists (
    select 1 from public.group_members gm where gm.group_id = id
    and gm.user_id = (select auth.uid()) and gm.status = 'active'
  )
);
create policy "groups_insert_owner" on public.community_groups
for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "groups_update_owner" on public.community_groups
for update to authenticated using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));
create policy "group_members_read_members" on public.group_members
for select to authenticated using (
  user_id = (select auth.uid()) or exists (
    select 1 from public.group_members gm where gm.group_id = group_id
    and gm.user_id = (select auth.uid()) and gm.status = 'active'
  )
);
create policy "group_members_join_self" on public.group_members
for insert to authenticated with check (user_id = (select auth.uid()));
create policy "group_members_leave_self" on public.group_members
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "conversation_members_read_own" on public.conversation_members
for select to authenticated using (user_id = (select auth.uid()));
create policy "conversation_members_add_self" on public.conversation_members
for insert to authenticated with check (user_id = (select auth.uid()));
create policy "conversation_members_update_self" on public.conversation_members
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
create policy "conversations_read_members" on public.conversations
for select to authenticated using (exists (
  select 1 from public.conversation_members cm
  where cm.conversation_id = id and cm.user_id = (select auth.uid())
));
create policy "conversations_create_self" on public.conversations
for insert to authenticated with check (created_by = (select auth.uid()));
create policy "messages_read_members" on public.messages
for select to authenticated using (exists (
  select 1 from public.conversation_members cm
  where cm.conversation_id = conversation_id and cm.user_id = (select auth.uid())
));
create policy "messages_send_as_self_member" on public.messages
for insert to authenticated with check (
  sender_id = (select auth.uid()) and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = conversation_id and cm.user_id = (select auth.uid())
  )
);

create policy "notifications_read_own" on public.notifications
for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications_update_own" on public.notifications
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
create policy "reports_insert_self" on public.reports
for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy "reports_read_reporter" on public.reports
for select to authenticated using (reporter_id = (select auth.uid()));

grant select on public.interests, public.places to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.profile_interests to authenticated;
grant select, insert, update on public.connections to authenticated;
grant select, insert, delete on public.user_blocks to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, update, delete on public.post_media, public.comments, public.post_reactions to authenticated;
grant select, insert, delete on public.saved_places to authenticated;
grant select, insert, update on public.community_groups to authenticated;
grant select, insert, update on public.group_members to authenticated;
grant select, insert, update on public.conversations, public.conversation_members to authenticated;
grant select, insert on public.messages to authenticated;
grant select, update on public.notifications to authenticated;
grant select, insert on public.reports to authenticated;

insert into public.interests (name,slug,category) values
 ('Travel','travel','Places & Travel'),
 ('New Places','new-places','Places & Travel'),
 ('Local Experiences','local-experiences','Local Experiences'),
 ('Art & Design','art-design','Art & Design'),
 ('Culture','culture','Culture'),
 ('Nature & Wildlife','nature-wildlife','Nature & Wildlife'),
 ('Gaming','gaming','Gaming'),
 ('Music','music','Music'),
 ('Business Ventures','business-ventures','Business Ventures'),
 ('Friends Across the Globe','friends-across-the-globe','Community')
on conflict (slug) do nothing;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
 ('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp','image/avif']),
 ('profile-covers','profile-covers',true,10485760,array['image/jpeg','image/png','image/webp','image/avif']),
 ('post-media','post-media',false,52428800,array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','audio/mpeg','audio/mp4','audio/ogg']),
 ('group-media','group-media',false,52428800,array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']),
 ('message-attachments','message-attachments',false,26214400,array['image/jpeg','image/png','image/webp','application/pdf','text/plain'])
on conflict (id) do nothing;

create policy "public_read_profile_images" on storage.objects
for select to public using (bucket_id in ('avatars','profile-covers'));
create policy "users_upload_own_profile_images" on storage.objects
for insert to authenticated with check (
  bucket_id in ('avatars','profile-covers') and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "users_update_own_profile_images" on storage.objects
for update to authenticated using (
  bucket_id in ('avatars','profile-covers') and (storage.foldername(name))[1] = (select auth.uid())::text
) with check (
  bucket_id in ('avatars','profile-covers') and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "users_delete_own_profile_images" on storage.objects
for delete to authenticated using (
  bucket_id in ('avatars','profile-covers') and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "users_manage_own_post_media" on storage.objects
for all to authenticated using (
  bucket_id in ('post-media','group-media','message-attachments') and (storage.foldername(name))[1] = (select auth.uid())::text
) with check (
  bucket_id in ('post-media','group-media','message-attachments') and (storage.foldername(name))[1] = (select auth.uid())::text
);
;
