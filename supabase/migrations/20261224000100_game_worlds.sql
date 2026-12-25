-- Worlds: a new shop slot for Flutter, Tower Stacker, Gem Chase and Space Blaster (whole places instead of a way of
-- drawing), plus the Art Deco style for Gem Chase. Visual only; rarity follows price.
insert into public.cosmetic_items (id, kind, game, category, price)
select v.id, 'game', v.game, v.category, v.price
from (values
  ('flutter-world-moonlit-garden', 'flutter', 'world', 9600),
  ('flutter-world-coral-reef', 'flutter', 'world', 10400),
  ('flutter-world-ink-scroll', 'flutter', 'world', 11200),
  ('stacker-world-old-library', 'stacker', 'world', 9600),
  ('stacker-world-clockwork', 'stacker', 'world', 10400),
  ('stacker-world-high-rise', 'stacker', 'world', 11200),
  ('gem-chase-world-torchlit-tomb', 'gem-chase', 'world', 9600),
  ('gem-chase-world-crystal-mine', 'gem-chase', 'world', 10400),
  ('space-blaster-world-star-atlas', 'space-blaster', 'world', 9600),
  ('space-blaster-world-deep-dive', 'space-blaster', 'world', 10400),
  ('space-blaster-world-sky-ace', 'space-blaster', 'world', 11200),
  ('gem-chase-art-deco', 'gem-chase', 'style', 8800)
) as v(id, game, category, price)
on conflict (id) do nothing;
