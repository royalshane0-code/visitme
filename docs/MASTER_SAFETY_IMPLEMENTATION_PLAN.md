# VISITME master safety system — repository audit and implementation plan

Audit date: 2026-12-24
Source branch: `main`
Implementation branch: `feat/master-safety-system`
Production Supabase project: `eoglvwystpfmvmcyxjgk`

## 1. Existing architecture

- React 18, TypeScript, Vite and Supabase.
- Existing Edge Functions: `create-post`, `moderate-comment`, `manage-accounts`, `resource-guardian`.
- Existing core tables cover profiles, connections, blocks, posts, post media, comments, reactions, groups, conversations, messages, notifications, reports, saved places, member places and resource-cleanup ledgers.
- Private tables cover admin users/audit, suspended accounts and post/comment moderation events.

## 2. Existing safety foundations

- Posts and comments pass through server-side Edge Functions and are held pending review when moderation signals are raised.
- Private messages are not sent to the external public-content moderation provider.
- Idempotency keys, server-side comment/post rate limits and normalization of some evasion patterns exist.
- Block, mute and restrict controls exist, with database RLS policies on profiles, posts, comments, messages and connections.
- Connection request/response transitions are server-side RPCs. Acceptance is blocked when either party is blocked or suspended; decline/cancel remain available.
- Account suspension, deletion and admin audit foundations exist.
- Resource Guardian inventories storage references and has a seven-day quarantine workflow.

## 3. Confirmed gaps against the master specification

### Reporting and moderator operations
- A `reports` table exists with reporter, reported user, post/comment references, reason, details and status.
- Reporter-only read and self-report insert RLS policies exist.
- No report-submission UI or moderator case-management interface was found in the current component inventory.
- Existing administrator tools list members, suspend/delete accounts and show an admin audit log; they are not a full report-review, evidence, appeal or dictionary-validation workflow.
- The current report schema does not cover every requested target type (messages, stories, invitations, groups/events and media references).

### Moderation engine
- Public moderation currently covers posts and comments.
- The two Edge Functions contain similar provider calls, normalization and threshold decisions rather than a shared category engine.
- Current decisions principally resolve to allow or review; the full contextual ALLOW/WARN/BLOCK/REVIEW policy, versioned category registry, appeals and language-level quality metrics are not implemented.
- No verified language dictionary system was found. Provisional local-language candidates must remain unverified until native review.
- No evidence was found of moderation for profile bios, stories, events, reviews, invitations or business descriptions.

### Relationships, privacy and safety
- Block/mute/restrict controls exist, but there is no complete Best Friends mutual-consent workflow.
- The live database inventory contains no age-group/guardian tables or visit-invitation lifecycle tables.
- `StoryGallery` is a UI component, but there is no stories table in the live database inventory.
- Settings cover profile visibility/discoverability, two connection-notification preferences, password change, block/mute/restrict and account deletion. The complete privacy matrix, session management, revoke-all-sessions and MFA workflows were not found.
- Avatar and profile-cover buckets are public. The profile UI explicitly warns that profile visibility does not make those photos private; this remains an intentional but important privacy limitation until separately redesigned and tested.

### Security configuration findings
- The live security advisor reported leaked-password protection disabled. This is an Auth configuration item requiring a deliberate settings change and verification.
- Five RLS-enabled internal tables have no policies: moderation-event tables, suspended-account records and Resource Guardian ledgers. The live privilege inventory showed service-role-only access for these tables; do not add client policies merely to silence the advisor.
- Nine foreign-key indexes were reported missing by the performance advisor. Review individually before adding.
- The post-media Storage SELECT policy previously allowed any authenticated reader to access media for any approved post without matching its audience visibility. This is the first correction in this branch.
- Client grants on `reports` and `user_blocks` were broader than the intended client operations. This branch narrows them while retaining the existing RLS owner/reporter rules.

## 4. Source-to-production migration reconciliation

- At audit time: 36 source migration files, 35 production history rows, 34 exact version matches.
- `20261224100000_secure_connection_lifecycle_and_notifications.sql` corresponds to production history entry `20261224130512_secure_connection_lifecycle_and_notifications`. The production functions, pending-pair index and connection RLS policies were inspected and match the source migration's intended behavior.
- `20261223164756_allow_admin_grant_audit_action.sql` is absent from production migration history, but the live `admin_audit_log_action_check` constraint already includes `admin_grant`. The schema effect exists while the migration-history row is missing.
- Do not replay either migration or rewrite the production history table ad hoc. The origin and formal history reconciliation must be established separately.
- Details: `docs/SOURCE_PRODUCTION_MIGRATION_RECONCILIATION.md`.

## 5. Implementation sequence

