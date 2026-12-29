-- Manual integration test for VISITME-TEST only.
-- Run in a transaction-capable SQL editor. Every synthetic Auth row is rolled back.
begin;

do $test$
declare
  immediate_user uuid := gen_random_uuid();
  delayed_user uuid := gen_random_uuid();
  event_row record;
  event_count integer;
  accepted boolean;
begin
  if exists (select 1 from private.member_onboarding_outbox) then
    raise exception 'Run this test only when the VISITME-TEST onboarding queue is empty.';
  end if;

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_user_meta_data, created_at, updated_at
  ) values (
    immediate_user, 'authenticated', 'authenticated',
    'onboarding-immediate-' || immediate_user::text || '@example.invalid',
    '', now(), jsonb_build_object('display_name', 'Onboarding Test'),
    now(), now()
  );

  select count(*) into event_count
  from private.member_onboarding_outbox
  where user_id = immediate_user and event_type = 'member_confirmed';
  if event_count <> 1 then
    raise exception 'Immediate confirmation did not enqueue exactly one event.';
  end if;

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_user_meta_data, created_at, updated_at
  ) values (
    delayed_user, 'authenticated', 'authenticated',
    'onboarding-delayed-' || delayed_user::text || '@example.invalid',
    '', null, jsonb_build_object('display_name', 'Onboarding Test'),
    now(), now()
  );

  select count(*) into event_count
  from private.member_onboarding_outbox
  where user_id = delayed_user;
  if event_count <> 0 then
    raise exception 'Unconfirmed registration was enqueued prematurely.';
  end if;

  update auth.users set email_confirmed_at = now() where id = delayed_user;
  update auth.users
  set email_confirmed_at = now() + interval '1 second'
  where id = delayed_user;

  select count(*) into event_count
  from private.member_onboarding_outbox
  where user_id = delayed_user and event_type = 'member_confirmed';
  if event_count <> 1 then
    raise exception 'Delayed confirmation did not deduplicate to exactly one event.';
  end if;

  select * into event_row
  from public.claim_member_onboarding_events(10, false)
  where user_id = delayed_user;

  if event_row.event_id is null or event_row.lock_token is null then
    raise exception 'Worker claim did not return an event and lock token.';
  end if;

  accepted := public.update_member_onboarding_event(
    event_row.event_id, event_row.lock_token, 'contact_synced',
    null, null, true, false, false
  );
  if not accepted then
    raise exception 'Valid lock token was not accepted.';
  end if;

  accepted := public.update_member_onboarding_event(
    event_row.event_id, event_row.lock_token, 'sent',
    null, null, false, false, true
  );
  if accepted then
    raise exception 'A reused lock token was incorrectly accepted.';
  end if;
end;
$test$;

rollback;
