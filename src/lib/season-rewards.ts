/**
 * Cosmetics that only a Season Pass awards, with the tier that holds them. The database
 * (`season_tiers`, `cosmetic_items` with source 'season') is the source of truth; this mirror lets
 * the Index, shops and pickers say where such an item comes from without a round trip.
 * Dependency-free so any registry can import it.
 */
export type SeasonRewardTrack = "free" | "premium";
export type SeasonRewardSource = { season: string; label: string; tier: number; track: SeasonRewardTrack };

const SEASON_2 = { season: "season-2", label: "Season 2: Deep Current" } as const;

const FREE_2: Record<number, string> = {
  5: "title-tide-runner",
  10: "banner-shallows",
  15: "badge-anchor",
  20: "bubble-ring",
  25: "profile-frame-shell",
  30: "title-deep-diver",
  35: "banner-kelp-forest",
  40: "badge-compass-rose",
  45: "profile-frame-wave",
  50: "tidepool-glass",
};

const PREMIUM_2: readonly string[] = [
  "title-lighthouse-keeper",
  "banner-coral-reef",
  "badge-lighthouse",
  "queens-ukiyo-e",
  "kelp-crown",
  "title-pearl-hunter",
  "profile-frame-anchor",
  "banner-pearl-diver",
  "badge-nautilus",
  "mariners-rope",
  "title-stormchaser",
  "tango-ukiyo-e",
  "banner-storm-front",
  "coral-wreath",
  "profile-frame-coral",
  "badge-pearl",
  "title-wavebreaker",
  "banner-lighthouse",
  "patches-ukiyo-e",
  "kelp-drift",
  "pearl-strand",
  "title-reef-warden",
  "profile-frame-compass",
  "badge-jellyfish",
  "coral-crown",
  "banner-sunken-gold",
  "title-tide-cartographer",
  "ship-wheel",
  "zip-ukiyo-e",
  "porthole-brass",
  "profile-frame-porthole",
  "title-siren-song",
  "banner-midnight-zone",
  "jellyfish-halo",
  "pearl-nacre",
  "badge-trident",
  "title-abyss-walker",
  "profile-frame-trident",
  "banner-tidecaller",
  "abyssal-lure",
  "compass-dial",
  "title-kraken-tamer",
  "badge-kraken",
  "profile-frame-kraken",
  "banner-abyssal",
  "title-admiral-of-the-deep",
  "kraken-grasp",
  "title-leviathan",
  "title-current-sovereign",
  "leviathan",
];

export const SEASON_REWARD_ITEMS: ReadonlyMap<string, SeasonRewardSource> = new Map<string, SeasonRewardSource>([
  ...Object.entries(FREE_2).map(([tier, id]) => [id, { ...SEASON_2, tier: Number(tier), track: "free" as const }] as const),
  ...PREMIUM_2.map((id, index) => [id, { ...SEASON_2, tier: index + 1, track: "premium" as const }] as const),
]);

export const seasonRewardSource = (id: string): SeasonRewardSource | undefined => SEASON_REWARD_ITEMS.get(id);
export const isSeasonRewardItem = (id: string) => SEASON_REWARD_ITEMS.has(id);
