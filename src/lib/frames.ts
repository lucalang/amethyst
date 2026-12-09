/**
 * Decorative artwork frames for Showcase and the artwork viewer. The 2D look lives in
 * `globals.css` (`.art-frame[data-frame=…]`), the 3D look in the card renderer. Frames are
 * independent of the app theme and never apply to banners or images inside notes.
 */
/** Frames everyone has. */
export const FREE_FRAME_IDS = ["none", "gilt", "amethyst", "holo", "aurora"] as const;
/** Frames bought with Arcade coins (stable ids, also the `cosmetic_items` ids). */
export const SHOP_FRAME_IDS = [
  "pixel-quest",
  "neon-marquee",
  "constellation",
  "koi-rail",
  "pressed-diary",
  "spider-lily",
  "sonata-keys",
  "demon-wing",
  "moonshot",
  "golden-arrow",
  "tsuba-guard",
  "five-ribbons",
  "frost-glam",
  "hollow-fang",
  "summer-fireworks",
  "sakura-storm",
  "kagune-coil",
  "stained-prelude",
  "fallen-halo",
  "afterimage",
  "zipper-rush",
  "bridal-bouquet",
  "lavender-north",
] as const;
/** Frames unlocked exclusively by earning milestone achievements. */
export const ACHIEVEMENT_FRAME_IDS = ["obsidian-relic", "celestial-prism"] as const;
/** Ornamented frames won only from cases, grouped by the case (`loot_cases` id) that holds them. */
export const FRAMES_BY_CASE = {
  observatory: ["comet-filigree", "sextant-voyage", "zodiac-dial", "eclipse-crown", "brass-orrery", "grand-observatory"],
  thornrose: ["thorn-vine", "candle-vigil", "iron-gate", "reliquary-gold", "cathedral-arch", "thornrose-crown"],
  atelier: ["walnut-bead", "pewter-flute", "bronze-laurel", "silver-guilloche", "acanthus-gilt", "ebony-inlay", "verdigris-ribbon", "ivory-rocaille", "damascene-steel", "grand-salon"],
} as const;
export const CASE_FRAME_IDS = [...FRAMES_BY_CASE.observatory, ...FRAMES_BY_CASE.thornrose, ...FRAMES_BY_CASE.atelier] as const;
/** Frames awarded only by a Season Pass (Season 2: Deep Current). */
export const SEASON_FRAME_IDS = ["tidepool-glass", "mariners-rope", "kelp-drift", "coral-crown", "porthole-brass", "pearl-nacre", "abyssal-lure", "leviathan"] as const;
export const UNLOCKABLE_FRAME_IDS = [...SHOP_FRAME_IDS, ...ACHIEVEMENT_FRAME_IDS, ...CASE_FRAME_IDS, ...SEASON_FRAME_IDS] as const;
export const ARTWORK_FRAME_IDS = [...FREE_FRAME_IDS, ...SHOP_FRAME_IDS, ...ACHIEVEMENT_FRAME_IDS, ...CASE_FRAME_IDS, ...SEASON_FRAME_IDS] as const;
export type ArtworkFrameId = (typeof ARTWORK_FRAME_IDS)[number];
export type ShopFrameId = (typeof SHOP_FRAME_IDS)[number];
export type AchievementFrameId = (typeof ACHIEVEMENT_FRAME_IDS)[number];
export type CaseFrameId = (typeof CASE_FRAME_IDS)[number];
export type SeasonFrameId = (typeof SEASON_FRAME_IDS)[number];
export type UnlockableFrameId = (typeof UNLOCKABLE_FRAME_IDS)[number];
export const DEFAULT_ARTWORK_FRAME: ArtworkFrameId = "none";
/** Frames still in design: the frame renderers draw them, but nobody can select or save them yet. */
export const DRAFT_FRAME_IDS = ["seraph-wings"] as const;
export type DraftFrameId = (typeof DRAFT_FRAME_IDS)[number];
/** Any frame the 2D and 3D renderers can draw. */
export type FrameLookId = ArtworkFrameId | DraftFrameId;

