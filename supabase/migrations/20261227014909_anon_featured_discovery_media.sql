-- Allow guests to discover public member places and public profile details,
-- and read only metadata for approved photos deliberately featured on those places.
-- Public rows remain governed by the shared profile-visibility and safety guard.
revoke all on public.profiles, public.member_places, public.profile_interests, public.interests from anon;

grant select (id, display_name, username, bio, avatar_path, city, country_code, is_discoverable, profile_visibility)
  on public.profiles to anon;
grant select (id, user_id, place_name, location_label, kind, category, description, visibility, created_at)
  on public.member_places to anon;
grant select (profile_id, interest_id, created_at)
  on public.profile_interests to anon;
grant select (id, name, category)
  on public.interests to anon;

drop policy if exists anon_read_public_discovery_profiles on public.profiles;
create policy anon_read_public_discovery_profiles
on public.profiles for select to anon
using (public.can_view_discovery_profile(id));

drop policy if exists anon_read_public_discovery_places on public.member_places;
create policy anon_read_public_discovery_places
on public.member_places for select to anon
using (
  visibility = 'public'
  and public.can_view_discovery_profile(user_id)
);

drop policy if exists anon_read_public_discovery_interests on public.profile_interests;
create policy anon_read_public_discovery_interests
on public.profile_interests for select to anon
using (public.can_view_discovery_profile(profile_id));

drop policy if exists anon_read_interest_catalogue on public.interests;
create policy anon_read_interest_catalogue
on public.interests for select to anon
using (true);

-- Keep the guest media metadata surface read-only and column-limited.
revoke all on public.post_media from anon;
grant select (post_id, bucket_id, object_path, media_type, sort_order, created_at)
  on public.post_media to anon;

drop policy if exists anon_read_featured_discovery_media on public.post_media;
create policy anon_read_featured_discovery_media
on public.post_media for select to anon
using (
  bucket_id = 'post-media'
  and media_type = 'image'
  and public.can_view_featured_discovery_media(object_path)
);
