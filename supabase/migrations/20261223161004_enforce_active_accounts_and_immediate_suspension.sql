create table if not exists private.suspended_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  suspended_until timestamptz not null,
  reason text not null,
  actor_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table private.suspended_accounts enable row level security;
revoke all on table private.suspended_accounts from public, anon, authenticated;
grant select, insert, update, delete on table private.suspended_accounts to service_role;

create or replace function private.is_account_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from auth.users u where u.id = (select auth.uid())
  )
  and not exists (
    select 1 from private.suspended_accounts s
    where s.user_id = (select auth.uid())
      and s.suspended_until > now()
  );
$function$;
revoke all on function private.is_account_active() from public, anon;
grant execute on function private.is_account_active() to authenticated;

create or replace function public.set_visitme_suspension(
  _target_user_id uuid,
  _duration text,
  _actor_id uuid,
  _reason text
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_until timestamptz;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  if _duration not in ('24h', '168h', '720h', '876000h') then
    raise exception 'Invalid suspension duration';
  end if;
  if char_length(btrim(_reason)) < 8 or char_length(btrim(_reason)) > 1000 then
    raise exception 'A valid moderation reason is required';
  end if;
  v_until := now() + case _duration
    when '24h' then interval '24 hours'
    when '168h' then interval '7 days'
    when '720h' then interval '30 days'
    else interval '100 years'
  end;
  insert into private.suspended_accounts (user_id, suspended_until, reason, actor_id, updated_at)
  values (_target_user_id, v_until, btrim(_reason), _actor_id, now())
  on conflict (user_id) do update
    set suspended_until = excluded.suspended_until,
        reason = excluded.reason,
        actor_id = excluded.actor_id,
        updated_at = now();
  return v_until;
end;
$function$;
revoke all on function public.set_visitme_suspension(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.set_visitme_suspension(uuid, text, uuid, text) to service_role;

do $policy$
declare
  v_table text;
  v_tables text[] := array[
    'profiles','posts','comments','connections','conversations','conversation_members',
    'messages','community_groups','group_members','member_places','notifications',
    'post_media','post_reactions','profile_interests','reports','saved_places',
    'user_account_controls','user_blocks','post_impressions'
  ];
begin
  foreach v_table in array v_tables loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = v_table and policyname = 'active_account_required'
    ) then
      execute format(
        'create policy active_account_required on public.%I as restrictive for all to authenticated using (private.is_account_active()) with check (private.is_account_active())',
        v_table
      );
    end if;
  end loop;
end;
$policy$;

do $storage_policy$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'active_account_required'
  ) then
    create policy active_account_required
    on storage.objects as restrictive for all to authenticated
    using (private.is_account_active())
    with check (private.is_account_active());
  end if;
end;
$storage_policy$;