-- Moderator permissions, report lifecycle notifications and reversible enforcement.
-- Source-only until an explicitly approved production release.

create table private.report_moderator_roles (
  role text primary key check (role in ('case_reviewer','case_lead','safety_admin')),
  description text not null
);
insert into private.report_moderator_roles(role,description) values
 ('case_reviewer','Review cases, inspect scoped evidence and record case decisions.'),
 ('case_lead','Review and assign cases, decide appeals and hide confirmed violating content.'),
 ('safety_admin','Full reporting workflow access, account enforcement and moderator-role management.')
on conflict (role) do update set description=excluded.description;

create table private.report_moderator_role_permissions (
  role text not null references private.report_moderator_roles(role) on delete cascade,
  permission text not null check (permission in (
    'case_view','case_decide','case_assign','appeal_view','appeal_decide',
    'enforce_content','enforce_account','manage_moderators'
  )),
  primary key(role,permission)
);
insert into private.report_moderator_role_permissions(role,permission) values
 ('case_reviewer','case_view'),('case_reviewer','case_decide'),('case_reviewer','appeal_view'),
 ('case_lead','case_view'),('case_lead','case_decide'),('case_lead','case_assign'),
 ('case_lead','appeal_view'),('case_lead','appeal_decide'),('case_lead','enforce_content'),
 ('safety_admin','case_view'),('safety_admin','case_decide'),('safety_admin','case_assign'),
 ('safety_admin','appeal_view'),('safety_admin','appeal_decide'),('safety_admin','enforce_content'),
 ('safety_admin','enforce_account'),('safety_admin','manage_moderators')
on conflict do nothing;

