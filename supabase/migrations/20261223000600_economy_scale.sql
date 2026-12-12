-- Economy rescale: minigames pay about 50x more coins, and the shop, the game shops and cases cost 4x more.
--
-- Run coins = flat_coins + floor(score / points_per_coin), capped at max_coins: dividing points_per_coin by 50
-- and multiplying the flat part and the cap by 50 scales every payout by 50. The rolling 24-hour reward room
-- (used only by minigame runs and Sudoku) grows with it, from 600 to 30,000, so the boost isn't swallowed.
-- Cosmetic prices (profile shop and every game's shop) and case prices go up 4x. Boosters keep their prices.

update public.arcade_reward_rules
   set points_per_coin = points_per_coin / 50,
       flat_coins = flat_coins * 50,
       max_coins = max_coins * 50;

create or replace function public._coin_room(p_user uuid)
returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, 30000 - coalesce(sum(amount), 0))::integer
    from public.coin_transactions
   where user_id = p_user and kind = 'reward' and created_at > now() - interval '24 hours';
$$;
revoke all on function public._coin_room(uuid) from public, anon, authenticated;

update public.cosmetic_items set price = price * 4 where source = 'shop' and price > 0;
update public.loot_cases set price = price * 4;
