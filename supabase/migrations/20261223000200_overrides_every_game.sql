-- Overrides for every gambling game: Lootboxes, Coin Slots, Plinko, Crash, Mines and Towers.
--
-- * One table for all games. An override is a `rule` (what should happen), how many `plays` it covers
--   (1-10) and, if wanted, a gift note the player sees after their first rigged win.
-- * It still replaces only the random draw. Bets, paytables, multipliers, payout limits, ownership and
--   refunds run exactly as before, and each use is stored in the same transaction as the play.
-- * Mines and Towers decide while the player picks: a rigged round moves a mine (or trap) away from the
--   picked tile, or under it. The number of mines never changes, and the board shown at the end is the
--   board that was played.
-- * Players can't read overrides or their uses. The only trace they can see is the gift note.
--
-- Rules, by game (`mode` first):
--   loot    item {case, item} · rarity {case or null, rarity}: that rarity or better · lose {case or null}
--   slots   win · big · near · lose · stops {stops, symbols, multiplier}
--   plinko  win · big · near · lose · best · worst · min {min}: at least that multiplier
--   crash   win · big · near · lose · point {point}
--   mines, towers   win · big · near (towers) · lose · safe; all carry {safe, then}: that many safe picks,
--                   then 'normal' luck or 'lose'
--
-- public.admin_loot_overrides and public.admin_slot_overrides are copied over and no longer used.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
create table public.admin_overrides (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  created_by uuid references public.users (id) on delete set null,
  game text not null check (game in ('loot', 'slots', 'plinko', 'crash', 'mines', 'towers')),
  rule jsonb not null check (jsonb_typeof(rule) = 'object' and rule ? 'mode'),
  plays integer not null default 1 check (plays between 1 and 10),
  used integer not null default 0 check (used between 0 and plays),
  gift boolean not null default false,
  note text check (char_length(note) between 1 and 120),
  -- The play that showed the gift note, so a retried request shows it again and later wins don't.
  gift_ref uuid,
  status text not null default 'queued' check (status in ('queued', 'consumed', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  resolved_at timestamptz,
  check ((status = 'queued') = (resolved_at is null)),
  check ((status = 'consumed') = (used = plays))
);
create unique index admin_overrides_one_queued on public.admin_overrides (user_id, game) where status = 'queued';
create index admin_overrides_creator on public.admin_overrides (created_by, created_at desc);

-- One row per rigged play: `ref` is the opening, spin, drop or round id.
create table public.admin_override_uses (
  game text not null,
  ref uuid not null,
  position integer not null default 0,
  override_id uuid not null references public.admin_overrides (id) on delete cascade,
  used_at timestamptz not null default now(),
  primary key (game, ref, position)
);
create index admin_override_uses_override on public.admin_override_uses (override_id, used_at);

alter table public.admin_overrides enable row level security;
alter table public.admin_override_uses enable row level security;
revoke all on public.admin_overrides, public.admin_override_uses from public, anon, authenticated;
grant all on public.admin_overrides, public.admin_override_uses to service_role;

insert into public.admin_overrides (id, user_id, created_by, game, rule, used, status, created_at, expires_at, resolved_at)
select id, user_id, created_by, 'loot', jsonb_build_object('mode', 'item', 'case', case_id, 'item', item_id),
       (status = 'consumed')::integer, status, created_at, expires_at, resolved_at
  from public.admin_loot_overrides
union all
select id, user_id, created_by, 'slots', jsonb_build_object('mode', 'stops', 'stops', to_jsonb(stops), 'symbols', to_jsonb(symbols), 'multiplier', multiplier),
       (status = 'consumed')::integer, status, created_at, expires_at, resolved_at
  from public.admin_slot_overrides;
insert into public.admin_override_uses (game, ref, override_id, used_at)
select 'loot', opening_id, id, resolved_at from public.admin_loot_overrides where status = 'consumed'
union all
select 'slots', spin_id, id, resolved_at from public.admin_slot_overrides where status = 'consumed';
-- The copies are the live ones from here on.
update public.admin_loot_overrides set status = 'expired', resolved_at = now() where status = 'queued';
update public.admin_slot_overrides set status = 'expired', resolved_at = now() where status = 'queued';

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
  'booster_grant', 'booster_take', 'booster_end'
));

-- ---------------------------------------------------------------------------
-- 2. Queueing and cancelling
-- ---------------------------------------------------------------------------
create function public._override_action(p_game text, p_verb text)
returns text
language sql immutable set search_path = '' as $$
  select case p_game when 'slots' then 'slot' else p_game end || '_override_' || p_verb;
$$;

