-- VISITME safety hardening: align private post-media reads with post visibility
-- and reduce client table privileges to the operations actually used by the app.
--
-- The posts subquery is evaluated under the requesting user's RLS context.
-- This preserves author preview access while requiring every other reader to
-- pass the posts table's approved + visibility + relationship/group + block/mute
-- policies before a signed media URL can be issued.

drop policy if exists authenticated_read_visible_post_media on storage.objects;

create policy authenticated_read_visible_post_media
on storage.objects
for select
to authenticated
using (
  bucket_id = 'post-media'
  and exists (
    select 1
    from public.post_media pm
    join public.posts p on p.id = pm.post_id
    where pm.bucket_id = objects.bucket_id
      and pm.object_path = objects.name
      and (
        p.author_id = (select auth.uid())
        or (
          p.moderation_status = 'approved'
          and (
            p.visibility = 'public'
            or (
              p.visibility = 'connections'
              and exists (
                select 1
                from public.connections c
                where c.status = 'accepted'
                  and (
                    (c.requester_id = (select auth.uid()) and c.recipient_id = p.author_id)
                    or
                    (c.recipient_id = (select auth.uid()) and c.requester_id = p.author_id)
                  )
              )
            )
            or (
              p.visibility = 'group'
              and exists (
                select 1
                from public.group_members gm
                where gm.group_id = p.group_id
                  and gm.user_id = (select auth.uid())
                  and gm.status = 'active'
              )
            )
          )
        )
      )
  )
);

-- Blocking is a signed-in member action only. The RLS policies already scope
-- every operation to blocker_id = auth.uid(); the grants now match that API.
revoke all privileges on table public.user_blocks from anon, authenticated;
grant select, insert, delete on table public.user_blocks to authenticated;

-- Reports are private to their reporter and moderators/service role. Clients
-- may submit and read their own reports, but cannot edit/delete them or access
-- this table anonymously. RLS continues to enforce reporter_id = auth.uid().
revoke all privileges on table public.reports from anon, authenticated;
grant select, insert on table public.reports to authenticated;
