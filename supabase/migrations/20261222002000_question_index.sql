-- Question Index for The Ascent and The Descent (game id 'blank-atlas'): every question a player has met in a round
-- is discovered for that game, and each discovered question pays a one-time coin reward when claimed.
-- Question ids are checked against the question bank by the API; the database only checks their shape.
-- Claims are their own coin kind ('index'), like achievements, so they do not use up the daily run-reward room.

create table public.question_index (
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null check (game in ('the-ascent', 'blank-atlas')),
  question text not null check (question ~ '^[a-z0-9-]{1,40}$'),
  discovered_at timestamptz not null default now(),
  claimed_at timestamptz,
  primary key (user_id, game, question)
);
alter table public.question_index enable row level security;
create policy "question_index_select_own" on public.question_index for select to authenticated using (user_id = auth.uid());
-- Writes go through the functions below only.

alter table public.coin_transactions drop constraint coin_transactions_kind_check;
alter table public.coin_transactions add constraint coin_transactions_kind_check
  check (kind in ('reward', 'purchase', 'code', 'slots', 'achievement', 'streak', 'refund', 'season', 'tournament', 'wager', 'admin', 'index'));

-- Marks questions as discovered (repeats are ignored). Returns how many were new.
create function public.discover_index_questions(p_game text, p_questions text[])
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_new integer;
begin
  if v_user is null then raise exception 'Sign in required.' using errcode = '42501'; end if;
  if p_game not in ('the-ascent', 'blank-atlas') then raise exception 'Unknown game.' using errcode = '22023'; end if;
  if coalesce(cardinality(p_questions), 0) = 0 or cardinality(p_questions) > 7 then
    raise exception 'Between one and seven questions.' using errcode = '22023';
  end if;
  insert into public.question_index (user_id, game, question)
  select v_user, p_game, q from unnest(p_questions) as q
  on conflict do nothing;
  get diagnostics v_new = row_count;
  return v_new;
end;
$$;
revoke all on function public.discover_index_questions(text, text[]) from public, anon;
grant execute on function public.discover_index_questions(text, text[]) to authenticated;

-- Claims the reward for discovered, unclaimed questions (all of them when p_questions is null), 25 coins each.
-- Returns {claimed: [ids], coins, balance}. A question already claimed or not yet discovered is skipped.
create function public.claim_index_rewards(p_game text, p_questions text[])
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_claimed text[];
  v_total integer;
  v_balance integer;
begin
  if v_user is null then raise exception 'Sign in required.' using errcode = '42501'; end if;
  if p_game not in ('the-ascent', 'blank-atlas') then raise exception 'Unknown game.' using errcode = '22023'; end if;

  with claimed as (
    update public.question_index
       set claimed_at = now()
     where user_id = v_user and game = p_game and claimed_at is null
       and (p_questions is null or question = any (p_questions))
    returning question
  )
  select coalesce(array_agg(question order by question), '{}') into v_claimed from claimed;

  insert into public.coin_wallets (user_id) values (v_user) on conflict (user_id) do nothing;
  v_total := cardinality(v_claimed) * 25;
  if v_total > 0 then
    update public.coin_wallets
       set balance = balance + v_total, earned = earned + v_total, updated_at = now()
     where user_id = v_user
    returning balance into v_balance;
    insert into public.coin_transactions (user_id, amount, balance_after, kind, reference, details)
    values (v_user, v_total, v_balance, 'index', 'index:' || p_game || ':' || gen_random_uuid()::text,
      jsonb_build_object('game', p_game, 'questions', to_jsonb(v_claimed)));
  else
    select balance into v_balance from public.coin_wallets where user_id = v_user;
  end if;
  return jsonb_build_object('claimed', to_jsonb(v_claimed), 'coins', v_total, 'balance', v_balance);
end;
$$;
revoke all on function public.claim_index_rewards(text, text[]) from public, anon;
grant execute on function public.claim_index_rewards(text, text[]) to authenticated;
