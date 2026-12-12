-- Plinko and Towers overrides can name one difficulty (Plinko's risk, Towers' difficulty). Such an override
-- waits until the player plays on that difficulty; without one it takes the next run as before.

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

-- The rule check keeps its outcomes and learns the optional difficulty.
alter function public._override_rule(text, jsonb) rename to _override_rule_core;

create function public._override_rule(p_game text, p_rule jsonb)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_rule jsonb := public._override_rule_core(p_game, p_rule);
  v_difficulty text := p_rule ->> 'difficulty';
begin
  if v_difficulty is null then
    return v_rule;
  elsif (p_game = 'plinko' and v_difficulty in ('low', 'medium', 'high'))
     or (p_game = 'towers' and v_difficulty in ('easy', 'medium', 'hard', 'expert', 'master')) then
    return v_rule || jsonb_build_object('difficulty', v_difficulty);
  end if;
  raise exception 'That difficulty isn''t available for this game.' using errcode = 'P0001', hint = 'override_invalid';
end;
$$;

-- `p_setting`: the difficulty being played; an override that names another one keeps waiting.
drop function public._override_take(uuid, text, text, boolean);
create function public._override_take(p_user uuid, p_game text, p_case text default null, p_auto boolean default true, p_setting text default null)
returns public.admin_overrides
language sql volatile security definer set search_path = '' as $$
  select o.* from public.admin_overrides o
   where o.user_id = p_user and o.game = p_game and o.status = 'queued' and o.expires_at > now()
     and exists (select 1 from public.app_admins a where a.user_id = o.created_by)
     and (p_game <> 'loot' or o.rule ->> 'case' is null or o.rule ->> 'case' = p_case)
     and (p_game <> 'crash' or o.rule ->> 'mode' <> 'near' or p_auto)
     and (o.rule ->> 'difficulty' is null or o.rule ->> 'difficulty' = p_setting)
   order by o.created_at
   limit 1
   for update of o;
$$;

select pg_temp.patch('public.plinko_drop(uuid, integer, integer, text)', 'public._override_take(v_user, ''plinko'')', null,
  'public._override_take(v_user, ''plinko'', p_setting => p_risk)');
select pg_temp.patch('public.towers_start(uuid, integer, text)', 'public._override_take(v_user, ''towers'')', null,
  'public._override_take(v_user, ''towers'', p_setting => p_difficulty)');

do $grants$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname like '\_override\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', v_fn);
  end loop;
end;
$grants$;

notify pgrst, 'reload schema';
