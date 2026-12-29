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
  update private.member_onboarding_outbox q
  set status = case
        when q.welcome_send_started_at is not null then 'review'
        else 'dead'
      end,
      last_error_code = case
        when q.welcome_send_started_at is not null then 'welcome_delivery_uncertain'
        else 'worker_attempts_exhausted'
      end,
      next_attempt_at = null,
      locked_at = null,
      lock_token = null,
      updated_at = now()
  where q.status = 'processing'
    and q.locked_at < now() - interval '15 minutes'
    and q.attempt_count >= 8;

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
