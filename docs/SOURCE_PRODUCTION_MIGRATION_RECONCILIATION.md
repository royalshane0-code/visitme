# VISITME source-to-production migration reconciliation

Audit date: 2026-12-24
Source: `main` at audit time
Production: Supabase project `eoglvwystpfmvmcyxjgk`

## Comparison

- Source migration files: 36
- Production migration history rows: 35
- Exact version matches after filename alignment: 35
- Source-only versions: 1
- Production-only versions: 0

## Differences

### Same logical migration, different version

Source file now aligned to production:
`20261224130512_secure_connection_lifecycle_and_notifications.sql`

Production history:
`20261224130512_secure_connection_lifecycle_and_notifications`

The source migration file has been renamed to the version recorded in production after read-only verification of the deployed functions, pending-pair index, connection policies and notification trigger. This is a repository filename reconciliation only; it does not replay SQL or alter production migration history.

### Source-only migration

`20261223164756_allow_admin_grant_audit_action.sql`

This migration changes the private admin audit action constraint to include `admin_grant`. Its version is absent from production migration history, but a live read-only inspection confirmed that the production constraint already includes `admin_grant`. Therefore, its effect is present even though its migration-history row is missing. Do not replay it or assume the history row proves it was not applied. The origin of the schema change (manual application versus inclusion elsewhere) still needs to be established and reconciled safely.

## Matching migrations

The remaining 34 unchanged migration versions, plus the aligned connection lifecycle migration, are present in both the source migration directory and production migration history.

## Important follow-up

The remaining unresolved mismatch is `20261223164756_allow_admin_grant_audit_action.sql`: its version is absent from production migration history, although the live constraint already includes `admin_grant`. Its schema effect is present but the history row is missing. Establish whether it was applied manually or by another mechanism, then plan any migration-history repair separately with a backup and explicit approval. Do not replay it or edit the production history table ad hoc.

## Safety patch on `feat/master-safety-system`

- Add a migration that aligns private post-media reads with post moderation status and audience visibility.
- Restrict `user_blocks` client grants to authenticated SELECT/INSERT/DELETE, with existing owner-scoped RLS retained.
- Restrict `reports` client grants to authenticated SELECT/INSERT, with existing reporter-scoped RLS retained.
- Add pgTAP assertions for these grant and policy expectations.
- No production migration was applied during this audit.
