import { ARTWORK_FRAMES, UNLOCKABLE_FRAME_IDS, isAchievementFrameId, isCaseFrameId, isSeasonFrameId, type UnlockableFrameId } from "@/lib/frames";
import { CASE_THEME_IDS, THEMES, type CaseThemeId } from "@/lib/themes";
import {
  PROFILE_BANNER_ITEM_IDS,
  PROFILE_BANNER_ITEMS,
  PROFILE_FRAME_IDS,
  PROFILE_FRAME_ITEMS,
  type ProfileBannerItemId,
  type ProfileFrameId,
} from "@/lib/profile-cosmetics";

/**
 * The Arcade shop & reward cosmetics catalogue. Ids are stable and match `cosmetic_items` in the
 * database, which is the source of truth for prices, sources and availability; this file describes
 * how items look. New items need a row there, an entry here and their artwork.
 */
export const AVATAR_DECORATION_IDS = [
  "laurel-wreath",
  "orbit-ring",
  "gem-crown",
  "archivist-quill",
  "champion-halo",
  "vault-sigil",
  "armillary-sphere",
  "crescent-veil",
  "sun-corona",
  "thorn-circlet",
  "rose-halo",
  "cathedral-halo",
  // Season 2: Deep Current.
  "bubble-ring",
  "kelp-crown",
  "coral-wreath",
  "pearl-strand",
  "ship-wheel",
  "jellyfish-halo",
  "compass-dial",
  "kraken-grasp",
] as const;
export type AvatarDecorationId = (typeof AVATAR_DECORATION_IDS)[number];
export const isAvatarDecorationId = (value: unknown): value is AvatarDecorationId => AVATAR_DECORATION_IDS.includes(value as AvatarDecorationId);

export type CosmeticSource = "shop" | "achievement" | "vault" | "case" | "tournament" | "season";
export type CosmeticKind = "frame" | "avatar_decoration" | "profile_banner" | "profile_frame" | "theme";
export type CosmeticId = UnlockableFrameId | AvatarDecorationId | ProfileBannerItemId | ProfileFrameId | CaseThemeId;
export const COSMETIC_IDS: readonly CosmeticId[] = [...UNLOCKABLE_FRAME_IDS, ...AVATAR_DECORATION_IDS, ...PROFILE_BANNER_ITEM_IDS, ...PROFILE_FRAME_IDS, ...CASE_THEME_IDS];
export const isCosmeticId = (value: unknown): value is CosmeticId => COSMETIC_IDS.includes(value as CosmeticId);

export type CosmeticInfo = { kind: CosmeticKind; name: string; description: string; source: CosmeticSource };

