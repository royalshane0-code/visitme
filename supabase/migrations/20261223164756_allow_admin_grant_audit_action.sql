alter table private.admin_audit_log
  drop constraint if exists admin_audit_log_action_check;

alter table private.admin_audit_log
  add constraint admin_audit_log_action_check
  check (action = any (array[
    'suspend'::text,
    'unsuspend'::text,
    'delete'::text,
    'admin_grant'::text
  ]));
