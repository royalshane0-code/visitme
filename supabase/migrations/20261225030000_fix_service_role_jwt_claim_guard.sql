-- Correct service-role JWT claim lookup after PostgREST removed legacy singular claim GUCs.
-- Keep every existing EXECUTE grant unchanged; only update the claim source used by guards.

do $migration$
declare
  v_function record;
  v_definition text;
  v_old text := $old$coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role'$old$;
  v_new text := $new$coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') <> 'service_role'$new$;
  v_updated integer := 0;
begin
  for v_function in
    select p.oid, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosrc like '%current_setting(''request.jwt.claim.role'',true)%'
  loop
    v_definition := pg_get_functiondef(v_function.oid);
    if position(v_old in v_definition) = 0 then
      raise exception 'Expected legacy service-role guard not found in public.%', v_function.proname;
    end if;
    v_definition := replace(v_definition, v_old, v_new);
    execute v_definition;
    v_updated := v_updated + 1;
  end loop;

  if v_updated <> 9 then
    raise exception 'Expected to update 9 service-role guards, updated %; aborting migration', v_updated;
  end if;
end;
$migration$;
