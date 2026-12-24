
create index if not exists post_media_post_idx on public.post_media(post_id);

do $$
declare t text;
begin
  foreach t in array array['posts','comments','messages','notifications','connections','group_members'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
;
