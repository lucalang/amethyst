-- Season 2: Deep Current. Fifty tiers, an ocean-themed reward set that reuses nothing,
-- and quests for the eight games Season 1 didn't cover.
--
-- Season 1 ends where Season 2 begins (2026-12-09 00:00 UTC). Its reached tiers and finished
-- quests stay claimable from the Season Pass page; its Premium holders get Season 2 Premium free.

-- Season rewards are their own source: never sold, never in the shop.
alter table public.cosmetic_items drop constraint cosmetic_items_source_check;
alter table public.cosmetic_items add constraint cosmetic_items_source_check
  check (source in ('shop', 'vault', 'achievement', 'case', 'tournament', 'season'));

insert into public.cosmetic_items (id, kind, price, available, game, category, secret, source, rarity) values
  -- Free track
  ('title-tide-runner',          'title',             0, false, null,      null,    false, 'season', 'uncommon'),
  ('banner-shallows',            'profile_banner',    0, false, null,      null,    false, 'season', 'uncommon'),
  ('badge-anchor',               'badge',             0, false, null,      null,    false, 'season', 'uncommon'),
  ('bubble-ring',                'avatar_decoration', 0, false, null,      null,    false, 'season', 'uncommon'),
  ('profile-frame-shell',        'profile_frame',     0, false, null,      null,    false, 'season', 'epic'),
  ('title-deep-diver',           'title',             0, false, null,      null,    false, 'season', 'epic'),
  ('banner-kelp-forest',         'profile_banner',    0, false, null,      null,    false, 'season', 'epic'),
  ('badge-compass-rose',         'badge',             0, false, null,      null,    false, 'season', 'epic'),
  ('profile-frame-wave',         'profile_frame',     0, false, null,      null,    false, 'season', 'epic'),
  ('tidepool-glass',             'frame',             0, false, null,      null,    false, 'season', 'legendary'),
  -- Premium track, tiers 1-12
  ('title-lighthouse-keeper',    'title',             0, false, null,      null,    false, 'season', 'uncommon'),
  ('banner-coral-reef',          'profile_banner',    0, false, null,      null,    false, 'season', 'uncommon'),
  ('badge-lighthouse',           'badge',             0, false, null,      null,    false, 'season', 'uncommon'),
  ('queens-ukiyo-e',             'game',              0, false, 'queens',  'style', false, 'season', 'epic'),
  ('kelp-crown',                 'avatar_decoration', 0, false, null,      null,    false, 'season', 'uncommon'),
  ('title-pearl-hunter',         'title',             0, false, null,      null,    false, 'season', 'uncommon'),
  ('profile-frame-anchor',       'profile_frame',     0, false, null,      null,    false, 'season', 'uncommon'),
  ('banner-pearl-diver',         'profile_banner',    0, false, null,      null,    false, 'season', 'uncommon'),
  ('badge-nautilus',             'badge',             0, false, null,      null,    false, 'season', 'uncommon'),
  ('mariners-rope',              'frame',             0, false, null,      null,    false, 'season', 'epic'),
  ('title-stormchaser',          'title',             0, false, null,      null,    false, 'season', 'uncommon'),
  ('tango-ukiyo-e',              'game',              0, false, 'tango',   'style', false, 'season', 'epic'),
  -- Tiers 13-28
  ('banner-storm-front',         'profile_banner',    0, false, null,      null,    false, 'season', 'epic'),
  ('coral-wreath',               'avatar_decoration', 0, false, null,      null,    false, 'season', 'epic'),
  ('profile-frame-coral',        'profile_frame',     0, false, null,      null,    false, 'season', 'epic'),
  ('badge-pearl',                'badge',             0, false, null,      null,    false, 'season', 'epic'),
  ('title-wavebreaker',          'title',             0, false, null,      null,    false, 'season', 'epic'),
  ('banner-lighthouse',          'profile_banner',    0, false, null,      null,    false, 'season', 'epic'),
  ('patches-ukiyo-e',            'game',              0, false, 'patches', 'style', false, 'season', 'epic'),
  ('kelp-drift',                 'frame',             0, false, null,      null,    false, 'season', 'epic'),
  ('pearl-strand',               'avatar_decoration', 0, false, null,      null,    false, 'season', 'epic'),
  ('title-reef-warden',          'title',             0, false, null,      null,    false, 'season', 'epic'),
  ('profile-frame-compass',      'profile_frame',     0, false, null,      null,    false, 'season', 'epic'),
  ('badge-jellyfish',            'badge',             0, false, null,      null,    false, 'season', 'epic'),
  ('coral-crown',                'frame',             0, false, null,      null,    false, 'season', 'epic'),
  ('banner-sunken-gold',         'profile_banner',    0, false, null,      null,    false, 'season', 'epic'),
  ('title-tide-cartographer',    'title',             0, false, null,      null,    false, 'season', 'epic'),
  ('ship-wheel',                 'avatar_decoration', 0, false, null,      null,    false, 'season', 'epic'),
  -- Tiers 29-44
  ('zip-ukiyo-e',                'game',              0, false, 'zip',     'style', false, 'season', 'legendary'),
  ('porthole-brass',             'frame',             0, false, null,      null,    false, 'season', 'legendary'),
  ('profile-frame-porthole',     'profile_frame',     0, false, null,      null,    false, 'season', 'legendary'),
  ('title-siren-song',           'title',             0, false, null,      null,    false, 'season', 'legendary'),
  ('banner-midnight-zone',       'profile_banner',    0, false, null,      null,    false, 'season', 'legendary'),
  ('jellyfish-halo',             'avatar_decoration', 0, false, null,      null,    false, 'season', 'legendary'),
  ('pearl-nacre',                'frame',             0, false, null,      null,    false, 'season', 'legendary'),
  ('badge-trident',              'badge',             0, false, null,      null,    false, 'season', 'legendary'),
  ('title-abyss-walker',         'title',             0, false, null,      null,    false, 'season', 'legendary'),
  ('profile-frame-trident',      'profile_frame',     0, false, null,      null,    false, 'season', 'legendary'),
  ('banner-tidecaller',          'profile_banner',    0, false, null,      null,    false, 'season', 'legendary'),
  ('abyssal-lure',               'frame',             0, false, null,      null,    false, 'season', 'legendary'),
  ('compass-dial',               'avatar_decoration', 0, false, null,      null,    false, 'season', 'legendary'),
  ('title-kraken-tamer',         'title',             0, false, null,      null,    false, 'season', 'legendary'),
  ('badge-kraken',               'badge',             0, false, null,      null,    false, 'season', 'legendary'),
  ('profile-frame-kraken',       'profile_frame',     0, false, null,      null,    false, 'season', 'legendary'),
  -- Tiers 45-50
  ('banner-abyssal',             'profile_banner',    0, false, null,      null,    false, 'season', 'mythic'),
  ('title-admiral-of-the-deep',  'title',             0, false, null,      null,    false, 'season', 'mythic'),
  ('kraken-grasp',               'avatar_decoration', 0, false, null,      null,    false, 'season', 'mythic'),
  ('title-leviathan',            'title',             0, false, null,      null,    false, 'season', 'mythic'),
  ('title-current-sovereign',    'title',             0, false, null,      null,    false, 'season', 'mythic'),
  ('leviathan',                  'frame',             0, false, null,      null,    false, 'season', 'mythic');

