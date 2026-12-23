-- VISITME account safety controls.
-- User-owned controls are deliberately separate from administrator moderation.

create table if not exists public.user_account_controls (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  control_type text not null check (control_type in ('mute', 'restrict')),
  created_at timestamptz not null default now(),
  primary key (owner_id, target_id, control_type),
  constraint user_account_controls_no_self check (owner_id <> target_id)
);

alter table public.user_account_controls enable row level security;
revoke all on table public.user_account_controls from anon, authenticated;
grant select, insert, delete on table public.user_account_controls to authenticated;

create policy "account_controls_read_own"
on public.user_account_controls for select to authenticated
using (owner_id = (select auth.uid()));

create policy "account_controls_insert_own"
on public.user_account_controls for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy "account_controls_delete_own"
on public.user_account_controls for delete to authenticated
using (owner_id = (select auth.uid()));

alter table public.user_blocks
  drop constraint if exists user_blocks_no_self_block;
alter table public.user_blocks
  add constraint user_blocks_no_self_block check (blocker_id <> blocked_id);

create policy "profiles_hide_blocked_accounts"
on public.profiles as restrictive for select to authenticated
using (
  not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = profiles.id)
       or (b.blocker_id = profiles.id and b.blocked_id = (select auth.uid()))
  )
);

create policy "posts_hide_muted_and_blocked_accounts"
on public.posts as restrictive for select to authenticated
using (
  not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = posts.author_id)
       or (b.blocker_id = posts.author_id and b.blocked_id = (select auth.uid()))
  )
  and not exists (
    select 1 from public.user_account_controls c
    where c.owner_id = (select auth.uid())
      and c.target_id = posts.author_id
      and c.control_type = 'mute'
  )
);

create policy "connections_no_blocked_participants"
on public.connections as restrictive for all to authenticated
using (
  not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id in (connections.requester_id, connections.recipient_id))
       or (b.blocked_id = (select auth.uid()) and b.blocker_id in (connections.requester_id, connections.recipient_id))
  )
)
with check (
  not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id in (connections.requester_id, connections.recipient_id))
       or (b.blocked_id = (select auth.uid()) and b.blocker_id in (connections.requester_id, connections.recipient_id))
  )
);

create policy "comments_respect_block_and_restrict"
on public.comments as restrictive for insert to authenticated
with check (
  not exists (
    select 1 from public.posts p
    where p.id = comments.post_id
      and (
        exists (
          select 1 from public.user_blocks b
          where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.author_id)
             or (b.blocker_id = p.author_id and b.blocked_id = (select auth.uid()))
        )
        or exists (
          select 1 from public.user_account_controls c
          where c.owner_id = p.author_id
            and c.target_id = (select auth.uid())
            and c.control_type = 'restrict'
        )
      )
  )
);

create policy "messages_respect_block_and_restrict_on_send"
on public.messages as restrictive for insert to authenticated
with check (
  not exists (
    select 1
    from public.conversation_members cm
    join public.user_blocks b
      on (b.blocker_id = (select auth.uid()) and b.blocked_id = cm.user_id)
      or (b.blocker_id = cm.user_id and b.blocked_id = (select auth.uid()))
    where cm.conversation_id = messages.conversation_id
      and cm.user_id <> (select auth.uid())
  )
  and not exists (
    select 1
    from public.conversation_members cm
    join public.user_account_controls c
      on c.owner_id = cm.user_id
     and c.target_id = (select auth.uid())
     and c.control_type = 'restrict'
    where cm.conversation_id = messages.conversation_id
      and cm.user_id <> (select auth.uid())
  )
);

create policy "messages_hide_blocked_senders"
on public.messages as restrictive for select to authenticated
using (
  sender_id is null
  or not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = messages.sender_id)
       or (b.blocker_id = messages.sender_id and b.blocked_id = (select auth.uid()))
  )
);
