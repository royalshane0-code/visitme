create policy "comments_hide_blocked_authors"
on public.comments as restrictive for select to authenticated
using (
  author_id is null
  or not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = comments.author_id)
       or (b.blocker_id = comments.author_id and b.blocked_id = (select auth.uid()))
  )
);