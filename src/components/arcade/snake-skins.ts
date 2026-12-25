import type { RibbonShape } from "./snake-ribbon";
import { toRgb } from "./engine";
import { HALF, markFinder, poseFinder, type Pattern } from "./snake-marks";
import type { BodySpec, SnakeTheme } from "./snake-look";

/**
 * Snake skins as surfaces. A skin is a function from a place on the snake (how far along, how far to the side) to a color.
 * One cell of body is worked out dot by dot in the art style and kept as a small picture, one for each way a cell can lie
 * (four straights, eight bends), so the pattern follows every bend exactly and drawing a long snake stays cheap.
 */

type Ctx = CanvasRenderingContext2D;
type Rgb = readonly [number, number, number];
export type Rich = Exclude<Pattern, "spots">;

const TAU = Math.PI * 2;
const rnd = (n: number) => (Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0) / 4294967296;
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const wrap = (n: number, m: number) => ((n % m) + m) % m;

/** Smooth noise from 0 to 1 that repeats every `loop` steps along x. */
function noise(x: number, y: number, loop: number, seed: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const at = (i: number, j: number) => rnd(wrap(i, loop) * 374 + j * 6683 + seed * 911);
  const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
  const low = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
  return top + (low - top) * sy;
}
const cloud = (x: number, y: number, loop: number, seed: number) => noise(x, y, loop, seed) * 0.62 + noise(x * 2, y * 2, loop * 2, seed + 7) * 0.38;

// ---------------------------------------------------------------------------
// Patterns
// ---------------------------------------------------------------------------

/** The colors of every skin, for the first snake and its partner; the first one is the ground color. */
export const SKIN_TONES: Record<Rich, [string[], string[]]> = {
  // coral, cream, deep line, blush
  bands: [["#ff7757", "#fff0d2", "#b3303a", "#ffa27c"], ["#1fa596", "#e6fff6", "#0c5a64", "#5fd0bb"]],
  // white, stripe, fine stripe, stripe shadow
  diagonal: [["#fdf6f3", "#e3203a", "#ff8a98", "#a80f2c"], ["#f1f7ff", "#2474de", "#86bbf6", "#124a9c"]],
  // night, gold, light gold, dark gold, haze
  stripe: [["#2b2d7c", "#f6bd31", "#fff0a6", "#141440", "#4a4fb4"], ["#6d2a64", "#4fd9ee", "#d6fbff", "#34102f", "#a04a92"]],
  // fur, stripe, belly, spine
  chevrons: [["#ff8d1f", "#23141a", "#ffeccd", "#e2600c"], ["#f7cb4c", "#35210f", "#fff8dd", "#d9971c"]],
  // red, black, cream, bright
  rings: [["#cf2229", "#1b1115", "#fdeecb", "#ee4b3c"], ["#e8772c", "#241812", "#fff6d8", "#ffa24a"]],
  // fur, rosette, inside, pale
  rosettes: [["#dadde4", "#3b3843", "#a9a8b4", "#f8f9fc"], ["#ead9b9", "#4c3624", "#c79f6b", "#fff6e2"]],
  // night, violet, rose, blue, star, warm star
  stars: [["#150f38", "#4b2a9c", "#d04cae", "#2f6fd0", "#ffffff", "#ffe28a"], ["#06222f", "#0e5f78", "#3fc6a0", "#4a5fd8", "#ffffff", "#ffd2a0"]],
  // sand, diamond, border, middle, speckle
  diamonds: [["#cba46a", "#4b2d1b", "#f8e9c1", "#9b6f42", "#a37c48"], ["#a6b577", "#333a1c", "#f2f3cb", "#6d7a40", "#7e8d51"]],
  // green, bolt, round the bolt, belly, fleck
  zigzag: [["#0f9f58", "#f8fff2", "#076b3d", "#e4ee74", "#43c97c"], ["#1c80c2", "#f4fbff", "#0d4f86", "#9ff0e2", "#54b2ea"]],
  // night, green, violet, teal, star
  aurora: [["#10153a", "#4dffb0", "#b27bff", "#22c5c9", "#e6fff6"], ["#240f38", "#ff86d8", "#7fa0ff", "#c75cff", "#fff0fa"]],
};
/** After how many cells a pattern repeats. */
const PERIOD: Record<Rich, number> = { bands: 2, diagonal: 1, stripe: 1, chevrons: 6, rings: 2, rosettes: 6, stars: 8, diamonds: 2, zigzag: 4, aurora: 6 };

// What the last look at a pattern found: its color, and how much of it is marking.
let [R, G, B, M] = [0, 0, 0, 0];
const set = (t: Rgb) => {
  [R, G, B] = t;
  M = 0;
};
const lay = (t: Rgb, k: number, mark = 1) => {
  if (k <= 0) return;
  R += (t[0] - R) * k;
  G += (t[1] - G) * k;
  B += (t[2] - B) * k;
  M = Math.max(M * (1 - k), k * mark);
};

