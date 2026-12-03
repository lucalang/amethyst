-- The Atelier Case: a frames-only case. Its pool holds ten case-only artwork frames and nothing else,
-- so every pull is an artwork frame. Opening, ownership, equipping and duplicate refunds use the
-- existing case machinery unchanged.

insert into public.cosmetic_items (id, kind, price, available, source, secret, rarity) values
  ('walnut-bead', 'frame', 0, false, 'case', false, 'common'),
  ('pewter-flute', 'frame', 0, false, 'case', false, 'common'),
  ('bronze-laurel', 'frame', 0, false, 'case', false, 'uncommon'),
  ('silver-guilloche', 'frame', 0, false, 'case', false, 'uncommon'),
  ('acanthus-gilt', 'frame', 0, false, 'case', false, 'epic'),
  ('ebony-inlay', 'frame', 0, false, 'case', false, 'epic'),
  ('verdigris-ribbon', 'frame', 0, false, 'case', false, 'legendary'),
  ('ivory-rocaille', 'frame', 0, false, 'case', false, 'mythic'),
  ('damascene-steel', 'frame', 0, false, 'case', false, 'secret'),
  ('grand-salon', 'frame', 0, false, 'case', false, 'prismatic')
on conflict (id) do nothing;

insert into public.loot_cases (id, price, available, position) values
  ('atelier', 200, true, 3)
on conflict (id) do nothing;

-- Release Case weights for the rarities the case has items in (Common to Prismatic).
insert into public.loot_case_rarities (case_id, rarity, weight)
select 'atelier', r.rarity, r.weight
  from public.loot_case_rarities r
 where r.case_id = 'release'
   and r.rarity in ('common', 'uncommon', 'epic', 'legendary', 'mythic', 'secret', 'prismatic')
on conflict do nothing;

insert into public.loot_case_items (case_id, item_id) values
  ('atelier', 'walnut-bead'), ('atelier', 'pewter-flute'),
  ('atelier', 'bronze-laurel'), ('atelier', 'silver-guilloche'),
  ('atelier', 'acanthus-gilt'), ('atelier', 'ebony-inlay'),
  ('atelier', 'verdigris-ribbon'), ('atelier', 'ivory-rocaille'),
  ('atelier', 'damascene-steel'), ('atelier', 'grand-salon')
on conflict do nothing;

-- Guard: the Atelier pool may only ever hold artwork frames.
do $$
begin
  if exists (
    select 1 from public.loot_case_items i join public.cosmetic_items c on c.id = i.item_id
     where i.case_id = 'atelier' and c.kind <> 'frame'
  ) then
    raise exception 'The Atelier Case may only contain artwork frames.';
  end if;
end $$;
