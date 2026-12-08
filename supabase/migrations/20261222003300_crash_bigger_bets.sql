-- Crash takes bigger bets than the other casino games: the shared list (10 to 10,000) plus 25,000,
-- 50,000 and 100,000. The largest possible payout, 100,000 × 1,000, still fits an integer.

create or replace function public._crash_bet_ok(p_bet integer)
returns boolean
language sql immutable set search_path = '' as $$
  select public._casino_bet_ok(p_bet) or p_bet = any ('{25000,50000,100000}'::integer[]);
$$;
revoke all on function public._crash_bet_ok(integer) from public, anon, authenticated;

-- Unchanged from 20261222003200 except for the bet check.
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

  if not public._crash_bet_ok(p_bet) then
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
