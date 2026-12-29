# VISITME onboarding emails and Brevo automation plan

## Email 1: transactional welcome

Sent once after a member confirms their email address. This is a service message about the new VISITME account, not a marketing campaign. The transactional send is protected by a stable event UUID idempotency key.

The draft HTML is in `welcome-email.html`. It uses the live VISITME URL and a short, child-readable safety reminder. It contains no promotional claims, no invented social proof and no unsubscribe link because it is purely transactional.

**Do not send yet.** The connected Brevo account has one active sender on a free Gmail domain and no authenticated sending domains. Brevo's guidance warns that Gmail/Yahoo may reject or bounce mail from unauthenticated/free-mailbox senders. A verified sender domain is required before live delivery can be enabled.

## Brevo contact synchronization

- Production: add confirmed members to `VISITME Members` (list ID `5`).
- VISITME-TEST: use a separate dedicated test list. The worker blocks list ID `5` unless the explicit production-only `BREVO_ALLOW_PRODUCTION_LIST=true` flag is set.
- Update only the `FIRSTNAME` attribute when available.
- Do not set or overwrite `OPT_IN`; preserve any existing contact preference.
- Do not import the existing VISITME member base in bulk.
- The transactional welcome is sent separately from marketing automation.

The account has an existing boolean `OPT_IN` attribute. A generated filter for `OPT_IN is true` is available for the workflow's conditional split.

## Follow-up automation: opt-in only

Proposed workflow:

1. Trigger: contact added to list ID `5`.
2. Conditional split: `OPT_IN = true`.
3. False branch: end without sending anything.
4. True branch:
   - Wait 2 days; send a short profile-completion guide.
   - Wait 3 more days; send a people-and-places discovery guide.
   - Wait 5 more days; send safe connection and invitation guidance.
   - End. A lower-frequency monthly digest can be considered later if the app has useful, accurate activity data.

The follow-up emails must include an unsubscribe mechanism and respect Brevo's blacklist state. The automation must remain a draft until the consent flow exists in VISITME, the content is approved, and the sender domain is authenticated.

## Current product limitation

VISITME does not yet have a member-facing email-updates preference control. Therefore no member can currently grant or withdraw marketing-email consent through the app. Do not activate the follow-up workflow until that consent control and its backend enforcement are implemented and tested.

## Current account blockers

- No authenticated sending domain.
- No transactional or automation templates saved yet.
- No Brevo API key provisioned to the Supabase Edge Function.
- No onboarding worker invocation token configured in Supabase and GitHub Actions.
- No VISITME-TEST GitHub Actions secrets configured.

These blockers do not affect existing signup, sign-in, confirmation, password recovery or the live Render app.