create table private.report_moderator_assignments (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null references private.report_moderator_roles(role),
  is_active boolean not null default true,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index report_moderator_assignments_active_role_idx
  on private.report_moderator_assignments(role,user_id) where is_active;

create table private.report_moderator_role_events (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  role text,
  action text not null check (action in ('assigned','changed','revoked')),
  reason text not null check (char_length(btrim(reason)) between 8 and 1000),
  created_at timestamptz not null default now()
);

alter table private.report_moderator_roles enable row level security;
alter table private.report_moderator_role_permissions enable row level security;
alter table private.report_moderator_assignments enable row level security;
alter table private.report_moderator_role_events enable row level security;
revoke all on table private.report_moderator_roles,private.report_moderator_role_permissions,
  private.report_moderator_assignments,private.report_moderator_role_events
from public,anon,authenticated;
grant select,insert,update,delete on table private.report_moderator_roles,
  private.report_moderator_role_permissions,private.report_moderator_assignments,
  private.report_moderator_role_events to service_role;

create or replace function public.has_report_moderator_permission(_permission text)
returns boolean
language sql stable security definer set search_path = ''
as $function$
  select case
    when (select auth.uid()) is null then false
    when exists (
      select 1 from private.admin_users a
      where a.user_id=(select auth.uid()) and a.role='admin' and a.is_active=true
    ) then true
    else exists (
      select 1
      from private.report_moderator_assignments a
      join private.report_moderator_role_permissions p on p.role=a.role
      where a.user_id=(select auth.uid()) and a.is_active=true
        and p.permission=_permission
    )
  end;
$function$;
revoke all on function public.has_report_moderator_permission(text) from public,anon;
grant execute on function public.has_report_moderator_permission(text) to authenticated;

create or replace function public.set_report_moderator_role(
  _target_user_id uuid,_role text,_active boolean,_actor_id uuid,_reason text
)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare
  v_previous_role text;
  v_action text;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if _target_user_id is null or _actor_id is null
     or char_length(btrim(coalesce(_reason,''))) < 8
     or char_length(_reason) > 1000 then
    raise exception 'A target, actor and reason are required';
  end if;
  select a.role into v_previous_role
    from private.report_moderator_assignments a where a.user_id=_target_user_id;
  if _active then
    if not exists(select 1 from private.report_moderator_roles r where r.role=_role) then
      raise exception 'Unknown moderator role';
    end if;
    insert into private.report_moderator_assignments(user_id,role,is_active,assigned_by)
      values (_target_user_id,_role,true,_actor_id)
      on conflict(user_id) do update
        set role=excluded.role,is_active=true,assigned_by=excluded.assigned_by,updated_at=now();
    v_action := case when v_previous_role is null then 'assigned'
                     when v_previous_role is distinct from _role then 'changed'
                     else 'assigned' end;
  else
    update private.report_moderator_assignments
      set is_active=false,updated_at=now()
      where user_id=_target_user_id and is_active=true;
    if not found then return false; end if;
    v_action := 'revoked';
  end if;
  insert into private.report_moderator_role_events(target_user_id,actor_id,role,action,reason)
    values (_target_user_id,_actor_id,case when _active then _role else v_previous_role end,v_action,btrim(_reason));
  return true;
end;
$function$;
revoke all on function public.set_report_moderator_role(uuid,text,boolean,uuid,text) from public,anon,authenticated;
grant execute on function public.set_report_moderator_role(uuid,text,boolean,uuid,text) to service_role;

create table private.report_case_enforcements (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  target_type text not null check (target_type in ('post','comment')),
  target_id uuid not null,
  action text not null check (action='content_hidden'),
  previous_moderation_status text not null check (previous_moderation_status in ('approved','review','blocked')),
  previous_moderation_reason text,
  previous_moderated_at timestamptz,
  applied_by uuid references auth.users(id) on delete set null,
  applied_at timestamptz not null default now(),
  reversed_at timestamptz,
  unique(report_id)
);
alter table private.report_case_enforcements enable row level security;
revoke all on table private.report_case_enforcements from public,anon,authenticated;
grant select,insert,update on table private.report_case_enforcements to service_role;

alter table private.report_case_events
  drop constraint report_case_events_event_type_check;
alter table private.report_case_events
  add constraint report_case_events_event_type_check
  check (event_type in (
    'submitted','assigned','unassigned','status_changed','evidence_added',
    'note_added','appeal_submitted','appeal_decided','enforcement_applied',
    'enforcement_reversed'
  ));

create or replace function public.assign_report_case(_report_id uuid,_moderator_id uuid,_actor_id uuid,_note text)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare v_before public.reports%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if char_length(btrim(coalesce(_note,''))) < 8
     or not exists(select 1 from private.report_moderator_assignments a
       where a.user_id=_moderator_id and a.is_active=true) then
    raise exception 'A valid active moderator and assignment reason are required';
  end if;
  select * into v_before from public.reports r where r.id=_report_id for update;
  if not found then raise exception 'Case not found'; end if;
  update public.reports set assigned_moderator_id=_moderator_id,
    status=case when status='open' then 'reviewing' else status end,
    reviewed_at=coalesce(reviewed_at,now()),updated_at=now()
    where id=_report_id;
  insert into private.report_case_events(report_id,actor_id,event_type,from_status,to_status,note,details)
    values (_report_id,_actor_id,'assigned',v_before.status,
      case when v_before.status='open' then 'reviewing' else v_before.status end,
      btrim(_note),jsonb_build_object('assigned_moderator_id',_moderator_id));
  insert into public.notifications(user_id,actor_id,type,entity_type,entity_id,payload)
    values (_moderator_id,_actor_id,'moderator_case_assigned','report_case',_report_id,
      jsonb_build_object('message','A VISITME safety case has been assigned to you.'));
  return true;
end;
$function$;
revoke all on function public.assign_report_case(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.assign_report_case(uuid,uuid,uuid,text) to service_role;

create or replace function public.apply_report_content_enforcement(
  _report_id uuid,_actor_id uuid,_note text
)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare
  v_report public.reports%rowtype;
  v_status text;
  v_reason text;
  v_moderated_at timestamptz;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if char_length(btrim(coalesce(_note,''))) < 8 then raise exception 'An enforcement reason is required'; end if;
  select * into v_report from public.reports r where r.id=_report_id for update;
  if not found or v_report.status <> 'resolved' or v_report.resolution_code <> 'policy_violation' then
    raise exception 'Only a resolved, confirmed policy violation can be enforced';
  end if;
  if exists(select 1 from private.report_case_enforcements e
    where e.report_id=_report_id and e.reversed_at is null) then
    return true;
  end if;
  if v_report.target_type='post' then
    select moderation_status,moderation_reason,moderated_at into v_status,v_reason,v_moderated_at
      from public.posts where id=v_report.target_id for update;
    if not found then raise exception 'Reported post no longer exists'; end if;
    update public.posts set moderation_status='blocked',
      moderation_reason='Hidden after reviewed report case '||left(_report_id::text,8),
      moderated_at=now() where id=v_report.target_id;
  elsif v_report.target_type='comment' then
    select moderation_status,moderation_reason,moderated_at into v_status,v_reason,v_moderated_at
      from public.comments where id=v_report.target_id for update;
    if not found then raise exception 'Reported comment no longer exists'; end if;
    update public.comments set moderation_status='blocked',
      moderation_reason='Hidden after reviewed report case '||left(_report_id::text,8),
      moderated_at=now() where id=v_report.target_id;
  else
    raise exception 'This target type does not support content hiding';
  end if;
  insert into private.report_case_enforcements(report_id,target_type,target_id,action,
    previous_moderation_status,previous_moderation_reason,previous_moderated_at,applied_by)
  values (_report_id,v_report.target_type,v_report.target_id,'content_hidden',
    v_status,v_reason,v_moderated_at,_actor_id);
  insert into private.report_case_events(report_id,actor_id,event_type,note,details)
    values (_report_id,_actor_id,'enforcement_applied',btrim(_note),
      jsonb_build_object('action','content_hidden','target_type',v_report.target_type));
  return true;
end;
$function$;
revoke all on function public.apply_report_content_enforcement(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.apply_report_content_enforcement(uuid,uuid,text) to service_role;

-- Accepted appeals restore content hidden by this exact case, but never
-- overwrite a later moderation decision made after the original enforcement.
create or replace function public.reverse_report_content_enforcement(_report_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare v_enforcement private.report_case_enforcements%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  select * into v_enforcement from private.report_case_enforcements e
    where e.report_id=_report_id and e.reversed_at is null for update;
  if not found then return false; end if;
  if v_enforcement.target_type='post' then
    update public.posts set moderation_status=v_enforcement.previous_moderation_status,
      moderation_reason=v_enforcement.previous_moderation_reason,
      moderated_at=v_enforcement.previous_moderated_at
      where id=v_enforcement.target_id
        and moderation_status='blocked'
        and moderation_reason='Hidden after reviewed report case '||left(_report_id::text,8);
  else
    update public.comments set moderation_status=v_enforcement.previous_moderation_status,
      moderation_reason=v_enforcement.previous_moderation_reason,
      moderated_at=v_enforcement.previous_moderated_at
      where id=v_enforcement.target_id
        and moderation_status='blocked'
        and moderation_reason='Hidden after reviewed report case '||left(_report_id::text,8);
  end if;
  update private.report_case_enforcements set reversed_at=now() where id=v_enforcement.id;
  insert into private.report_case_events(report_id,event_type,note,details)
    values (_report_id,'enforcement_reversed','Content visibility restored after an accepted appeal.',
      jsonb_build_object('action',v_enforcement.action,'target_type',v_enforcement.target_type));
  return true;
end;
$function$;
revoke all on function public.reverse_report_content_enforcement(uuid) from public,anon,authenticated;
grant execute on function public.reverse_report_content_enforcement(uuid) to service_role;

-- Case status notifications contain no report details, identities or evidence.
create or replace function public.transition_report_case(
  _report_id uuid,_actor_id uuid,_status text,_note text,_resolution_code text default null
)
returns table(id uuid,status text,assigned_moderator_id uuid,reviewed_at timestamptz,closed_at timestamptz,updated_at timestamptz)
language plpgsql security definer set search_path = ''
as $function$
declare v_before public.reports%rowtype; v_after public.reports%rowtype; v_event text;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Not authorized'; end if;
  if _status not in ('open','reviewing','resolved','dismissed')
     or char_length(btrim(coalesce(_note,''))) < 8 or char_length(_note)>4000
     or (_status in ('resolved','dismissed') and char_length(btrim(coalesce(_resolution_code,'')))<2) then
    raise exception 'Invalid case decision';
  end if;
  select * into v_before from public.reports r where r.id=_report_id for update;
  if not found then raise exception 'Case not found'; end if;
  update public.reports r set status=_status,
    assigned_moderator_id=case when _status='open' then null else _actor_id end,
    moderator_note=btrim(_note),
    resolution_code=case when _status in ('resolved','dismissed') then btrim(_resolution_code) else null end,
    reviewed_at=coalesce(v_before.reviewed_at,now()),
    closed_at=case when _status in ('resolved','dismissed') then now() else null end,
    updated_at=now()
    where r.id=_report_id returning * into v_after;
  v_event := case when v_before.assigned_moderator_id is distinct from v_after.assigned_moderator_id
    then case when v_after.assigned_moderator_id is null then 'unassigned' else 'assigned' end
    else 'status_changed' end;
  insert into private.report_case_events(report_id,actor_id,event_type,from_status,to_status,note,details)
    values (_report_id,_actor_id,v_event,v_before.status,_status,btrim(_note),
      jsonb_build_object('assigned_moderator_id',v_after.assigned_moderator_id,'resolution_code',v_after.resolution_code));
  if v_before.status is distinct from v_after.status and v_after.reporter_id is not null then
    insert into public.notifications(user_id,actor_id,type,entity_type,entity_id,payload)
      values (v_after.reporter_id,_actor_id,'report_case_update','report_case',_report_id,
        jsonb_build_object('message','A report you submitted has been reviewed.','status',_status));
  end if;
  return query select v_after.id,v_after.status,v_after.assigned_moderator_id,v_after.reviewed_at,v_after.closed_at,v_after.updated_at;
end;
$function$;

create or replace function public.decide_report_appeal(_appeal_id uuid,_decided_by uuid,_status text,_reason text)
returns table(report_id uuid,status text)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_report_id uuid; v_previous_status text; v_original_moderator uuid;
  v_appellant_id uuid; v_reporter_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then raise exception 'Not authorized'; end if;
  if _status not in ('accepted','rejected') or char_length(btrim(_reason))<8 or char_length(_reason)>4000 then
    raise exception 'A valid appeal decision and reason are required';
  end if;
  select a.report_id,a.appellant_id into v_report_id,v_appellant_id
    from private.report_appeals a where a.id=_appeal_id and a.status='pending' for update;
  if not found then raise exception 'Appeal is missing or no longer pending'; end if;
  select r.status,r.assigned_moderator_id,r.reporter_id
    into v_previous_status,v_original_moderator,v_reporter_id
    from public.reports r where r.id=v_report_id for update;
  if v_original_moderator=_decided_by then raise exception 'An appeal must be decided by a different moderator'; end if;
  update private.report_appeals set status=_status,decision_reason=btrim(_reason),
    decided_by=_decided_by,decided_at=now(),updated_at=now() where id=_appeal_id;
  if _status='accepted' then
    update public.reports set status='reviewing',assigned_moderator_id=_decided_by,
      resolution_code=null,closed_at=null,
      moderator_note='Appeal accepted; reopened for independent review.',
      reviewed_at=coalesce(reviewed_at,now()),updated_at=now() where id=v_report_id;
    insert into private.report_case_events(report_id,actor_id,event_type,from_status,to_status,note,details)
      values (v_report_id,_decided_by,'status_changed',v_previous_status,'reviewing',
        'Appeal accepted; reopened for independent review.',jsonb_build_object('appeal_id',_appeal_id));
    perform public.reverse_report_content_enforcement(v_report_id);
  end if;
  insert into private.report_case_events(report_id,actor_id,event_type,details)
    values (v_report_id,_decided_by,'appeal_decided',
      jsonb_build_object('appeal_id',_appeal_id,'decision',_status,'reason',btrim(_reason)));
  if v_appellant_id is not null then
    insert into public.notifications(user_id,actor_id,type,entity_type,entity_id,payload)
      values (v_appellant_id,_decided_by,'report_appeal_update','report_case',v_report_id,
        jsonb_build_object('message','An appeal you submitted has been decided.','appeal_status',_status));
  end if;
  if v_reporter_id is not null and v_reporter_id is distinct from v_appellant_id then
    insert into public.notifications(user_id,actor_id,type,entity_type,entity_id,payload)
      values (v_reporter_id,_decided_by,'report_case_update','report_case',v_report_id,
        jsonb_build_object('message','A report you submitted has received an appeal review update.','status',case when _status='accepted' then 'reviewing' else v_previous_status end));
  end if;
  return query select v_report_id,_status;
end;
$function$;


create or replace function public.get_my_report_moderator_permissions()
returns text[]
language sql stable security definer set search_path = ''
as $function$
  select coalesce(array_agg(distinct p.permission order by p.permission),array[]::text[])
  from private.report_moderator_assignments a
  join private.report_moderator_role_permissions p on p.role=a.role
  where a.user_id=(select auth.uid()) and a.is_active=true
    and not exists(select 1 from private.admin_users u
      where u.user_id=(select auth.uid()) and u.role='admin' and u.is_active=true);
$function$;
revoke all on function public.get_my_report_moderator_permissions() from public,anon;
grant execute on function public.get_my_report_moderator_permissions() to authenticated;

create or replace function public.list_report_moderators()
returns table(user_id uuid,role text,is_active boolean,assigned_by uuid,created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  return query select a.user_id,a.role,a.is_active,a.assigned_by,a.created_at
    from private.report_moderator_assignments a
    order by a.is_active desc,a.role,a.created_at desc;
end;
$function$;
revoke all on function public.list_report_moderators() from public,anon,authenticated;
grant execute on function public.list_report_moderators() to service_role;


-- Notify active case reviewers about new reports without exposing the reporter,
-- target identity, report details or evidence in the notification payload.
create unique index notifications_report_case_new_uidx
  on public.notifications(user_id,entity_id)
  where type='report_case_new' and entity_type='report_case' and entity_id is not null;

create or replace function public.notify_report_case_created(_report_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if not exists(select 1 from public.reports r where r.id=_report_id) then
    raise exception 'Case not found';
  end if;
  insert into public.notifications(user_id,actor_id,type,entity_type,entity_id,payload)
    select recipients.user_id,null,'report_case_new','report_case',_report_id,
      jsonb_build_object('message','A new VISITME safety report is ready for review.')
    from (
      select a.user_id
        from private.admin_users a where a.role='admin' and a.is_active=true
      union
      select m.user_id
        from private.report_moderator_assignments m
        join private.report_moderator_role_permissions p on p.role=m.role
        where m.is_active=true and p.permission='case_view'
    ) recipients
    on conflict (user_id,entity_id)
      where type='report_case_new' and entity_type='report_case' and entity_id is not null
      do nothing;
  return true;
end;
$function$;
revoke all on function public.notify_report_case_created(uuid) from public,anon,authenticated;
grant execute on function public.notify_report_case_created(uuid) to service_role;

create or replace function public.submit_report_appeal(_report_id uuid,_appellant_id uuid,_grounds text)
returns table(id uuid,status text,created_at timestamptz)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_appeal private.report_appeals%rowtype;
  v_report public.reports%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if char_length(btrim(coalesce(_grounds,''))) < 20 or char_length(_grounds)>4000 then
    raise exception 'Valid appeal grounds are required';
  end if;
  select * into v_report from public.reports r where r.id=_report_id for update;
  if not found or v_report.status not in ('resolved','dismissed')
     or not (coalesce(_appellant_id=v_report.reporter_id,false) or coalesce(_appellant_id=v_report.reported_user_id,false)) then
    raise exception 'The appellant is not eligible to appeal this case';
  end if;
  insert into private.report_appeals(report_id,appellant_id,grounds)
    values (_report_id,_appellant_id,btrim(_grounds)) returning * into v_appeal;
  insert into private.report_case_events(report_id,actor_id,event_type,details)
    values (_report_id,_appellant_id,'appeal_submitted',jsonb_build_object('appeal_id',v_appeal.id));
  insert into public.notifications(user_id,actor_id,type,entity_type,entity_id,payload)
    select recipients.user_id,null,'report_appeal_new','report_case',_report_id,
      jsonb_build_object('message','A VISITME safety case has received an appeal.','appeal_id',v_appeal.id)
    from (
      select a.user_id from private.admin_users a where a.role='admin' and a.is_active=true
        and a.user_id is distinct from v_report.assigned_moderator_id
      union
      select m.user_id from private.report_moderator_assignments m
        join private.report_moderator_role_permissions p on p.role=m.role
        where m.is_active=true and p.permission='appeal_decide'
          and m.user_id is distinct from v_report.assigned_moderator_id
    ) recipients;
  return query select v_appeal.id,v_appeal.status,v_appeal.created_at;
end;
$function$;
