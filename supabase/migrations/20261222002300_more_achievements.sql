-- 50 more achievements: milestones measured from what is already in each account (entries, collections,
-- notes, checklist and to-do progress, Arcade runs, records, daily Sudokus, streaks, Front Wars wins,
-- Tournaments, Wagers, quests, coins, cases, cosmetics, secret codes and earned achievements), plus three
-- "one run" goals for Flutter, Snake and Tower Stacker that use the existing run events.
--
-- * Rewards are coins only (ledger kind 'achievement', granted once by _grant_achievement_rewards), and every
--   achievement's coin reward, old and new, is raised to 50× its original amount.
-- * "Coins earned" ignores achievement coins, so the coin medals measure play, shop refunds and codes.
-- * Snapshot milestones are evaluated by refresh_milestone_achievements(): after archive changes, finished
--   Arcade runs, completed to-dos and once per app load (reconcile_achievements). It is throttled per account,
--   so frequent saves never run the counts more than once every 15 seconds.
-- * Existing players are evaluated lazily on their next visit; nothing is backfilled in bulk here.

-- ---------------------------------------------------------------------------
-- 1. Definitions (mirrors ACHIEVEMENTS in src/lib/achievements.ts)
-- ---------------------------------------------------------------------------
insert into public.achievement_definitions (id, metric, target, display_order, reward_coins, hidden) values
  ('shelf-starter', 'entries', 10, 25, 1250, false),
  ('growing-library', 'entries', 50, 26, 3000, false),
  ('century-shelf', 'entries', 100, 27, 5000, false),
  ('grand-library', 'entries', 250, 28, 10000, false),
  ('curator', 'collections', 3, 29, 1500, false),
  ('many-wings', 'collections', 10, 30, 3750, false),
  ('label-maker', 'categories', 5, 31, 1500, false),
  ('close-to-heart', 'pinned_entries', 3, 32, 1250, false),
  ('note-taker', 'workspace_notes', 10, 33, 1500, false),
  ('prolific-scribe', 'workspace_notes', 50, 34, 5000, false),
  ('finish-line', 'entries_completed', 1, 35, 2000, false),
  ('completionist', 'entries_completed', 10, 36, 5000, false),
  ('hall-of-completion', 'entries_completed', 25, 37, 10000, false),
  ('checkmark-marathon', 'checklist_done', 500, 38, 5000, false),
  ('thousand-ticks', 'checklist_done', 1000, 39, 10000, false),
  ('jotter', 'quick_notes', 10, 40, 1500, false),
  ('on-a-roll', 'entries_30d', 20, 41, 3000, false),
  ('done-and-dusted', 'todos_completed', 10, 42, 1250, false),
  ('task-master', 'todos_completed', 100, 43, 3750, false),
  ('unstoppable', 'todos_completed', 500, 44, 10000, false),
  ('productive-week', 'todos_7d', 25, 45, 3000, false),
  ('regular', 'arcade_runs', 10, 46, 1250, false),
  ('arcade-veteran', 'arcade_runs', 100, 47, 3750, false),
  ('arcade-legend', 'arcade_runs', 1000, 48, 12500, false),
  ('well-rounded', 'record_games', 5, 49, 2500, false),
  ('jack-of-all-games', 'record_games', 10, 50, 6250, false),
  ('daily-puzzler', 'daily_sudokus', 1, 51, 1250, false),
  ('sudoku-week', 'daily_sudokus', 7, 52, 3000, false),
  ('sudoku-month', 'daily_sudokus', 30, 53, 7500, false),
  ('week-at-the-arcade', 'arcade_days', 7, 54, 2000, false),
  ('regular-customer', 'arcade_days', 30, 55, 5000, false),
  ('hot-streak', 'streak_best', 7, 56, 3000, false),
  ('unbroken', 'streak_best', 30, 57, 10000, false),
  ('sky-high', 'flutter_obstacles', 100, 58, 7500, false),
  ('serpent-supreme', 'snake_length', 100, 59, 7500, false),
  ('cloud-scraper', 'stacker_height', 40, 60, 6250, false),
  ('first-victory', 'front_wars_wins', 1, 61, 2000, false),
  ('warlord', 'front_wars_wins', 10, 62, 6250, false),
  ('tournament-debut', 'tournaments_joined', 1, 63, 1500, false),
  ('podium-finish', 'tournament_podiums', 1, 64, 7500, false),
  ('lucky-wager', 'wagers_won', 1, 65, 2500, false),
  ('quest-taker', 'quests_claimed', 10, 66, 3000, false),
  ('coin-collector', 'coins_earned', 1000, 67, 2500, false),
  ('treasure-hoard', 'coins_earned', 10000, 68, 10000, false),
  ('case-cracker', 'cases_opened', 1, 69, 1250, false),
  ('case-connoisseur', 'cases_opened', 25, 70, 5000, false),
  ('wardrobe', 'cosmetics_owned', 10, 71, 2000, false),
  ('code-hunter', 'codes_redeemed', 3, 72, 3750, false),
  ('medal-cabinet', 'achievements_earned', 10, 73, 2500, false),
  ('hall-of-fame', 'achievements_earned', 25, 74, 7500, false)
