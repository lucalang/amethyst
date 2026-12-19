-- Username moderation.
-- 1. public.username_allowed(name): refuses offensive names (English and German), the same check as
--    src/lib/validation/username-moderation.ts (keep the lists in step; a unit test compares them).
--    A trigger applies it whenever a username is set or changed, so the API can't bypass the app's check.
--    Names that already exist are left alone until they change.
-- 2. Admins can reset a player's username (admin_reset_username): it is cleared, so the player has to pick
--    a new one before anything else loads, and `name_reset_at` tells them why. The reset is audited.

create function public.username_allowed(p_name text)
returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  v_folded text;
  v_compact text;
  v_squeezed text;
  v_two text;
  v_word text;
  v_tokens text[];
begin
  if p_name is null then
    return true;
  end if;
  v_folded := translate(replace(lower(p_name), 'ß', 'ss'), 'àáâãäåèéêëìíîïòóôõöùúûüýÿñç013457@$!8', 'aaaaaaeeeeiiiiooooouuuuyyncoieastasib');
  v_compact := regexp_replace(v_folded, '[^a-z]', '', 'g');
  foreach v_word in array array['scunthorpe', 'penistone', 'shiitake', 'shitake', 'snigger'] loop
    v_compact := replace(v_compact, v_word, '');
  end loop;
  v_two := regexp_replace(v_compact, '(.)\1\1+', '\1\1', 'g');
  v_squeezed := regexp_replace(v_compact, '(.)\1+', '\1', 'g');

  foreach v_word in array array[
    'fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'retard', 'whore', 'slut', 'penis', 'vagina',
    'pussy', 'porn', 'hitler', 'nazi', 'kkk', 'pedophile', 'paedophile', 'molest', 'jizz', 'wank', 'twat', 'bastard',
    'asshole', 'dildo', 'blowjob', 'handjob', 'tranny', 'chink', 'kike', 'wetback', 'siegheil',
    'scheiss', 'arschloch', 'fotze', 'hurensohn', 'wichser', 'wixxer', 'schlampe', 'missgeburt', 'spast', 'schwuchtel',
    'kanake', 'neger', 'ficken', 'ficker', 'nutte', 'judensau'
  ] loop
    if position(v_word in v_compact) > 0 or position(v_word in v_two) > 0 then
      return false;
    end if;
    if regexp_replace(v_word, '(.)\1+', '\1', 'g') = v_word and position(v_word in v_squeezed) > 0 then
      return false;
    end if;
  end loop;

  v_tokens := array_remove(regexp_split_to_array(v_folded, '[^a-z]+'), '') || v_compact;
  v_tokens := v_tokens || array(select regexp_replace(t, '(.)\1+', '\1', 'g') from unnest(v_tokens) t);
  return not (v_tokens && array[
    'ass', 'arse', 'tit', 'tits', 'cum', 'fag', 'fags', 'hoe', 'sex', 'rape', 'raped', 'rapist', 'anal', 'anus', 'cock',
    'dick', 'dicks', 'coon', 'spic', 'pedo', 'paedo', 'hure', 'arsch', 'fick', 'mongo', 'behindert'
  ]);
end;
$$;
grant execute on function public.username_allowed(text) to authenticated, service_role;

create function public.users_check_username() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.display_name is not null
     and (tg_op = 'INSERT' or new.display_name is distinct from old.display_name)
     and not public.username_allowed(new.display_name) then
    raise exception 'That username isn''t allowed. Pick a different one.' using errcode = '23514', hint = 'username_blocked';
  end if;
  return new;
end;
$$;
revoke all on function public.users_check_username() from public, anon, authenticated;

create trigger users_check_username before insert or update of display_name on public.users
  for each row execute function public.users_check_username();

-- ---------------------------------------------------------------------------
-- 2. Admin username reset
-- ---------------------------------------------------------------------------
alter table public.users add column name_reset_at timestamptz;

alter table public.admin_audit drop constraint admin_audit_action_check;
alter table public.admin_audit add constraint admin_audit_action_check check (action in (
  'admin_grant', 'admin_role_change', 'admin_revoke',
  'loot_override_create', 'loot_override_cancel', 'loot_override_use',
  'slot_override_create', 'slot_override_cancel', 'slot_override_use',
  'plinko_override_create', 'plinko_override_cancel', 'plinko_override_use',
  'crash_override_create', 'crash_override_cancel', 'crash_override_use',
  'mines_override_create', 'mines_override_cancel', 'mines_override_use',
  'towers_override_create', 'towers_override_cancel', 'towers_override_use',
  'season_premium_grant', 'season_premium_revoke',
  'coins_grant', 'coins_take',
  'cosmetic_grant', 'cosmetic_take',
  'booster_grant', 'booster_take', 'booster_end',
  'gift_send', 'gift_withdraw',
  'username_reset'
));

create function public.admin_reset_username(p_request uuid, p_user uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := public._admin_player_begin(p_request, p_user);
  v_name text;
begin
  if public._admin_request_done(p_request) then
    return jsonb_build_object('status', 'repeat');
  end if;
  select display_name into v_name from public.users where id = p_user for update;
  if v_name is null then
    return jsonb_build_object('status', 'unchanged');
  end if;
  update public.users set display_name = null, name_reset_at = now() where id = p_user;
  perform public._admin_log(v_actor, p_user, 'username_reset', jsonb_build_object('request', p_request, 'name', v_name));
  return jsonb_build_object('status', 'done');
end;
$$;
revoke all on function public.admin_reset_username(uuid, uuid) from public, anon;
grant execute on function public.admin_reset_username(uuid, uuid) to authenticated;
