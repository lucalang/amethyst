-- 1. Admins can queue a one-time Lootbox or Coin Slots outcome for any player, not just themselves.
--    `user_id` stays the player it applies to; `created_by` is the admin who queued it. An override only
--    applies while the admin who queued it is still an admin. One queued override per player and kind.
--    Overrides for someone else wait 7 days (your own still 24 hours), since they choose when to play.
-- 2. Usernames: sign-up reserves one, stored in public.users.display_name (unique, case-insensitive).

-- ---------------------------------------------------------------------------
-- 1. Overrides for other players
-- ---------------------------------------------------------------------------
alter table public.admin_loot_overrides add column created_by uuid references public.users (id) on delete set null;
alter table public.admin_slot_overrides add column created_by uuid references public.users (id) on delete set null;
update public.admin_loot_overrides set created_by = user_id;
update public.admin_slot_overrides set created_by = user_id;
create index admin_loot_overrides_creator on public.admin_loot_overrides (created_by, created_at desc);
create index admin_slot_overrides_creator on public.admin_slot_overrides (created_by, created_at desc);

-- The only change to the two games: the admin check reads the override's creator instead of the player.
-- Patched in place so every other line stays exactly as deployed; it fails loudly if the line moved.
do $patch$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_get_functiondef('public._loot_open(uuid, uuid, text, integer)'::regprocedure);
  v_new := replace(v_def, 'from public.app_admins a where a.user_id = p_user)', 'from public.app_admins a where a.user_id = o.created_by)');
  if v_new = v_def then raise exception '_loot_open: admin check not found'; end if;
  execute v_new;

  v_def := pg_get_functiondef('public.spin_slots(uuid, integer)'::regprocedure);
  v_new := replace(v_def, 'from public.app_admins a where a.user_id = v_user)', 'from public.app_admins a where a.user_id = o.created_by)');
  if v_new = v_def then raise exception 'spin_slots: admin check not found'; end if;
  execute v_new;

  -- Revoking an admin lapses everything they queued, for anyone.
  v_def := pg_get_functiondef('public.admin_set_role(uuid, text)'::regprocedure);
  v_new := replace(v_def, 'where user_id = p_user and status = ''queued''', 'where created_by = p_user and status = ''queued''');
  if v_new = v_def then raise exception 'admin_set_role: expiry not found'; end if;
  execute v_new;

  -- The dashboard lists what this admin queued, plus everything still waiting.
  v_def := pg_get_functiondef('public.admin_dashboard_state()'::regprocedure);
  v_new := replace(v_def, 'o where o.user_id = v_user order by o.created_at desc limit 10)',
    'o where o.created_by = v_user or o.status = ''queued'' order by (o.status = ''queued'') desc, o.created_at desc limit 30)');
  v_new := replace(v_new, 'perform public._admin_expire_overrides(v_user);', 'perform public._admin_expire_overrides(null);');
  if v_new = v_def or position('o.user_id = v_user' in v_new) > 0 then raise exception 'admin_dashboard_state: override lists not found'; end if;
  execute v_new;
end;
$patch$;

-- null expires everyone's.
create or replace function public._admin_expire_overrides(p_user uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.admin_loot_overrides set status = 'expired', resolved_at = now()
   where (p_user is null or user_id = p_user) and status = 'queued' and expires_at <= now();
  update public.admin_slot_overrides set status = 'expired', resolved_at = now()
   where (p_user is null or user_id = p_user) and status = 'queued' and expires_at <= now();
$$;

create or replace function public._admin_loot_override_json(r public.admin_loot_overrides)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'kind', 'loot', 'case', r.case_id, 'item', r.item_id,
    'rarity', (select c.rarity from public.cosmetic_items c where c.id = r.item_id),
    'status', case when r.status = 'queued' and r.expires_at <= now() then 'expired' else r.status end,
    'createdAt', r.created_at, 'expiresAt', r.expires_at, 'resolvedAt', r.resolved_at, 'openingId', r.opening_id,
    'playerId', r.user_id, 'player', public._admin_account_json(r.user_id)
  );
$$;

create or replace function public._admin_slot_override_json(r public.admin_slot_overrides)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'kind', 'slots', 'stops', to_jsonb(r.stops), 'symbols', to_jsonb(r.symbols), 'multiplier', r.multiplier,
    'status', case when r.status = 'queued' and r.expires_at <= now() then 'expired' else r.status end,
    'createdAt', r.created_at, 'expiresAt', r.expires_at, 'resolvedAt', r.resolved_at, 'spinId', r.spin_id,
    'bet', (select s.bet from public.slot_spins s where s.id = r.spin_id),
    'payout', (select s.payout from public.slot_spins s where s.id = r.spin_id),
    'playerId', r.user_id, 'player', public._admin_account_json(r.user_id)
  );
