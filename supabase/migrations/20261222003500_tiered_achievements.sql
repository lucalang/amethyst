-- Tiered achievements: 18 families (ACHIEVEMENT_SERIES in src/lib/achievements.ts) shown as one card with
-- Bronze, Silver, Gold and Platinum tiers. Every tier stays its own achievement, so unlocks, rewards and
-- notifications work exactly as before. This adds the 28 tiers that were missing, 16 Platinum titles, and
-- makes the milestone check follow each definition's metric, so a new tier only needs its definition row.

-- ---------------------------------------------------------------------------
-- 1. Platinum titles
-- ---------------------------------------------------------------------------
insert into public.cosmetic_items (id, kind, price, available, secret, source, rarity) values
  ('title-museum-director',   'title', 0, false, false, 'achievement', 'mythic'),
  ('title-master-scribe',     'title', 0, false, false, 'achievement', 'mythic'),
  ('title-perfectionist',     'title', 0, false, false, 'achievement', 'mythic'),
  ('title-checklist-titan',   'title', 0, false, false, 'achievement', 'mythic'),
  ('title-legendary-planner', 'title', 0, false, false, 'achievement', 'mythic'),
  ('title-polymath',          'title', 0, false, false, 'achievement', 'mythic'),
  ('title-sudoku-sage',       'title', 0, false, false, 'achievement', 'mythic'),
  ('title-arcade-lifer',      'title', 0, false, false, 'achievement', 'mythic'),
  ('title-eternal-flame',     'title', 0, false, false, 'achievement', 'mythic'),
  ('title-conqueror',         'title', 0, false, false, 'achievement', 'mythic'),
  ('title-sky-sovereign',     'title', 0, false, false, 'achievement', 'mythic'),
  ('title-serpent-sovereign', 'title', 0, false, false, 'achievement', 'mythic'),
  ('title-skybuilder',        'title', 0, false, false, 'achievement', 'mythic'),
  ('title-midas',             'title', 0, false, false, 'achievement', 'mythic'),
  ('title-case-baron',        'title', 0, false, false, 'achievement', 'mythic'),
  ('title-living-legend',     'title', 0, false, false, 'achievement', 'mythic')
on conflict (id) do update set
  kind = excluded.kind,
  price = excluded.price,
  available = excluded.available,
  secret = excluded.secret,
  source = excluded.source,
  rarity = excluded.rarity;

-- ---------------------------------------------------------------------------
-- 2. The new tiers (mirrors ACHIEVEMENTS in src/lib/achievements.ts)
-- ---------------------------------------------------------------------------
insert into public.achievement_definitions (id, metric, target, display_order, reward_coins, hidden) values
  ('grand-gallery',        'collections',         20,     75, 6000,  false),
  ('museum-of-everything', 'collections',         30,     76, 10000, false),
  ('chronicler',           'workspace_notes',     100,    77, 7500,  false),
  ('scriptorium',          'workspace_notes',     250,    78, 12500, false),
  ('perfect-archive',      'entries_completed',   50,     79, 15000, false),
  ('tick-tock',            'checklist_done',      100,    80, 2000,  false),
  ('endless-checklist',    'checklist_done',      2500,   81, 15000, false),
  ('legendary-planner',    'todos_completed',     1000,   82, 15000, false),
  ('arcade-devotee',       'arcade_runs',         500,    83, 7500,  false),
  ('record-setter',        'record_games',        3,      84, 1500,  false),
  ('master-of-all',        'record_games',        15,     85, 10000, false),
  ('sudoku-century',       'daily_sudokus',       100,    86, 12500, false),
  ('arcade-fixture',       'arcade_days',         100,    87, 7500,  false),
  ('year-at-the-arcade',   'arcade_days',         365,    88, 20000, false),
  ('warming-up',           'streak_best',         3,      89, 1000,  false),
  ('eternal-flame',        'streak_best',         100,    90, 20000, false),
  ('field-marshal',        'front_wars_wins',     25,     91, 10000, false),
  ('conqueror',            'front_wars_wins',     50,     92, 15000, false),
  ('endless-sky',          'flutter_obstacles',   200,    93, 12500, false),
  ('endless-serpent',      'snake_length',        150,    94, 12500, false),
  ('groundwork',           'stacker_height',      10,     95, 1000,  false),
  ('stratosphere',         'stacker_height',      60,     96, 12500, false),
  ('fortune-builder',      'coins_earned',        50000,  97, 15000, false),
  ('midas-touch',          'coins_earned',        250000, 98, 25000, false),
  ('case-hoarder',         'cases_opened',        100,    99, 7500,  false),
  ('case-baron',           'cases_opened',        250,    100, 12500, false),
  ('trophy-room',          'achievements_earned', 50,     101, 12500, false),
  ('living-legend',        'achievements_earned', 75,     102, 20000, false)
on conflict (id) do update set
  metric = excluded.metric,
  target = excluded.target,
  display_order = excluded.display_order,
  reward_coins = excluded.reward_coins,
  hidden = excluded.hidden;

