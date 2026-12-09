-- Towers: climb eight floors. Each floor is a row of tiles hiding some traps; pick a safe tile to go
-- up a floor and raise the multiplier, cash out after any floor, or hit a trap and lose the bet.
-- Built like Mines (20261222003200_plinko_crash_mines.sql): the database places every trap with its
-- strong random source when the round starts, keeps them secret until the round ends, and settles the
-- coins under the wallet lock. Round ids come from the client, so retries never charge twice.
--
-- Difficulties (tiles per floor / traps per floor): easy 4/1, medium 3/1, hard 2/1, expert 3/2, master 4/3.
-- After k floors the multiplier is 0.97 × (tiles / safe tiles)^k, rounded down to 0.01, so every way
-- of playing returns about 97% of coins wagered over time. One round pays at most 100,000,000 coins.

alter table public.coin_transactions drop constraint coin_transactions_kind_check;
alter table public.coin_transactions add constraint coin_transactions_kind_check
  check (kind in ('reward', 'purchase', 'code', 'slots', 'achievement', 'streak', 'refund', 'season', 'tournament', 'wager', 'admin', 'index',
                  'plinko', 'crash', 'mines', 'towers'));

create table public.towers_rounds (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  bet integer not null check (bet > 0),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard', 'expert', 'master')),
  -- One bitmask per floor, bottom floor first: bit i set means tile i on that floor is a trap.
  traps integer[] not null check (cardinality(traps) = 8),
  -- The tile picked on each floor climbed so far, bottom first (a lost round ends on the trap).
  picks integer[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'cashed', 'lost')),
  multiplier numeric not null default 1,
  payout integer not null default 0 check (payout >= 0),
  balance_after integer,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index towers_rounds_user_created on public.towers_rounds (user_id, created_at desc);
create unique index towers_rounds_one_active on public.towers_rounds (user_id) where status = 'active';
alter table public.towers_rounds enable row level security;
-- Trap positions are a secret until the round is over.
create policy owner_read_settled on public.towers_rounds for select to authenticated
  using ((select auth.uid()) = user_id and status <> 'active');
revoke all on public.towers_rounds from public, anon, authenticated;
grant select on public.towers_rounds to authenticated;
grant all on public.towers_rounds to service_role;

-- {tiles per floor, traps per floor} for a difficulty.
create or replace function public._towers_shape(p_difficulty text)
returns integer[]
language sql immutable set search_path = '' as $$
  select case p_difficulty
           when 'easy' then '{4,1}'::integer[]
           when 'medium' then '{3,1}'::integer[]
           when 'hard' then '{2,1}'::integer[]
           when 'expert' then '{3,2}'::integer[]
           when 'master' then '{4,3}'::integer[]
         end;
$$;
revoke all on function public._towers_shape(text) from public, anon, authenticated;

-- The multiplier after climbing `p_floors` floors.
create or replace function public._towers_multiplier(p_difficulty text, p_floors integer)
returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  v_shape integer[] := public._towers_shape(p_difficulty);
  v numeric := 0.97;
begin
  if p_floors <= 0 then
    return 1;
  end if;
  for i in 1 .. p_floors loop
    v := v * v_shape[1] / (v_shape[1] - v_shape[2]);
  end loop;
  return floor(v * 100) / 100;
end;
$$;
revoke all on function public._towers_multiplier(text, integer) from public, anon, authenticated;

create or replace function public._towers_json(r public.towers_rounds)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'roundId', r.id, 'bet', r.bet, 'difficulty', r.difficulty, 'picks', to_jsonb(r.picks), 'status', r.status,
    'multiplier', r.multiplier,
    'nextMultiplier', case when r.status = 'active' and cardinality(r.picks) < 8
                           then public._towers_multiplier(r.difficulty, cardinality(r.picks) + 1) end,
    'traps', case when r.status = 'active' then null else to_jsonb(r.traps) end,
    'payout', r.payout, 'net', r.payout - r.bet, 'balanceAfter', r.balance_after, 'createdAt', r.created_at
  );
$$;
revoke all on function public._towers_json(public.towers_rounds) from public, anon, authenticated;

-- Pays out an active round at its current multiplier. Needs the wallet lock.
create or replace function public._towers_cash(p_round uuid)
returns public.towers_rounds
language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.towers_rounds;
  v_payout integer;
  v_balance integer;
begin
  select * into r from public.towers_rounds where id = p_round for update;
  v_payout := least(floor(r.bet * r.multiplier), 100000000)::integer;
  v_balance := public._casino_move(r.user_id, v_payout, 'towers', 'towers:' || r.id::text || ':payout',
    jsonb_build_object('bet', r.bet, 'payout', v_payout, 'difficulty', r.difficulty, 'floors', cardinality(r.picks)));
  update public.towers_rounds set status = 'cashed', payout = v_payout, balance_after = v_balance, settled_at = now()
   where id = r.id
  returning * into r;
  return r;
end;
$$;
revoke all on function public._towers_cash(uuid) from public, anon, authenticated;

