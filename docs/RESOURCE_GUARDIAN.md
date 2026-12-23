# VISITME Resource Guardian

Resource Guardian is a backend-only storage hygiene service. It does not change the application UI.

## Safety model

- Every scan reads all configured reference columns successfully before evaluating storage objects. A failed reference query aborts the run.
- References are normalized from raw object paths and Supabase public, signed, and authenticated Storage URLs before exact path matching across all known path columns. Bucket-prefixed paths are normalized too. This intentionally errs toward retaining a file if a path is reused.
- A candidate is entered into the private cleanup ledger, not deleted immediately.
- Unreferenced staging uploads are not quarantined until they are at least 24 hours old.
- Permanent deletion requires at least seven days since first detection, at least two independent unreferenced scans separated by at least 24 hours, deletion explicitly enabled in the Edge Function environment, and a fresh complete reference scan immediately before removal. If an object is restored or leaves quarantine, any later quarantine starts a new grace period.
- Removal uses the Supabase Storage API. The service never deletes rows directly from storage.objects.
- Messages are retained as references even when soft-deleted. Duplicate fingerprints are reported only; duplicates are never automatically removed.
- Database records, indexes and application code are never automatically deleted.

## Deployment order

1. Export and review the complete current remote Supabase schema/migration history before applying the new migration. The existing Supabase README explicitly warns that the current remote foundation is not fully represented in this repository.
2. Apply `supabase/migrations/20261223040000_resource_guardian_ledger.sql`.
3. Deploy `supabase/functions/resource-guardian/index.ts` with JWT verification disabled; the function enforces its own high-entropy `x-resource-guardian-token` secret and uses the server-side service role key.
4. Set Edge Function secrets:
   - `RESOURCE_GUARDIAN_CRON_SECRET` — high-entropy random secret.
   - `RESOURCE_GUARDIAN_DELETE_ENABLED=false` initially.
5. Add GitHub Actions repository secrets:
   - `VISITME_SUPABASE_URL`
   - `VISITME_SUPABASE_PUBLISHABLE_KEY`
   - `VISITME_RESOURCE_GUARDIAN_TOKEN` — same value as the Edge Function secret.
6. Run the workflow manually and inspect the first inventory. Only after the dry-run is reviewed should `RESOURCE_GUARDIAN_DELETE_ENABLED` be changed to `true`.

## Known scope boundaries

The scanner currently covers `avatars`, `profile-covers`, `post-media`, `group-media`, and `message-attachments`, and the public path columns `profiles.avatar_path`, `profiles.cover_path`, `post_media.object_path`, `messages.attachment_path`, `community_groups.cover_image_path`, and `places.cover_image_path`.

Path matching across buckets is conservative. If future features introduce additional path-bearing columns, add them to the reference scan before enabling permanent cleanup. If the object inventory exceeds the safety cap or any query/list operation fails, the run aborts without deleting files.

Duplicate reporting uses storage size and ETag metadata as a hint only; it is not proof of identical content and never authorizes deletion.
