-- Isolated PostgreSQL fixture for connection_lifecycle.sql.
-- This is test-only scaffolding; never apply it to Supabase production.

create role authenticated nologin;
create role anon nologin;

create schema auth;
create schema private;
create schema extensions;

grant usage on schema public, auth, private, extensions to authenticated;

create table auth.users (
  id uuid primary key,
  aud text,
  role text,
  email text unique,
  encrypted_password text,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $function$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$function$;
grant execute on function auth.uid() to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default ''
);

create or replace function public.test_create_profile_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$function$;

create trigger test_create_profile_after_auth_user
after insert on auth.users
for each row execute function public.test_create_profile_from_auth_user();

create table private.suspended_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  suspended_until timestamptz not null,
  reason text not null,
  actor_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table private.suspended_accounts enable row level security;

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

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint connections_requester_id_recipient_id_key unique (requester_id, recipient_id)
);
alter table public.connections enable row level security;

create table public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_no_self_block check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null,
  entity_type text,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;

create policy connections_read_participants
on public.connections for select to authenticated
using (requester_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create policy connections_request_self
on public.connections for insert to authenticated
with check (requester_id = (select auth.uid()));

create policy connections_update_participants
on public.connections for update to authenticated
using (requester_id = (select auth.uid()) or recipient_id = (select auth.uid()))
with check (requester_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create policy active_account_required
on public.connections as restrictive for all to authenticated
using (private.is_account_active())
with check (private.is_account_active());

create policy connections_no_blocked_participants
on public.connections as restrictive for all to authenticated
using (
  not exists (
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

create policy blocks_manage_blocker
on public.user_blocks for all to authenticated
using (blocker_id = (select auth.uid()))
with check (blocker_id = (select auth.uid()));

create policy notifications_read_own
on public.notifications for select to authenticated
using (user_id = (select auth.uid()));

create policy notifications_update_own
on public.notifications for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.connections to authenticated;
grant select on public.user_blocks to authenticated;
grant select, insert, update, delete on public.notifications to authenticated;
