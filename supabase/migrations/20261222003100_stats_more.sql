-- More Stats: To Do steps, storage used, Arcade time played, Slots results and command palette uses for each account;
-- total storage, the coin economy, the most played game and Slots return across Amethyst.
-- Daily Sudokus solved leaves Stats (the Sudoku achievements count daily puzzles on their own).

-- Command palette uses, one counter per account and UTC day. Only the owner can read their counts.
create table public.command_palette_uses (
  user_id uuid not null references public.users (id) on delete cascade,
  day date not null,
  uses integer not null default 0 check (uses >= 0),
  primary key (user_id, day)
);
alter table public.command_palette_uses enable row level security;
create policy owner_read on public.command_palette_uses for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.command_palette_uses from public, anon, authenticated;
grant select on public.command_palette_uses to authenticated;
grant all on public.command_palette_uses to service_role;

create function public.record_command_palette_use()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  insert into public.command_palette_uses (user_id, day, uses)
    values (v_uid, (now() at time zone 'UTC')::date, 1)
    on conflict (user_id, day) do update set uses = least(public.command_palette_uses.uses + 1, 100000);
end;
$$;
revoke execute on function public.record_command_palette_use() from public, anon;
grant execute on function public.record_command_palette_use() to authenticated;

-- Seconds a finished Arcade round took. Sudoku uses its own in-game timer (a saved puzzle can sit for days);
-- other games are capped at the 6 hours after which an unfinished round expires.
create function public._arcade_run_seconds(p_game text, p_id uuid, p_started timestamptz, p_finished timestamptz)
returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(
    case when p_game = 'sudoku' then (select g.elapsed_ms / 1000.0 from public.sudoku_games g where g.id = p_id) end,
    least(greatest(extract(epoch from p_finished - p_started), 0), 21600)
  );