-- Quests may now name every run-eligible game.
alter table public.season_quests drop constraint season_quests_game_check;
alter table public.season_quests add constraint season_quests_game_check
  check (game is null or game in ('2048', 'flutter', 'snake', 'sudoku', 'fruit-slice', 'stacker',
    'zip', 'patches', 'tango', 'queens', 'sumbreak', 'gem-chase', 'space-blaster', 'paper-trails'));

-- Season 1 ends now. Its quest periods are clipped to the end (progress freezes there), and
-- daily quests handed out for today belong to Season 2, so Season 1's copies go.
update public.seasons set ends_at = '2026-12-09 00:00+00' where id = 'season-1';
delete from public.user_quests
 where season_id = 'season-1' and period_start >= '2026-12-09 00:00+00' and claimed_at is null;
update public.user_quests set period_end = '2026-12-09 00:00+00'
 where season_id = 'season-1' and period_end > '2026-12-09 00:00+00';

insert into public.seasons (id, starts_at, ends_at, xp_per_tier, premium_price, skip_price, daily_quests, weekly_quests)
values ('season-2', '2026-12-09 00:00+00', '2027-02-22 00:00+00', 1500, 4000, 150, 4, 4);

-- Free track: an item every fifth tier, 50 Coins on the rest.
insert into public.season_tiers (season_id, tier, track, item_id, coins)
select 'season-2', t, 'free', null, 50 from generate_series(1, 50) t where t % 5 <> 0;

insert into public.season_tiers (season_id, tier, track, item_id, coins) values
  ('season-2', 5,  'free', 'title-tide-runner',   0),
  ('season-2', 10, 'free', 'banner-shallows',     0),
  ('season-2', 15, 'free', 'badge-anchor',        0),
  ('season-2', 20, 'free', 'bubble-ring',         0),
  ('season-2', 25, 'free', 'profile-frame-shell', 0),
  ('season-2', 30, 'free', 'title-deep-diver',    0),
  ('season-2', 35, 'free', 'banner-kelp-forest',  0),
  ('season-2', 40, 'free', 'badge-compass-rose',  0),
  ('season-2', 45, 'free', 'profile-frame-wave',  0),
  ('season-2', 50, 'free', 'tidepool-glass',      0);

