# VISITME Member Onboarding — implementation status

**Date:** 2026-12-30  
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
- Added a secure Edge Function worker. It uses the service-role key only server-side, upserts confirmed members to an explicitly configured Brevo list, hard-blocks production list ID 5 from VISITME-TEST, and sends transactional welcome messages only behind a disabled-by-default gate.
- Deployed `member-onboarding-worker` to VISITME-TEST only. The active function is **version 9**; deployed bundle SHA-256 is `6c5b3e6fde1f971ea195557ef0c16465c7a16ad54855326efbb0454dba683300`.
- Confirmed VISITME-TEST Edge Function secrets are configured: `BREVO_API_KEY`, `BREVO_LIST_ID=6`, `ONBOARDING_WORKER_TOKEN`, and `BREVO_WELCOME_SENDING_ENABLED=false`. Secret values remain private.
- Added Deno unit tests for token comparison, first-name parsing, retry backoff, numeric template-ID validation, idempotency request-body formatting, provider response classification and uncertain-send review.
- Added a GitHub Actions workflow with hourly scheduling, manual dispatch, Deno format/lint/type-check/unit tests, and test-only Supabase secrets.
- Prepared a transactional welcome HTML draft and an opt-in-only Brevo follow-up automation plan.

## Current controlled-test state

- Brevo list **6**, `VISITME Onboarding TEST`, was verified and currently contains **zero contacts**.
- One explicitly selected test signup remains `pending` in the VISITME-TEST outbox. Its attempt counters are zero; `contact_synced_at`, `welcome_send_started_at` and `sent_at` are all null. The worker has not processed it.
- The older unidentified outbox event was moved to `review` with error code `manual_review_unidentified_test_event`. It was preserved, not deleted, and all attempt counters remain zero.
- The latest pull-request workflow run passed Deno format, lint, type check and unit tests. Its `Process VISITME-TEST onboarding queue` job was **skipped**, because the run was a pull-request event. A re-run of that PR workflow does not dispatch the queue processor.
- The workflow declares `workflow_dispatch`, but the workflow file is currently only on the feature branch. GitHub's manual **Run workflow** control requires the workflow to exist on the repository's default branch. The current GitHub connection does not expose a workflow-dispatch action, and the available Supabase connection does not expose a direct Edge Function invoke action. Therefore no live Brevo contact synchronization is claimed.
- The GitHub Actions repository secrets `VISITME_TEST_SUPABASE_URL`, `VISITME_TEST_SUPABASE_PUBLISHABLE_KEY` and `VISITME_TEST_ONBOARDING_WORKER_TOKEN` have not been independently verified.

## Verification

- Latest PR checks on head commit `759dd8426b5f4fea5dddc7f46281d277fb5584c1`: Deno format, lint, type check and unit tests passed in run [52558728147](https://github.com/royalshane0-code/visitme/actions/runs/52558728147). The queue-processing job was skipped.
- Earlier PR verification included migration replay/schema parity, pgTAP regression, build/lint/typecheck/dependency audits and responsive browser smoke.
- Authenticated API and browser integration tests passed.
- Account Safety Edge Function verification passed.
- VISITME-TEST SQL trigger/queue integration test passed.
- Queue permissions: anon and authenticated cannot read the private queue or execute worker RPCs; service_role can execute the RPCs.
- Brevo list 6 currently contains zero contacts; no contact has been imported by this workflow.
- No welcome emails have been sent.

## Deliberate blockers

1. **Controlled contact-sync run remains outstanding.** The approved test signup must be processed by the actual worker against VISITME-TEST and Brevo list 6, with welcome sending disabled. Verify the queue timestamp and matching Brevo contact afterward. Do not manually create the contact.
2. **GitHub Actions dispatch is not yet available from the default branch.** The workflow is on this PR branch. A pull-request re-run skips the queue-processing job. Do not represent it as a successful integration run.
3. **Retry behavior is covered by unit tests, but a live provider retry has not been exercised.** Do not deliberately damage live credentials or create a real recipient-facing failure just to force a retry. Use an isolated synthetic test event/provider stub for any additional retry integration test.
4. **No authenticated sending domain exists in Brevo.** The only active sender is a Gmail address. Do not enable member email sending until a domain VISITME controls is authenticated and the sender is changed to that domain.
5. **No welcome template or automation has been saved in Brevo.** The template draft is ready for approval. The follow-up automation must remain a draft and must filter on the existing boolean `OPT_IN = true`. VISITME currently has no member-facing email-updates consent control, so do not activate the nurture workflow.
6. **The worker's welcome-send gate remains off.** Keep `BREVO_WELCOME_SENDING_ENABLED=false` until the sender domain, template, preview and user approval are complete.
7. **Production migration reconciliation has one known ledger-only item.** Do not manually edit Supabase's internal migration table. The existing idempotent `allow_admin_grant_audit_action` migration should be applied in normal chronological order during a separately approved production release.

## Production protection

No production migration, production Edge Function, production secret, SMTP configuration, Render configuration or branch setting was changed. Render remains configured to deploy from `main`. No member emails have been sent and no contacts have been imported into Brevo by this workflow. The pending test signup remains unprocessed; the unidentified event remains preserved in manual review.
