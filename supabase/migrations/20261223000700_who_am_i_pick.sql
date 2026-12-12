-- Who Am I? in Wagers: each player picks the character the other one has to work out.
--
-- Once both have joined, the round waits in 'pick' for up to 45 seconds. The host picks the opponent's character
-- and the opponent picks the host's; whoever hasn't picked when the time is up gets a random one. Picks are
-- independent, so both may land on the same character (refusing a match would tell the second picker who they
-- are). Then the round starts as before.

create function pg_temp.patch(p_fn regprocedure, p_from text, p_to text, p_new text)
returns void
language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_fn);
  v_at integer := position(p_from in v_def);
  v_end integer;
begin
  if v_at = 0 or position(p_from in substr(v_def, v_at + 1)) > 0 then
    raise exception '%: expected exactly one "%"', p_fn, left(p_from, 80);
  end if;
  v_end := v_at + length(p_from);
  if p_to is not null then
    if position(p_to in substr(v_def, v_end)) = 0 then
      raise exception '%: "%" not found', p_fn, left(p_to, 80);
    end if;
    v_end := v_end + position(p_to in substr(v_def, v_end)) - 1 + length(p_to);
  end if;
  execute substr(v_def, 1, v_at - 1) || p_new || substr(v_def, v_end);
end;
$$;

alter table public.whoami_games drop constraint whoami_games_phase_check;
alter table public.whoami_games add constraint whoami_games_phase_check
  check (phase in ('lobby', 'pick', 'ask', 'answer', 'review', 'done'));
-- Independent picks may match.
alter table public.whoami_games drop constraint whoami_games_check;

-- Leaves 'pick': random characters for whoever didn't choose, a random first turn, and the first minute starts.
create or replace function public._whoami_begin(p_wager uuid, p_round integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  g public.whoami_games;
begin
  update public.whoami_games
     set host_identity = coalesce(host_identity, (select id from public.whoami_characters where playable order by random() limit 1)),
         opponent_identity = coalesce(opponent_identity, (select id from public.whoami_characters where playable order by random() limit 1)),
         phase = 'ask', started_at = now(), turn = case when random() < 0.5 then 'host' else 'opponent' end,
         deadline = now() + interval '60 seconds'
   where wager_id = p_wager and round = p_round and phase = 'pick'
  returning * into g;
  if not found then
    return;
  end if;
  perform public._whoami_log(p_wager, p_round, 'system', 'start', null, null, null, null, null, false, null);
  update public.wager_rounds set deadline = greatest(deadline, g.deadline + interval '10 minutes')
   where wager_id = p_wager and round = p_round;
end;
$$;
revoke all on function public._whoami_begin(uuid, integer) from public, anon, authenticated;

-- Both joined: pick first instead of dealing at random.
select pg_temp.patch('public.whoami_act(uuid, integer, text, uuid, integer, text, text, text, text)',
  '      select id into v_a from public.whoami_characters where playable order by random() limit 1;',
  'perform public._whoami_log(w.id, rd.round, ''system'', ''start'', null, null, null, null, null, false, null);',
  '      update public.whoami_games set phase = ''pick'', deadline = now() + interval ''45 seconds''
       where wager_id = w.id and round = rd.round
      returning * into g;');

-- The pick itself (p_guess carries the character). It needs no sequence number: picks never conflict.
select pg_temp.patch('public.whoami_act(uuid, integer, text, uuid, integer, text, text, text, text)',
  '  if p_seq is distinct from g.seq then', null,
  '  if p_action = ''pick'' then
    if g.phase <> ''pick'' then
      raise exception ''The characters are already chosen.'' using errcode = ''P0001'', hint = ''whoami_stale'';
    end if;
    if not exists (select 1 from public.whoami_characters where id = p_guess and playable) then
      raise exception ''Pick a character from the board.'' using errcode = ''22023'';
    end if;
    if (case when v_me = ''host'' then g.opponent_identity else g.host_identity end) is not null then
      raise exception ''You already picked.'' using errcode = ''P0001'', hint = ''whoami_stale'';
    end if;
    update public.whoami_games
       set opponent_identity = case when v_me = ''host'' then p_guess else opponent_identity end,
           host_identity = case when v_me = ''opponent'' then p_guess else host_identity end
     where wager_id = w.id and round = rd.round
    returning * into g;
    if g.host_identity is not null and g.opponent_identity is not null then
      perform public._whoami_begin(w.id, rd.round);
    end if;
    return public._whoami_json(w.id, rd.round, v_user);
  end if;
  if p_seq is distinct from g.seq then');

-- The pick clock: when it runs out, random characters fill in.
select pg_temp.patch('public._whoami_tick(uuid, integer)',
  '  -- Each step starts from the missed deadline, so a long absence catches up exactly.', null,
  '  if g.phase = ''pick'' then
    if now() >= g.deadline then
      perform public._whoami_begin(p_wager, p_round);
    end if;
    return;
  end if;

  -- Each step starts from the missed deadline, so a long absence catches up exactly.');

-- State: the pick clock, and who has picked (never what was picked for you).
select pg_temp.patch('public._whoami_json(uuid, integer, uuid)',
  '    ''deadline'', case when v_active then g.deadline end,', null,
  '    ''deadline'', case when v_active or g.phase = ''pick'' then g.deadline end,
    ''picked'', jsonb_build_object(
      ''you'', (case when v_me = ''host'' then g.opponent_identity else g.host_identity end) is not null,
      ''them'', (case when v_me = ''host'' then g.host_identity else g.opponent_identity end) is not null),');

notify pgrst, 'reload schema';
