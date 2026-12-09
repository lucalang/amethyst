/**
 * Profile showcase cosmetics: banner themes recolour the showcase backdrop, profile frames ornament its edge.
 * Ids are stable and match `cosmetic_items` rows of kind 'profile_banner' / 'profile_frame'. The defaults (the
 * original backdrop, no frame) are free, stored as NULL and not in the catalogue. A new banner needs an entry here
 * (and a `[data-pf-pattern]` block in profile-showcase.css for a new pattern); a new frame needs an entry here and,
 * for a new edge, a `[data-pf-edge]` block. Both need a cosmetic_items row.
 */

export type BannerPattern = "none" | "waves" | "lattice" | "stars" | "rays" | "dots" | "bubbles" | "scales" | "current";
/** Space-separated RGB channels, used directly as the showcase's accent tokens. */
type Rgb = `${number} ${number} ${number}`;
type BannerPalette = { accent: Rgb; soft: Rgb; detail: Rgb };

export const DEFAULT_PROFILE_BANNER = "original";
export const PROFILE_BANNERS = {
  original: { name: "Original", description: "The showcase’s own backdrop, tinted by your avatar and lit by your site theme.", palette: null, pattern: "none" },
  "banner-tidepool": {
    name: "Tidepool",
    description: "Sea-glass teal with coral highlights and slow ripples across the wall.",
    palette: { accent: "38 178 178", soft: "120 214 208", detail: "255 150 112" },
    pattern: "waves",
  },
  "banner-verdant": {
    name: "Verdant",
    description: "Fresh greens with a pale gold glow and a fine garden lattice.",
    palette: { accent: "76 170 98", soft: "150 210 140", detail: "226 192 84" },
    pattern: "lattice",
  },
  "banner-nocturne": {
    name: "Nocturne",
    description: "Deep indigo lighting with candle-gold details and a scatter of stars.",
    palette: { accent: "96 112 240", soft: "156 168 250", detail: "236 200 120" },
    pattern: "stars",
  },
  "banner-rosewood": {
    name: "Rosewood",
    description: "Warm rose and orchid tones fanning out like stage light.",
    palette: { accent: "222 88 134", soft: "240 152 180", detail: "180 132 246" },
    pattern: "rays",
  },
  "banner-aurum": {
    name: "Aurum",
    description: "Burnished gold with a violet undertone and an embossed dot grid.",
    palette: { accent: "200 150 52", soft: "228 196 120", detail: "150 110 220" },
    pattern: "dots",
  },
  "banner-prismatic": {
    name: "Prismatic",
    description: "Opal pink and sky blue split by rays of refracted light. Found only in cases.",
    palette: { accent: "232 121 249", soft: "125 211 252", detail: "253 230 138" },
    pattern: "rays",
    source: "case",
  },
  "banner-exalted": {
    name: "Exalted",
    description: "Pale gold radiance under a field of white stars. Found only in cases.",
    palette: { accent: "234 179 8", soft: "254 240 138", detail: "255 255 255" },
    pattern: "stars",
    source: "case",
  },
  "banner-amethyst": {
    name: "Amethyst Crown",
    description: "Deep royal violet with a faceted crystal lattice, the rarest case reward.",
    palette: { accent: "157 78 221", soft: "199 160 255", detail: "240 171 252" },
    pattern: "lattice",
    source: "case",
  },
  "banner-starfall": {
    name: "Starfall",
    description: "Midnight navy with brass-gold stars falling across the wall. From the Star Case.",
    palette: { accent: "86 120 220", soft: "150 176 240", detail: "232 184 74" },
    pattern: "stars",
    source: "case",
  },
  "banner-brass-dial": {
    name: "Brass Dial",
    description: "Polished brass light fanning out like the face of an astronomical clock. From the Star Case.",
    palette: { accent: "200 146 40", soft: "240 206 128", detail: "110 140 230" },
    pattern: "rays",
    source: "case",
  },
  "banner-orrery": {
    name: "Orrery",
    description: "Deep sky blue with gilded planets set in an engraved dot grid. From the Star Case.",
    palette: { accent: "64 96 200", soft: "232 184 74", detail: "255 241 196" },
    pattern: "dots",
    source: "case",
  },
  "banner-velvet-rose": {
    name: "Velvet Rose",
    description: "Wine-red velvet with rose light fanning across it. From the Rose Case.",
    palette: { accent: "190 18 60", soft: "244 114 150", detail: "232 184 74" },
    pattern: "rays",
    source: "case",
  },
  "banner-cathedral": {
    name: "Cathedral Glass",
    description: "Rose and sapphire glass behind leaded tracery. From the Rose Case.",
    palette: { accent: "159 18 57", soft: "120 150 230", detail: "253 186 116" },
    pattern: "lattice",
    source: "case",
  },
  "banner-thornrose": {
    name: "Thornrose",
    description: "Black-wine depths with gold and rose petals drifting in slow waves. From the Rose Case.",
    palette: { accent: "225 29 72", soft: "253 164 175", detail: "232 184 74" },
    pattern: "waves",
    source: "case",
  },
  // Season 2: Deep Current.
  "banner-shallows": {
    name: "Shallows",
    description: "Clear turquoise water over pale sand, with sunlight rippling across it.",
    palette: { accent: "26 182 176", soft: "128 226 214", detail: "238 206 140" },
    pattern: "waves",
    source: "season",
  },
  "banner-kelp-forest": {
    name: "Kelp Forest",
    description: "Green-gold light slanting through swaying kelp.",
    palette: { accent: "88 150 64", soft: "176 210 120", detail: "222 196 90" },
    pattern: "current",
    source: "season",
  },
  "banner-coral-reef": {
    name: "Coral Reef",
    description: "Living coral pink against lagoon teal, bubbles rising through it.",
    palette: { accent: "240 104 130", soft: "255 176 188", detail: "42 170 184" },
    pattern: "bubbles",
    source: "season",
  },
  "banner-pearl-diver": {
    name: "Pearl Diver",
    description: "Lilac nacre and pearl white, layered like the inside of a shell.",
    palette: { accent: "150 128 214", soft: "214 204 246", detail: "160 226 218" },
    pattern: "scales",
    source: "season",
  },
  "banner-storm-front": {
    name: "Storm Front",
    description: "Slate-grey squalls split by flashes of yellow lightning.",
    palette: { accent: "96 120 150", soft: "160 180 204", detail: "250 214 70" },
    pattern: "rays",
    source: "season",
  },
  "banner-lighthouse": {
    name: "Lighthouse Beam",
    description: "A warm lamp sweeping its beam across a blue night sea.",
    palette: { accent: "52 92 190", soft: "132 164 236", detail: "255 206 90" },
    pattern: "rays",
    source: "season",
  },
  "banner-sunken-gold": {
    name: "Sunken Gold",
    description: "Treasure gold glinting through deep teal water, scaled like old coins.",
    palette: { accent: "214 168 64", soft: "236 210 140", detail: "30 140 140" },
    pattern: "scales",
    source: "season",
  },
  "banner-midnight-zone": {
    name: "Midnight Zone",
    description: "The black-blue deep, lit only by drifting bioluminescent specks.",
    palette: { accent: "40 190 180", soft: "120 236 222", detail: "150 120 240" },
    pattern: "stars",
    source: "season",
  },
  "banner-tidecaller": {
    name: "Tidecaller",
    description: "Indigo and aqua currents pulling in long, slow curves.",
    palette: { accent: "84 96 220", soft: "150 164 246", detail: "80 220 220" },
    pattern: "current",
    source: "season",
  },
  "banner-abyssal": {
    name: "Abyssal Glow",
    description: "Black-violet depths with magenta glow rising in bubbles from below.",
    palette: { accent: "190 70 210", soft: "226 150 240", detail: "70 230 214" },
    pattern: "bubbles",
    source: "season",
  },
} as const satisfies Record<string, { name: string; description: string; palette: BannerPalette | null; pattern: BannerPattern; source?: "case" | "season" }>;

