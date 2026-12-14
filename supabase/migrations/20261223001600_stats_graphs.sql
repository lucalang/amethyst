-- Evolution graphs for the stats that had none.
-- * Gambling: gambling_stats also returns `history`, the running total of every stat on each day something was
--   played, rebuilt from the rounds' own dates (same rounds as the totals: settled and not rigged).
-- * Overrides activated (admins only): admin_override_stats also returns its running totals by day, from the date
--   each override was first used. It is not added to the shared stats snapshots, which every account can read.
begin;

-- The same rounds as before, now with the moment each was played (settled, for the games that settle later).
drop function public._gambling_rounds(uuid);
create function public._gambling_rounds(p_user uuid)
returns table (user_id uuid, game text, bet bigint, payout bigint, kind text, safe integer, cleared boolean, multiplier numeric, played_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.user_id, 'slots'::text, s.bet::bigint, s.payout::bigint, null::text, null::integer, null::boolean, null::numeric, s.created_at
    from public.slot_spins s
   where (p_user is null or s.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'slots' and u.ref = s.id)
  union all
  select d.user_id, 'plinko', d.bet, d.payout, d.risk || ':' || d.rows, null, null, null, d.created_at
    from public.plinko_drops d
   where (p_user is null or d.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'plinko' and u.ref = d.id)
  union all
  select c.user_id, 'crash', c.bet, c.payout, null, null, null, c.crash_point, coalesce(c.settled_at, c.started_at)
    from public.crash_rounds c
   where c.status in ('cashed', 'crashed') and (p_user is null or c.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'crash' and u.ref = c.id)
  union all
  -- A lost round's last revealed tile is the mine.
  select m.user_id, 'mines', m.bet, m.payout, null, cardinality(m.revealed) - (m.status = 'lost')::integer, null, null, coalesce(m.settled_at, m.created_at)
    from public.mines_rounds m
   where m.status in ('cashed', 'lost') and (p_user is null or m.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'mines' and u.ref = m.id)
  union all
  -- A lost climb's last pick is the trap; a cleared tower is all 8 floors, cashed.
  select t.user_id, 'towers', t.bet, t.payout, t.difficulty, cardinality(t.picks) - (t.status = 'lost')::integer,
         t.status = 'cashed' and cardinality(t.picks) = 8, null, coalesce(t.settled_at, t.created_at)
    from public.towers_rounds t
   where t.status in ('cashed', 'lost') and (p_user is null or t.user_id = p_user)
     and not exists (select 1 from public.admin_override_uses u where u.game = 'towers' and u.ref = t.id);
$$;
revoke all on function public._gambling_rounds(uuid) from public, anon, authenticated;

-- Running totals by UTC day: [{date, values: {key: total}}], every key on every listed day.
create function public._gambling_history(p_user uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (select * from public._gambling_rounds(p_user)),
  events as (
    select (r.played_at at time zone 'UTC')::date as day, e.key, e.amount
      from r cross join lateral (values
        ('all_dumped', r.bet::numeric), ('all_made', r.payout::numeric), ('all_net', (r.payout - r.bet)::numeric),
        (r.game || '_dumped', r.bet::numeric), (r.game || '_made', r.payout::numeric), (r.game || '_plays', 1::numeric),
        ('towers_cleared', case when r.game = 'towers' and r.cleared then 1 else 0 end::numeric),
        ('towers_floors', case when r.game = 'towers' then r.safe else 0 end::numeric),
        ('mines_amethysts', case when r.game = 'mines' then r.safe else 0 end::numeric),
        ('crash_multipliers', case when r.game = 'crash' then r.multiplier else 0 end::numeric)
      ) as e (key, amount)
  ),
  daily as (select day, key, sum(amount) as amount from events group by day, key),
  totals as (select day, key, sum(amount) over (partition by key order by day) as value from daily),
  keys as (select distinct key from daily),
  days as (select distinct day from daily)
  select coalesce(jsonb_agg(jsonb_build_object('date', d.day, 'values', (
           select jsonb_object_agg(k.key, coalesce((select t.value from totals t where t.key = k.key and t.day <= d.day order by t.day desc limit 1), 0))
             from keys k)) order by d.day), '[]'::jsonb)
    from days d;
$$;
revoke all on function public._gambling_history(uuid) from public, anon, authenticated;

create or replace function public.gambling_stats(p_mine boolean)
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
  return v_result || jsonb_build_object('history', public._gambling_history(case when p_mine then v_user end));
end;
$$;

create or replace function public.admin_override_stats()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'Not found.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'activated', (select count(distinct override_id) from public.admin_override_uses),
    'plays', (select count(*) from public.admin_override_uses),
    -- Running totals by UTC day: overrides by the day they were first used, plays by the day they happened.
    'history', (
      with firsts as (select override_id, min(used_at) as at from public.admin_override_uses group by override_id),
      daily as (
        select day, sum(activated) as activated, sum(plays) as plays from (
          select (at at time zone 'UTC')::date as day, 1 as activated, 0 as plays from firsts
          union all
          select (used_at at time zone 'UTC')::date, 0, 1 from public.admin_override_uses
        ) e group by day
      ),
      running as (
        select day, sum(activated) over (order by day) as activated, sum(plays) over (order by day) as plays from daily
      )
      select coalesce(jsonb_agg(jsonb_build_object('date', day, 'activated', activated, 'plays', plays) order by day), '[]'::jsonb)
        from running
    )
  );
end;
$$;

commit;