/** Colors the place `u` cells along and `v` cells to the side. `aa` is the softness of an edge, `grain` the finest line that still shows. */
function skinAt(kind: Rich, t: Rgb[], u: number, v: number, aa: number, grain: number) {
  const a = Math.abs(v);
  const cover = (d: number) => clamp(0.5 - d / aa);
  const line = (w: number) => Math.max(w, grain * 0.5);
  set(t[0]);
  switch (kind) {
    case "bands": {
      lay(t[3], smooth(0.16, 0.36, a) * 0.6, 0.15);
      const f = u - Math.round(u);
      const edge = 0.15 + 0.022 * Math.cos(v * 26) + (rnd(wrap(Math.round(u), 2) + 5) - 0.5) * 0.03;
      lay(t[2], cover(Math.abs(f) - edge - line(0.045)));
      lay(t[1], cover(Math.abs(f) - edge));
      lay(t[3], cover(Math.abs(f) - 0.028) * 0.75, 0.6);
      // A row of cream beads halfway between two bands.
      const h = u - Math.floor(u) - 0.5;
      const lane = Math.round(v / 0.15) * 0.15;
      const bead = Math.hypot(h, v - lane) - (a < 0.08 ? 0.045 : 0.034);
      lay(t[2], cover(bead - 0.022) * 0.6, 0.6);
      lay(t[1], cover(bead));
      return;
    }
    case "diagonal": {
      // Wound round the body like a candy cane: the slope steepens toward the sides.
      const round = Math.asin(Math.max(-1, Math.min(1, v / (HALF + 0.02)))) * 0.2;
      const f = wrap(u + round, 0.5);
      const d = Math.abs(f - 0.2) * 0.86;
      lay(t[3], cover(d - 0.108));
      lay(t[1], cover(Math.abs(f - 0.195) * 0.86 - 0.092));
      lay(t[2], cover(Math.abs(f - 0.195) * 0.86 - 0.02) * 0.45, 0.2);
      lay(t[1], cover(Math.abs(f - 0.415) * 0.86 - line(0.018)));
      return;
    }
    case "stripe": {
      lay(t[4], (1 - smooth(0, 0.22, Math.abs(a - 0.16))) * 0.5, 0.1);
      const f = u - Math.round(u);
      // Little gold studs beside the stripe, set between two fine lines.
      const stud = Math.abs(wrap(u, 0.25) - 0.125) + Math.abs(a - 0.175) - 0.034;
      lay(t[1], cover(stud) * 0.9);
      lay(t[1], cover(Math.abs(a - 0.255) - line(0.014)));
      const jewel = Math.abs(f) / 0.2 + a / 0.15 - 1;
      const band = Math.min(a - 0.068, jewel * 0.1);
      lay(t[3], cover(band - 0.03));
      lay(t[1], cover(band));
      lay(t[2], cover(a - line(0.018)) * 0.8, 0.4);
      lay(t[3], cover((Math.abs(f) / 0.1 + a / 0.075 - 1) * 0.07));
      lay(t[2], cover((Math.abs(f) / 0.06 + a / 0.045 - 1) * 0.04));
      return;
    }
    case "chevrons": {
      lay(t[3], (1 - smooth(0.02, 0.17, a)) * 0.55, 0.1);
      lay(t[2], smooth(0.21, 0.35, a) * 0.92, 0.15);
      const side = v < 0 ? 1 : 0;
      const at = u * 3;
      for (let k = Math.floor(at) - 1; k <= Math.floor(at) + 1; k += 1) {
        const id = wrap(k, 18) * 2 + side;
        const start = rnd(id + 3) * 0.13 - 0.05;
        if (a < start - aa) continue;
        const reach = (a - start) / (HALF - start);
        // Each stripe swings back toward the tail as it climbs, thickest halfway.
        const mid = (k + 0.5 + (rnd(id) - 0.5) * 0.34) / 3 + (a - 0.18) * 0.42 + Math.sin(a * 15 + id) * 0.013;
        const w = line(0.064 * Math.sin(Math.min(1, reach * 1.05 + 0.12) * 2.5)) * (0.8 + rnd(id + 9) * 0.45);
        lay(t[1], cover(Math.abs(u - mid) - w));
        // Some split in two near the belly.
        if (rnd(id + 17) > 0.45 && a > 0.17) lay(t[1], cover(Math.abs(u - mid - (a - 0.17) * 0.75 - 0.02) - line(0.03) * (1.4 - reach * 0.7)));
      }
      return;
    }
    case "rings": {
      lay(t[3], (1 - smooth(0.05, 0.3, a)) * 0.35, 0.1);
      const n = Math.round(u);
      const f = Math.abs(u - n);
      const wobble = 0.016 * Math.sin(v * 24 + wrap(n, 2) * 2.4) + 0.01 * Math.sin(v * 53);
      lay(t[1], cover(f - 0.255 - wobble));
      lay(t[2], cover(f - 0.115 - wobble * 0.7));
      // Black tips on the cream and red scales, as on the real snake.
      const tip = Math.hypot(wrap(u, 0.125) - 0.06, wrap(v + (Math.floor(u * 8) % 2) * 0.06, 0.12) - 0.06);
      if (f < 0.09 || f > 0.31) lay(t[1], cover(tip - 0.014) * (f < 0.2 ? 0.55 : 0.35), 0.3);
      return;
    }
    case "rosettes": {
      lay(t[3], smooth(0.14, 0.34, a) * 0.8, 0.1);
      lay(t[2], (1 - smooth(0, 0.16, a)) * 0.35, 0.1);
      const at = u * 3;
      for (let k = Math.floor(at) - 1; k <= Math.floor(at) + 1; k += 1) {
        const col = wrap(k, 18);
        const shift = col % 2 ? 0.125 : 0;
        for (let j = -2; j <= 1; j += 1) {
          const id = col * 5 + j * 131;
          const dx = u - (k + 0.5 + (rnd(id) - 0.5) * 0.3) / 3;
          const cy = j * 0.25 + 0.125 + shift - 0.06 + (rnd(id + 1) - 0.5) * 0.05;
          const dy = v - cy;
          const near = dx * dx + dy * dy;
          if (near > 0.034) continue;
          const r = Math.sqrt(near);
          if (Math.abs(cy) > 0.27) {
            lay(t[1], cover(r - 0.052 - rnd(id + 2) * 0.02));
            continue;
          }
          const turn = Math.atan2(dy, dx);
          const size = (0.098 + rnd(id + 2) * 0.026) * (1 + 0.13 * Math.sin(turn * 2 + id));
          lay(t[2], cover(r - size + 0.02) * 0.75, 0.25);
          // A ring of three or four dark patches with gaps between them.
          const patch = Math.cos(turn * (rnd(id + 4) > 0.5 ? 4 : 3) + id) + 0.62;
          lay(t[1], cover(Math.max(Math.abs(r - size) - line(0.033), grain > 0.1 ? -1 : -patch * 0.07)));
        }
      }
      return;
    }
    case "stars": {
      const n = cloud(u * 2, v * 4 + 9, 16, 1);
      const m = cloud(u * 2 + 5, v * 4 + 30, 16, 2);
      lay(t[1], smooth(0.35, 0.75, n) * 0.95, 0.35);
      lay(t[3], smooth(0.5, 0.8, m) * 0.7, 0.35);
      lay(t[2], smooth(0.52, 0.82, n * 0.7 + (1 - m) * 0.42) * 0.85, 0.5);
      // The milky way wanders along the back.
      const way = Math.abs(v - 0.13 * Math.sin((u * TAU) / 4)) / 0.13;
      lay(t[4], (1 - smooth(0, 1, way)) * smooth(0.3, 0.8, cloud(u * 5, v * 9, 40, 4)) * 0.5, 0.4);
      const [cols, rows] = [8, 8];
      const [i, j] = [Math.floor(u * cols), Math.floor(v * rows)];
      const id = wrap(i, cols * 8) * 17 + j * 71;
      if (rnd(id) < (grain > 0.1 ? 0.12 : 0.46)) {
        const big = rnd(id + 3);
        const size = line(0.008 + big ** 4 * 0.026);
        const d = Math.hypot(u - (i + 0.25 + rnd(id + 1) * 0.5) / cols, v - (j + 0.25 + rnd(id + 2) * 0.5) / rows);
        lay(big > 0.72 ? t[5] : t[4], Math.max(cover(d - size), (1 - smooth(0, size * 3.4, d)) * 0.35));
      }
      return;
    }
    case "diamonds": {
      const speck = noise(u * 16, v * 16 + 40, 32, 5);
      lay(t[4], smooth(0.55, 0.8, speck) * 0.6, 0.1);
      lay(t[2], smooth(0.27, 0.36, a) * 0.5, 0.1);
      const f = u - Math.round(u);
      // Dark saddles on the flanks fill the gaps between the diamonds.
      const h = 0.5 - Math.abs(f);
      const flank = Math.hypot(h / 1.25, a - 0.33) - 0.085;
      lay(t[2], cover(flank - line(0.024)) * 0.75);
      lay(t[1], cover(flank));
      const k = (Math.abs(f) / 0.5 + a / 0.29 - 1) * 0.25 + (speck - 0.5) * 0.012;
      lay(t[2], cover(k));
      lay(t[1], cover(k + line(0.036)));
      lay(t[3], cover(k + 0.112));
      lay(t[2], cover(k + 0.19) * 0.8, 0.5);
      return;
    }
    case "zigzag": {
      lay(t[4], smooth(0.52, 0.75, noise(u * 9, v * 9 + 12, 36, 3)) * 0.55, 0.12);
      const scallop = 0.29 + 0.022 * Math.cos(u * TAU * 4);
      lay(t[2], cover(scallop - 0.02 - a) * 0.7, 0.3);
      lay(t[3], cover(scallop - a));
      // One jagged bolt down the back, with a spike flying off at every corner.
      const beat = u * 2;
      const n = Math.floor(beat);
      const f = beat - n;
      const corner = (i: number) => (i % 2 ? 1 : -1) * (0.105 + rnd(wrap(i, 8) + 4) * 0.045);
      const mid = corner(n) + (corner(n + 1) - corner(n)) * f;
      let d = Math.abs(v - mid) * 0.8 - 0.036 - 0.014 * Math.sin(u * 40);
      for (const i of [n, n + 1]) {
        const c = corner(i);
        const out = (v - c) * Math.sign(c);
        if (out > -0.02) d = Math.min(d, Math.abs(u - i / 2 + out * 0.35) - 0.052 * (1 - out / 0.17));
      }
      lay(t[2], cover(d - 0.034) * 0.9);
      lay(t[1], cover(d));
      return;
    }
    case "aurora": {
      const veil = cloud(u * 2, v * 3 + 20, 12, 8);
      lay(t[3], smooth(0.4, 0.85, veil) * 0.42, 0.25);
      lay(t[2], smooth(0.5, 0.9, cloud(u * 2, v * 3 + 60, 12, 9)) * 0.42, 0.25);
      const [i, j] = [Math.floor(u * 6), Math.floor(v * 6)];
      const id = wrap(i, 36) * 13 + j * 57;
      if (rnd(id) < 0.22) lay(t[4], cover(Math.hypot(u - (i + 0.5) / 6, v - (j + 0.5) / 6) - line(0.011)) * 0.8, 0.8);
      return;
    }
  }
}

