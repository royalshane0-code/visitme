-- Permit signed image URLs only for media attached to posts visible under the posts RLS policy.
DROP POLICY IF EXISTS authenticated_read_visible_post_media ON storage.objects;
CREATE POLICY authenticated_read_visible_post_media
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'post-media'
  AND EXISTS (
    SELECT 1
    FROM public.post_media AS pm
    JOIN public.posts AS p ON p.id = pm.post_id
    WHERE pm.bucket_id = storage.objects.bucket_id
      AND pm.object_path = storage.objects.name
      AND (p.author_id = (SELECT auth.uid()) OR p.moderation_status = 'approved')
  )
);
;