1. **Audit and migration reconciliation:** completed for the initial repository/database inventory; migration-history discrepancies documented.
2. **Database and Storage hardening:** first correction implemented on this branch; verify with pgTAP and full replay.
3. **Relationship protection:** verify every connection, request and notification path; then implement any missing mutual-consent lifecycle.
4. **Mute/block/restrict and privacy:** trace each interaction and enforce controls server-side across all relevant surfaces.
5. **Unified moderation core:** centralize normalization, categories, decisions, evidence metadata and ruleset versioning without duplicating provider integrations.
6. **Multilingual support:** add dictionary schema and tooling; activate only entries with appropriate native review and status.
7. **Scam/phishing/fraud:** add risk signals and safe URL handling without treating every external link as malicious.
8. **Spam/harassment:** centralize configurable rate limits, duplicate/burst detection and contextual escalation.
9. **Child, identity and visit safety:** first design age eligibility, guardian and escalation workflows; do not imply age verification from date of birth alone.
10. **Reports/moderation console:** core workflow, granular moderator roles, privacy-limited notifications and reversible content/account enforcement hooks implemented on the safety branch; member message entry point and end-to-end security/accessibility validation remain.
11. **Account security:** evaluate supported MFA/session/revocation and authentication protections; do not claim capabilities until verified.
12. **Notifications and appeals:** integrate preference-aware safety notifications and review/appeal status.
13. **Regression/accessibility:** test RLS and direct API bypass, all interaction paths, false-positive cases, mobile/desktop and assistive technology.
14. **Release readiness:** final security audit, documented limitations, backup/rollback plan and explicit deployment approval.

## 6. Design and operational guardrails

- Preserve the existing locked Welcome, Login, Home, background, hero, carousel, Discovery hero and Profile cover surfaces.
- Do not introduce paid services without explicit approval.
- Do not send private message content to public moderation providers.
- Never treat unverified local-language candidates as automatic rejection rules.
- Do not use automated model output alone for severe account penalties.
- No production migration, destructive operation, merge to `main` or deployment is authorized by this branch audit.


## 7. Reporting and moderator workflow — source-only implementation

The first reporting/case-management foundation is implemented on `feat/master-safety-system`. It is not deployed and the migration has not been applied to production.

- Member-facing report actions are available in the People directory and on community posts/comments/replies. The dialog collects a reason and optional context, and uses a client-generated request ID for safe retries.
- The server-side `report-case-management` Edge Function validates the signed-in member, validates access to post/comment/message targets through the caller's RLS context, prevents self-reporting, applies a five-reports-per-rolling-ten-minute per-member limit, and records only the specifically selected item. Idempotent retries do not consume another rate-limit slot.
- Current member-facing report targets: members, posts, comments and replies. The endpoint also supports a member-selected private message; no conversation transcript is collected. A dedicated message UI entry point remains to be integrated.
- The existing `public.reports` table is extended with typed target, assignment, resolution, timestamps and idempotency fields. Direct client INSERT is revoked; member submission goes through the Edge Function. Members receive a privacy-limited status view that omits reporter identity, report details, moderator notes and evidence.
- Case events, evidence snapshots and appeals are stored in separate RLS-enabled `private` tables. No anon/authenticated table grants are given. Narrow public-schema RPC wrappers reject all callers except the service role.
- The restricted moderator console is added to Account Safety settings and is shown only to members with `case_view`. It supports queue filtering, evidence review, event history, permission-gated case assignment/status/decision, appeal queue and appeal decisions. Moderator-role management is restricted to administrators and assigned safety administrators.
- Case transitions and their immutable audit events are atomic. Appeal submission and decisions are also audited atomically. An accepted appeal reopens the case, requires a different moderator from the original decision-maker, and restores content hidden by that case if no later moderation decision superseded it.
- Moderator permissions are explicit: `case_reviewer` (case viewing/decisions), `case_lead` (case assignment, appeal decisions and confirmed-content hiding), and `safety_admin` (all of the above plus account suspension and moderator-role management). Existing active administrators retain full access. Private role assignments and role-change audit events are inaccessible to member clients.
- Case status, appeal outcome and moderator assignment notifications use the existing notifications system. Payloads contain generic messages and status only; they do not disclose evidence, report details or the other participant's identity.
- Enforcement is gated behind a resolved `policy_violation` decision and a separate permission check. `hide_content` changes a post/comment to the existing `blocked` moderation state and records its previous state for appeal reversal. `suspend_account` delegates to the existing audited account-suspension workflow; moderators cannot suspend themselves or peer moderators. Account deletion is not exposed as a case-enforcement action.
- Regression coverage currently contains 32 pgTAP assertions covering report grants, private evidence/appeal boundaries, RPC authorization, appeal behavior and rate-limit boundaries. Full migration replay, frontend build/lint/typecheck, dependency audit, Deno Edge Function type-check and responsive browser smoke all passed on functional source commit `7a0af618229e3830d727b7d96bbf7dac944a5c5a` (PR verification run `51611559262`; separate migration replay and Edge Function checks also passed).
- Remaining work before this milestone is complete: integrate the message-report action into a real member-facing messaging screen. Repository inspection found the `messages`/`conversations` data model and server-side selected-message reporting, but no messaging view or route in the current application component tree; do not add an isolated report button that cannot be reached from a message. Also complete end-to-end member/moderator flows with test identities, direct-API/RLS bypass tests and accessibility regression checks. Additional target types such as stories/events/reviews should be added when their data models exist.