-- null expires everyone's.
create or replace function public._admin_expire_overrides(p_user uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.admin_overrides set status = 'expired', resolved_at = now()
   where (p_user is null or user_id = p_user) and status = 'queued' and expires_at <= now();
$$;

-- Checks a rule and returns the form the games read; anything it doesn't know is refused.
create function public._override_rule(p_game text, p_rule jsonb)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_mode text := p_rule ->> 'mode';
  v_case text := p_rule ->> 'case';
  v_reels jsonb;
  v_stops integer[];
  v_symbols text[];
  v_paytable jsonb;
  v_floors integer := case p_game when 'mines' then 24 else 8 end;
  v_safe integer;
  v_then text := 'normal';
begin
  if p_game = 'loot' then
    if v_mode = 'item' and public._loot_override_valid(v_case, p_rule ->> 'item') then
      return jsonb_build_object('mode', v_mode, 'case', v_case, 'item', p_rule ->> 'item');
    end if;
    if v_case is null or exists (select 1 from public._loot_tiers(v_case)) then
      if v_mode = 'lose' then
        return jsonb_build_object('mode', v_mode, 'case', v_case);
      elsif v_mode = 'rarity' and exists (select 1 from public.rarities where id = p_rule ->> 'rarity') then
        return jsonb_build_object('mode', v_mode, 'case', v_case, 'rarity', p_rule ->> 'rarity');
      end if;
    end if;
  elsif p_game = 'slots' then
    if v_mode in ('win', 'big', 'near', 'lose') then
      return jsonb_build_object('mode', v_mode);
    elsif v_mode = 'stops' and jsonb_typeof(p_rule -> 'stops') = 'array' and jsonb_array_length(p_rule -> 'stops') = 3 then
      select m.reels, m.paytable into v_reels, v_paytable from public.slot_machines m where m.id = 'amethyst';
      v_stops := array(select s::integer from jsonb_array_elements_text(p_rule -> 'stops') s);
      -- The symbols these stops show now; the override only applies while they still do.
      v_symbols := array(select v_reels -> (i - 1) ->> v_stops[i] from generate_series(1, 3) i where v_stops[i] >= 0);
      if cardinality(v_symbols) = 3 and array_position(v_symbols, null) is null then
        return jsonb_build_object('mode', v_mode, 'stops', to_jsonb(v_stops), 'symbols', to_jsonb(v_symbols), 'multiplier', public._slot_multiplier(v_paytable, v_symbols));
      end if;
    end if;
  elsif p_game = 'plinko' then
    if v_mode in ('win', 'big', 'near', 'lose', 'best', 'worst') then
      return jsonb_build_object('mode', v_mode);
    elsif v_mode = 'min' and (p_rule ->> 'min')::numeric between 0.1 and 1000 then
      return jsonb_build_object('mode', v_mode, 'min', round((p_rule ->> 'min')::numeric, 2));
    end if;
  elsif p_game = 'crash' then
    if v_mode in ('win', 'big', 'near', 'lose') then
      return jsonb_build_object('mode', v_mode);
    elsif v_mode = 'point' and (p_rule ->> 'point')::numeric between 1 and 1000 then
      return jsonb_build_object('mode', v_mode, 'point', round((p_rule ->> 'point')::numeric, 2));
    end if;
  elsif p_game in ('mines', 'towers') then
    if v_mode = 'win' then
      v_safe := 3;
    elsif v_mode = 'big' then
      v_safe := v_floors;
    elsif v_mode = 'lose' then
      v_safe := 0;
      v_then := 'lose';
    elsif v_mode = 'near' and p_game = 'towers' then
      v_safe := v_floors - 1;
      v_then := 'lose';
    elsif v_mode = 'safe' and (p_rule ->> 'safe')::integer between 0 and v_floors and p_rule ->> 'then' in ('normal', 'lose') then
      v_safe := (p_rule ->> 'safe')::integer;
      v_then := p_rule ->> 'then';
    end if;
    if v_safe is not null then
      return jsonb_build_object('mode', v_mode, 'safe', v_safe, 'then', v_then);
    end if;
  end if;
  raise exception 'That outcome isn''t available for this game.' using errcode = 'P0001', hint = 'override_invalid';
end;
$$;

-- What one rigged play came to. Open Crash, Mines and Towers rounds are `live`.
create function public._override_result(p_game text, p_ref uuid, p_position integer)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select case p_game
    when 'loot' then (select jsonb_build_object('item', r.item_id, 'rarity', r.rarity) from public.loot_opening_results r where r.opening_id = p_ref and r.position = p_position)
    when 'slots' then (select jsonb_build_object('bet', s.bet, 'payout', s.payout, 'symbols', to_jsonb(s.symbols)) from public.slot_spins s where s.id = p_ref)
    when 'plinko' then (select jsonb_build_object('bet', d.bet, 'payout', d.payout) from public.plinko_drops d where d.id = p_ref)
    when 'crash' then (select jsonb_build_object('bet', c.bet, 'payout', c.payout, 'live', c.status = 'flying') from public.crash_rounds c where c.id = p_ref)
    when 'mines' then (select jsonb_build_object('bet', m.bet, 'payout', m.payout, 'live', m.status = 'active') from public.mines_rounds m where m.id = p_ref)
    when 'towers' then (select jsonb_build_object('bet', t.bet, 'payout', t.payout, 'live', t.status = 'active') from public.towers_rounds t where t.id = p_ref)
  end;
$$;

create function public._admin_override_json(r public.admin_overrides)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'game', r.game, 'rule', r.rule, 'plays', r.plays, 'used', r.used, 'gift', r.gift, 'note', r.note,
    'rarity', (select c.rarity from public.cosmetic_items c where c.id = r.rule ->> 'item'),
    'status', case when r.status = 'queued' and r.expires_at <= now() then 'expired' else r.status end,
    'createdAt', r.created_at, 'expiresAt', r.expires_at, 'resolvedAt', r.resolved_at,
    'playerId', r.user_id, 'player', public._admin_account_json(r.user_id),
    'results', coalesce((
      select jsonb_agg(x.result order by x.used_at, x.position)
        from (select u.used_at, u.position, public._override_result(u.game, u.ref, u.position) as result
                from public.admin_override_uses u where u.override_id = r.id) x
       where x.result is not null
    ), '[]'::jsonb)
  );
