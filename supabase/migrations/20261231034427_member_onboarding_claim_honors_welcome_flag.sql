CREATE OR REPLACE FUNCTION public.claim_member_onboarding_events(p_limit integer DEFAULT 25, p_include_welcome boolean DEFAULT false)
 RETURNS TABLE(event_id uuid, user_id uuid, attempt_count integer, contact_synced_at timestamp with time zone, welcome_send_started_at timestamp with time zone, lock_token uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update private.member_onboarding_outbox q
  set status = case
        when q.contact_synced_at is not null then 'review'
        else 'dead'
      end,
      last_error_code = case
        when q.contact_synced_at is not null then 'welcome_attempts_exhausted'
        else 'contact_sync_attempts_exhausted'
      end,
      next_attempt_at = null,
      locked_at = null,
      lock_token = null,
      updated_at = now()
  where q.status = 'processing'
    and q.locked_at < now() - interval '15 minutes'
    and (
      (q.contact_synced_at is null and q.contact_sync_attempt_count >= 8)
      or (q.contact_synced_at is not null and q.welcome_attempt_count >= 8)
    );

  return query
  with candidates as (
    select q.id
    from private.member_onboarding_outbox q
    where (
      (
        q.status in ('pending', 'retry')
        and q.next_attempt_at <= now()
        and q.contact_synced_at is null
        and q.contact_sync_attempt_count < 8
      )
      or (
        p_include_welcome
        and q.status = 'contact_synced'
        and q.contact_synced_at is not null
        and q.welcome_attempt_count < 8
      )
      or (
        p_include_welcome
        and q.status = 'retry'
        and q.next_attempt_at <= now()
        and q.contact_synced_at is not null
        and q.welcome_attempt_count < 8
      )
      or (
        q.status = 'processing'
        and q.locked_at < now() - interval '15 minutes'
        and (
          (q.contact_synced_at is null and q.contact_sync_attempt_count < 8)
          or (
            p_include_welcome
            and q.contact_synced_at is not null
            and q.welcome_attempt_count < 8
          )
        )
      )
    )
    order by q.created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit, 25), 1), 50)
  )
  update private.member_onboarding_outbox q
  set status = 'processing',
      contact_sync_attempt_count = case
        when q.contact_synced_at is null then q.contact_sync_attempt_count + 1
        else q.contact_sync_attempt_count
      end,
      welcome_attempt_count = case
        when q.contact_synced_at is not null then q.welcome_attempt_count + 1
        else q.welcome_attempt_count
      end,
      attempt_count = case
        when q.contact_synced_at is null then q.contact_sync_attempt_count + 1
        else q.welcome_attempt_count + 1
      end,
      locked_at = now(),
      lock_token = gen_random_uuid(),
      updated_at = now()
  from candidates c
  where q.id = c.id
  returning q.id, q.user_id, q.attempt_count, q.contact_synced_at,
            q.welcome_send_started_at, q.lock_token;
end;
$function$
