
-- Resolve policy recursion while keeping membership checks server-enforced.
-- The helper lives outside exposed schemas and derives identity from auth.uid().

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.is_conversation_member(_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_members AS cm
    WHERE cm.conversation_id = _conversation_id
      AND cm.user_id = (SELECT auth.uid())
  );
$function$;

REVOKE ALL ON FUNCTION private.is_conversation_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_conversation_member(uuid) TO authenticated;

DROP POLICY IF EXISTS conversations_read_creator_or_member ON public.conversations;
CREATE POLICY conversations_read_creator_or_member
ON public.conversations
FOR SELECT
TO authenticated
USING (
  created_by = (SELECT auth.uid())
  OR private.is_conversation_member(id)
);

DROP POLICY IF EXISTS messages_read_actual_conversation_member ON public.messages;
CREATE POLICY messages_read_actual_conversation_member
ON public.messages
FOR SELECT
TO authenticated
USING (private.is_conversation_member(conversation_id));

DROP POLICY IF EXISTS messages_send_as_actual_conversation_member ON public.messages;
CREATE POLICY messages_send_as_actual_conversation_member
ON public.messages
FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = (SELECT auth.uid())
  AND private.is_conversation_member(conversation_id)
);
;
