-- Fruit Slice: the Cut Paper art style and seven sets. Visual only.
insert into public.cosmetic_items (id, kind, game, category, price, rarity)
values ('fruit-paper', 'game', 'fruit-slice', 'style', 7200, 'legendary')
on conflict (id) do nothing;

insert into public.cosmetic_sets (id, game) values
  ('fruit-set-picnic-day', 'fruit-slice'),
  ('fruit-set-sword-school', 'fruit-slice'),
  ('fruit-set-beach-bar', 'fruit-slice'),
  ('fruit-set-lantern-street', 'fruit-slice'),
  ('fruit-set-soda-fountain', 'fruit-slice'),
  ('fruit-set-glasshouse', 'fruit-slice'),
  ('fruit-set-deep-space', 'fruit-slice')
on conflict (id) do nothing;
insert into public.cosmetic_set_items (set_id, item_id) values
  ('fruit-set-picnic-day', 'fruit-rainbow'),
  ('fruit-set-picnic-day', 'fruit-plush'),
  ('fruit-set-picnic-day', 'fruit-picnic'),
  ('fruit-set-picnic-day', 'fruit-seeds'),
  ('fruit-set-sword-school', 'fruit-katana'),
  ('fruit-set-sword-school', 'fruit-polka'),
  ('fruit-set-sword-school', 'fruit-bamboo'),
  ('fruit-set-sword-school', 'fruit-ink'),
  ('fruit-set-beach-bar', 'fruit-frost'),
  ('fruit-set-beach-bar', 'fruit-frosted'),
  ('fruit-set-beach-bar', 'fruit-beach'),
  ('fruit-set-beach-bar', 'fruit-petals'),
  ('fruit-set-lantern-street', 'fruit-flame'),
  ('fruit-set-lantern-street', 'fruit-glossy'),
  ('fruit-set-lantern-street', 'fruit-night-market'),
  ('fruit-set-lantern-street', 'fruit-bubbles'),
  ('fruit-set-soda-fountain', 'fruit-laser'),
  ('fruit-set-soda-fountain', 'fruit-disco'),
  ('fruit-set-soda-fountain', 'fruit-diner'),
  ('fruit-set-soda-fountain', 'fruit-smoothie'),
  ('fruit-set-glasshouse', 'fruit-vine'),
  ('fruit-set-glasshouse', 'fruit-stained-glass'),
  ('fruit-set-glasshouse', 'fruit-greenhouse'),
  ('fruit-set-glasshouse', 'fruit-fireworks'),
  ('fruit-set-deep-space', 'fruit-starlight'),
  ('fruit-set-deep-space', 'fruit-cosmic'),
  ('fruit-set-deep-space', 'fruit-space'),
  ('fruit-set-deep-space', 'fruit-stars')
on conflict do nothing;
