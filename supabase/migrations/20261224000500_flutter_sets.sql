-- Flutter: four landscapes, three flyers, four trails, three pillar skins and the Ink Scroll art style. The three
-- "worlds" that replaced every other cosmetic make way for sets: matching pieces that can also be bought and worn one
-- by one. Visual only.
insert into public.cosmetic_items (id, kind, game, category, price, rarity)
values
  ('flutter-moonlit-garden', 'game', 'flutter', 'scenery', 3680, 'epic'),
  ('flutter-haunted-manor', 'game', 'flutter', 'scenery', 3680, 'epic'),
  ('flutter-brass-city', 'game', 'flutter', 'scenery', 3840, 'epic'),
  ('flutter-dragon-peak', 'game', 'flutter', 'scenery', 3840, 'epic'),
  ('flutter-lantern-flower', 'game', 'flutter', 'obstacle', 2880, 'uncommon'),
  ('flutter-iron-gate', 'game', 'flutter', 'obstacle', 2720, 'uncommon'),
  ('flutter-shrine', 'game', 'flutter', 'obstacle', 2560, 'uncommon'),
  ('flutter-moth', 'game', 'flutter', 'character', 2880, 'uncommon'),
  ('flutter-clockwork-bird', 'game', 'flutter', 'character', 3200, 'uncommon'),
  ('flutter-paper-crane', 'game', 'flutter', 'character', 2720, 'uncommon'),
  ('flutter-fireflies', 'game', 'flutter', 'trail', 2240, 'uncommon'),
  ('flutter-wisps', 'game', 'flutter', 'trail', 2400, 'uncommon'),
  ('flutter-steam', 'game', 'flutter', 'trail', 2080, 'uncommon'),
  ('flutter-petals', 'game', 'flutter', 'trail', 2080, 'uncommon'),
  ('flutter-ink-scroll', 'game', 'flutter', 'style', 8000, 'legendary')
on conflict (id) do nothing;

-- Nobody owned one when this was written; a world somebody does own only stops being sold.
update public.cosmetic_items set available = false
 where id in ('flutter-world-moonlit-garden', 'flutter-world-coral-reef', 'flutter-world-ink-scroll');
delete from public.cosmetic_items c
 where c.id in ('flutter-world-moonlit-garden', 'flutter-world-coral-reef', 'flutter-world-ink-scroll')
   and not exists (select 1 from public.user_cosmetics u where u.item_id = c.id);

-- ---------------------------------------------------------------------------
-- Sets
-- ---------------------------------------------------------------------------
create table public.cosmetic_sets (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{0,47}$'),
  game text not null,
  created_at timestamptz not null default now()
);
create table public.cosmetic_set_items (
  set_id text not null references public.cosmetic_sets (id) on delete cascade,
  item_id text not null references public.cosmetic_items (id) on delete cascade,
  primary key (set_id, item_id)
);
create index cosmetic_set_items_item on public.cosmetic_set_items (item_id);

alter table public.cosmetic_sets enable row level security;
alter table public.cosmetic_set_items enable row level security;
create policy read_sets on public.cosmetic_sets for select to authenticated using (true);
create policy read_set_items on public.cosmetic_set_items for select to authenticated using (true);
revoke all on public.cosmetic_sets, public.cosmetic_set_items from public, anon, authenticated;
grant select on public.cosmetic_sets, public.cosmetic_set_items to authenticated;
grant all on public.cosmetic_sets, public.cosmetic_set_items to service_role;

insert into public.cosmetic_sets (id, game) values
  ('flutter-set-moonlit-garden', 'flutter'),
  ('flutter-set-deep-reef', 'flutter'),
  ('flutter-set-haunted-manor', 'flutter'),
  ('flutter-set-clockwork-city', 'flutter'),
  ('flutter-set-sakura-festival', 'flutter'),
  ('flutter-set-dragon-peak', 'flutter');
insert into public.cosmetic_set_items (set_id, item_id) values
  ('flutter-set-moonlit-garden', 'flutter-moonlit-garden'),
  ('flutter-set-moonlit-garden', 'flutter-lantern-flower'),
  ('flutter-set-moonlit-garden', 'flutter-moth'),
  ('flutter-set-moonlit-garden', 'flutter-fireflies'),
  ('flutter-set-deep-reef', 'flutter-reef'),
  ('flutter-set-deep-reef', 'flutter-coral'),
  ('flutter-set-deep-reef', 'flutter-fish'),
  ('flutter-set-deep-reef', 'flutter-bubbles'),
  ('flutter-set-haunted-manor', 'flutter-haunted-manor'),
  ('flutter-set-haunted-manor', 'flutter-iron-gate'),
  ('flutter-set-haunted-manor', 'flutter-bat'),
  ('flutter-set-haunted-manor', 'flutter-wisps'),
  ('flutter-set-clockwork-city', 'flutter-brass-city'),
  ('flutter-set-clockwork-city', 'flutter-clockwork'),
  ('flutter-set-clockwork-city', 'flutter-clockwork-bird'),
  ('flutter-set-clockwork-city', 'flutter-steam'),
  ('flutter-set-sakura-festival', 'flutter-blossom'),
  ('flutter-set-sakura-festival', 'flutter-shrine'),
  ('flutter-set-sakura-festival', 'flutter-paper-crane'),
  ('flutter-set-sakura-festival', 'flutter-petals'),
  ('flutter-set-dragon-peak', 'flutter-dragon-peak'),
  ('flutter-set-dragon-peak', 'flutter-magma'),
  ('flutter-set-dragon-peak', 'flutter-dragon'),
  ('flutter-set-dragon-peak', 'flutter-comet');

