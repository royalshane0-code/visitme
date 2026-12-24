-- VISITME Resource Guardian: auditable storage cleanup ledger.
-- No existing user data is modified by this migration.
create table if not exists public.resource_guardian_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null default 'running' check (status in ('running','completed','failed')),
  dry_run boolean not null default true,
  scanned_objects integer not null default 0,
  referenced_objects integer not null default 0,
  quarantined_objects integer not null default 0,
  deleted_objects integer not null default 0,
  protected_objects integer not null default 0,
  error_summary text
);

create table if not exists public.resource_guardian_ledger (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null,
  object_path text not null,
  object_size bigint,
  object_etag text,
  object_created_at timestamptz,
  first_seen_unreferenced_at timestamptz not null default now(),
  last_seen_unreferenced_at timestamptz not null default now(),
  consecutive_unreferenced_scans integer not null default 1 check (consecutive_unreferenced_scans >= 0),
  state text not null default 'quarantined' check (state in ('quarantined','restored','deleted','held','error')),
  quarantine_reason text not null default 'No matching database reference was found.',
  quarantined_at timestamptz not null default now(),
  deleted_at timestamptz,
  last_checked_at timestamptz not null default now(),
  last_error text,
  last_run_id uuid references public.resource_guardian_runs(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, object_path)
);

create index if not exists resource_guardian_ledger_state_age_idx
  on public.resource_guardian_ledger (state, first_seen_unreferenced_at);
create index if not exists resource_guardian_ledger_bucket_path_idx
  on public.resource_guardian_ledger (bucket_id, object_path);

alter table public.resource_guardian_runs enable row level security;
alter table public.resource_guardian_ledger enable row level security;
revoke all on public.resource_guardian_runs from anon, authenticated;
revoke all on public.resource_guardian_ledger from anon, authenticated;
grant all on public.resource_guardian_runs to service_role;
grant all on public.resource_guardian_ledger to service_role;
