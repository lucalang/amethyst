-- Two new cases, the Gilded Observatory and the Thornrose Cathedral, each with 21 case-only items:
-- six ornamented artwork frames, three avatar decorations, three banner themes, three profile frames,
-- two badges, two titles and two app themes. App themes become a cosmetic kind: the existing themes
-- stay free (they have no cosmetic_items row), case themes need owning before they can be picked.

alter table public.cosmetic_items drop constraint cosmetic_items_kind_check;
alter table public.cosmetic_items add constraint cosmetic_items_kind_check
  check (kind = any (array['frame', 'avatar_decoration', 'game', 'badge', 'title', 'profile_banner', 'profile_frame', 'theme']));

-- Frames and themes without a catalogue row are free; everything else needs owning.
create or replace function public._cosmetic_allowed(p_user uuid, p_item text, p_kind text)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select p_item is null
    or (p_kind in ('frame', 'theme') and not exists (select 1 from public.cosmetic_items where id = p_item))
    or exists (
      select 1
        from public.cosmetic_items c
        join public.user_cosmetics u on u.item_id = c.id
       where c.id = p_item and c.kind = p_kind and u.user_id = p_user
    );
$function$;

create or replace function public.users_check_cosmetics()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if (tg_op = 'INSERT' or new.avatar_decoration is distinct from old.avatar_decoration)
     and not public._cosmetic_allowed(new.id, new.avatar_decoration, 'avatar_decoration') then
    raise exception 'You don''t own that avatar decoration.' using errcode = '42501', hint = 'cosmetic_not_owned';
  end if;
  if (tg_op = 'INSERT' or (new.settings ->> 'artworkFrame') is distinct from (old.settings ->> 'artworkFrame'))
     and not public._cosmetic_allowed(new.id, new.settings ->> 'artworkFrame', 'frame') then
    raise exception 'You don''t own that frame.' using errcode = '42501', hint = 'cosmetic_not_owned';
  end if;
  if (tg_op = 'INSERT' or (new.settings ->> 'theme') is distinct from (old.settings ->> 'theme'))
     and not public._cosmetic_allowed(new.id, new.settings ->> 'theme', 'theme') then
    raise exception 'You don''t own that theme.' using errcode = '42501', hint = 'cosmetic_not_owned';
  end if;
  if (tg_op = 'INSERT' or new.profile_badge is distinct from old.profile_badge)
     and not public._cosmetic_allowed(new.id, new.profile_badge, 'badge') then
    raise exception 'You don''t own that badge.' using errcode = '42501', hint = 'cosmetic_not_owned';
  end if;
  if (tg_op = 'INSERT' or new.profile_title is distinct from old.profile_title)
     and not public._cosmetic_allowed(new.id, new.profile_title, 'title') then
    raise exception 'You don''t own that title.' using errcode = '42501', hint = 'cosmetic_not_owned';
  end if;
  return new;
end;
$function$;

create or replace function public.entries_check_frame()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if (tg_op = 'INSERT' or new.frame is distinct from old.frame)
     and not public._cosmetic_allowed(new.user_id, new.frame, 'frame') then
    raise exception 'You don''t own that frame.' using errcode = '42501', hint = 'cosmetic_not_owned';
  end if;
  if (tg_op = 'INSERT' or new.workspace_theme is distinct from old.workspace_theme)
     and not public._cosmetic_allowed(new.user_id, new.workspace_theme, 'theme') then
    raise exception 'You don''t own that theme.' using errcode = '42501', hint = 'cosmetic_not_owned';
  end if;
  return new;
end;
$function$;

-- The trigger only fired on frame changes; it now watches the workspace theme too.
do $$
declare
  v_trigger text;
begin
  select t.tgname into v_trigger
    from pg_trigger t join pg_proc p on p.oid = t.tgfoid
   where t.tgrelid = 'public.entries'::regclass and p.proname = 'entries_check_frame' and not t.tgisinternal;
  if v_trigger is not null then
    execute format('drop trigger %I on public.entries', v_trigger);
  end if;
  execute format('create trigger %I before insert or update of frame, workspace_theme on public.entries for each row execute function public.entries_check_frame()', coalesce(v_trigger, 'entries_check_frame'));
end $$;

