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
-- endpoint. Members receive a privacy-limited status projection through
-- get_my_report_cases(); the reports table itself is not exposed to client roles.
revoke all privileges on table public.reports from anon, authenticated;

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


-- Narrow public-schema RPCs are the only bridge into the private case tables.
-- They reject every caller except the service-role Edge Function client.
create or replace function public.record_report_case_event(
  _report_id uuid, _actor_id uuid, _event_type text,
  _from_status text default null, _to_status text default null,
  _note text default null, _details jsonb default '{}'::jsonb
)
returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  insert into private.report_case_events(report_id,actor_id,event_type,from_status,to_status,note,details)
  values (_report_id,_actor_id,_event_type,_from_status,_to_status,_note,coalesce(_details,'{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.record_report_evidence(
  _report_id uuid, _evidence_type text, _source_type text,
  _source_id uuid, _snapshot jsonb, _captured_by uuid
)
returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  insert into private.report_evidence(report_id,evidence_type,source_type,source_id,snapshot,captured_by)
  values (_report_id,_evidence_type,_source_type,_source_id,coalesce(_snapshot,'{}'::jsonb),_captured_by)
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.get_report_case_evidence(_report_id uuid)
returns table(id uuid,evidence_type text,source_type text,source_id uuid,snapshot jsonb,captured_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  return query select e.id,e.evidence_type,e.source_type,e.source_id,e.snapshot,e.captured_at
    from private.report_evidence e where e.report_id=_report_id order by e.captured_at;
end;
$function$;

create or replace function public.get_report_case_events(_report_id uuid)
returns table(id uuid,actor_id uuid,event_type text,from_status text,to_status text,note text,details jsonb,created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  return query select e.id,e.actor_id,e.event_type,e.from_status,e.to_status,e.note,e.details,e.created_at
    from private.report_case_events e where e.report_id=_report_id order by e.created_at;
end;
$function$;

create or replace function public.submit_report_appeal(_report_id uuid,_appellant_id uuid,_grounds text)
returns table(id uuid,status text,created_at timestamptz)
language plpgsql security definer set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  return query insert into private.report_appeals(report_id,appellant_id,grounds)
    values (_report_id,_appellant_id,btrim(_grounds))
    returning report_appeals.id,report_appeals.status,report_appeals.created_at;
end;
$function$;

create or replace function public.list_report_appeals(_report_id uuid default null)
returns table(id uuid,report_id uuid,appellant_id uuid,grounds text,status text,decision_reason text,decided_by uuid,decided_at timestamptz,created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  return query select a.id,a.report_id,a.appellant_id,a.grounds,a.status,a.decision_reason,a.decided_by,a.decided_at,a.created_at
    from private.report_appeals a where _report_id is null or a.report_id=_report_id
    order by a.created_at desc;
end;
$function$;

create or replace function public.decide_report_appeal(_appeal_id uuid,_decided_by uuid,_status text,_reason text)
returns table(report_id uuid,status text)
language plpgsql security definer set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if _status not in ('accepted','rejected') or char_length(btrim(_reason)) < 8 then
    raise exception 'A valid appeal decision and reason are required';
  end if;
  return query update private.report_appeals a
    set status=_status,decision_reason=btrim(_reason),decided_by=_decided_by,decided_at=now(),updated_at=now()
    where a.id=_appeal_id and a.status='pending'
    returning a.report_id,a.status;
  if not found then raise exception 'Appeal is missing or no longer pending'; end if;
end;
$function$;

revoke all on function public.record_report_case_event(uuid,uuid,text,text,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.record_report_evidence(uuid,text,text,uuid,jsonb,uuid) from public,anon,authenticated;
revoke all on function public.get_report_case_evidence(uuid) from public,anon,authenticated;
revoke all on function public.get_report_case_events(uuid) from public,anon,authenticated;
revoke all on function public.submit_report_appeal(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.list_report_appeals(uuid) from public,anon,authenticated;
revoke all on function public.decide_report_appeal(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.record_report_case_event(uuid,uuid,text,text,text,text,jsonb) to service_role;
grant execute on function public.record_report_evidence(uuid,text,text,uuid,jsonb,uuid) to service_role;
grant execute on function public.get_report_case_evidence(uuid) to service_role;
grant execute on function public.get_report_case_events(uuid) to service_role;
grant execute on function public.submit_report_appeal(uuid,uuid,text) to service_role;
grant execute on function public.list_report_appeals(uuid) to service_role;
grant execute on function public.decide_report_appeal(uuid,uuid,text,text) to service_role;


create unique index report_evidence_source_uidx
  on private.report_evidence (report_id,evidence_type,source_type,source_id)
  where source_id is not null;
create unique index report_case_events_submitted_uidx
  on private.report_case_events (report_id) where event_type='submitted';
-- Keep one event of each kind per appeal. Submission and decision are
-- separate lifecycle events for the same appeal and must both be recordable.
create unique index report_case_events_appeal_uidx
  on private.report_case_events (report_id,event_type,(details->>'appeal_id'))
  where event_type in ('appeal_submitted','appeal_decided');

-- Make each moderator decision and its immutable event a single transaction.
create or replace function public.transition_report_case(
  _report_id uuid,_actor_id uuid,_status text,_note text,_resolution_code text default null
)
returns table(id uuid,status text,assigned_moderator_id uuid,reviewed_at timestamptz,closed_at timestamptz,updated_at timestamptz)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_before public.reports%rowtype;
  v_after public.reports%rowtype;
  v_event text;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if _status not in ('open','reviewing','resolved','dismissed')
     or char_length(btrim(coalesce(_note,''))) < 8
     or char_length(_note) > 4000
     or (_status in ('resolved','dismissed') and char_length(btrim(coalesce(_resolution_code,''))) < 2) then
    raise exception 'Invalid case decision';
  end if;
  select * into v_before from public.reports r where r.id=_report_id for update;
  if not found then raise exception 'Case not found'; end if;
  update public.reports r
    set status=_status,
        assigned_moderator_id=case when _status='open' then null else _actor_id end,
        moderator_note=btrim(_note),
        resolution_code=case when _status in ('resolved','dismissed') then btrim(_resolution_code) else null end,
        reviewed_at=coalesce(v_before.reviewed_at,now()),
        closed_at=case when _status in ('resolved','dismissed') then now() else null end,
        updated_at=now()
    where r.id=_report_id
    returning * into v_after;
  v_event := case
    when v_before.assigned_moderator_id is distinct from v_after.assigned_moderator_id
      then case when v_after.assigned_moderator_id is null then 'unassigned' else 'assigned' end
    else 'status_changed'
  end;
  insert into private.report_case_events(report_id,actor_id,event_type,from_status,to_status,note,details)
    values (_report_id,_actor_id,v_event,v_before.status,_status,btrim(_note),
      jsonb_build_object('assigned_moderator_id',v_after.assigned_moderator_id,'resolution_code',v_after.resolution_code));
  return query select v_after.id,v_after.status,v_after.assigned_moderator_id,v_after.reviewed_at,v_after.closed_at,v_after.updated_at;
end;
$function$;

create or replace function public.submit_report_appeal(_report_id uuid,_appellant_id uuid,_grounds text)
returns table(id uuid,status text,created_at timestamptz)
language plpgsql security definer set search_path = ''
as $function$
declare v_appeal private.report_appeals%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  insert into private.report_appeals(report_id,appellant_id,grounds)
    values (_report_id,_appellant_id,btrim(_grounds)) returning * into v_appeal;
  insert into private.report_case_events(report_id,actor_id,event_type,details)
    values (_report_id,_appellant_id,'appeal_submitted',jsonb_build_object('appeal_id',v_appeal.id));
  return query select v_appeal.id,v_appeal.status,v_appeal.created_at;
end;
$function$;

create or replace function public.decide_report_appeal(_appeal_id uuid,_decided_by uuid,_status text,_reason text)
returns table(report_id uuid,status text)
language plpgsql security definer set search_path = ''
as $function$
declare v_report_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if _status not in ('accepted','rejected') or char_length(btrim(_reason)) < 8 or char_length(_reason) > 4000 then
    raise exception 'A valid appeal decision and reason are required';
  end if;
  update private.report_appeals a
    set status=_status,decision_reason=btrim(_reason),decided_by=_decided_by,decided_at=now(),updated_at=now()
    where a.id=_appeal_id and a.status='pending'
    returning a.report_id into v_report_id;
  if not found then raise exception 'Appeal is missing or no longer pending'; end if;
  insert into private.report_case_events(report_id,actor_id,event_type,details)
    values (v_report_id,_decided_by,'appeal_decided',jsonb_build_object('appeal_id',_appeal_id,'decision',_status,'reason',btrim(_reason)));
  return query select v_report_id,_status;
end;
$function$;

revoke all on function public.transition_report_case(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.transition_report_case(uuid,uuid,text,text,text) to service_role;


-- A member can see only the status of cases in which they are a participant.
-- This function deliberately omits reporter identity, report details, evidence,
-- moderator notes and the other participant's identity.
create or replace function public.get_my_report_cases()
returns table(id uuid,target_type text,category text,status text,created_at timestamptz,closed_at timestamptz,can_appeal boolean,appeal_status text)
language sql stable security definer set search_path = ''
as $function$
  select r.id,r.target_type,r.category,r.status,r.created_at,r.closed_at,
    (r.status in ('resolved','dismissed') and not exists (
      select 1 from private.report_appeals a where a.report_id=r.id and a.status='pending'
    )) as can_appeal,
    (select a.status from private.report_appeals a where a.report_id=r.id order by a.created_at desc limit 1) as appeal_status
  from public.reports r
  where (r.reporter_id=(select auth.uid()) or r.reported_user_id=(select auth.uid()))
    and (select auth.uid()) is not null
  order by r.created_at desc
  limit 50;
$function$;
revoke all on function public.get_my_report_cases() from public,anon;
grant execute on function public.get_my_report_cases() to authenticated;


-- An accepted appeal reopens the case for a fresh review. The moderator who
-- made the original decision cannot decide that appeal themselves.
create or replace function public.decide_report_appeal(_appeal_id uuid,_decided_by uuid,_status text,_reason text)
returns table(report_id uuid,status text)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_report_id uuid;
  v_previous_status text;
  v_original_moderator uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if _status not in ('accepted','rejected') or char_length(btrim(_reason)) < 8 or char_length(_reason) > 4000 then
    raise exception 'A valid appeal decision and reason are required';
  end if;
  select a.report_id into v_report_id
    from private.report_appeals a where a.id=_appeal_id and a.status='pending' for update;
  if not found then raise exception 'Appeal is missing or no longer pending'; end if;
  select r.status,r.assigned_moderator_id into v_previous_status,v_original_moderator
    from public.reports r where r.id=v_report_id for update;
  if v_original_moderator = _decided_by then
    raise exception 'An appeal must be decided by a different moderator';
  end if;
  update private.report_appeals a
    set status=_status,decision_reason=btrim(_reason),decided_by=_decided_by,decided_at=now(),updated_at=now()
    where a.id=_appeal_id;
  if _status='accepted' then
    update public.reports r
      set status='reviewing',assigned_moderator_id=_decided_by,
          resolution_code=null,closed_at=null,
          moderator_note='Appeal accepted; reopened for independent review.',
          reviewed_at=coalesce(r.reviewed_at,now()),updated_at=now()
      where r.id=v_report_id;
    insert into private.report_case_events(report_id,actor_id,event_type,from_status,to_status,note,details)
      values (v_report_id,_decided_by,'status_changed',v_previous_status,'reviewing',
        'Appeal accepted; reopened for independent review.',jsonb_build_object('appeal_id',_appeal_id));
  end if;
  insert into private.report_case_events(report_id,actor_id,event_type,details)
    values (v_report_id,_decided_by,'appeal_decided',jsonb_build_object('appeal_id',_appeal_id,'decision',_status,'reason',btrim(_reason)));
  return query select v_report_id,_status;
end;
$function$;


-- Bound report abuse without blocking legitimate safety reporting. Keep one
-- timestamp per submission so the limit is a true rolling ten-minute window,
-- not a fixed wall-clock bucket. The request key also makes retries idempotent.
create table private.report_submission_events (
  reporter_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (reporter_id,request_id)
);
create index report_submission_events_recent_idx
  on private.report_submission_events (reporter_id,created_at desc);
alter table private.report_submission_events enable row level security;
revoke all privileges on table private.report_submission_events from public,anon,authenticated;
grant select,insert,delete on table private.report_submission_events to service_role;

create or replace function public.consume_report_submission_slot(_reporter_id uuid,_request_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare
  v_count integer;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if _reporter_id is null or _request_id is null then
    raise exception 'A reporter and request ID are required';
  end if;

  -- Serialize submissions per member to prevent concurrent requests from
  -- exceeding the five-report threshold.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(_reporter_id::text, 0)
  );

  -- A retried request consumes no additional slot, even if the first attempt
  -- failed after reserving its rate-limit entry.
  if exists (
    select 1 from private.report_submission_events e
    where e.reporter_id=_reporter_id and e.request_id=_request_id
  ) then
    return true;
  end if;

  delete from private.report_submission_events e
    where e.reporter_id=_reporter_id
      and e.created_at <= now() - interval '10 minutes';

  select count(*)::integer into v_count
    from private.report_submission_events e
    where e.reporter_id=_reporter_id
      and e.created_at > now() - interval '10 minutes';

  if v_count >= 5 then
    return false;
  end if;

  insert into private.report_submission_events(reporter_id,request_id)
    values (_reporter_id,_request_id);
  return true;
end;
$function$;
revoke all on function public.consume_report_submission_slot(uuid,uuid) from public,anon,authenticated;
grant execute on function public.consume_report_submission_slot(uuid,uuid) to service_role;
