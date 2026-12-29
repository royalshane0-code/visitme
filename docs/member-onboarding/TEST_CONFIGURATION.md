# VISITME-TEST onboarding configuration

This checklist is for **VISITME-TEST only**. Do not use production values.

## 1. Supabase Edge Function secrets

In the VISITME-TEST Supabase project, open **Project Settings → Edge Functions → Secrets** and add:

| Secret | Value |
|---|---|
| `ONBOARDING_WORKER_TOKEN` | A long random token (at least 32 random bytes) |
| `BREVO_API_KEY` | A dedicated Brevo API key with Contacts write access and transactional email send access |
| `BREVO_LIST_ID` | The ID of a dedicated Brevo test list, not production list `5` |

Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not create duplicate values for them.

Do not set `BREVO_ALLOW_PRODUCTION_LIST` in VISITME-TEST. The worker hard-blocks production list ID `5` whenever it is running in VISITME-TEST, even if the flag is accidentally set. Only the production project ref can use list `5`, and it still requires the separate `BREVO_ALLOW_PRODUCTION_LIST=true` flag. Do not set `BREVO_WELCOME_SENDING_ENABLED=true` yet. Leave it unset or false until the sender domain is authenticated, the template is approved and the test plan is signed off. Do not set a template ID until the template exists in Brevo.

## 2. GitHub Actions repository secrets

In the GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `VISITME_TEST_SUPABASE_URL` | `https://ncpljejnpmekacvavyfi.supabase.co` |
| `VISITME_TEST_SUPABASE_PUBLISHABLE_KEY` | The publishable key from VISITME-TEST |
| `VISITME_TEST_ONBOARDING_WORKER_TOKEN` | The exact same random token entered as `ONBOARDING_WORKER_TOKEN` in VISITME-TEST |

Never paste the token or Brevo API key into ChatGPT, GitHub source files, Vite variables, SQL or commit messages.

## 3. First controlled run

After the secrets are in place:

1. Open GitHub Actions → **VISITME Member Onboarding**.
2. Choose **Run workflow** on branch `feat/member-onboarding`.
3. Confirm the workflow's Deno checks pass.
4. Confirm the test-only worker returns an aggregate result without exposing email addresses or user IDs.
5. Check the VISITME-TEST queue and Brevo list 5 for only the synthetic/test contact expected from the test.
6. Remove any test contact from the dedicated test list after verifying the integration.

The current SQL integration test creates synthetic `.invalid` users inside a transaction and rolls them back. It does not call Brevo or send email. A separate Brevo test list and a user-approved test email address are required before testing real contact synchronization.

## 4. Before any real welcome email

- Authenticate a domain that VISITME controls in Brevo.
- Add a sender on that authenticated domain.
- Save and review the welcome template.
- Run a test send only to an address explicitly approved by the user.
- Set `BREVO_WELCOME_TEMPLATE_ID` and only then consider enabling `BREVO_WELCOME_SENDING_ENABLED=true` with separate approval.

## 5. Before any follow-up marketing automation

VISITME must first provide a member-facing email-updates preference and enforce it server-side. The Brevo automation must filter on `OPT_IN = true`, and unsubscribe/blacklist suppression must be respected. Keep the automation inactive until that consent flow is implemented and tested.
