
CREATE OR REPLACE FUNCTION public.get_post_impression_counts(_post_ids uuid[])
RETURNS TABLE(post_id uuid, impression_count bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT * FROM private.get_post_impression_counts(_post_ids);
$function$;

REVOKE ALL ON FUNCTION private.get_post_impression_counts(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_post_impression_counts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_post_impression_counts(uuid[]) TO authenticated;
;
