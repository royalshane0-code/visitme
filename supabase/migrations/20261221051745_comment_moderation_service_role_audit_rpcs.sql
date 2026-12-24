
CREATE OR REPLACE FUNCTION public.get_comment_moderation_count(
  _actor_id uuid,
  _since timestamptz
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_count integer;
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  SELECT count(*)::integer
    INTO v_count
    FROM private.comment_moderation_events
   WHERE actor_id = _actor_id
     AND created_at >= _since;
  RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_comment_moderation_event(
  _post_id uuid,
  _actor_id uuid,
  _decision text,
  _categories text[],
  _score numeric,
  _provider text,
  _model text,
  _ruleset_version text,
  _reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_id uuid;
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  INSERT INTO private.comment_moderation_events (
    post_id, actor_id, decision, categories, score,
    provider, model, ruleset_version, reason
  ) VALUES (
    _post_id, _actor_id, _decision, coalesce(_categories, ARRAY[]::text[]),
    _score, _provider, _model, _ruleset_version, _reason
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.link_comment_moderation_event(
  _event_id uuid,
  _comment_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  UPDATE private.comment_moderation_events
     SET comment_id = _comment_id
   WHERE id = _event_id;
  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_comment_moderation_count(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_comment_moderation_event(uuid, uuid, text, text[], numeric, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.link_comment_moderation_event(uuid, uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_comment_moderation_count(uuid, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_comment_moderation_event(uuid, uuid, text, text[], numeric, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.link_comment_moderation_event(uuid, uuid) TO service_role;
;
