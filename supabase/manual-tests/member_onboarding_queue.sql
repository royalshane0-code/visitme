-- Manual integration test for VISITME-TEST only.
-- Run in a transaction-capable SQL editor. Every synthetic Auth row is rolled back.
begin;

do $test$
declare
  immediate_user uuid := gen_random_uuid();
  delayed_user uuid := gen_random_uuid();
  uncertain_user uuid := gen_random_uuid();
  event_row record;
  event_count integer;
  accepted boolean;
  event_status text;
  error_code text;
  prior_lock_token uuid;
begin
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

  update private.member_onboarding_outbox
  set status = 'processing',
      attempt_count = 8,
      contact_sync_attempt_count = 8,
      locked_at = now() - interval '20 minutes',
      lock_token = gen_random_uuid()
  where user_id = immediate_user;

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

  update private.member_onboarding_outbox
  set next_attempt_at = now() + interval '1 hour'
  where user_id = delayed_user;

  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_user_meta_data, created_at, updated_at
  ) values (
    uncertain_user, 'authenticated', 'authenticated',
    'onboarding-uncertain-' || uncertain_user::text || '@example.invalid',
    '', now(), jsonb_build_object('display_name', 'Onboarding Test'),
    now(), now()
  );

  update private.member_onboarding_outbox
  set status = 'processing',
      attempt_count = 8,
      welcome_attempt_count = 8,
      contact_synced_at = now() - interval '30 minutes',
      locked_at = now() - interval '20 minutes',
      lock_token = gen_random_uuid(),
      welcome_send_started_at = now() - interval '20 minutes'
  where user_id = uncertain_user;

  select count(*) into event_count
  from public.claim_member_onboarding_events(50, false)
  where user_id in (immediate_user, uncertain_user);
  if event_count <> 0 then
    raise exception 'Exhausted stale locks should be finalized, not reclaimed.';
  end if;

  select status, last_error_code into event_status, error_code
  from private.member_onboarding_outbox
  where user_id = immediate_user;
  if event_status <> 'dead' or error_code <> 'contact_sync_attempts_exhausted' then
    raise exception 'Exhausted contact-sync lock was not finalized as dead.';
  end if;

  select status, last_error_code into event_status, error_code
  from private.member_onboarding_outbox
  where user_id = uncertain_user;
  if event_status <> 'review' or error_code <> 'welcome_delivery_uncertain' then
    raise exception 'Exhausted welcome-send lock was not sent to manual review.';
  end if;

  update private.member_onboarding_outbox
  set next_attempt_at = now()
  where user_id = delayed_user;

  select * into event_row
  from public.claim_member_onboarding_events(50, false)
  where user_id = delayed_user;

  if event_row.event_id is null or event_row.lock_token is null then
    raise exception 'Worker claim did not return an event and lock token.';
  end if;

  prior_lock_token := event_row.lock_token;
  accepted := public.update_member_onboarding_event(
    event_row.event_id, event_row.lock_token, 'contact_synced',
    null, null, true, false, false
  );
  if not accepted then
    raise exception 'Valid lock token was not accepted.';
  end if;

  -- Exhausting contact-sync retries must not consume the welcome-send budget.
  update private.member_onboarding_outbox
  set contact_sync_attempt_count = 8
  where id = event_row.event_id;

  select * into event_row
  from public.claim_member_onboarding_events(50, true)
  where user_id = delayed_user;

  if event_row.event_id is null or event_row.attempt_count <> 1 then
    raise exception 'Welcome retry budget was not independent of exhausted contact-sync attempts.';
  end if;

  accepted := public.update_member_onboarding_event(
    event_row.event_id, prior_lock_token, 'sent',
    null, null, false, false, true
  );
  if accepted then
    raise exception 'A stale lock token was incorrectly accepted after a new-stage claim.';
  end if;

  delete from auth.users
  where id in (immediate_user, delayed_user, uncertain_user);
end;
$test$;

rollback;
