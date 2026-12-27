-- Private, connection-gated VISIT invitations. No addresses or meeting coordinates are collected.
create table if not exists public.visit_invitations (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  direction text not null check (direction in ('visit_you','welcome_you','meet_somewhere','other')),
  custom_direction text not null default '',
  interests text[] not null default '{}',
  custom_interest text not null default '',
  reciprocal_answer text check (reciprocal_answer in ('yes','maybe','not_now')),
  sender_note text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','maybe','declined')),
  response_note text not null default '',
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint visit_invitations_no_self check (sender_id <> recipient_id),
  constraint visit_invitations_interests_limit check (cardinality(interests) <= 8),
  constraint visit_invitations_sender_note_length check (char_length(sender_note) <= 500),
  constraint visit_invitations_response_note_length check (char_length(response_note) <= 500),
  constraint visit_invitations_custom_interest_length check (char_length(custom_interest) <= 120),
  constraint visit_invitations_custom_direction_length check (char_length(custom_direction) <= 120)
);
create index if not exists visit_invitations_sender_created_idx on public.visit_invitations(sender_id, created_at desc);
create index if not exists visit_invitations_recipient_created_idx on public.visit_invitations(recipient_id, created_at desc);
alter table public.visit_invitations enable row level security;
revoke all on public.visit_invitations from public, anon, authenticated;
grant select on public.visit_invitations to authenticated;
drop policy if exists visit_invitations_participant_read on public.visit_invitations;
create policy visit_invitations_participant_read on public.visit_invitations
for select to authenticated using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create or replace function public.create_visit_invitation(
  _recipient_id uuid, _direction text, _custom_direction text, _interests text[], _custom_interest text, _sender_note text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_sender uuid := auth.uid();
  v_id uuid;
  v_pref jsonb;
begin
  if v_sender is null or not private.is_account_active() then raise exception 'Sign in with an active account to send an invitation.'; end if;
  if _recipient_id is null or _recipient_id = v_sender then raise exception 'Choose another member.'; end if;
  if _direction is null or _direction not in ('visit_you','welcome_you','meet_somewhere','other') then raise exception 'Choose a valid invitation.'; end if;
  if _direction = 'other' and char_length(btrim(coalesce(_custom_direction,''))) = 0 then raise exception 'Describe your invitation.'; end if;
  if char_length(coalesce(_custom_direction,'')) > 120 then raise exception 'Please shorten your invitation.'; end if;
  if coalesce(array_length(_interests,1),0) > 8 or char_length(coalesce(_custom_interest,'')) > 120 or char_length(coalesce(_sender_note,'')) > 500 then raise exception 'Please shorten your invitation.'; end if;
  if not public.can_view_discovery_profile(_recipient_id) then raise exception 'This member is not available.'; end if;
  if not exists (select 1 from public.connections c where c.status='accepted' and ((c.requester_id=v_sender and c.recipient_id=_recipient_id) or (c.requester_id=_recipient_id and c.recipient_id=v_sender))) then
    raise exception 'Connect with this member before sending a Visit invitation.';
  end if;
  if exists (select 1 from public.user_blocks b where (b.blocker_id=v_sender and b.blocked_id=_recipient_id) or (b.blocker_id=_recipient_id and b.blocked_id=v_sender))
     or exists (select 1 from public.user_account_controls c where c.owner_id=_recipient_id and c.target_id=v_sender and c.control_type in ('restrict','block')) then
    raise exception 'This invitation cannot be sent.';
  end if;
  insert into public.visit_invitations(sender_id,recipient_id,direction,custom_direction,interests,custom_interest,sender_note)
  values(v_sender,_recipient_id,_direction,case when _direction='other' then btrim(coalesce(_custom_direction,'')) else '' end,coalesce(_interests,'{}'),btrim(coalesce(_custom_interest,'')),btrim(coalesce(_sender_note,'')))
  returning id into v_id;
  select u.raw_user_meta_data #> array['visitme_preferences','notifications','visitInvitations'] into v_pref from auth.users u where u.id=_recipient_id;
  if v_pref is distinct from 'false'::jsonb then
    insert into public.notifications(user_id,actor_id,type,entity_type,entity_id,payload)
    values(_recipient_id,v_sender,'visit_invitation','visit_invitation',v_id,jsonb_build_object('visit_invitation_id',v_id));
  end if;
  return v_id;
end;
$$;

create or replace function public.respond_to_visit_invitation(
  _invitation_id uuid, _response text, _response_note text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_invitation public.visit_invitations%rowtype;
  v_pref jsonb;
begin
  if v_user is null or not private.is_account_active() then raise exception 'Sign in with an active account to respond.'; end if;
  if _response is null or _response not in ('accepted','maybe','declined') then raise exception 'Choose a valid response.'; end if;
  if char_length(coalesce(_response_note,'')) > 500 then raise exception 'Please shorten your reply.'; end if;
  select * into v_invitation from public.visit_invitations where id=_invitation_id for update;
  if not found or v_invitation.recipient_id <> v_user then raise exception 'This invitation is unavailable.'; end if;
  if v_invitation.status <> 'pending' then raise exception 'This invitation has already been answered.'; end if;
  if exists (select 1 from public.user_blocks b where (b.blocker_id=v_user and b.blocked_id=v_invitation.sender_id) or (b.blocker_id=v_invitation.sender_id and b.blocked_id=v_user)) then
    raise exception 'This invitation can no longer be answered.';
  end if;
  update public.visit_invitations set status=_response, reciprocal_answer=case _response when 'accepted' then 'yes' when 'maybe' then 'maybe' else 'not_now' end,
    response_note=btrim(coalesce(_response_note,'')), responded_at=now(), updated_at=now()
  where id=_invitation_id;
  select u.raw_user_meta_data #> array['visitme_preferences','notifications','visitUpdates'] into v_pref from auth.users u where u.id=v_invitation.sender_id;
  if v_pref is distinct from 'false'::jsonb then
    insert into public.notifications(user_id,actor_id,type,entity_type,entity_id,payload)
    values(v_invitation.sender_id,v_user,'visit_response','visit_invitation',_invitation_id,jsonb_build_object('visit_invitation_id',_invitation_id,'response',_response));
  end if;
  return _invitation_id;
end;
$$;

create or replace function public.get_my_visit_invitations()
returns table (
  id uuid, sender_id uuid, recipient_id uuid, direction text, custom_direction text, interests text[], custom_interest text,
  reciprocal_answer text, sender_note text, status text, response_note text, responded_at timestamptz,
  created_at timestamptz, sender_name text, recipient_name text, sender_username text, recipient_username text
)
language sql stable security definer set search_path = ''
as $$
  select v.id,v.sender_id,v.recipient_id,v.direction,v.custom_direction,v.interests,v.custom_interest,v.reciprocal_answer,
    v.sender_note,v.status,v.response_note,v.responded_at,v.created_at,
    coalesce(sp.display_name,'VISITME member'),coalesce(rp.display_name,'VISITME member'),sp.username,rp.username
  from public.visit_invitations v
  join public.profiles sp on sp.id=v.sender_id
  join public.profiles rp on rp.id=v.recipient_id
  where auth.uid() in (v.sender_id,v.recipient_id) and private.is_account_active()
  order by v.created_at desc;
$$;

revoke all on function public.create_visit_invitation(uuid,text,text,text[],text,text) from public, anon;
revoke all on function public.respond_to_visit_invitation(uuid,text,text) from public, anon;
revoke all on function public.get_my_visit_invitations() from public, anon;
grant execute on function public.create_visit_invitation(uuid,text,text,text[],text,text) to authenticated;
grant execute on function public.respond_to_visit_invitation(uuid,text,text) to authenticated;
grant execute on function public.get_my_visit_invitations() to authenticated;
comment on table public.visit_invitations is 'Private member-to-member visit invitations. Exact addresses and meeting coordinates are never collected.';
