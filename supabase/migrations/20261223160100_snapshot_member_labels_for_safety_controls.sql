alter table public.user_blocks
  add column if not exists target_display_name text,
  add column if not exists target_username text;
alter table public.user_account_controls
  add column if not exists target_display_name text,
  add column if not exists target_username text;