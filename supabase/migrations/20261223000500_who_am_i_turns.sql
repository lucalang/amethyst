-- Who Am I? in Wagers, with longer rounds.
--
-- 1. The wager board check learns Who Am I? again (20261219000100/200 rewrote it without the game).
-- 2. Turns: each player's turn lasts up to 60 seconds. On it they ask one question (or guess). After the answer
--    the turn stays theirs ('review') so they can cross characters off; Continue ('pass') hands it over, and the
--    clock does the same when it runs out. While the opponent answers (up to 30 s) the asker's clock is paused.
--    A turn that runs out with no question or guess, or a question left unanswered, is a strike; three in a row
--    lose the round.
-- 3. Twelve more characters (36 in all), mirrored from src/lib/who-am-i.ts.

-- ---------------------------------------------------------------------------
-- 1. Board check
-- ---------------------------------------------------------------------------
create or replace function public._wager_board_direction(p_game text, p_board text)
returns text
language plpgsql stable set search_path = '' as $$
begin
  if p_game is null or p_board is null or p_board like 'daily-%' or p_board like 'levels%' then
    return null;
  end if;
  if p_game = 'who-am-i' then
    return case when p_board = '' then 'high' end;
  end if;
  if p_game = 'sudoku' then
    return case when p_board ~ '^((mini|xxl)-)?(easy|medium|hard)$' then 'low' end;
  end if;
  if p_game = 'snake' and p_board like 'peace-%' then
    return null;
  end if;
  return case when public._arcade_board_valid(p_game, p_board) then 'high' end;
