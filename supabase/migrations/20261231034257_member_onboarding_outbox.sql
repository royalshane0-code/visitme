create table private.member_onboarding_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null default 'member_confirmed'
    check (event_type = 'member_confirmed'),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'retry', 'contact_synced', 'sent', 'dead', 'review')),
  attempt_count integer not null default 0
    check (attempt_count between 0 and 8),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  lock_token uuid,
  contact_synced_at timestamptz,
  welcome_send_started_at timestamptz,
  sent_at timestamptz,
  last_error_code text
    check (last_error_code is null or last_error_code ~ '^[a-z0-9_]{1,64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint member_onboarding_outbox_user_event_key unique (user_id, event_type)
);

create index member_onboarding_outbox_pending_idx
  on private.member_onboarding_outbox (next_attempt_at, created_at)
  where status in ('pending', 'retry');

create index member_onboarding_outbox_contact_synced_idx
  on private.member_onboarding_outbox (created_at)
  where status = 'contact_synced';

create index member_onboarding_outbox_stale_lock_idx
  on private.member_onboarding_outbox (locked_at)
  where status = 'processing';

alter table private.member_onboarding_outbox enable row level security;
revoke all on table private.member_onboarding_outbox from public, anon, authenticated, service_role;

comment on table private.member_onboarding_outbox is
  'Private, deduplicated queue of confirmed VISITME member onboarding events. Contains no email address or credential.';

create or replace function private.enqueue_member_onboarding_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.email_confirmed_at is null then
      return new;
    end if;
  elsif tg_op = 'UPDATE' then
    if old.email_confirmed_at is not null or new.email_confirmed_at is null then
      return new;
    end if;
  else
    return new;
  end if;

  insert into private.member_onboarding_outbox (user_id, event_type)
  values (new.id, 'member_confirmed')
  on conflict (user_id, event_type) do nothing;

  return new;
end;
$function$;

revoke all on function private.enqueue_member_onboarding_confirmation()
  from public, anon, authenticated, service_role;

drop trigger if exists on_auth_user_inserted_member_onboarding on auth.users;
create trigger on_auth_user_inserted_member_onboarding
after insert on auth.users
for each row
execute function private.enqueue_member_onboarding_confirmation();

drop trigger if exists on_auth_user_confirmed_member_onboarding on auth.users;
create trigger on_auth_user_confirmed_member_onboarding
after update of email_confirmed_at on auth.users
for each row
execute function private.enqueue_member_onboarding_confirmation();

create or replace function public.claim_member_onboarding_events(
  p_limit integer default 25,
  p_include_welcome boolean default false
)
returns table (
  event_id uuid,
  user_id uuid,
  attempt_count integer,
  contact_synced_at timestamptz,
  welcome_send_started_at timestamptz,
  lock_token uuid
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  return query
  with candidates as (
    select q.id
    from private.member_onboarding_outbox q
    where q.attempt_count < 8
      and (
        (q.status in ('pending', 'retry') and q.next_attempt_at <= now())
        or (p_include_welcome and q.status = 'contact_synced')
        or (q.status = 'processing' and q.locked_at < now() - interval '15 minutes')
      )
    order by q.created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit, 25), 1), 50)
  )
  update private.member_onboarding_outbox q
  set status = 'processing',
      attempt_count = q.attempt_count + 1,
      locked_at = now(),
      lock_token = gen_random_uuid(),
      updated_at = now()
  from candidates c
  where q.id = c.id
  returning q.id, q.user_id, q.attempt_count, q.contact_synced_at,
            q.welcome_send_started_at, q.lock_token;
end;
$function$;

create or replace function public.update_member_onboarding_event(
  p_event_id uuid,
  p_lock_token uuid,
  p_status text,
  p_error_code text default null,
  p_retry_after_seconds integer default null,
  p_contact_synced boolean default false,
  p_welcome_send_started boolean default false,
  p_mark_sent boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_status text := p_status;
  v_error text := nullif(left(coalesce(p_error_code, ''), 64), '');
  v_updated integer;
begin
  if v_status not in ('processing', 'retry', 'contact_synced', 'sent', 'dead', 'review') then
    raise exception 'Invalid onboarding event status.';
  end if;
  if v_error is not null and v_error !~ '^[a-z0-9_]{1,64}$' then
    raise exception 'Invalid onboarding error code.';
  end if;
  if v_status in ('retry') and (p_retry_after_seconds is null or p_retry_after_seconds < 1 or p_retry_after_seconds > 86400) then
    raise exception 'Retry delay must be between 1 and 86400 seconds.';
  end if;

  update private.member_onboarding_outbox q
  set status = v_status,
      next_attempt_at = case
        when v_status = 'retry' then now() + make_interval(secs => p_retry_after_seconds)
        when v_status = 'processing' then now()
        else null
      end,
      contact_synced_at = case
        when p_contact_synced then coalesce(q.contact_synced_at, now())
        else q.contact_synced_at
      end,
      welcome_send_started_at = case
        when p_welcome_send_started then coalesce(q.welcome_send_started_at, now())
        else q.welcome_send_started_at
      end,
      sent_at = case when p_mark_sent then now() else q.sent_at end,
      last_error_code = v_error,
      locked_at = case when v_status = 'processing' then now() else null end,
      lock_token = case when v_status = 'processing' then q.lock_token else null end,
      updated_at = now()
  where q.id = p_event_id
    and q.status = 'processing'
    and q.lock_token = p_lock_token;

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$function$;

revoke all on function public.claim_member_onboarding_events(integer, boolean)
  from public, anon, authenticated;
revoke all on function public.update_member_onboarding_event(uuid, uuid, text, text, integer, boolean, boolean, boolean)
  from public, anon, authenticated;

grant execute on function public.claim_member_onboarding_events(integer, boolean)
  to service_role;
grant execute on function public.update_member_onboarding_event(uuid, uuid, text, text, integer, boolean, boolean, boolean)
  to service_role;

comment on function public.claim_member_onboarding_events(integer, boolean) is
  'Atomically claims a bounded batch of private confirmed-member onboarding events for the trusted worker.';
comment on function public.update_member_onboarding_event(uuid, uuid, text, text, integer, boolean, boolean, boolean) is
  'Updates a claimed onboarding event only when the worker presents its current lock token.';
