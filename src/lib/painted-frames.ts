/**
 * Artwork frames rendered in Blender. Each has these files in `public/frames/v1`, once for portrait
 * (2:3) covers and once for square ones (`-sq`): the frame at 1200px and 480px (`-s`), a height map
 * (`-z`) the 3D viewer sculpts it from and, with `glow`, its light on its own (`-g`) and the
 * frame without that light for the 3D viewer (`-d`), where the glow must not turn solid.
 * The picture is 1.6 art widths wide with the art centred in it. Files never change: new renders get a new folder.
 */
export type PaintedFrame = {
  /** How far it sticks out past the art at the sides, top and bottom, in art widths. */
  reach: readonly [side: number, top: number, bottom: number];
  glow?: boolean;
  /** Colours mixed into the 3D viewer's two rim lights, and how strongly. */
  light: { a: number; b: number; mix: number };
};

export const PAINTED_FRAMES = {
  "abyssal-lure": { reach: [0.21, 0.33, 0.2], glow: true, light: { a: 0x5af0e0, b: 0x1a2440, mix: 0.7 } },
  "acanthus-gilt": { reach: [0.18, 0.24, 0.18], light: { a: 0xf6e4ae, b: 0xc89c50, mix: 0.5 } },
  afterimage: { reach: [0.11, 0.27, 0.23], glow: true, light: { a: 0x7dff6a, b: 0xff3fd2, mix: 0.6 } },
  amethyst: { reach: [0.13, 0.22, 0.13], light: { a: 0xa77bff, b: 0xf0abfc, mix: 0.5 } },
  "brass-orrery": { reach: [0.19, 0.23, 0.18], light: { a: 0xe8b84a, b: 0xffc89a, mix: 0.55 } },
  "bridal-bouquet": { reach: [0.14, 0.26, 0.34], light: { a: 0xfff4d6, b: 0xe8638f, mix: 0.5 } },
  "bronze-laurel": { reach: [0.17, 0.24, 0.17], light: { a: 0xe8b886, b: 0x7ab8a0, mix: 0.45 } },
  "candle-vigil": { reach: [0.17, 0.32, 0.12], glow: true, light: { a: 0xff9a20, b: 0xfff6c0, mix: 0.6 } },
  "cathedral-arch": { reach: [0.12, 0.35, 0.12], glow: true, light: { a: 0xff7a98, b: 0x8fb8ff, mix: 0.55 } },
  "comet-filigree": { reach: [0.12, 0.22, 0.13], glow: true, light: { a: 0xe8b84a, b: 0x7f9cff, mix: 0.55 } },
  constellation: { reach: [0.15, 0.22, 0.17], glow: true, light: { a: 0x818cf8, b: 0xfde68a, mix: 0.55 } },
  "coral-crown": { reach: [0.22, 0.24, 0.21], light: { a: 0x2a8a9a, b: 0xff9aa8, mix: 0.6 } },
  "damascene-steel": { reach: [0.12, 0.19, 0.15], light: { a: 0x7a9ae0, b: 0xe8c46a, mix: 0.5 } },
  "demon-wing": { reach: [0.28, 0.37, 0.25], glow: true, light: { a: 0xff2e88, b: 0x19e3c8, mix: 0.65 } },
  "ebony-inlay": { reach: [0.13, 0.26, 0.17], light: { a: 0xe9d3a4, b: 0xbfd0e0, mix: 0.4 } },
  "eclipse-crown": { reach: [0.16, 0.3, 0.16], glow: true, light: { a: 0xffb020, b: 0xfff1b8, mix: 0.6 } },
  "fallen-halo": { reach: [0.23, 0.25, 0.26], glow: true, light: { a: 0xfff1b8, b: 0xffffff, mix: 0.6 } },
  "five-ribbons": { reach: [0.18, 0.28, 0.26], light: { a: 0xf5bfd0, b: 0xf6c344, mix: 0.5 } },
  "frost-glam": { reach: [0.16, 0.33, 0.15], glow: true, light: { a: 0x9fd3f5, b: 0xff8cc4, mix: 0.55 } },
  gilt: { reach: [0.04, 0.04, 0.03], light: { a: 0xffd59a, b: 0xfff1d6, mix: 0.65 } },
  "golden-arrow": { reach: [0.27, 0.34, 0.11], light: { a: 0xe5b53a, b: 0xc77ae0, mix: 0.6 } },
  "grand-observatory": { reach: [0.14, 0.34, 0.14], glow: true, light: { a: 0xe8b84a, b: 0x8fb8ff, mix: 0.65 } },
  "grand-salon": { reach: [0.16, 0.28, 0.23], light: { a: 0xfbebbb, b: 0x9a4430, mix: 0.55 } },
  "hollow-fang": { reach: [0.27, 0.35, 0.29], light: { a: 0xefe6d2, b: 0xd63a34, mix: 0.35 } },
  "iron-gate": { reach: [0.17, 0.33, 0.17], light: { a: 0x9a92a6, b: 0xe8b84a, mix: 0.45 } },
  "ivory-rocaille": { reach: [0.14, 0.26, 0.19], light: { a: 0xfbf2d6, b: 0xe8dcc4, mix: 0.45 } },
  "kagune-coil": { reach: [0.29, 0.25, 0.27], glow: true, light: { a: 0xd81d35, b: 0x2a0a0e, mix: 0.6 } },
  "kelp-drift": { reach: [0.3, 0.22, 0.15], light: { a: 0x2c8a5a, b: 0xd2cc62, mix: 0.55 } },
  "koi-rail": { reach: [0.2, 0.27, 0.23], light: { a: 0x8fd4ec, b: 0xff9a5a, mix: 0.45 } },
  "lavender-north": { reach: [0.25, 0.28, 0.22], glow: true, light: { a: 0xa58bf0, b: 0xff9a4a, mix: 0.5 } },
  leviathan: { reach: [0.27, 0.32, 0.28], glow: true, light: { a: 0x5af0e0, b: 0x8a5aaa, mix: 0.7 } },
  "mariners-rope": { reach: [0.1, 0.29, 0.27], light: { a: 0xecd49c, b: 0x5a4632, mix: 0.4 } },
  "neon-marquee": { reach: [0.09, 0.27, 0.09], glow: true, light: { a: 0xf472b6, b: 0x67e8f9, mix: 0.6 } },
  moonshot: { reach: [0.13, 0.36, 0.14], glow: true, light: { a: 0xffe32e, b: 0x3af0ff, mix: 0.5 } },
  "obsidian-relic": { reach: [0.14, 0.27, 0.14], light: { a: 0xc9b8ff, b: 0xe8b860, mix: 0.4 } },
  "pearl-nacre": { reach: [0.1, 0.22, 0.17], glow: true, light: { a: 0xf0e8ff, b: 0xb8cadc, mix: 0.5 } },
  "pewter-flute": { reach: [0.12, 0.24, 0.19], light: { a: 0xdfe6ee, b: 0x9aa6b8, mix: 0.4 } },
  "pixel-quest": { reach: [0.21, 0.33, 0.21], light: { a: 0xa78bfa, b: 0xfbbf24, mix: 0.5 } },
  "porthole-brass": { reach: [0.09, 0.32, 0.1], glow: true, light: { a: 0xfff0b8, b: 0x1a4a6a, mix: 0.5 } },
  "pressed-diary": { reach: [0.08, 0.18, 0.16], light: { a: 0xf2a5b8, b: 0xfff1d6, mix: 0.5 } },
  "reliquary-gold": { reach: [0.14, 0.31, 0.17], light: { a: 0xe8b84a, b: 0xe11d48, mix: 0.55 } },
  "sakura-storm": { reach: [0.19, 0.26, 0.25], light: { a: 0xf08db0, b: 0xffe5ec, mix: 0.5 } },
  "sextant-voyage": { reach: [0.15, 0.31, 0.17], glow: true, light: { a: 0xe8b84a, b: 0x4a8ac8, mix: 0.5 } },
  "silver-guilloche": { reach: [0.12, 0.24, 0.13], light: { a: 0xdfe8f5, b: 0x5a84c4, mix: 0.5 } },
  "sonata-keys": { reach: [0.21, 0.28, 0.24], light: { a: 0x8bbcf0, b: 0xffd6e4, mix: 0.5 } },
  "spider-lily": { reach: [0.3, 0.32, 0.34], glow: true, light: { a: 0xff3b4a, b: 0xf2e6dc, mix: 0.6 } },
  "stained-prelude": { reach: [0.1, 0.3, 0.17], light: { a: 0x7fb2f0, b: 0xf59ac0, mix: 0.55 } },
  "summer-fireworks": { reach: [0.27, 0.25, 0.29], glow: true, light: { a: 0xffb03a, b: 0xff8ac4, mix: 0.6 } },
  "tsuba-guard": { reach: [0.13, 0.32, 0.25], light: { a: 0xff7a1a, b: 0xefe4cc, mix: 0.55 } },
  "soul-reaper": { reach: [0.26, 0.35, 0.2], light: { a: 0xffffff, b: 0xf08a3c, mix: 0.4 } },
  "the-almighty": { reach: [0.28, 0.37, 0.29], glow: true, light: { a: 0xb03a4a, b: 0xdfe6f4, mix: 0.5 } },
  "thorn-vine": { reach: [0.18, 0.28, 0.17], light: { a: 0xe11d48, b: 0x6f9a5e, mix: 0.5 } },
  "thornrose-crown": { reach: [0.21, 0.27, 0.25], light: { a: 0xe11d48, b: 0xe8b84a, mix: 0.65 } },
  "tidepool-glass": { reach: [0.2, 0.22, 0.17], light: { a: 0x5ad6c8, b: 0xffb48a, mix: 0.5 } },
  "verdigris-ribbon": { reach: [0.13, 0.2, 0.12], light: { a: 0xf6c29a, b: 0x7ab8a0, mix: 0.5 } },
  "walnut-bead": { reach: [0.1, 0.18, 0.14], light: { a: 0xe9d3a4, b: 0xa06c44, mix: 0.4 } },
  "zipper-rush": { reach: [0.17, 0.27, 0.16], glow: true, light: { a: 0x8a2cdf, b: 0xe5b53a, mix: 0.6 } },
  "zodiac-dial": { reach: [0.13, 0.34, 0.17], light: { a: 0xe8b84a, b: 0xa8c8ff, mix: 0.5 } },
} as const satisfies Record<string, PaintedFrame>;
export type PaintedFrameId = keyof typeof PAINTED_FRAMES;

