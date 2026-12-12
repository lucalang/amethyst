-- Personal lifetime minigame stats: 2048 (merges, score earned, games), Flutter (pillars, games, power-ups)
-- and Snake (fruit, runs). Nothing else is tracked.
--
-- Counting rule: a stat counts when finish_arcade_run accepts the run (outcome paid or unpaid), once, because
-- that is the only moment a run leaves 'started'. A trigger on that transition adds the run to the totals, so
-- retries, reloads and a second tab never count it twice. A run the player leaves partway still counts up to
-- that point (the game reports it when you restart, switch mode or leave). Rejected or expired runs, and runs
-- that never reported (a closed tab), count nothing.
--   * Games played, Flutter and Snake: one per accepted run (a run is one flight / one snake).
--   * 2048 games: the game reports games = 1 on the first run of each board, so a board resumed across several
--     runs is still one game.
--   * Score and pillars/fruit are the run's server-checked score (Flutter: pillars; Snake: fruit, since the
--     plausibility check pins length = score + 3). 2048 score is the points the run added.
--   * Merges and power-ups come from run metrics and are capped by what the run's score allows.
--
-- Backfill: finished runs already on record cover 2048 score, Flutter games and pillars, Snake runs and fruit.
-- 2048 merges, 2048 games (a run is not a game there) and Flutter power-ups were never recorded, so they start
-- at this migration; minigame_stat_tracking holds that date for the app to show.

begin;

lock table public.arcade_runs in share row exclusive mode;

create table public.minigame_stats (
  user_id uuid not null references public.users (id) on delete cascade,
  stat text not null check (stat in (
    '2048_merges', '2048_score', '2048_games',
    'flutter_pillars', 'flutter_games', 'flutter_powerups',
    'snake_fruit', 'snake_runs'
  )),
  value bigint not null default 0 check (value >= 0),
  primary key (user_id, stat)
);
alter table public.minigame_stats enable row level security;
create policy owner_read on public.minigame_stats for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.minigame_stats from public, anon, authenticated;
grant select on public.minigame_stats to authenticated;
grant all on public.minigame_stats to service_role;

-- Stats that only count from a date (no reliable history to backfill from).
create table public.minigame_stat_tracking (
  stat text primary key check (stat in ('2048_merges', '2048_games', 'flutter_powerups')),
  tracked_since timestamptz not null default now()
);
alter table public.minigame_stat_tracking enable row level security;
create policy anyone_read on public.minigame_stat_tracking for select to authenticated using (true);
revoke all on public.minigame_stat_tracking from public, anon, authenticated;
grant select on public.minigame_stat_tracking to authenticated;
grant all on public.minigame_stat_tracking to service_role;
insert into public.minigame_stat_tracking (stat) values ('2048_merges'), ('2048_games'), ('flutter_powerups');

create function public._add_minigame_stat(p_user uuid, p_stat text, p_amount bigint)
returns void
language sql security definer set search_path = '' as $$
  insert into public.minigame_stats as s (user_id, stat, value)
  select p_user, p_stat, p_amount where p_amount > 0
  on conflict (user_id, stat) do update set value = s.value + excluded.value;
$$;
revoke all on function public._add_minigame_stat(uuid, text, bigint) from public, anon, authenticated;

create function public._arcade_run_minigame_stats()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_score bigint := greatest(coalesce(new.score, 0), 0);
begin
  if new.game = '2048' then
    perform public._add_minigame_stat(new.user_id, '2048_score', v_score);
    -- Every merge adds at least 4 points; one game is reported at most once per run.
    perform public._add_minigame_stat(new.user_id, '2048_merges',
      least(floor(coalesce(public._run_metric(new.metrics, 'merges'), 0)), (v_score / 4)::numeric)::bigint);
    perform public._add_minigame_stat(new.user_id, '2048_games', least(floor(coalesce(public._run_metric(new.metrics, 'games'), 0)), 1)::bigint);
  elsif new.game = 'flutter' then
    perform public._add_minigame_stat(new.user_id, 'flutter_games', 1);
    perform public._add_minigame_stat(new.user_id, 'flutter_pillars', v_score);
    -- The first power-up floats past after 10 pillars, then one every 14th.
    perform public._add_minigame_stat(new.user_id, 'flutter_powerups',
      least(floor(coalesce(public._run_metric(new.metrics, 'powerups'), 0)), (v_score / 10)::numeric)::bigint);
  elsif new.game = 'snake' then
    perform public._add_minigame_stat(new.user_id, 'snake_runs', 1);
    perform public._add_minigame_stat(new.user_id, 'snake_fruit', v_score);
  end if;
  return null;
end;
$$;
revoke all on function public._arcade_run_minigame_stats() from public, anon, authenticated;
create trigger arcade_runs_minigame_stats after update of outcome on public.arcade_runs
  for each row
  when (old.outcome = 'started' and new.outcome in ('paid', 'unpaid') and new.game in ('2048', 'flutter', 'snake'))
  execute function public._arcade_run_minigame_stats();

insert into public.minigame_stats (user_id, stat, value)
select user_id, stat, sum(amount)
  from (
    select user_id, '2048_score' as stat, coalesce(score, 0)::bigint as amount from public.arcade_runs where game = '2048' and outcome in ('paid', 'unpaid')
    union all
    select user_id, 'flutter_games', 1 from public.arcade_runs where game = 'flutter' and outcome in ('paid', 'unpaid')
    union all
    select user_id, 'flutter_pillars', coalesce(score, 0)::bigint from public.arcade_runs where game = 'flutter' and outcome in ('paid', 'unpaid')
    union all
    select user_id, 'snake_runs', 1 from public.arcade_runs where game = 'snake' and outcome in ('paid', 'unpaid')
    union all
    select user_id, 'snake_fruit', coalesce(score, 0)::bigint from public.arcade_runs where game = 'snake' and outcome in ('paid', 'unpaid')
  ) runs
 group by user_id, stat
having sum(amount) > 0;

commit;
