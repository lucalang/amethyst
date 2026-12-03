-- Personalization expansion: saved appearance profiles, collection identities and entry release dates.
--
-- * appearance_profiles: named snapshots of appearance settings (theme, motion, card style, sound pack, …).
--   `look` only ever holds presentation settings; applying a profile never touches content. Unknown or
--   no-longer-owned cosmetics in a look are skipped by the app when it is applied.
-- * collections.identity: optional per-collection visual details (page backdrop and trim). The accent,
--   icon and banner keep their own columns.
-- * entries.release_date: an optional, user-entered release day that powers Home's Upcoming releases widget.

-- ---------------------------------------------------------------------------
-- 1. Appearance profiles (mirrors viewer_presets)
-- ---------------------------------------------------------------------------
create table public.appearance_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  name text not null
    constraint appearance_profiles_name_valid check (char_length(name) between 1 and 40 and name = btrim(name)),
  look jsonb not null
    constraint appearance_profiles_look_valid check (jsonb_typeof(look) = 'object' and pg_column_size(look) <= 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index appearance_profiles_user_name on public.appearance_profiles (user_id, lower(name));
create index appearance_profiles_user_created on public.appearance_profiles (user_id, created_at);

create trigger appearance_profiles_set_updated_at before update on public.appearance_profiles
  for each row execute function public.set_updated_at();

create function public.appearance_profiles_limit()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('appearance_profiles:' || new.user_id::text, 0));
  if (select count(*) from public.appearance_profiles where user_id = new.user_id) >= 24 then
    raise exception 'appearance profile limit reached' using errcode = 'P0001', hint = 'profile_limit';
  end if;
  return new;
end;
$$;
revoke execute on function public.appearance_profiles_limit() from public, anon, authenticated;

create trigger appearance_profiles_limit before insert on public.appearance_profiles
  for each row execute function public.appearance_profiles_limit();

alter table public.appearance_profiles enable row level security;
create policy owner_access on public.appearance_profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.appearance_profiles from public, anon, authenticated;
grant select, delete on public.appearance_profiles to authenticated;
grant insert (name, look), update (name, look) on public.appearance_profiles to authenticated;
grant all on public.appearance_profiles to service_role;

-- ---------------------------------------------------------------------------
-- 2. Collection identity
-- ---------------------------------------------------------------------------
alter table public.collections
  add column identity jsonb not null default '{}'::jsonb
    constraint collections_identity_valid check (jsonb_typeof(identity) = 'object' and pg_column_size(identity) <= 512);

grant insert (identity), update (identity) on public.collections to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Entry release dates
-- ---------------------------------------------------------------------------
alter table public.entries
  add column release_date date
    constraint entries_release_date_valid check (release_date is null or release_date between date '1800-01-01' and date '2200-12-31');

-- Upcoming releases on Home read the account's dated entries in order.
create index entries_user_release_date on public.entries (user_id, release_date) where release_date is not null;

grant insert (release_date), update (release_date) on public.entries to authenticated;