$$;

create function public.admin_queue_override(p_id uuid, p_game text, p_rule jsonb, p_plays integer default 1, p_user uuid default null,
                                            p_gift boolean default false, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := public._require_admin();
  v_user uuid := public._admin_override_player(v_actor, p_user);
  v_rule jsonb;
  v_note text := case when p_gift then nullif(btrim(p_note), '') end;
  v_row public.admin_overrides;
begin
  if p_id is null or p_game is null or p_rule is null or p_plays is null or p_plays not between 1 and 10 or char_length(v_note) > 120 then
    raise exception 'Choose a game, an outcome and 1 to 10 plays.' using errcode = '22023';
  end if;
  v_rule := public._override_rule(p_game, p_rule);

  select * into v_row from public.admin_overrides where id = p_id;
  if found then
    if v_row.created_by is distinct from v_actor or v_row.user_id <> v_user or v_row.game <> p_game or v_row.rule <> v_rule or v_row.plays <> p_plays then
      raise exception 'That request was already used for a different override.' using errcode = '22023';
    end if;
    return public._admin_override_json(v_row);
  end if;

  perform public._admin_expire_overrides(v_user);
  insert into public.admin_overrides (id, user_id, created_by, game, rule, plays, gift, note, expires_at)
  values (p_id, v_user, v_actor, p_game, v_rule, p_plays, coalesce(p_gift, false), v_note,
          now() + case when v_user = v_actor then interval '24 hours' else interval '7 days' end)
  on conflict (user_id, game) where status = 'queued' do nothing
  returning * into v_row;
  if v_row.id is null then
    raise exception 'This player already has an override waiting for that game. Cancel it first.' using errcode = 'P0001', hint = 'override_queued';
  end if;
  perform public._admin_log(v_actor, v_user, public._override_action(p_game, 'create'),
    v_rule || jsonb_build_object('override', v_row.id, 'plays', p_plays, 'gift', v_row.gift, 'expiresAt', v_row.expires_at));
  return public._admin_override_json(v_row);
end;
$$;

-- Any admin can cancel a queued override, also a half-used one; plays already made stay as they are.
-- Cancelling twice answers with the cancelled one.
create or replace function public.admin_cancel_override(p_kind text, p_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := public._require_admin();
  v_row public.admin_overrides;
begin
  if p_id is null or p_kind is null then
    raise exception 'Choose an override to cancel.' using errcode = '22023';
  end if;
  perform public._admin_expire_overrides(null);
  -- The row lock orders this against a play using it at the same moment.
  update public.admin_overrides set status = 'cancelled', resolved_at = now()
   where id = p_id and game = p_kind and status = 'queued'
  returning * into v_row;
  if found then
    perform public._admin_log(v_actor, v_row.user_id, public._override_action(v_row.game, 'cancel'),
      v_row.rule || jsonb_build_object('override', v_row.id, 'plays', v_row.plays, 'used', v_row.used));
    return public._admin_override_json(v_row);
  end if;
  select * into v_row from public.admin_overrides where id = p_id and game = p_kind;
  if not found then
    raise exception 'That override couldn''t be found.' using errcode = 'P0001', hint = 'override_not_found';
  elsif v_row.status = 'cancelled' then
    return public._admin_override_json(v_row);
  end if;
  raise exception 'This override was already %.', case v_row.status when 'consumed' then 'used' else v_row.status end
    using errcode = 'P0001', hint = 'override_used';
end;
$$;

-- For app versions from before this change.
create or replace function public.admin_queue_loot_override(p_id uuid, p_case text, p_item text, p_user uuid default null)
returns jsonb
language sql security definer set search_path = '' as $$
  select public.admin_queue_override(p_id, 'loot', jsonb_build_object('mode', 'item', 'case', p_case, 'item', p_item), 1, p_user);
$$;
create or replace function public.admin_queue_slot_override(p_id uuid, p_stops integer[], p_user uuid default null)
returns jsonb
language sql security definer set search_path = '' as $$
  select public.admin_queue_override(p_id, 'slots', jsonb_build_object('mode', 'stops', 'stops', to_jsonb(p_stops)), 1, p_user);
$$;

-- ---------------------------------------------------------------------------
-- 3. Using an override (called by the games, inside the play's transaction)
-- ---------------------------------------------------------------------------
-- The player's waiting override for this game, locked, or a null row. It only counts while the admin who
-- queued it is still one. `p_case`: the case being opened. `p_auto`: whether a Crash launch has an auto
-- cash-out; a near miss needs one to miss, so without it the override keeps waiting.
create function public._override_take(p_user uuid, p_game text, p_case text default null, p_auto boolean default true)
returns public.admin_overrides
language sql volatile security definer set search_path = '' as $$
  select o.* from public.admin_overrides o
   where o.user_id = p_user and o.game = p_game and o.status = 'queued' and o.expires_at > now()
     and exists (select 1 from public.app_admins a where a.user_id = o.created_by)
     and (p_game <> 'loot' or o.rule ->> 'case' is null or o.rule ->> 'case' = p_case)
     and (p_game <> 'crash' or o.rule ->> 'mode' <> 'near' or p_auto)
   for update of o;
$$;

create function public._override_use(p_override public.admin_overrides, p_ref uuid, p_position integer, p_details jsonb)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.admin_overrides;
begin
  insert into public.admin_override_uses (game, ref, position, override_id, used_at)
  values (p_override.game, p_ref, p_position, p_override.id, clock_timestamp());
  update public.admin_overrides
     set used = used + 1,
         status = case when used + 1 = plays then 'consumed' else status end,
         resolved_at = case when used + 1 = plays then now() end
   where id = p_override.id
  returning * into r;
  perform public._admin_log(r.user_id, r.user_id, public._override_action(r.game, 'use'),
    p_details || jsonb_build_object('override', r.id, 'ref', p_ref, 'play', r.used, 'plays', r.plays));
end;
$$;

-- The gift note for a play that won, or null. Only an override's first win carries it.
create function public._override_gift(p_game text, p_ref uuid)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.admin_overrides;
begin
  update public.admin_overrides o set gift_ref = p_ref
   where o.gift and o.rule ->> 'mode' <> 'lose' and (o.gift_ref is null or o.gift_ref = p_ref)
     and o.id in (select u.override_id from public.admin_override_uses u where u.game = p_game and u.ref = p_ref)
  returning * into r;
  if r.id is null then
    return null;
  end if;
  return jsonb_build_object('from', (select u.display_name from public.users u where u.id = r.created_by), 'note', r.note);
end;
$$;

-- A uniform number in (0, 1).
create function public._override_unit()
returns double precision
language sql volatile set search_path = '' as $$
  select (public._casino_bits() + 1)::double precision / 4294967297;
$$;

-- Coin Slots stops for a rule: the machine's own odds, limited to the outcomes the rule allows (the
-- smallest -ln(u)/ways wins, which picks each with a chance in proportion to its ways). Null if the
-- machine has no such outcome any more.
create function public._override_slots(m public.slot_machines, p_rule jsonb)
returns integer[]
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_mode text := p_rule ->> 'mode';
  v_top text;
  v_symbols text[];
  v_stops integer[];
begin
  if v_mode = 'stops' then
    v_stops := array(select s::integer from jsonb_array_elements_text(p_rule -> 'stops') s);
    return case when to_jsonb(array(select m.reels -> (i - 1) ->> v_stops[i] from generate_series(1, 3) i)) = p_rule -> 'symbols' then v_stops end;
  end if;

  if v_mode = 'near' then
    -- Two jackpot symbols, and the third one right next to the line.
    select r ->> 'symbol' into v_top from jsonb_array_elements(m.paytable) r
     where (r ->> 'count')::integer = 3 order by (r ->> 'pays')::integer desc limit 1;
    select array[a.stop, b.stop, c.stop] into v_stops
      from (select ord::integer - 1 as stop, sym from jsonb_array_elements_text(m.reels -> 0) with ordinality e(sym, ord)) a,
           (select ord::integer - 1 as stop, sym from jsonb_array_elements_text(m.reels -> 1) with ordinality e(sym, ord)) b,
           (select ord::integer - 1 as stop, sym, v_top in (lag(sym) over (order by ord), lead(sym) over (order by ord)) as beside
              from jsonb_array_elements_text(m.reels -> 2) with ordinality e(sym, ord)) c
     where a.sym = v_top and b.sym = v_top and c.sym <> v_top and public._slot_multiplier(m.paytable, array[a.sym, b.sym, c.sym]) = 0
     order by coalesce(c.beside, false) desc, public._casino_bits()
     limit 1;
    return v_stops;
  end if;

  with reel as (
    select r.ord, s.sym, count(*) as n
      from jsonb_array_elements(m.reels) with ordinality r(strip, ord), jsonb_array_elements_text(r.strip) s(sym)
     group by r.ord, s.sym
  ), combo as materialized (
    select array[a.sym, b.sym, c.sym] as symbols, a.n * b.n * c.n as ways,
           public._slot_multiplier(m.paytable, array[a.sym, b.sym, c.sym]) as mult
      from reel a, reel b, reel c where a.ord = 1 and b.ord = 2 and c.ord = 3
  )
  select symbols into v_symbols from combo
   where case v_mode when 'win' then mult > 1
                     when 'big' then mult >= least(20, (select max(mult) from combo))
                     else mult = 0 end
   order by -ln(public._override_unit()) / ways
   limit 1;
  if v_symbols is null then
    return null;
  end if;
  for i in 1 .. 3 loop
    v_stops := v_stops || (select e.ord::integer - 1 from jsonb_array_elements_text(m.reels -> (i - 1)) with ordinality e(sym, ord)
                            where e.sym = v_symbols[i] order by public._casino_bits() limit 1);
  end loop;
  return v_stops;
end;
$$;

-- A Plinko path that lands where the rule says, on whatever board the player chose. If the board has no
-- slot that good, the best one counts.
create function public._override_plinko(p_rule jsonb, p_mults numeric[])
returns boolean[]
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_mode text := p_rule ->> 'mode';
  v_rows integer := cardinality(p_mults) - 1;
  v_best numeric := (select max(m) from unnest(p_mults) m);
  v_floor numeric := least(v_best, case v_mode when 'big' then 10 when 'min' then (p_rule ->> 'min')::numeric else v_best end);
  v_rights integer;
  v_path boolean[] := '{}';
  v_go boolean;
begin
  select x.slot into v_rights
    from (select i - 1 as slot, p_mults[i] as m from generate_subscripts(p_mults, 1) i) x
   where case v_mode when 'win' then x.m > 1
                     when 'lose' then x.m < 1
                     when 'near' then x.slot in (1, v_rows - 1)
                     when 'worst' then x.m = (select min(m) from unnest(p_mults) m)
                     else x.m >= v_floor end
   -- Each slot keeps its natural weight: the number of paths that lead to it.
   order by -ln(public._override_unit()) / (factorial(v_rows) / (factorial(x.slot) * factorial(v_rows - x.slot)))::double precision
   limit 1;
  for i in 0 .. v_rows - 1 loop
    v_go := public._casino_below(v_rows - i) < v_rights;
    v_path := v_path || v_go;
    v_rights := v_rights - v_go::integer;
  end loop;
  return v_path;
end;
$$;

-- A Crash point. Wins always clear the player's auto cash-out; a near miss stops 0.01 short of it.
create function public._override_crash(p_rule jsonb, p_auto numeric)
returns numeric
language plpgsql volatile security definer set search_path = '' as $$
begin
  return case p_rule ->> 'mode'
    when 'lose' then 1
    when 'near' then greatest(1, round(p_auto, 2) - 0.01)
    when 'point' then (p_rule ->> 'point')::numeric
    else least(1000, floor(greatest(case p_rule ->> 'mode' when 'big' then 10 else 2 end, coalesce(p_auto, 0))::double precision
                           / public._override_unit() * 100) / 100)::numeric
  end;
end;
$$;

-- The rule a Mines or Towers round is being played under, or null.
create function public._override_shield(p_game text, p_ref uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select o.rule from public.admin_override_uses u join public.admin_overrides o on o.id = u.override_id
   where u.game = p_game and u.ref = p_ref;
$$;

-- The mines just before `p_tile` is revealed: moved out from under it, or one moved there.
create function public._override_mines(r public.mines_rounds, p_tile integer)
returns integer[]
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_rule jsonb := public._override_shield('mines', r.id);
  v_hit boolean := p_tile = any (r.mines);
  v_safe boolean := cardinality(r.revealed) < (v_rule ->> 'safe')::integer;
  v_other integer;
begin
  if v_rule is null or (v_safe and not v_hit) or (not v_safe and (v_hit or v_rule ->> 'then' <> 'lose')) then
    return r.mines;
  elsif v_safe then
    -- A hidden safe tile takes the mine. There is always one: without any, the round would be over.
    select t into v_other from generate_series(0, 24) t
     where t <> all (r.mines) and t <> all (r.revealed) order by public._casino_bits() limit 1;
    return array_replace(r.mines, p_tile, v_other);
  end if;
  return array_replace(r.mines, r.mines[1 + public._casino_below(cardinality(r.mines))], p_tile);
end;
$$;

-- The same for one Towers floor's trap mask.
create function public._override_towers(r public.towers_rounds, p_floor integer, p_tile integer)
returns integer[]
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_rule jsonb := public._override_shield('towers', r.id);
  v_mask integer := r.traps[p_floor + 1];
  v_hit boolean := (v_mask >> p_tile) & 1 = 1;
  v_safe boolean := p_floor < (v_rule ->> 'safe')::integer;
  v_other integer;
  v_traps integer[] := r.traps;
begin
  if v_rule is null or (v_safe and not v_hit) or (not v_safe and (v_hit or v_rule ->> 'then' <> 'lose')) then
    return r.traps;
  end if;
  -- Swap the picked tile with one of the other kind.
  select t into v_other from generate_series(0, (public._towers_shape(r.difficulty))[1] - 1) t
   where ((v_mask >> t) & 1 = 1) <> v_hit order by public._casino_bits() limit 1;
  v_traps[p_floor + 1] := v_mask # (1 << p_tile) # (1 << v_other);
  return v_traps;
end;
$$;

do $grants$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace and (p.proname like '\_override\_%' or p.proname in ('_admin_override_json', 'admin_queue_override'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', v_fn);
  end loop;
end;
$grants$;
grant execute on function public.admin_queue_override(uuid, text, jsonb, integer, uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The games. Patched in place, so every other line stays exactly as deployed; each patch fails loudly
--    if the text it replaces isn't there exactly once.
-- ---------------------------------------------------------------------------
-- Replaces everything from `p_from` up to and including `p_to` (just `p_from` when null).
create function pg_temp.patch(p_fn regprocedure, p_from text, p_to text, p_new text)
returns void
language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_fn);
  v_at integer := position(p_from in v_def);
  v_end integer;
begin
  if v_at = 0 or position(p_from in substr(v_def, v_at + 1)) > 0 then
    raise exception '%: expected exactly one "%"', p_fn, left(p_from, 80);
  end if;
  v_end := v_at + length(p_from);
  if p_to is not null then
    if position(p_to in substr(v_def, v_end)) = 0 then
      raise exception '%: "%" not found', p_fn, left(p_to, 80);
    end if;
    v_end := v_end + position(p_to in substr(v_def, v_end)) - 1 + length(p_to);
  end if;
  execute substr(v_def, 1, v_at - 1) || p_new || substr(v_def, v_end);
end;
$$;

-- Lootboxes: each case of an opening can be one rigged play.
select pg_temp.patch('public._loot_open(uuid, uuid, text, integer)', 'v_override public.admin_loot_overrides;', null,
$new$v_override public.admin_overrides;
  v_rigged boolean;
  v_low integer;
  v_high integer;$new$);
select pg_temp.patch('public._loot_open(uuid, uuid, text, integer)', '-- [Admin Dashboard] The opener''s own queued override', 'v_override := null;
    end if;
  end if;',
$new$-- [Admin Dashboard] The player's waiting override for this case (standard openings only, see open_loot_cases).
  if current_setting('amethyst.loot_override', true) = 'on' then
    v_override := public._override_take(p_user, 'loot', p_case);
    if v_override.rule ->> 'mode' = 'item' and not public._loot_override_valid(p_case, v_override.rule ->> 'item') then
      -- The case no longer drops that item: the override lapses and the draw stays random.
      update public.admin_overrides set status = 'expired', resolved_at = now() where id = v_override.id;
      v_override := null;
    end if;
  end if;$new$);
select pg_temp.patch('public._loot_open(uuid, uuid, text, integer)', 'if v_pos = 0 and v_override.id is not null then
      v_item := v_override.item_id;', null,
$new$v_rigged := v_override.id is not null and v_override.used + v_pos < v_override.plays;
    if v_rigged and v_override.rule ->> 'mode' = 'item' then
      v_item := v_override.rule ->> 'item';$new$);
select pg_temp.patch('public._loot_open(uuid, uuid, text, integer)', 'select sum(w.weight) into v_total from public._loot_weights(p_case, v_luck) w;', null,
$new$-- The rarities this draw may give: all of them, or a rule's "this or better" or "only the lowest".
      v_low := 0;
      v_high := 2147483647;
      if v_rigged then
        select case when v_override.rule ->> 'mode' = 'rarity' then least(max(rr.rank), (select x.rank from public.rarities x where x.id = v_override.rule ->> 'rarity')) else 0 end,
               case when v_override.rule ->> 'mode' = 'lose' then min(rr.rank) else 2147483647 end
          into v_low, v_high
          from public._loot_weights(p_case, v_luck) w join public.rarities rr on rr.id = w.rarity;
      end if;
      select sum(w.weight) into v_total
        from public._loot_weights(p_case, v_luck) w join public.rarities rr on rr.id = w.rarity where rr.rank between v_low and v_high;$new$);
select pg_temp.patch('public._loot_open(uuid, uuid, text, integer)', 'join public.rarities rr on rr.id = w.rarity) t', null,
$new$join public.rarities rr on rr.id = w.rarity where rr.rank between v_low and v_high) t$new$);
select pg_temp.patch('public._loot_open(uuid, uuid, text, integer)', 'v_prices[v_pos + 1], v_luck);', null,
$new$v_prices[v_pos + 1], v_luck);
    if v_rigged then
      perform public._override_use(v_override, p_opening, v_pos, (
        select jsonb_build_object('case', p_case, 'item', r.item_id, 'rarity', r.rarity, 'position', v_pos, 'duplicate', r.duplicate)
          from public.loot_opening_results r where r.opening_id = p_opening and r.position = v_pos
      ));
    end if;$new$);
select pg_temp.patch('public._loot_open(uuid, uuid, text, integer)', '-- [Admin Dashboard] Consumed in this transaction, together with the stored result.', '));
  end if;', '');
select pg_temp.patch('public.open_loot_cases(uuid, text, integer)', 'return public._loot_opening(p_opening) || jsonb_build_object(''remaining'', coalesce(v_left, 0),', null,
  'return public._loot_opening(p_opening) || jsonb_build_object(''gift'', public._override_gift(''loot'', p_opening), ''remaining'', coalesce(v_left, 0),');
select pg_temp.patch('public.open_loot_cases(uuid, text, integer)', 'return public._loot_opening(p_opening) || jsonb_build_object(''remaining'', v_left,', null,
  'return public._loot_opening(p_opening) || jsonb_build_object(''gift'', public._override_gift(''loot'', p_opening), ''remaining'', v_left,');

-- Coin Slots.
select pg_temp.patch('public.spin_slots(uuid, integer)', '-- [Admin Dashboard] The spinner''s own queued override', 'v_override := null;
      end if;
    end if;',
$new$-- [Admin Dashboard] The player's waiting override. It sets the stops; nothing else changes.
    v_override := public._override_take(v_user, 'slots');
    if v_override.id is not null then
      v_stops := public._override_slots(m, v_override.rule);
      if v_stops is null then
        -- The machine has changed and can't show that any more: the override lapses.
        update public.admin_overrides set status = 'expired', resolved_at = now() where id = v_override.id;
        v_override := null;
        v_stops := '{}';
      else
        v_symbols := array(select m.reels -> (i - 1) ->> v_stops[i] from generate_series(1, 3) i);
      end if;
    end if;$new$);
select pg_temp.patch('public.spin_slots(uuid, integer)', 'v_override public.admin_slot_overrides;
  v_ok boolean;', null, 'v_override public.admin_overrides;');
select pg_temp.patch('public.spin_slots(uuid, integer)', 'update public.admin_slot_overrides set status = ''consumed''', '));',
$new$perform public._override_use(v_override, p_spin, 0, jsonb_build_object(
        'bet', p_bet, 'stops', to_jsonb(v_stops), 'symbols', to_jsonb(v_symbols), 'multiplier', v_mult, 'payout', v_payout
      ));$new$);
select pg_temp.patch('public.spin_slots(uuid, integer)', '''replay'', v_replay,', null,
  '''replay'', v_replay, ''gift'', case when v_spin.payout > v_spin.bet then public._override_gift(''slots'', v_spin.id) end,');

-- Plinko.
select pg_temp.patch('public.plinko_drop(uuid, integer, integer, text)', 'v_bits bigint;', null, 'v_bits bigint;
  v_override public.admin_overrides;');
select pg_temp.patch('public.plinko_drop(uuid, integer, integer, text)', 'v_bits := public._casino_bits();', 'end loop;',
$new$v_override := public._override_take(v_user, 'plinko');
    if v_override.id is not null then
      v_path := public._override_plinko(v_override.rule, v_board.multipliers);
      v_slot := cardinality(array_positions(v_path, true));
    else
      v_bits := public._casino_bits();
      for i in 0 .. p_rows - 1 loop
        v_path := v_path || ((v_bits >> i) & 1 = 1);
        v_slot := v_slot + ((v_bits >> i) & 1)::integer;
      end loop;
    end if;$new$);
select pg_temp.patch('public.plinko_drop(uuid, integer, integer, text)', 'returning * into v_drop;', null,
$new$returning * into v_drop;
    if v_override.id is not null then
      perform public._override_use(v_override, p_drop, 0, jsonb_build_object('bet', p_bet, 'payout', v_payout, 'multiplier', v_mult));
    end if;$new$);
select pg_temp.patch('public.plinko_drop(uuid, integer, integer, text)', '''replay'', v_replay,', null,
  '''replay'', v_replay, ''gift'', case when v_drop.payout > v_drop.bet then public._override_gift(''plinko'', v_drop.id) end,');

-- Crash. The note comes with whichever answer tells the player they cashed out.
select pg_temp.patch('public.crash_launch(uuid, integer, numeric)', 'v_point numeric;', null, 'v_point numeric;
  v_override public.admin_overrides;');
select pg_temp.patch('public.crash_launch(uuid, integer, numeric)', 'v_point := least(1000, greatest(1, floor(0.97 / v_u * 100) / 100))::numeric;', null,
$new$v_point := least(1000, greatest(1, floor(0.97 / v_u * 100) / 100))::numeric;
  v_override := public._override_take(v_user, 'crash', null, p_auto is not null);
  if v_override.id is not null then
    v_point := public._override_crash(v_override.rule, round(p_auto, 2));
  end if;$new$);
select pg_temp.patch('public.crash_launch(uuid, integer, numeric)', 'returning * into r;', null,
$new$returning * into r;
  if v_override.id is not null then
    perform public._override_use(v_override, p_round, 0, jsonb_build_object('bet', p_bet, 'point', v_point));
  end if;$new$);
select pg_temp.patch('public.crash_launch(uuid, integer, numeric)', '''replay'', true,', null,
  '''replay'', true, ''gift'', case when r.payout > r.bet then public._override_gift(''crash'', r.id) end,');
select pg_temp.patch('public.crash_cashout(uuid)', 'return public._crash_json(r, v_now) || jsonb_build_object(', null,
  'return public._crash_json(r, v_now) || jsonb_build_object(''gift'', case when r.payout > r.bet then public._override_gift(''crash'', r.id) end, ');
select pg_temp.patch('public.crash_status()', 'else public._crash_json(r, v_now) end', null,
  'else public._crash_json(r, v_now) || jsonb_build_object(''gift'', case when r.payout > r.bet then public._override_gift(''crash'', r.id) end) end');

-- Mines and Towers. The round remembers its override through admin_override_uses.
select pg_temp.patch('public.mines_start(uuid, integer, integer)', 'v_swap integer;', null, 'v_swap integer;
  v_override public.admin_overrides;');
select pg_temp.patch('public.mines_start(uuid, integer, integer)', 'returning * into r;', null,
$new$returning * into r;
  v_override := public._override_take(v_user, 'mines');
  if v_override.id is not null then
    perform public._override_use(v_override, p_round, 0, jsonb_build_object('bet', p_bet, 'mines', p_mines));
  end if;$new$);
select pg_temp.patch('public.mines_reveal(uuid, integer)', 'if r.status = ''active'' and not (p_tile = any (r.revealed)) then', null,
$new$if r.status = 'active' and not (p_tile = any (r.revealed)) then
    update public.mines_rounds set mines = public._override_mines(r, p_tile) where id = r.id returning * into r;$new$);
select pg_temp.patch('public.mines_reveal(uuid, integer)', 'return public._mines_json(r) || jsonb_build_object(', null,
  'return public._mines_json(r) || jsonb_build_object(''gift'', case when r.payout > r.bet then public._override_gift(''mines'', r.id) end, ');
select pg_temp.patch('public.mines_cashout(uuid)', 'return public._mines_json(r) || jsonb_build_object(', null,
  'return public._mines_json(r) || jsonb_build_object(''gift'', case when r.payout > r.bet then public._override_gift(''mines'', r.id) end, ');

select pg_temp.patch('public.towers_start(uuid, integer, text)', 'v_swap integer;', null, 'v_swap integer;
  v_override public.admin_overrides;');
select pg_temp.patch('public.towers_start(uuid, integer, text)', 'returning * into r;', null,
$new$returning * into r;
  v_override := public._override_take(v_user, 'towers');
  if v_override.id is not null then
    perform public._override_use(v_override, p_round, 0, jsonb_build_object('bet', p_bet, 'difficulty', p_difficulty));
  end if;$new$);
select pg_temp.patch('public.towers_pick(uuid, integer, integer)', 'if r.status = ''active'' and p_floor = cardinality(r.picks) then', null,
$new$if r.status = 'active' and p_floor = cardinality(r.picks) then
    update public.towers_rounds set traps = public._override_towers(r, p_floor, p_tile) where id = r.id returning * into r;$new$);
select pg_temp.patch('public.towers_pick(uuid, integer, integer)', 'return public._towers_json(r) || jsonb_build_object(', null,
  'return public._towers_json(r) || jsonb_build_object(''gift'', case when r.payout > r.bet then public._override_gift(''towers'', r.id) end, ');
select pg_temp.patch('public.towers_cashout(uuid)', 'return public._towers_json(r) || jsonb_build_object(', null,
  'return public._towers_json(r) || jsonb_build_object(''gift'', case when r.payout > r.bet then public._override_gift(''towers'', r.id) end, ');

-- ---------------------------------------------------------------------------
-- 5. Revoking an admin, and the dashboard
-- ---------------------------------------------------------------------------
select pg_temp.patch('public.admin_set_role(uuid, text)', 'update public.admin_loot_overrides set', null, 'update public.admin_overrides set');

-- `overrides` is everything still waiting plus the latest this admin queued. `loot` and `slots` are the
-- same list in the form app versions from before this change read.
select pg_temp.patch('public.admin_dashboard_state()', '''loot'', coalesce((', '''audit'', coalesce((',
$new$'overrides', coalesce((
      select jsonb_agg(public._admin_override_json(x.o) order by (x.o).created_at desc)
        from (select o from public.admin_overrides o where o.created_by = v_user or o.status = 'queued'
               order by (o.status = 'queued') desc, o.created_at desc limit 40) x
    ), '[]'::jsonb),
    'loot', coalesce((
      select jsonb_agg(public._admin_override_json(o) || jsonb_build_object('kind', 'loot', 'case', o.rule ->> 'case', 'item', o.rule ->> 'item', 'openingId', null) order by o.created_at desc)
        from public.admin_overrides o where o.game = 'loot' and o.status = 'queued' and o.rule ->> 'mode' = 'item'
    ), '[]'::jsonb),
    'slots', coalesce((
      select jsonb_agg(public._admin_override_json(o) || o.rule || jsonb_build_object('kind', 'slots', 'spinId', null, 'bet', null, 'payout', null) order by o.created_at desc)
        from public.admin_overrides o where o.game = 'slots' and o.status = 'queued' and o.rule ->> 'mode' = 'stops'
    ), '[]'::jsonb),
    'audit', coalesce(($new$);

drop function public._admin_loot_override_json(public.admin_loot_overrides);
drop function public._admin_slot_override_json(public.admin_slot_overrides);

notify pgrst, 'reload schema';