export const isArtworkFrameId = (value: unknown): value is ArtworkFrameId => ARTWORK_FRAME_IDS.includes(value as ArtworkFrameId);
export const isShopFrameId = (value: unknown): value is ShopFrameId => SHOP_FRAME_IDS.includes(value as ShopFrameId);
export const isAchievementFrameId = (value: unknown): value is AchievementFrameId => ACHIEVEMENT_FRAME_IDS.includes(value as AchievementFrameId);
export const isCaseFrameId = (value: unknown): value is CaseFrameId => CASE_FRAME_IDS.includes(value as CaseFrameId);
export const isSeasonFrameId = (value: unknown): value is SeasonFrameId => SEASON_FRAME_IDS.includes(value as SeasonFrameId);
/** The case a case-only frame comes from, or null for any other frame. */
export const frameCaseId = (value: unknown): keyof typeof FRAMES_BY_CASE | null =>
  (Object.keys(FRAMES_BY_CASE) as (keyof typeof FRAMES_BY_CASE)[]).find((id) => (FRAMES_BY_CASE[id] as readonly string[]).includes(value as string)) ?? null;
export const isUnlockableFrameId =(value: unknown): value is UnlockableFrameId => UNLOCKABLE_FRAME_IDS.includes(value as UnlockableFrameId);

/** Frames this account can choose: every free frame plus the shop and achievement frames it owns, in catalogue order. */
export function availableFrames(owned: readonly string[]): ArtworkFrameId[] {
  return ARTWORK_FRAME_IDS.filter((id) => !isUnlockableFrameId(id) || owned.includes(id));
}

/**
 * The frame an entry shows: its own choice when it has one (including an explicit "none"),
 * otherwise the account default. Entries store null to inherit, so default changes reach them.
 */
export function resolveFrame(entryFrame: string | null | undefined, accountFrame: ArtworkFrameId): ArtworkFrameId {
  return isArtworkFrameId(entryFrame) ? entryFrame : accountFrame;
}

export type ArtworkFrameInfo = { name: string; description: string; animated?: boolean };

