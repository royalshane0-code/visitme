# VISITME member onboarding — integration structure

**Status: architecture only. No application, database, Brevo workflow, or production changes are made by this document.**

## Goals

- Add newly confirmed VISITME members to the dedicated Brevo list **VISITME Members** (list ID **5**).
- Send a useful welcome communication without making signup dependent on Brevo.
- Offer optional getting-started guidance and connection tips only where the member has given the required consent.
- Keep the solution on existing Supabase and Brevo free-tier capabilities, subject to a final account-limit check.
- Preserve the current live app, its approved auth screens, and existing authentication behavior.

## Existing flow — preserve unchanged

1. `AuthPanel.tsx` validates the entered name, email, and password.
2. Signup calls `supabase.auth.signUp()` with `display_name` in user metadata.
3. Supabase Auth creates the auth user.
4. The existing `on_auth_user_created` trigger calls `public.handle_new_user()`, which creates the profile using `display_name`.
5. When email confirmation is enabled, the user completes the existing confirmation flow.

**Do not add a Brevo request to the browser or make signup wait for an email provider.** The login, recovery, resend-confirmation, and registration UI should remain untouched for this integration.

## Proposed architecture

### 1. Confirmed-member event

Observe the Auth user becoming confirmed, not just the initial unconfirmed signup. Handle both cases:
- the account is already confirmed at insertion; and
- confirmation is recorded later through an update.

The event must be idempotent (one logical welcome journey per user). Existing users must not be bulk-imported or sent messages as part of initial rollout.

### 2. Private durable outbox

A narrowly scoped table in a non-exposed schema records a minimal event:
- Auth user UUID;
- event type (confirmed-member);
- creation and processing timestamps;
- attempt count and next retry time;
- status and a short, non-sensitive error code.

Use a unique constraint for the user/event pair. Do not store passwords, access tokens, SMTP credentials, or unnecessary profile data. RLS/privileges must prevent public and authenticated clients from reading or writing the outbox.

The Auth trigger should only enqueue the event. It must not call Brevo synchronously, and failure to enqueue/notify must not abort signup or confirmation. This needs explicit design/testing against the current trigger security model.

### 3. Server-side worker

A dedicated Supabase Edge Function processes pending outbox events:
- authenticates the scheduled invocation with a server-only secret;
- claims a bounded batch safely to avoid concurrent duplicate processing;
- reads the confirmed member's email and display name server-side;
- calls Brevo's Contacts API to create/update the contact in list ID 5;
- uses an idempotent upsert strategy and records success;
- retries transient failures with bounded exponential backoff;
- moves repeated failures to a visible dead-letter/failed state for review.

Brevo API credentials belong only in Supabase Edge Function secrets. The existing SMTP key is not an API key and must not be reused for the Contacts API. No key is placed in Vite variables, Git, SQL, logs, or chat.

### 4. Scheduling and reliability

Preferred approach: Supabase-hosted scheduling invokes the worker on a modest interval, using supported existing extensions and a Vault-managed invocation secret. Before implementation, inspect whether `pg_cron`, `pg_net`, and Vault are already enabled and verify the current project plan/limits. Do not enable extensions or schedule jobs until migration reconciliation and a tested rollback plan are complete.

The worker must be safe if invoked more than once. A provider outage should delay onboarding emails, never block account creation.

### 5. Brevo contact and messaging model

- Target list: **VISITME Members**, ID **5**.
- Sync only newly confirmed accounts after rollout; do not import historical accounts without a separate approval.
- Use stable contact attributes only where necessary (for example display name and consent state). Do not send sensitive profile, location, or child-related information to Brevo.
- Keep the welcome/service message separate from optional engagement messages.
- Optional tutorial and connection-tip messages (for example day 1, day 3, and day 7) require explicit opt-in and a working unsubscribe/preference mechanism.
- Stop optional reminders after unsubscribe or when the member's preferences say no. Do not infer consent from creating an account or joining the list.
- Keep frequency low; avoid repeated “no new friends” messaging that could feel pressuring. Use supportive, non-judgmental language.
- Account for younger members: avoid collecting additional personal data, avoid behavioral profiling, and keep communications suitable for a broad age range.

## Security and privacy requirements

- Never use `raw_user_meta_data` as an authorization source.
- Never expose Supabase service-role/secret keys or Brevo API keys to the browser.
- Use a private schema for internal queue/outbox objects; no public Data API grants.
- Verify webhook/worker authentication independently; do not disable JWT verification without a documented alternative authentication check.
- Do not include email addresses or provider credentials in logs.
- Protect against duplicate events, concurrent workers, retries, and partial provider failures.
- Provide an unsubscribe path for optional engagement emails and keep suppression state authoritative.
- Do not add a database trigger that performs synchronous external HTTP.

## Release gates

1. **Migration reconciliation first.** The repository's `supabase/MIGRATION_RECONCILIATION.md` documents production/source migration body mismatches and missing source files. Do not add or apply a production migration until the authoritative schema baseline and migration history are reconciled.
2. Inspect production extension availability and existing Auth trigger/function ownership without modifying them.
3. Confirm Brevo API access and Free-plan automation/contact limits. Create an API key in Brevo only when ready; enter it directly into Supabase Edge Function secrets, never into chat or Git.
4. Implement the outbox, trigger, worker, consent/preference model, tests, and rollback in a feature branch.
5. Test on isolated Supabase test project and a test Brevo list/contact before any production wiring.
6. Verify signup, email confirmation, login, recovery, and resend-confirmation are unchanged; simulate Brevo downtime, retries, duplicates, and unsubscribe.
7. Deploy the Edge Function and apply any approved production migration only after explicit release approval. Keep Render production branch `main`; do not change it as part of this work.

