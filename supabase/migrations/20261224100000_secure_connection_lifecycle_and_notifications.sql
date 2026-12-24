-- Secure connection lifecycle and database-generated notifications.
-- Re-request policy: a new request may be sent after a previous request is
-- declined or cancelled. Closed rows remain as history; only one request may be
-- pending per unordered member pair at a time.

alter table public.connections
  drop constraint if exists connections_requester_id_recipient_id_key;

create unique index if not exists connections_one_pending_per_member_pair
  on public.connections (
    least(requester_id, recipient_id),
    greatest(requester_id, recipient_id)
  )
  where status = 'pending';

drop policy if exists connections_request_self on public.connections;
drop policy if exists connections_update_participants on public.connections;

-- Suspended or blocked participants must still be able to read their own
-- pending row so the recipient can decline and the requester can cancel it.
-- The RPCs below remain the only write path; direct table writes are revoked.
drop policy if exists active_account_required on public.connections;
create policy active_account_required
on public.connections as restrictive for select to authenticated
using (private.is_account_active() or status = 'pending');

drop policy if exists connections_no_blocked_participants on public.connections;
create policy connections_no_blocked_participants
on public.connections as restrictive for all to authenticated
using (
  status = 'pending'
  or not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid())
           and b.blocked_id in (connections.requester_id, connections.recipient_id))
       or (b.blocked_id = (select auth.uid())
           and b.blocker_id in (connections.requester_id, connections.recipient_id))
  )
)
with check (
  not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid())
           and b.blocked_id in (connections.requester_id, connections.recipient_id))
       or (b.blocked_id = (select auth.uid())
           and b.blocker_id in (connections.requester_id, connections.recipient_id))
  )
);

revoke all on table public.connections from anon, authenticated;
grant select on table public.connections to authenticated;

create or replace function public.request_connection(_recipient_id uuid)
returns public.connections
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_requester_id uuid := (select auth.uid());
  v_connection public.connections;
  v_pair_key text;
begin
  if v_requester_id is null then
    raise exception 'You must be signed in to send a connection request.' using errcode = '28000';
  end if;
  if not private.is_account_active() then
    raise exception 'Your account is not active.' using errcode = '42501';
  end if;
  if _recipient_id is null or _recipient_id = v_requester_id then
    raise exception 'Choose another VISITME member.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = _recipient_id
      and not exists (
        select 1 from private.suspended_accounts s
        where s.user_id = u.id and s.suspended_until > now()
      )
  ) or not exists (select 1 from public.profiles p where p.id = _recipient_id) then
    raise exception 'This member is not available for connection requests.' using errcode = 'P0002';
  end if;

  v_pair_key := least(v_requester_id::text, _recipient_id::text) || ':' ||
                greatest(v_requester_id::text, _recipient_id::text);
  perform pg_advisory_xact_lock(hashtextextended(v_pair_key, 0));

  if exists (
    select 1 from public.user_blocks b
    where b.blocker_id in (v_requester_id, _recipient_id)
      and b.blocked_id in (v_requester_id, _recipient_id)
  ) then
    raise exception 'A connection request cannot be sent because of a member safety setting.' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.connections c
    where c.status = 'accepted'
      and ((c.requester_id = v_requester_id and c.recipient_id = _recipient_id)
        or (c.requester_id = _recipient_id and c.recipient_id = v_requester_id))
  ) then
    raise exception 'You are already connected.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.connections c
    where c.status = 'pending'
      and ((c.requester_id = v_requester_id and c.recipient_id = _recipient_id)
        or (c.requester_id = _recipient_id and c.recipient_id = v_requester_id))
  ) then
    raise exception 'A connection request is already waiting for a response. Review your Connections.' using errcode = 'P0001';
  end if;

  insert into public.connections (requester_id, recipient_id, status)
  values (v_requester_id, _recipient_id, 'pending')
  returning * into v_connection;

  return v_connection;
exception
  when unique_violation then
    raise exception 'A connection request is already waiting for a response. Review your Connections.' using errcode = 'P0001';
end;
$function$;

create or replace function public.respond_to_connection(_connection_id uuid, _status text)
returns public.connections
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid := (select auth.uid());
  v_connection public.connections;
  v_pair_key text;
