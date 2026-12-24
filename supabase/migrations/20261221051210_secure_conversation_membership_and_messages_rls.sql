
-- VISITME: secure conversation membership and message access.
-- This migration preserves all rows and existing table structures.

-- Remove the unsafe/self-service policies.
DROP POLICY IF EXISTS messages_read_members ON public.messages;
DROP POLICY IF EXISTS messages_send_as_self_member ON public.messages;
DROP POLICY IF EXISTS conversation_members_add_self ON public.conversation_members;
DROP POLICY IF EXISTS conversation_members_read_own ON public.conversation_members;
DROP POLICY IF EXISTS conversation_members_update_self ON public.conversation_members;
DROP POLICY IF EXISTS conversations_read_members ON public.conversations;
DROP POLICY IF EXISTS conversations_create_self ON public.conversations;

-- Conversations are visible to their creator and to actual participants.
CREATE POLICY conversations_create_self
ON public.conversations
FOR INSERT
TO authenticated
WITH CHECK (created_by = (SELECT auth.uid()));

CREATE POLICY conversations_read_creator_or_member
ON public.conversations
FOR SELECT
TO authenticated
USING (
  created_by = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1
    FROM public.conversation_members AS cm
    WHERE cm.conversation_id = conversations.id
      AND cm.user_id = (SELECT auth.uid())
  )
);

-- A user can see only their own membership row.
CREATE POLICY conversation_members_read_own
ON public.conversation_members
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- Only the creator of a conversation may add participants.
-- The creator is able to see the newly-created conversation through the
-- conversations_read_creator_or_member policy above.
CREATE POLICY conversation_members_add_by_creator
ON public.conversation_members
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.conversations AS c
    WHERE c.id = conversation_members.conversation_id
      AND c.created_by = (SELECT auth.uid())
  )
);

-- Members may update their own read receipt, but not their identity,
-- conversation assignment, or join timestamp. Column grants enforce this.
CREATE POLICY conversation_members_update_own_read_receipt
ON public.conversation_members
FOR UPDATE
TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

-- Message reads and sends must match the exact conversation ID.
CREATE POLICY messages_read_actual_conversation_member
ON public.messages
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.conversation_members AS cm
    WHERE cm.conversation_id = messages.conversation_id
      AND cm.user_id = (SELECT auth.uid())
  )
);

CREATE POLICY messages_send_as_actual_conversation_member
ON public.messages
FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.conversation_members AS cm
    WHERE cm.conversation_id = messages.conversation_id
      AND cm.user_id = (SELECT auth.uid())
  )
);

-- Remove broad anonymous and authenticated table grants first.
REVOKE ALL PRIVILEGES ON TABLE
  public.conversations,
  public.conversation_members,
  public.messages
FROM anon, authenticated;

-- Restore only the operations needed by the current client flows.
GRANT SELECT, INSERT ON TABLE public.conversations TO authenticated;
GRANT SELECT, INSERT ON TABLE public.conversation_members TO authenticated;
GRANT UPDATE (last_read_at) ON TABLE public.conversation_members TO authenticated;
GRANT SELECT, INSERT ON TABLE public.messages TO authenticated;

-- Explicitly ensure RLS remains enabled.
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
;
