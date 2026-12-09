-- Precision ("25+ fruit, no bomb hits") only counted Classic runs, which end on misses.
-- Arcade and Daily runs end on time and keep going after a bomb, so a clean 60 s run never counted.
-- Now: Classic ending on misses, or an Arcade/Daily run that ran out of time with zero bombs hit.
-- Zen has no bombs, so it does not count.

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
        -- Classic: a bomb ends the run, so ending on misses means no bomb was hit.
        -- Arcade/Daily: a bomb is only a penalty, so the client reports how many were hit.
        v_value := case when (p_payload->>'fruitsSliced')::integer >= 25 and (
            p_payload->>'reason' = 'misses'
            or (p_payload->>'reason' = 'time' and p_payload->>'mode' in ('arcade', 'daily') and (p_payload->>'bombsHit')::integer = 0)
          ) then 1 else 0 end;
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
