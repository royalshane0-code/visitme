create or replace function public.release_visitme_storage_ownership(_target_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_count integer;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  update storage.objects
  set owner = null, owner_id = null
  where owner = _target_user_id or owner_id = _target_user_id::text;
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;
revoke all on function public.release_visitme_storage_ownership(uuid) from public, anon, authenticated;
grant execute on function public.release_visitme_storage_ownership(uuid) to service_role;