$$;

-- The player an override is for: the caller when null.
create function public._admin_override_player(p_actor uuid, p_user uuid)
returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_user is null then
    return p_actor;
  end if;
  if not exists (select 1 from public.users where id = p_user) then
    raise exception 'That account doesn''t exist.' using errcode = 'P0001', hint = 'account_not_found';
  end if;
  return p_user;
end;
$$;
revoke all on function public._admin_override_player(uuid, uuid) from public, anon, authenticated;

drop function public.admin_queue_loot_override(uuid, text, text);
create function public.admin_queue_loot_override(p_id uuid, p_case text, p_item text, p_user uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := public._require_admin();
  v_user uuid := public._admin_override_player(v_actor, p_user);
  v_row public.admin_loot_overrides;
begin
  if p_id is null or p_case is null or p_item is null then
    raise exception 'Choose a case and an item.' using errcode = '22023';
  end if;
  -- The same lock as opening cases, so queuing never races an opening.
  perform pg_advisory_xact_lock(hashtextextended('loot_openings:' || v_user::text, 0));

  select * into v_row from public.admin_loot_overrides where id = p_id;
  if found then
    if v_row.created_by is distinct from v_actor or v_row.user_id <> v_user or v_row.case_id <> p_case or v_row.item_id <> p_item then
      raise exception 'That request was already used for a different override.' using errcode = '22023';
    end if;
    return public._admin_loot_override_json(v_row);
  end if;

  perform public._admin_expire_overrides(v_user);
  if exists (select 1 from public.admin_loot_overrides where user_id = v_user and status = 'queued') then
    raise exception 'A Lootbox override is already queued for this player. Cancel it first.' using errcode = 'P0001', hint = 'override_queued';
  end if;
  if not public._loot_override_valid(p_case, p_item) then
    raise exception 'That item isn''t in this case''s reward pool.' using errcode = 'P0001', hint = 'override_invalid';
  end if;

  insert into public.admin_loot_overrides (id, user_id, created_by, case_id, item_id, expires_at)
  values (p_id, v_user, v_actor, p_case, p_item, now() + case when v_user = v_actor then interval '24 hours' else interval '7 days' end)
  returning * into v_row;
  perform public._admin_log(v_actor, v_user, 'loot_override_create', jsonb_build_object(
    'override', v_row.id, 'case', p_case, 'item', p_item,
    'rarity', (select rarity from public.cosmetic_items where id = p_item), 'expiresAt', v_row.expires_at
  ));
  return public._admin_loot_override_json(v_row);
end;
$$;

drop function public.admin_queue_slot_override(uuid, integer[]);
-- p_stops: one 0-based stop per reel; the payline symbols and multiplier come from the machine.
create function public.admin_queue_slot_override(p_id uuid, p_stops integer[], p_user uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := public._require_admin();
  v_user uuid := public._admin_override_player(v_actor, p_user);
  m public.slot_machines;
  v_row public.admin_slot_overrides;
  v_reel jsonb;
  v_symbols text[] := '{}';
begin
  if p_id is null or p_stops is null or cardinality(p_stops) <> 3 or array_position(p_stops, null) is not null then
    raise exception 'Pick a symbol for each reel.' using errcode = '22023';
  end if;
  select * into m from public.slot_machines where id = 'amethyst';
  if not found then
    raise exception 'The machine is closed right now.' using errcode = 'P0001', hint = 'item_unavailable';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('slot_overrides:' || v_user::text, 0));

  select * into v_row from public.admin_slot_overrides where id = p_id;
  if found then
    if v_row.created_by is distinct from v_actor or v_row.user_id <> v_user or v_row.stops <> p_stops then
      raise exception 'That request was already used for a different override.' using errcode = '22023';
    end if;
    return public._admin_slot_override_json(v_row);
  end if;

  for v_i in 1 .. 3 loop
    v_reel := m.reels -> (v_i - 1);
    if p_stops[v_i] < 0 or p_stops[v_i] >= jsonb_array_length(v_reel) then
      raise exception 'That outcome isn''t on reel %.', v_i using errcode = 'P0001', hint = 'override_invalid';
    end if;
    v_symbols := v_symbols || (v_reel ->> p_stops[v_i]);
  end loop;

  perform public._admin_expire_overrides(v_user);
  if exists (select 1 from public.admin_slot_overrides where user_id = v_user and status = 'queued') then
    raise exception 'A Coin Slots override is already queued for this player. Cancel it first.' using errcode = 'P0001', hint = 'override_queued';
  end if;

  insert into public.admin_slot_overrides (id, user_id, created_by, machine, stops, symbols, multiplier, expires_at)
  values (p_id, v_user, v_actor, m.id, p_stops, v_symbols, public._slot_multiplier(m.paytable, v_symbols),
          now() + case when v_user = v_actor then interval '24 hours' else interval '7 days' end)
  returning * into v_row;
  perform public._admin_log(v_actor, v_user, 'slot_override_create', jsonb_build_object(
    'override', v_row.id, 'machine', m.id, 'stops', to_jsonb(p_stops), 'symbols', to_jsonb(v_symbols),
    'multiplier', v_row.multiplier, 'expiresAt', v_row.expires_at
  ));
  return public._admin_slot_override_json(v_row);
end;
$$;

-- Any admin can cancel a queued override. Cancelling twice answers with the cancelled one; a used or
-- expired one can't be cancelled.
create or replace function public.admin_cancel_override(p_kind text, p_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := public._require_admin();
  v_loot public.admin_loot_overrides;
  v_slot public.admin_slot_overrides;
  v_status text;
begin
  if p_id is null or p_kind is null or p_kind not in ('loot', 'slots') then
    raise exception 'Choose an override to cancel.' using errcode = '22023';
  end if;
  perform public._admin_expire_overrides(null);

  if p_kind = 'loot' then
    -- The row lock orders this against an opening using it at the same moment.
    update public.admin_loot_overrides set status = 'cancelled', resolved_at = now()
     where id = p_id and status = 'queued'
    returning * into v_loot;
    if found then
      perform public._admin_log(v_actor, v_loot.user_id, 'loot_override_cancel', jsonb_build_object('override', v_loot.id, 'case', v_loot.case_id, 'item', v_loot.item_id));
      return public._admin_loot_override_json(v_loot);
    end if;
    select * into v_loot from public.admin_loot_overrides where id = p_id;
    v_status := v_loot.status;
    if v_status = 'cancelled' then
      return public._admin_loot_override_json(v_loot);
    end if;
  else
    update public.admin_slot_overrides set status = 'cancelled', resolved_at = now()
     where id = p_id and status = 'queued'
    returning * into v_slot;
    if found then
      perform public._admin_log(v_actor, v_slot.user_id, 'slot_override_cancel', jsonb_build_object('override', v_slot.id, 'stops', to_jsonb(v_slot.stops), 'symbols', to_jsonb(v_slot.symbols)));
      return public._admin_slot_override_json(v_slot);
    end if;
    select * into v_slot from public.admin_slot_overrides where id = p_id;
    v_status := v_slot.status;
    if v_status = 'cancelled' then
      return public._admin_slot_override_json(v_slot);
    end if;
  end if;

  if v_status is null then
    raise exception 'That override couldn''t be found.' using errcode = 'P0001', hint = 'override_not_found';
  end if;
  raise exception 'This override was already %.', case v_status when 'consumed' then 'used' else v_status end
    using errcode = 'P0001', hint = 'override_used';
end;
$$;

revoke all on function public.admin_queue_loot_override(uuid, text, text, uuid) from public, anon;
revoke all on function public.admin_queue_slot_override(uuid, integer[], uuid) from public, anon;
grant execute on function public.admin_queue_loot_override(uuid, text, text, uuid) to authenticated;
grant execute on function public.admin_queue_slot_override(uuid, integer[], uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Usernames
-- ---------------------------------------------------------------------------
-- Usernames are public on leaderboards; the sign-up form asks before an account exists, so anon may call it.
create function public.username_available(p_name text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.users where lower(display_name) = lower(btrim(p_name)));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- A new profile takes the username chosen at sign-up. If someone else claimed it before the email was
-- confirmed, the profile starts without one and the app asks for another.
create or replace function public.ensure_profile() returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_name text := nullif(btrim(auth.jwt() -> 'user_metadata' ->> 'username'), '');
begin
  if exists (select 1 from public.users where id = v_user) then
    return;
  end if;
  begin
    insert into public.users (id, display_name) values (v_user, v_name) on conflict (id) do nothing;
  exception when unique_violation or check_violation then
    insert into public.users (id) values (v_user) on conflict (id) do nothing;
  end;
end;
$$;

notify pgrst, 'reload schema';