export const isPaintedFrame = (id: string): id is PaintedFrameId => Object.hasOwn(PAINTED_FRAMES, id);
export const paintedFrame = (id: PaintedFrameId): PaintedFrame => PAINTED_FRAMES[id];

/** Size of the picture relative to the art, by cover shape. */
export const PAINTED_WIDTH = 1.6;
export const paintedHeight = (square: boolean) => (square ? 26 / 15 : 67 / 45);

export type PaintedPart = "" | "-s" | "-z" | "-g" | "-d";
export const paintedSrc = (id: PaintedFrameId, square: boolean, part: PaintedPart = "") => `/frames/v1/${id}${square ? "-sq" : ""}${part}.webp`;

/** Real covers stay (almost) full size; tiles are small previews that must keep inside their box. */
export type PaintedFit = "cover" | "tile";

/**
 * How much a framed cover shrinks, and around which height (percent of the cover).
 * Tiles keep ornaments clear of everything around them. Covers barely shrink: ornaments may reach
 * over the gap to the next cover, and `drop` (in cover widths) moves the title below them instead.
 */
export function paintedFit(id: PaintedFrameId, fit: PaintedFit): { scale: number; origin: number; drop: number } {
  const [side, top, bottom] = PAINTED_FRAMES[id].reach;
  if (fit === "cover") {
    const size = Math.max(0.9, Math.min(1, (1 + 2 * 0.18) / (1 + 2 * side)));
    return { scale: size, origin: 50, drop: Math.max(0, size * bottom - (1 - size) / 2 - 0.06) };
  }
  const [height, roomAbove, roomBelow] = [1.5, 0.14, 0.09];
  const scale = Math.min(1, (1 + 2 * 0.12) / (1 + 2 * side), (height + roomAbove + roomBelow) / (height + top + bottom));
  // Room left over below once shrunk around the centre; a negative one is made up by moving the centre up.
  const spare = (edge: number, room: number) => height / 2 + room - scale * (height / 2 + edge);
  const shift = Math.min(0, spare(bottom, roomBelow)) - Math.min(0, spare(top, roomAbove));
  return { scale, origin: scale === 1 ? 50 : 50 + (shift / (1 - scale) / height) * 100, drop: 0 };
}
