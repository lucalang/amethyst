/**
 * Decorative artwork frames for Showcase and the artwork viewer. The 2D look lives in
 * `globals.css` (`.art-frame`), the 3D look in the card renderer; most are rendered pictures
 * (painted-frames.ts). Frames are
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
  "soul-reaper",
  "the-almighty",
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
  gilt: { name: "Gilt edge", description: "A slim gold rim with a twisted cord, beaded edges and small carved corners." },
  amethyst: { name: "Amethyst filigree", description: "Twisted silver wire with scrolls and small leaves, amethysts in the corners and a crystal cluster on top." },
  holo: { name: "Holographic edge", description: "An iridescent rim that shifts color as the light moves across it." },
  aurora: { name: "Aurora trace", description: "A quiet thread of light that slowly travels around the edge.", animated: true },
  "pixel-quest": { name: "Pixel quest", description: "Built from real pixels: a coin and stars on top, a different gem in each corner and three hearts below." },
  "neon-marquee": { name: "Marquee lights", description: "Red cinema trim with bulbs in brass sockets, bent neon tubes in pink and blue, and a lit sign with a star." },
  constellation: { name: "Constellation", description: "A deep night rim of connected, glowing stars, with star charts in the corners and the north star on top." },
  "koi-rail": { name: "Koi rail", description: "A bridge over clear water with two koi, blue crosses falling away, daisies in the corners and an open notebook below. Inspired by: A Silent Voice." },
  "pressed-diary": { name: "Pressed diary", description: "Ruled diary paper with red leather corners tooled in gold, cherry blossom on both sides and a wax seal on a blue ribbon. Inspired by: I Want to Eat Your Pancreas." },
  "spider-lily": { name: "Spider lily", description: "A checkered floor with a centipede crawling round it, spider lilies turning from white to red and a countdown scratched into the edge. Inspired by: Tokyo Ghoul." },
  "sonata-keys": { name: "Sonata keys", description: "A keyboard running all the way round, with cherry blossom, a metronome and a black cat on a sky-blue staff, and a violin below. Inspired by: Your Lie in April." },
  "demon-wing": { name: "Demon wing", description: "A black horned head with glowing eyes and bat wings, strokes of neon pink and teal, dripping blood and a relay baton shedding tears. Inspired by: Devilman Crybaby." },
  moonshot: { name: "Moonshot", description: "Signal yellow with hazard stripes, a chrome spine down both sides and a neon city under a full moon. Inspired by: Cyberpunk: Edgerunners." },
  "golden-arrow": { name: "Golden arrow", description: "Quilted violet and gold with a golden arrow and scarab on top, ladybird brooches and menacing ゴゴゴ up the sides. Inspired by: JoJo's Bizarre Adventure." },
  "tsuba-guard": { name: "Sword guard", description: "Crossed silk wrapping over ray skin, iron guards inlaid with gold, two sheathed katanas behind an ember butterfly and a tasselled knot. Inspired by: Bleach." },
  "five-ribbons": { name: "Five ribbons", description: "Pink satin and lace with small knots in five colours, blue headphones, a green bunny-ear ribbon, black butterflies, a wedding bell and five tied bows. Inspired by: The Quintessential Quintuplets." },
  "frost-glam": { name: "Frost glam", description: "Ice and pink stones all the way round, growing icicles, crystal snowflakes at the corners and a tiara with a pink heart. Inspired by: Hokkaido Gals Are Super Adorable!" },
  "hollow-fang": { name: "Hollow fang", description: "A breaking bone mask streaked with red on top, bone plates on the corners, a black slash on each side and a chain between them. Inspired by: Bleach." },
  "summer-fireworks": { name: "Summer fireworks", description: "Glowing fireworks at every corner, sparkler trails along the rails, a sunflower on top and lit paper lanterns below. Inspired by: A Silent Voice." },
  "sakura-storm": { name: "Sakura storm", description: "Cherry branches in full bloom growing around the frame, drifting petals and paper fortunes hanging below. Inspired by: I Want to Eat Your Pancreas." },
  "kagune-coil": { name: "Kagune coil", description: "A stitched leather mask with a zip mouth and bolts, one red eye in the middle and dark red tendrils reaching round from both sides. Inspired by: Tokyo Ghoul." },
  "stained-prelude": { name: "Stained prelude", description: "Pastel glass panes in lead, a rose window with gold tracery, violin sound holes and a bow below. Inspired by: Your Lie in April." },
  "fallen-halo": { name: "Fallen halo", description: "Cream and gold with wings folded down both sides, a broken halo on top, a ruby drop and loose feathers below. Inspired by: Devilman Crybaby." },
  afterimage: { name: "Afterimage", description: "A chrome spine around a lime light line, with hex bolts, a layered visor and colour-split shards. Inspired by: Cyberpunk: Edgerunners." },
  "zipper-rush": { name: "Zipper rush", description: "A gold zip with real teeth, torn open at two corners onto the stars, with star studs and a violet flame on top. Inspired by: JoJo's Bizarre Adventure." },
  "bridal-bouquet": { name: "Bridal bouquet", description: "Cream satin with lace and pearl strands, two linked rings with a cut diamond on top and a bouquet of five colours tied with ribbon. Inspired by: The Quintessential Quintuplets." },
  "lavender-north": { name: "Lavender north", description: "Lavender bouquets tied with pink ribbon, a snow globe with a lit cabin and a little fox on top, and a lavender field in the snow below. Inspired by: Hokkaido Gals Are Super Adorable!" },
  "soul-reaper": { name: "Soul Reaper", description: "A captain's white coat with a black diamond hem, two crossed blades, a skull badge, a different sword guard on each corner and a black butterfly. Inspired by: Bleach." },
  "the-almighty": { name: "The Almighty", description: "Living shadow swallowing a white frame, eyes with three pupils opening all through it, and silver crosses above and below. Inspired by: Bleach." },
  "obsidian-relic": { name: "Obsidian relic", description: "Black volcanic glass in large broken plates joined with gold, glass blades at the corners and an amethyst on top." },
  "celestial-prism": { name: "Celestial prism", description: "Crystal prism bevels with a slow starlight refraction and silver astrolabe corners.", animated: true },
  "comet-filigree": { name: "Comet filigree", description: "Midnight enamel with small gold comets along the rail, large ones sweeping round every corner and a sapphire star on top." },
  "sextant-voyage": { name: "Sextant voyage", description: "Sea-blue lacquer with brass stars and a rope edge, a full sextant and spyglass on top and a compass rose below." },
  "zodiac-dial": { name: "Zodiac dial", description: "A brass dial with all twelve signs and a sun face, crescent moons at the corners and a ticked night-blue rail." },
  "eclipse-crown": { name: "Eclipse crown", description: "Black gold with a blazing total eclipse, its phases on both sides, crescent moons at the corners and tiny eclipses along the rail." },
  "brass-orrery": { name: "Brass orrery", description: "Navy enamel with an engraved brass scale, cut gears in the corners, planets on reaching arms and a sun with its orbits on top." },
  "grand-observatory": { name: "Grand observatory", description: "The case's crown: a copper dome with its telescope out and lit windows below, armillary spheres in the corners and gold scrollwork on night blue." },
  "thorn-vine": { name: "Thorn vine", description: "Thorned briars with leaves climbing over wine-red lacquer, large open roses at the corners and a rosebud on top." },
  "candle-vigil": { name: "Candle vigil", description: "Wrought iron with twisted bars and gold clasps, dripping candles with burning flames, a five-armed candelabra on top and wax over the rails." },
  "iron-gate": { name: "Iron gate", description: "Forged iron with a twisted vine, scrollwork and gilded lilies, and a small gate with pillars on top." },
  "reliquary-gold": { name: "Reliquary", description: "Gold and blue enamel set with rubies, emeralds, sapphires and pearls, and a jewelled cross on top." },
  "cathedral-arch": { name: "Cathedral arch", description: "Carved pale stone with pinnacles and flying buttresses, a gothic window with a rose above it and small stained-glass panes all the way round." },
  "thornrose-crown": { name: "Thornrose crown", description: "The case's crown: a gold crown wound with thorns and roses, jewelled rose windows at the corners, a velvet band and falling petals." },
  "walnut-bead": { name: "Walnut bead", description: "Oiled walnut with carved laurel and a bead-and-reel edge, screwed brass campaign corners and a carved crest." },
  "pewter-flute": { name: "Pewter flute", description: "Fluted pewter between twisted and beaded edges, square corner blocks with carved rosettes and a leaf crest." },
  "bronze-laurel": { name: "Bronze laurel", description: "Aged bronze with green patina, a laurel garland bound with ribbon filling the band and a victory wreath on top." },
  "silver-guilloche": { name: "Silver guilloché", description: "Engraved silver waves under blue enamel, a woven silver braid, pearl medallions and a small crown." },
  "acanthus-gilt": { name: "Acanthus giltwood", description: "Fully carved gold: egg-and-dart moulding, beading, large acanthus leaves wrapping the corners and a crest on top." },
  "ebony-inlay": { name: "Ebony inlay", description: "Black ebony with brass lines, shimmering mother-of-pearl diamonds, compass stars in the corners and a pearl fan on top." },
  "verdigris-ribbon": { name: "Verdigris ribbon", description: "Copper gone green with bare metal on the high points, a ribbon wound round a rod, layered rosettes and a big tied bow." },
  "ivory-rocaille": { name: "Ivory rocaille", description: "Cream and pale gold carving with shell corners, curling scrolls and a large shell with a pearl on top." },
  "damascene-steel": { name: "Damascened steel", description: "Heat-blued steel with a raised gold vine and eight-point star medallions on the corners and rails." },
  "grand-salon": { name: "Grand salon", description: "The case's crown: deep carved museum gold with shells, acanthus and a fluted inner edge, and lapis stones above and below." },
  // Season 2: Deep Current.
  "tidepool-glass": { name: "Tidepool", description: "Worn sea glass set in sand, with shells, starfish, coral and a pebble edge." },
  "mariners-rope": { name: "Mariner's rope", description: "Thick three-strand rope lashed to brass cleats on dark oak, a ship's wheel on top and an anchor wound in rope below." },
  "kelp-drift": { name: "Kelp drift", description: "A weathered green rail with broad kelp climbing both sides and five silver fish swimming over the top." },
  "coral-crown": { name: "Coral crown", description: "Branching pink and orange coral, a scallop shell with its pearl, starfish and a sea-green rail edged with pearls." },
  "porthole-brass": { name: "Porthole", description: "Riveted brass and green copper with bolted corner plates, and a porthole with a small boat out at sea." },
  "pearl-nacre": { name: "Pearl & nacre", description: "Mother-of-pearl in shifting colours, strings of pearls between the corners and an open oyster on top.", animated: true },
  "abyssal-lure": { name: "Abyssal lure", description: "Black deep-sea rock with glowing polyps, an anglerfish with its mouth wide open holding its lure, and jellyfish drifting below.", animated: true },
  leviathan: { name: "Leviathan", description: "The season's crown: a hide of large dark scales, tentacles curling from every corner, a trident on top and an eye that looks back." },
};
