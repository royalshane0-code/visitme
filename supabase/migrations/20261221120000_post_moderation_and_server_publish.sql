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
