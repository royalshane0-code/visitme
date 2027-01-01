-- Remove the standalone welcome-email queue without touching VISITME profile creation.
-- The on_auth_user_created trigger and handle_new_user() remain intact.

begin;

drop trigger if exists on_auth_user_confirmed_member_onboarding on auth.users;
drop trigger if exists on_auth_user_inserted_member_onboarding on auth.users;

drop function if exists private.enqueue_member_onboarding_confirmation();
drop function if exists public.claim_member_onboarding_events(integer, boolean);
drop function if exists public.update_member_onboarding_event(
  uuid, uuid, text, text, integer, boolean, boolean, boolean
);

drop table if exists private.member_onboarding_outbox;

commit;