export type ProfileBannerId = keyof typeof PROFILE_BANNERS;
/** The banner themes sold as cosmetics (everything except the free default). */
export type ProfileBannerItemId = Exclude<ProfileBannerId, typeof DEFAULT_PROFILE_BANNER>;
export const PROFILE_BANNER_IDS = Object.keys(PROFILE_BANNERS) as ProfileBannerId[];
export const PROFILE_BANNER_ITEM_IDS = PROFILE_BANNER_IDS.filter((id): id is ProfileBannerItemId => id !== DEFAULT_PROFILE_BANNER);
export const isProfileBannerItemId = (value: unknown): value is ProfileBannerItemId => PROFILE_BANNER_ITEM_IDS.includes(value as ProfileBannerItemId);
/** A stored banner id (NULL = default) as a known theme. */
export const toProfileBanner = (value: unknown): ProfileBannerId => (isProfileBannerItemId(value) ? value : DEFAULT_PROFILE_BANNER);

/** Showcase-scoped theme tokens for a banner; the default keeps the site theme's own. */
export function profileBannerStyle(id: ProfileBannerId): Record<string, string> | undefined {
  const palette: BannerPalette | null = PROFILE_BANNERS[id].palette;
  if (!palette) return undefined;
  return {
    "--accent-rgb": palette.accent,
    "--accent-soft-rgb": palette.soft,
    "--rose-rgb": palette.detail,
    "--amethyst": `rgb(${palette.accent})`,
  };
}