export const AVATAR_DECORATIONS: Record<AvatarDecorationId, { name: string; description: string; source: CosmeticSource }> = {
  "laurel-wreath": { name: "Laurel wreath", description: "Two gilded laurel branches curving up around your picture.", source: "shop" },
  "orbit-ring": { name: "Orbit ring", description: "A glowing orbit around your picture, with a ringed planet and a small moon.", source: "shop" },
  "gem-crown": { name: "Gem crown", description: "A small gold crown perched at a jaunty angle, set with an amethyst, a ruby and a sapphire.", source: "shop" },
  "archivist-quill": { name: "Archivist’s plume", description: "A gilded feather quill and violet ink-crystal arc curving around your picture.", source: "achievement" },
  "champion-halo": { name: "Champion’s halo", description: "A crown of faceted gold stars and amethyst sparks for multi-game record breakers.", source: "achievement" },
  // Secret: only a Vault code unlocks it, and it stays out of the shop until it's yours.
  "vault-sigil": { name: "Vault sigil", description: "A ring of turning runes with a keyhole spark, found behind a secret code.", source: "vault" },
  "armillary-sphere": { name: "Armillary sphere", description: "Crossed brass rings of an armillary sphere around your picture, with a gold sun at the pole.", source: "case" },
  "crescent-veil": { name: "Crescent veil", description: "A silver crescent moon cradling your picture, hung with tiny stars on fine chains.", source: "case" },
  "sun-corona": { name: "Sun corona", description: "A blazing gold corona of long and short rays with a ring of engraved zodiac marks.", source: "case" },
  "thorn-circlet": { name: "Thorn circlet", description: "A briar of dark thorns wound around your picture with two red roses in bloom.", source: "case" },
  "rose-halo": { name: "Rose halo", description: "A gilded halo carrying a garland of seven roses and their leaves.", source: "case" },
  "cathedral-halo": { name: "Cathedral halo", description: "A stained-glass rose window around your picture, its jewel panes set in gold tracery.", source: "case" },
  "bubble-ring": { name: "Bubble ring", description: "Glassy sea bubbles of every size drifting up around your picture.", source: "season" },
  "kelp-crown": { name: "Kelp crown", description: "Golden-green kelp fronds swaying up both sides, buoyed by little air bladders.", source: "season" },
  "coral-wreath": { name: "Coral wreath", description: "Branching pink and orange coral around the lower rim, with a scallop shell and a pearl.", source: "season" },
  "pearl-strand": { name: "Pearl strand", description: "Two loops of graduated pearls on a fine gold chain, closed by a sapphire clasp.", source: "season" },
  "ship-wheel": { name: "Helm wheel", description: "A ship’s wheel of oiled teak and brass behind your picture, its eight handles turning outward.", source: "season" },
  "jellyfish-halo": { name: "Jellyfish drift", description: "Three glowing moon jellies drifting above your picture, trailing soft tentacles.", source: "season" },
  "compass-dial": { name: "Mariner’s compass", description: "An engraved brass compass ring with a sixteen-point rose and a north fleur-de-lis.", source: "season" },
  "kraken-grasp": { name: "Kraken’s grasp", description: "Deep-violet tentacles curling up around your picture, suckers glowing faintly.", source: "season" },
};

/**
 * Profile flair: up to five badges and one title shown with your name. They're never sold; Vault codes and
 * milestone achievements grant them. Ids match `cosmetic_items` rows of kind 'badge' and 'title'.
 */
export const PROFILE_BADGE_IDS = [
  "badge-keyhole",
  "badge-comet",
  "badge-lantern",
  "badge-sovereign",
  "badge-needle",
  "badge-ouroboros",
  "badge-aegis",
  "badge-daybreak-cup",
  "badge-podium",
  "badge-astrolabe",
  "badge-eclipse",
  "badge-thornrose",
  "badge-rose-window",
  // Season 2: Deep Current.
  "badge-anchor",
  "badge-compass-rose",
  "badge-lighthouse",
  "badge-nautilus",
  "badge-pearl",
  "badge-jellyfish",
  "badge-trident",
  "badge-kraken",
] as const;
export type ProfileBadgeId = (typeof PROFILE_BADGE_IDS)[number];
export const isProfileBadgeId = (value: unknown): value is ProfileBadgeId => PROFILE_BADGE_IDS.includes(value as ProfileBadgeId);
/** How many badges a member can wear at once (enforced by the database too). */
export const MAX_PROFILE_BADGES = 5;
/** Known, unique badge ids in order, capped at MAX_PROFILE_BADGES. */
export const toProfileBadges = (values: readonly unknown[] | null | undefined): ProfileBadgeId[] =>
  [...new Set((values ?? []).filter(isProfileBadgeId))].slice(0, MAX_PROFILE_BADGES);