on conflict (id) do update set
  metric = excluded.metric,
  target = excluded.target,
  display_order = excluded.display_order,
  reward_coins = excluded.reward_coins,
  hidden = excluded.hidden;

-- Every achievement's coin reward is 50× what it was. Rewards are read when an achievement is granted, so this
-- applies to everything earned from now on; rewards already granted are not topped up.
update public.achievement_definitions as d
   set reward_coins = v.coins
  from (values
    ('four-figures', 3750),
    ('double-trouble', 5000),
    ('taking-flight', 2000),
    ('thread-the-needle', 5000),
    ('growing-appetite', 2250),
    ('running-out-of-room', 5000),
    ('first-solution', 2250),
    ('hard-thinking', 0),
    ('combo-starter', 1500),
    ('precision', 0),
    ('skyward', 2500),
    ('perfect-alignment', 0),
    ('first-chapter', 1500),
    ('blueprint', 2000),
    ('made-it-mine', 1750),
    ('checked-off', 0),
    ('the-collector', 6000),
    ('collection-complete', 7500),
    ('arcade-explorer', 3750),
    ('personal-best', 0),
    ('gallery-visitor', 1500),
    ('closer-look', 1500),
    ('light-sculptor', 0),
    ('seal-breaker', 0)
  ) as v(id, coins)
 where d.id = v.id;

-- ---------------------------------------------------------------------------
-- 2. Snapshot evaluation
-- ---------------------------------------------------------------------------
alter table public.achievement_reconciliations add column if not exists milestones_checked_at timestamptz;

