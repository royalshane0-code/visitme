drop policy if exists "group_members_read_members" on public.group_members;
create policy "group_members_read_own" on public.group_members
for select to authenticated using (user_id = (select auth.uid()));;
