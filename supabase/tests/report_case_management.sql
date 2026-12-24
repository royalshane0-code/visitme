-- Run only in the disposable PostgreSQL migration replay harness.
begin;
set local search_path = extensions, public;
create extension if not exists pgtap with schema extensions;
select extensions.plan(29);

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

select * from extensions.finish();
rollback;
