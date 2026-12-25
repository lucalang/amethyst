-- Two tile sets and two boards for 2048. Visual only; rarity is named here because the default rule still expects the
-- prices from before the economy was scaled.
insert into public.cosmetic_items (id, kind, game, category, price, rarity)
values
  ('g2048-ceramic', 'game', '2048', 'tiles', 3520, 'epic'),
  ('g2048-precious', 'game', '2048', 'tiles', 4000, 'epic'),
  ('g2048-velvet-tray', 'game', '2048', 'board', 3200, 'uncommon'),
  ('g2048-walnut-tray', 'game', '2048', 'board', 3200, 'uncommon')
on conflict (id) do nothing;
