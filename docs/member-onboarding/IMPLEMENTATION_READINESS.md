# VISITME member onboarding — implementation readiness

**Checked:** 2026-12-29  
**Status:** Read-only validation complete; implementation and production release are not yet authorized by technical readiness.

## Registration flow confirmed in source

The live-source registration path is in `src/components/AuthPanel.tsx`:

1. The user submits the existing name, email and password fields.
2. Signup calls `supabase.auth.signUp()`, passing the trimmed full name as `options.data.display_name`.
3. If email confirmation is enabled and no session is returned, the current screen switches to sign-in and offers the existing resend-confirmation action.
4. Sign-in, password recovery and confirmation resend are separate existing paths.

The current `src/lib/AuthContext.tsx` manages session state and password recovery; it does not currently dispatch an onboarding event.

Production Supabase inspection confirmed the existing profile trigger:

```sql
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION handle_new_user()
```

The `public.handle_new_user()` function creates the profile from `raw_user_meta_data.display_name` (with existing fallbacks). It is a SECURITY DEFINER function with an empty search path.

**Integration rule:** do not modify the approved auth UI or change the existing profile trigger's responsibility. The onboarding event must detect both an account that is already confirmed at insert and a later transition to confirmed. It must be idempotent, and provider failure must never block signup, confirmation, sign-in or recovery.

## Production scheduler and preferences findings

Read-only inspection of the production project found:

- `supabase_vault` is enabled.
- `pg_cron` and `pg_net` are not present in the inspected extension inventory.
- The existing `on_auth_user_created` trigger remains the only non-internal trigger on `auth.users`.
- No email-consent or email-preference table/column was found in the inspected `public` and `private` schemas.
- Existing Edge Functions are not to be repurposed for onboarding.

The repository already contains a separate, scheduled GitHub Actions workflow for Resource Guardian. It invokes its own Edge Function with a dedicated request token; the Edge Function uses its own server-side Supabase service-role credential. This proves that the repository already has a working pattern for scheduled, authenticated Edge Function invocation without `pg_cron` or `pg_net`.

**Proposed scheduler:** a separate onboarding GitHub Actions workflow, with a conservative hourly schedule and manual dispatch, calling only the new onboarding worker. Use a new, dedicated onboarding invocation secret; do not reuse the Resource Guardian token. The Brevo Contacts API key remains only in the new Edge Function's server-side secrets. Before adding the workflow, verify the repository's available Actions minutes and confirm the schedule's expected latency is acceptable. Do not enable extensions or add a new paid service as a workaround.

## Brevo account readiness

Read-only Brevo checks confirmed:

- The target list `VISITME Members` exists (list ID `5`).
- The list currently reports zero contacts.
- One active sender is available.
- Marketing Automation is enabled on the connected Free plan; the account currently reports 300 send-limit credits.
- No existing automation workflows were found.
- No active email templates were found.

The Brevo account is connected and usable for inspection. A separate Contacts API key has not been provisioned into Supabase Edge Function secrets. The SMTP relay credential and marketing tracker key are not substitutes for a Contacts API key.

## Agreed architecture

1. Detect confirmation, not merely initial signup.
2. Enqueue a minimal confirmed-member event into a private, deduplicated outbox.
3. Process events server-side in bounded batches with safe claiming, idempotent contact upsert, retry/backoff and a failed-event state.
4. Add the confirmed member to Brevo list ID `5`.
5. Trigger a Brevo welcome journey from the list-add event.
6. Treat the initial welcome as service onboarding; send later tutorial and connection guidance only after explicit opt-in and with a working unsubscribe/preference mechanism.
7. Never send the existing member base in bulk during rollout.

The queue must contain only the Auth user UUID, event type, timestamps, attempt count, status, next retry time and a short non-sensitive error code. Do not store passwords, tokens, provider keys, location data or unnecessary profile fields.

## Current release blockers

1. **Migration reconciliation:** production has 44 migration records, GitHub `main` has 45 migration files, and the supplied archive has 24. The archive's schema baseline is empty. Eight timestamp-paired migration bodies need provenance and content comparison; one main-only migration must be classified. No onboarding migration may be applied until the authoritative schema baseline and migration history are reconciled.
2. **Scheduler:** the existing GitHub Actions pattern is viable, but the workflow frequency and Actions-minute budget must be checked before implementation.
3. **Consent:** no existing email preference model was found. Define an explicit opt-in state and unsubscribe/suppression behavior for non-essential follow-up emails.
4. **Brevo content:** no templates or workflows exist yet. Agree the welcome email's name, subject, sender and content; create it inactive, test it, then validate a draft automation. Never activate it without a separate explicit approval.
5. **Secrets:** provision a dedicated Brevo Contacts API key directly in Supabase Edge Function secrets only when ready. Never paste it into chat, Git or Vite variables.

## Verification required before release

- Run the new database and Edge Function work only in the isolated VISITME-TEST project first.
- Prove duplicate insert/update events cannot create duplicate welcome journeys.
- Test immediate confirmation, delayed confirmation, resend-confirmation, repeated sign-in, worker concurrency, provider outage, retries and permanent failure.
- Verify that Brevo failure never blocks any Auth path.
- Verify optional email consent, unsubscribe and suppression.
- Re-run registration, sign-in, password recovery and resend-confirmation regression checks.
- Obtain explicit approval before any production migration, secret wiring, Edge Function deployment or automation activation.

## Production protection

The Render production site remains on branch `main`. Do not change the Render deployment branch. Do not alter the live auth screens, profile creation behavior, Supabase production schema, SMTP settings or existing Edge Functions during the architecture/readiness phase.
