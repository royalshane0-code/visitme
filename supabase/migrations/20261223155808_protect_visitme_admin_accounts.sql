create or replace function public.is_visitme_admin_target(_target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  return exists (
    select 1 from private.admin_users a
    where a.user_id = _target_user_id and a.role = 'admin' and a.is_active = true
  );
end;
$function$;
revoke all on function public.is_visitme_admin_target(uuid) from public, anon, authenticated;
grant execute on function public.is_visitme_admin_target(uuid) to service_role;