export type FrameEdge = "double" | "stepped" | "dotted" | "dashed";
export type FrameMetal = "gilt" | "silver" | "bronze" | "accent" | "iron" | "rose" | "pearl" | "verdigris";
/** Corner ornament in a 48×48 box with the outer corner at 0,0 (mirrored for the other corners). */
type FrameCorner = { lines: string; gem: string };

export const PROFILE_FRAMES = {
  "profile-frame-filigree": {
    name: "Gilded filigree",
    description: "Curling gold scrollwork at each corner with a fine double rule between.",
    metal: "gilt",
    edge: "double",
    corner: {
      lines: "M3 46V15C3 8.4 8.4 3 15 3h31M9 46V20c0-6.1 4.9-11 11-11h26M9 31c5.5 0 8.5 2.8 8.5 6.6 0 3-2.6 4.6-5 3.4M31 9c0 5.5 2.8 8.5 6.6 8.5 3 0 4.6-2.6 3.4-5",
      gem: "M20 14.5l5.5 5.5-5.5 5.5-5.5-5.5z",
    },
  },
  "profile-frame-deco": {
    name: "Silver deco",
    description: "Stepped silver brackets and a quarter fan, framed by a tiered rule.",
    metal: "silver",
    edge: "stepped",
    corner: {
      lines: "M3 46V3h43M8 46V8h38M13 32V13h19M13 13l9 9M13 24a11 11 0 0 1 11-11M13 19a6 6 0 0 1 6-6",
      gem: "M25 21l4 4-4 4-4-4z",
    },
  },
  "profile-frame-briar": {
    name: "Bronze briar",
    description: "A bronze vine with small leaves and berries, joined by a beaded edge.",
    metal: "bronze",
    edge: "dotted",
    corner: {
      lines: "M5 46C5 22 22 5 46 5M11 33c-4.4-1-6.6-4-5.6-8.4 3.4.2 6.4 3.4 5.6 8.4zM33 11c-1-4.4-4-6.6-8.4-5.6.2 3.4 3.4 6.4 8.4 5.6zM17 21c-3.6-3.2-3.8-7.2-.8-10.4 3 3 3.2 7.2.8 10.4zM21 17c-3.2-3.6-7.2-3.8-10.4-.8 3 3 7.2 3.2 10.4.8z",
      gem: "M12 20a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0zM20 12a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0z",
    },
  },
  "profile-frame-runic": {
    name: "Rune ward",
    description: "Angular wards and a glowing keystone at each corner, in your banner’s colour.",
    metal: "accent",
    edge: "dashed",
    corner: {
      lines: "M3 27V3h24M3 35v11M35 3h11M9 9h10M9 9v10M31 9h6M9 31v6M41 3v5M3 41h5",
      gem: "M17 11l6 6-6 6-6-6z",
    },
  },
  "profile-frame-starfiligree": {
    name: "Star filigree",
    description: "Gold scrollwork curling round a four-point star at each corner, with a double rule. From the Star Case.",
    metal: "gilt",
    edge: "double",
    corner: {
      lines:
        "M3 46V13C3 7.5 7.5 3 13 3h33M9 46V19c0-5.5 4.5-10 10-10h27M9 34c6 0 9.5 2.6 9.5 6.4 0 2.8-2.4 4.2-4.6 3.2M34 9c0 6 2.6 9.5 6.4 9.5 2.8 0 4.2-2.4 3.2-4.6M14 30c3.4-.4 5-2.4 4.6-5.4M30 14c-.4 3.4-2.4 5-5.4 4.6M30 26l3 3M26 30l3 3",
      gem: "M21 12.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z",
    },
  },
  "profile-frame-astrolabe": {
    name: "Astrolabe",
    description: "An engraved brass dial with a star pointer at each corner, framed by a stepped rule. From the Star Case.",
    metal: "gilt",
    edge: "stepped",
    corner: {
      lines:
        "M3 46V3h43M28 8h18M8 28v18M7 18a11 11 0 1 0 22 0a11 11 0 1 0-22 0M11 18a7 7 0 1 0 14 0a7 7 0 1 0-14 0M18 5v3M31 18h-3M18 31v-3M5 18h3M27.2 8.8l-2.1 2.1M27.2 27.2l-2.1-2.1M8.8 27.2l2.1-2.1M8.8 8.8l2.1 2.1M18 18l8.5-8.5",
      gem: "M18 15.6a2.4 2.4 0 1 0 0 4.8a2.4 2.4 0 1 0 0-4.8zM26.5 7l1.2 2.5 2.5 1.2-2.5 1.2-1.2 2.5-1.2-2.5-2.5-1.2 2.5-1.2z",
    },
  },
  "profile-frame-eclipse": {
    name: "Eclipse",
    description: "A black sun in a gold corona at each corner, crescent moons along a beaded rule. From the Star Case.",
    metal: "gilt",
    edge: "dotted",
    corner: {
      lines:
        "M3 46V30M30 3h16M15 1.5v4.5M28.5 15H24M15 28.5V24M1.5 15H6M24.5 5.5l-3.2 3.2M24.5 24.5l-3.2-3.2M5.5 24.5l3.2-3.2M5.5 5.5l3.2 3.2M19.6 2.4l-.9 3M27.6 10.4l-3 .9M27.6 19.6l-3-.9M19.6 27.6l-.9-3M10.4 27.6l.9-3M2.4 19.6l3-.9M2.4 10.4l3 .9M10.4 2.4l.9 3M15 7.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 1 0 0-15zM37 6.5a4.5 4.5 0 1 0 4.5 6.2a3.6 3.6 0 1 1-4.5-6.2zM6.5 37a4.5 4.5 0 1 0 6.2 4.5a3.6 3.6 0 1 1-6.2-4.5z",
      gem: "M15 10a5 5 0 1 0 0 10a5 5 0 1 0 0-10z",
    },
  },
  "profile-frame-thornvine": {
    name: "Thorn vine",
    description: "A rose-gold briar with sharp thorns and a rose at each corner, joined by a beaded edge. From the Rose Case.",
    metal: "rose",
    edge: "dotted",
    corner: {
      lines:
        "M5 46C5 22 22 5 46 5M7.4 33.5l-4.2-1.6M9.6 25.4l-4-2.6M13.6 18.3l-3.4-3.4M18.3 13.6l-3.4-3.4M25.4 9.6l-2.6-4M33.5 7.4l-1.6-4.2M11 38c4-1.4 6.6-.2 7.4 3.2-3.6 1.2-6.2 0-7.4-3.2zM38 11c-1.4 4-.2 6.6 3.2 7.4 1.2-3.6 0-6.2-3.2-7.4z",
      gem: "M17.5 11.5c3.4 0 6 2.6 6 6s-2.6 6-6 6-6-2.6-6-6 2.6-6 6-6zM17.5 14.2c-1.6 0-2.8 1.4-2.6 3 1.2-.6 2.6-.4 3.4.6.6-1.6-.2-3.4-.8-3.6z",
    },
  },
  "profile-frame-ironwork": {
    name: "Ironwork",
    description: "Black wrought-iron scrolls with a fleur-de-lis at each corner and a stepped rule. From the Rose Case.",
    metal: "iron",
    edge: "stepped",
    corner: {
      lines:
        "M3 46V3h43M9 46V9h37M9 34c7 0 10.5-3.4 10.5-8.4 0-3.8-3-5.4-5.4-4.2-1.8.9-1.6 3.4.4 3.6M34 9c0 7-3.4 10.5-8.4 10.5-3.8 0-5.4-3-4.2-5.4.9-1.8 3.4-1.6 3.6.4M23 23c-3-4.6-2.4-8.6 1.6-11.6M23 23c-4.6-3-8.6-2.4-11.6 1.6M23 23l9 9M29 32h6M32 29v6",
      gem: "M23 15.4c2 2.4 2 5.2 0 7.6-2-2.4-2-5.2 0-7.6zM15.4 23c2.4-2 5.2-2 7.6 0-2.4 2-5.2 2-7.6 0z",
    },
  },
  "profile-frame-reliquary": {
    name: "Reliquary",
    description: "Gold-leaf reliquary corners set with a ruby cabochon and pearls, framed by a double rule. From the Rose Case.",
    metal: "gilt",
    edge: "double",
    corner: {
      lines:
        "M3 46V3h43M8 46V8h38M8 28h5c3 0 5-2 5-5v-1c0-2 2-4 4-4h1c3 0 5-2 5-5V8M13 8c0 2.8 2.2 5 5 5M8 13c2.8 0 5 2.2 5 5M33 8v4M38 8v2.5M42 8v1.5M8 33h4M8 38h2.5M8 42h1.5",
      gem: "M18 13a5 5 0 1 0 0 10a5 5 0 1 0 0-10zM33 13.4a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8zM13.4 33a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0z",
    },
  },
  // Season 2: Deep Current.
  "profile-frame-shell": {
    name: "Scallop shell",
    description: "A ribbed scallop shell at each corner with a pearl in its hinge, framed by a double rule.",
    metal: "pearl",
    edge: "double",
    corner: {
      lines: "M3 46V20M20 3h26M6 6l14 2M6 6l12 6M6 6l9 9M6 6l6 12M6 6l2 14M20 8a14 14 0 0 1-12 12",
      gem: "M5 2.6a2.4 2.4 0 1 0 0 4.8a2.4 2.4 0 1 0 0-4.8z",
    },
  },
  "profile-frame-wave": {
    name: "Breaking wave",
    description: "A curling wave crest breaking into foam at each corner, in your banner’s colour.",
    metal: "accent",
    edge: "dashed",
    corner: {
      lines: "M3 46V26M26 3h20M3 26C3 12 12 3 26 3M8 30c0-12 7-19 18-19c-5 2-8 6-7 10c1 3 5 3 6 0M8 38c0-6 2-8 5-9",
      gem: "M27 19.6a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8zM31 15.6a1 1 0 1 0 0 2a1 1 0 1 0 0-2zM30.4 21.6a.8.8 0 1 0 0 1.6a.8.8 0 1 0 0-1.6z",
    },
  },
  "profile-frame-anchor": {
    name: "Anchor & rope",
    description: "A bronze anchor at each corner with rope coiled along a beaded edge.",
    metal: "bronze",
    edge: "dotted",
    corner: {
      lines: "M3 46V3h43M14 9v22M9 14h10M7 25c1 6 13 6 14 0M5 27l2-3 2 3M19 27l2-3 2 3M24 7c3 0 4 2 6 2s3-2 6-2s4 2 6 2M7 24c0 3 2 4 2 6s-2 3-2 6s2 4 2 6",
      gem: "M14 5.4a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6z",
    },
  },
  "profile-frame-coral": {
    name: "Coral branch",
    description: "Rose-gold coral branching out of each corner, its tips beaded, on a dotted rule.",
    metal: "rose",
    edge: "dotted",
    corner: {
      lines: "M3 3c8 6 10 12 10 22M8 7c4 0 8-1 12-5M10 12c5 2 10 2 16-1M13 18c-3 2-5 5-6 9M13 25c3 2 4 5 4 9M20 2c2 0 4 1 5 3",
      gem: "M26 9.6a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2zM5.6 27a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0zM15.4 34a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z",
    },
  },
  "profile-frame-compass": {
    name: "Compass rose",
    description: "A gilt compass rose in each corner, its north point gem-set, on a stepped rule.",
    metal: "gilt",
    edge: "stepped",
    corner: {
      lines: "M3 46V3h43M17 5l3 12l12 3l-12 3l-3 12l-3-12l-12-3l12-3zM17 11l1.5 7.5M23 20l-4.5 1.5M17 29l-1.5-7.5M11 20l4.5-1.5M10 13l5 5M24 13l-5 5M24 27l-5-5M10 27l5-5",
      gem: "M17 3.2l1.6 4.4h-3.2z",
    },
  },
  "profile-frame-porthole": {
    name: "Porthole",
    description: "A riveted brass porthole at each corner with sea-blue glass, framed by a double rule.",
    metal: "bronze",
    edge: "double",
    corner: {
      lines: "M3 46V30M30 3h16M16 4a12 12 0 1 0 0 24a12 12 0 1 0 0-24zM16 7.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17zM16 2.6v1.4M28 16h1.4M16 29.4V28M2.6 16H4M24.5 7.5l1-1M24.5 24.5l1 1M7.5 24.5l-1 1M7.5 7.5l-1-1",
      gem: "M16 9a7 7 0 1 0 0 14a7 7 0 1 0 0-14z",
    },
  },
  "profile-frame-trident": {
    name: "Trident",
    description: "A gold trident rising from crested foam at each corner, on a double rule.",
    metal: "gilt",
    edge: "double",
    corner: {
      lines: "M3 46V3h43M8 8l20 20M8 18c0 4 2 8 8 8M18 8c4 0 8 2 8 8M8 18l-3-2M18 8l-2-3M30 30c3-2 6-1 8 1c1-3 4-4 7-3",
      gem: "M5 5l5 1.6l-3.4 3.4z",
    },
  },
  "profile-frame-kraken": {
    name: "Kraken",
    description: "Iron-dark tentacles curling out of each corner, suckers glowing crimson, on a stepped rule.",
    metal: "iron",
    edge: "stepped",
    corner: {
      lines: "M3 3c6 2 9 8 8 15c-1 5-5 7-8 5c-2-2 0-5 2-4M3 3c2 6 8 9 15 8c5-1 7-5 5-8c-2-2-5 0-4 2M3 3c10 4 16 12 18 24c1 6-2 10-6 9c-3-1-2-5 1-4",
      gem: "M9.4 13a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0zM13 9.4a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0zM16.2 21a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0z",
    },
  },
} as const satisfies Record<string, { name: string; description: string; metal: FrameMetal; edge: FrameEdge; corner: FrameCorner }>;

