-- VISITME: route every new post through server-side safety checks.
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS moderation_categories text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS moderation_score numeric,
  ADD COLUMN IF NOT EXISTS moderation_provider text,
  ADD COLUMN IF NOT EXISTS moderation_model text,
  ADD COLUMN IF NOT EXISTS moderation_ruleset_version text,
  ADD COLUMN IF NOT EXISTS moderation_reason text,
  ADD COLUMN IF NOT EXISTS moderated_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.posts'::regclass
      AND conname = 'posts_moderation_status_check'
  ) THEN
    ALTER TABLE public.posts
      ADD CONSTRAINT posts_moderation_status_check
      CHECK (moderation_status IN ('approved', 'review', 'blocked'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS posts_moderation_feed_idx
  ON public.posts (moderation_status, visibility, created_at DESC);

CREATE TABLE IF NOT EXISTS private.post_moderation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NULL REFERENCES public.posts(id) ON DELETE SET NULL,
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('allow', 'warn', 'review', 'error')),
  categories text[] NOT NULL DEFAULT ARRAY[]::text[],
  score numeric NULL,
  provider text NOT NULL,
  model text NULL,
  ruleset_version text NOT NULL,
  reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.post_moderation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE private.post_moderation_events FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.post_moderation_events TO service_role;

DROP POLICY IF EXISTS posts_read_visible ON public.posts;
CREATE POLICY posts_read_moderated_visible
ON public.posts
FOR SELECT
TO authenticated
USING (
  author_id = (SELECT auth.uid())
  OR (
    moderation_status = 'approved'
    AND (
      visibility = 'public'
      OR (
        visibility = 'connections'
        AND EXISTS (
          SELECT 1 FROM public.connections AS c
          WHERE c.status = 'accepted'
            AND (
              (c.requester_id = (SELECT auth.uid()) AND c.recipient_id = posts.author_id)
              OR
              (c.recipient_id = (SELECT auth.uid()) AND c.requester_id = posts.author_id)
            )
        )
      )
      OR (
        visibility = 'group'
        AND group_id IN (
          SELECT gm.group_id FROM public.group_members AS gm
          WHERE gm.user_id = (SELECT auth.uid()) AND gm.status = 'active'
        )
      )
    )
  )
);

DROP POLICY IF EXISTS posts_update_author ON public.posts;
REVOKE INSERT, UPDATE ON TABLE public.posts FROM anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.posts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.posts TO service_role;


-- Expose narrowly scoped audit operations only to the Edge Function service role.
CREATE OR REPLACE FUNCTION public.get_post_moderation_count(_actor_id uuid, _since timestamptz)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  event_count bigint;
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service_role required' USING ERRCODE = '42501';
  END IF;
  SELECT count(*) INTO event_count
  FROM private.post_moderation_events
  WHERE actor_id = _actor_id AND created_at >= _since;
  RETURN event_count;
END;
$$;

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
AS $$
DECLARE
  new_event_id uuid;
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service_role required' USING ERRCODE = '42501';
  END IF;
  INSERT INTO private.post_moderation_events
    (actor_id, decision, categories, score, provider, model, ruleset_version, reason)
  VALUES
    (_actor_id, _decision, COALESCE(_categories, ARRAY[]::text[]), _score, _provider, _model, _ruleset_version, _reason)
  RETURNING id INTO new_event_id;
  RETURN new_event_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.link_post_moderation_event(_event_id uuid, _post_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service_role required' USING ERRCODE = '42501';
  END IF;
  UPDATE private.post_moderation_events SET post_id = _post_id WHERE id = _event_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_post_moderation_count(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_post_moderation_event(uuid, text, text[], numeric, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.link_post_moderation_event(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_post_moderation_count(uuid, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_post_moderation_event(uuid, text, text[], numeric, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.link_post_moderation_event(uuid, uuid) TO service_role;

-- Keep post media image-only and enforce the 1 MB cap at the Storage service.
UPDATE storage.buckets
SET file_size_limit = 1048576,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
WHERE id = 'post-media';
;
