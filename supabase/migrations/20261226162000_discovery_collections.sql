-- Member-owned collections for saving public discoveries.
-- Keep every selectable discovery interest backed by a real catalogue row.
insert into public.interests (name, slug, category)
select name, regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g'), category
from (values
  ('Travel', 'Places & Travel'),
  ('New Places', 'Places & Travel'),
  ('Food & Dining', 'Local Experiences'),
  ('Nature & Wildlife', 'Nature & Wildlife'),
  ('Sports', 'Local Experiences'),
  ('Culture', 'Local Experiences'),
  ('Photography', 'Art & Design'),
  ('Art & Design', 'Art & Design'),
  ('Music', 'Music'),
  ('Local Experiences', 'Local Experiences'),
  ('Outdoor Activities', 'Nature & Wildlife'),
  ('Events & Festivals', 'Fun & Entertainment'),
  ('Fashion', 'Fun & Entertainment'),
  ('Fitness & Wellness', 'Fun & Entertainment'),
  ('Comedy', 'Fun & Entertainment'),
  ('Movies & TV', 'Fun & Entertainment'),
  ('Gaming', 'Games'),
  ('Board Games', 'Games'),
  ('Console Gaming', 'Games'),
  ('Esports', 'Games'),
  ('Business Networking', 'Business'),
  ('Business Ventures', 'Business'),
  ('Entrepreneurship', 'Business'),
  ('Leadership', 'Business'),
  ('Marketing', 'Business'),
  ('Small Business', 'Business'),
  ('Startups', 'Business'),
  ('DJing', 'Music'),
  ('Live Music', 'Music'),
  ('Music Production', 'Music'),
  ('Playing Instruments', 'Music'),
  ('Singing', 'Music'),
  ('Songwriting', 'Music'),
  ('Friends Across the Globe', 'Local Experiences')
) as catalogue(name, category)
on conflict (slug) do update set category = excluded.category;

create table if not exists public.discovery_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  description text not null default '' check (char_length(description) <= 240),
  visibility text not null default 'private' check (visibility = 'private'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint discovery_collections_user_name_key unique (user_id, name)
);
create index if not exists discovery_collections_user_updated_idx
  on public.discovery_collections(user_id, updated_at desc);

create table if not exists public.discovery_collection_items (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.discovery_collections(id) on delete cascade,
  member_place_id uuid not null references public.member_places(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint discovery_collection_items_collection_place_key unique (collection_id, member_place_id)
);
create index if not exists discovery_collection_items_collection_idx
  on public.discovery_collection_items(collection_id, created_at desc);

alter table public.discovery_collections enable row level security;
alter table public.discovery_collection_items enable row level security;
revoke all on public.discovery_collections, public.discovery_collection_items from public, anon, authenticated;
grant select, insert, update, delete on public.discovery_collections, public.discovery_collection_items to authenticated;

create policy discovery_collections_read_owner
on public.discovery_collections for select to authenticated
using (user_id = (select auth.uid()));
create policy discovery_collections_insert_owner
on public.discovery_collections for insert to authenticated
with check (user_id = (select auth.uid()));
create policy discovery_collections_update_owner
on public.discovery_collections for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
create policy discovery_collections_delete_owner
on public.discovery_collections for delete to authenticated
using (user_id = (select auth.uid()));

create policy discovery_collection_items_read_visible_collection
on public.discovery_collection_items for select to authenticated
using (exists (
  select 1 from public.discovery_collections c
  where c.id = collection_id
    and c.user_id = (select auth.uid())
));
create policy discovery_collection_items_insert_owner_public_place
on public.discovery_collection_items for insert to authenticated
with check (
  exists (select 1 from public.discovery_collections c where c.id = collection_id and c.user_id = (select auth.uid()))
  and exists (
    select 1 from public.member_places mp
    where mp.id = member_place_id and mp.visibility = 'public'
      and public.can_view_discovery_profile(mp.user_id)
  )
);
create policy discovery_collection_items_delete_owner
on public.discovery_collection_items for delete to authenticated
using (exists (
  select 1 from public.discovery_collections c
  where c.id = collection_id and c.user_id = (select auth.uid())
));

comment on table public.discovery_collections is
  'Member-curated collections of public VISITME places and experiences. Private by default.';
comment on table public.discovery_collection_items is
  'Saved public member places within a member-owned discovery collection.';
