-- Allow guests to read only image metadata for deliberately featured public discoveries.
-- Storage object access remains independently enforced by the existing signed-media policy.
grant select on public.post_media to anon;

drop policy if exists anon_read_featured_discovery_media on public.post_media;
create policy anon_read_featured_discovery_media
on public.post_media for select to anon
using (
  bucket_id = 'post-media'
  and media_type = 'image'
  and exists (
    select 1
    from public.posts p
    join public.profile_featured_discoveries fd on fd.post_id = p.id
    join public.member_places mp on mp.id = fd.member_place_id
    where p.id = post_media.post_id
      and p.author_id = fd.profile_id
      and mp.user_id = fd.profile_id
      and p.visibility = 'public'
      and p.moderation_status = 'approved'
      and mp.visibility = 'public'
      and public.can_view_discovery_profile(fd.profile_id)
  )
);