create or replace function public._evaluate_milestone_achievements(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_entries bigint;
  v_collections bigint;
  v_categories bigint;
  v_pinned_entries bigint;
  v_workspace_notes bigint;
  v_entries_completed bigint;
  v_checklist_done bigint;
  v_quick_notes bigint;
  v_entries_30d bigint;
  v_todos_completed bigint;
  v_todos_7d bigint;
  v_arcade_runs bigint;
  v_record_games bigint;
  v_daily_sudokus bigint;
  v_arcade_days bigint;
  v_streak_best bigint;
  v_front_wars_wins bigint;
  v_tournaments_joined bigint;
  v_tournament_podiums bigint;
  v_wagers_won bigint;
  v_quests_claimed bigint;
  v_coins_earned bigint;
  v_cases_opened bigint;
  v_cosmetics_owned bigint;
  v_codes_redeemed bigint;
begin
  select (select count(*) from public.entries where user_id = p_user),
         (select count(*) from public.collections where user_id = p_user),
         (select count(*) from public.categories where user_id = p_user),
         (select count(*) from public.entry_pins where user_id = p_user),
         (select count(*) from public.workspace_nodes where user_id = p_user and kind = 'note'),
         (select count(*) from public.entry_workspace_summary where user_id = p_user and checklist_total > 0 and checklist_checked = checklist_total),
         (select count(*) from public.workspace_checklist_items where user_id = p_user and checked),
         (select count(*) from public.quick_notes where user_id = p_user),
         (select count(*) from public.entries where user_id = p_user and created_at > now() - interval '30 days'),
         (select count(*) from public.tasks where user_id = p_user and completed_at is not null),
         (select count(*) from public.tasks where user_id = p_user and completed_at > now() - interval '7 days'),
         (select count(*) from public.arcade_runs where user_id = p_user and finished_at is not null),
         (select count(distinct game) from public.arcade_records where user_id = p_user),
         (select count(*) from public.sudoku_daily_results where user_id = p_user),
         (select count(distinct play_date) from public.arcade_play_days where user_id = p_user and source = 'play'),
         (select coalesce(max(len), 0) from (
      select count(*) as len from (
        select game, play_date - (row_number() over (partition by game order by play_date))::integer as grp
          from public.arcade_play_days where user_id = p_user
      ) islands group by game, grp
    ) runs),
         (select coalesce(sum(wins), 0) from public.arcade_wins where user_id = p_user and game = 'front-wars'),
         (select count(*) from public.tournament_entries where user_id = p_user),
         (select count(*) from public.tournament_entries where user_id = p_user and place between 1 and 3),
         (select count(*) from public.wagers where winner_id = p_user),
         (select count(*) from public.user_quests where user_id = p_user and claimed_at is not null),
         (select coalesce(sum(amount), 0) from public.coin_transactions where user_id = p_user and amount > 0 and kind <> 'achievement'),
         (select coalesce(sum(quantity), 0) from public.loot_openings where user_id = p_user),
         (select count(*) from public.user_cosmetics where user_id = p_user),
         (select count(distinct code_id) from public.secret_code_redemptions where user_id = p_user)
    into v_entries, v_collections, v_categories, v_pinned_entries, v_workspace_notes, v_entries_completed, v_checklist_done, v_quick_notes, v_entries_30d, v_todos_completed, v_todos_7d, v_arcade_runs, v_record_games, v_daily_sudokus, v_arcade_days, v_streak_best, v_front_wars_wins, v_tournaments_joined, v_tournament_podiums, v_wagers_won, v_quests_claimed, v_coins_earned, v_cases_opened, v_cosmetics_owned, v_codes_redeemed;

  perform public._set_achievement_progress(p_user, d.id, least(m.value, d.target)::integer, '{}'::jsonb, m.keep_best)
     from (values
    ('shelf-starter', v_entries, false),
    ('growing-library', v_entries, false),
    ('century-shelf', v_entries, false),
    ('grand-library', v_entries, false),
    ('curator', v_collections, false),
    ('many-wings', v_collections, false),
    ('label-maker', v_categories, false),
    ('close-to-heart', v_pinned_entries, false),
    ('note-taker', v_workspace_notes, false),
    ('prolific-scribe', v_workspace_notes, false),
    ('finish-line', v_entries_completed, false),
    ('completionist', v_entries_completed, false),
    ('hall-of-completion', v_entries_completed, false),
    ('checkmark-marathon', v_checklist_done, false),
    ('thousand-ticks', v_checklist_done, false),
    ('jotter', v_quick_notes, false),
    ('on-a-roll', v_entries_30d, true),
    ('done-and-dusted', v_todos_completed, false),
    ('task-master', v_todos_completed, false),
    ('unstoppable', v_todos_completed, false),
    ('productive-week', v_todos_7d, true),
    ('regular', v_arcade_runs, false),
    ('arcade-veteran', v_arcade_runs, false),
    ('arcade-legend', v_arcade_runs, false),
    ('well-rounded', v_record_games, false),
    ('jack-of-all-games', v_record_games, false),
    ('daily-puzzler', v_daily_sudokus, false),
    ('sudoku-week', v_daily_sudokus, false),
    ('sudoku-month', v_daily_sudokus, false),
    ('week-at-the-arcade', v_arcade_days, false),
    ('regular-customer', v_arcade_days, false),
    ('hot-streak', v_streak_best, true),
    ('unbroken', v_streak_best, true),
    ('first-victory', v_front_wars_wins, false),
    ('warlord', v_front_wars_wins, false),
    ('tournament-debut', v_tournaments_joined, false),
    ('podium-finish', v_tournament_podiums, false),
    ('lucky-wager', v_wagers_won, false),
    ('quest-taker', v_quests_claimed, false),
    ('coin-collector', v_coins_earned, false),
    ('treasure-hoard', v_coins_earned, false),
    ('case-cracker', v_cases_opened, false),
    ('case-connoisseur', v_cases_opened, false),
    ('wardrobe', v_cosmetics_owned, false),
    ('code-hunter', v_codes_redeemed, false)
  ) as m(id, value, keep_best)
     join public.achievement_definitions d on d.id = m.id;
end;
$$;
revoke all on function public._evaluate_milestone_achievements(uuid) from public, anon, authenticated;

-- Evaluates milestones (at most every 15 seconds unless forced), awards them, then counts earned achievements
-- for the "earn N achievements" medals so they can unlock in the same pass. Returns the newly granted rewards.
create or replace function public._refresh_milestone_achievements(p_user uuid, p_force boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_granted jsonb;
  v_earned integer;
begin
  insert into public.achievement_reconciliations as r (user_id, version, milestones_checked_at)
    values (p_user, 1, now())
    on conflict (user_id) do update set milestones_checked_at = now()
    where p_force or r.milestones_checked_at is null or r.milestones_checked_at < now() - interval '15 seconds';
  if not found then
    return '[]'::jsonb;
  end if;

  perform public._evaluate_milestone_achievements(p_user);
  v_granted := public._award_eligible_achievements(p_user, 'event', true);

  select count(*)::integer into v_earned from public.user_achievements where user_id = p_user;
  perform public._set_achievement_progress(p_user, 'medal-cabinet', least(v_earned, 10));
  perform public._set_achievement_progress(p_user, 'hall-of-fame', least(v_earned, 25));
  return coalesce(v_granted, '[]'::jsonb) || coalesce(public._award_eligible_achievements(p_user, 'event', true), '[]'::jsonb);
end;
$$;
revoke all on function public._refresh_milestone_achievements(uuid, boolean) from public, anon, authenticated;

create or replace function public.refresh_milestone_achievements()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return public._refresh_milestone_achievements(v_user, false);
end;
$$;
revoke all on function public.refresh_milestone_achievements() from public, anon;
grant execute on function public.refresh_milestone_achievements() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. App-load reconciliation also refreshes milestones (unchanged otherwise)
-- ---------------------------------------------------------------------------
create or replace function public.reconcile_achievements()
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_version constant integer := 2;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('achievement-reconcile:' || v_user::text, 0));
  if exists (
    select 1 from public.achievement_reconciliations r
    where r.user_id = v_user and r.version >= v_version
  ) and not exists (
    select 1 from public.user_achievements ua
    where ua.user_id = v_user
      and not exists (
        select 1 from public.user_achievement_rewards uar
        where uar.user_id = v_user and uar.achievement_id = ua.achievement_id
      )
  ) then
    return jsonb_array_length(public._refresh_milestone_achievements(v_user, false)) > 0;
  end if;

  perform public._evaluate_user_achievements(v_user, true, true);
  perform public._refresh_milestone_achievements(v_user, true);
  insert into public.achievement_reconciliations (user_id, version)
    values (v_user, v_version)
    on conflict (user_id) do update set version = excluded.version, reconciled_at = now();
  return true;
end;
$$;
revoke all on function public.reconcile_achievements() from public, anon;
grant execute on function public.reconcile_achievements() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Run events: the three new "one run" goals (unchanged otherwise)
-- ---------------------------------------------------------------------------
create or replace function public.record_achievement_event(p_event text, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_games jsonb;
  v_game text;
  v_value integer;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_event = 'game_started' then
    v_game := p_payload->>'game';
    if v_game not in ('2048', 'flutter', 'snake', 'sudoku', 'fruit-slice', 'stacker') then
      raise exception 'unsupported game' using errcode = '22023';
    end if;
    select coalesce(jsonb_agg(game_id order by game_id), '[]'::jsonb) into v_games
    from (
      select distinct value as game_id
      from public.user_achievement_progress p,
           lateral jsonb_array_elements_text(coalesce(p.details->'games', '[]'::jsonb))
      where p.user_id = v_user and p.achievement_id = 'arcade-explorer'
      union select v_game
    ) games;
    perform public._set_achievement_progress(v_user, 'arcade-explorer', jsonb_array_length(v_games), jsonb_build_object('games', v_games));

  elsif p_event in ('run_finished', 'run_progress') then
    v_game := p_payload->>'game';
    if v_game = '2048' then
      v_value := greatest(0, (p_payload->>'maxTile')::integer);
      perform public._set_achievement_progress(v_user, 'four-figures', least(v_value, 1024), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'double-trouble', least(v_value, 2048), '{}'::jsonb, true);
    elsif v_game = 'flutter' then
      v_value := greatest(0, (p_payload->>'obstacles')::integer);
      perform public._set_achievement_progress(v_user, 'taking-flight', least(v_value, 10), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'thread-the-needle', least(v_value, 50), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'sky-high', least(v_value, 100), '{}'::jsonb, true);
    elsif v_game = 'snake' then
      v_value := greatest(3, (p_payload->>'length')::integer);
      perform public._set_achievement_progress(v_user, 'growing-appetite', least(v_value, 20), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'running-out-of-room', least(v_value, 50), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'serpent-supreme', least(v_value, 100), '{}'::jsonb, true);
    elsif v_game = 'fruit-slice' then
      v_value := greatest(0, (p_payload->>'maxCombo')::integer);
      perform public._set_achievement_progress(v_user, 'combo-starter', least(v_value, 3), '{}'::jsonb, true);
      if p_event = 'run_finished' then
        v_value := case when p_payload->>'reason' = 'misses' and (p_payload->>'fruitsSliced')::integer >= 25 then 1 else 0 end;
        perform public._set_achievement_progress(v_user, 'precision', v_value, '{}'::jsonb, true);
      end if;
    elsif v_game = 'stacker' then
      v_value := greatest(0, (p_payload->>'height')::integer);
      perform public._set_achievement_progress(v_user, 'skyward', least(v_value, 20), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'cloud-scraper', least(v_value, 40), '{}'::jsonb, true);
      v_value := greatest(0, (p_payload->>'perfectStreak')::integer);
      perform public._set_achievement_progress(v_user, 'perfect-alignment', least(v_value, 5), '{}'::jsonb, true);
    else
      raise exception 'unsupported game result' using errcode = '22023';
    end if;

  elsif p_event = 'sudoku_completed' then
    perform public._set_achievement_progress(v_user, 'first-solution', 1);
    if p_payload->>'difficulty' = 'hard' then
      perform public._set_achievement_progress(v_user, 'hard-thinking', 1);
    end if;

  elsif p_event = 'gallery_open' then
    perform public._set_achievement_progress(v_user, 'gallery-visitor', 1);

  elsif p_event = 'manual_rotation' then
    perform public._set_achievement_progress(v_user, 'closer-look', 1);

  elsif p_event = 'archive_snapshot' then
    return public._evaluate_user_achievements(v_user, false, true);

  elsif p_event = 'backfill' then
    return public._evaluate_user_achievements(v_user, true, true);

  else
    raise exception 'unsupported achievement event' using errcode = '22023';
  end if;

  return public._award_eligible_achievements(v_user, 'event', true);
end;
$$;
revoke all on function public.record_achievement_event(text, jsonb) from public, anon;
grant execute on function public.record_achievement_event(text, jsonb) to authenticated;
