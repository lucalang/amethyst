-- Two flyers and two art styles for Flutter. Visual only; rarity is named here because the default rule still expects
-- the prices from before the economy was scaled.
insert into public.cosmetic_items (id, kind, game, category, price, rarity)
values
  ('flutter-swallow', 'game', 'flutter', 'character', 3040, 'uncommon'),
  ('flutter-firebird', 'game', 'flutter', 'character', 4160, 'epic'),
  ('flutter-poster', 'game', 'flutter', 'style', 6400, 'legendary'),
  ('flutter-cartoon', 'game', 'flutter', 'style', 7200, 'legendary')
on conflict (id) do nothing;
