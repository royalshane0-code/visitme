# VISITME production/source migration reconciliation

**Status: not release-cleared.** This report is read-only evidence gathered from the production Supabase catalog and the feature branch. It is not permission to apply or repair migrations.

## Migration history

Production reports 34 applied migration records. Before the connection work, the feature branch contained 25 SQL migration files. The production history contains these nine migration names that do not have corresponding source files:

| Production version | Production migration |
| --- | --- |
| 20261220072734 | visitme_core_platform_schema |
| 20261220072752 | visitme_security_and_maintenance_hardening |
| 20261220072813 | visitme_query_performance_indexes |
| 20261220072830 | visitme_realtime_and_feed_index |
| 20261220073344 | visitme_group_membership_rls_recursion_fix |
| 20261220073517 | visitme_post_media_ownership_policy |
| 20261221051210 | secure_conversation_membership_and_messages_rls |
| 20261221051306 | resolve_messaging_rls_policy_recursion |
| 20261221085210 | lock_down_public_post_view_count_rpc |

Several source migrations have different timestamps from the production records. The source file `20261222120100_profiles_discovery_realtime.sql` also differs in name from production's `include_profiles_in_discovery_realtime`. A filename match is not proof that the SQL contents are equivalent.

The owner-provided recovery ZIP has now been inspected and passes ZIP integrity validation. It contains 24 SQL migration files whose version/name pairs match the first 24 production history records exactly. This recovers candidate source bodies for the nine files absent from the branch under their original names.

However, filename/history agreement does not prove that the archived SQL bytes are the exact bytes executed in production. A Git blob comparison found 15 body mismatches:
- 11 archived files have differently timestamped counterparts in the feature branch, and all 11 bodies differ.
- Four files exist under the same original filenames in the feature branch, and all four bodies differ.
- Nine archived files have no corresponding differently named counterpart in the feature branch.

The archive's `schema-baseline.sql` is empty (0 bytes), so it is not a usable production schema export. The ten later production migrations (20261223121836 through 20261223161346) are represented in the feature branch.

Do not blindly copy the 24 archived files into the live migration directory or retain renamed counterparts as separate unapplied versions. The original version IDs are already recorded in production; a second timestamped copy could be replayed as a new migration. Keep the archive as recovery evidence until every body difference is explained and a schema baseline is independently captured.

## Production catalog evidence

Read-only catalog inspection confirmed:

- 23 public base tables, including core profiles/posts/comments, connections, conversations/messages, discovery, account safety and Resource Guardian.
- The production `connections` table has participant read RLS, self-request insert RLS, participant update RLS, and restrictive active-account/block policies.
- The production `notifications` table has own-row read/update policies, but no authenticated insert policy and no connection notification trigger before the new source migration.
- The production `connections` table had a directional unique constraint, but no unordered-pair pending uniqueness constraint.
- Production has a `set_updated_at` trigger on `connections`; it did not have a connection lifecycle authorization trigger.
- Production's realtime publications are explicit (not all-tables). The exact publication membership must be preserved in a schema baseline.

## Type reconciliation completed in this branch

Production-generated TypeScript types exposed a source mismatch: `src/lib/database.types.ts` described 21 public tables while production has 23. The missing source type entries were `resource_guardian_ledger` and `resource_guardian_runs`, plus four production RPCs:

- `is_visitme_admin_target`
- `record_visitme_admin_audit`
- `release_visitme_storage_ownership`
- `set_visitme_suspension`

The feature branch type file has now been regenerated from the live public schema and augmented with the two new connection RPC signatures. The connection lifecycle migration does not impose a re-request cooldown: a new request may be sent once the previous request is closed, while the closed row remains as history. The earlier 24-hour cooldown wording was inaccurate and has been corrected. This aligns application types with the current production catalog; it does **not** replace missing SQL migrations.

## Required before database release

1. Obtain a schema-only SQL export of the current production database, including public/private schemas, extensions, functions, triggers, indexes, grants, RLS policies and publication membership.
2. Reconstruct a clean source baseline from that export, then reconcile the nine missing migration bodies and all timestamp/name differences.
3. Replay the complete source migration history against a fresh disposable database and compare its schema with production.
4. Only after a successful replay, review the connection lifecycle migration and tests, then obtain explicit approval before any production migration is applied.

Do not use `migration repair`, `db push`, or manual migration-history edits to make the counts match. The live production database has not been changed by this audit.