export type ProfileFrameId = keyof typeof PROFILE_FRAMES;
export const PROFILE_FRAME_IDS = Object.keys(PROFILE_FRAMES) as ProfileFrameId[];
export const isProfileFrameId = (value: unknown): value is ProfileFrameId => typeof value === "string" && Object.hasOwn(PROFILE_FRAMES, value);
export const toProfileFrame = (value: unknown): ProfileFrameId | null => (isProfileFrameId(value) ? value : null);

/** Catalogue sources: sold for coins unless the banner says otherwise. */
export const PROFILE_BANNER_ITEMS = Object.fromEntries(
  PROFILE_BANNER_ITEM_IDS.map((id) => {
    const banner = PROFILE_BANNERS[id];
    return [id, { name: banner.name, description: banner.description, source: "source" in banner ? banner.source : ("shop" as const) }];
  }),
) as Record<ProfileBannerItemId, { name: string; description: string; source: "shop" | "case" | "season" }>;
const SEASON_PROFILE_FRAMES: readonly ProfileFrameId[] = [
  "profile-frame-shell",
  "profile-frame-wave",
  "profile-frame-anchor",
  "profile-frame-coral",
  "profile-frame-compass",
  "profile-frame-porthole",
  "profile-frame-trident",
  "profile-frame-kraken",
];
const CASE_PROFILE_FRAMES: readonly ProfileFrameId[] = [
  "profile-frame-starfiligree",
  "profile-frame-astrolabe",
  "profile-frame-eclipse",
  "profile-frame-thornvine",
  "profile-frame-ironwork",
  "profile-frame-reliquary",
];
export const PROFILE_FRAME_ITEMS = Object.fromEntries(
  PROFILE_FRAME_IDS.map((id) => [
    id,
    {
      name: PROFILE_FRAMES[id].name,
      description: PROFILE_FRAMES[id].description,
      source: CASE_PROFILE_FRAMES.includes(id) ? ("case" as const) : SEASON_PROFILE_FRAMES.includes(id) ? ("season" as const) : ("shop" as const),
    },
  ]),
) as Record<ProfileFrameId, { name: string; description: string; source: "shop" | "case" | "season" }>;
