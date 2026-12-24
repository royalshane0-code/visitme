
drop policy if exists "reactions_manage_self" on public.post_reactions;
create policy "reactions_insert_self" on public.post_reactions
for insert to authenticated with check (user_id = (select auth.uid()));
create policy "reactions_update_self" on public.post_reactions
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
create policy "reactions_delete_self" on public.post_reactions
for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "profile_interests_manage_self" on public.profile_interests;
create policy "profile_interests_insert_self" on public.profile_interests
for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "profile_interests_update_self" on public.profile_interests
for update to authenticated using (profile_id = (select auth.uid()))
with check (profile_id = (select auth.uid()));
create policy "profile_interests_delete_self" on public.profile_interests
for delete to authenticated using (profile_id = (select auth.uid()));

create index if not exists comments_author_idx on public.comments(author_id);
create index if not exists comments_parent_idx on public.comments(parent_comment_id);
create index if not exists groups_owner_idx on public.community_groups(owner_id);
create index if not exists conversation_members_user_idx on public.conversation_members(user_id);
create index if not exists conversations_created_by_idx on public.conversations(created_by);
create index if not exists messages_sender_idx on public.messages(sender_id);
create index if not exists notifications_actor_idx on public.notifications(actor_id);
create index if not exists post_media_uploader_idx on public.post_media(uploader_id);
create index if not exists post_reactions_user_idx on public.post_reactions(user_id);
create index if not exists posts_place_idx on public.posts(place_id);
create index if not exists reports_comment_idx on public.reports(comment_id);
create index if not exists reports_post_idx on public.reports(post_id);
create index if not exists reports_reported_user_idx on public.reports(reported_user_id);
create index if not exists reports_reporter_idx on public.reports(reporter_id);
create index if not exists saved_places_place_idx on public.saved_places(place_id);
create index if not exists user_blocks_blocked_idx on public.user_blocks(blocked_id);
;
