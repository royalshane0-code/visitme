alter table private.member_onboarding_outbox
  alter column next_attempt_at drop not null;

comment on column private.member_onboarding_outbox.next_attempt_at is
  'Next retry time for pending/retry events; null for terminal and contact-synced events.';
