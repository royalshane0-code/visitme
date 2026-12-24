drop policy if exists "post_media_insert_uploader" on public.post_media;
create policy "post_media_insert_own_post" on public.post_media
for insert to authenticated with check (
  uploader_id = (select auth.uid())
  and exists (
    select 1 from public.posts p
    where p.id = post_id and p.author_id = (select auth.uid())
  )
);;
