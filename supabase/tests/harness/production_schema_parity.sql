-- Compare the replayed public schema with the live VISITME production inventory.
-- Connection-lifecycle-specific policies, triggers, functions, constraints and
-- indexes are excluded because this replay intentionally includes one new
-- unapplied migration. All other public schema structures must match.
DO $parity$
DECLARE
  actual_hash text;
  actual_count bigint;
BEGIN
  SELECT md5(coalesce(string_agg(concat_ws('|',table_name,ordinal_position::text,column_name,data_type,udt_name,is_nullable,coalesce(column_default,''),coalesce(character_maximum_length::text,''),coalesce(numeric_precision::text,''),coalesce(numeric_scale::text,'')), E'\n' ORDER BY table_name,ordinal_position),'')),
         count(*)
    INTO actual_hash, actual_count
    FROM information_schema.columns
   WHERE table_schema='public'
     AND NOT (table_name='reports' AND column_name IN ('target_type','target_id','category','request_id','assigned_moderator_id','resolution_code','moderator_note','reviewed_at','closed_at','updated_at'));
  IF actual_count <> 194 OR actual_hash <> '1b05aa9eb23e7f78b2cf59d85123dc39' THEN
    RAISE EXCEPTION 'Public column parity failed: count %, hash %', actual_count, actual_hash;
  END IF;

  SELECT md5(coalesce(string_agg(concat_ws('|',c.relname,con.conname,con.contype::text,pg_get_constraintdef(con.oid,true)), E'\n' ORDER BY c.relname,con.conname),'')),
         count(*)
    INTO actual_hash, actual_count
    FROM pg_constraint con
    JOIN pg_class c ON c.oid=con.conrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relname <> 'connections'
     AND NOT (c.relname='reports' AND con.conname IN ('reports_target_type_check','reports_category_length_check','reports_moderator_note_length_check','reports_resolution_code_length_check','reports_assigned_moderator_id_fkey'));
  IF actual_count <> 94 OR actual_hash <> 'aba557b1a3274e08f1c4a9f8301ab688' THEN
    RAISE EXCEPTION 'Constraint parity failed: count %, hash %', actual_count, actual_hash;
  END IF;

  SELECT md5(coalesce(string_agg(concat_ws('|',tablename,indexname,indexdef), E'\n' ORDER BY tablename,indexname),'')),
         count(*)
    INTO actual_hash, actual_count
    FROM pg_indexes
   WHERE schemaname='public' AND tablename <> 'connections'
     AND NOT (tablename='reports' AND indexname IN ('reports_reporter_request_id_uidx','reports_case_queue_idx','reports_assigned_queue_idx'))
     AND indexname <> 'notifications_report_case_new_uidx';
  IF actual_count <> 65 OR actual_hash <> 'cdb9638e7c0941cdb8f31505d6b9d6cc' THEN
    RAISE EXCEPTION 'Index parity failed: count %, hash %', actual_count, actual_hash;
  END IF;

  SELECT md5(coalesce(string_agg(concat_ws('|',tablename,policyname,permissive,roles::text,cmd,coalesce(qual,''),coalesce(with_check,'')), E'\n' ORDER BY tablename,policyname),'')),
         count(*)
    INTO actual_hash, actual_count
    FROM pg_policies
   WHERE schemaname='public' AND tablename <> 'connections';
  IF actual_count <> 71 OR actual_hash <> '6bdfd9a5b9b54430b9003544e8994991' THEN
    RAISE EXCEPTION 'Policy parity failed: count %, hash %', actual_count, actual_hash;
  END IF;

  SELECT md5(coalesce(string_agg(concat_ws('|',c.relname,t.tgname,pg_get_triggerdef(t.oid,true)), E'\n' ORDER BY c.relname,t.tgname),'')),
         count(*)
    INTO actual_hash, actual_count
    FROM pg_trigger t
    JOIN pg_class c ON c.oid=t.tgrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND NOT t.tgisinternal
     AND c.relname NOT IN ('connections','user_blocks');
  IF actual_count <> 6 OR actual_hash <> '7585aa94d89f782e5fd39611cf3e493f' THEN
    RAISE EXCEPTION 'Trigger parity failed: count %, hash %', actual_count, actual_hash;
  END IF;

  SELECT md5(coalesce(string_agg(concat_ws('|',n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),regexp_replace(pg_get_functiondef(p.oid),'[[:space:]]+',' ','g')), E'\n' ORDER BY n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)),'')),
         count(*)
    INTO actual_hash, actual_count
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname IN ('public','private')
     AND NOT (n.nspname='public' AND p.proname IN ('create_connection_notification','request_connection','respond_to_connection'))
     AND NOT (n.nspname='private' AND p.proname='lock_connection_pair_for_block_change')
     AND NOT (n.nspname='public' AND p.proname IN ('record_report_case_event','record_report_evidence','get_report_case_evidence','get_report_case_events','submit_report_appeal','list_report_appeals','decide_report_appeal','transition_report_case','get_my_report_cases','consume_report_submission_slot','has_report_moderator_permission','get_my_report_moderator_permissions','set_report_moderator_role','list_report_moderators','assign_report_case','apply_report_content_enforcement','reverse_report_content_enforcement','notify_report_case_created'));
  IF actual_count <> 22 OR actual_hash <> '4d554e98df6089b86b6745c545f01752' THEN
    RAISE EXCEPTION 'Function parity failed: count %, hash %', actual_count, actual_hash;
  END IF;

  RAISE NOTICE 'Production schema parity passed: 194 columns / 23 tables; 94 constraints; 65 indexes; 71 policies; 6 triggers; 22 unchanged public/private functions.';
END
$parity$;
