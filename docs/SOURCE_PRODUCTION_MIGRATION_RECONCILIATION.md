# VISITME source-to-production migration reconciliation

Audit date: 2026-12-24
Source: `main` at audit time
Production: Supabase project `eoglvwystpfmvmcyxjgk`

## Comparison

- Source migration files: 36
- Production migration history rows: 35
- Exact version matches: 34
- Source-only versions: 2
- Production-only versions: 1

## Differences

### Same logical migration, different version

Source file:
`20261224100000_secure_connection_lifecycle_and_notifications.sql`

Production history:
`20261224130512_secure_connection_lifecycle_and_notifications`

The source file and production history use the same migration name but different timestamps. Do not replay the source migration against production: the production history indicates the operation has already been applied under its recorded version. Do not rewrite production migration history without a reviewed, recoverable reconciliation procedure.

### Source-only migration

`20261223164756_allow_admin_grant_audit_action.sql`

This migration changes the private admin audit action constraint to include `admin_grant`. It was not present in the production migration history at audit time. It is intentionally not replayed as part of this safety patch. Before applying it, inspect the current production constraint and verify whether any admin-grant workflow depends on it.

## Matching migrations

The remaining 34 migration versions are present in both the source migration directory and production migration history.

## Important follow-up

The production migration history is authoritative for what Supabase records as applied. The source migration directory is authoritative for the repository's intended reproducible history. Their mismatch must be resolved through a dedicated, reviewed migration-history reconciliation—not by replaying potentially non-idempotent SQL or editing the production history table ad hoc.

## Safety patch on `feat/master-safety-system`

- Add a migration that aligns private post-media reads with post moderation status and audience visibility.
- Restrict `user_blocks` client grants to authenticated SELECT/INSERT/DELETE, with existing owner-scoped RLS retained.
- Restrict `reports` client grants to authenticated SELECT/INSERT, with existing reporter-scoped RLS retained.
- Add pgTAP assertions for these grant and policy expectations.
- No production migration was applied during this audit.