end;
$$;
revoke all on function public._wager_board_direction(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Turn state
-- ---------------------------------------------------------------------------
alter table public.whoami_games drop constraint whoami_games_phase_check;
alter table public.whoami_games add constraint whoami_games_phase_check check (phase in ('lobby', 'ask', 'answer', 'review', 'done'));
-- What was left of the asker's minute when they asked (their clock is paused while the opponent answers).
alter table public.whoami_games add column turn_left interval;
alter table public.whoami_events drop constraint whoami_events_kind_check;
alter table public.whoami_events add constraint whoami_events_kind_check check (kind in ('start', 'ask', 'answer', 'guess', 'timeout', 'pass', 'end'));

-- ---------------------------------------------------------------------------
-- 3. Roster
-- ---------------------------------------------------------------------------
insert into public.whoami_characters (id, name, traits) values
  ('anya', 'Anya', '{"gem":"topaz","hair":"long","hairColor":"dark","headwear":"crown","glasses":"no","beard":"no","earrings":"yes","smiling":"no","scarf":"yes","companion":"no"}'::jsonb),
  ('basil', 'Basil', '{"gem":"amethyst","hair":"curly","hairColor":"silver","headwear":"wizard","glasses":"yes","beard":"yes","earrings":"no","smiling":"no","scarf":"no","companion":"no"}'::jsonb),
  ('cleo', 'Cleo', '{"gem":"ruby","hair":"short","hairColor":"violet","headwear":"flowers","glasses":"no","beard":"no","earrings":"no","smiling":"yes","scarf":"no","companion":"yes"}'::jsonb),
  ('dario', 'Dario', '{"gem":"emerald","hair":"none","hairColor":"none","headwear":"cap","glasses":"no","beard":"yes","earrings":"no","smiling":"yes","scarf":"no","companion":"no"}'::jsonb),
  ('esme', 'Esme', '{"gem":"sapphire","hair":"long","hairColor":"gold","headwear":"none","glasses":"yes","beard":"no","earrings":"no","smiling":"yes","scarf":"no","companion":"yes"}'::jsonb),
  ('finn', 'Finn', '{"gem":"topaz","hair":"curly","hairColor":"gold","headwear":"none","glasses":"no","beard":"yes","earrings":"no","smiling":"no","scarf":"yes","companion":"yes"}'::jsonb),
  ('greta', 'Greta', '{"gem":"emerald","hair":"short","hairColor":"silver","headwear":"crown","glasses":"yes","beard":"no","earrings":"yes","smiling":"no","scarf":"yes","companion":"no"}'::jsonb),
  ('hugo', 'Hugo', '{"gem":"sapphire","hair":"none","hairColor":"none","headwear":"none","glasses":"no","beard":"yes","earrings":"no","smiling":"yes","scarf":"yes","companion":"no"}'::jsonb),
  ('ines', 'Ines', '{"gem":"amethyst","hair":"long","hairColor":"red","headwear":"cap","glasses":"no","beard":"no","earrings":"yes","smiling":"no","scarf":"no","companion":"yes"}'::jsonb),
  ('juno', 'Juno', '{"gem":"ruby","hair":"curly","hairColor":"violet","headwear":"none","glasses":"no","beard":"no","earrings":"yes","smiling":"yes","scarf":"no","companion":"no"}'::jsonb),
  ('lark', 'Lark', '{"gem":"topaz","hair":"long","hairColor":"silver","headwear":"flowers","glasses":"yes","beard":"no","earrings":"no","smiling":"no","scarf":"no","companion":"yes"}'::jsonb),
  ('moss', 'Moss', '{"gem":"emerald","hair":"curly","hairColor":"dark","headwear":"wizard","glasses":"no","beard":"no","earrings":"no","smiling":"yes","scarf":"yes","companion":"no"}'::jsonb)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Missed deadlines (the caller holds the wager row)
-- ---------------------------------------------------------------------------
create or replace function public._whoami_tick(p_wager uuid, p_round integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  rd public.wager_rounds;
  g public.whoami_games;
  v_turn constant interval := interval '60 seconds';
  v_missed text;
  v_truth boolean;
  v_strikes integer;
begin
  select * into rd from public.wager_rounds where wager_id = p_wager and round = p_round;
  if not found or rd.resolved_at is not null then
    return;
  end if;
  select * into g from public.whoami_games where wager_id = p_wager and round = p_round for update;
  if not found or g.phase = 'done' then
    return;
  end if;
  if g.phase = 'lobby' then
    if now() >= rd.deadline and (g.host_joined_at is null) <> (g.opponent_joined_at is null) then
      perform public._whoami_finish(p_wager, p_round, case when g.host_joined_at is not null then 'host' else 'opponent' end, 'no_show');
    end if;
    return;
  end if;

  -- Each step starts from the missed deadline, so a long absence catches up exactly.
  while g.phase in ('ask', 'answer', 'review') and now() >= g.deadline loop
    v_missed := null;
    if g.phase = 'ask' then
      -- Their minute ran out without a question or guess: a strike, and the turn passes.
      v_missed := g.turn;
      perform public._whoami_log(p_wager, p_round, g.turn, 'timeout', null, null, null, null, null, true, null);
      update public.whoami_games
         set phase = 'ask', turn = public._whoami_other(g.turn), turns = turns + 1, deadline = g.deadline + v_turn,
             turn_left = null
       where wager_id = p_wager and round = p_round
      returning * into g;
    elsif g.phase = 'answer' then
      -- The question went unanswered: cards are answered truthfully, custom ones get "no answer". The asker's
      -- clock resumes with what was left of it.
      v_missed := public._whoami_other(g.turn);
      if g.pending ->> 'kind' = 'card' then
        v_truth := public._whoami_truth(case when g.turn = 'host' then g.host_identity else g.opponent_identity end, g.pending ->> 'card');
        perform public._whoami_log(p_wager, p_round, v_missed, 'answer', g.pending ->> 'card', null,
          case when v_truth then 'yes' else 'no' end, null, null, true, null);
      else
        perform public._whoami_log(p_wager, p_round, v_missed, 'answer', null, null, 'none', null, null, true, null);
      end if;
      update public.whoami_games
         set phase = 'review', pending = null, deadline = g.deadline + greatest(coalesce(g.turn_left, v_turn), interval '15 seconds'),
             turn_left = null
       where wager_id = p_wager and round = p_round
      returning * into g;
    else
      -- They asked and read the answer; the clock hands the turn over as Continue would. No strike.
      perform public._whoami_log(p_wager, p_round, g.turn, 'pass', null, null, null, null, null, true, null);
      update public.whoami_games
         set phase = 'ask', turn = public._whoami_other(g.turn), turns = turns + 1, deadline = g.deadline + v_turn
       where wager_id = p_wager and round = p_round
      returning * into g;
    end if;

    if v_missed is not null then
      update public.whoami_games
         set host_strikes = host_strikes + (v_missed = 'host')::integer,
             opponent_strikes = opponent_strikes + (v_missed = 'opponent')::integer
       where wager_id = p_wager and round = p_round
      returning * into g;
      v_strikes := case when v_missed = 'host' then g.host_strikes else g.opponent_strikes end;
      if v_strikes >= 3 then
        perform public._whoami_finish(p_wager, p_round, public._whoami_other(v_missed), 'timeout');
        return;
      end if;
    end if;
    if g.turns >= 80 then
      perform public._whoami_finish(p_wager, p_round, null, 'turn_limit');
      return;
    end if;
  end loop;
  update public.wager_rounds set deadline = greatest(deadline, g.deadline + interval '10 minutes')
   where wager_id = p_wager and round = p_round;
end;
$$;
revoke all on function public._whoami_tick(uuid, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. State: 'review' counts as the asker's turn
-- ---------------------------------------------------------------------------
create or replace function public._whoami_json(p_wager uuid, p_round integer, p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  w public.wagers;
  rd public.wager_rounds;
  g public.whoami_games;
  v_me text;
  v_them uuid;
  v_custom_me boolean;
  v_custom_them boolean;
  v_active boolean;
begin
  select * into w from public.wagers where id = p_wager;
  select * into rd from public.wager_rounds where wager_id = p_wager and round = p_round;
  select * into g from public.whoami_games where wager_id = p_wager and round = p_round;
  v_me := case when w.host_id = p_user then 'host' else 'opponent' end;
  v_them := case when v_me = 'host' then w.opponent_id else w.host_id end;
  select custom into v_custom_me from public.whoami_consent where wager_id = w.id and user_id = p_user;
  select custom into v_custom_them from public.whoami_consent where wager_id = w.id and user_id = v_them;
  v_active := g.phase in ('ask', 'answer', 'review');
  return jsonb_build_object(
    'now', now(),
    'round', rd.round,
    'wagerStatus', w.status,
    'roundOutcome', rd.outcome,
    'phase', coalesce(g.phase, 'lobby'),
    'seq', coalesce(g.seq, 0),
    'joined', jsonb_build_object(
      'you', coalesce(case when v_me = 'host' then g.host_joined_at else g.opponent_joined_at end is not null, false),
      'them', coalesce(case when v_me = 'host' then g.opponent_joined_at else g.host_joined_at end is not null, false)),
    'names', jsonb_build_object('you', public._arcade_name(p_user), 'them', public._arcade_name(v_them)),
    'turn', case when not coalesce(v_active, false) then null when g.turn = v_me then 'you' else 'them' end,
    'deadline', case when v_active then g.deadline end,
    -- While a question waits for its answer: what's left of the asker's minute.
    'turnLeft', case when g.phase = 'answer' then extract(epoch from g.turn_left) end,
    'roundDeadline', rd.deadline,
    'identity', jsonb_build_object(
      'you', case when g.phase = 'done' then (case when v_me = 'host' then g.host_identity else g.opponent_identity end) end,
      'them', case when v_me = 'host' then g.opponent_identity else g.host_identity end),
    'pending', case when g.phase = 'answer' then g.pending end,
    'custom', jsonb_build_object('you', v_custom_me, 'them', v_custom_them,
      'enabled', coalesce(v_custom_me, false) and coalesce(v_custom_them, false)),
    'strikes', jsonb_build_object(
      'you', coalesce(case when v_me = 'host' then g.host_strikes else g.opponent_strikes end, 0),
      'them', coalesce(case when v_me = 'host' then g.opponent_strikes else g.host_strikes end, 0)),
    'turns', coalesce(g.turns, 0),
    'winner', case when g.winner is null then null when g.winner = v_me then 'you' else 'them' end,
    'reason', g.reason,
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
               'seq', e.seq,
               'by', case when e.actor = 'system' then 'system' when e.actor = v_me then 'you' else 'them' end,
               'kind', e.kind, 'card', e.card, 'text', e.body, 'answer', e.answer, 'guess', e.guess,
               'correct', e.correct, 'auto', e.auto, 'at', e.created_at) order by e.seq)
        from public.whoami_events e where e.wager_id = p_wager and e.round = p_round), '[]'::jsonb));
