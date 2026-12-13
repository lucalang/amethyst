-- Stats → Gambling: totals for Coin Slots, Plinko, Crash, Mines and Towers, for one player or for everyone, and a
-- leaderboard of who won the most coins gambling. Everything is read from the rounds themselves, so the whole history
-- counts. Rounds an admin override rigged are left out of every number, and only settled rounds count (an open
-- Mines, Towers or Crash round has no result yet).
--   dumped: coins bet · made: coins paid out (the bet back included) · net: made − dumped
begin;

-- Settled, unrigged rounds of every game as (user, game, bet, payout) plus the game's own details.
create function public._gambling_rounds(p_user uuid)
returns table (user_id uuid, game text, bet bigint, payout bigint, kind text, safe integer, cleared boolean, multiplier numeric)
language sql stable security definer set search_path = '' as $$
  select s.user_id, 'slots'::text, s.bet::bigint, s.payout::bigint, null::text, null::integer, null::boolean, null::numeric
    from public.slot_spins s
   where (p_user is null or s.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'slots' and u.ref = s.id)
  union all
  select d.user_id, 'plinko', d.bet, d.payout, d.risk || ':' || d.rows, null, null, null
    from public.plinko_drops d
   where (p_user is null or d.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'plinko' and u.ref = d.id)
  union all
  select c.user_id, 'crash', c.bet, c.payout, null, null, null, case when c.status = 'cashed' then coalesce(c.cashed_at, 0) else 0 end
    from public.crash_rounds c
   where c.status in ('cashed', 'crashed') and (p_user is null or c.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'crash' and u.ref = c.id)
  union all
  -- A lost round's last revealed tile is the mine.
  select m.user_id, 'mines', m.bet, m.payout, null, cardinality(m.revealed) - (m.status = 'lost')::integer, null, null
    from public.mines_rounds m
   where m.status in ('cashed', 'lost') and (p_user is null or m.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'mines' and u.ref = m.id)
  union all
  -- A lost climb's last pick is the trap; a cleared tower is all 8 floors, cashed.
  select t.user_id, 'towers', t.bet, t.payout, t.difficulty, cardinality(t.picks) - (t.status = 'lost')::integer,
         t.status = 'cashed' and cardinality(t.picks) = 8, null
    from public.towers_rounds t
   where t.status in ('cashed', 'lost') and (p_user is null or t.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'towers' and u.ref = t.id);
$$;
revoke all on function public._gambling_rounds(uuid) from public, anon, authenticated;

-- p_mine: the caller's own totals; otherwise everyone's summed (aggregates only).
create function public.gambling_stats(p_mine boolean)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  with r as (select * from public._gambling_rounds(case when p_mine then v_user end)),
  coins as (
    select game, count(*) as plays, coalesce(sum(bet), 0) as dumped, coalesce(sum(payout), 0) as made from r group by game
  ),
  per_game as (
    select g.game, jsonb_build_object('plays', coalesce(c.plays, 0), 'dumped', coalesce(c.dumped, 0), 'made', coalesce(c.made, 0)) as base
      from unnest(array['slots', 'plinko', 'crash', 'mines', 'towers']) as g (game)
      left join coins c on c.game = g.game
  )
  select jsonb_object_agg(p.game, p.base || case p.game
    when 'plinko' then jsonb_build_object(
      'byRisk', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select split_part(kind, ':', 1) as k, count(*) as n from r where game = 'plinko' group by 1) x),
      'byRows', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select split_part(kind, ':', 2) as k, count(*) as n from r where game = 'plinko' group by 1) x))
    when 'crash' then jsonb_build_object('multipliers', (select coalesce(sum(multiplier), 0) from r where game = 'crash'))
    when 'mines' then jsonb_build_object('amethysts', (select coalesce(sum(safe), 0) from r where game = 'mines'))
    when 'towers' then jsonb_build_object('byDifficulty', (
      select coalesce(jsonb_object_agg(kind, jsonb_build_object('runs', n, 'cleared', cleared, 'floors', floors)), '{}'::jsonb)
        from (select kind, count(*) as n, count(*) filter (where cleared) as cleared, coalesce(sum(safe), 0) as floors from r where game = 'towers' group by kind) x))
    else '{}'::jsonb end)
    into v_result
    from per_game p;
  return v_result;
end;
$$;
revoke all on function public.gambling_stats(boolean) from public, anon;
grant execute on function public.gambling_stats(boolean) to authenticated;

-- Most coins won gambling (net), across the five games. Names are the same Arcade names the other boards show.
create function public.gambling_leaderboard(p_limit integer default 25)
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
  with totals as (
    select r.user_id, sum(r.payout) - sum(r.bet) as net, sum(r.payout) as made, count(*) as plays
      from public._gambling_rounds(null) r group by r.user_id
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
revoke all on function public.gambling_leaderboard(integer) from public, anon;
grant execute on function public.gambling_leaderboard(integer) to authenticated;

commit;
