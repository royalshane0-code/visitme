grant select on table private.admin_audit_log to authenticated;
create policy "admin_audit_log_read_active_admins"
on private.admin_audit_log for select to authenticated
using (
  exists (
    select 1 from private.admin_users a
    where a.user_id = (select auth.uid()) and a.is_active = true and a.role = 'admin'
  )
);

create or replace function public.get_visitme_admin_audit()
returns table (
  id uuid,
  actor_id uuid,
  target_user_id uuid,
  action text,
  reason text,
  details jsonb,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select l.id, l.actor_id, l.target_user_id, l.action, l.reason, l.details, l.created_at
  from private.admin_audit_log l
  order by l.created_at desc
  limit 50;
$function$;
revoke all on function public.get_visitme_admin_audit() from public, anon;
grant execute on function public.get_visitme_admin_audit() to authenticated;