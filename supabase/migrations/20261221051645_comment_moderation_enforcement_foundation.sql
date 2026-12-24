
-- VISITME Mission 1: establish a server-enforced moderation boundary.
-- Public clients may read permitted comments and delete their own,
-- but cannot create or edit comments directly. Only the server-side
-- moderation function may publish or queue comments.

ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'review',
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
    WHERE conrelid = 'public.comments'::regclass
      AND conname = 'comments_moderation_status_check'
  ) THEN
    ALTER TABLE public.comments
      ADD CONSTRAINT comments_moderation_status_check
      CHECK (moderation_status IN ('approved', 'review', 'blocked'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS comments_post_status_created_idx
  ON public.comments (post_id, moderation_status, created_at DESC);

CREATE TABLE IF NOT EXISTS private.comment_moderation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid NULL REFERENCES public.comments(id) ON DELETE SET NULL,
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('allow', 'warn', 'block', 'review', 'error')),
  categories text[] NOT NULL DEFAULT ARRAY[]::text[],
  score numeric NULL,
  provider text NOT NULL,
  model text NULL,
  ruleset_version text NOT NULL,
  reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.comment_moderation_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE private.comment_moderation_events
  FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.comment_moderation_events
  TO service_role;

-- Replace the old read policy: only approved comments are public.
-- Authors can also see their own queued comments while the post remains
-- visible to them under the posts table's RLS policy.
DROP POLICY IF EXISTS comments_read_visible_posts ON public.comments;
CREATE POLICY comments_read_approved_or_own_review
ON public.comments
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.posts AS p
    WHERE p.id = comments.post_id
  )
  AND (
    moderation_status = 'approved'
    OR author_id = (SELECT auth.uid())
  )
);

-- Remove direct client creation/edit paths so PostgREST cannot bypass
-- the moderation function. Keep author deletion governed by existing RLS.
DROP POLICY IF EXISTS comments_insert_self ON public.comments;
DROP POLICY IF EXISTS comments_update_author ON public.comments;

REVOKE ALL PRIVILEGES ON TABLE public.comments FROM anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.comments TO authenticated;

ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
;