/** The same for the head: `x` runs from the neck (-1) to the nose (1), `y` from side to side. */
function headAt(kind: Rich, t: Rgb[], x: number, y: number, aa: number, grain: number) {
  const a = Math.abs(y);
  const cover = (d: number) => clamp(0.5 - d / aa);
  const line = (w: number) => Math.max(w, grain * 0.5);
  set(t[0]);
  switch (kind) {
    case "bands": {
      lay(t[3], smooth(0.3, 1, x) * 0.6, 0.1);
      // A cream collar at the neck and beads up to the brow.
      const f = x + 0.72 - a * a * 0.2;
      lay(t[2], cover(f - 0.08));
      lay(t[1], cover(f));
      for (const [cx, cy, r] of [[-0.42, 0, 0.1], [-0.34, 0.3, 0.075], [-0.18, 0.57, 0.06], [-0.12, 0, 0.075], [0.14, 0, 0.055]]) {
        const d = Math.hypot(x - cx, a - cy) - line(r);
        lay(t[2], cover(d - 0.06) * 0.6, 0.6);
        lay(t[1], cover(d));
      }
      return;
    }
    case "diagonal": {
      // A round peppermint: the stripes swirl into the middle.
      const r = Math.hypot(x, y);
      const f = wrap((Math.atan2(y, x) + r * 1.5) / TAU, 1 / 6);
      const d = (Math.abs(f - 1 / 12) - 0.04) * TAU * r;
      lay(t[3], cover(Math.max(d - 0.05, 0.12 - r)));
      lay(t[1], cover(Math.max(d, 0.14 - r)));
      return;
    }
    case "stripe": {
      const crest = Math.abs(x - 0.02) / 0.34 + a / 0.2 - 1;
      const d = Math.min(Math.max(a - 0.12 - (x < -0.6 ? 0.05 : 0), x), crest * 0.18);
      lay(t[1], cover(Math.abs(a - 0.72 + x * 0.12) - line(0.03)));
      lay(t[3], cover(d - 0.07));
      lay(t[1], cover(d));
      lay(t[2], cover((Math.abs(x - 0.02) / 0.15 + a / 0.09 - 1) * 0.09));
      return;
    }
    case "chevrons": {
      lay(t[2], smooth(0.42, 0.95, x + a * 0.25) * 0.95, 0.2);
      for (const [mid, from, w] of [[-0.78, 0, 0.075], [-0.5, 0.1, 0.07], [-0.2, 0, 0.055]]) lay(t[1], cover(Math.max(Math.abs(x - mid - a * 0.22) - w * (1.25 - a), from - a, a - 0.86)));
      lay(t[1], cover(Math.max(Math.abs(y) - 0.045, Math.abs(x + 0.02) - 0.22)));
      for (const mid of [0.02, 0.28]) lay(t[1], cover(Math.max(Math.abs(x - mid + (a - 0.8) * 0.5) - 0.05, 0.74 - a)));
      return;
    }
    case "rings": {
      lay(t[3], (1 - smooth(0, 0.5, Math.hypot(x, y))) * 0.4, 0.1);
      // Cream collar, then a black cap with a red brow and a black nose.
      const f = x - a * a * 0.25;
      lay(t[1], cover(Math.max(f + 0.12 + 0.5 * a * a, a - 0.95)));
      lay(t[2], cover(f + 0.66));
      lay(t[1], cover(0.62 - x + a * 0.25) * 0.95);
      return;
    }
    case "rosettes": {
      lay(t[3], smooth(0.3, 0.9, x) * 0.95, 0.1);
      for (let i = 0; i < 16; i += 1) {
        const [cx, cy] = [-0.8 + rnd(i * 7) * 0.95, rnd(i * 5 + 1) * 0.8];
        lay(t[1], cover(Math.hypot((x - cx) * 0.8, a - cy) - 0.055 - rnd(i) * 0.03));
      }
      return;
    }
    case "stars":
      skinAt(kind, t, x * 0.42 + 2.5, y * 0.42, aa * 0.42, grain * 0.42);
      return;
    case "diamonds": {
      lay(t[2], smooth(0.4, 0.9, x) * 0.5, 0.1);
      // Pale lines run back from the eyes, round a dark crown.
      const mask = Math.abs(a - 0.52 + (x + 0.2) * 0.42) - line(0.045);
      const crown = (Math.abs(x + 0.5) / 0.5 + a / 0.42 - 1) * 0.3;
      lay(t[2], cover(crown - 0.06));
      lay(t[1], cover(crown));
      lay(t[3], cover(crown + 0.15));
      if (x < 0.3) {
        lay(t[1], cover(mask - 0.08) * 0.8);
        lay(t[2], cover(mask));
      }
      return;
    }
    case "zigzag": {
      lay(t[4], smooth(0.2, 0.8, noise(x * 5 + 9, y * 5 + 9, 99, 3)) * 0.4, 0.1);
      lay(t[3], cover(0.8 - Math.hypot(x * 0.55 + 0.35, y)) * smooth(-0.3, 0.6, x) * 0.95, 0.3);
      const z = wrap(x * 2.4 + 9, 1);
      const d = Math.max(Math.abs(y - (z < 0.5 ? z - 0.25 : 0.75 - z) * 1.1) - 0.09, x + 0.02);
      lay(t[2], cover(d - 0.07));
      lay(t[1], cover(d));
      return;
    }
    case "aurora": {
      skinAt(kind, t, x * 0.42 + 1.5, y * 0.42, aa * 0.42, grain * 0.42);
      for (const [r, tone, k] of [[0.62, 1, 0.75], [0.36, 2, 0.65]] as const) lay(t[tone], (1 - smooth(0, 0.16, Math.abs(Math.hypot(x + 0.35, y) - r))) * smooth(0.35, -0.5, x) * k, 0.8);
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Finishes: how each art style renders the surface
// ---------------------------------------------------------------------------

type Finish = "cartoon" | "bold" | "storybook" | "clay" | "hand-drawn" | "neon" | "mosaic";
const PAPER: Rgb = [251, 246, 233];
const GRAPHITE: Rgb = [59, 52, 66];
const GROUT: Rgb = [59, 52, 44];

/** Small overlapping scales, open toward the tail: below zero in the gaps, above on the raised backs. */
function scale(u: number, v: number) {
  const row = Math.floor(u * 8);
  const f = u * 8 - row;
  const b = (wrap(v / 0.125 + (row % 2 ? 0.5 : 0), 1) - 0.5) * 2;
  const e = f - 0.5 * b * b;
  return e < 0 ? 0.25 : e < 0.2 ? -(1 - e / 0.2) : 0.45 * Math.sin(Math.min(1, (e - 0.2) / 0.7) * Math.PI);
}

const byte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Lights the color found last. `L` is how much the surface turns to the light (upper left), `z` how much it faces us. */
function finish(style: Finish, edge: Rgb, u: number, v: number, L: number, z: number, x: number, y: number, fine: number, head: boolean) {
  if (style === "cartoon") {
    const lit = smooth(-0.12, 0.62, 0.5 * z + 0.52 * L);
    const s = head ? 0 : scale(u, v) * fine;
    const k = (0.6 + 0.42 * lit) * (1 + s * 0.13);
    const rim = (1 - lit) * 0.3;
    // A band of light along the lit side, broken up by the scales.
    const shine = Math.exp(-(((L - 0.44) / 0.17) ** 2)) * z * (0.27 + s * 0.16);
    R = byte((R * k * (1 - rim) + edge[0] * rim) * (1 - shine) + 255 * shine);
    G = byte((G * k * (1 - rim) + edge[1] * rim) * (1 - shine) + 252 * shine);
    B = byte((B * k * (1 - rim) + edge[2] * rim) * (1 - shine) + 240 * shine);
  } else if (style === "bold" || style === "storybook") {
    // Hard steps of light; the picture book adds a third.
    const k = L < -0.3 ? 0.7 : style === "storybook" && L > 0.45 ? 1.14 : 1.02;
    const shine = Math.abs(L - 0.5) < 0.11 ? 0.72 : 0;
    const [more, mean] = [style === "bold" ? 1.15 : 1.05, (R + G + B) / 3];
    R = byte((mean + (R - mean) * more) * k * (1 - shine) + 255 * shine);
    G = byte((mean + (G - mean) * more) * k * (1 - shine) + 255 * shine);
    B = byte((mean + (B - mean) * more) * (k + (k < 1 ? 0.08 : 0)) * (1 - shine) + 248 * shine);
  } else if (style === "clay") {
    // The same soft build-up as the plain clay snake: a lighter core toward the light, a dull sheen on top.
    const core = smooth(0.62, 0.45, Math.hypot(v / HALF + (L > 0 ? -0.12 : 0.12) * Math.sign(v || 1), 0)) * 0.2;
    const sheen = smooth(0.3, 0.05, Math.abs(L - 0.17)) * z * 0.24;
    const s = 1 - smooth(0.1, -0.8, L) * 0.14;
    const w = core + sheen;
    R = byte(R * s * (1 - w) + 255 * w);
    G = byte(G * s * (1 - w) + 255 * w);
    B = byte(B * s * (1 - w) + 255 * w);
  } else if (style === "hand-drawn") {
    // Colored pencil: slanted strokes that let the paper through, each patch with a graphite line round it.
    const stroke = noise((x + y) * 0.42, (x - y) * 0.05 + 50, 4096, 3) * 0.7 + noise(x * 0.8, y * 0.8, 4096, 5) * 0.3;
    const p = 0.16 + smooth(0.35, 0.8, stroke) * (0.2 + M * 0.1);
    const ink = Math.min(1, 4 * M * (1 - M)) ** 2 * 0.5;
    R = (R + (PAPER[0] - R) * p) * (1 - ink) + GRAPHITE[0] * ink;
    G = (G + (PAPER[1] - G) * p) * (1 - ink) + GRAPHITE[1] * ink;
    B = (B + (PAPER[2] - B) * p) * (1 - ink) + GRAPHITE[2] * ink;
  }
}

/** In neon the marking is a thin lit tube round every patch, over smoked glass. */
function neonDot(dark: Rgb, edge: Rgb, z: number) {
  const tube = Math.min(1, 4 * M * (1 - M)) ** 2.2;
  // Pale colors would all burn out to white, so part of the white is taken out first.
  const pale = Math.min(R, G, B) * 0.42;
  [R, G, B] = [R - pale, G - pale, B - pale];
  const boost = 245 / Math.max(R, G, B, 1);
  const hot = smooth(0.72, 1, tube) * 0.45;
  const wall = (1 - z) * 0.55;
  const add = (c: number, d: number, e: number) => {
    const own = Math.min(255, c * boost);
    return byte(d + (e - d) * wall * 0.45 + own * (M * 0.26 + tube * 0.75) * (1 - hot) + 255 * hot);
  };
  R = add(R, dark[0], edge[0]);
  G = add(G, dark[1], edge[1]);
  B = add(B, dark[2], edge[2]);
}

const STONES = 6;
const LANES = 5;

type Look = { key: string; kind: Rich; style: Finish; tones: Rgb[]; edge: Rgb; dark: Rgb; period: number; tiles: Map<number, HTMLCanvasElement> };

/** Directions a body cell can be entered and left by, looking toward the head: right, down, left, up. */
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

const canvasOf = (n: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  return canvas;
};

/** One cell of body as a picture, `size` real pixels to a cell. The pattern of cell `id` runs from direction `a` into `b`. */
function paintTile(look: Look, size: number, id: number, a: number, b: number) {
  const { kind, style, tones, edge, dark } = look;
  const n = Math.ceil(size) + 2;
  const canvas = canvasOf(n);
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(n, n);
  const { data } = image;
  const px = 1 / size;
  const aa = style === "neon" ? Math.max(0.075, px * 2.6) : style === "hand-drawn" ? Math.max(0.05, px * 1.7) : style === "clay" ? Math.max(0.03, px * 1.4) : px * 1.3;
  const fine = clamp((size - 18) / 16);
  const [cx, cy] = [(DX[b] - DX[a]) / 2, (DY[b] - DY[a]) / 2];
  const turn = DX[a] * DY[b] - DY[a] * DX[b];
  const marks = style === "clay" ? new Float32Array(n * n) : null;
  for (let j = 0; j < n; j += 1)
    for (let i = 0; i < n; i += 1) {
      const [x, y] = [(i + 0.5 - n / 2) * px, (j + 0.5 - n / 2) * px];
      let [u, v, nx, ny] = [0, 0, 0, 0];
      if (a === b) {
        u = x * DX[a] + y * DY[a];
        v = -x * DY[a] + y * DX[a];
        [nx, ny] = [-DY[a] * v, DX[a] * v];
      } else {
        const [ex, ey] = [x - cx, y - cy];
        const r = Math.hypot(ex, ey);
        if (r < 0.05) continue;
        // How far round the bend, from the edge the body comes in by.
        const angle = Math.atan2(ex * DX[a] + ey * DY[a], -(ex * DX[b] + ey * DY[b]));
        if (angle < -0.12 || angle > Math.PI / 2 + 0.12) continue;
        u = angle / (Math.PI / 2) - 0.5;
        const out = r - 0.5;
        v = -out * turn;
        [nx, ny] = [(ex / r) * out, (ey / r) * out];
      }
      const q = Math.abs(v) / HALF;
      const alpha = clamp((HALF - Math.abs(v)) * size + 0.5);
      if (alpha <= 0) continue;
      const z = Math.sqrt(Math.max(0, 1 - q * q));
      const L = -(nx * 0.5 + ny * 0.86) / HALF;
      const s = u + id + 0.5;
      if (style === "mosaic") stone(look, s, v, L, size);
      else {
        const wob = style === "hand-drawn" ? (noise(x * 7 + id * 7 + 90, y * 7 + 90, 4096, 2) - 0.5) * 0.035 : 0;
        skinAt(kind, tones, s + wob, v + wob, aa, style === "neon" ? 0.05 : 0);
        if (style === "neon") neonDot(dark, edge, z);
        else finish(style, edge, s, v, L, z, i + id * 31, j + a * 57, fine, false);
      }
      const at = (j * n + i) * 4;
      data[at] = R;
      data[at + 1] = G;
      data[at + 2] = B;
      data[at + 3] = alpha * 255;
      if (marks) marks[j * n + i] = M;
    }
  if (marks) emboss(data, marks, n, size);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Clay markings are rolled on as thin slabs: their lit rims are lighter, the far ones darker. */
function emboss(data: Uint8ClampedArray, marks: Float32Array, n: number, size: number) {
  const d = Math.max(1, Math.round(size * 0.03));
  for (let j = d; j < n - d; j += 1)
    for (let i = d; i < n - d; i += 1) {
      const at = (j * n + i) * 4;
      if (!data[at + 3]) continue;
      const slope = marks[(j + d) * n + i + d] - marks[(j - d) * n + i - d];
      if (Math.abs(slope) < 0.05) continue;
      for (let c = 0; c < 3; c += 1) data[at + c] += slope > 0 ? (255 - data[at + c]) * slope * 0.2 : data[at + c] * slope * 0.2;
    }
}

/** Mosaic: which stone lies here, and its color; grout in between. */
function stone(look: Look, s: number, v: number, L: number, size: number) {
  const lane = Math.min(LANES - 1, Math.max(0, Math.floor(((v / HALF + 1) / 2) * LANES)));
  const shift = lane % 2 ? 0.5 : 0;
  const col = Math.floor(s * STONES + shift);
  const id = wrap(col, look.period * STONES) * LANES + lane;
  const fu = s * STONES + shift - col;
  const fv = ((v / HALF + 1) / 2) * LANES - lane;
  const gap = Math.max(0.075, 0.75 / (size / STONES));
  if (Math.min(fu, 1 - fu) < gap || Math.min(fv, 1 - fv) < gap * 1.1) {
    [R, G, B] = GROUT;
    M = 0;
    return;
  }
  const own = stoneAt(look.kind, wrap(col, look.period * STONES), lane);
  if (own === null) skinAt(look.kind, look.tones, (col + 0.5 - shift) / STONES, (((lane + 0.5) / LANES) * 2 - 1) * HALF, 0.02, 1 / STONES);
  else set(look.tones[own]);
  // Every stone has a tone of its own, on top of the light from the upper left and a chipped, bright corner.
  const k = 0.98 + L * 0.2 + (rnd(id * 13) - 0.5) * 0.24 + (fv < 0.26 || fu < 0.2 ? 0.07 : 0);
  R = byte(R * k + 6);
  G = byte(G * k + 3);
  B = byte(B * k - 3);
}

/** Patterns set stone by stone, `c` along the body and `l` from side to side, or null where the smooth pattern reads well enough. */
function stoneAt(kind: Rich, c: number, l: number): number | null {
  const side = Math.abs(l - 2);
  const six = wrap(c, 6);
  switch (kind) {
    case "bands":
      return [2, 1, 1, 2, 0, side % 2 ? 0 : 1][six];
    case "diagonal":
      return [1, 1, 3, 0, 0, 0][wrap(c + l, 6)];
    case "stripe":
      return side === 0 ? (six % 3 === 0 ? 2 : 1) : side === 1 ? (six === 0 ? 1 : 3) : six % 3 === 0 ? 1 : 0;
    case "chevrons":
      return side === 2 ? (c % 3 === 0 ? 1 : 2) : side === 1 ? (wrap(c, 3) === 1 ? 1 : 0) : wrap(c, 6) === 2 ? 1 : 3;
    case "rings":
      return [1, 2, 1, 0, side ? 0 : 3, 0][six];
    case "rosettes": {
      const [x, y] = l < 3 && six < 3 ? [six, l] : l > 1 && six > 2 ? [six - 3, l - 2] : [0, 0];
      return x === 1 && y === 1 ? 2 : (x + y) % 2 ? 1 : side === 2 ? 3 : 0;
    }
    case "diamonds": {
      const e = Math.abs(six + (l % 2 ? 0 : 0.5) - 3) + side * 1.1;
      return e < 0.9 ? 2 : e < 2.3 ? 1 : e < 3.1 ? 2 : 0;
    }
    case "zigzag": {
      const bolt = [2, 3, 3, 2, 1, 1][six];
      return l === bolt || (six === 2 && l === 4) || (six === 5 && l === 0) ? 1 : side === 2 ? 3 : Math.abs(l - bolt) === 1 ? 2 : 0;
    }
    default:
      return null;
  }
}

const looks = new Map<string, Look>();
/** The tones a body is painted in; art styles that need other colors change them here. */
function lookOf(theme: SnakeTheme, tones: string[], edge: string, size: number): Look {
  const kind = theme.skin.pattern as Rich;
  const style = theme.style as Finish;
  const key = [style, kind, tones.join(), edge, size.toFixed(2)].join("|");
  let look = looks.get(key);
  if (!look) {
    let colors = tones.map(toRgb).map((c): Rgb => [...c]);
    if (style === "neon") {
      // A dark patch can't glow, so its tube takes the color of the frame.
      const glow = toRgb(edge);
      colors = colors.map((c, i): Rgb => (i === 0 ? [0, 0, 0] : Math.max(...c) < 125 ? [...glow] : c));
    }
    const [r, g, b] = toRgb(tones[0]);
    const dark: Rgb = [r * 0.2 + 9, g * 0.2 + 7, b * 0.2 + 20];
    look = { key, kind, style, tones: colors, edge: [...toRgb(edge)], dark, period: PERIOD[kind], tiles: new Map() };
    if (looks.size >= 8) looks.delete(looks.keys().next().value!);
    looks.set(key, look);
  }
  return look;
}

function tileOf(look: Look, size: number, id: number, a: number, b: number) {
  const cell = wrap(id, look.period);
  const key = cell * 16 + a * 4 + b;
  let tile = look.tiles.get(key);
  if (!tile) look.tiles.set(key, (tile = paintTile(look, size, cell, a, b)));
  return tile;
}

const axis = (x: number, y: number) => (Math.abs(x) > Math.abs(y) ? (x > 0 ? 0 : 2) : y > 0 ? 1 : 3);

/** Lays the skin over the body that has been drawn in its plain color: whole cells where it is even, thin slices where it swells or tapers. */
export function paintSkin(ctx: Ctx, spec: BodySpec, faded: number, shape?: RibbonShape) {
  const { path, px, cell, sections, neck, theme, colors } = spec;
  if (!colors.tones || !spec.marks.length) return;
  const m = ctx.getTransform();
  const size = cell * m.a;
  const look = lookOf(theme, colors.tones, colors.edge, size);
  const pose = poseFinder(path);
  const find = markFinder(spec.marks);
  // After a reverse the cells are numbered the other way, and the pattern runs the other way with them.
  const flip = spec.marks.length > 1 && spec.marks[1].id > spec.marks[0].id;
  const first = spec.marks[0].d - Math.floor(spec.marks[0].d);
  const origin = px({ x: 0, y: 0 });
  const [ox, oy] = [origin.x * m.a + m.e, origin.y * m.a + m.f];
  const { total } = path;
  const taper = total - neck || 1;
  /** How wide the body is here, compared to its full width. */
  const width = shape?.width ?? ((d: number) => {
    let r = d > neck ? 1 - 0.5 * Math.min(1, (d - neck) / taper) : 1;
    if (d > total) r = Math.sqrt(Math.max(0, 0.25 - ((d - total) / HALF) ** 2));
    for (const s of spec.swallows) if (Math.abs(d - s) < 0.42) r = Math.max(r, Math.sqrt(0.1866 - (d - s) ** 2) / HALF);
    return r;
  });
  const even = shape?.even ?? ((from: number, to: number) => to <= neck && !spec.swallows.some((s) => s > from - 0.44 && s < to + 0.44));
  const base = ctx.globalAlpha;
  ctx.save();
  const end = total + 0.18;
  for (let c = Math.floor(-first) + first; c - 0.5 < end; c += 1) {
    const mark = find(c);
    if (!mark) break;
    const id = mark.id;
    for (const sec of sections) {
      const from = Math.max(c - 0.5, sec.from);
      const to = Math.min(c + 0.5, sec.to >= total - 1e-6 ? end : sec.to);
      if (to - from < 0.01) continue;
      ctx.globalAlpha = base * (sec.ghost ? 0.38 : 1 - faded);
      // Toward the head distances shrink, so the direction of travel is the other way round.
      const [back, mid, front] = [pose(Math.min(total, c + 0.48)), pose(c), pose(Math.max(0, c - 0.48))];
      const ends = [axis(-back.tx, -back.ty), axis(-front.tx, -front.ty)];
      const [a, b] = flip ? [(ends[1] + 2) % 4, (ends[0] + 2) % 4] : ends;
      // Only a cell the body runs through from edge to edge has the shape of a ready picture.
      const whole = a === b || (c > 0.98 && c < total - 0.5 && Math.abs(mid.tx * mid.ty) > 0.45);
      const [gx, gy] = [mid.x + (a === b ? 0 : (DX[a] - DX[b]) * 0.1464), mid.y + (a === b ? 0 : (DY[a] - DY[b]) * 0.1464)];
      const n = Math.ceil(size) + 2;
      if (whole && even(from, to)) {
        const tile = tileOf(look, size, id, a, b);
        const [x, y] = [Math.round(ox + gx * size - n / 2), Math.round(oy + gy * size - n / 2)];
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (to - from > 0.999) {
          ctx.drawImage(tile, x, y);
          continue;
        }
        if (a === b) {
          // Part of a straight cell, cut off square.
          let [p, q] = [(c - to) * size + n / 2, (c - from) * size + n / 2];
          if (DX[a] + DY[a] < 0 !== flip) [p, q] = [n - q, n - p];
          p = Math.max(0, Math.floor(p));
          q = Math.min(n, Math.ceil(q));
          if (q <= p) continue;
          if (DX[a]) ctx.drawImage(tile, p, 0, q - p, n, x + p, y, q - p, n);
          else ctx.drawImage(tile, 0, p, n, q - p, x, y + p, n, q - p);
          continue;
        }
      }
      if (whole && a !== b) {
        // A bend of changing width: one wedge at a time, squeezed toward its middle line.
        const tile = tileOf(look, size, id, a, b);
        const [kx, ky] = [ox + (gx + (DX[b] - DX[a]) / 2) * size, oy + (gy + (DY[b] - DY[a]) / 2) * size];
        const parts = Math.max(1, Math.round((to - from) * 9));
        for (let i = 0; i < parts; i += 1) {
          const [d0, d1] = [from + ((to - from) * i) / parts, from + ((to - from) * (i + 1)) / parts];
          const p = pose((d0 + d1) / 2);
          const k = width((d0 + d1) / 2);
          const [mx, my] = [ox + p.x * size, oy + p.y * size];
          const angle = Math.atan2(my - ky, mx - kx);
          const half = ((d1 - d0) * Math.PI) / 4 + 0.02;
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.beginPath();
          ctx.moveTo(kx, ky);
          ctx.lineTo(kx + Math.cos(angle - half) * size * 1.2, ky + Math.sin(angle - half) * size * 1.2);
          ctx.lineTo(kx + Math.cos(angle + half) * size * 1.2, ky + Math.sin(angle + half) * size * 1.2);
          ctx.clip();
          ctx.translate(mx, my);
          ctx.rotate(angle);
          ctx.scale(k, 1);
          ctx.rotate(-angle);
          ctx.translate(-mx, -my);
          ctx.drawImage(tile, ox + gx * size - n / 2, oy + gy * size - n / 2);
          ctx.restore();
        }
        continue;
      }
      // Straight stretches of changing width, and the short odd bends right behind the head or at the tail.
      const parts = Math.max(1, Math.ceil(((to - from) * size) / (d3(size))));
      const step = (to - from) / parts;
      for (let i = 0; i < parts; i += 1) {
        const d = from + step * (i + 0.5);
        const k = width(d);
        if (k <= 0.02) continue;
        const p = pose(d);
        const [tx, ty] = flip ? [p.tx, p.ty] : [-p.tx, -p.ty];
        const dir = axis(tx, ty);
        const tile = tileOf(look, size, id, dir, dir);
        // A turn between the tile's own direction and the body's.
        const [cos, sin] = [tx * DX[dir] + ty * DY[dir], DX[dir] * ty - DY[dir] * tx];
        const bent = Math.abs(sin) > 0.02;
        const long = step * size * (bent ? 2 : 1) + 0.7;
        const at = (flip ? d - c : c - d) * size * (DX[dir] + DY[dir]) + n / 2;
        const src = Math.min(n - 1.5, Math.max(0, at - (step * size) / 2));
        const cut = Math.min(n - src, Math.max(1, step * size));
        const [sx, sy] = DX[dir] ? [1, k] : [k, 1];
        ctx.setTransform(cos * sx, sin * sx, -sin * sy, cos * sy, ox + p.x * size, oy + p.y * size);
        if (DX[dir]) ctx.drawImage(tile, src, 0, cut, n, -long / 2, -n / 2, long, n);
        else ctx.drawImage(tile, 0, src, n, cut, -n / 2, -long / 2, n, long);
      }
    }
  }
  ctx.restore();
  if (look.kind === "aurora") ribbons(ctx, spec, look, faded, width);
  else if (look.kind === "stars") twinkle(ctx, spec, look, faded);
}

/** Slices about two real pixels long; a little longer on dense screens, where steps are too small to see. */
const d3 = (size: number) => Math.max(2, size / 26);

/** Curtains of light that wander down the body. They follow the middle line, so they bend with it. */
function ribbons(ctx: Ctx, spec: BodySpec, look: Look, faded: number, width: (d: number) => number) {
  const { path, px, cell, theme, now, moving, sections } = spec;
  const pose = poseFinder(path);
  const { total } = path;
  const phase = moving ? now / 620 : 0.6;
  const base = spec.marks[0].id + spec.marks[0].d;
  const css = (c: Rgb, k: number) => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])} / ${k})`;
  const half = HALF * cell;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha *= 1 - faded;
  const stones = theme.style === "mosaic";
  for (const [i, tone] of [2, 1].entries()) {
    const side = i ? 1 : -1;
    const sway = (d: number) => {
      const s = base - d;
      return side * 0.3 + Math.sin(s * 0.85 + phase + i * 2.1) * 0.34 + Math.sin(s * 1.9 - phase * 0.7 + i) * 0.13;
    };
    const color = look.tones[tone];
    ctx.beginPath();
    for (const sec of sections) {
      if (sec.ghost) continue;
      const to = Math.min(sec.to, total - 0.1);
      const step = stones ? 1 / STONES : 0.17;
      let open = false;
      for (let d = sec.from + 0.15; d <= to; d += step) {
        const p = pose(d);
        const k = width(d);
        let off = sway(d);
        // Light through stones: it falls on whole ones.
        if (stones) off = (Math.round(((off + 1) / 2) * LANES - 0.5) + 0.5) * (2 / LANES) - 1;
        const at = px(p);
        const [x, y] = [at.x - p.ty * off * half * k, at.y + p.tx * off * half * k];
        if (stones) {
          const l = (cell / STONES) * 0.36;
          const w = ((half * k) / LANES) * 0.78;
          ctx.moveTo(x - p.tx * l - p.ty * w, y - p.ty * l + p.tx * w);
          ctx.lineTo(x + p.tx * l - p.ty * w, y + p.ty * l + p.tx * w);
          ctx.lineTo(x + p.tx * l + p.ty * w, y + p.ty * l - p.tx * w);
          ctx.lineTo(x - p.tx * l + p.ty * w, y - p.ty * l - p.tx * w);
          ctx.closePath();
        } else if (open) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        open = true;
      }
    }
    if (stones) {
      ctx.fillStyle = css(color, 0.82);
      ctx.fill();
      continue;
    }
    const soft: [number, number][] = theme.style === "hand-drawn" ? [[0.44, 0.3], [0.2, 0.75]] : theme.style === "clay" ? [[0.5, 0.35], [0.3, 0.9]] : [[0.74, 0.13], [0.5, 0.2], [0.26, 0.42], [0.09, 0.85]];
    for (const [w, k] of soft) {
      ctx.lineWidth = half * w;
      ctx.strokeStyle = w < 0.1 ? css([color[0] + (255 - color[0]) * 0.55, color[1] + (255 - color[1]) * 0.55, color[2] + (255 - color[2]) * 0.55], k) : css(color, k);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** A few of the galaxy's stars flare up in turn. */
function twinkle(ctx: Ctx, spec: BodySpec, look: Look, faded: number) {
  const { path, px, cell, now, moving } = spec;
  const pose = poseFinder(path);
  ctx.save();
  const css = (c: Rgb) => `rgb(${c.map(Math.round).join(" ")})`;
  for (const m of spec.marks) {
    const id = Math.abs(m.id);
    const beat = moving ? (now / 1500 + rnd(id * 5)) % 1 : 0.4;
    const k = Math.sin(beat * Math.PI) ** 3;
    if (k < 0.08) continue;
    const p = pose(m.d + (rnd(id * 3) - 0.5) * 0.7);
    const off = (rnd(id * 7 + Math.floor(moving ? now / 1500 + rnd(id * 5) : 0)) - 0.5) * 0.4;
    const at = px({ x: p.x - p.ty * off, y: p.y + p.tx * off });
    const r = cell * 0.17 * k;
    ctx.globalAlpha = (1 - faded) * Math.min(1, k * 1.4);
    ctx.fillStyle = css(look.tones[id % 3 ? 4 : 5]);
    if (look.style === "mosaic") {
      const w = cell * 0.075;
      ctx.fillRect(at.x - w, at.y - w, w * 2, w * 2);
      continue;
    }
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const reach = i % 2 ? r * 0.2 : i % 4 ? r * 0.7 : r;
      ctx.lineTo(at.x + Math.sin((i * Math.PI) / 4) * reach, at.y - Math.cos((i * Math.PI) / 4) * reach);
    }
    ctx.fill();
  }
  ctx.restore();
}

const heads = new Map<string, HTMLCanvasElement>();
/** The head's surface for its `rx` by `ry` oval, nose to the right and without its light, which must not turn along. */
export function headSkin(theme: SnakeTheme, tones: string[], edge: string, rx: number, ry: number, device: number) {
  const style = theme.style as Finish;
  const [w, h] = [Math.ceil(rx * device) * 2 + 2, Math.ceil(ry * device) * 2 + 2];
  const key = [style, theme.skin.pattern, tones.join(), edge, w, h].join("|");
  const old = heads.get(key);
  if (old) return old;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [w, h];
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(w, h);
  const look = lookOf(theme, tones, edge, 1);
  const px = 1 / (ry * device);
  const aa = style === "neon" ? 0.17 : style === "hand-drawn" ? 0.12 : style === "clay" ? 0.07 : px * 1.4;
  for (let j = 0; j < h; j += 1)
    for (let i = 0; i < w; i += 1) {
      const [x, y] = [(i + 0.5 - w / 2) / (rx * device), (j + 0.5 - h / 2) / (ry * device)];
      const q = Math.hypot(x, y);
      const alpha = clamp((1 - q) / px + 0.5);
      if (alpha <= 0) continue;
      const z = Math.sqrt(Math.max(0, 1 - q * q));
      if (style === "mosaic") {
        // Small square stones, set in rows across the head.
        const t = 0.27;
        const [cy, cx] = [Math.floor(y / t + 0.5), Math.floor(x / t + (Math.floor(y / t + 0.5) % 2 ? 0.5 : 0))];
        const [fx, fy] = [x / t + (cy % 2 ? 0.5 : 0) - cx, y / t + 0.5 - cy];
        const gap = Math.max(0.07, px / t);
        if (Math.min(fx, 1 - fx) < gap || Math.min(fy, 1 - fy) < gap) [R, G, B] = GROUT;
        else {
          headAt(look.kind, look.tones, (cx + 0.5 - (cy % 2 ? 0.5 : 0)) * t, cy * t, 0.02, t);
          const k = 0.98 + (rnd(cx * 31 + cy * 7) - 0.5) * 0.22;
          [R, G, B] = [byte(R * k + 6), byte(G * k + 3), byte(B * k - 3)];
        }
      } else {
        headAt(look.kind, look.tones, x, y, aa, style === "neon" ? 0.12 : 0);
        if (style === "neon") neonDot(look.dark, look.edge, z);
        else if (style === "hand-drawn") finish(style, look.edge, 0, y, 0, z, i, j, 0, true);
      }
      const at = (j * w + i) * 4;
      image.data.set([R, G, B, alpha * 255], at);
    }
  ctx.putImageData(image, 0, 0);
  if (heads.size > 12) heads.delete(heads.keys().next().value!);
  heads.set(key, canvas);
  return canvas;
}

// ---------------------------------------------------------------------------
// Pixel art
// ---------------------------------------------------------------------------

const DOTS = 16;
/** Dots across the body, from one side to the other. */
export const ACROSS = 17;
const sheets = new Map<string, Uint32Array>();

/** The skin in dots: for each of 16 columns to a cell and each row across, the color in shade, plain and lit. */
export function dotSkin(pattern: Rich, tones: string[], pack: (rgb: number[], level: number) => number) {
  const key = pattern + tones.join();
  const old = sheets.get(key);
  if (old) return { dots: old, columns: PERIOD[pattern] * DOTS };
  const columns = PERIOD[pattern] * DOTS;
  const dots = new Uint32Array(columns * ACROSS * 3);
  const colors = tones.map(toRgb);
  for (let x = 0; x < columns; x += 1)
    for (let y = 0; y < ACROSS; y += 1) {
      skinAt(pattern, colors, (x + 0.5) / DOTS, (y - (ACROSS - 1) / 2) / DOTS, 0.02, 1 / DOTS);
      for (let level = 0; level < 3; level += 1) dots[(x * ACROSS + y) * 3 + level] = pack([R, G, B], level);
    }
  if (sheets.size > 8) sheets.delete(sheets.keys().next().value!);
  sheets.set(key, dots);
  return { dots, columns };
}

/** The color of one dot of the head, in the same units as `headSkin`. */
export function headDot(pattern: Rich, tones: string[], x: number, y: number) {
  headAt(pattern, tones.map(toRgb), x, y, 0.05, 0.15);
  return `rgb(${Math.round(R)} ${Math.round(G)} ${Math.round(B)})`;
}