insert into public.season_tiers (season_id, tier, track, item_id, coins)
select 'season-2', p.tier::integer, 'premium', p.item, 0
  from unnest(array[
    'title-lighthouse-keeper', 'banner-coral-reef', 'badge-lighthouse', 'queens-ukiyo-e', 'kelp-crown',
    'title-pearl-hunter', 'profile-frame-anchor', 'banner-pearl-diver', 'badge-nautilus', 'mariners-rope',
    'title-stormchaser', 'tango-ukiyo-e', 'banner-storm-front', 'coral-wreath', 'profile-frame-coral',
    'badge-pearl', 'title-wavebreaker', 'banner-lighthouse', 'patches-ukiyo-e', 'kelp-drift',
    'pearl-strand', 'title-reef-warden', 'profile-frame-compass', 'badge-jellyfish', 'coral-crown',
    'banner-sunken-gold', 'title-tide-cartographer', 'ship-wheel', 'zip-ukiyo-e', 'porthole-brass',
    'profile-frame-porthole', 'title-siren-song', 'banner-midnight-zone', 'jellyfish-halo', 'pearl-nacre',
    'badge-trident', 'title-abyss-walker', 'profile-frame-trident', 'banner-tidecaller', 'abyssal-lure',
    'compass-dial', 'title-kraken-tamer', 'badge-kraken', 'profile-frame-kraken', 'banner-abyssal',
    'title-admiral-of-the-deep', 'kraken-grasp', 'title-leviathan', 'title-current-sovereign', 'leviathan'
  ]) with ordinality as p(item, tier);

-- New quests. Daily and weekly ones join the shared pool (every season from now on).
-- Score thresholds sit near the 45-day median (daily) and upper quartile (weekly).
insert into public.season_quests (id, cadence, season_id, kind, game, target, threshold, xp, coins) values
  ('daily-zip-1',              'daily',  null,       'runs',  'zip',           1,   null,  250,  50),
  ('daily-patches-1',          'daily',  null,       'runs',  'patches',       1,   null,  250,  50),
  ('daily-tango-1',            'daily',  null,       'runs',  'tango',         1,   null,  250,  50),
  ('daily-queens-1',           'daily',  null,       'runs',  'queens',        1,   null,  250,  50),
  ('daily-sumbreak-1',         'daily',  null,       'runs',  'sumbreak',      1,   null,  200,  40),
  ('daily-gem-chase',          'daily',  null,       'score', 'gem-chase',     1,   2500,  250,  55),
  ('daily-space-blaster',      'daily',  null,       'score', 'space-blaster', 1,   8000,  250,  55),
  ('daily-paper-trails',       'daily',  null,       'score', 'paper-trails',  1,   400,   250,  55),
  ('daily-games-3',            'daily',  null,       'games', null,            3,   null,  300,  60),
  ('daily-runs-10',            'daily',  null,       'runs',  null,            10,  null,  350,  70),
  ('weekly-zip-5',             'weekly', null,       'runs',  'zip',           5,   null,  1000, 225),
  ('weekly-patches-5',         'weekly', null,       'runs',  'patches',       5,   null,  1000, 225),
  ('weekly-tango-5',           'weekly', null,       'runs',  'tango',         5,   null,  1000, 225),
  ('weekly-queens-5',          'weekly', null,       'runs',  'queens',        5,   null,  1000, 225),
  ('weekly-sumbreak-5',        'weekly', null,       'runs',  'sumbreak',      5,   null,  900,  200),
  ('weekly-gem-chase',         'weekly', null,       'score', 'gem-chase',     1,   6000,  1000, 225),
  ('weekly-space-blaster',     'weekly', null,       'score', 'space-blaster', 1,   20000, 1000, 225),
  ('weekly-paper-trails',      'weekly', null,       'score', 'paper-trails',  1,   1800,  1000, 225),
  ('weekly-games-7',           'weekly', null,       'games', null,            7,   null,  1200, 250),
  ('weekly-days-6',            'weekly', null,       'days',  null,            6,   null,  1200, 250),
  -- Season 2 only
  ('s2-runs-250',              'season', 'season-2', 'runs',  null,            250, null,  5000, 750),
  ('s2-days-45',               'season', 'season-2', 'days',  null,            45,  null,  5000, 750),
  ('s2-games-12',              'season', 'season-2', 'games', null,            12,  null,  3500, 600),
  ('s2-zip-30',                'season', 'season-2', 'runs',  'zip',           30,  null,  3000, 500),
  ('s2-queens-30',             'season', 'season-2', 'runs',  'queens',        30,  null,  3000, 500),
  ('s2-tango-30',              'season', 'season-2', 'runs',  'tango',         30,  null,  3000, 500),
  ('s2-patches-30',            'season', 'season-2', 'runs',  'patches',       30,  null,  3000, 500),
  ('s2-snake-50',              'season', 'season-2', 'score', 'snake',         1,   50,    3000, 600),
  ('s2-2048-16000',            'season', 'season-2', 'score', '2048',          1,   16000, 3500, 650),
  ('s2-space-blaster-40000',   'season', 'season-2', 'score', 'space-blaster', 1,   40000, 3000, 600);

-- Season 1 was cut short, so everyone who bought its Premium Pass gets Season 2's free.
insert into public.user_seasons (user_id, season_id, premium_at, premium_source)
select user_id, 'season-2', now(), 'admin'
  from public.user_seasons
 where season_id = 'season-1' and premium_at is not null
on conflict (user_id, season_id) do update
  set premium_at = excluded.premium_at, premium_source = 'admin', updated_at = now()
  where public.user_seasons.premium_at is null;
