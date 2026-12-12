-- Prices, second pass: cases go back to their old prices, and shop cosmetics (the profile shop and every game's
-- shop) go up another 4x, so 16x what they cost before 20261223000600.

update public.loot_cases set price = price / 4;
update public.cosmetic_items set price = price * 4 where source = 'shop' and price > 0;
