-- Reporting and moderator case-management foundation.
-- Source-only until an explicitly approved production release.

alter table public.reports
  add column target_type text,
  add column target_id uuid,
  add column category text,
  add column request_id uuid,
  add column assigned_moderator_id uuid references auth.users(id) on delete set null,
  add column resolution_code text,
  add column moderator_note text,
  add column reviewed_at timestamptz,
  add column closed_at timestamptz,
  add column updated_at timestamptz not null default now();

-- Preserve the meaning of any pre-existing reports before introducing the
-- typed target fields. No report text is copied into moderator evidence here.
update public.reports
set target_type = case
      when comment_id is not null then 'comment'
      when post_id is not null then 'post'
      else 'member'
    end,
    target_id = coalesce(comment_id, post_id, reported_user_id),
    category = reason
where target_type is null;

alter table public.reports
  alter column target_type set default 'member',
  alter column category set default 'other';

alter table public.reports
  add constraint reports_target_type_check
    check (target_type in ('member', 'post', 'comment', 'message')),
  add constraint reports_category_length_check
    check (category is null or char_length(btrim(category)) between 2 and 80),
  add constraint reports_moderator_note_length_check
    check (moderator_note is null or char_length(moderator_note) <= 4000),
  add constraint reports_resolution_code_length_check
    check (resolution_code is null or char_length(resolution_code) between 2 and 80);

create unique index reports_reporter_request_id_uidx
  on public.reports (reporter_id, request_id)
  where reporter_id is not null and request_id is not null;
create index reports_case_queue_idx
  on public.reports (status, created_at desc);
create index reports_assigned_queue_idx
  on public.reports (assigned_moderator_id, status, updated_at desc);

-- Reports are created only through the authenticated, server-side reporting
-- endpoint. Members may read their own report status; moderators use a
-- separately authorized server-side workflow and never receive broad table
-- access through the public Data API.
drop policy if exists reports_insert_self on public.reports;
revoke all privileges on table public.reports from anon, authenticated;
grant select on table public.reports to authenticated;

create table private.report_case_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in (
    'submitted', 'assigned', 'unassigned', 'status_changed',
    'evidence_added', 'note_added', 'appeal_submitted', 'appeal_decided'
  )),
  from_status text,
  to_status text,
  note text check (note is null or char_length(note) <= 4000),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index report_case_events_report_created_idx
  on private.report_case_events (report_id, created_at desc);

-- Evidence is a narrowly scoped snapshot of the reported item. In particular,
-- a message report must snapshot only the member-selected message and limited
-- context, never the full private conversation.
create table private.report_evidence (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  evidence_type text not null check (evidence_type in ('content_snapshot', 'media_reference', 'metadata')),
  source_type text not null check (source_type in ('member', 'post', 'comment', 'message')),
  source_id uuid,
  snapshot jsonb not null default '{}'::jsonb,
  captured_by uuid references auth.users(id) on delete set null,
  captured_at timestamptz not null default now(),
  check (pg_column_size(snapshot) <= 65536)
);
create index report_evidence_report_captured_idx
  on private.report_evidence (report_id, captured_at desc);

create table private.report_appeals (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  appellant_id uuid references auth.users(id) on delete set null,
  grounds text not null check (char_length(btrim(grounds)) between 20 and 4000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  decision_reason text check (decision_reason is null or char_length(decision_reason) <= 4000),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index report_appeals_one_pending_per_case_uidx
  on private.report_appeals (report_id) where status = 'pending';
create index report_appeals_queue_idx
  on private.report_appeals (status, created_at desc);

-- All case notes, evidence and appeals are inaccessible to anon/authenticated.
-- The Edge Function verifies the caller's current admin role before using the
-- service-role client; client roles have no direct table grants or policies.
alter table private.report_case_events enable row level security;
alter table private.report_evidence enable row level security;
alter table private.report_appeals enable row level security;

revoke all privileges on table
  private.report_case_events,
  private.report_evidence,
  private.report_appeals
from public, anon, authenticated;

grant select, insert on table private.report_case_events to service_role;
grant select, insert on table private.report_evidence to service_role;
grant select, insert, update on table private.report_appeals to service_role;
grant all privileges on table public.reports to service_role;