export const PROFILE_BADGES: Record<ProfileBadgeId, { name: string; description: string; source: "vault" | "achievement" | "tournament" | "case" | "season" }> = {
  "badge-keyhole": { name: "Keyhole", description: "A brass keyhole with violet light behind it.", source: "vault" },
  "badge-comet": { name: "Comet", description: "A comet with a long amethyst tail.", source: "vault" },
  "badge-lantern": { name: "Lantern", description: "A small lantern for late nights in the archive.", source: "vault" },
  "badge-sovereign": { name: "2048 Sovereign", description: "A golden 2048 crown tile set in deep rose enamel.", source: "achievement" },
  "badge-needle": { name: "Sky Threader", description: "Silver wings threading a twin crystal gate.", source: "achievement" },
  "badge-ouroboros": { name: "Ouroboros", description: "An emerald serpent coiled in an unbroken gold ring.", source: "achievement" },
  "badge-aegis": { name: "Broken Seal", description: "A crimson-lit vault iris cloven by a golden key.", source: "achievement" },
  "badge-daybreak-cup": { name: "Daybreak Cup", description: "A gold trophy cup with a rising amethyst sun. Won by finishing first in a Daily Tournament.", source: "tournament" },
  "badge-podium": { name: "Podium", description: "Three stepped plinths under a silver star. Won by placing second or third in a Daily Tournament.", source: "tournament" },
  "badge-astrolabe": { name: "Astrolabe", description: "A brass astrolabe with a star pointer, from the Star Case.", source: "case" },
  "badge-eclipse": { name: "Eclipse", description: "A black sun in a gold corona, from the Star Case.", source: "case" },
  "badge-thornrose": { name: "Thornrose", description: "A red rose on a thorned stem, from the Rose Case.", source: "case" },
  "badge-rose-window": { name: "Rose Window", description: "A tiny stained-glass rose window, from the Rose Case.", source: "case" },
  "badge-anchor": { name: "Anchor", description: "A bronze anchor wrapped in rope. Season 2: Deep Current.", source: "season" },
  "badge-compass-rose": { name: "Compass Rose", description: "An eight-point compass rose pointing true north. Season 2: Deep Current.", source: "season" },
  "badge-lighthouse": { name: "Lighthouse", description: "A striped lighthouse throwing a warm beam across the night sea. Season 2: Deep Current.", source: "season" },
  "badge-nautilus": { name: "Nautilus", description: "A pearly nautilus shell in a golden spiral. Season 2: Deep Current.", source: "season" },
  "badge-pearl": { name: "Black Pearl", description: "A dark Tahitian pearl in an open shell. Season 2: Deep Current.", source: "season" },
  "badge-jellyfish": { name: "Moon Jelly", description: "A glowing jellyfish adrift in the deep. Season 2: Deep Current.", source: "season" },
  "badge-trident": { name: "Trident", description: "A gold trident rising from a crest of foam. Season 2: Deep Current.", source: "season" },
  "badge-kraken": { name: "Kraken", description: "A kraken's great eye among coiling tentacles. Season 2: Deep Current.", source: "season" },
};

