
create table if not exists public.member_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  place_id uuid null references public.places(id) on delete set null,
  place_name text not null check (char_length(btrim(place_name)) between 1 and 160),
  location_label text null check (location_label is null or char_length(location_label) <= 160),
  kind text not null check (kind in ('visited', 'want_to_visit')),
  category text not null check (category in ('Places & Travel', 'Art & Design', 'Local Experiences', 'Nature & Wildlife')),
  description text not null default '' check (char_length(description) <= 1200),
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists member_places_public_discovery_idx
  on public.member_places (category, kind, created_at desc)
  where visibility = 'public';

create index if not exists member_places_owner_idx
  on public.member_places (user_id, created_at desc);

alter table public.member_places enable row level security;

grant select, insert, update, delete on public.member_places to authenticated;

drop policy if exists member_places_select_owner_or_public_discovery on public.member_places;
create policy member_places_select_owner_or_public_discovery
on public.member_places for select to authenticated
using (
  user_id = (select auth.uid())
  or (
    visibility = 'public'
    and exists (
      select 1 from public.profiles p
      where p.id = member_places.user_id
        and p.is_discoverable = true
        and p.profile_visibility = 'public'
    )
  )
);

drop policy if exists member_places_insert_owner on public.member_places;
create policy member_places_insert_owner
on public.member_places for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists member_places_update_owner on public.member_places;
create policy member_places_update_owner
on public.member_places for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists member_places_delete_owner on public.member_places;
create policy member_places_delete_owner
on public.member_places for delete to authenticated
using (user_id = (select auth.uid()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'member_places'
  ) then
    alter publication supabase_realtime add table public.member_places;
  end if;
end $$;
;