## Explicitly out of scope

- Rebuilding or restyling the auth screens.
- Sending emails to existing VISITME members by default.
- Sending optional engagement emails without consent.
- Changing SMTP settings or replacing Supabase Auth confirmation emails.
- Activating a Brevo automation before its trigger, templates, sender, consent rules, and test behavior are verified.
- Any paid plan, custom domain, or new paid service.

## Current blockers

- Production and repository migration histories are not yet reconciled; the existing reconciliation report is the source of truth for this release blocker.
- Brevo API key for Contacts API has not yet been provisioned/stored in Supabase secrets.
- Brevo welcome/onboarding templates and workflow have not yet been created or tested.
- Existing user consent/preferences model has not yet been inspected and approved for optional email guidance.


## Live production inspection — 2026-12-29

Read-only checks against the production Supabase project confirmed:

- Production migration history currently contains **44 records**, not the 34 stated in the older reconciliation report. The report must be refreshed before it is used as the current count.
- The existing Auth trigger is still exactly `AFTER INSERT ON auth.users EXECUTE FUNCTION handle_new_user()`. It is responsible for profile creation. No new onboarding trigger was installed.
- The live extension inventory includes `supabase_vault`, but does not show `pg_cron` or `pg_net`. Therefore the originally suggested scheduled outbox worker cannot be assumed available. A scheduler choice must be proven on the current Free project before design is finalized; do not enable extensions or create schedules as part of inspection.
- Existing Edge Functions are active, including `resource-guardian` with its own non-JWT authentication approach. Do not repurpose or overwrite it.
- Read-only information-schema inspection did not find an existing consent or email-preference table/column in the inspected `public` and `private` schemas. Optional onboarding email consent therefore needs an explicit, narrowly scoped design and must not be inferred from account registration.
- No onboarding queue, Brevo worker, or Brevo workflow was installed or activated by this inspection.

## Updated owner / engineering responsibilities

**Owner actions only when requested:** create a Brevo Contacts API key and enter it directly into Supabase Edge Function secrets through the secure dashboard; approve any production release. Never paste the key into chat or GitHub.

**Engineering actions:** refresh migration evidence, reconcile source and production without changing live schema, define consent/preferences, implement the private queue and worker, write tests, prepare Brevo templates/workflow, and present a release candidate. No owner action is needed for the current read-only investigation.


## Recovery archive reconciliation — 2026-12-29

The user supplied `visitme-supabase-recovery-20261223.zip`. It is readable and contains 27 archive entries:
- 24 SQL files under `migrations/`;
- `config.jsonc`;
- `schema-baseline.sql`, which is **0 bytes**;
- `.gitignore`.

Comparison against live `supabase_migrations.schema_migrations` (via Supabase migration listing) and the GitHub `main` tree:

- ZIP archive: **24** migration files.
- Production history: **44** migration records.
- GitHub `main`: **45** migration files.
- All 24 ZIP migration filenames are present in production history and in `main`.
- Production has **20** recorded migrations not present in the ZIP.
- GitHub `main` has **one** migration filename not recorded in production: `20261223164756_allow_admin_grant_audit_action.sql`.
- Eight production migration names differ from their corresponding `main` filenames only in the timestamp prefix. These pairs require SQL-body comparison and provenance review; do not assume they are equivalent solely from their descriptive suffixes:

| Production history | GitHub main |
| --- | --- |
| `20261226015345_harden_storage_visibility_and_safety_grants` | `20261224150000_harden_storage_visibility_and_safety_grants` |
| `20261226015350_report_case_management_foundation` | `20261224170000_report_case_management_foundation` |
| `20261226015355_report_moderator_permissions_notifications_enforcement` | `20261224180000_report_moderator_permissions_notifications_enforcement` |
| `20261226015406_fix_service_role_jwt_claim_guard` | `20261225030000_fix_service_role_jwt_claim_guard` |
| `20261226015411_normalize_remaining_service_role_guards` | `20261225031500_normalize_remaining_service_role_guards` |
| `20261226153858_discovery_collections` | `20261226162000_discovery_collections` |
| `20261227014909_anon_featured_discovery_media` | `20261226172000_anon_featured_discovery_media` |
| `20261227030145_visit_invitations` | `20261227030000_visit_invitations` |

The remaining 12 production-only filenames in the ZIP gap are:
- `20261223121836_resource_guardian_ledger`
- `20261223155416_account_safety_controls_and_enforcement`
- `20261223155654_safe_account_deletion_and_admin_audit_foundation`
- `20261223155808_protect_visitme_admin_accounts`
- `20261223155909_harden_admin_role_check_as_invoker`
- `20261223155925_snapshot_member_labels_for_safety_controls`
- `20261223160816_hide_blocked_member_comments`
- `20261223161004_enforce_active_accounts_and_immediate_suspension`
- `20261223161243_release_storage_ownership_before_account_deletion`
- `20261223161346_expose_admin_audit_to_active_admins`
- `20261224130512_secure_connection_lifecycle_and_notifications`

Correction: the list above contains 11 named entries; the remaining production-only entry is `20261226015345_harden_storage_visibility_and_safety_grants`, which is already included in the timestamp-pair table. Thus the production-only set excluding timestamp-paired names contains 11 entries, not 12.

**Decision:** this archive does not provide a complete baseline. Do not run `db push`, `migration repair`, `db reset`, or apply any reconstructed migration to production. The next reconciliation task is to fetch and compare SQL bodies for the timestamp-paired files, inspect the production-only migration bodies from the authoritative source/recovery material, and determine whether the single main-only migration was intentionally unapplied or superseded. Only after this should a clean source history be prepared. No production changes were made during this reconciliation.
