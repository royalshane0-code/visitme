-- Expand VisitMe discovery categories without changing the physical-place taxonomy.
-- Music, Games, Business and Fun & Entertainment are represented by posts and profile interests.

update public.interests set category = 'Games' where slug = 'gaming';
update public.interests set category = 'Business' where slug = 'business-ventures';

insert into public.interests (name, slug, category) values
  ('Singing', 'singing', 'Music'),
  ('Songwriting', 'songwriting', 'Music'),
  ('Playing Instruments', 'playing-instruments', 'Music'),
  ('Music Production', 'music-production', 'Music'),
  ('Live Music', 'live-music', 'Music'),
  ('DJing', 'djing', 'Music'),
  ('Esports', 'esports', 'Games'),
  ('Board Games', 'board-games', 'Games'),
  ('Mobile Gaming', 'mobile-gaming', 'Games'),
  ('Console Gaming', 'console-gaming', 'Games'),
  ('PC Gaming', 'pc-gaming', 'Games'),
  ('Game Development', 'game-development', 'Games'),
  ('Entrepreneurship', 'entrepreneurship', 'Business'),
  ('Startups', 'startups', 'Business'),
  ('Small Business', 'small-business', 'Business'),
  ('Business Networking', 'business-networking', 'Business'),
  ('Leadership', 'leadership', 'Business'),
  ('Marketing', 'marketing', 'Business'),
  ('Comedy', 'comedy', 'Fun & Entertainment'),
  ('Movies & TV', 'movies-tv', 'Fun & Entertainment'),
  ('Food & Dining', 'food-dining', 'Fun & Entertainment'),
  ('Fashion', 'fashion', 'Fun & Entertainment'),
  ('Fitness & Wellness', 'fitness-wellness', 'Fun & Entertainment'),
  ('Outdoor Activities', 'outdoor-activities', 'Fun & Entertainment'),
  ('Events & Festivals', 'events-festivals', 'Fun & Entertainment')
on conflict (slug) do update
set name = excluded.name, category = excluded.category;

alter table public.posts
  add constraint posts_category_check
  check (category = any (array[
    'general',
    'Places & Travel',
    'Art & Design',
    'Local Experiences',
    'Nature & Wildlife',
    'Music',
    'Games',
    'Business',
    'Fun & Entertainment'
  ]::text[]));

create index if not exists interests_category_name_idx
  on public.interests (category, name);
create index if not exists profile_interests_interest_profile_idx
  on public.profile_interests (interest_id, profile_id);
create index if not exists posts_public_discovery_category_created_idx
  on public.posts (category, created_at desc)
  where visibility = 'public' and moderation_status = 'approved' and group_id is null;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'profile_interests'
  ) then
    alter publication supabase_realtime add table public.profile_interests;
  end if;
end
$$;
;
