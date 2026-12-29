-- Compare the pre-existing public schema with the live VISITME production inventory.
-- Connection/report lifecycle and the new member-discovery profile and collection objects are
-- excluded because those feature migrations are intentionally not yet applied to production. All other public schema structures must match.
DO $parity$
DECLARE
  actual_hash text;
  actual_count bigint;
  function_mismatch boolean;
BEGIN
  SELECT md5(coalesce(string_agg(concat_ws('|',table_name,ordinal_position::text,column_name,data_type,udt_name,is_nullable,coalesce(column_default,''),coalesce(character_maximum_length::text,''),coalesce(numeric_precision::text,''),coalesce(numeric_scale::text,'')), E'\n' ORDER BY table_name,ordinal_position),'')),
         count(*)
    INTO actual_hash, actual_count
    FROM information_schema.columns
   WHERE table_schema='public'
     AND table_name NOT IN ('profile_featured_discoveries','profile_likes','profile_follows','profile_impressions','discovery_collections','discovery_collection_items','visit_invitations')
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
   WHERE n.nspname='public' AND c.relname NOT IN ('connections','profile_featured_discoveries','profile_likes','profile_follows','profile_impressions','discovery_collections','discovery_collection_items','visit_invitations')
     AND NOT (c.relname='reports' AND con.conname IN ('reports_target_type_check','reports_category_length_check','reports_moderator_note_length_check','reports_resolution_code_length_check','reports_assigned_moderator_id_fkey'));
  IF actual_count <> 94 OR actual_hash <> 'aba557b1a3274e08f1c4a9f8301ab688' THEN
    RAISE EXCEPTION 'Constraint parity failed: count %, hash %', actual_count, actual_hash;
  END IF;

  SELECT md5(coalesce(string_agg(concat_ws('|',tablename,indexname,indexdef), E'\n' ORDER BY tablename,indexname),'')),
         count(*)
    INTO actual_hash, actual_count
    FROM pg_indexes
   WHERE schemaname='public' AND tablename NOT IN ('connections','profile_featured_discoveries','profile_likes','profile_follows','profile_impressions','discovery_collections','discovery_collection_items','visit_invitations')
     AND NOT (tablename='reports' AND indexname IN ('reports_reporter_request_id_uidx','reports_case_queue_idx','reports_assigned_queue_idx'))
     AND indexname <> 'notifications_report_case_new_uidx';
  IF actual_count <> 65 OR actual_hash <> 'cdb9638e7c0941cdb8f31505d6b9d6cc' THEN
    RAISE EXCEPTION 'Index parity failed: count %, hash %', actual_count, actual_hash;
  END IF;

  SELECT md5(coalesce(string_agg(concat_ws('|',tablename,policyname,permissive,roles::text,cmd,coalesce(qual,''),coalesce(with_check,'')), E'\n' ORDER BY tablename,policyname),'')),
         count(*)
    INTO actual_hash, actual_count
    FROM pg_policies
   WHERE schemaname='public' AND tablename NOT IN ('connections','profile_featured_discoveries','profile_likes','profile_follows','profile_impressions','discovery_collections','discovery_collection_items','visit_invitations')
     AND NOT (tablename='post_media' AND policyname='anon_read_featured_discovery_media')
     AND policyname NOT IN ('anon_read_public_discovery_profiles','anon_read_public_discovery_places','anon_read_public_discovery_interests','anon_read_interest_catalogue');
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
     AND c.relname NOT IN ('connections','user_blocks','profile_featured_discoveries','profile_likes','profile_follows','profile_impressions','discovery_collections','discovery_collection_items','visit_invitations');
  IF actual_count <> 6 OR actual_hash <> '7585aa94d89f782e5fd39611cf3e493f' THEN
    RAISE EXCEPTION 'Trigger parity failed: count %, hash %', actual_count, actual_hash;
  END IF;

  -- Four pre-existing service-role-only RPCs are intentionally updated by
  -- the JWT-claims normalization migrations. Verify their new guard and ACL
  -- separately, while preserving exact parity for every other function.
  WITH expected(schema_name,function_name,identity_args,expected_hash) AS (
    VALUES
      ('private','get_my_post_impression_counts','_post_ids uuid[]','1f9e1125c1eb6cd1c965b8019ad556f0'),
      ('private','get_post_impression_counts','_post_ids uuid[]','e01dc7eaadcd68ca940508c073999db7'),
      ('private','is_account_active','','0ad9f40772a535318f880d0b09bdb5b0'),
      ('private','is_conversation_member','_conversation_id uuid','05988e2b8dee148996f8c9531be490c9'),
      ('private','record_post_impression','_post_id uuid','65ac56617fccd72509e1eee27fa46a78'),
      ('public','get_comment_moderation_count','_actor_id uuid, _since timestamp with time zone','18b9fb12b9ac91cccb5bba53cbe71ca7'),
      ('public','get_my_post_impression_counts','_post_ids uuid[]','c0b480f458ba5f745a005816c68a4add'),
      ('public','get_post_impression_counts','_post_ids uuid[]','ea3489f056e5e784b1a947d3637ef289'),
      ('public','get_post_moderation_count','_actor_id uuid, _since timestamp with time zone','39e7e438ec96e29bd11fc989e4b9b9cb'),
      ('public','get_visitme_admin_audit','','f85220c37a9080fe4789b9330cc07dc8'),
      ('public','handle_new_user','','dea8695e2d0856121d6d63990531fd49'),
      ('public','is_visitme_admin','','4b29cf052ec639b8071cf76c9154aa28'),
      ('public','link_comment_moderation_event','_event_id uuid, _comment_id uuid','ce9930116d797d68946511bfc73513fe'),
      ('public','link_post_moderation_event','_event_id uuid, _post_id uuid','8fb24e6634477ec31198f059846834bf'),
      ('public','record_comment_moderation_event','_post_id uuid, _actor_id uuid, _decision text, _categories text[], _score numeric, _provider text, _model text, _ruleset_version text, _reason text','10cd8f00940be89abb7eee65ed216d64'),
      ('public','record_post_impression','_post_id uuid','a14a5e91a817b9f4cc8355450429114a'),
      ('public','record_post_moderation_event','_actor_id uuid, _decision text, _categories text[], _score numeric, _provider text, _model text, _ruleset_version text, _reason text','1f0c681fd63e8bf3d6d666b293741884'),
      ('public','set_updated_at','','b4a5d9270d970ae671f53b84bdc8591d')
  ),
  actual AS (
    SELECT n.nspname AS schema_name,p.proname AS function_name,
      pg_get_function_identity_arguments(p.oid) AS identity_args,
      md5(pg_get_functiondef(p.oid)) AS actual_hash
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('public','private')
      AND NOT (n.nspname='public' AND p.proname IN ('create_connection_notification','request_connection','respond_to_connection'))
      AND NOT (n.nspname='private' AND p.proname='lock_connection_pair_for_block_change')
      AND NOT (n.nspname='public' AND p.proname IN ('create_visit_invitation','respond_to_visit_invitation','get_my_visit_invitations','can_view_discovery_profile','can_view_featured_discovery_media','get_profile_social_summary','record_profile_impression','save_profile_featured_discoveries','record_report_case_event','record_report_evidence','get_report_case_evidence','get_report_case_events','submit_report_appeal','list_report_appeals','decide_report_appeal','transition_report_case','get_my_report_cases','consume_report_submission_slot','has_report_moderator_permission','get_my_report_moderator_permissions','set_report_moderator_role','list_report_moderators','assign_report_case','apply_report_content_enforcement','reverse_report_content_enforcement','notify_report_case_created','is_visitme_admin_target','record_visitme_admin_audit','release_visitme_storage_ownership','set_visitme_suspension'))
      -- Onboarding worker RPCs and its private Auth trigger are feature-owned functions,
      -- verified by the onboarding harness rather than production schema parity.
      AND NOT (n.nspname='public' AND p.proname IN ('claim_member_onboarding_events','update_member_onboarding_event'))
      AND NOT (n.nspname='private' AND p.proname='enqueue_member_onboarding_confirmation')
  )
  SELECT
    (SELECT count(*) FROM actual),
    EXISTS (
      SELECT 1 FROM expected e LEFT JOIN actual a
        USING (schema_name,function_name,identity_args)
      WHERE a.actual_hash IS DISTINCT FROM e.expected_hash
    )
    INTO actual_count,function_mismatch;
  IF actual_count <> 18 OR function_mismatch THEN
    RAISE EXCEPTION 'Function parity failed: expected 18 unchanged functions, found % or a fingerprint mismatch', actual_count;
  END IF;

  IF (
    SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public'
      AND p.proname IN ('is_visitme_admin_target','record_visitme_admin_audit','release_visitme_storage_ownership','set_visitme_suspension')
      AND pg_get_functiondef(p.oid) LIKE '%request.jwt.claims%'
      AND pg_get_functiondef(p.oid) NOT LIKE '%request.jwt.claim.role%'
  ) <> 4 THEN
    RAISE EXCEPTION 'Expected all four normalized service-role guards to use the current JWT claims object';
  END IF;

  IF NOT (
    has_function_privilege('service_role','public.is_visitme_admin_target(uuid)','EXECUTE')
    AND NOT has_function_privilege('authenticated','public.is_visitme_admin_target(uuid)','EXECUTE')
    AND has_function_privilege('service_role','public.record_visitme_admin_audit(uuid,uuid,text,text,jsonb)','EXECUTE')
    AND NOT has_function_privilege('authenticated','public.record_visitme_admin_audit(uuid,uuid,text,text,jsonb)','EXECUTE')
    AND has_function_privilege('service_role','public.release_visitme_storage_ownership(uuid)','EXECUTE')
    AND NOT has_function_privilege('authenticated','public.release_visitme_storage_ownership(uuid)','EXECUTE')
    AND has_function_privilege('service_role','public.set_visitme_suspension(uuid,text,uuid,text)','EXECUTE')
    AND NOT has_function_privilege('authenticated','public.set_visitme_suspension(uuid,text,uuid,text)','EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Service-role-only function grants changed during JWT claims normalization';
  END IF;

  RAISE NOTICE 'Production schema parity passed: 194 columns / 23 tables; 94 constraints; 65 indexes; 71 policies; 6 triggers; 18 unchanged functions; 4 service-role guards normalized with grants preserved.';
END
$parity$;
