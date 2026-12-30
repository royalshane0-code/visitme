# VISITME-TEST onboarding configuration

This checklist is for **VISITME-TEST only**. Never use production values for this workflow.

## 1. Supabase Edge Function secrets

In the VISITME-TEST Supabase project, the following secrets have been confirmed configured:

| Secret | Configuration |
|---|---|
| `ONBOARDING_WORKER_TOKEN` | Configured; value remains private |
| `BREVO_API_KEY` | Configured; value remains private |
| `BREVO_LIST_ID` | `6` — VISITME Onboarding TEST |
| `BREVO_WELCOME_SENDING_ENABLED` | `false` |

The active `member-onboarding-worker` Edge Function is version **9**. Legacy JWT verification is off; the function authenticates requests using `x-onboarding-worker-token`. Supabase provides its service-role credential server-side. Never paste secret values into ChatGPT, source files, SQL, logs or commit messages.

Do not set `BREVO_ALLOW_PRODUCTION_LIST` in VISITME-TEST. The worker hard-blocks production list ID `5` whenever it runs in VISITME-TEST. Keep welcome sending disabled. Do not configure a welcome template ID or enable sending until the sender domain is authenticated, the template is approved and a separate test-send approval is obtained.

## 2. GitHub Actions repository secrets

The scheduled/manual queue job expects these separate GitHub repository Actions secrets:

| Secret | Value |
|---|---|
| `VISITME_TEST_SUPABASE_URL` | `https://ncpljejnpmekacvavyfi.supabase.co` |
| `VISITME_TEST_SUPABASE_PUBLISHABLE_KEY` | VISITME-TEST publishable key |
| `VISITME_TEST_ONBOARDING_WORKER_TOKEN` | The same token configured as `ONBOARDING_WORKER_TOKEN` in VISITME-TEST |

Their presence cannot be verified from the available GitHub connection. Never expose the token or publishable key in chat or source files.

## 3. Controlled test status (2026-12-30)

- Brevo list **6**, `VISITME Onboarding TEST`, was verified and contains zero contacts.
- The welcome-sending gate is off.
- One explicitly selected test signup remains pending in the VISITME-TEST outbox. It has not been claimed or synchronized.
- A separate older, unidentified event was moved to `review` without deletion or incrementing its attempt counters. It remains preserved for manual review.
- The most recent pull-request workflow run passed Deno format, lint, type-check and unit tests. Its queue-processing job was skipped because the run was a pull-request event, not a `workflow_dispatch` or scheduled event.
- The workflow file defines `workflow_dispatch`, but GitHub only offers manual dispatch for workflow files available on the repository's default branch. This PR's workflow is not yet on `main`; do not confuse **Re-run jobs** with **Run workflow**.
- The connected GitHub/Supabase tools do not provide a direct workflow-dispatch or Edge Function invocation action. Do not claim the worker ran unless a real scheduled/manual run and its resulting queue state are verified.

The next safe integration test is a single controlled worker invocation against VISITME-TEST and list 6, with welcome sending disabled. Afterward verify that only the approved test signup has a contact-sync timestamp and that no welcome-send or sent timestamp exists. Do not manually create the Brevo contact; that would bypass the integration being tested.

## 4. Before any real welcome email

- Authenticate a domain that VISITME controls in Brevo.
- Add a sender on that authenticated domain.
- Save and review the welcome template.
- Obtain explicit approval for any test email recipient and test send.
- Set `BREVO_WELCOME_TEMPLATE_ID` only after the template exists and has been approved.
- Enable `BREVO_WELCOME_SENDING_ENABLED=true` only with separate approval.

## 5. Before any follow-up marketing automation

VISITME must first provide a member-facing email-updates preference and enforce it server-side. The Brevo automation must filter on `OPT_IN = true`, and unsubscribe/blacklist suppression must be respected. Keep the automation inactive until that consent flow is implemented and tested.
