-- Normalize every remaining public service-role guard to the current PostgREST claims GUC.
-- This covers both whitespace variants left by earlier migrations. Privilege grants are unchanged.

do $migration$
declare
  v_function record;
  v_definition text;
  v_old_compact text := $old1$coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role'$old1$;
  v_old_spaced text := $old2$coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'$old2$;
  v_new text := $new$coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') <> 'service_role'$new$;
  v_updated integer := 0;
begin
  for v_function in
    select p.oid, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosrc like '%request.jwt.claim.role%'
  loop
    v_definition := pg_get_functiondef(v_function.oid);
    if position(v_old_compact in v_definition) > 0 then
      v_definition := replace(v_definition, v_old_compact, v_new);
    elsif position(v_old_spaced in v_definition) > 0 then
      v_definition := replace(v_definition, v_old_spaced, v_new);
    else
      raise exception 'Unrecognized legacy service-role guard in public.%', v_function.proname;
    end if;
    execute v_definition;
    v_updated := v_updated + 1;
  end loop;

  if v_updated <> 10 then
    raise exception 'Expected to normalize 10 remaining service-role guards, updated %; aborting migration', v_updated;
  end if;
end;
$migration$;