$$;
revoke execute on function public._arcade_run_seconds(text, uuid, timestamptz, timestamptz) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.my_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'member_since', (select created_at from public.users where id = v_uid),
    'collections', (select count(*) from public.collections where user_id = v_uid),
    'entries', (select count(*) from public.entries where user_id = v_uid),
    'entries_30d', (select count(*) from public.entries where user_id = v_uid and created_at > now() - interval '30 days'),
    'entries_completed', (select count(*) from public.entry_workspace_summary
      where user_id = v_uid and checklist_total > 0 and checklist_checked = checklist_total),
    'entries_in_progress', (select count(*) from public.entry_workspace_summary
      where user_id = v_uid and checklist_checked > 0 and checklist_checked < checklist_total),
    'progress_done', (select coalesce(sum(checklist_checked), 0) from public.entry_workspace_summary where user_id = v_uid),
    'progress_total', (select coalesce(sum(checklist_total), 0) from public.entry_workspace_summary where user_id = v_uid),
    'pinned', (select count(*) from public.entry_pins where user_id = v_uid),
    'notes', (select count(*) from public.workspace_nodes where user_id = v_uid and kind = 'note'),
    'checklists', (select count(*) from public.workspace_nodes where user_id = v_uid and kind = 'checklist'),
    'checklist_items', (select count(*) from public.workspace_checklist_items where user_id = v_uid),
    'checklist_done', (select count(*) from public.workspace_checklist_items where user_id = v_uid and checked),
    'checklist_starred_open', (select count(*) from public.workspace_checklist_items where user_id = v_uid and starred and not checked),
    'quick_notes', (select count(*) from public.quick_notes where user_id = v_uid),
    'by_collection', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'accent', c.accent_color,
        'entries', coalesce(s.entries, 0), 'completed', coalesce(s.completed, 0),
        'done', coalesce(s.done, 0), 'total', coalesce(s.total, 0)
      ) order by c.position, c.created_at), '[]'::jsonb)
      from public.collections c
      left join lateral (
        select count(*) as entries,
          count(*) filter (where w.checklist_total > 0 and w.checklist_checked = w.checklist_total) as completed,
          sum(w.checklist_checked) as done, sum(w.checklist_total) as total
        from public.entries e
        join public.entry_workspace_summary w on w.entry_id = e.id
        where e.user_id = v_uid and e.collection_id = c.id
      ) s on true
      where c.user_id = v_uid
    ),
    'todo_total', (select count(*) from public.tasks where user_id = v_uid),
    'todo_completed', (select count(*) from public.tasks where user_id = v_uid and completed_at is not null),
    'todo_completed_7d', (select count(*) from public.tasks where user_id = v_uid and completed_at > now() - interval '7 days'),
    'todo_important_open', (select count(*) from public.tasks where user_id = v_uid and important and completed_at is null),
    'coins_balance', (select coalesce(balance, 0) from public.coin_wallets where user_id = v_uid),
    'coins_in', (select coalesce(sum(amount), 0) from public.coin_transactions where user_id = v_uid and amount > 0),
    'coins_out', (select coalesce(-sum(amount), 0) from public.coin_transactions where user_id = v_uid and amount < 0),
    'runs', (select count(*) from public.arcade_runs where user_id = v_uid and finished_at is not null),
    'favorite_game', (select game from public.arcade_runs where user_id = v_uid and finished_at is not null
      group by game order by count(*) desc, game limit 1),
    'records', (select count(*) from public.arcade_records where user_id = v_uid),
    'slot_spins', (select count(*) from public.slot_spins where user_id = v_uid),
    'slot_best', (select coalesce(max(payout), 0) from public.slot_spins where user_id = v_uid),
    'achievements', (select count(*) from public.user_achievements where user_id = v_uid),
    'cosmetics', (select count(*) from public.user_cosmetics where user_id = v_uid),
    'codes', (select count(*) from public.secret_code_redemptions where user_id = v_uid),
    -- Arcade streaks: days with a played round, the longest run of consecutive days in any one game, games whose
    -- streak is still alive (played today or yesterday) and restores bought.
    'arcade_days', (select count(distinct play_date) from public.arcade_play_days where user_id = v_uid and source = 'play'),
    'streak_best', (select coalesce(max(len), 0) from (
      select count(*) as len from (
        select game, play_date - (row_number() over (partition by game order by play_date))::integer as grp
          from public.arcade_play_days where user_id = v_uid
      ) islands group by game, grp
    ) runs),
    'streak_active', (select count(distinct game) from public.arcade_play_days
      where user_id = v_uid and play_date >= (now() at time zone 'utc')::date - 1),
    'streak_restores', (select count(*) from public.arcade_streak_recoveries where user_id = v_uid),
    'cases_opened', (select coalesce(sum(quantity), 0) from public.loot_openings where user_id = v_uid),
    'tournaments_joined', (select count(*) from public.tournament_entries where user_id = v_uid),
    'tournament_podiums', (select count(*) from public.tournament_entries where user_id = v_uid and place between 1 and 3),
    'wagers_played', (select count(*) from public.wagers
      where v_uid in (host_id, opponent_id) and accepted_at is not null and ended_at is not null),
    'wagers_won', (select count(*) from public.wagers where winner_id = v_uid),
    'quests_claimed', (select count(*) from public.user_quests where user_id = v_uid and claimed_at is not null)
  ) || jsonb_build_object(
    -- jsonb_build_object takes at most 100 arguments.
    'steps_total', (select count(*) from public.task_steps where user_id = v_uid),
    'steps_done', (select count(*) from public.task_steps where user_id = v_uid and completed),
    'storage_bytes', (select coalesce(sum(size_bytes), 0) from public.attachment_objects
      where user_id = v_uid and r2_state is distinct from 'pending'),
    'storage_files', (select count(*) from public.attachment_objects where user_id = v_uid and r2_state is distinct from 'pending'),
    'palette_uses', (select coalesce(sum(uses), 0) from public.command_palette_uses where user_id = v_uid),
    'palette_uses_7d', (select coalesce(sum(uses), 0) from public.command_palette_uses
      where user_id = v_uid and day > (now() at time zone 'UTC')::date - 7),
    'arcade_seconds', (select coalesce(round(sum(public._arcade_run_seconds(game, id, started_at, finished_at))), 0)
      from public.arcade_runs where user_id = v_uid and finished_at is not null),
    'slot_bet', (select coalesce(sum(bet), 0) from public.slot_spins where user_id = v_uid),
    'slot_payout', (select coalesce(sum(payout), 0) from public.slot_spins where user_id = v_uid),
    'slot_net', (select coalesce(sum(payout - bet), 0) from public.slot_spins where user_id = v_uid)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.amethyst_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'collections', (select count(*) from public.collections),
    'entries', (select count(*) from public.entries),
    'checklist_tasks', (select count(*) from public.workspace_checklist_items),
    'todo_tasks', (select count(*) from public.tasks),
    'storage_bytes', (select coalesce(sum(size_bytes), 0) from public.attachment_objects where r2_state is distinct from 'pending'),
    'storage_files', (select count(*) from public.attachment_objects where r2_state is distinct from 'pending'),
    'coins_arcade', (select coalesce(sum(amount), 0) from public.coin_transactions where kind = 'reward' and amount > 0),
    'coins_codes', (select coalesce(sum(amount), 0) from public.coin_transactions where kind = 'code' and amount > 0),
    'coins_achievements', (select coalesce(sum(amount), 0) from public.coin_transactions where kind = 'achievement' and amount > 0),
    'coins_circulation', (select coalesce(sum(balance), 0) from public.coin_wallets),
    'coins_in_total', (select coalesce(sum(amount), 0) from public.coin_transactions where amount > 0),
    'coins_out_total', (select coalesce(-sum(amount), 0) from public.coin_transactions where amount < 0),
    'slot_bet', (select coalesce(sum(bet), 0) from public.slot_spins),
    'slot_payout', (select coalesce(sum(payout), 0) from public.slot_spins),
    'redemptions', (select count(*) from public.secret_code_redemptions),
    'redemption_pairs', (select count(*) from (select distinct code_id, user_id from public.secret_code_redemptions) pairs),
    'cosmetics_granted', (select count(*) from public.user_cosmetics),
    'arcade_runs', (select count(*) from public.arcade_runs where finished_at is not null),
    -- Only game ids and round counts: never who played them.
    'top_games', (select coalesce(jsonb_agg(jsonb_build_object('game', game, 'runs', runs) order by runs desc, game), '[]'::jsonb) from (
      select game, count(*) as runs from public.arcade_runs where finished_at is not null
        group by game order by count(*) desc, game limit 3
    ) top),
    'top_game_runs', (select count(*) from public.arcade_runs where finished_at is not null
      group by game order by count(*) desc, game limit 1),
    'cases_opened', (select coalesce(sum(quantity), 0) from public.loot_openings),
    'tournament_entries', (select count(*) from public.tournament_entries),
    'wagers_played', (select count(*) from public.wagers where accepted_at is not null and ended_at is not null),
    'quests_claimed', (select count(*) from public.user_quests where claimed_at is not null)
  );
