-- 2048 has a new standard look. Its first look stays as the "Classic" art style: every account that exists today
-- owns it for free, later ones can buy it. Visual only. Rarity is named here: the default rule still expects the
-- prices from before the economy was scaled.
insert into public.cosmetic_items (id, kind, game, category, price, rarity)
values ('g2048-classic', 'game', '2048', 'style', 2400, 'uncommon')
on conflict (id) do nothing;

insert into public.user_cosmetics (user_id, item_id)
select u.id, 'g2048-classic' from public.users u
on conflict do nothing;
