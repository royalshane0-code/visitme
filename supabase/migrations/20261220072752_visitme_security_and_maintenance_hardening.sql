
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop policy if exists "group_members_read_members" on public.group_members;
create policy "group_members_read_members" on public.group_members
for select to authenticated using (
  user_id = (select auth.uid()) or exists (
    select 1 from public.group_members viewer
    where viewer.group_id = public.group_members.group_id
    and viewer.user_id = (select auth.uid()) and viewer.status = 'active'
  )
);

drop policy if exists "profiles_select_discoverable_or_self" on public.profiles;
create policy "profiles_select_discoverable_or_self" on public.profiles
for select to authenticated using (
  id = (select auth.uid()) or
  (is_discoverable = true and profile_visibility = 'public') or
  (profile_visibility = 'connections' and exists (
    select 1 from public.connections c
    where c.status = 'accepted'
    and ((c.requester_id = (select auth.uid()) and c.recipient_id = public.profiles.id)
      or (c.recipient_id = (select auth.uid()) and c.requester_id = public.profiles.id))
  ))
);

do $$
declare t text;
begin
  foreach t in array array['profiles','connections','places','posts','comments','community_groups','conversations'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
;