insert into public.achievement_reward_items (achievement_id, item_id, position) values
  ('museum-of-everything', 'title-museum-director',   0),
  ('scriptorium',          'title-master-scribe',     0),
  ('perfect-archive',      'title-perfectionist',     0),
  ('endless-checklist',    'title-checklist-titan',   0),
  ('legendary-planner',    'title-legendary-planner', 0),
  ('master-of-all',        'title-polymath',          0),
  ('sudoku-century',       'title-sudoku-sage',       0),
  ('year-at-the-arcade',   'title-arcade-lifer',      0),
  ('eternal-flame',        'title-eternal-flame',     0),
  ('conqueror',            'title-conqueror',         0),
  ('endless-sky',          'title-sky-sovereign',     0),
  ('endless-serpent',      'title-serpent-sovereign', 0),
  ('stratosphere',         'title-skybuilder',        0),
  ('midas-touch',          'title-midas',             0),
  ('case-baron',           'title-case-baron',        0),
  ('living-legend',        'title-living-legend',     0)
on conflict (achievement_id, item_id) do update set position = excluded.position;

-- ---------------------------------------------------------------------------
-- 3. Milestones follow each definition's metric (same counts as 20261222002300)
-- ---------------------------------------------------------------------------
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

  -- Every definition with one of these metrics gets the count, so all tiers of a family move together.
  perform public._set_achievement_progress(p_user, d.id, least(m.value, d.target)::integer, '{}'::jsonb, m.keep_best)
     from (values
    ('entries', v_entries, false),
    ('collections', v_collections, false),
    ('categories', v_categories, false),
    ('pinned_entries', v_pinned_entries, false),
    ('workspace_notes', v_workspace_notes, false),
    ('entries_completed', v_entries_completed, false),
    ('checklist_done', v_checklist_done, false),
    ('quick_notes', v_quick_notes, false),
    ('entries_30d', v_entries_30d, true),
    ('todos_completed', v_todos_completed, false),
    ('todos_7d', v_todos_7d, true),
    ('arcade_runs', v_arcade_runs, false),
    ('record_games', v_record_games, false),
    ('daily_sudokus', v_daily_sudokus, false),
    ('arcade_days', v_arcade_days, false),
    ('streak_best', v_streak_best, true),
    ('front_wars_wins', v_front_wars_wins, false),
    ('tournaments_joined', v_tournaments_joined, false),
    ('tournament_podiums', v_tournament_podiums, false),
    ('wagers_won', v_wagers_won, false),
    ('quests_claimed', v_quests_claimed, false),
    ('coins_earned', v_coins_earned, false),
    ('cases_opened', v_cases_opened, false),
    ('cosmetics_owned', v_cosmetics_owned, false),
    ('codes_redeemed', v_codes_redeemed, false)
  ) as m(metric, value, keep_best)
     join public.achievement_definitions d on d.metric = m.metric;
end;
$$;
revoke all on function public._evaluate_milestone_achievements(uuid) from public, anon, authenticated;

-- Unchanged from 20261222002300 except that every "earn N achievements" tier is counted.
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
  perform public._set_achievement_progress(p_user, d.id, least(v_earned, d.target))
     from public.achievement_definitions d
    where d.metric = 'achievements_earned';
  return coalesce(v_granted, '[]'::jsonb) || coalesce(public._award_eligible_achievements(p_user, 'event', true), '[]'::jsonb);
end;
$$;
revoke all on function public._refresh_milestone_achievements(uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Run events: the new Flutter, Snake and Tower Stacker tiers (unchanged otherwise)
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
      perform public._set_achievement_progress(v_user, 'endless-sky', least(v_value, 200), '{}'::jsonb, true);
    elsif v_game = 'snake' then
      v_value := greatest(3, (p_payload->>'length')::integer);
      perform public._set_achievement_progress(v_user, 'growing-appetite', least(v_value, 20), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'running-out-of-room', least(v_value, 50), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'serpent-supreme', least(v_value, 100), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'endless-serpent', least(v_value, 150), '{}'::jsonb, true);
    elsif v_game = 'fruit-slice' then
      v_value := greatest(0, (p_payload->>'maxCombo')::integer);
      perform public._set_achievement_progress(v_user, 'combo-starter', least(v_value, 3), '{}'::jsonb, true);
      if p_event = 'run_finished' then
        v_value := case when p_payload->>'reason' = 'misses' and (p_payload->>'fruitsSliced')::integer >= 25 then 1 else 0 end;
        perform public._set_achievement_progress(v_user, 'precision', v_value, '{}'::jsonb, true);
      end if;
    elsif v_game = 'stacker' then
      v_value := greatest(0, (p_payload->>'height')::integer);
      perform public._set_achievement_progress(v_user, 'groundwork', least(v_value, 10), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'skyward', least(v_value, 20), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'cloud-scraper', least(v_value, 40), '{}'::jsonb, true);
      perform public._set_achievement_progress(v_user, 'stratosphere', least(v_value, 60), '{}'::jsonb, true);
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

-- ---------------------------------------------------------------------------
-- 5. New run tiers start from each player's best so far (their siblings' progress); the next
--    milestone refresh (on app load) awards any that are already reached.
-- ---------------------------------------------------------------------------
insert into public.user_achievement_progress (user_id, achievement_id, progress)
select p.user_id, v.id, least(max(p.progress), v.target)
  from (values
    ('endless-sky', 200, array['taking-flight', 'thread-the-needle', 'sky-high']),
    ('endless-serpent', 150, array['growing-appetite', 'running-out-of-room', 'serpent-supreme']),
    ('groundwork', 10, array['skyward', 'cloud-scraper']),
    ('stratosphere', 60, array['skyward', 'cloud-scraper'])
  ) as v(id, target, siblings)
  join public.user_achievement_progress p on p.achievement_id = any (v.siblings)
 group by p.user_id, v.id, v.target
on conflict (user_id, achievement_id) do update set progress = greatest(public.user_achievement_progress.progress, excluded.progress);