export const PROFILE_TITLE_IDS = [
  "title-vault-keeper",
  "title-code-breaker",
  "title-night-archivist",
  "title-logic-master",
  "title-blade-dancer",
  "title-master-builder",
  "title-cabinet-curator",
  "title-grand-archivist",
  "title-prism-walker",
  "title-exalted",
  "title-amethyst-sovereign",
  "title-daily-champion",
  "title-stargazer",
  "title-celestial-cartographer",
  "title-thornbound",
  "title-thornrose-regent",
  "title-museum-director",
  "title-master-scribe",
  "title-perfectionist",
  "title-checklist-titan",
  "title-legendary-planner",
  "title-polymath",
  "title-sudoku-sage",
  "title-arcade-lifer",
  "title-eternal-flame",
  "title-conqueror",
  "title-sky-sovereign",
  "title-serpent-sovereign",
  "title-skybuilder",
  "title-midas",
  "title-case-baron",
  "title-living-legend",
  // Season 2: Deep Current.
  "title-tide-runner",
  "title-deep-diver",
  "title-lighthouse-keeper",
  "title-pearl-hunter",
  "title-stormchaser",
  "title-wavebreaker",
  "title-reef-warden",
  "title-tide-cartographer",
  "title-siren-song",
  "title-abyss-walker",
  "title-kraken-tamer",
  "title-admiral-of-the-deep",
  "title-leviathan",
  "title-current-sovereign",
] as const;
export type ProfileTitleId = (typeof PROFILE_TITLE_IDS)[number];
export const isProfileTitleId = (value: unknown): value is ProfileTitleId => PROFILE_TITLE_IDS.includes(value as ProfileTitleId);
export const PROFILE_TITLES: Record<ProfileTitleId, { name: string; description: string; source: "vault" | "achievement" | "case" | "tournament" | "season" }> = {
  "title-vault-keeper": { name: "Vault Keeper", description: "A title from the Vault, shown under your name.", source: "vault" },
  "title-code-breaker": { name: "Code Breaker", description: "A title from the Vault, shown under your name.", source: "vault" },
  "title-night-archivist": { name: "Night Archivist", description: "A title from the Vault, shown under your name.", source: "vault" },
  "title-logic-master": { name: "Grandmaster", description: "Earned by solving a Hard Sudoku puzzle.", source: "achievement" },
  "title-blade-dancer": { name: "Blade Dancer", description: "Earned by slicing 25+ fruits in one clean run with no bomb hits.", source: "achievement" },
  "title-master-builder": { name: "Master Builder", description: "Earned by placing five blocks perfectly in a row in Tower Stacker.", source: "achievement" },
  "title-cabinet-curator": { name: "Curator", description: "Earned by completing every task in a checklist of 10 or more.", source: "achievement" },
  "title-grand-archivist": { name: "Grand Archivist", description: "Earned by reaching 100% progress on an entry with at least 20 tasks.", source: "achievement" },
  "title-prism-walker": { name: "Prism Walker", description: "A Prismatic title from cases, shown under your name.", source: "case" },
  "title-exalted": { name: "Exalted", description: "An Exalted title from cases, shown under your name.", source: "case" },
  "title-amethyst-sovereign": { name: "Amethyst Sovereign", description: "The Amethyst title, the rarest case reward, shown under your name.", source: "case" },
  "title-daily-champion": { name: "Daily Champion", description: "Won by finishing first in a Daily Tournament.", source: "tournament" },
  "title-stargazer": { name: "Stargazer", description: "A title from the Star Case, shown under your name.", source: "case" },
  "title-celestial-cartographer": { name: "Celestial Cartographer", description: "The Amethyst title of the Star Case, shown under your name.", source: "case" },
  "title-thornbound": { name: "Thornbound", description: "A title from the Rose Case, shown under your name.", source: "case" },
  "title-thornrose-regent": { name: "Thornrose Regent", description: "The Amethyst title of the Rose Case, shown under your name.", source: "case" },
  // Platinum tier titles.
  "title-museum-director": { name: "Museum Director", description: "Earned by creating 30 collections (Collections, Platinum).", source: "achievement" },
  "title-master-scribe": { name: "Master Scribe", description: "Earned by keeping 250 notes (Notes, Platinum).", source: "achievement" },
  "title-perfectionist": { name: "Perfectionist", description: "Earned by completing every checklist in 50 entries (Completed Entries, Platinum).", source: "achievement" },
  "title-checklist-titan": { name: "Checklist Titan", description: "Earned by ticking 2,500 checklist tasks (Checklist Ticks, Platinum).", source: "achievement" },
  "title-legendary-planner": { name: "Legendary Planner", description: "Earned by completing 1,000 to-dos (To-Dos Done, Platinum).", source: "achievement" },
  "title-polymath": { name: "Polymath", description: "Earned by setting records in 15 Arcade games (Records Set, Platinum).", source: "achievement" },
  "title-sudoku-sage": { name: "Sudoku Sage", description: "Earned by finishing 100 daily Sudokus (Daily Sudoku, Platinum).", source: "achievement" },
  "title-arcade-lifer": { name: "Arcade Lifer", description: "Earned by playing in the Arcade on 365 days (Arcade Days, Platinum).", source: "achievement" },
  "title-eternal-flame": { name: "Eternal Flame", description: "Earned by a 100-day streak in one game (Daily Streak, Platinum).", source: "achievement" },
  "title-conqueror": { name: "Conqueror", description: "Earned by winning 50 Front Wars battles (Front Wars Wins, Platinum).", source: "achievement" },
  "title-sky-sovereign": { name: "Sky Sovereign", description: "Earned by passing 200 obstacles in one Flutter run (Flutter Distance, Platinum).", source: "achievement" },
  "title-serpent-sovereign": { name: "Serpent Sovereign", description: "Earned by reaching length 150 in one Snake run (Snake Length, Platinum).", source: "achievement" },
  "title-skybuilder": { name: "Skybuilder", description: "Earned by stacking 60 blocks in one Tower Stacker run (Tower Height, Platinum).", source: "achievement" },
  "title-midas": { name: "Midas", description: "Earned by earning 250,000 coins outside achievements (Coins Earned, Platinum).", source: "achievement" },
  "title-case-baron": { name: "Case Baron", description: "Earned by opening 250 cases (Cases Opened, Platinum).", source: "achievement" },
  "title-living-legend": { name: "Living Legend", description: "Earned by earning 75 achievements (Achievement Hunter, Platinum).", source: "achievement" },
  // Season 2: Deep Current.
  "title-tide-runner": { name: "Tide Runner", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-deep-diver": { name: "Deep Diver", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-lighthouse-keeper": { name: "Lighthouse Keeper", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-pearl-hunter": { name: "Pearl Hunter", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-stormchaser": { name: "Stormchaser", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-wavebreaker": { name: "Wavebreaker", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-reef-warden": { name: "Reef Warden", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-tide-cartographer": { name: "Tide Cartographer", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-siren-song": { name: "Siren Song", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-abyss-walker": { name: "Abyss Walker", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-kraken-tamer": { name: "Kraken Tamer", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-admiral-of-the-deep": { name: "Admiral of the Deep", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-leviathan": { name: "Leviathan", description: "A Season 2: Deep Current title, shown under your name.", source: "season" },
  "title-current-sovereign": { name: "Sovereign of the Current", description: "The last title of Season 2: Deep Current, shown under your name.", source: "season" },
};

export type EquipItemId = CosmeticId | ProfileBadgeId | ProfileTitleId;
export const EQUIP_ITEM_IDS: readonly EquipItemId[] = [...COSMETIC_IDS, ...PROFILE_BADGE_IDS, ...PROFILE_TITLE_IDS];
export const isEquipItemId = (value: unknown): value is EquipItemId => EQUIP_ITEM_IDS.includes(value as EquipItemId);

/** How any reward item is named wherever it's shown (the Vault, achievements, profile pickers). */
export function rewardItemInfo(id: string): { kind: CosmeticKind | "badge" | "title" | "other"; name: string; description: string; source?: CosmeticSource } {
  if (isCosmeticId(id)) return COSMETICS[id];
  if (isProfileBadgeId(id)) return { kind: "badge", ...PROFILE_BADGES[id] };
  if (isProfileTitleId(id)) return { kind: "title", ...PROFILE_TITLES[id] };
  return { kind: "other", name: "Mystery item", description: "Something new for your collection." };
}

export const COSMETICS: Record<CosmeticId, CosmeticInfo> = {
  ...(Object.fromEntries(
    UNLOCKABLE_FRAME_IDS.map((id) => [
      id,
      {
        kind: "frame",
        ...ARTWORK_FRAMES[id],
        source: isAchievementFrameId(id) ? ("achievement" as const) : isCaseFrameId(id) ? ("case" as const) : isSeasonFrameId(id) ? ("season" as const) : ("shop" as const),
      },
    ]),
  ) as Record<UnlockableFrameId, CosmeticInfo>),
  ...(Object.fromEntries(Object.entries(AVATAR_DECORATIONS).map(([id, info]) => [id, { kind: "avatar_decoration", ...info }])) as Record<AvatarDecorationId, CosmeticInfo>),
  ...(Object.fromEntries(Object.entries(PROFILE_BANNER_ITEMS).map(([id, info]) => [id, { kind: "profile_banner", ...info }])) as Record<ProfileBannerItemId, CosmeticInfo>),
  ...(Object.fromEntries(Object.entries(PROFILE_FRAME_ITEMS).map(([id, info]) => [id, { kind: "profile_frame", ...info }])) as Record<ProfileFrameId, CosmeticInfo>),
  ...(Object.fromEntries(
    CASE_THEME_IDS.map((id) => [id, { kind: "theme", name: THEMES[id].name, description: THEMES[id].description, source: "case" as const }]),
  ) as Record<CaseThemeId, CosmeticInfo>),
};

export const COSMETIC_KIND_LABELS: Record<CosmeticKind, string> = {
  frame: "Artwork frame",
  avatar_decoration: "Avatar decoration",
  profile_banner: "Profile banner theme",
  profile_frame: "Profile frame",
  theme: "App theme",
};

/** A shop or reward item with its server price and this account's state. */
export type ShopItem = {
  id: CosmeticId;
  kind: CosmeticKind;
  price: number;
  available: boolean;
  source: CosmeticSource;
  owned: boolean;
  equipped: boolean;
};