create or replace function public.towers_start(p_round uuid, p_bet integer, p_difficulty text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  r public.towers_rounds;
  v_balance integer;
  v_shape integer[];
  v_traps integer[] := '{}';
  v_tiles integer[];
  v_mask integer;
  v_pick integer;
  v_swap integer;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  if p_round is null then
    raise exception 'Missing round id.' using errcode = '22023';
  end if;
  v_balance := public._casino_lock(v_user);

  select * into r from public.towers_rounds where id = p_round;
  if found then
    if r.user_id <> v_user then
      raise exception 'That round couldn''t be found.' using errcode = 'P0001', hint = 'run_not_found';
    end if;
    return public._towers_json(r) || jsonb_build_object('replay', true, 'balance', v_balance);
  end if;
  if exists (select 1 from public.towers_rounds where user_id = v_user and status = 'active') then
    raise exception 'Finish your current climb first.' using errcode = 'P0001', hint = 'round_open';
  end if;
  if not public._mines_bet_ok(p_bet) then
    raise exception 'Choose one of the listed bets.' using errcode = '22023';
  end if;
  v_shape := public._towers_shape(p_difficulty);
  if v_shape is null then
    raise exception 'Choose a difficulty.' using errcode = '22023';
  end if;
  if (select count(*) from public.towers_rounds where user_id = v_user and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'The tower needs a short rest. Try again in a minute.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  if v_balance < p_bet then
    raise exception 'Not enough coins for that bet.' using errcode = 'P0001', hint = 'insufficient_funds';
  end if;

  -- Each floor: a partial Fisher–Yates shuffle of its tiles; the first `traps` are the traps.
  for f in 1 .. 8 loop
    v_tiles := array(select generate_series(0, v_shape[1] - 1));
    v_mask := 0;
    for i in 1 .. v_shape[2] loop
      v_pick := i + public._casino_below(v_shape[1] + 1 - i);
      v_swap := v_tiles[i];
      v_tiles[i] := v_tiles[v_pick];
      v_tiles[v_pick] := v_swap;
      v_mask := v_mask | (1 << v_tiles[i]);
    end loop;
    v_traps := v_traps || v_mask;
  end loop;

  v_balance := public._casino_move(v_user, -p_bet, 'towers', 'towers:' || p_round::text, jsonb_build_object('bet', p_bet, 'difficulty', p_difficulty));
  insert into public.towers_rounds (id, user_id, bet, difficulty, traps)
  values (p_round, v_user, p_bet, p_difficulty, v_traps)
  returning * into r;
  return public._towers_json(r) || jsonb_build_object('replay', false, 'balance', v_balance);
end;
$$;
revoke all on function public.towers_start(uuid, integer, text) from public, anon;
grant execute on function public.towers_start(uuid, integer, text) to authenticated;

-- Pick a tile on floor `p_floor` (0 = bottom). Only the next floor up counts; a repeated pick for a
-- floor already climbed (a retry) just returns the round as it stands.
create or replace function public.towers_pick(p_round uuid, p_floor integer, p_tile integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  r public.towers_rounds;
  v_shape integer[];
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  if p_floor is null or p_floor < 0 or p_floor > 7 or p_tile is null or p_tile < 0 then
    raise exception 'Pick a tile on the tower.' using errcode = '22023';
  end if;
  perform public._casino_lock(v_user);
  select * into r from public.towers_rounds where id = p_round and user_id = v_user for update;
  if not found then
    raise exception 'That round couldn''t be found.' using errcode = 'P0001', hint = 'run_not_found';
  end if;
  v_shape := public._towers_shape(r.difficulty);
  if p_tile >= v_shape[1] then
    raise exception 'Pick a tile on the tower.' using errcode = '22023';
  end if;
  if r.status = 'active' and p_floor = cardinality(r.picks) then
    if (r.traps[p_floor + 1] >> p_tile) & 1 = 1 then
      update public.towers_rounds
         set status = 'lost', picks = picks || p_tile, multiplier = 0, payout = 0,
             balance_after = public._wallet_balance(v_user), settled_at = now()
       where id = r.id
      returning * into r;
    else
      update public.towers_rounds
         set picks = picks || p_tile, multiplier = public._towers_multiplier(difficulty, cardinality(picks) + 1)
       where id = r.id
      returning * into r;
      -- The top floor reached: the round cashes itself out.
      if cardinality(r.picks) = 8 then
        r := public._towers_cash(r.id);
      end if;
    end if;
  end if;
  return public._towers_json(r) || jsonb_build_object('balance', public._wallet_balance(v_user));
end;
$$;
revoke all on function public.towers_pick(uuid, integer, integer) from public, anon;
grant execute on function public.towers_pick(uuid, integer, integer) to authenticated;

create or replace function public.towers_cashout(p_round uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  r public.towers_rounds;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  perform public._casino_lock(v_user);
  select * into r from public.towers_rounds where id = p_round and user_id = v_user for update;
  if not found then
    raise exception 'That round couldn''t be found.' using errcode = 'P0001', hint = 'run_not_found';
  end if;
  if r.status = 'active' then
    if cardinality(r.picks) = 0 then
      raise exception 'Climb at least one floor before cashing out.' using errcode = 'P0001', hint = 'nothing_to_cash';
    end if;
    r := public._towers_cash(r.id);
  end if;
  return public._towers_json(r) || jsonb_build_object('balance', public._wallet_balance(v_user));
end;
$$;
revoke all on function public.towers_cashout(uuid) from public, anon;
grant execute on function public.towers_cashout(uuid) to authenticated;

-- The balance and the active round, if any (without its traps).
create or replace function public.towers_status()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  r public.towers_rounds;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  select * into r from public.towers_rounds where user_id = v_user and status = 'active';
  return jsonb_build_object(
    'balance', public._wallet_balance(v_user),
    'round', case when r.id is null then null else public._towers_json(r) end
  );
end;
$$;
revoke all on function public.towers_status() from public, anon;
grant execute on function public.towers_status() to authenticated;