insert into public.cosmetic_items (id, kind, price, available, source, secret, rarity) values
  -- Gilded Observatory
  ('banner-starfall', 'profile_banner', 0, false, 'case', false, 'common'),
  ('badge-astrolabe', 'badge', 0, false, 'case', false, 'common'),
  ('title-stargazer', 'title', 0, false, 'case', false, 'common'),
  ('profile-frame-starfiligree', 'profile_frame', 0, false, 'case', false, 'common'),
  ('banner-brass-dial', 'profile_banner', 0, false, 'case', false, 'uncommon'),
  ('badge-eclipse', 'badge', 0, false, 'case', false, 'uncommon'),
  ('comet-filigree', 'frame', 0, false, 'case', false, 'uncommon'),
  ('sextant-voyage', 'frame', 0, false, 'case', false, 'uncommon'),
  ('profile-frame-astrolabe', 'profile_frame', 0, false, 'case', false, 'epic'),
  ('armillary-sphere', 'avatar_decoration', 0, false, 'case', false, 'epic'),
  ('zodiac-dial', 'frame', 0, false, 'case', false, 'epic'),
  ('eclipse-crown', 'frame', 0, false, 'case', false, 'epic'),
  ('banner-orrery', 'profile_banner', 0, false, 'case', false, 'legendary'),
  ('brass-orrery', 'frame', 0, false, 'case', false, 'legendary'),
  ('crescent-veil', 'avatar_decoration', 0, false, 'case', false, 'legendary'),
  ('profile-frame-eclipse', 'profile_frame', 0, false, 'case', false, 'mythic'),
  ('parchment-atlas', 'theme', 0, false, 'case', false, 'mythic'),
  ('gilded-observatory', 'theme', 0, false, 'case', false, 'secret'),
  ('grand-observatory', 'frame', 0, false, 'case', false, 'prismatic'),
  ('sun-corona', 'avatar_decoration', 0, false, 'case', false, 'exalted'),
  ('title-celestial-cartographer', 'title', 0, false, 'case', false, 'amethyst'),
  -- Thornrose Cathedral
  ('banner-velvet-rose', 'profile_banner', 0, false, 'case', false, 'common'),
  ('badge-thornrose', 'badge', 0, false, 'case', false, 'common'),
  ('title-thornbound', 'title', 0, false, 'case', false, 'common'),
  ('profile-frame-thornvine', 'profile_frame', 0, false, 'case', false, 'common'),
  ('banner-cathedral', 'profile_banner', 0, false, 'case', false, 'uncommon'),
  ('badge-rose-window', 'badge', 0, false, 'case', false, 'uncommon'),
  ('thorn-vine', 'frame', 0, false, 'case', false, 'uncommon'),
  ('candle-vigil', 'frame', 0, false, 'case', false, 'uncommon'),
  ('profile-frame-ironwork', 'profile_frame', 0, false, 'case', false, 'epic'),
  ('thorn-circlet', 'avatar_decoration', 0, false, 'case', false, 'epic'),
  ('iron-gate', 'frame', 0, false, 'case', false, 'epic'),
  ('reliquary-gold', 'frame', 0, false, 'case', false, 'epic'),
  ('banner-thornrose', 'profile_banner', 0, false, 'case', false, 'legendary'),
  ('cathedral-arch', 'frame', 0, false, 'case', false, 'legendary'),
  ('rose-halo', 'avatar_decoration', 0, false, 'case', false, 'legendary'),
  ('profile-frame-reliquary', 'profile_frame', 0, false, 'case', false, 'mythic'),
  ('cathedral-dawn', 'theme', 0, false, 'case', false, 'mythic'),
  ('thornrose', 'theme', 0, false, 'case', false, 'secret'),
  ('thornrose-crown', 'frame', 0, false, 'case', false, 'prismatic'),
  ('cathedral-halo', 'avatar_decoration', 0, false, 'case', false, 'exalted'),
  ('title-thornrose-regent', 'title', 0, false, 'case', false, 'amethyst')
on conflict (id) do nothing;

insert into public.loot_cases (id, price, available, position) values
  ('observatory', 200, true, 1),
  ('thornrose', 200, true, 2)
on conflict (id) do nothing;

-- Same odds as the Release Case.
insert into public.loot_case_rarities (case_id, rarity, weight)
select c.id, r.rarity, r.weight
  from (values ('observatory'), ('thornrose')) c(id)
  cross join public.loot_case_rarities r
 where r.case_id = 'release'
on conflict do nothing;

insert into public.loot_case_items (case_id, item_id) values
  ('observatory', 'banner-starfall'), ('observatory', 'badge-astrolabe'), ('observatory', 'title-stargazer'),
  ('observatory', 'profile-frame-starfiligree'), ('observatory', 'banner-brass-dial'), ('observatory', 'badge-eclipse'),
  ('observatory', 'comet-filigree'), ('observatory', 'sextant-voyage'), ('observatory', 'profile-frame-astrolabe'),
  ('observatory', 'armillary-sphere'), ('observatory', 'zodiac-dial'), ('observatory', 'eclipse-crown'),
  ('observatory', 'banner-orrery'), ('observatory', 'brass-orrery'), ('observatory', 'crescent-veil'),
  ('observatory', 'profile-frame-eclipse'), ('observatory', 'parchment-atlas'), ('observatory', 'gilded-observatory'),
  ('observatory', 'grand-observatory'), ('observatory', 'sun-corona'), ('observatory', 'title-celestial-cartographer'),
  ('thornrose', 'banner-velvet-rose'), ('thornrose', 'badge-thornrose'), ('thornrose', 'title-thornbound'),
  ('thornrose', 'profile-frame-thornvine'), ('thornrose', 'banner-cathedral'), ('thornrose', 'badge-rose-window'),
  ('thornrose', 'thorn-vine'), ('thornrose', 'candle-vigil'), ('thornrose', 'profile-frame-ironwork'),
  ('thornrose', 'thorn-circlet'), ('thornrose', 'iron-gate'), ('thornrose', 'reliquary-gold'),
  ('thornrose', 'banner-thornrose'), ('thornrose', 'cathedral-arch'), ('thornrose', 'rose-halo'),
  ('thornrose', 'profile-frame-reliquary'), ('thornrose', 'cathedral-dawn'), ('thornrose', 'thornrose'),
  ('thornrose', 'thornrose-crown'), ('thornrose', 'cathedral-halo'), ('thornrose', 'title-thornrose-regent')
on conflict do nothing;
