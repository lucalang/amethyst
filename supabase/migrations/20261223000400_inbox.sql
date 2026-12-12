-- The Inbox. Coins, Season Pass Premium, cosmetics and boosted openings an admin gives no longer land at
-- once: each becomes a gift in the player's Inbox, applied when they claim it. Taking things away stays
-- immediate. An override can be sent to the Inbox too (status 'gifted'): it only starts working once
-- claimed. A secret override works as before. Unclaimed gifts never expire; an admin can withdraw them.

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

-- ---------------------------------------------------------------------------
-- 1. Gifts
-- ---------------------------------------------------------------------------
create table public.player_gifts (
  -- The admin's request id, so a retried send creates one gift.
  id uuid primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  created_by uuid references public.users (id) on delete set null,
  kind text not null check (kind in ('coins', 'premium', 'cosmetic', 'booster', 'override')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  note text check (char_length(note) between 1 and 200),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  withdrawn_at timestamptz,
  check (claimed_at is null or withdrawn_at is null)
);
create index player_gifts_waiting on public.player_gifts (user_id, created_at) where claimed_at is null and withdrawn_at is null;
create index player_gifts_recent on public.player_gifts (user_id, claimed_at desc) where claimed_at is not null;
-- Read and changed only through the functions below.
alter table public.player_gifts enable row level security;

alter table public.admin_audit drop constraint admin_audit_action_check;
alter table public.admin_audit add constraint admin_audit_action_check check (action in (
  'admin_grant', 'admin_role_change', 'admin_revoke',
  'loot_override_create', 'loot_override_cancel', 'loot_override_use',
  'slot_override_create', 'slot_override_cancel', 'slot_override_use',
  'plinko_override_create', 'plinko_override_cancel', 'plinko_override_use',
  'crash_override_create', 'crash_override_cancel', 'crash_override_use',
  'mines_override_create', 'mines_override_cancel', 'mines_override_use',
  'towers_override_create', 'towers_override_cancel', 'towers_override_use',
  'season_premium_grant', 'season_premium_revoke',
  'coins_grant', 'coins_take',
  'cosmetic_grant', 'cosmetic_take',
  'booster_grant', 'booster_take', 'booster_end',
  'gift_send', 'gift_withdraw'
));

-- ---------------------------------------------------------------------------
-- 2. Overrides waiting in an Inbox ('gifted'): never taken by a play, never expire, one per game.
-- ---------------------------------------------------------------------------
alter table public.admin_overrides drop constraint admin_overrides_status_check;
alter table public.admin_overrides add constraint admin_overrides_status_check
  check (status in ('gifted', 'queued', 'consumed', 'cancelled', 'expired'));
alter table public.admin_overrides drop constraint admin_overrides_check1;
alter table public.admin_overrides add constraint admin_overrides_check1 check ((status in ('gifted', 'queued')) = (resolved_at is null));
drop index public.admin_overrides_one_queued;
create unique index admin_overrides_one_queued on public.admin_overrides (user_id, game) where status in ('gifted', 'queued');

-- `p_gift` now means "send to their Inbox" (with `p_note` as the message); without it the override is secret.
select pg_temp.patch('public.admin_queue_override(uuid, text, jsonb, integer, uuid, boolean, text)'::regprocedure,
  'values (p_id, v_user, v_actor, p_game, v_rule, p_plays, coalesce(p_gift, false), v_note,', 'do nothing',
  $p$values (p_id, v_user, v_actor, p_game, v_rule, p_plays, coalesce(p_gift, false), v_note,
          case when p_gift then 'infinity'::timestamptz when v_user = v_actor then now() + interval '24 hours' else now() + interval '7 days' end,
          case when p_gift then 'gifted' else 'queued' end)
  on conflict (user_id, game) where status in ('gifted', 'queued') do nothing$p$);
select pg_temp.patch('public.admin_queue_override(uuid, text, jsonb, integer, uuid, boolean, text)'::regprocedure,
  'insert into public.admin_overrides (id, user_id, created_by, game, rule, plays, gift, note, expires_at)', null,
  'insert into public.admin_overrides (id, user_id, created_by, game, rule, plays, gift, note, expires_at, status)');
select pg_temp.patch('public.admin_queue_override(uuid, text, jsonb, integer, uuid, boolean, text)'::regprocedure,
  $p$  perform public._admin_log(v_actor, v_user, public._override_action(p_game, 'create'),$p$, null,
  $p$  if v_row.status = 'gifted' then
    insert into public.player_gifts (id, user_id, created_by, kind, payload, note)
    values (v_row.id, v_user, v_actor, 'override', jsonb_build_object('override', v_row.id, 'game', p_game), v_note);
  end if;
  perform public._admin_log(v_actor, v_user, public._override_action(p_game, 'create'),$p$);

-- Cancelling also takes back an override still waiting in an Inbox.
select pg_temp.patch('public.admin_cancel_override(text, uuid)'::regprocedure,
  $p$   where id = p_id and game = p_kind and status = 'queued'$p$, null,
  $p$   where id = p_id and game = p_kind and status in ('gifted', 'queued')$p$);
select pg_temp.patch('public.admin_cancel_override(text, uuid)'::regprocedure,
  $p$  if found then
    perform public._admin_log($p$, null,
  $p$  if found then
    update public.player_gifts set withdrawn_at = now() where id = v_row.id and claimed_at is null and withdrawn_at is null;
    perform public._admin_log($p$);

-- The player already knows about an Inbox override, so wins no longer show a note.
create or replace function public._override_gift(p_game text, p_ref uuid)
returns jsonb
language sql volatile security definer set search_path = '' as $$
  select null::jsonb;
$$;

-- ---------------------------------------------------------------------------
-- 3. Sending, listing and withdrawing gifts (admins)
-- ---------------------------------------------------------------------------
create function public._gift_json(g public.player_gifts)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', g.id, 'kind', g.kind, 'payload', g.payload, 'note', g.note,
    'from', (select u.display_name from public.users u where u.id = g.created_by),
    'createdAt', g.created_at, 'claimedAt', g.claimed_at,
    'rarity', case when g.kind = 'cosmetic' then (select c.rarity from public.cosmetic_items c where c.id = g.payload ->> 'item') end,
    'cosmetic', case when g.kind = 'cosmetic' then (select c.kind from public.cosmetic_items c where c.id = g.payload ->> 'item') end,
    'override', case when g.kind = 'override' then (
      select jsonb_build_object('game', o.game, 'rule', o.rule, 'plays', o.plays, 'status', o.status)
        from public.admin_overrides o where o.id = (g.payload ->> 'override')::uuid) end
  );
$$;
revoke all on function public._gift_json(public.player_gifts) from public, anon, authenticated;

create function public.admin_send_gift(p_request uuid, p_user uuid, p_kind text, p_payload jsonb, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := public._admin_player_begin(p_request, p_user);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_payload jsonb;
  v_amount integer;
  s public.seasons;
begin
  if exists (select 1 from public.player_gifts where id = p_request) or public._admin_request_done(p_request) then
    return jsonb_build_object('status', 'repeat');
  end if;
  if char_length(v_note) > 200 then
    raise exception 'Keep the message under 200 characters.' using errcode = '22023';
  end if;
  if p_kind = 'coins' then
    v_amount := case when jsonb_typeof(p_payload -> 'amount') = 'number' then (p_payload ->> 'amount')::numeric::integer end;
    if v_amount is null or v_amount not between 1 and 1000000 then
      raise exception 'Enter an amount between 1 and 1,000,000 coins.' using errcode = '22023';
    end if;
    v_payload := jsonb_build_object('amount', v_amount);
  elsif p_kind = 'premium' then
    s := public._admin_current_season();
    if s.id is null then
      raise exception 'No season is running right now.' using errcode = 'P0001', hint = 'season_closed';
    end if;
    if exists (select 1 from public.user_seasons where user_id = p_user and season_id = s.id and premium_at is not null)
       or exists (select 1 from public.player_gifts where user_id = p_user and kind = 'premium' and claimed_at is null and withdrawn_at is null) then
      return jsonb_build_object('status', 'unchanged');
    end if;
    v_payload := jsonb_build_object('season', s.id);
  elsif p_kind = 'cosmetic' then
    if not exists (select 1 from public.cosmetic_items where id = p_payload ->> 'item') then
      raise exception 'That item doesn''t exist.' using errcode = 'P0001', hint = 'item_unavailable';
    end if;
    if exists (select 1 from public.user_cosmetics where user_id = p_user and item_id = p_payload ->> 'item')
       or exists (select 1 from public.player_gifts where user_id = p_user and kind = 'cosmetic' and payload ->> 'item' = p_payload ->> 'item'
                    and claimed_at is null and withdrawn_at is null) then
      return jsonb_build_object('status', 'unchanged');
    end if;
    v_payload := jsonb_build_object('item', p_payload ->> 'item');
  elsif p_kind = 'booster' then
    v_amount := case when jsonb_typeof(p_payload -> 'charges') = 'number' then (p_payload ->> 'charges')::numeric::integer end;
    if v_amount is null or v_amount not between 1 and 10000 then
      raise exception 'Enter between 1 and 10,000 boosted openings.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.loot_boosters where id = p_payload ->> 'booster') then
      raise exception 'That booster doesn''t exist.' using errcode = 'P0001', hint = 'item_unavailable';
    end if;
    v_payload := jsonb_build_object('booster', p_payload ->> 'booster', 'charges', v_amount);
  else
    raise exception 'Choose coins, Premium, a cosmetic or boosted openings.' using errcode = '22023';
  end if;

  insert into public.player_gifts (id, user_id, created_by, kind, payload, note)
  values (p_request, p_user, v_actor, p_kind, v_payload, v_note);
  perform public._admin_log(v_actor, p_user, 'gift_send',
    jsonb_build_object('request', p_request, 'gift', p_request, 'kind', p_kind, 'note', v_note) || v_payload);
  return jsonb_build_object('status', 'done');
end;
$$;

-- Withdraws a gift nobody has claimed yet (an Inbox override is cancelled with it).
create function public.admin_withdraw_gift(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := public._require_admin();
  g public.player_gifts;
begin
  select * into g from public.player_gifts where id = p_id for update;
  if not found then
    raise exception 'That gift couldn''t be found.' using errcode = 'P0001', hint = 'gift_not_found';
  end if;
  if g.withdrawn_at is not null then
    return jsonb_build_object('status', 'unchanged');
  end if;
  if g.claimed_at is not null then
    raise exception 'They already claimed it.' using errcode = 'P0001', hint = 'gift_claimed';
  end if;
  update public.player_gifts set withdrawn_at = now() where id = p_id;
  if g.kind = 'override' then
    update public.admin_overrides set status = 'cancelled', resolved_at = now()
     where id = (g.payload ->> 'override')::uuid and status = 'gifted';
  end if;
  perform public._admin_log(v_actor, g.user_id, 'gift_withdraw', jsonb_build_object('gift', g.id, 'kind', g.kind) || g.payload);
  return jsonb_build_object('status', 'done');
end;
$$;

-- The player tools also list the gifts still waiting in the player's Inbox.
alter function public.admin_player_state(uuid) rename to _admin_player_state_core;
revoke all on function public._admin_player_state_core(uuid) from public, anon, authenticated;
create function public.admin_player_state(p_user uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select public._admin_player_state_core(p_user) || jsonb_build_object('gifts', coalesce((
    select jsonb_agg(public._gift_json(g) order by g.created_at)
      from public.player_gifts g where g.user_id = p_user and g.claimed_at is null and g.withdrawn_at is null
  ), '[]'::jsonb));
$$;

-- ---------------------------------------------------------------------------
-- 4. The Inbox (players)
-- ---------------------------------------------------------------------------
create function public.inbox_count()
returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.player_gifts
   where user_id = auth.uid() and claimed_at is null and withdrawn_at is null;
$$;

-- Waiting gifts, oldest first, and the last 12 claimed.
create function public.inbox_state()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'waiting', coalesce((
      select jsonb_agg(public._gift_json(g) order by g.created_at)
        from public.player_gifts g where g.user_id = auth.uid() and g.claimed_at is null and g.withdrawn_at is null
    ), '[]'::jsonb),
    'claimed', coalesce((
      select jsonb_agg(public._gift_json(x) order by x.claimed_at desc)
        from (select * from public.player_gifts g where g.user_id = auth.uid() and g.claimed_at is not null
               order by g.claimed_at desc limit 12) x
    ), '[]'::jsonb)
  );
$$;

-- Claims one gift and applies it. Claiming twice answers with the same gift.
create function public.claim_gift(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  g public.player_gifts;
  s public.seasons;
  v_extra jsonb := '{}'::jsonb;
  v_balance integer;
  v_had boolean;
begin
  if v_user is null then
    raise exception 'Sign in to claim gifts.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('admin-player:' || v_user::text, 0));
  select * into g from public.player_gifts where id = p_id and user_id = v_user for update;
  if not found then
    raise exception 'That gift couldn''t be found.' using errcode = 'P0001', hint = 'gift_not_found';
  end if;
  if g.withdrawn_at is not null then
    raise exception 'This gift was taken back.' using errcode = 'P0001', hint = 'gift_withdrawn';
  end if;
  if g.claimed_at is not null then
    return jsonb_build_object('status', 'repeat', 'gift', public._gift_json(g));
  end if;

  if g.kind = 'coins' then
    v_balance := public._admin_move_coins(v_user, (g.payload ->> 'amount')::integer, 'gift:' || g.id::text,
      jsonb_build_object('reason', coalesce(g.note, 'Gift'), 'gift', g.id));
    v_extra := jsonb_build_object('balance', v_balance);
  elsif g.kind = 'premium' then
    s := public._admin_current_season();
    if s.id is null then
      raise exception 'No season is running right now. Claim it once the next one starts.' using errcode = 'P0001', hint = 'season_closed';
    end if;
    perform public._season_lock(v_user);
    insert into public.user_seasons (user_id, season_id) values (v_user, s.id) on conflict (user_id, season_id) do nothing;
    update public.user_seasons
       set premium_at = now(), premium_source = 'admin', premium_paid = null, updated_at = now()
     where user_id = v_user and season_id = s.id and premium_at is null;
    v_extra := jsonb_build_object('already', not found, 'season', s.id);
  elsif g.kind = 'cosmetic' then
    insert into public.user_cosmetics (user_id, item_id) values (v_user, g.payload ->> 'item') on conflict do nothing;
    v_extra := jsonb_build_object('already', not found);
  elsif g.kind = 'booster' then
    insert into public.user_loot_boosters (user_id, booster_id) values (v_user, g.payload ->> 'booster') on conflict (user_id, booster_id) do nothing;
    update public.user_loot_boosters set quantity = quantity + (g.payload ->> 'charges')::integer, updated_at = now()
     where user_id = v_user and booster_id = g.payload ->> 'booster';
  else
    update public.admin_overrides set status = 'queued', expires_at = now() + interval '7 days'
     where id = (g.payload ->> 'override')::uuid and status = 'gifted';
    v_had := found;
    if not v_had then
      raise exception 'This gift was taken back.' using errcode = 'P0001', hint = 'gift_withdrawn';
    end if;
  end if;

  update public.player_gifts set claimed_at = now() where id = g.id returning * into g;
  return jsonb_build_object('status', 'done', 'gift', public._gift_json(g)) || v_extra;
end;
$$;

revoke all on function public.admin_send_gift(uuid, uuid, text, jsonb, text) from public, anon;
revoke all on function public.admin_withdraw_gift(uuid) from public, anon;
revoke all on function public.admin_player_state(uuid) from public, anon;
revoke all on function public.inbox_count() from public, anon;
revoke all on function public.inbox_state() from public, anon;
revoke all on function public.claim_gift(uuid) from public, anon;
grant execute on function public.admin_send_gift(uuid, uuid, text, jsonb, text) to authenticated;
grant execute on function public.admin_withdraw_gift(uuid) to authenticated;
grant execute on function public.admin_player_state(uuid) to authenticated;
grant execute on function public.inbox_count() to authenticated;
grant execute on function public.inbox_state() to authenticated;
grant execute on function public.claim_gift(uuid) to authenticated;

notify pgrst, 'reload schema';