-- Buys the pieces of a set that are still missing, in one transaction. Two or more cost 20% less each (rounded down per
-- piece, as in `setPrice` in src/lib/game-cosmetics.ts); a single missing piece costs its normal price.
create function public.purchase_cosmetic_set(p_set text, p_expected_price integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  piece record;
  v_balance integer;
  v_missing integer;
  v_total integer;
  v_price integer;
  v_tx bigint;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cosmetic_sets where id = p_set) then
    raise exception 'That set isn''t available.' using errcode = 'P0001', hint = 'item_unavailable';
  end if;

  -- The locked wallet keeps two purchases of one account apart.
  insert into public.coin_wallets (user_id) values (v_user) on conflict (user_id) do nothing;
  select balance into v_balance from public.coin_wallets where user_id = v_user for update;

  -- The prices stay as read here until the end.
  perform 1
     from public.cosmetic_items c
     join public.cosmetic_set_items s on s.item_id = c.id
    where s.set_id = p_set
    order by c.id
      for share of c;
  if exists (
    select 1
      from public.cosmetic_set_items s
      join public.cosmetic_items c on c.id = s.item_id
     where s.set_id = p_set and not c.available
       and not exists (select 1 from public.user_cosmetics u where u.user_id = v_user and u.item_id = c.id)
  ) then
    raise exception 'A piece of that set isn''t available.' using errcode = 'P0001', hint = 'item_unavailable';
  end if;

  select count(*), coalesce(sum(case when m.pieces > 1 then m.price * 4 / 5 else m.price end), 0)
    into v_missing, v_total
    from (
      select c.price, count(*) over () as pieces
        from public.cosmetic_set_items s
        join public.cosmetic_items c on c.id = s.item_id
       where s.set_id = p_set
         and not exists (select 1 from public.user_cosmetics u where u.user_id = v_user and u.item_id = c.id)
    ) m;
  if v_missing = 0 then
    return jsonb_build_object('status', 'owned', 'balance', v_balance, 'price', 0);
  end if;
  if p_expected_price is distinct from v_total then
    raise exception 'The price changed. Check the new price and try again.' using errcode = 'P0001', hint = 'price_changed';
  end if;
  if v_balance < v_total then
    raise exception 'Not enough coins for that set yet.' using errcode = 'P0001', hint = 'insufficient_funds';
  end if;

  for piece in
    select c.id, c.price
      from public.cosmetic_set_items s
      join public.cosmetic_items c on c.id = s.item_id
     where s.set_id = p_set
       and not exists (select 1 from public.user_cosmetics u where u.user_id = v_user and u.item_id = c.id)
     order by c.id
  loop
    v_price := case when v_missing > 1 then piece.price * 4 / 5 else piece.price end;
    update public.coin_wallets
       set balance = balance - v_price, spent = spent + v_price, updated_at = now()
     where user_id = v_user
    returning balance into v_balance;
    insert into public.coin_transactions (user_id, amount, balance_after, kind, reference, details)
    values (v_user, -v_price, v_balance, 'purchase', 'item:' || piece.id, jsonb_build_object('item', piece.id, 'price', v_price, 'set', p_set))
    returning id into v_tx;
    insert into public.user_cosmetics (user_id, item_id, transaction_id) values (v_user, piece.id, v_tx);
  end loop;

  return jsonb_build_object('status', 'purchased', 'balance', v_balance, 'price', v_total);
end;
$$;
revoke all on function public.purchase_cosmetic_set(text, integer) from public, anon;
grant execute on function public.purchase_cosmetic_set(text, integer) to authenticated;

-- Puts on every piece of a set at once; `set_game_cosmetic` checks that each one is owned.
create function public.equip_cosmetic_set(p_set text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  piece record;
  v_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  for piece in
    select c.id, c.game, c.category
      from public.cosmetic_set_items s
      join public.cosmetic_items c on c.id = s.item_id
     where s.set_id = p_set
     order by c.id
  loop
    perform public.set_game_cosmetic(piece.game, piece.category, piece.id);
    v_count := v_count + 1;
  end loop;
  if v_count = 0 then
    raise exception 'That set isn''t available.' using errcode = 'P0001', hint = 'item_unavailable';
  end if;
  return jsonb_build_object('set', p_set, 'pieces', v_count);
end;
$$;
revoke all on function public.equip_cosmetic_set(text) from public, anon;
grant execute on function public.equip_cosmetic_set(text) to authenticated;