end;
$function$;

-- Older totals for the new numbers, rebuilt from dated records. Palette uses, uploads, finished rounds, spins and
-- coin transactions all keep their date; the coin balances in circulation follow the ledger. Steps are snapshot-only
-- because when a step was ticked isn't stored.
CREATE OR REPLACE FUNCTION public.stats_recorded_history(p_scope text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_platform boolean := p_scope = 'amethyst';
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if p_scope not in ('amethyst', 'personal') or p_scope is null then
    raise exception 'invalid stats scope' using errcode = '22023';
  end if;
  with events as (
    select (created_at at time zone 'UTC')::date as day, 'collections' as key, 1::bigint as amount
      from public.collections where v_platform or user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date, 'entries', 1
      from public.entries where v_platform or user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date, case when v_platform then 'checklist_tasks' else 'checklist_items' end, 1
      from public.workspace_checklist_items where v_platform or user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date, case when v_platform then 'todo_tasks' else 'todo_total' end, 1
      from public.tasks where v_platform or user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date,
      case kind when 'reward' then 'coins_arcade' when 'code' then 'coins_codes' else 'coins_achievements' end, amount
      from public.coin_transactions where v_platform and amount > 0 and kind in ('reward', 'code', 'achievement')
    union all
    select (redeemed_at at time zone 'UTC')::date, case when v_platform then 'redemptions' else 'codes' end, 1
      from public.secret_code_redemptions where v_platform or user_id = v_uid
    union all
    select (acquired_at at time zone 'UTC')::date, case when v_platform then 'cosmetics_granted' else 'cosmetics' end, 1
      from public.user_cosmetics where v_platform or user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date, kind, 1
      from public.workspace_nodes where not v_platform and user_id = v_uid and kind in ('note', 'checklist')
    union all
    select (created_at at time zone 'UTC')::date, 'quick_notes', 1
      from public.quick_notes where not v_platform and user_id = v_uid
    union all
    select (completed_at at time zone 'UTC')::date, 'todo_completed', 1
      from public.tasks where not v_platform and user_id = v_uid and completed_at is not null
    union all
    select (finished_at at time zone 'UTC')::date, 'runs', 1
      from public.arcade_runs where not v_platform and user_id = v_uid and finished_at is not null
    union all
    select (created_at at time zone 'UTC')::date, 'slot_spins', 1
      from public.slot_spins where not v_platform and user_id = v_uid
    union all
    select (earned_at at time zone 'UTC')::date, 'achievements', 1
      from public.user_achievements where not v_platform and user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date, case when amount > 0 then 'coins_in' else 'coins_out' end, abs(amount::bigint)
      from public.coin_transactions where not v_platform and user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date, 'storage_bytes', size_bytes
      from public.attachment_objects where (v_platform or user_id = v_uid) and r2_state is distinct from 'pending'
    union all
    select (created_at at time zone 'UTC')::date, 'storage_files', 1
      from public.attachment_objects where (v_platform or user_id = v_uid) and r2_state is distinct from 'pending'
    union all
    select (finished_at at time zone 'UTC')::date, 'arcade_seconds', round(public._arcade_run_seconds(game, id, started_at, finished_at))::bigint
      from public.arcade_runs where not v_platform and user_id = v_uid and finished_at is not null
    union all
    select (created_at at time zone 'UTC')::date, 'slot_bet', bet
      from public.slot_spins where v_platform or user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date, 'slot_payout', payout
      from public.slot_spins where v_platform or user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date, 'slot_net', payout - bet
      from public.slot_spins where not v_platform and user_id = v_uid
    union all
    select day, 'palette_uses', uses
      from public.command_palette_uses where not v_platform and user_id = v_uid
    union all
    select (created_at at time zone 'UTC')::date, case when amount > 0 then 'coins_in_total' else 'coins_out_total' end, abs(amount::bigint)
      from public.coin_transactions where v_platform
    union all
    select (created_at at time zone 'UTC')::date, 'coins_circulation', amount
      from public.coin_transactions where v_platform
  ), daily as (
    select day, key, sum(amount) as amount from events
      where day <= (now() at time zone 'UTC')::date group by day, key
  ), totals as (
    select day, key, sum(amount) over (partition by key order by day) as value from daily
  ), balances as (
    select distinct on ((created_at at time zone 'UTC')::date)
      (created_at at time zone 'UTC')::date as day, balance_after as value
      from public.coin_transactions where not v_platform and user_id = v_uid
        and created_at <= now()
      order by (created_at at time zone 'UTC')::date, created_at desc, id desc
  ), dates as (
    select distinct day from daily union select day from balances
  ), metrics as (
    select unnest(case when v_platform then array[
      'collections', 'entries', 'checklist_tasks', 'todo_tasks', 'coins_arcade', 'coins_codes', 'coins_achievements', 'redemptions', 'cosmetics_granted',
      'storage_bytes', 'storage_files', 'slot_bet', 'slot_payout', 'coins_in_total', 'coins_out_total', 'coins_circulation'
    ] else array[
      'collections', 'entries', 'checklist_items', 'todo_total', 'todo_completed', 'note', 'checklist', 'quick_notes',
      'runs', 'slot_spins', 'achievements', 'cosmetics', 'codes', 'coins_in', 'coins_out',
      'storage_bytes', 'storage_files', 'arcade_seconds', 'slot_bet', 'slot_payout', 'slot_net', 'palette_uses'
    ] end) as key
  ), history as (
    select dates.day, jsonb_object_agg(
      case metrics.key when 'note' then 'notes' when 'checklist' then 'checklists' else metrics.key end,
      coalesce((select value from totals where totals.key = metrics.key and totals.day <= dates.day order by totals.day desc limit 1), 0)
    ) || jsonb_strip_nulls(jsonb_build_object('coins_balance', (
      select value from balances where balances.day <= dates.day order by balances.day desc limit 1
    ))) as values
    from dates cross join metrics group by dates.day
  )
  select coalesce(jsonb_agg(jsonb_build_object('date', day, 'values', values) order by day), '[]'::jsonb)
    into v_result from history;
  return v_result;
end;
$$;

update public.stats_snapshots set values = values - 'daily_sudokus' where scope = 'personal' and values ? 'daily_sudokus';
