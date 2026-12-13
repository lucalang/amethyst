-- 1. Who Am I?: skin tone and gender become questions. Every character gets a "skin" (light, medium, dark) and a
--    "gender" (woman, man) trait, and five new cards ask about them. Generated from src/lib/who-am-i.ts (PERSON);
--    keep both in sync. Every character still has a card signature no other character shares.
-- 2. Exact bets: Coin Slots, Plinko, Crash, Mines and Towers accept any whole-number bet from the smallest to the
--    largest listed one, not only the listed bets. Paytables, payouts, limits and overrides are unchanged: they
--    already scale with the bet.
begin;

-- ---------------------------------------------------------------------------
-- 1. Who Am I?
-- ---------------------------------------------------------------------------
update public.whoami_characters c
   set traits = c.traits || jsonb_build_object('skin', v.skin, 'gender', v.gender)
  from (values
  ('aster', 'light', 'woman'),
  ('bram', 'medium', 'man'),
  ('cora', 'medium', 'woman'),
  ('dax', 'dark', 'man'),
  ('elio', 'dark', 'man'),
  ('fenna', 'light', 'woman'),
  ('gil', 'medium', 'man'),
  ('hana', 'light', 'woman'),
  ('iris', 'medium', 'woman'),
  ('jory', 'medium', 'man'),
  ('kit', 'dark', 'man'),
  ('luma', 'dark', 'woman'),
  ('milo', 'light', 'man'),
  ('nell', 'medium', 'woman'),
  ('orin', 'light', 'man'),
  ('pip', 'medium', 'man'),
  ('quill', 'medium', 'man'),
  ('rhea', 'dark', 'woman'),
  ('sol', 'dark', 'man'),
  ('tamsin', 'light', 'woman'),
  ('uma', 'medium', 'woman'),
  ('vale', 'light', 'man'),
  ('wren', 'medium', 'woman'),
  ('zed', 'medium', 'man'),
  ('anya', 'dark', 'woman'),
  ('basil', 'dark', 'man'),
  ('cleo', 'light', 'woman'),
  ('dario', 'medium', 'man'),
  ('esme', 'light', 'woman'),
  ('finn', 'medium', 'man'),
  ('greta', 'medium', 'woman'),
  ('hugo', 'dark', 'man'),
  ('ines', 'dark', 'woman'),
  ('juno', 'light', 'woman'),
  ('lark', 'medium', 'woman'),
  ('moss', 'light', 'man')
  ) as v (id, skin, gender)
 where c.id = v.id;

do $$
begin
  if exists (select 1 from public.whoami_characters where playable and not (traits ? 'skin' and traits ? 'gender')) then
    raise exception 'Every playable Who Am I? character needs a skin and a gender.';
  end if;
end;
$$;

insert into public.whoami_cards (id, trait, op, value) values
  ('gender-woman', 'gender', 'eq', 'woman'),
  ('gender-man', 'gender', 'eq', 'man'),
  ('skin-light', 'skin', 'eq', 'light'),
  ('skin-medium', 'skin', 'eq', 'medium'),
  ('skin-dark', 'skin', 'eq', 'dark')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Exact bets
-- ---------------------------------------------------------------------------
-- Plinko (and the base of the other casino games): 10 to 10,000.
create or replace function public._casino_bet_ok(p_bet integer)
returns boolean
language sql immutable set search_path = '' as $$
  select p_bet between 10 and 10000;
$$;
revoke all on function public._casino_bet_ok(integer) from public, anon, authenticated;

-- Crash: 10 to 100,000.
create or replace function public._crash_bet_ok(p_bet integer)
returns boolean
language sql immutable set search_path = '' as $$
  select p_bet between 10 and 100000;
$$;
revoke all on function public._crash_bet_ok(integer) from public, anon, authenticated;

-- Mines and Towers: 10 to 100,000.
create or replace function public._mines_bet_ok(p_bet integer)
returns boolean
language sql immutable set search_path = '' as $$
  select p_bet between 10 and 100000;
$$;
revoke all on function public._mines_bet_ok(integer) from public, anon, authenticated;

-- Coin Slots: any bet between the machine's smallest and largest listed bet. Only the check changes.
do $$
declare
  v_def text := pg_get_functiondef('public.spin_slots(uuid, integer)'::regprocedure);
  v_from text := $f$    if p_bet is null or not (p_bet = any (m.bets)) then
      raise exception 'Choose one of the listed bets.' using errcode = '22023';$f$;
  v_to text := $f$    if p_bet is null or p_bet < (select min(b) from unnest(m.bets) as b) or p_bet > (select max(b) from unnest(m.bets) as b) then
      raise exception 'Choose a bet from % to % coins.', (select min(b) from unnest(m.bets) as b), (select max(b) from unnest(m.bets) as b) using errcode = '22023';$f$;
begin
  if position(v_from in v_def) = 0 or position(v_from in substr(v_def, position(v_from in v_def) + 1)) > 0 then
    raise exception 'spin_slots: expected exactly one bet check';
  end if;
  execute replace(v_def, v_from, v_to);
end;
$$;

commit;
