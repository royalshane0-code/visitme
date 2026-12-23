grant usage on schema private to authenticated;
grant select on table private.admin_users to authenticated;
create policy "admin_users_read_own_active_role"
on private.admin_users for select to authenticated
using (user_id = (select auth.uid()) and is_active = true);

create or replace function public.is_visitme_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select exists (
    select 1 from private.admin_users a
    where a.user_id = (select auth.uid())
      and a.role = 'admin' and a.is_active = true
  );
$function$;
revoke all on function public.is_visitme_admin() from public, anon;
grant execute on function public.is_visitme_admin() to authenticated;