# VISITME Member Onboarding — implementation status

**Date:** 2026-12-29 (updated after VISITME-TEST deployment)
**Branch:** `feat/member-onboarding`
**Deployment boundary:** VISITME-TEST only. Production remains untouched.

## Completed

- Reconciled all 24 recovery-archive migrations against GitHub `main` by Git blob SHA.
- Compared all eight timestamp/name-shifted production migration pairs against the SQL stored in production's migration ledger.
- Classified the one additional `allow_admin_grant_audit_action` migration as a pending production ledger entry whose constraint effect already exists. The idempotent migration is to run in chronological order only during an approved production release.
- Applied the private onboarding queue and confirmation triggers to VISITME-TEST only.
- Added immediate-confirmation and delayed-confirmation triggers on `auth.users`.
- Added idempotent queue insertion, atomic batch claiming, per-event lock tokens and retry/manual-review states.
- Added a transaction-scoped SQL integration test at `supabase/manual-tests/member_onboarding_queue.sql`; it passed against VISITME-TEST and rolled back all synthetic users and queue events.
- Added a secure Edge Function worker. It uses the service-role key only server-side, upserts confirmed members to an explicitly configured Brevo list, hard-blocks production list ID 5 from VISITME-TEST, and sends transactional welcome messages through Brevo's `POST /v3/smtp/email` endpoint with a numeric template ID and the documented JSON-body `headers.idempotencyKey` field.
- Deployed the corrected `member-onboarding-worker` from this branch to VISITME-TEST only; the active function is version 6. The deployed bundle includes the corrected Brevo v3 transactional endpoint, numeric template-ID parsing, and JSON-body idempotency key. Production Edge Functions were not changed.
- The corrected worker has not yet been invoked against Brevo. The VISITME-TEST outbox currently contains one pending confirmed-member event. Its designation as a synthetic test account has not been established; it has not been claimed or processed.
- Added Deno unit tests for token comparison, first-name parsing, retry backoff, numeric template-ID validation, idempotency request-body formatting, provider response classification and uncertain-send review.
- Added a GitHub Actions workflow with hourly scheduling, manual dispatch, Deno format/lint/type-check/unit tests, and test-only Supabase secrets. Scheduled invocation safely skips until those secrets are configured.
- Prepared a transactional welcome HTML draft and an opt-in-only Brevo follow-up automation plan.

## Verification

- Latest GitHub Actions verification run for source commit `4b30d65839c29b160b67637f70dacd79f3e2a805`: https://github.com/royalshane0-code/visitme/actions/runs/52556189169 — success (format, lint, type check, unit tests).
- VISITME-TEST Edge Function deployment: version 6 active; deployed bundle SHA-256 `6c5b3e6fde1f971ea195557ef0c16465c7a16ad54855326efbb0454dba683300`.
- Deno format check — passed.
- Deno lint — passed.
- Deno type check — passed.
- Deno unit tests — passed.
- VISITME-TEST SQL trigger/queue integration test — passed.
- Queue permissions: anon and authenticated cannot read the private queue or execute worker RPCs; service_role can execute the RPCs.
- Supabase Security Advisor: the new onboarding RPCs do not appear in the public-callable SECURITY DEFINER warnings. The private queue's RLS-enabled/no-policy INFO finding is intentional. Existing unrelated warnings remain (3 anon-callable and 11 authenticated-callable SECURITY DEFINER functions, plus leaked-password protection disabled); none were changed in this task.
- Supabase Performance Advisor: no unindexed foreign key is reported for the new queue. The earlier advisor snapshot was taken while the queue was empty; the current queue has one pending event.

## Deliberate blockers

1. **Live integration credentials and test-list targeting are not verified.** This deployment tool does not expose Edge Function secret values. Before invoking the worker, verify that `ONBOARDING_WORKER_TOKEN`, `BREVO_API_KEY`, and `BREVO_LIST_ID` are configured for VISITME-TEST and that `BREVO_LIST_ID` identifies a dedicated non-production test list (not merely any list other than production list ID 5). The GitHub workflow also requires `VISITME_TEST_SUPABASE_URL`, `VISITME_TEST_SUPABASE_PUBLISHABLE_KEY`, and the matching worker token secret. No worker invocation was made in this deployment step.
2. **No authenticated sending domain exists in Brevo.** The only active sender is `VisitMe app` on a Gmail address, and the account has zero authenticated domains. Do not enable member email sending until a domain the user controls is authenticated and the sender is changed to that domain.
3. **No welcome template or automation has been saved in Brevo.** The template draft is ready for approval. The follow-up automation must remain a draft and must filter on the existing boolean `OPT_IN = true`. VISITME currently has no member-facing email-updates consent control, so do not activate the nurture workflow until that control and backend enforcement exist.
4. **The worker's welcome-send gate remains off by default.** Set `BREVO_WELCOME_SENDING_ENABLED=true` only after the sender domain, template, preview and user approval are complete.
5. **Production migration reconciliation has one known ledger-only item.** Do not manually edit Supabase's internal migration table. The existing idempotent `allow_admin_grant_audit_action` migration should be applied in normal chronological order during a separately approved production release.

## Production protection

No production migration, production Edge Function, production secret, SMTP configuration, Render configuration or branch setting was changed. Render remains configured to deploy from `main`. No member emails have been sent and no contacts have been imported into Brevo by this deployment. The single pending confirmed-member event remains untouched; its designation as a synthetic test account has not been established.
