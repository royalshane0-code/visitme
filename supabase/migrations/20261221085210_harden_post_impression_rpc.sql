CREATE OR REPLACE FUNCTION private.record_post_impression(_post_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  viewer uuid := auth.uid();
BEGIN
  IF viewer IS NULL THEN
    RAISE EXCEPTION 'authenticated user required' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.post_impressions (post_id, viewer_id)
  SELECT p.id, viewer
  FROM public.posts AS p
  WHERE p.id = _post_id
    AND p.author_id <> viewer
    AND p.moderation_status = 'approved'
    AND (
      p.visibility = 'public'
      OR (
        p.visibility = 'connections'
        AND EXISTS (
          SELECT 1 FROM public.connections AS c
          WHERE c.status = 'accepted'
            AND ((c.requester_id = viewer AND c.recipient_id = p.author_id)
              OR (c.recipient_id = viewer AND c.requester_id = p.author_id))
        )
      )
      OR (
        p.visibility = 'group'
        AND EXISTS (
          SELECT 1 FROM public.group_members AS gm
          WHERE gm.group_id = p.group_id AND gm.user_id = viewer AND gm.status = 'active'
        )
      )
    )
  ON CONFLICT (post_id, viewer_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION private.get_my_post_impression_counts(_post_ids uuid[])
RETURNS TABLE(post_id uuid, impression_count bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.id, count(pi.viewer_id)::bigint
  FROM public.posts AS p
  LEFT JOIN public.post_impressions AS pi ON pi.post_id = p.id
  WHERE p.id = ANY(COALESCE(_post_ids, ARRAY[]::uuid[]))
    AND p.author_id = auth.uid()
  GROUP BY p.id;
$$;

REVOKE ALL ON FUNCTION private.record_post_impression(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.get_my_post_impression_counts(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.record_post_impression(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.get_my_post_impression_counts(uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_post_impression(_post_id uuid)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT private.record_post_impression(_post_id); $$;

CREATE OR REPLACE FUNCTION public.get_my_post_impression_counts(_post_ids uuid[])
RETURNS TABLE(post_id uuid, impression_count bigint)
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT * FROM private.get_my_post_impression_counts(_post_ids); $$;

REVOKE ALL ON FUNCTION public.record_post_impression(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_post_impression_counts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_post_impression(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_post_impression_counts(uuid[]) TO authenticated;
;
