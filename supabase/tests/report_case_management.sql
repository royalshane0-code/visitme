-- Run only in the disposable PostgreSQL migration replay harness.
begin;
set local search_path = extensions, public;
create extension if not exists pgtap with schema extensions;
select extensions.plan(66);

select extensions.has_column('public','reports','target_type', 'reports identify the target type');
select extensions.has_column('public','reports','target_id', 'reports identify the target record');
select extensions.has_column('public','reports','assigned_moderator_id', 'cases can be assigned to a moderator');
select extensions.has_column('public','reports','resolution_code', 'cases retain a structured resolution');
select extensions.has_column('public','reports','request_id', 'report submissions support idempotency');

select extensions.ok(not has_table_privilege('authenticated','public.reports','SELECT'), 'members cannot directly read confidential report records');
select extensions.ok(not has_table_privilege('authenticated','public.reports','INSERT'), 'members cannot bypass the reporting endpoint');
select extensions.ok(not has_table_privilege('authenticated','public.reports','UPDATE'), 'members cannot change report workflow state');
select extensions.ok(not has_table_privilege('anon','public.reports','SELECT') and not has_table_privilege('anon','public.reports','INSERT'), 'anonymous users cannot access report records');

select extensions.ok((select c.relrowsecurity from pg_class c where c.oid='private.report_case_events'::regclass), 'case event history has row-level security enabled');
select extensions.ok((select c.relrowsecurity from pg_class c where c.oid='private.report_evidence'::regclass), 'moderator evidence has row-level security enabled');
select extensions.ok((select c.relrowsecurity from pg_class c where c.oid='private.report_appeals'::regclass), 'appeal records have row-level security enabled');

select extensions.ok(not has_table_privilege('authenticated','private.report_case_events','SELECT'), 'members cannot read moderator case events directly');
select extensions.ok(not has_table_privilege('authenticated','private.report_evidence','SELECT'), 'members cannot read moderator evidence directly');
select extensions.ok(not has_table_privilege('authenticated','private.report_appeals','SELECT'), 'members cannot read private appeal records directly');

select extensions.ok(has_table_privilege('service_role','private.report_case_events','INSERT') and has_table_privilege('service_role','private.report_evidence','INSERT'), 'only the trusted server workflow can record case events and evidence');
select extensions.ok(to_regclass('public.reports_reporter_request_id_uidx') is not null, 'report request IDs have a uniqueness guard');
select extensions.ok(to_regclass('private.report_appeals_one_pending_per_case_uidx') is not null, 'a case cannot have multiple pending appeals');

select extensions.ok(not has_function_privilege('authenticated','public.transition_report_case(uuid,uuid,text,text,text)','EXECUTE'), 'authenticated members cannot invoke privileged case transitions');
select extensions.ok(has_function_privilege('service_role','public.transition_report_case(uuid,uuid,text,text,text)','EXECUTE'), 'the trusted server can invoke atomic case transitions');
select extensions.ok(to_regclass('private.report_evidence_source_uidx') is not null, 'evidence snapshots are deduplicated per reported source');
select extensions.ok(to_regclass('private.report_case_events_submitted_uidx') is not null, 'a report has only one submission event');

select extensions.ok(has_function_privilege('authenticated','public.get_my_report_cases()','EXECUTE'), 'members can request their privacy-limited report status');
select extensions.ok(not has_function_privilege('anon','public.get_my_report_cases()','EXECUTE'), 'anonymous users cannot inspect member report status');

select extensions.ok(position('reopened for independent review' in pg_get_functiondef('public.decide_report_appeal(uuid,uuid,text,text)'::regprocedure)) > 0, 'accepted appeals reopen cases for independent review');
select extensions.ok(position('event_type' in pg_get_indexdef('private.report_case_events_appeal_uidx'::regclass)) > 0, 'appeal submission and decision events have separate uniqueness keys');

select extensions.ok(not has_table_privilege('authenticated','private.report_submission_events','SELECT'), 'members cannot inspect private report submission events');
select extensions.ok(not has_function_privilege('authenticated','public.consume_report_submission_slot(uuid,uuid)','EXECUTE'), 'members cannot invoke the privileged report rate limiter');
select extensions.ok(has_function_privilege('service_role','public.consume_report_submission_slot(uuid,uuid)','EXECUTE'), 'the trusted server can atomically consume idempotent rolling report rate-limit slots');

