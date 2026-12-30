# VISITME migration-history reconciliation

**Checked:** 2026-12-29
**Scope:** source and migration-ledger reconciliation only. Production schema and migration ledger were not changed.

## Counts and baselines

| Source | Migration count | Finding |
|---|---:|---|
| Production Supabase | 44 | Current production ledger |
| GitHub `main` | 45 | Contains one additional migration file |
| Recovery archive `visitme-supabase-recovery-20261223.zip` | 24 | All 24 SQL migration files match the first 24 files on `main` byte-for-byte by Git blob SHA |
| VISITME-TEST before onboarding | 42 | Older baseline; includes `allow_admin_grant_audit_action`, but lacks three later discovery/invitation migrations |
| VISITME-TEST after onboarding | 46 | Its 42 pre-onboarding records plus the four isolated onboarding migrations listed below; not a full production schema mirror |

The TEST schema is not a complete mirror of production. The onboarding changes use only the shared Auth and profile structures, plus new isolated onboarding objects. The three unrelated newer production migrations were not replayed into TEST because its migration versions are independently timestamped and replaying the old files now would create another history mismatch.

## Eight timestamp/name pairs reconciled

The SQL stored in production's `supabase_migrations.schema_migrations.statements` was compared with the matching SQL files on GitHub `main`.

| Production ledger version | GitHub `main` migration file | Comparison |
|---|---|---|
| `20261226015345` | `20261224150000_harden_storage_visibility_and_safety_grants.sql` | Byte-identical |
| `20261226015350` | `20261224170000_report_case_management_foundation.sql` | Byte-identical |
| `20261226015355` | `20261224180000_report_moderator_permissions_notifications_enforcement.sql` | Byte-identical |
| `20261226015406` | `20261225030000_fix_service_role_jwt_claim_guard.sql` | Byte-identical |
| `20261226015411` | `20261225031500_normalize_remaining_service_role_guards.sql` | Byte-identical |
| `20261226153858` | `20261226162000_discovery_collections.sql` | Same SQL; production statement has no final newline |
| `20261227014909` | `20261226172000_anon_featured_discovery_media.sql` | Same SQL; production statement has no final newline |
| `20261227030145` | `20261227030000_visit_invitations.sql` | Byte-identical |

These are timestamp/name differences, not eight missing schema changes. Do not replay or rename them to make the counts look equal.

## One additional migration on GitHub `main`

File:

`20261223164756_allow_admin_grant_audit_action.sql`

- Its migration-history row is absent in production.
- The production constraint `private.admin_audit_log_action_check` already includes `admin_grant`.
- The file itself drops and recreates that same check constraint, so its DDL is idempotent and the resulting production constraint already matches its intended result.
- VISITME-TEST has a migration record for this file.

**Reconciliation decision:** classify this as a pending production ledger entry whose schema effect is already present. Do not manually insert into Supabase's internal migration ledger. During a separately approved production migration release, allow the existing idempotent migration to run in chronological order and record itself normally. This work has not been run against production.

## Onboarding migrations applied to VISITME-TEST only

| Version | Name | Purpose |
|---|---|---|
| `20261229122235` | `member_onboarding_outbox` | Private queue, confirmation triggers, worker claim/update RPCs |
| `20261229122717` | `member_onboarding_outbox_nullable_schedule` | Allows completed/contact-synced events to have no retry timestamp |
| `20261229123559` | `member_onboarding_recover_exhausted_locks` | Moves exhausted stale worker leases to dead/review instead of leaving them stuck in processing |
| `20261229152047` | `member_onboarding_independent_retry_budgets` | Gives contact synchronization and welcome delivery separate eight-attempt budgets |

Production has no onboarding migration or schema change.

## Security verification in VISITME-TEST

- The queue lives in the non-exposed `private` schema with RLS enabled and no client policies.
- Anonymous and authenticated roles have no table read privilege.
- Anonymous and authenticated roles cannot execute the worker claim RPC.
- `service_role` can execute the RPCs.
- The trigger function is in `private`, SECURITY DEFINER, and uses an empty search path.
- No onboarding SECURITY DEFINER function appeared in the Security Advisor's public/anonymous callable warnings.
- The private-table RLS-without-policy INFO finding is expected for a server-only queue.

## Trigger and queue integration test

A transaction-scoped SQL test inserted synthetic `.invalid` test accounts, verified the trigger behavior, exercised the claim/update RPCs, and rolled everything back.

- Immediately confirmed account: exactly one queue event.
- Unconfirmed registration: no event.
- Later email confirmation: exactly one event.
- Repeated confirmation update: no duplicate event.
- Worker claim: event and lock token returned.
- Valid lock token: accepted.
- Reused lock token after completion: rejected.
- After rollback: zero synthetic Auth users and zero leftover queue events.

## Production boundary

No production migration, SQL update, migration repair, Edge Function deployment, secret change, SMTP change, or Render configuration change was performed.