end;
$$;
revoke all on function public._whoami_json(uuid, integer, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Moves: join, consent, ask, answer, guess, pass (Continue)
-- ---------------------------------------------------------------------------
create or replace function public.whoami_act(p_wager uuid, p_round integer, p_action text, p_request uuid default null,
  p_seq integer default null, p_card text default null, p_text text default null, p_answer text default null,
  p_guess text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public._competitive_user();
  v_turn constant interval := interval '60 seconds';
  v_reply constant interval := interval '30 seconds';
  w public.wagers;
  rd public.wager_rounds;
  g public.whoami_games;
  v_me text;
  v_text text;
  v_truth boolean;
  v_mine text;
  v_a text;
  v_b text;
  v_invisible text := '[[:cntrl:]' || chr(8203) || '-' || chr(8207) || chr(8232) || '-' || chr(8238)
    || chr(8288) || '-' || chr(8303) || chr(65279) || '<>]';
begin
  perform public._wager_tick(p_wager, true);
  select * into w from public.wagers where id = p_wager and v_user in (host_id, opponent_id) for update;
  if not found then
    raise exception 'That match was not found.' using errcode = 'P0002', hint = 'wager_not_found';
  end if;
  v_me := case when w.host_id = v_user then 'host' else 'opponent' end;
  select * into rd from public.wager_rounds where wager_id = w.id and round = p_round;
  if not found or rd.game <> 'who-am-i' then
    raise exception 'That round was not found.' using errcode = 'P0002', hint = 'wager_not_found';
  end if;
  if p_request is not null and exists (
       select 1 from public.whoami_events where wager_id = w.id and round = rd.round and request = p_request) then
    return public._whoami_json(w.id, rd.round, v_user);
  end if;

  if p_action = 'consent' then
    if w.status <> 'active' then
      raise exception 'This match is over.' using errcode = 'P0001', hint = 'wager_round_closed';
    end if;
    if p_answer is null or p_answer not in ('yes', 'no') then
      raise exception 'Choose yes or no.' using errcode = '22023';
    end if;
    insert into public.whoami_consent (wager_id, user_id, custom) values (w.id, v_user, p_answer = 'yes')
    on conflict (wager_id, user_id) do update set custom = excluded.custom, decided_at = now();
    return public._whoami_json(w.id, rd.round, v_user);
  end if;

  if w.status <> 'active' or rd.resolved_at is not null or w.current_round <> rd.round then
    raise exception 'This round is already over.' using errcode = 'P0001', hint = 'wager_round_closed';
  end if;

  if p_action = 'join' then
    if exists (select 1 from public.wager_attempts
                where wager_id = w.id and round = rd.round and user_id = v_user and status <> 'playing') then
      return public._whoami_json(w.id, rd.round, v_user);
    end if;
    insert into public.wager_attempts (wager_id, round, user_id) values (w.id, rd.round, v_user) on conflict do nothing;
    insert into public.whoami_games (wager_id, round) values (w.id, rd.round) on conflict do nothing;
    update public.whoami_games
       set host_joined_at = case when v_me = 'host' then coalesce(host_joined_at, now()) else host_joined_at end,
           opponent_joined_at = case when v_me = 'opponent' then coalesce(opponent_joined_at, now()) else opponent_joined_at end
     where wager_id = w.id and round = rd.round
    returning * into g;
    if g.phase = 'lobby' and g.host_joined_at is not null and g.opponent_joined_at is not null then
      select id into v_a from public.whoami_characters where playable order by random() limit 1;
      select id into v_b from public.whoami_characters where playable and id <> v_a order by random() limit 1;
      update public.whoami_games
         set phase = 'ask', started_at = now(), host_identity = v_a, opponent_identity = v_b,
             turn = case when random() < 0.5 then 'host' else 'opponent' end, deadline = now() + v_turn
       where wager_id = w.id and round = rd.round
      returning * into g;
      perform public._whoami_log(w.id, rd.round, 'system', 'start', null, null, null, null, null, false, null);
      update public.wager_rounds set deadline = greatest(deadline, g.deadline + interval '10 minutes')
       where wager_id = w.id and round = rd.round;
    end if;
    return public._whoami_json(w.id, rd.round, v_user);
  end if;

  select * into g from public.whoami_games where wager_id = w.id and round = rd.round for update;
  if not found or g.phase = 'lobby' then
    raise exception 'The round starts once both players have joined.' using errcode = 'P0001', hint = 'whoami_not_ready';
  end if;
  if g.phase = 'done' then
    raise exception 'This round is already over.' using errcode = 'P0001', hint = 'wager_round_closed';
  end if;
  if p_seq is distinct from g.seq then
    raise exception 'The round moved on. Here''s the latest.' using errcode = 'P0001', hint = 'whoami_stale';
  end if;

  if p_action = 'ask' then
    if g.phase <> 'ask' or g.turn <> v_me then
      raise exception 'You can ask one question per turn.' using errcode = 'P0001', hint = 'whoami_not_your_turn';
    end if;
    if p_card is not null then
      if not exists (select 1 from public.whoami_cards where id = p_card) then
        raise exception 'That card doesn''t exist.' using errcode = '22023';
      end if;
      if exists (select 1 from public.whoami_events
                  where wager_id = w.id and round = rd.round and kind = 'ask' and actor = v_me and card = p_card) then
        raise exception 'You already asked that card.' using errcode = '22023';
      end if;
      update public.whoami_games set pending = jsonb_build_object('kind', 'card', 'card', p_card, 'text', null)
       where wager_id = w.id and round = rd.round;
    else
      if not exists (select 1 from public.whoami_consent where wager_id = w.id and user_id = w.host_id and custom)
         or not exists (select 1 from public.whoami_consent where wager_id = w.id and user_id = w.opponent_id and custom) then
        raise exception 'Chat questions need both players to agree. Pick a card instead.'
          using errcode = 'P0001', hint = 'whoami_custom_off';
      end if;
      v_text := btrim(regexp_replace(regexp_replace(coalesce(p_text, ''), v_invisible, ' ', 'g'), '\s+', ' ', 'g'));
      if char_length(v_text) < 3 or char_length(v_text) > 140 then
        raise exception 'Questions need 3 to 140 characters.' using errcode = '22023';
      end if;
      update public.whoami_games set pending = jsonb_build_object('kind', 'custom', 'card', null, 'text', v_text)
       where wager_id = w.id and round = rd.round;
    end if;
    -- The asker's clock pauses at what's left; the opponent has 30 seconds to answer.
    update public.whoami_games
       set phase = 'answer', turn_left = greatest(g.deadline - now(), interval '0'), deadline = now() + v_reply,
           host_strikes = case when v_me = 'host' then 0 else host_strikes end,
           opponent_strikes = case when v_me = 'opponent' then 0 else opponent_strikes end
     where wager_id = w.id and round = rd.round;
    perform public._whoami_log(w.id, rd.round, v_me, 'ask', p_card, case when p_card is null then v_text end,
      null, null, null, false, p_request);

  elsif p_action = 'answer' then
    if g.phase <> 'answer' or g.turn = v_me then
      raise exception 'There''s no question for you to answer.' using errcode = 'P0001', hint = 'whoami_not_your_turn';
    end if;
    if g.pending ->> 'kind' = 'card' then
      if p_answer is null or p_answer not in ('yes', 'no') then
        raise exception 'Answer yes or no.' using errcode = '22023';
      end if;
      v_truth := public._whoami_truth(case when g.turn = 'host' then g.host_identity else g.opponent_identity end, g.pending ->> 'card');
      if (p_answer = 'yes') is distinct from v_truth then
        raise exception 'Check the card again: that answer doesn''t match the character you can see.'
          using errcode = 'P0001', hint = 'whoami_wrong_answer';
      end if;
    elsif p_answer is null or p_answer not in ('yes', 'no', 'unsure') then
      raise exception 'Answer yes, no or not sure.' using errcode = '22023';
    end if;
    perform public._whoami_log(w.id, rd.round, v_me, 'answer', g.pending ->> 'card', null, p_answer, null, null, false, p_request);
    -- The turn stays with the asker, who reads the answer and crosses people off until Continue or the clock.
    update public.whoami_games
       set phase = 'review', pending = null, deadline = now() + greatest(coalesce(turn_left, v_turn), interval '15 seconds'),
           turn_left = null,
           host_strikes = case when v_me = 'host' then 0 else host_strikes end,
           opponent_strikes = case when v_me = 'opponent' then 0 else opponent_strikes end
     where wager_id = w.id and round = rd.round;

  elsif p_action = 'pass' then
    if g.phase not in ('ask', 'review') or g.turn <> v_me then
      raise exception 'It isn''t your turn.' using errcode = 'P0001', hint = 'whoami_not_your_turn';
    end if;
    perform public._whoami_log(w.id, rd.round, v_me, 'pass', null, null, null, null, null, false, p_request);
    update public.whoami_games
       set phase = 'ask', turn = public._whoami_other(v_me), turns = turns + 1, deadline = now() + v_turn, turn_left = null
     where wager_id = w.id and round = rd.round
    returning * into g;
    if g.turns >= 80 then
      perform public._whoami_finish(w.id, rd.round, null, 'turn_limit');
    end if;

  elsif p_action = 'guess' then
    if g.phase <> 'ask' or g.turn <> v_me then
      raise exception 'You can ask one question or make one guess per turn.' using errcode = 'P0001', hint = 'whoami_not_your_turn';
    end if;
    if not exists (select 1 from public.whoami_characters where id = p_guess and playable) then
      raise exception 'Pick a character from the board.' using errcode = '22023';
    end if;
    v_mine := case when v_me = 'host' then g.host_identity else g.opponent_identity end;
    perform public._whoami_log(w.id, rd.round, v_me, 'guess', null, null, null, p_guess, p_guess = v_mine, false, p_request);
    if p_guess = v_mine then
      perform public._whoami_finish(w.id, rd.round, v_me, 'guess');
    else
      update public.whoami_games
         set turn = public._whoami_other(v_me), turns = turns + 1, deadline = now() + v_turn, turn_left = null,
             host_strikes = case when v_me = 'host' then 0 else host_strikes end,
             opponent_strikes = case when v_me = 'opponent' then 0 else opponent_strikes end
       where wager_id = w.id and round = rd.round
      returning * into g;
      if g.turns >= 80 then
        perform public._whoami_finish(w.id, rd.round, null, 'turn_limit');
      end if;
    end if;

  else
    raise exception 'Unknown move.' using errcode = '22023';
  end if;

  update public.wager_rounds set deadline = greatest(deadline, now() + v_turn + v_reply + interval '10 minutes')
   where wager_id = w.id and round = rd.round and resolved_at is null;
  perform public._wager_tick(w.id, true);
  return public._whoami_json(w.id, rd.round, v_user);
end;
$$;
revoke all on function public.whoami_act(uuid, integer, text, uuid, integer, text, text, text, text) from public, anon;
grant execute on function public.whoami_act(uuid, integer, text, uuid, integer, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
