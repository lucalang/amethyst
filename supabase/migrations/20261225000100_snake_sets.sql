-- Snake: seven sets, three eating effects and two art styles. Visual only.
insert into public.cosmetic_items (id, kind, game, category, price, rarity)
values
  ('snake-snow-puff', 'game', 'snake', 'effect', 2400, 'uncommon'),
  ('snake-leaf-swirl', 'game', 'snake', 'effect', 2400, 'uncommon'),
  ('snake-ember-burst', 'game', 'snake', 'effect', 2880, 'uncommon'),
  ('snake-bold', 'game', 'snake', 'style', 4800, 'epic'),
  ('snake-storybook', 'game', 'snake', 'style', 6400, 'legendary')
on conflict (id) do nothing;

insert into public.cosmetic_sets (id, game) values
  ('snake-set-candy-shop', 'snake'),
  ('snake-set-rock-pool', 'snake'),
  ('snake-set-harvest', 'snake'),
  ('snake-set-winter-peak', 'snake'),
  ('snake-set-tea-garden', 'snake'),
  ('snake-set-volcano', 'snake'),
  ('snake-set-starlit-desert', 'snake')
on conflict (id) do nothing;
insert into public.cosmetic_set_items (set_id, item_id) values
  ('snake-set-candy-shop', 'snake-candy-land'),
  ('snake-set-candy-shop', 'snake-peppermint'),
  ('snake-set-candy-shop', 'snake-confetti'),
  ('snake-set-rock-pool', 'snake-tide-pool'),
  ('snake-set-rock-pool', 'snake-coral-bands'),
  ('snake-set-rock-pool', 'snake-bubbles'),
  ('snake-set-harvest', 'snake-autumn-orchard'),
  ('snake-set-harvest', 'snake-tiger'),
  ('snake-set-harvest', 'snake-leaf-swirl'),
  ('snake-set-winter-peak', 'snake-snowfield'),
  ('snake-set-winter-peak', 'snake-snow-leopard'),
  ('snake-set-winter-peak', 'snake-snow-puff'),
  ('snake-set-tea-garden', 'snake-zen-garden'),
  ('snake-set-tea-garden', 'snake-diamondback'),
  ('snake-set-tea-garden', 'snake-petals'),
  ('snake-set-volcano', 'snake-lava-rock'),
  ('snake-set-volcano', 'snake-milk-snake'),
  ('snake-set-volcano', 'snake-ember-burst'),
  ('snake-set-starlit-desert', 'snake-desert-night'),
  ('snake-set-starlit-desert', 'snake-galaxy'),
  ('snake-set-starlit-desert', 'snake-stardust')
on conflict do nothing;
