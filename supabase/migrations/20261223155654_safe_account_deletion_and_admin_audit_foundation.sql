-- Preserve community-authored content when an account is removed.
-- Private account data remains cascade-deleted with the profile.

alter table public.posts alter column author_id drop not null;
alter table public.comments alter column author_id drop not null;
alter table public.messages alter column sender_id drop not null;
alter table public.post_media alter column uploader_id drop not null;
alter table public.community_groups alter column owner_id drop not null;
alter table public.conversations alter column created_by drop not null;
alter table public.reports alter column reporter_id drop not null;

alter table public.posts drop constraint if exists posts_author_id_fkey;
alter table public.posts add constraint posts_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;
alter table public.comments drop constraint if exists comments_author_id_fkey;
alter table public.comments add constraint comments_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;
alter table public.messages drop constraint if exists messages_sender_id_fkey;
alter table public.messages add constraint messages_sender_id_fkey
  foreign key (sender_id) references public.profiles(id) on delete set null;
alter table public.post_media drop constraint if exists post_media_uploader_id_fkey;
alter table public.post_media add constraint post_media_uploader_id_fkey
  foreign key (uploader_id) references public.profiles(id) on delete set null;
alter table public.community_groups drop constraint if exists community_groups_owner_id_fkey;
alter table public.community_groups add constraint community_groups_owner_id_fkey
  foreign key (owner_id) references public.profiles(id) on delete set null;
alter table public.conversations drop constraint if exists conversations_created_by_fkey;
alter table public.conversations add constraint conversations_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;
alter table public.reports drop constraint if exists reports_reporter_id_fkey;
alter table public.reports add constraint reports_reporter_id_fkey
  foreign key (reporter_id) references public.profiles(id) on delete set null;

create schema if not exists private;
create table if not exists private.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid
);
create table if not exists private.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  target_user_id uuid,
  action text not null check (action in ('suspend', 'unsuspend', 'delete')),
  reason text not null check (char_length(btrim(reason)) between 8 and 1000),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table private.admin_users enable row level security;
alter table private.admin_audit_log enable row level security;
revoke all on table private.admin_users, private.admin_audit_log from public, anon, authenticated;
grant select, insert, update, delete on table private.admin_users to service_role;
grant select, insert on table private.admin_audit_log to service_role;

create or replace function public.is_visitme_admin()
returns boolean
language sql
stable
security definer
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

create or replace function public.record_visitme_admin_audit(
  _actor_id uuid, _target_user_id uuid, _action text, _reason text, _details jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare v_id uuid;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Not authorized';
  end if;
  insert into private.admin_audit_log (actor_id, target_user_id, action, reason, details)
  values (_actor_id, _target_user_id, _action, btrim(_reason), coalesce(_details, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$function$;
revoke all on function public.record_visitme_admin_audit(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_visitme_admin_audit(uuid, uuid, text, text, jsonb) to service_role;
