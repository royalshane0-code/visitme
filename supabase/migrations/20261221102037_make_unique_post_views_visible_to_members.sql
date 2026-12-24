
CREATE OR REPLACE FUNCTION private.get_post_impression_counts(_post_ids uuid[])
RETURNS TABLE(post_id uuid, impression_count bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  viewer uuid := auth.uid();
BEGIN
  IF viewer IS NULL THEN
    RAISE EXCEPTION 'authenticated user required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT p.id, count(pi.viewer_id)::bigint
  FROM public.posts AS p
  LEFT JOIN public.post_impressions AS pi ON pi.post_id = p.id
  WHERE p.id = ANY(COALESCE(_post_ids, ARRAY[]::uuid[]))
    AND (
      p.author_id = viewer
      OR (
        p.moderation_status = 'approved'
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
              WHERE gm.group_id = p.group_id
                AND gm.user_id = viewer
                AND gm.status = 'active'
            )
          )
        )
      )
    )
  GROUP BY p.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_post_impression_counts(_post_ids uuid[])
RETURNS TABLE(post_id uuid, impression_count bigint)
LANGUAGE sql
SET search_path TO ''
AS $function$
  SELECT * FROM private.get_post_impression_counts(_post_ids);
$function$;

REVOKE ALL ON FUNCTION private.get_post_impression_counts(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.get_post_impression_counts(uuid[]) TO authenticated;
REVOKE ALL ON FUNCTION public.get_post_impression_counts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_post_impression_counts(uuid[]) TO authenticated;
;
