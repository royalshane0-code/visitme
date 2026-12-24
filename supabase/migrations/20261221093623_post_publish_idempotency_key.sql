
alter table public.posts
  add column if not exists client_request_id uuid;

create unique index if not exists posts_author_client_request_id_uidx
  on public.posts (author_id, client_request_id)
  where client_request_id is not null;

comment on column public.posts.client_request_id is
  'Client-generated idempotency key for a single post publishing attempt.';
;
