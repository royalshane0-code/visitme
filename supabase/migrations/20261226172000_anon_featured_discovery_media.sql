-- Allow guests to read only image metadata for deliberately featured public discoveries.
-- Reuse the same security-definer guard as Storage so anon policy evaluation does not
-- depend on anon having direct SELECT policies on posts or member_places.
revoke all on public.post_media from anon;
grant select (post_id, bucket_id, object_path, media_type, sort_order, created_at) on public.post_media to anon;

drop policy if exists anon_read_featured_discovery_media on public.post_media;
create policy anon_read_featured_discovery_media
on public.post_media for select to anon
using (
  bucket_id = 'post-media'
  and media_type = 'image'
  and public.can_view_featured_discovery_media(object_path)
);
