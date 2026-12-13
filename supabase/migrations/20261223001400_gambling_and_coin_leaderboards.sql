-- Leaderboards, second pass:
-- * The gambling leaderboard is per game now (Coin Slots, Plinko, Crash, Mines and Towers each get their own board
--   on their page): net coins won in that game, rigged rounds left out as before.
-- * A new Most Coins leaderboard: simply who has the most coins in their wallet right now.
begin;

drop function public.gambling_leaderboard(integer);

create function public.gambling_leaderboard(p_game text, p_limit integer default 25)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 50);
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  if p_game is null or p_game not in ('slots', 'plinko', 'crash', 'mines', 'towers') then
    raise exception 'Unknown leaderboard.' using errcode = '22023';
  end if;
  with totals as (
    select r.user_id, sum(r.payout) - sum(r.bet) as net, sum(r.payout) as made, count(*) as plays
      from public._gambling_rounds(null) r where r.game = p_game group by r.user_id
  ),
  ranked as (
    select t.*, row_number() over (order by t.net desc, t.made desc, t.user_id) as rank from totals t
  ),
  shown as (
    select r.*, jsonb_build_object('rank', r.rank, 'name', public._arcade_name(r.user_id), 'net', r.net, 'made', r.made, 'plays', r.plays,
             'you', r.user_id = v_user) as item
      from ranked r
     where r.rank <= v_limit or r.user_id = v_user
  )
  select jsonb_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select jsonb_agg(s.item order by s.rank) from shown s where s.rank <= v_limit), '[]'::jsonb),
    'you', (select s.item from shown s where s.user_id = v_user)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.gambling_leaderboard(text, integer) from public, anon;
grant execute on function public.gambling_leaderboard(text, integer) to authenticated;

-- Most coins: wallet balances right now. Ties go to whoever reached their balance first.
create function public.coin_leaderboard(p_limit integer default 25)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 50);
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  with ranked as (
    select w.user_id, w.balance, row_number() over (order by w.balance desc, w.updated_at, w.user_id) as rank
      from public.coin_wallets w where w.balance > 0
  ),
  shown as (
    select r.*, jsonb_build_object('rank', r.rank, 'name', public._arcade_name(r.user_id), 'balance', r.balance, 'you', r.user_id = v_user) as item
      from ranked r
     where r.rank <= v_limit or r.user_id = v_user
  )
  select jsonb_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select jsonb_agg(s.item order by s.rank) from shown s where s.rank <= v_limit), '[]'::jsonb),
    'you', (select s.item from shown s where s.user_id = v_user)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.coin_leaderboard(integer) from public, anon;
grant execute on function public.coin_leaderboard(integer) to authenticated;

commit;
