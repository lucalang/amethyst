-- Mines takes the same bigger bets as Crash: the shared list (10 to 10,000) plus 25,000, 50,000 and
-- 100,000. Mines multipliers can reach millions (0.97 × C(25, mines) when every gem is found), so a
-- payout is capped at 100,000,000 coins, the same as Crash's top win, to stay inside an integer.

create or replace function public._mines_bet_ok(p_bet integer)
returns boolean
language sql immutable set search_path = '' as $$
  select public._casino_bet_ok(p_bet) or p_bet = any ('{25000,50000,100000}'::integer[]);
$$;
revoke all on function public._mines_bet_ok(integer) from public, anon, authenticated;

-- Unchanged from 20261222003200 except for the payout cap.
create or replace function public._mines_cash(p_round uuid)
returns public.mines_rounds
language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.mines_rounds;
  v_payout integer;
  v_balance integer;
begin
  select * into r from public.mines_rounds where id = p_round for update;
  v_payout := least(floor(r.bet * r.multiplier), 100000000)::integer;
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

-- Unchanged from 20261222003200 except for the bet check.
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
  if not public._mines_bet_ok(p_bet) then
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
