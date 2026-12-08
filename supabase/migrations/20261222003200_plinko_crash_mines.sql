-- Plinko, Crash and Mines: three coin games beside Coin Slots, built the same way. The database decides
-- every outcome with its cryptographically secure generator (gen_random_uuid), settles the coins and
-- records the round in one transaction under the wallet lock. Ids come from the client, so a retried
-- request returns the stored result instead of charging twice. Every game returns about 97% of coins
-- wagered over time; the pages show the exact odds.
--
-- Crash and Mines run over several requests, so their secrets (the crash point, the mine positions)
-- stay in tables the player can only read once the round is over.

alter table public.coin_transactions drop constraint coin_transactions_kind_check;
alter table public.coin_transactions add constraint coin_transactions_kind_check
  check (kind in ('reward', 'purchase', 'code', 'slots', 'achievement', 'streak', 'refund', 'season', 'tournament', 'wager', 'admin', 'index',
                  'plinko', 'crash', 'mines'));

-- 32 uniform random bits from the server's strong random source (bytes 1-4 of a v4 uuid are all random).
create or replace function public._casino_bits()
returns bigint
language sql volatile set search_path = '' as $$
  select ('x' || encode(substring(uuid_send(gen_random_uuid()) from 1 for 4), 'hex'))::bit(32)::bigint;
$$;
revoke all on function public._casino_bits() from public, anon, authenticated;

-- A uniform integer in [0, n), by rejection sampling so no value is favoured.
create or replace function public._casino_below(n integer)
returns integer
language plpgsql volatile set search_path = '' as $$
declare
  v bigint;
begin
  loop
    v := public._casino_bits();
    exit when v < 4294967296 - (4294967296 % n);
  end loop;
  return (v % n)::integer;
end;
$$;
revoke all on function public._casino_below(integer) from public, anon, authenticated;

-- The bets every casino game accepts.
create or replace function public._casino_bet_ok(p_bet integer)
returns boolean
language sql immutable set search_path = '' as $$
  select p_bet = any ('{10,50,100,250,500,1000,2500,5000,10000}'::integer[]);
$$;
revoke all on function public._casino_bet_ok(integer) from public, anon, authenticated;

-- Locks the account's wallet (creating it if needed) and returns the balance.
create or replace function public._casino_lock(p_user uuid)
returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_balance integer;
begin
  insert into public.coin_wallets (user_id) values (p_user) on conflict (user_id) do nothing;
  select balance into v_balance from public.coin_wallets where user_id = p_user for update;
  return v_balance;
end;
$$;
revoke all on function public._casino_lock(uuid) from public, anon, authenticated;

-- Moves coins for a casino game and logs it; returns the new balance.
create or replace function public._casino_move(p_user uuid, p_amount integer, p_kind text, p_reference text, p_details jsonb)
returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_balance integer;
begin
  update public.coin_wallets set balance = balance + p_amount, updated_at = now()
   where user_id = p_user
  returning balance into v_balance;
  if p_amount <> 0 then
    insert into public.coin_transactions (user_id, amount, balance_after, kind, reference, details)
    values (p_user, p_amount, v_balance, p_kind, p_reference, p_details);
  end if;
  return v_balance;
