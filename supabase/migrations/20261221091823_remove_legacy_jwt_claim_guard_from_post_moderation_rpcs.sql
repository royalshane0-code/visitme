CREATE OR REPLACE FUNCTION public.get_post_moderation_count(_actor_id uuid, _since timestamptz)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  event_count bigint;
BEGIN
  SELECT count(*) INTO event_count
  FROM private.post_moderation_events
  WHERE actor_id = _actor_id AND created_at >= _since;
  RETURN event_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_post_moderation_event(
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
  new_event_id uuid;
BEGIN
  INSERT INTO private.post_moderation_events
    (actor_id, decision, categories, score, provider, model, ruleset_version, reason)
  VALUES
    (_actor_id, _decision, COALESCE(_categories, ARRAY[]::text[]), _score, _provider, _model, _ruleset_version, _reason)
  RETURNING id INTO new_event_id;
  RETURN new_event_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.link_post_moderation_event(_event_id uuid, _post_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  UPDATE private.post_moderation_events SET post_id = _post_id WHERE id = _event_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_post_moderation_count(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_post_moderation_event(uuid, text, text[], numeric, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.link_post_moderation_event(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_post_moderation_count(uuid, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_post_moderation_event(uuid, text, text[], numeric, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.link_post_moderation_event(uuid, uuid) TO service_role;;
