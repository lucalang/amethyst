-- Evolution graphs for the minigame stats. Both scopes of stats_history now also carry the eight minigame totals
-- (yours for 'personal', every account's summed for 'amethyst'), so the daily snapshots record them from today.
-- stats_recorded_history rebuilds older points for the five stats that were backfilled from finished runs
-- (2048 score, Flutter games and pillars, Snake runs and fruit), counted by the day each run finished, exactly
-- as the backfill counted them. 2048 merges, 2048 games and Flutter power-ups have no older dates to rebuild.
begin;

create function public._minigame_stat_values(p_user uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(s.k, coalesce(t.total, 0)), '{}'::jsonb)
    from unnest(array['2048_merges', '2048_score', '2048_games', 'flutter_pillars', 'flutter_games', 'flutter_powerups', 'snake_fruit', 'snake_runs']) as s(k)
    left join (
      select stat, sum(value)::bigint as total from public.minigame_stats where p_user is null or user_id = p_user group by stat
    ) t on t.stat = s.k;
$$;
revoke all on function public._minigame_stat_values(uuid) from public, anon, authenticated;

create or replace function public.stats_history(p_scope text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_current jsonb;
  v_values jsonb;
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if p_scope not in ('amethyst', 'personal') or p_scope is null then
    raise exception 'invalid stats scope' using errcode = '22023';
  end if;
  v_owner := case when p_scope = 'personal' then v_uid else null end;
  perform pg_advisory_xact_lock(hashtextextended('stats:' || p_scope || coalesce(v_owner::text, ''), 0));
  v_current := (case when p_scope = 'personal' then public.my_stats() else public.amethyst_stats() end) || public._minigame_stat_values(v_owner);
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_values
    from jsonb_each(v_current) where jsonb_typeof(value) = 'number';
  insert into public.stats_snapshots (scope, user_id, day, captured_at, values)
    values (p_scope, v_owner, (now() at time zone 'UTC')::date, now(), v_values)
    on conflict (scope, user_id, day) do update set values = excluded.values, captured_at = excluded.captured_at;
  return jsonb_build_object('current', v_current, 'history', (
    select coalesce(jsonb_agg(jsonb_build_object('date', day, 'values', values) order by day), '[]'::jsonb)
    from public.stats_snapshots where scope = p_scope and user_id is not distinct from v_owner
  ));
end;
$$;

create or replace function public.stats_recorded_history(p_scope text)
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
    union all
    select (finished_at at time zone 'UTC')::date, '2048_score', coalesce(score, 0)::bigint
      from public.arcade_runs where (v_platform or user_id = v_uid) and game = '2048' and outcome in ('paid', 'unpaid') and finished_at is not null
    union all
    select (finished_at at time zone 'UTC')::date, 'flutter_games', 1
      from public.arcade_runs where (v_platform or user_id = v_uid) and game = 'flutter' and outcome in ('paid', 'unpaid') and finished_at is not null
    union all
    select (finished_at at time zone 'UTC')::date, 'flutter_pillars', coalesce(score, 0)::bigint
      from public.arcade_runs where (v_platform or user_id = v_uid) and game = 'flutter' and outcome in ('paid', 'unpaid') and finished_at is not null
    union all
    select (finished_at at time zone 'UTC')::date, 'snake_runs', 1
      from public.arcade_runs where (v_platform or user_id = v_uid) and game = 'snake' and outcome in ('paid', 'unpaid') and finished_at is not null
    union all
    select (finished_at at time zone 'UTC')::date, 'snake_fruit', coalesce(score, 0)::bigint
      from public.arcade_runs where (v_platform or user_id = v_uid) and game = 'snake' and outcome in ('paid', 'unpaid') and finished_at is not null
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
      'storage_bytes', 'storage_files', 'slot_bet', 'slot_payout', 'coins_in_total', 'coins_out_total', 'coins_circulation',
      '2048_score', 'flutter_games', 'flutter_pillars', 'snake_runs', 'snake_fruit'
    ] else array[
      'collections', 'entries', 'checklist_items', 'todo_total', 'todo_completed', 'note', 'checklist', 'quick_notes',
      'runs', 'slot_spins', 'achievements', 'cosmetics', 'codes', 'coins_in', 'coins_out',
      'storage_bytes', 'storage_files', 'arcade_seconds', 'slot_bet', 'slot_payout', 'slot_net', 'palette_uses',
      '2048_score', 'flutter_games', 'flutter_pillars', 'snake_runs', 'snake_fruit'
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

commit;