-- Exercise the rolling limiter as the trusted Edge Function role.
insert into auth.users(id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002')
on conflict (id) do nothing;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select extensions.ok(
  public.consume_report_submission_slot('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001')
  and public.consume_report_submission_slot('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002')
  and public.consume_report_submission_slot('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003')
  and public.consume_report_submission_slot('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004')
  and public.consume_report_submission_slot('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005')
  and not public.consume_report_submission_slot('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000006'),
  'the rolling limiter allows five reports and rejects a sixth within ten minutes'
);
select extensions.ok(
  public.consume_report_submission_slot('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
  'retrying the same report request does not consume another rate-limit slot'
);
insert into private.report_submission_events(reporter_id,request_id,created_at)
values ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000007',now()-interval '11 minutes');
select extensions.ok(
  public.consume_report_submission_slot('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000008'),
  'expired report events are removed before evaluating the rolling window'
);


select extensions.has_table('private','report_moderator_assignments','moderator assignments are stored privately');
select extensions.has_table('private','report_moderator_role_permissions','moderator permissions are stored privately');
select extensions.ok((select relrowsecurity from pg_class where oid='private.report_moderator_assignments'::regclass), 'moderator assignments have row-level security enabled');
select extensions.ok(not has_table_privilege('authenticated','private.report_moderator_assignments','SELECT'), 'members cannot inspect moderator assignments');
select extensions.ok(not has_table_privilege('authenticated','private.report_moderator_role_events','SELECT'), 'members cannot inspect moderator role audit events');
select extensions.ok(has_function_privilege('authenticated','public.has_report_moderator_permission(text)','EXECUTE'), 'authenticated users can check their own moderator permissions');
select extensions.ok(not has_function_privilege('anon','public.has_report_moderator_permission(text)','EXECUTE'), 'anonymous users cannot check moderator permissions');
select extensions.ok(has_function_privilege('authenticated','public.get_my_report_moderator_permissions()','EXECUTE'), 'moderators can retrieve their own permission list');
select extensions.ok(not has_function_privilege('authenticated','public.set_report_moderator_role(uuid,text,boolean,uuid,text)','EXECUTE'), 'members cannot assign moderator roles directly');
select extensions.ok(has_function_privilege('service_role','public.set_report_moderator_role(uuid,text,boolean,uuid,text)','EXECUTE'), 'the trusted server can assign moderator roles');
select extensions.ok(
  exists(select 1 from private.report_moderator_role_permissions where role='case_reviewer' and permission='case_view')
  and exists(select 1 from private.report_moderator_role_permissions where role='case_reviewer' and permission='case_decide')
  and not exists(select 1 from private.report_moderator_role_permissions where role='case_reviewer' and permission in ('enforce_account','manage_moderators')),
  'case reviewers receive limited review permissions, not account enforcement or role management'
);
select extensions.ok(
  exists(select 1 from private.report_moderator_role_permissions where role='case_lead' and permission='appeal_decide')
  and exists(select 1 from private.report_moderator_role_permissions where role='case_lead' and permission='enforce_content')
  and not exists(select 1 from private.report_moderator_role_permissions where role='case_lead' and permission='enforce_account'),
  'case leads can decide appeals and hide content but cannot suspend accounts'
);
select extensions.ok(
  exists(select 1 from private.report_moderator_role_permissions where role='safety_admin' and permission='enforce_account')
  and exists(select 1 from private.report_moderator_role_permissions where role='safety_admin' and permission='manage_moderators'),
  'safety administrators can enforce account suspensions and manage moderator roles'
);
select extensions.ok(not has_function_privilege('authenticated','public.apply_report_content_enforcement(uuid,uuid,text)','EXECUTE'), 'members cannot enforce report decisions directly');
select extensions.ok(has_function_privilege('service_role','public.apply_report_content_enforcement(uuid,uuid,text)','EXECUTE'), 'the trusted server can apply reviewed content enforcement');
select extensions.ok((select relrowsecurity from pg_class where oid='private.report_case_enforcements'::regclass), 'content enforcement history has row-level security enabled');
select extensions.ok(not has_table_privilege('authenticated','private.report_case_enforcements','SELECT'), 'members cannot inspect content enforcement history');
select extensions.ok(position('report_case_update' in pg_get_functiondef('public.transition_report_case(uuid,uuid,text,text,text)'::regprocedure)) > 0, 'case decisions generate privacy-limited member notifications');
select extensions.ok(position('report_appeal_update' in pg_get_functiondef('public.decide_report_appeal(uuid,uuid,text,text)'::regprocedure)) > 0, 'appeal decisions generate privacy-limited member notifications');
select extensions.ok(has_function_privilege('service_role','public.assign_report_case(uuid,uuid,uuid,text)','EXECUTE'), 'the trusted server can assign cases to active moderators');
select extensions.ok(not has_function_privilege('authenticated','public.list_report_moderators()','EXECUTE'), 'members cannot enumerate moderator assignments');
select extensions.ok(position('reverse_report_content_enforcement' in pg_get_functiondef('public.decide_report_appeal(uuid,uuid,text,text)'::regprocedure)) > 0, 'accepted appeals reverse content hiding from the original case');


-- Exercise actual permission resolution using isolated test identities.
insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000004'),
 ('10000000-0000-4000-8000-000000000005'),
 ('10000000-0000-4000-8000-000000000006')
on conflict(id) do nothing;
insert into private.report_moderator_assignments(user_id,role,assigned_by) values
 ('10000000-0000-4000-8000-000000000003','case_reviewer','10000000-0000-4000-8000-000000000006'),
 ('10000000-0000-4000-8000-000000000004','case_lead','10000000-0000-4000-8000-000000000006'),
 ('10000000-0000-4000-8000-000000000005','safety_admin','10000000-0000-4000-8000-000000000006');
insert into private.admin_users(user_id,role,is_active)
values ('10000000-0000-4000-8000-000000000006','admin',true)
on conflict(user_id) do nothing;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000003"}',true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select extensions.ok(
  public.has_report_moderator_permission('case_view')
  and public.has_report_moderator_permission('case_decide')
  and not public.has_report_moderator_permission('enforce_account')
  and not public.has_report_moderator_permission('manage_moderators'),
  'runtime permission checks enforce the case-reviewer boundary'
);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
select extensions.ok(
  public.has_report_moderator_permission('case_assign')
  and public.has_report_moderator_permission('appeal_decide')
  and public.has_report_moderator_permission('enforce_content')
  and not public.has_report_moderator_permission('enforce_account'),
  'runtime permission checks enforce the case-lead boundary'
);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
select extensions.ok(
  public.has_report_moderator_permission('enforce_account')
  and public.has_report_moderator_permission('manage_moderators'),
  'runtime permission checks grant safety-administrator capabilities'
);
update private.report_moderator_assignments set is_active=false
where user_id='10000000-0000-4000-8000-000000000003';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select extensions.ok(
  not public.has_report_moderator_permission('case_view'),
  'revoked moderator assignments immediately lose their permissions'
);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000006',true);
select extensions.ok(
  public.has_report_moderator_permission('case_view')
  and public.has_report_moderator_permission('enforce_account')
  and public.has_report_moderator_permission('manage_moderators'),
  'active administrators retain full safety permissions'
);


select extensions.ok(to_regclass('public.notifications_report_case_new_uidx') is not null, 'new-case moderator notifications are deduplicated per recipient and case');
select extensions.ok(has_function_privilege('service_role','public.notify_report_case_created(uuid)','EXECUTE'), 'only the trusted server can trigger new-case moderator notifications');
select extensions.ok(not has_function_privilege('authenticated','public.notify_report_case_created(uuid)','EXECUTE'), 'members cannot trigger moderator case notifications');
select extensions.ok(position('report_appeal_new' in pg_get_functiondef('public.submit_report_appeal(uuid,uuid,text)'::regprocedure)) > 0, 'appeal submissions notify eligible independent reviewers');

-- Exercise real SQL requests under the authenticated database role, not only ACL metadata.
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
DO $authenticated_bypass$
DECLARE
  denied boolean;
BEGIN
  denied := false;
  BEGIN
    PERFORM 1 FROM public.reports LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  PERFORM set_config('visitme_test.report_read_denied', denied::text, true);

  denied := false;
  BEGIN
    INSERT INTO public.reports DEFAULT VALUES;
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  PERFORM set_config('visitme_test.report_insert_denied', denied::text, true);

  denied := false;
  BEGIN
    PERFORM public.transition_report_case(
      '20000000-0000-4000-8000-000000000099',
      '10000000-0000-4000-8000-000000000003',
      'resolved',
      'bypass attempt',
      'policy_violation'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    denied := true;
  END;
  PERFORM set_config('visitme_test.case_transition_denied', denied::text, true);
END
$authenticated_bypass$;
reset role;
select extensions.ok(current_setting('visitme_test.report_read_denied', true) = 'true', 'an authenticated member cannot directly read confidential report rows');
select extensions.ok(current_setting('visitme_test.report_insert_denied', true) = 'true', 'an authenticated member cannot directly insert a report and bypass the trusted workflow');
select extensions.ok(current_setting('visitme_test.case_transition_denied', true) = 'true', 'an authenticated member cannot invoke the privileged case transition RPC');

select * from extensions.finish();
rollback;