end;
$$;
revoke all on function public._casino_move(uuid, integer, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Plinko: a gem falls through `rows` rows of pegs, going left or right at each with equal chance, and
-- lands in one of rows + 1 slots. Each board's multipliers are listed from left to right.

create table public.plinko_boards (
  rows integer not null check (rows in (8, 12, 16)),
  risk text not null check (risk in ('low', 'medium', 'high')),
  multipliers numeric[] not null,
  primary key (rows, risk),
  check (cardinality(multipliers) = rows + 1)
);
alter table public.plinko_boards enable row level security;
create policy read_boards on public.plinko_boards for select to authenticated using (true);
revoke all on public.plinko_boards from public, anon, authenticated;
grant select on public.plinko_boards to authenticated;
grant all on public.plinko_boards to service_role;

insert into public.plinko_boards (rows, risk, multipliers) values
  (8, 'low', '{5.5,2,1.1,1,0.45,1,1.1,2,5.5}'),
  (8, 'medium', '{13,3,1.2,0.7,0.4,0.7,1.2,3,13}'),
  (8, 'high', '{26,4,1.5,0.3,0.2,0.3,1.5,4,26}'),
  (12, 'low', '{10,3,1.6,1.4,1.1,1,0.4,1,1.1,1.4,1.6,3,10}'),
  (12, 'medium', '{32,11,4,2,1.1,0.55,0.3,0.55,1.1,2,4,11,32}'),
  (12, 'high', '{140,24,8,2,0.7,0.2,0.2,0.2,0.7,2,8,24,140}'),
  (16, 'low', '{16,9,2,1.3,1.3,1.1,1.1,1,0.5,1,1.1,1.1,1.3,1.3,2,9,16}'),
  (16, 'medium', '{110,40,10,5,3,1.5,1,0.5,0.2,0.5,1,1.5,3,5,10,40,110}'),
  (16, 'high', '{1000,130,26,9,4,2,0.2,0.2,0.1,0.2,0.2,2,4,9,26,130,1000}');

create table public.plinko_drops (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  bet integer not null check (bet > 0),
  rows integer not null,
  risk text not null,
  -- One entry per row: false = left, true = right. The slot is the number of rights.
  path boolean[] not null,
  slot integer not null,
  multiplier numeric not null check (multiplier >= 0),
  payout integer not null check (payout >= 0),
  balance_after integer not null check (balance_after >= 0),
  created_at timestamptz not null default now()
);
create index plinko_drops_user_created on public.plinko_drops (user_id, created_at desc);
alter table public.plinko_drops enable row level security;
create policy owner_read on public.plinko_drops for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.plinko_drops from public, anon, authenticated;
grant select on public.plinko_drops to authenticated;
grant all on public.plinko_drops to service_role;

create or replace function public.plinko_drop(p_drop uuid, p_bet integer, p_rows integer, p_risk text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_drop public.plinko_drops;
  v_board public.plinko_boards;
  v_balance integer;
  v_bits bigint;
  v_path boolean[] := '{}';
  v_slot integer := 0;
  v_mult numeric;
  v_payout integer;
  v_replay boolean := false;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  if p_drop is null then
    raise exception 'Missing drop id.' using errcode = '22023';
  end if;
  v_balance := public._casino_lock(v_user);

  select * into v_drop from public.plinko_drops where id = p_drop;
  if found then
    if v_drop.user_id <> v_user then
      raise exception 'That drop couldn''t be found.' using errcode = 'P0001', hint = 'run_not_found';
    end if;
    v_replay := true;
  else
    if not public._casino_bet_ok(p_bet) then
      raise exception 'Choose one of the listed bets.' using errcode = '22023';
    end if;
    select * into v_board from public.plinko_boards where rows = p_rows and risk = p_risk;
    if not found then
      raise exception 'Choose 8, 12 or 16 rows and a risk level.' using errcode = '22023';
    end if;
    if (select count(*) from public.plinko_drops where user_id = v_user and created_at > now() - interval '1 minute') >= 120 then
      raise exception 'The board needs a short rest. Try again in a minute.' using errcode = 'P0001', hint = 'rate_limited';
    end if;
    if v_balance < p_bet then
      raise exception 'Not enough coins for that bet.' using errcode = 'P0001', hint = 'insufficient_funds';
    end if;

    v_bits := public._casino_bits();
    for i in 0 .. p_rows - 1 loop
      v_path := v_path || ((v_bits >> i) & 1 = 1);
      v_slot := v_slot + ((v_bits >> i) & 1)::integer;
    end loop;
    v_mult := v_board.multipliers[v_slot + 1];
    v_payout := floor(p_bet * v_mult)::integer;
    v_balance := public._casino_move(v_user, v_payout - p_bet, 'plinko', 'plinko:' || p_drop::text,
      jsonb_build_object('bet', p_bet, 'payout', v_payout, 'rows', p_rows, 'risk', p_risk, 'multiplier', v_mult));
    insert into public.plinko_drops (id, user_id, bet, rows, risk, path, slot, multiplier, payout, balance_after)
    values (p_drop, v_user, p_bet, p_rows, p_risk, v_path, v_slot, v_mult, v_payout, v_balance)
    returning * into v_drop;
  end if;

  return jsonb_build_object(
    'dropId', v_drop.id, 'bet', v_drop.bet, 'rows', v_drop.rows, 'risk', v_drop.risk, 'path', to_jsonb(v_drop.path),
    'slot', v_drop.slot, 'multiplier', v_drop.multiplier, 'payout', v_drop.payout, 'net', v_drop.payout - v_drop.bet,
    'balanceAfter', v_drop.balance_after, 'createdAt', v_drop.created_at, 'replay', v_replay, 'balance', v_balance
  );
end;
$$;
revoke all on function public.plinko_drop(uuid, integer, integer, text) from public, anon;
grant execute on function public.plinko_drop(uuid, integer, integer, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Crash: the multiplier climbs as m(t) = e^(0.1·t) (t in seconds since launch, shown rounded down to
-- 0.01) until the round's hidden crash point. P(crash point >= x) = 0.97 / x, so cashing out at any
-- target returns 97% on average. Cash-outs are timed by the database clock. An auto cash-out set at
-- launch pays even if the player has left.

create table public.crash_rounds (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  bet integer not null check (bet > 0),
  auto_cashout numeric check (auto_cashout is null or (auto_cashout >= 1.01 and auto_cashout <= 1000)),
  crash_point numeric not null check (crash_point >= 1 and crash_point <= 1000),
  started_at timestamptz not null default now(),
  status text not null default 'flying' check (status in ('flying', 'cashed', 'crashed')),
  cashed_at numeric,
  payout integer not null default 0 check (payout >= 0),
  balance_after integer,
  settled_at timestamptz
);
create index crash_rounds_user_started on public.crash_rounds (user_id, started_at desc);
create unique index crash_rounds_one_flying on public.crash_rounds (user_id) where status = 'flying';
alter table public.crash_rounds enable row level security;
-- The crash point is a secret until the round is over.
create policy owner_read_settled on public.crash_rounds for select to authenticated
  using ((select auth.uid()) = user_id and status <> 'flying');
revoke all on public.crash_rounds from public, anon, authenticated;
grant select on public.crash_rounds to authenticated;
grant all on public.crash_rounds to service_role;

-- The multiplier showing `p_seconds` after launch.
create or replace function public._crash_multiplier(p_seconds double precision)
returns numeric
language sql immutable set search_path = '' as $$
  select least(1000, floor(exp(0.1 * greatest(0, p_seconds)) * 100) / 100)::numeric;
$$;
revoke all on function public._crash_multiplier(double precision) from public, anon, authenticated;

-- Seconds after launch at which the shown multiplier first reaches `p_mult`.
create or replace function public._crash_seconds(p_mult numeric)
returns double precision
language sql immutable set search_path = '' as $$
  select ln(p_mult::double precision) / 0.1;
$$;
revoke all on function public._crash_seconds(numeric) from public, anon, authenticated;

-- Settles a flying round if it is over by `p_now` (or cashes it out when `p_cashout`). Needs the wallet lock.
create or replace function public._crash_settle(p_round uuid, p_now timestamptz, p_cashout boolean)
returns public.crash_rounds
language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.crash_rounds;
  v_elapsed double precision;
  v_shown numeric;
  v_pay_at numeric;
  v_payout integer;
  v_balance integer;
begin
  select * into r from public.crash_rounds where id = p_round for update;
  if r.status <> 'flying' then
    return r;
  end if;
  v_elapsed := extract(epoch from (p_now - r.started_at));
  v_shown := public._crash_multiplier(v_elapsed);
  -- The auto cash-out fires first if the rocket reaches it before crashing.
  if r.auto_cashout is not null and r.auto_cashout <= r.crash_point and v_elapsed >= public._crash_seconds(r.auto_cashout) then
    v_pay_at := r.auto_cashout;
  elsif v_shown >= r.crash_point then
    v_pay_at := null;
  elsif p_cashout then
    v_pay_at := v_shown;
  else
    return r;
  end if;

  if v_pay_at is null then
    update public.crash_rounds
       set status = 'crashed', payout = 0, balance_after = public._wallet_balance(r.user_id), settled_at = p_now
     where id = r.id
    returning * into r;
  else
    v_payout := floor(r.bet * v_pay_at)::integer;
    -- References are unique per account: the bet was logged as `crash:<id>`, the payout gets its own.
    v_balance := public._casino_move(r.user_id, v_payout, 'crash', 'crash:' || r.id::text || ':payout',
      jsonb_build_object('bet', r.bet, 'payout', v_payout, 'cashedAt', v_pay_at));
    update public.crash_rounds
       set status = 'cashed', cashed_at = v_pay_at, payout = v_payout, balance_after = v_balance, settled_at = p_now
     where id = r.id
    returning * into r;
  end if;
  return r;
end;
$$;
revoke all on function public._crash_settle(uuid, timestamptz, boolean) from public, anon, authenticated;

-- What the client may know about a round: never the crash point while it is flying.
create or replace function public._crash_json(r public.crash_rounds, p_now timestamptz)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'roundId', r.id, 'bet', r.bet, 'autoCashout', r.auto_cashout, 'startedAt', r.started_at, 'status', r.status,
    'crashPoint', case when r.status = 'flying' then null else r.crash_point end,
    'cashedAt', r.cashed_at, 'payout', r.payout, 'net', r.payout - r.bet,
    'balanceAfter', r.balance_after, 'serverNow', p_now
  );
$$;
revoke all on function public._crash_json(public.crash_rounds, timestamptz) from public, anon, authenticated;

create or replace function public.crash_launch(p_round uuid, p_bet integer, p_auto numeric)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  r public.crash_rounds;
  v_open uuid;
  v_balance integer;
  v_u double precision;
  v_point numeric;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  if p_round is null then
    raise exception 'Missing round id.' using errcode = '22023';
  end if;
  v_balance := public._casino_lock(v_user);

  select * into r from public.crash_rounds where id = p_round;
  if found then
    if r.user_id <> v_user then
      raise exception 'That round couldn''t be found.' using errcode = 'P0001', hint = 'run_not_found';
    end if;
    r := public._crash_settle(r.id, v_now, false);
    return public._crash_json(r, v_now) || jsonb_build_object('replay', true, 'balance', public._wallet_balance(v_user));
  end if;

  -- A previous flight still in the air is settled (or blocks a new launch).
  select id into v_open from public.crash_rounds where user_id = v_user and status = 'flying';
  if v_open is not null then
    r := public._crash_settle(v_open, v_now, false);
    if r.status = 'flying' then
      raise exception 'Your last rocket is still flying.' using errcode = 'P0001', hint = 'round_open';
    end if;
    v_balance := public._wallet_balance(v_user);
  end if;

  if not public._casino_bet_ok(p_bet) then
    raise exception 'Choose one of the listed bets.' using errcode = '22023';
  end if;
  if p_auto is not null and (p_auto < 1.01 or p_auto > 1000) then
    raise exception 'Auto cash-out must be between 1.01× and 1,000×.' using errcode = '22023';
  end if;
  if (select count(*) from public.crash_rounds where user_id = v_user and started_at > now() - interval '1 minute') >= 60 then
    raise exception 'The launch pad needs a short rest. Try again in a minute.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  if v_balance < p_bet then
    raise exception 'Not enough coins for that bet.' using errcode = 'P0001', hint = 'insufficient_funds';
  end if;

  -- u uniform in (0, 1]; the crash point is 0.97 / u rounded down to 0.01, so P(point >= x) = 0.97 / x.
  v_u := (public._casino_bits() + 1)::double precision / 4294967296;
  v_point := least(1000, greatest(1, floor(0.97 / v_u * 100) / 100))::numeric;
  v_balance := public._casino_move(v_user, -p_bet, 'crash', 'crash:' || p_round::text, jsonb_build_object('bet', p_bet, 'autoCashout', p_auto));
  insert into public.crash_rounds (id, user_id, bet, auto_cashout, crash_point, started_at)
  values (p_round, v_user, p_bet, round(p_auto, 2), v_point, v_now)
  returning * into r;
  return public._crash_json(r, v_now) || jsonb_build_object('replay', false, 'balance', v_balance);
end;
$$;
revoke all on function public.crash_launch(uuid, integer, numeric) from public, anon;
grant execute on function public.crash_launch(uuid, integer, numeric) to authenticated;

-- Cash out now (or learn the round already ended). Safe to repeat.
create or replace function public.crash_cashout(p_round uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  r public.crash_rounds;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  perform public._casino_lock(v_user);
  select * into r from public.crash_rounds where id = p_round and user_id = v_user;
  if not found then
    raise exception 'That round couldn''t be found.' using errcode = 'P0001', hint = 'run_not_found';
  end if;
  r := public._crash_settle(r.id, v_now, true);
  return public._crash_json(r, v_now) || jsonb_build_object('balance', public._wallet_balance(v_user));
end;
$$;
revoke all on function public.crash_cashout(uuid) from public, anon;
grant execute on function public.crash_cashout(uuid) to authenticated;

-- The balance and the open flight, if any (settling it when it is already over).
create or replace function public.crash_status()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_open uuid;
  r public.crash_rounds;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  perform public._casino_lock(v_user);
  select id into v_open from public.crash_rounds where user_id = v_user and status = 'flying';
  if v_open is not null then
    r := public._crash_settle(v_open, v_now, false);
  end if;
  return jsonb_build_object(
    'balance', public._wallet_balance(v_user),
    'serverNow', v_now,
    'round', case when r.id is null then null else public._crash_json(r, v_now) end
  );
end;
$$;
revoke all on function public.crash_status() from public, anon;
grant execute on function public.crash_status() to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Mines: a 5×5 grid hides `mines` mines. Each safe tile raises the multiplier to
-- 0.97 × (fair odds of surviving that many picks), rounded down to 0.01; cash out any time.

create table public.mines_rounds (
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  bet integer not null check (bet > 0),
  mine_count integer not null check (mine_count between 1 and 24),
  mines integer[] not null,
  revealed integer[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'cashed', 'lost')),
  multiplier numeric not null default 1,
  payout integer not null default 0 check (payout >= 0),
  balance_after integer,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index mines_rounds_user_created on public.mines_rounds (user_id, created_at desc);
create unique index mines_rounds_one_active on public.mines_rounds (user_id) where status = 'active';
alter table public.mines_rounds enable row level security;
-- Mine positions are a secret until the round is over.
create policy owner_read_settled on public.mines_rounds for select to authenticated
  using ((select auth.uid()) = user_id and status <> 'active');
revoke all on public.mines_rounds from public, anon, authenticated;
grant select on public.mines_rounds to authenticated;
grant all on public.mines_rounds to service_role;

-- The multiplier after `p_safe` safe picks with `p_mines` mines on the board.
create or replace function public._mines_multiplier(p_mines integer, p_safe integer)
returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  v numeric := 0.97;
begin
  if p_safe <= 0 then
    return 1;
  end if;
  for i in 0 .. p_safe - 1 loop
    v := v * (25 - i) / (25 - p_mines - i);
  end loop;
  return floor(v * 100) / 100;
end;
$$;
revoke all on function public._mines_multiplier(integer, integer) from public, anon, authenticated;

create or replace function public._mines_json(r public.mines_rounds)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'roundId', r.id, 'bet', r.bet, 'mineCount', r.mine_count, 'revealed', to_jsonb(r.revealed), 'status', r.status,
    'multiplier', r.multiplier,
    'nextMultiplier', case when r.status = 'active' and cardinality(r.revealed) < 25 - r.mine_count
                           then public._mines_multiplier(r.mine_count, cardinality(r.revealed) + 1) end,
    'mines', case when r.status = 'active' then null else to_jsonb(r.mines) end,
    'payout', r.payout, 'net', r.payout - r.bet, 'balanceAfter', r.balance_after, 'createdAt', r.created_at
  );
$$;
revoke all on function public._mines_json(public.mines_rounds) from public, anon, authenticated;

-- Pays out an active round at its current multiplier. Needs the wallet lock.
create or replace function public._mines_cash(p_round uuid)
returns public.mines_rounds
language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.mines_rounds;
  v_payout integer;
  v_balance integer;
begin
  select * into r from public.mines_rounds where id = p_round for update;
  v_payout := floor(r.bet * r.multiplier)::integer;
  -- References are unique per account: the bet was logged as `mines:<id>`, the payout gets its own.
  v_balance := public._casino_move(r.user_id, v_payout, 'mines', 'mines:' || r.id::text || ':payout',
    jsonb_build_object('bet', r.bet, 'payout', v_payout, 'mines', r.mine_count, 'safe', cardinality(r.revealed)));
  update public.mines_rounds set status = 'cashed', payout = v_payout, balance_after = v_balance, settled_at = now()
   where id = r.id
  returning * into r;
  return r;
end;
$$;
revoke all on function public._mines_cash(uuid) from public, anon, authenticated;

create or replace function public.mines_start(p_round uuid, p_bet integer, p_mines integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  r public.mines_rounds;
  v_balance integer;
  v_tiles integer[] := '{0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24}';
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

  select * into r from public.mines_rounds where id = p_round;
  if found then
    if r.user_id <> v_user then
      raise exception 'That round couldn''t be found.' using errcode = 'P0001', hint = 'run_not_found';
    end if;
    return public._mines_json(r) || jsonb_build_object('replay', true, 'balance', v_balance);
  end if;
  if exists (select 1 from public.mines_rounds where user_id = v_user and status = 'active') then
    raise exception 'Finish your current round first.' using errcode = 'P0001', hint = 'round_open';
  end if;
  if not public._casino_bet_ok(p_bet) then
    raise exception 'Choose one of the listed bets.' using errcode = '22023';
  end if;
  if p_mines is null or p_mines < 1 or p_mines > 24 then
    raise exception 'Choose between 1 and 24 mines.' using errcode = '22023';
  end if;
  if (select count(*) from public.mines_rounds where user_id = v_user and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'The field needs a short rest. Try again in a minute.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  if v_balance < p_bet then
    raise exception 'Not enough coins for that bet.' using errcode = 'P0001', hint = 'insufficient_funds';
  end if;

  -- Partial Fisher–Yates: the first p_mines tiles of a uniformly shuffled board are the mines.
  for i in 1 .. p_mines loop
    v_pick := i + public._casino_below(26 - i);
    v_swap := v_tiles[i];
    v_tiles[i] := v_tiles[v_pick];
    v_tiles[v_pick] := v_swap;
  end loop;
  v_balance := public._casino_move(v_user, -p_bet, 'mines', 'mines:' || p_round::text, jsonb_build_object('bet', p_bet, 'mines', p_mines));
  insert into public.mines_rounds (id, user_id, bet, mine_count, mines)
  values (p_round, v_user, p_bet, p_mines, v_tiles[1:p_mines])
  returning * into r;
  return public._mines_json(r) || jsonb_build_object('replay', false, 'balance', v_balance);
end;
$$;
revoke all on function public.mines_start(uuid, integer, integer) from public, anon;
grant execute on function public.mines_start(uuid, integer, integer) to authenticated;

-- Reveal one tile. Repeating a tile (a retry) just returns the round as it stands.
create or replace function public.mines_reveal(p_round uuid, p_tile integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  r public.mines_rounds;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  if p_tile is null or p_tile < 0 or p_tile > 24 then
    raise exception 'Pick a tile on the board.' using errcode = '22023';
  end if;
  perform public._casino_lock(v_user);
  select * into r from public.mines_rounds where id = p_round and user_id = v_user for update;
  if not found then
    raise exception 'That round couldn''t be found.' using errcode = 'P0001', hint = 'run_not_found';
  end if;
  if r.status = 'active' and not (p_tile = any (r.revealed)) then
    if p_tile = any (r.mines) then
      update public.mines_rounds
         set status = 'lost', revealed = revealed || p_tile, multiplier = 0, payout = 0,
             balance_after = public._wallet_balance(v_user), settled_at = now()
       where id = r.id
      returning * into r;
    else
      update public.mines_rounds
         set revealed = revealed || p_tile, multiplier = public._mines_multiplier(mine_count, cardinality(revealed) + 1)
       where id = r.id
      returning * into r;
      -- Every safe tile found: the round cashes itself out.
      if cardinality(r.revealed) = 25 - r.mine_count then
        r := public._mines_cash(r.id);
      end if;
    end if;
  end if;
  return public._mines_json(r) || jsonb_build_object('balance', public._wallet_balance(v_user));
end;
$$;
revoke all on function public.mines_reveal(uuid, integer) from public, anon;
grant execute on function public.mines_reveal(uuid, integer) to authenticated;

create or replace function public.mines_cashout(p_round uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  r public.mines_rounds;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  perform public._casino_lock(v_user);
  select * into r from public.mines_rounds where id = p_round and user_id = v_user for update;
  if not found then
    raise exception 'That round couldn''t be found.' using errcode = 'P0001', hint = 'run_not_found';
  end if;
  if r.status = 'active' then
    if cardinality(r.revealed) = 0 then
      raise exception 'Reveal at least one tile before cashing out.' using errcode = 'P0001', hint = 'nothing_to_cash';
    end if;
    r := public._mines_cash(r.id);
  end if;
  return public._mines_json(r) || jsonb_build_object('balance', public._wallet_balance(v_user));
end;
$$;
revoke all on function public.mines_cashout(uuid) from public, anon;
grant execute on function public.mines_cashout(uuid) to authenticated;

-- The balance and the active round, if any (without its mines).
create or replace function public.mines_status()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  r public.mines_rounds;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  select * into r from public.mines_rounds where user_id = v_user and status = 'active';
  return jsonb_build_object(
    'balance', public._wallet_balance(v_user),
    'round', case when r.id is null then null else public._mines_json(r) end
  );
end;
$$;
revoke all on function public.mines_status() from public, anon;
grant execute on function public.mines_status() to authenticated;