export const ARTWORK_FRAMES: Record<ArtworkFrameId, ArtworkFrameInfo> = {
  none: { name: "No frame", description: "Just the artwork, edge to edge." },
  gilt: { name: "Gilt edge", description: "A slim champagne-gold rim with small studs at the corners." },
  amethyst: { name: "Amethyst filigree", description: "Violet filigree corners and a small faceted crest above the art." },
  holo: { name: "Holographic edge", description: "An iridescent rim that shifts color as the light moves across it." },
  aurora: { name: "Aurora trace", description: "A quiet thread of light that slowly travels around the edge.", animated: true },
  "pixel-quest": { name: "Pixel quest", description: "A chunky 8-bit border with pixel-gem corners and a little coin crest." },
  "neon-marquee": { name: "Marquee lights", description: "A dark marquee band lined with warm bulbs inside a pink-and-cyan neon tube." },
  constellation: { name: "Constellation", description: "A deep night rim scattered with stars, gold hairlines and star-chart corners." },
  "koi-rail": { name: "Koi rail", description: "A wooden bridge rail over rippling water, with a koi gliding past, a lotus blooming among the rings and a wave breaking under a red sun." },
  "pressed-diary": { name: "Pressed diary", description: "Cream linen with stitched cherry leather, gold filigree corners, a pressed cherry spray and a wax seal over ribbon tails." },
  "spider-lily": { name: "Spider lily", description: "A dark lacquer rim with a glowing crimson inlay, spider lilies curling from the corners and one crowning the top." },
  "sonata-keys": { name: "Sonata keys", description: "A keyboard running all the way round, gold violin scrolls at the corners, a treble clef on its staff and drifting notes." },
  "demon-wing": { name: "Demon wing", description: "Neon-splashed black with devil bat wings spreading from the top corners, a horned head with glowing eyes, dripping blood and a relay baton shedding tears." },
  moonshot: { name: "Moonshot", description: "Chrome plating bolted at the corners, glowing circuit traces, glitch slices, a crescent moon and a rocket blasting off." },
  "golden-arrow": { name: "Golden arrow", description: "A violet Art Deco lattice with the Stand Arrow over a gold sunburst, ladybug brooches at the corners and menacing ゴゴゴ rumbling up the sides." },
  "tsuba-guard": { name: "Sword guard", description: "Gold-railed silk hilt wrapping, crimson-sheathed katanas, gilded iron sword guards, an ember-enamelled black butterfly and a tasselled cord knot." },
  "five-ribbons": { name: "Five ribbons", description: "Blush satin and lace with the sisters' keepsakes: blue headphones, a green bunny-ear ribbon, black butterflies, star clips, a wedding bell and five ribbon tails." },
  "frost-glam": { name: "Frost glam", description: "Icy rhinestones and snowflake corners beneath a crystal tiara set with a pink heart." },
  "hollow-fang": { name: "Hollow fang", description: "A jaw of bone fangs, black crescent slashes burning crimson, a cracked bone mask and horns around a hollow." },
  "summer-fireworks": { name: "Summer fireworks", description: "Golden fireworks bursting at every corner, sparkler trails along the rails, a sunflower on top and paper lanterns below." },
  "sakura-storm": { name: "Sakura storm", description: "Cherry branches in full bloom climbing the sides, a blossoming bough arching over the top and omikuji fortunes tied on a string below." },
  "kagune-coil": { name: "Kagune coil", description: "Segmented crimson tendrils coiling out of the corners, red crystal shards and a single red-on-black eye." },
  "stained-prelude": { name: "Stained prelude", description: "Leaded pastel stained glass with violin sound holes, a rose window on top and a bow resting below." },
  "fallen-halo": { name: "Fallen halo", description: "Layered white wings at the top corners, a broken gold halo and loose feathers drifting below." },
  afterimage: { name: "Afterimage", description: "Chrome vertebrae on a lime light line, colour-split speed streaks, wired hex chips and a chrome chevron visor." },
  "zipper-rush": { name: "Zipper rush", description: "A gold zip running all the way round, torn open at two corners onto a starry void, with star studs and a violet aura flickering on top." },
  "bridal-bouquet": { name: "Bridal bouquet", description: "Veil lace and pearl strands, two linked wedding rings on top and a five-flower bouquet tied with ribbon." },
  "lavender-north": { name: "Lavender north", description: "Lavender bundles tied with pink bows, a fox beside a snow globe, pink heart charms and a lavender field in the snow." },
  "obsidian-relic": { name: "Obsidian relic", description: "Faceted black obsidian with gold-leaf seams and a crown-cut amethyst seal." },
  "celestial-prism": { name: "Celestial prism", description: "Crystal prism bevels with a slow starlight refraction and silver astrolabe corners.", animated: true },
  "comet-filigree": { name: "Comet filigree", description: "Midnight enamel with gold scrollwork corners, comets streaking along the rails and a star crest on top." },
  "sextant-voyage": { name: "Sextant voyage", description: "Sea-blue lacquer and brass rope, a navigator's sextant in one corner, a compass rose below and star-studded rails." },
  "zodiac-dial": { name: "Zodiac dial", description: "Engraved brass with a twelve-mark zodiac dial crowning the top, crescent clasps at the corners and a ticked rail." },
  "eclipse-crown": { name: "Eclipse crown", description: "Black gold with a total eclipse blazing on top, crescent moons at every corner and a beaded corona rail." },
  "brass-orrery": { name: "Brass orrery", description: "Polished brass arms carrying ringed planets out of the corners, a sun dial on top and orbit rings round the band." },
  "grand-observatory": { name: "Grand observatory", description: "The case's crown: a domed observatory with its telescope on top, armillary spheres at the corners, gold filigree and a starfield band." },
  "thorn-vine": { name: "Thorn vine", description: "Wine lacquer with thorned briars climbing from the corners, red roses in bloom and a rosebud on top." },
  "candle-vigil": { name: "Candle vigil", description: "Black iron with dripping candles on gilded holders at each corner, a candelabra on top and a wax-drip rail." },
  "iron-gate": { name: "Iron gate", description: "Wrought-iron scrolls and fleur-de-lis spikes at the corners, a gate crest on top and studded black rails." },
  "reliquary-gold": { name: "Reliquary", description: "Gold-leaf reliquary corners set with ruby cabochons, pearl strands along the rails and a jewelled cross-quatrefoil on top." },
  "cathedral-arch": { name: "Cathedral arch", description: "Pale stone with a pointed gothic arch and tracery rising from the top, pinnacles at the corners and a rose-glass band." },
  "thornrose-crown": { name: "Thornrose crown", description: "The case's crown: a gold crown wound with thorns and roses on top, rose-window corners, falling petals and a velvet band." },
  "walnut-bead": { name: "Walnut bead", description: "Oiled walnut with a carved bead-and-reel sight edge and screwed brass campaign corners." },
  "pewter-flute": { name: "Pewter flute", description: "Brushed pewter with a fluted frieze, square corner blocks and a turned four-leaf rosette in each." },
  "bronze-laurel": { name: "Bronze laurel", description: "Patinated bronze with a laurel garland round the band and crossed laurel sprigs tied with a berry at the corners." },
  "silver-guilloche": { name: "Silver guilloché", description: "Translucent midnight enamel over engine-turned silver, an interlaced silver ribbon and small oval cartouches set with a pearl." },
  "acanthus-gilt": { name: "Acanthus giltwood", description: "Water-gilt wood with an egg-and-dart moulding and carved acanthus leaves curling from a boss at each corner and the centre of each rail." },
  "ebony-inlay": { name: "Ebony inlay", description: "Black ebony strung with brass, mother-of-pearl lozenges along the rails and an inlaid compass star in each corner." },
  "verdigris-ribbon": { name: "Verdigris ribbon", description: "Aged copper gone green, a ribbon-and-stick moulding, rosette paterae at the corners and a tied ribbon bow on top." },
  "ivory-rocaille": { name: "Ivory rocaille", description: "Ivory lacquer with a pale white-gold beaded edge, scallop shells and C-scrolls at the corners and a shell cartouche top and bottom." },
  "damascene-steel": { name: "Damascened steel", description: "Heat-blued steel inlaid with a gold arabesque vine, eight-point star medallions at the corners and on each rail." },
  "grand-salon": { name: "Grand salon", description: "The case's crown: a deep two-tone gilt salon frame with a leaf-and-tongue cove, beaded sight edge, shell-and-acanthus corners and a cartouche top and bottom." },
  // Season 2: Deep Current.
  "tidepool-glass": { name: "Tidepool", description: "Frosted sea-glass in teal and aqua, a starfish and a spiral shell at the corners and pebbles along a sandy sight edge." },
  "mariners-rope": { name: "Mariner's rope", description: "Twisted hemp rope running all the way round a tarred-oak band, brass cleats at the corners and an anchor hanging below." },
  "kelp-drift": { name: "Kelp drift", description: "Deep-green water with golden kelp fronds rising from the bottom corners, air bladders bobbing and a shoal of silver fish on top." },
  "coral-crown": { name: "Coral crown", description: "Branching pink and orange coral growing from every corner, a scallop shell crowned with a pearl on top and a pearl-beaded rail." },
  "porthole-brass": { name: "Porthole", description: "A heavy riveted brass ship's band with bolted corner plates, a porthole rim at the top and a nameplate below." },
  "pearl-nacre": { name: "Pearl & nacre", description: "Shimmering mother-of-pearl with draped pearl strands, an open oyster on top and white-gold clasps at the corners.", animated: true },
  "abyssal-lure": { name: "Abyssal lure", description: "The midnight zone: an ink-black band with glowing bioluminescent specks, an anglerfish lure dangling on top and pale jellies drifting below.", animated: true },
  leviathan: { name: "Leviathan", description: "The season's crown: scaled abyssal plate, giant tentacles curling from every corner, a trident crest on top and a glowing eye watching from below." },
};
