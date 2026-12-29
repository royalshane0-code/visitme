# VISITME Member Onboarding — implementation status

**Date:** 2026-12-29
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
- The active `member-onboarding-worker` deployment in VISITME-TEST is version 5. This PR correction updates repository source and tests only; it does not deploy a new Edge Function.
- Added Deno unit tests for token comparison, first-name parsing, retry backoff, numeric template-ID validation, idempotency request-body formatting, provider response classification and uncertain-send review.
- Added a GitHub Actions workflow with hourly scheduling, manual dispatch, Deno format/lint/type-check/unit tests, and test-only Supabase secrets. Scheduled invocation safely skips until those secrets are configured.
- Prepared a transactional welcome HTML draft and an opt-in-only Brevo follow-up automation plan.

## Verification

- Latest GitHub Actions verification run: https://github.com/royalshane0-code/visitme/actions/runs/52522692522 — success.
- Deno format check — passed.
- Deno lint — passed.
- Deno type check — passed.
- Deno unit tests — passed.
- VISITME-TEST SQL trigger/queue integration test — passed.
- Queue permissions: anon and authenticated cannot read the private queue or execute worker RPCs; service_role can execute the RPCs.
- Supabase Security Advisor: the new onboarding RPCs do not appear in the public-callable SECURITY DEFINER warnings. The private queue's RLS-enabled/no-policy INFO finding is intentional. Existing unrelated warnings remain (3 anon-callable and 11 authenticated-callable SECURITY DEFINER functions, plus leaked-password protection disabled); none were changed in this task.
- Supabase Performance Advisor: no unindexed foreign key is reported for the new queue. Its contact-synced partial index is unused because the test queue is empty; the other reported unindexed foreign keys belong to existing tables.

## Deliberate blockers

1. **Worker secrets are not configured yet.** The Edge Function requires `ONBOARDING_WORKER_TOKEN` and `BREVO_API_KEY`. The GitHub workflow requires `VISITME_TEST_SUPABASE_URL`, `VISITME_TEST_SUPABASE_PUBLISHABLE_KEY`, and the same worker token as `VISITME_TEST_ONBOARDING_WORKER_TOKEN`.
2. **No authenticated sending domain exists in Brevo.** The only active sender is `VisitMe app` on a Gmail address, and the account has zero authenticated domains. Do not enable member email sending until a domain the user controls is authenticated and the sender is changed to that domain.
3. **No welcome template or automation has been saved in Brevo.** The template draft is ready for approval. The follow-up automation must remain a draft and must filter on the existing boolean `OPT_IN = true`. VISITME currently has no member-facing email-updates consent control, so do not activate the nurture workflow until that control and backend enforcement exist.
4. **The worker's welcome-send gate remains off by default.** Set `BREVO_WELCOME_SENDING_ENABLED=true` only after the sender domain, template, preview and user approval are complete.
5. **Production migration reconciliation has one known ledger-only item.** Do not manually edit Supabase's internal migration table. The existing idempotent `allow_admin_grant_audit_action` migration should be applied in normal chronological order during a separately approved production release.

## Production protection

No production migration, production Edge Function, production secret, SMTP configuration, Render configuration or branch setting was changed. Render remains configured to deploy from `main`. No member emails have been sent and no existing members have been imported into Brevo.
