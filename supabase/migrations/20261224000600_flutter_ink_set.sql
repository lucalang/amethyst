-- Flutter: a seventh set, Ink Mountains, with a landscape, pillars, a flyer and a trail of its own. Visual only.
insert into public.cosmetic_items (id, kind, game, category, price, rarity)
values
  ('flutter-ink-peaks', 'game', 'flutter', 'scenery', 3840, 'epic'),
  ('flutter-ink-bamboo', 'game', 'flutter', 'obstacle', 2880, 'uncommon'),
  ('flutter-ink-crane', 'game', 'flutter', 'character', 3040, 'uncommon'),
  ('flutter-brushstroke', 'game', 'flutter', 'trail', 2400, 'uncommon')
on conflict (id) do nothing;

insert into public.cosmetic_sets (id, game) values ('flutter-set-ink-mountains', 'flutter') on conflict (id) do nothing;
insert into public.cosmetic_set_items (set_id, item_id) values
  ('flutter-set-ink-mountains', 'flutter-ink-peaks'),
  ('flutter-set-ink-mountains', 'flutter-ink-bamboo'),
  ('flutter-set-ink-mountains', 'flutter-ink-crane'),
  ('flutter-set-ink-mountains', 'flutter-brushstroke')
on conflict do nothing;
