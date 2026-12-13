-- Crash's "Multipliers stacked up" adds every flight's multiplier: the point each rocket reached, whether the
-- player cashed out before it or not (three flights to 1.5x, 4x and 3.5x stack up to 9x). It used to add only
-- cash-out multipliers. Nothing else changes.
begin;

create or replace function public._gambling_rounds(p_user uuid)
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
  select c.user_id, 'crash', c.bet, c.payout, null, null, null, c.crash_point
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

commit;
