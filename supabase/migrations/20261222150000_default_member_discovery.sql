begin;

-- New VISITME registrations should be discoverable by default.
alter table public.profiles
  alter column is_discoverable set default true,
  alter column profile_visibility set default 'public';

-- Existing profiles were created with the previous private defaults.
-- Make those existing members discoverable as requested, while preserving
-- any profile that has already chosen a non-default visibility setting.
update public.profiles
set is_discoverable = true,
    profile_visibility = 'public',
    updated_at = now()
where is_discoverable = false
  and profile_visibility = 'private';

-- Keep signup behavior explicit so future changes to column defaults
-- cannot silently hide newly registered members.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into public.profiles (id, display_name, is_discoverable, profile_visibility)
  values (
    new.id,
    coalesce(
      nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(pg_catalog.split_part(coalesce(new.email, ''), '@', 1), ''),
      'VISITME Member'
    ),
    true,
    'public'
  );
  return new;
end;
$function$;

commit;
