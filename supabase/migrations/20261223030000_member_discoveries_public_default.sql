-- New member discovery entries are public unless the member chooses Only Me.
-- Existing rows are intentionally untouched so previously private entries stay private.
alter table public.member_places
  alter column visibility set default 'public';
