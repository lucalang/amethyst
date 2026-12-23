-- Two more rendered artwork frames sold in the Arcade shop (ids match SHOP_FRAME_IDS in src/lib/frames.ts).
insert into public.cosmetic_items (id, kind, price, rarity) values
  ('soul-reaper', 'frame', 10400, 'mythic'),
  ('the-almighty', 'frame', 10400, 'mythic')
on conflict (id) do nothing;
