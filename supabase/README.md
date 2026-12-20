# VISITME Supabase project

- Project ref: `eoglvwystpfmvmcyxjgk`
- Project URL: `https://eoglvwystpfmvmcyxjgk.supabase.co`
- Region: `eu-west-1` (Ireland)
- Frontend key: publishable key only, supplied through `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Live database foundation

The remote project currently contains 18 public tables, all with Row Level Security enabled, five Storage buckets, and six Realtime publication tables. The TypeScript snapshot in `src/lib/database.types.ts` is generated from the live public schema.

Remote migrations applied to this project:

1. `20261220072734_visitme_core_platform_schema`
2. `20261220072752_visitme_security_and_maintenance_hardening`
3. `20261220072813_visitme_query_performance_indexes`
4. `20261220072830_visitme_realtime_and_feed_index`
5. `20261220073344_visitme_group_membership_rls_recursion_fix`
6. `20261220073517_visitme_post_media_ownership_policy`

## Migration source-control rule

These migrations were applied directly to the hosted project through the authorized Supabase integration. Their full SQL files have not yet been exported into this repository. **Do not run `supabase db push`, reset the hosted database, or apply another schema change from a local CLI until the current remote schema and migration history have been pulled and reviewed into `supabase/migrations`.** This avoids accidentally overwriting or diverging from the live foundation.

Before the next schema change, link the local Supabase CLI to this project and use the current CLI's documented `db pull` workflow to capture the existing schema and migration state. Review the resulting files, then commit them here.

## Storage buckets

- `avatars` — public image reads; user-folder write restrictions.
- `profile-covers` — public image reads; user-folder write restrictions.
- `post-media` — private media; owner-folder writes.
- `group-media` — private media; owner-folder writes.
- `message-attachments` — private files; owner-folder writes.

Private media delivery to other authorized post/group/conversation members still needs a dedicated, tested access policy before the corresponding UI is enabled.

## Authentication setup

For local development, copy `.env.example` to `.env.local`, set the publishable key, and configure Supabase Authentication URL settings for `http://localhost:5173`. Add the eventual production origin only when the production domain is confirmed. Configure a reliable custom SMTP provider before public signup.

Never commit `.env.local`, a Supabase secret key, or a service-role key.