begin
  if v_actor_id is null then
    raise exception 'You must be signed in to respond to a connection request.' using errcode = '28000';
  end if;
  if _status is null or _status not in ('accepted', 'declined', 'cancelled') then
    raise exception 'Invalid connection status.' using errcode = '22023';
  end if;
  if _status = 'accepted' and not private.is_account_active() then
    raise exception 'Your account is not active.' using errcode = '42501';
  end if;

  select * into v_connection
  from public.connections c
  where c.id = _connection_id
  for update;

  if not found then
    raise exception 'Connection request not found.' using errcode = 'P0002';
  end if;
  if v_connection.status <> 'pending' then
    raise exception 'This connection request is no longer pending.' using errcode = 'P0001';
  end if;

  v_pair_key := least(v_connection.requester_id::text, v_connection.recipient_id::text) || ':' ||
                greatest(v_connection.requester_id::text, v_connection.recipient_id::text);
  perform pg_advisory_xact_lock(hashtextextended(v_pair_key, 0));

  if _status in ('accepted', 'declined') and v_actor_id <> v_connection.recipient_id then
    raise exception 'Only the recipient can accept or decline this request.' using errcode = '42501';
  end if;
  if _status = 'cancelled' and v_actor_id <> v_connection.requester_id then
    raise exception 'Only the requester can cancel this request.' using errcode = '42501';
  end if;

  if _status = 'accepted' and exists (
    select 1 from public.user_blocks b
    where b.blocker_id in (v_connection.requester_id, v_connection.recipient_id)
      and b.blocked_id in (v_connection.requester_id, v_connection.recipient_id)
  ) then
    raise exception 'This request cannot be accepted because of a member safety setting.' using errcode = '42501';
  end if;

  if _status = 'accepted' and exists (
    select 1
    from private.suspended_accounts s
    where s.user_id in (v_connection.requester_id, v_connection.recipient_id)
      and s.suspended_until > now()
  ) then
    raise exception 'A connection cannot be accepted while either member account is suspended.' using errcode = '42501';
  end if;

  update public.connections
  set status = _status
  where id = _connection_id
  returning * into v_connection;

  return v_connection;
end;
$function$;

revoke all on function public.request_connection(uuid) from public, anon;
revoke all on function public.respond_to_connection(uuid, text) from public, anon;
grant execute on function public.request_connection(uuid) to authenticated;
grant execute on function public.respond_to_connection(uuid, text) to authenticated;

create or replace function public.create_connection_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_user_id uuid;
  v_type text;
  v_preference_path text[];
  v_preferences jsonb;
begin
  if tg_op = 'INSERT' then
    v_actor_id := new.requester_id;
    v_user_id := new.recipient_id;
    v_type := 'connection_request';
    v_preference_path := array['visitme_preferences', 'notifications', 'connectionRequests'];
  elsif old.status is distinct from new.status then
    v_actor_id := (select auth.uid());
    if new.status = 'accepted' then
      v_user_id := new.requester_id;
      v_type := 'connection_accepted';
    elsif new.status = 'declined' then
      v_user_id := new.requester_id;
      v_type := 'connection_declined';
    elsif new.status = 'cancelled' then
      v_user_id := new.recipient_id;
      v_type := 'connection_cancelled';
    else
      return new;
    end if;
    v_preference_path := array['visitme_preferences', 'notifications', 'connectionUpdates'];
  else
    return new;
  end if;

  select u.raw_user_meta_data #> v_preference_path
    into v_preferences
  from auth.users u
  where u.id = v_user_id;

  if v_preferences = 'false'::jsonb then
    return new;
  end if;

  insert into public.notifications (
    user_id, actor_id, type, entity_type, entity_id, payload
  ) values (
    v_user_id,
    v_actor_id,
    v_type,
    'connection',
    new.id,
    jsonb_build_object('connection_id', new.id)
  );

  return new;
end;
$function$;

revoke all on function public.create_connection_notification() from public, anon, authenticated;

drop trigger if exists connections_create_notification on public.connections;
create trigger connections_create_notification
after insert or update of status on public.connections
for each row execute function public.create_connection_notification();

revoke insert on table public.notifications from anon, authenticated;

-- Serialize block/unblock changes with connection requests and responses for the
-- same member pair, so the safety check cannot race a concurrent block insert.
create or replace function private.lock_connection_pair_for_block_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_blocker_id uuid;
  v_blocked_id uuid;
  v_pair_key text;
begin
  if tg_op = 'DELETE' then
    v_blocker_id := old.blocker_id;
    v_blocked_id := old.blocked_id;
  else
    v_blocker_id := new.blocker_id;
    v_blocked_id := new.blocked_id;
  end if;

  v_pair_key := least(v_blocker_id::text, v_blocked_id::text) || ':' ||
                greatest(v_blocker_id::text, v_blocked_id::text);
  perform pg_advisory_xact_lock(hashtextextended(v_pair_key, 0));

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

revoke all on function private.lock_connection_pair_for_block_change() from public, anon, authenticated;
drop trigger if exists user_blocks_lock_connection_pair on public.user_blocks;
create trigger user_blocks_lock_connection_pair
before insert or delete on public.user_blocks
for each row execute function private.lock_connection_pair_for_block_change();
