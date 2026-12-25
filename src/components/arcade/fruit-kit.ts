import { mix, toRgb } from "./engine";
import type { FruitKind, FruitTheme, JuiceParticle, JuiceSplat, TrailPoint } from "./fruit-look";

/**
 * What the Fruit Slice art styles share: the plain forms of fruit, skins, cut faces and bombs without any shading, so
 * that every technique can draw the same things in its own way, plus canvases, noise and a pen for moving parts.
 */

export type Ctx = CanvasRenderingContext2D;
export type Rgb = [number, number, number];
export const TAU = Math.PI * 2;
export const BOMB_RADIUS = 28;

/** One way of drawing the whole game. Fruit, halves and bombs are drawn around the origin of a moved and turned canvas. */
export type Technique = {
  /** Paints the still board, `scale` device px per world px. */
  backdrop: (theme: FruitTheme, w: number, h: number, scale: number) => HTMLCanvasElement;
  motion: (c: Ctx, theme: FruitTheme, w: number, h: number, now: number) => void;
  fruit: (c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) => void;
  /** The half whose cut runs along y = 0, seen from above. */
  half: (c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number, /** How far the cut has turned to the player, for styles with depth. */ tilt?: number, upper?: boolean) => void;
  bomb: (c: Ctx, theme: FruitTheme, now: number, animate: boolean, scale: number) => void;
  blade: (c: Ctx, points: TrailPoint[], now: number, ms: number, theme: FruitTheme) => void;
  juice: (c: Ctx, particles: JuiceParticle[], theme: FruitTheme, scale: number) => void;
  splats: (c: Ctx, splats: JuiceSplat[], theme: FruitTheme, scale: number) => void;
};

export const rnd = (seed: number, salt = 0) => {
  const v = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export function blank(w: number, h: number, reads = false): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return [canvas, canvas.getContext("2d", reads ? { willReadFrequently: true } : undefined)!];
}

/** Finished pictures by name; the oldest go when there are too many. */
export function pictures(most: number) {
  const kept = new Map<string, HTMLCanvasElement>();
  return (key: string, make: () => HTMLCanvasElement) => {
    let canvas = kept.get(key);
    if (!canvas) {
      canvas = make();
      if (kept.size >= most) kept.delete(kept.keys().next().value!);
      kept.set(key, canvas);
    }
    return canvas;
  };
}

/** Resolution for pictures that get turned: whole eighths, so resizing a window doesn't build a new set per pixel. */
export const steps = (scale: number) => Math.max(0.5, Math.min(3, Math.ceil(scale * 8) / 8));

// ---------------------------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------------------------

/** A flat shape: filled, drawn as a line, or both. Everything is in fruit radii. */
export type Mark = { path: Path2D; fill?: string; line?: string; width?: number; /** Only a hint of a surface; may be left out. */ faint?: boolean };

const shape = (draw: (p: Path2D) => void) => {
  const path = new Path2D();
  draw(path);
  return path;
};
const dot = (x: number, y: number, r: number, ry = r, turn = 0) => shape((p) => p.ellipse(x, y, r, ry, turn, 0, TAU));
const star = (x: number, y: number, r: number, points: number, inner: number) =>
  shape((p) => {
    for (let i = 0; i < points * 2; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / points;
      const d = i % 2 ? r * inner : r;
      if (i) p.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
      else p.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    p.closePath();
  });

type Sort = "plum" | "orange" | "lime" | "peach" | "melon" | "lemon" | "golden" | "ice" | "pomegranate";
const SORTS: Record<string, Sort> = { "#7b3fa0": "plum", "#ff8a1f": "orange", "#5fb83b": "lime", "#ff6f7d": "peach", "#2f9e57": "melon", "#f5c51e": "lemon", "#f7b92c": "golden", "#8fd3f4": "ice", "#c4243f": "pomegranate" };
export const sortOf = (kind: FruitKind) => SORTS[kind.skin] ?? "plum";

/** Fruit with a job of their own. They ignore the equipped fruit skin, so they are always told apart at a glance. */
export const SPECIAL = {
  golden: { skin: "#f7b92c", flesh: "#ffe58a", radius: 33, leaf: false },
  ice: { skin: "#8fd3f4", flesh: "#e2f6ff", radius: 34, leaf: false },
  pomegranate: { skin: "#c4243f", flesh: "#ff4d68", radius: 86, leaf: false },
} satisfies Record<string, FruitKind>;
export const isSpecial = (kind: FruitKind) => kind === SPECIAL.golden || kind === SPECIAL.ice || kind === SPECIAL.pomegranate;

/** What stands out past the round body of a special fruit, drawn before it: shine, ice crystals, a crown. */
export function outerMarks(kind: FruitKind): Mark[] {
  if (!isSpecial(kind)) return [];
  const spikes = (count: number, from: number, long: (i: number) => number, wide: number, skip: (i: number) => boolean = () => false) =>
    shape((p) => {
      for (let i = 0; i < count; i += 1) {
        if (skip(i)) continue;
        const a = (i / count) * TAU - Math.PI / 2;
        p.moveTo(Math.cos(a - wide) * from, Math.sin(a - wide) * from);
        p.lineTo(Math.cos(a) * long(i), Math.sin(a) * long(i));
        p.lineTo(Math.cos(a + wide) * from, Math.sin(a + wide) * from);
        p.closePath();
      }
    });
  if (kind === SPECIAL.golden)
    return [
      // Rays stand clear of the fruit; the leaf takes the place of two.
      { path: spikes(10, 1.12, (i) => (i % 2 ? 1.27 : 1.37), 0.17, (i) => i === 1), fill: "#ffd84a" },
      { path: forms().leaf, fill: "#4caf50" },
    ];
  if (kind === SPECIAL.ice) return [{ path: spikes(7, 0.8, (i) => 1.16 + rnd(i, 4) * 0.18, 0.4), fill: "#c9eeff" }];
  return [
    {
      path: shape((p) => {
        p.moveTo(-0.2, -0.9);
        p.quadraticCurveTo(-0.2, -1.08, -0.36, -1.28);
        p.lineTo(-0.13, -1.17);
        p.lineTo(0, -1.34);
        p.lineTo(0.13, -1.17);
        p.lineTo(0.36, -1.28);
        p.quadraticCurveTo(0.2, -1.08, 0.2, -0.9);
        p.closePath();
      }),
      fill: "#a01c36",
    },
  ];
}

/** The color of a fruit under its skin. */
export function skinColor(kind: FruitKind, skin: string) {
  if (skin === "frosted") return mix(kind.skin, "#ffffff", 0.2);
  if (skin === "golden") return mix("#f6bd2e", kind.skin, 0.13);
  if (skin === "cosmic") return mix(kind.skin, "#1c1040", 0.55);
  if (skin === "disco") return mix(kind.skin, "#dfe3f0", 0.3);
  if (skin === "polka") return mix(kind.skin, "#fdf9f0", 0.93);
  return kind.skin;
}

export const leafColor = (skin: string) => (skin === "golden" ? "#e0b033" : skin === "cosmic" ? "#8a6bff" : skin === "frosted" ? "#8fd79a" : "#4caf50");
/** Marks that belong to a skin, back to front, to be clipped to the fruit. */
export function skinMarks(kind: FruitKind, skin: string): Mark[] {
  const base = skinColor(kind, skin);
  const out: Mark[] = [];
  switch (skin) {
    case "polka": {
      // Porcelain: white glaze, painted by hand in the fruit's own color.
      const [ink, wash] = [mix(kind.skin, "#1c1a5a", 0.3), mix(kind.skin, "#ffffff", 0.45)];
      for (const [r, width] of [[0.93, 0.05], [0.8, 0.025]]) out.push({ path: dot(0, 0, r), line: ink, width });
      for (let i = 0; i < 10; i += 1) out.push({ path: dot(Math.cos((i / 10) * TAU) * 0.865, Math.sin((i / 10) * TAU) * 0.865, 0.035), fill: ink });
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TAU;
        out.push({ path: shape((p) => { p.moveTo(0, 0); p.quadraticCurveTo(Math.cos(a - 0.5) * 0.36, Math.sin(a - 0.5) * 0.36, Math.cos(a) * 0.5, Math.sin(a) * 0.5); p.quadraticCurveTo(Math.cos(a + 0.5) * 0.36, Math.sin(a + 0.5) * 0.36, 0, 0); }), fill: wash, line: ink, width: 0.03 });
        out.push({ path: shape((p) => { const b = a + Math.PI / 6; for (let n = 0; n <= 14; n += 1) p.lineTo(Math.cos(b) * 0.6 + Math.cos(b + n * 0.5) * n * 0.0105, Math.sin(b) * 0.6 + Math.sin(b + n * 0.5) * n * 0.0105); }), line: ink, width: 0.035 });
      }
      out.push({ path: dot(0, 0, 0.12), fill: "#f0b93a", line: ink, width: 0.03 });
      break;
    }
    case "glossy":
      out.push({ path: dot(0, 0.86, 0.95, 0.42), fill: mix(base, "#3a0a4a", 0.28) }, { path: dot(0, -0.5, 0.62, 0.23), fill: mix(base, "#ffffff", 0.72) });
      for (let i = 0; i < 20; i += 1) out.push({ path: dot(Math.cos((i / 20) * TAU) * 0.87, Math.sin((i / 20) * TAU) * 0.87, 0.05), fill: "#ffffff" });
      break;
    case "frosted":
      out.push({
        path: shape((p) => {
          p.moveTo(-1.1, -1.1);
          p.lineTo(-1.1, -0.1);
          for (let i = 0; i < 6; i += 1) p.quadraticCurveTo(-0.92 + i * 0.36, i % 2 ? -0.02 : 0.22, -0.74 + i * 0.36, i % 2 ? -0.12 : -0.3);
          p.lineTo(1.1, -1.1);
          p.closePath();
        }),
        fill: mix(base, "#f6fcff", 0.82),
      });
      for (let i = 0; i < 9; i += 1) out.push({ path: dot((rnd(i, 1) - 0.5) * 1.5, 0.15 + rnd(i, 2) * 0.7, 0.045), fill: "#ffffff" });
      for (const [x, y, r] of [[-0.3, -0.42, 0.2], [0.42, -0.3, 0.15], [0.2, 0.48, 0.18]]) out.push({ path: star(x, y, r, 6, 0.34), fill: y < 0 ? mix(base, "#8fd6ff", 0.6) : "#ffffff" });
      break;
    case "faces":
      for (const side of [-1, 1]) out.push({ path: dot(side * 0.55, 0.2, 0.17, 0.11), fill: mix(base, "#ff4f7f", 0.55) });
      for (const side of [-1, 1]) out.push({ path: dot(side * 0.3, -0.08, 0.12, 0.17), fill: "#1d1426" }, { path: dot(side * 0.3 - 0.035, -0.15, 0.05), fill: "#ffffff" });
      out.push({ path: shape((p) => p.arc(0, 0.12, 0.24, Math.PI * 0.12, Math.PI * 0.88)), line: "#1d1426", width: 0.09 });
      break;
    case "plush": {
      const thread = mix(base, "#ffffff", 0.7);
      // Every stitch is a short line of its own.
      for (let i = 0; i < 20; i += 1) out.push({ path: shape((p) => p.arc(0, 0, 0.8, (i / 20) * TAU, ((i + 0.55) / 20) * TAU)), line: thread, width: 0.075 });
      const seam = (t: number) => [0.42 * Math.sin(t * TAU) * (1 - t * 0.1), -0.72 + t * 1.44] as const;
      out.push({ path: shape((p) => { for (let i = 0; i <= 24; i += 1) p.lineTo(...seam(i / 24)); }), line: mix(base, "#1d1426", 0.32), width: 0.05 });
      for (let i = 1; i < 9; i += 1) {
        const [x, y] = seam(i / 9);
        out.push({ path: shape((p) => { p.moveTo(x - 0.11, y - 0.03); p.lineTo(x + 0.11, y + 0.03); }), line: thread, width: 0.06 });
      }
      break;
    }
    case "golden":
      out.push({ path: dot(0.45, 0.5, 0.95), fill: mix(base, "#8a4d08", 0.36) }, { path: dot(-0.2, -0.22, 0.86), fill: base });
      for (const [x, w] of [[-0.5, 0.26], [-0.12, 0.1]]) out.push({ path: shape((p) => { p.moveTo(x - 0.55, 0.62); p.lineTo(x + 0.6, -0.95); p.lineTo(x + 0.6 + w, -0.95); p.lineTo(x - 0.55 + w, 0.62); p.closePath(); }), fill: "#fff3b8" });
      break;
    case "cosmic": {
      const arm = (turn: number) => shape((p) => {
        for (let i = 0; i <= 18; i += 1) p.lineTo(Math.cos(turn + i * 0.19) * i * 0.062, Math.sin(turn + i * 0.19) * i * 0.062);
      });
      for (const turn of [0.4, 0.4 + Math.PI]) out.push({ path: arm(turn), line: mix(kind.skin, "#ffffff", 0.12), width: 0.3 }, { path: arm(turn), line: mix(kind.skin, "#ffffff", 0.55), width: 0.1 });
      out.push({ path: dot(0, 0, 0.17), fill: mix(kind.skin, "#ffffff", 0.75) });
      for (let i = 0; i < 9; i += 1) {
        const [a, d] = [rnd(i, 5) * TAU, 0.35 + rnd(i, 6) * 0.52];
        out.push({ path: i % 3 ? dot(Math.cos(a) * d, Math.sin(a) * d, 0.045) : star(Math.cos(a) * d, Math.sin(a) * d, 0.16, 4, 0.3), fill: "#ffffff" });
      }
      break;
    }
    case "knitted":
      for (let row = -4; row <= 4; row += 1)
        for (let col = -3; col <= 3; col += 1) {
          const [x, y] = [col * 0.31, row * 0.25];
          if (Math.hypot(x, y) < 1.05) out.push({ path: shape((p) => { p.moveTo(x - 0.12, y - 0.13); p.lineTo(x, y + 0.08); p.lineTo(x + 0.12, y - 0.13); }), line: mix(base, row % 3 ? "#ffffff" : "#1d1426", row % 3 ? 0.38 : 0.3), width: 0.085 });
        }
      break;
    case "stained-glass": {
      const spokes = Array.from({ length: 6 }, (_, i) => (i / 6) * TAU + rnd(i, 61) * 0.35);
      const tones = [mix(base, "#ffffff", 0.42), kind.flesh, mix(base, "#1d1040", 0.28), base, mix(kind.flesh, base, 0.5), mix(base, "#ffffff", 0.2)];
      spokes.forEach((a, i) => {
        const b = i === 5 ? spokes[0] + TAU : spokes[i + 1];
        out.push({ path: shape((p) => { p.moveTo(0, 0); p.arc(0, 0, 1.1, a, b); p.closePath(); }), fill: tones[i] });
      });
      out.push({ path: dot(0, 0, 0.38), fill: mix(kind.flesh, "#ffffff", 0.25) });
      out.push({ path: shape((p) => { for (const a of spokes) { p.moveTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38); p.lineTo(Math.cos(a) * 1.05, Math.sin(a) * 1.05); } p.moveTo(0.38, 0); p.arc(0, 0, 0.38, 0, TAU); }), line: "#2a2430", width: 0.085 });
      break;
    }
    case "disco":
      // Rows of mirrors that follow the round of the ball.
      for (let row = -3; row <= 3; row += 1)
        for (let col = -4; col < 4; col += 1) {
          const [y0, y1] = [Math.sin((row - 0.44) * 0.44), Math.sin((row + 0.44) * 0.44)];
          const at = (n: number, y: number) => Math.sin(n * 0.39) * Math.sqrt(Math.max(0, 1 - y * y)) * 1.02;
          const v = rnd(row * 31 + col, 71);
          out.push({
            path: shape((p) => { p.moveTo(at(col + 0.08, y0), y0); p.lineTo(at(col + 0.92, y0), y0); p.lineTo(at(col + 0.92, y1), y1); p.lineTo(at(col + 0.08, y1), y1); p.closePath(); }),
            fill: v > 0.84 ? "#ffffff" : v > 0.5 ? mix(base, "#ffffff", 0.45) : v > 0.25 ? base : mix(base, "#1a1a3a", 0.35),
          });
        }
      break;
    default:
      switch (sortOf(kind)) {
        case "golden":
          out.push({ path: dot(0, 0, 1.05), fill: mix(base, "#b8640a", 0.42) }, { path: dot(-0.14, -0.16, 0.9), fill: base }, { path: dot(-0.26, -0.3, 0.6), fill: mix(base, "#fff3b0", 0.45) });
          out.push({ path: star(0.34, 0.3, 0.34, 4, 0.24), fill: "#ffffff" }, { path: star(-0.36, 0.42, 0.17, 4, 0.26), fill: "#ffffff" });
          break;
        case "ice": {
          // An orange frozen in the middle of a cut block.
          const corner = (i: number, d: number) => [Math.cos((i / 7) * TAU + 0.3) * d, Math.sin((i / 7) * TAU + 0.3) * d] as const;
          for (let i = 0; i < 7; i += 1)
            out.push({ path: shape((p) => { p.moveTo(...corner(i, 0.62)); p.lineTo(...corner(i, 1.2)); p.lineTo(...corner(i + 1, 1.2)); p.lineTo(...corner(i + 1, 0.62)); p.closePath(); }), fill: mix(base, i % 2 ? "#ffffff" : "#3f8fd0", [0.62, 0.3, 0.3, 0.16, 0.12, 0.34, 0.44][i]) });
          out.push({ path: dot(0, 0.05, 0.44), fill: "#f08a2c" }, { path: dot(-0.12, -0.08, 0.17), fill: "#ffc07a" }, { path: dot(0.13, -0.42, 0.17, 0.08, -0.5), fill: "#4fae58" });
          out.push({ path: shape((p) => { for (let i = 0; i <= 7; i += 1) p.lineTo(...corner(i, 0.62)); p.closePath(); }), line: "#ffffff", width: 0.07 });
          out.push({ path: shape((p) => { p.moveTo(0.95, -0.2); p.lineTo(0.6, -0.05); p.lineTo(0.66, 0.2); p.lineTo(0.42, 0.42); }), line: "#ffffff", width: 0.05 });
          break;
        }
        case "pomegranate":
          out.push({ path: dot(0, 0, 1.05), fill: mix(base, "#5a0a2a", 0.4) }, { path: dot(-0.1, -0.12, 0.93), fill: base }, { path: dot(-0.3, -0.3, 0.56, 0.5), fill: mix(base, "#ff9a5a", 0.32) });
          // Soft edges between the chambers, and a freckled peel.
          for (const x of [-0.62, 0.05, 0.66]) out.push({ path: shape((p) => { p.moveTo(x * 0.25, -0.94); p.bezierCurveTo(x * 1.1, -0.5, x * 1.1, 0.4, x * 0.3, 0.94); }), line: mix(base, "#5a0a2a", 0.34), width: 0.035 });
          for (let i = 0; i < 16; i += 1) out.push({ path: dot(Math.cos(i * 2.4) * Math.sqrt(i / 16) * 0.88, Math.sin(i * 2.4) * Math.sqrt(i / 16) * 0.88, 0.016 + rnd(i, 3) * 0.014), fill: mix(base, "#ffc98a", 0.5), faint: true });
          break;
        case "melon":
          for (let i = -2; i <= 2; i += 1)
            out.push({
              path: shape((p) => {
                const x = (t: number, side: number) => Math.sin(i * 0.56) * Math.sqrt(Math.max(0, 1 - t * t)) * 1.02 + side * (0.075 + (Math.round((t + 1) * 5) % 2) * 0.05) * Math.sqrt(Math.max(0.02, 1 - t * t));
                for (let n = 0; n <= 10; n += 1) p.lineTo(x(n / 5 - 1, -1), n / 5 - 1);
                for (let n = 10; n >= 0; n -= 1) p.lineTo(x(n / 5 - 1, 1), n / 5 - 1);
                p.closePath();
              }),
              fill: mix(base, "#0c3a34", 0.55),
            });
          break;
        case "plum":
        case "peach":
          out.push({ path: shape((p) => { p.moveTo(0.02, -1); p.bezierCurveTo(0.42, -0.5, 0.4, 0.2, 0.06, 0.62); }), line: mix(base, "#3a0a3a", 0.32), width: 0.07 });
          break;
        default:
          // Pores of a peel.
          for (let i = 0; i < 11; i += 1) out.push({ path: dot(Math.cos(i * 2.4) * Math.sqrt(i / 11) * 0.86, Math.sin(i * 2.4) * Math.sqrt(i / 11) * 0.86, 0.04), fill: mix(base, "#5a2a10", 0.26), faint: true });
      }
  }
  return out;
}

/** Draws marks flat, in fruit radii. */
export function paintMarks(c: Ctx, marks: Mark[]) {
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const mark of marks) {
    if (mark.fill) {
      c.fillStyle = mark.fill;
      c.fill(mark.path);
    }
    if (mark.line) {
      c.strokeStyle = mark.line;
      c.lineWidth = mark.width ?? 0.05;
      c.stroke(mark.path);
    }
  }
}

export const clipRound = (c: Ctx, r = 1) => {
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.clip();
};

/** The flesh of a half. */
export const fleshColor = (kind: FruitKind, skin: string) => (skin === "golden" ? mix(kind.flesh, "#ffd65a", 0.35) : skin === "cosmic" ? mix(kind.flesh, "#2a1d5c", 0.25) : kind.flesh);

/** Everything on a cut face inside the rind, by the kind of fruit; the cut runs along y = 0. */
export function fleshMarks(kind: FruitKind, skin: string): Mark[] {
  const flesh = fleshColor(kind, skin);
  const sort = sortOf(kind);
  const bowl = (r: number) => shape((p) => { p.arc(0, 0, r, 0, Math.PI); p.closePath(); });
  const out: Mark[] = [];
  if (sort === "golden") {
    out.push({ path: bowl(0.87), fill: mix(flesh, "#ffffff", 0.35) }, { path: bowl(0.7), fill: flesh });
    for (const a of [0.45, 1.2, 1.94, 2.7]) out.push({ path: dot(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.13, 0.065, a), fill: "#a8620f" });
  } else if (sort === "ice") {
    out.push({ path: bowl(0.9), fill: mix(flesh, "#ffffff", 0.4) }, { path: bowl(0.68), fill: mix(flesh, kind.skin, 0.55) });
    out.push({ path: bowl(0.46), fill: "#f08a2c" }, { path: bowl(0.34), fill: "#ffc98a" });
    out.push({ path: shape((p) => { p.moveTo(-0.8, 0.2); p.lineTo(-0.58, 0.3); p.lineTo(-0.56, 0.5); }), line: "#ffffff", width: 0.05 });
  } else if (sort === "pomegranate") {
    out.push({ path: bowl(0.92), fill: "#ffe2bd" }, { path: bowl(0.84), fill: "#f7c9a0" });
    // Three chambers packed with seeds, pale skin between them.
    for (let row = 0; row < 5; row += 1)
      for (let col = -5; col <= 5; col += 1) {
        const [x, y] = [col * 0.17 + (row % 2 ? 0.085 : 0), 0.1 + row * 0.155];
        const wall = Math.min(...[1.05, 2.1].map((a) => Math.abs(x * Math.sin(a) - y * Math.cos(a))));
        if (Math.hypot(x, y) > 0.76 || wall < 0.055) continue;
        const turn = Math.atan2(y, x);
        out.push({ path: dot(x, y, 0.09, 0.07, turn), fill: mix("#e0183c", "#8a0a2a", rnd(row * 11 + col, 8) * 0.45) });
        out.push({ path: dot(x - 0.02, y - 0.022, 0.025), fill: "#ff9aa8", faint: true });
      }
  } else if (sort === "orange" || sort === "lime" || sort === "lemon") {
    const juicy = mix(flesh, kind.skin, 0.42);
    out.push({ path: bowl(0.85), fill: mix(flesh, "#ffffff", 0.45) });
    for (let i = 0; i < 5; i += 1) {
      const [a, b] = [(i / 5) * Math.PI + 0.07, ((i + 1) / 5) * Math.PI - 0.07];
      const m = (a + b) / 2;
      out.push({ path: shape((p) => { p.moveTo(Math.cos(m) * 0.13, Math.sin(m) * 0.13); p.lineTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72); p.quadraticCurveTo(Math.cos(m) * 0.86, Math.sin(m) * 0.86, Math.cos(b) * 0.72, Math.sin(b) * 0.72); p.closePath(); }), fill: juicy });
    }
  } else if (sort === "melon") {
    out.push({ path: bowl(0.87), fill: mix(flesh, "#f4ffd8", 0.72) }, { path: bowl(0.74), fill: flesh });
    for (const [a, d] of [[0.35, 0.5], [0.95, 0.5], [1.57, 0.52], [2.2, 0.5], [2.8, 0.5], [1.2, 0.24], [2, 0.24]]) out.push({ path: dot(Math.cos(a) * d, Math.sin(a) * d + 0.05, 0.075, 0.042, a), fill: "#33131d" });
  } else {
    out.push({ path: bowl(0.86), fill: flesh }, { path: bowl(0.56), fill: mix(flesh, kind.skin, 0.2) });
    out.push({ path: shape((p) => { p.ellipse(0, 0, 0.27, 0.34, 0, 0, Math.PI); p.closePath(); }), fill: mix(flesh, "#4a2010", 0.68) });
    out.push({ path: shape((p) => { p.moveTo(-0.08, 0.06); p.quadraticCurveTo(-0.12, 0.17, -0.02, 0.25); }), line: mix(flesh, "#4a2010", 0.35), width: 0.045 });
  }
  if (skin === "cosmic") for (let i = 0; i < 6; i += 1) out.push({ path: star((rnd(i, 9) - 0.5) * 1.2, 0.14 + rnd(i, 10) * 0.42, 0.09, 4, 0.35), fill: "#ffffff" });
  if (skin === "plush") for (let i = 0; i < 9; i += 1) out.push({ path: shape((p) => { p.moveTo(-0.84 + i * 0.19, 0.045); p.lineTo(-0.74 + i * 0.19, 0.045); }), line: "#ffffff", width: 0.07 });
  return out;
}

const makeForms = () => ({
  leaf: shape((p) => {
  p.moveTo(0.02, -0.92);
  p.quadraticCurveTo(0.12, -1.24, 0.6, -1.2);
  p.quadraticCurveTo(0.48, -0.9, 0.02, -0.92);
  p.closePath();
}),
  vein: shape((p) => {
  p.moveTo(0.1, -0.97);
  p.quadraticCurveTo(0.28, -1.1, 0.48, -1.15);
}),
  stem: shape((p) => {
  p.moveTo(0, -0.84);
  p.quadraticCurveTo(0, -1, 0.07, -1.14);
}),
  cross: shape((p) => { p.moveTo(-0.34, -0.34); p.lineTo(0.34, 0.34); p.moveTo(0.34, -0.34); p.lineTo(-0.34, 0.34); }),
  cap: shape((p) => p.rect(-0.24, -1.24, 0.48, 0.3)),
  fuse: shape((p) => { p.moveTo(0, -1.2); p.quadraticCurveTo(0.28, -1.66, 0.5, -1.5); }),
  /** Splashes of juice: a blot with arms and a few loose drops, about one unit across. */
  blots: [0, 1, 2].map((n) =>
    shape((p) => {
      // Uneven arms, some short and fat, some long and thin, around an uneven middle.
      const arms = Array.from({ length: 9 }, (_, i) => ({ a: ((i + (rnd(i, n + 1) - 0.5) * 0.75) / 9) * TAU, long: 0.08 + rnd(i, n + 4) ** 1.6 * 0.62, wide: 0.1 + rnd(i, n + 7) * 0.12 }));
      for (let i = 0; i < 120; i += 1) {
        const a = (i / 120) * TAU;
        let d = 0.46 + Math.sin(a * 2 + n) * 0.05 + Math.sin(a * 3 + n * 2) * 0.03;
        for (const arm of arms) {
          const off = Math.abs(((a - arm.a + Math.PI * 3) % TAU) - Math.PI);
          d += arm.long * Math.exp(-((off / arm.wide) ** 2)) * 0.85;
        }
        p.lineTo(Math.cos(a) * d, Math.sin(a) * d * 0.88);
      }
      p.closePath();
      // Loose drops thrown on past the longer arms.
      arms.forEach((arm, i) => {
        if (arm.long < 0.2) return;
        const [d, r] = [0.62 + arm.long + rnd(i, n + 11) * 0.16, 0.035 + rnd(i, n + 13) * 0.07];
        const [x, y] = [Math.cos(arm.a) * d, Math.sin(arm.a) * d * 0.88];
        p.moveTo(x + r, y);
        p.arc(x, y, r, 0, TAU);
      });
    }),
  ),
});
let made: ReturnType<typeof makeForms> | null = null;
/** Forms every technique uses, made on first use because the server has no paths. */
export const forms = () => (made ??= makeForms());
/** Where a bomb's fuse burns. */
export const SPARK = [0.5, -1.5] as const;
export const blotOf = (splat: JuiceSplat) => Math.floor((splat.blobs[0]?.rot ?? 0) * 7) % 3;

/** The grain of the chopping board: lines that part around a few knots. */
export function boardGrain(w: number, h: number) {
  const knots = [[0.23, 0.3, 26], [0.72, 0.66, 32], [0.9, 0.16, 18], [0.42, 0.9, 20]].map(([x, y, r]) => ({ x: x * w, y: y * h, r }));
  const lines: { path: Path2D; at: number }[] = [];
  for (let y = -30, i = 0; y < h + 30; i += 1, y += 11 + rnd(i, 3) * 13)
    lines.push({
      at: i,
      path: shape((p) => {
        for (let x = 0; x <= w + 12; x += 12) {
          let py = y + Math.sin(x / 170 + i * 0.35) * 5 + Math.sin(x / 61 + i) * 1.2;
          for (const k of knots) {
            const d = y - k.y;
            py += (d < 0 ? -1 : 1) * k.r * 1.15 * Math.exp(-Math.abs(d) / (k.r * 1.6)) * Math.exp(-(((x - k.x) / (k.r * 2.4)) ** 2));
          }
          p.lineTo(x, py);
        }
      }),
    });
  return { lines, knots };
}

// ---------------------------------------------------------------------------------------------
// A pen for moving parts
// ---------------------------------------------------------------------------------------------

export type Ink = { css: string; rgb: Rgb; alpha: number };
const inks = new Map<string, Ink>();

/** A color as the canvas gives it back, taken apart. */
function ink(style: string | CanvasGradient | CanvasPattern): Ink | null {
  if (typeof style !== "string") return null;
  let found = inks.get(style);
  if (!found) {
    const parts = style.startsWith("rgba") ? style.slice(5, -1).split(",").map(Number) : null;
    const rgb = parts ? (parts.slice(0, 3) as Rgb) : toRgb(style);
    found = { css: `rgb(${rgb.join(",")})`, rgb, alpha: parts ? parts[3] : 1 };
    if (inks.size > 4000) inks.clear();
    inks.set(style, found);
  }
  return found;
}

/** Corners of the path so far. */
export type Box = { x0: number; y0: number; x1: number; y1: number };
type Hand = {
  fill: (c: Ctx, color: Ink, box: Box) => void;
  stroke: (c: Ctx, color: Ink, box: Box) => void;
  /** Smooth gradients become this many flat steps. */
  bands?: number;
};

/** Gradients by their colors, cut into steps; glows ask for the same ones in every frame. */
const cuts = new Map<string, string[]>();

/** A gradient that waits for all its colors before it is cut into steps. */
class Banded {
  stops: [number, string][] = [];
  constructor(readonly make: () => CanvasGradient) {}
  addColorStop(at: number, color: string) {
    this.stops.push([at, color]);
  }
  cut(bands: number) {
    const gradient = this.make();
    const key = `${bands}|${this.stops.join("|")}`;
    let steps = cuts.get(key);
    if (!steps) {
      if (cuts.size > 200) cuts.clear();
      cuts.set(key, (steps = this.read(bands)));
    }
    steps.forEach((color, i) => {
      gradient.addColorStop(i / bands, color);
      gradient.addColorStop((i + 1) / bands, color);
    });
    return gradient;
  }
  private read(bands: number) {
    const [probe, g] = blank(64, 1, true);
    const ramp = g.createLinearGradient(0, 0, 64, 0);
    for (const [at, color] of this.stops) ramp.addColorStop(at, color);
    g.fillStyle = ramp;
    g.fillRect(0, 0, probe.width, 1);
    const data = g.getImageData(0, 0, 64, 1).data;
    return Array.from({ length: bands }, (_, i) => {
      const n = Math.round((i / Math.max(1, bands - 1)) * 63) * 4;
      return css([data[n], data[n + 1], data[n + 2]], data[n + 3] / 255);
    });
  }
}

/**
 * Stands in for the canvas, so the game's own blades, juice and scenery run through it unchanged. Each filled shape and
 * each line is handed over with its color, while its path is ready on the real canvas. Gradients are filled as they are.
 */
export function livePen(c: Ctx, hand: Hand): Ctx {
  let box: Box = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
  const add = (x: number, y: number, r = 0) => {
    box.x0 = Math.min(box.x0, x - r);
    box.y0 = Math.min(box.y0, y - r);
    box.x1 = Math.max(box.x1, x + r);
    box.y1 = Math.max(box.y1, y + r);
  };
  const own: Record<string, unknown> = {
    beginPath() {
      box = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      c.beginPath();
    },
    moveTo(x: number, y: number) {
      add(x, y);
      c.moveTo(x, y);
    },
    lineTo(x: number, y: number) {
      add(x, y);
      c.lineTo(x, y);
    },
    arc(x: number, y: number, r: number, from: number, to: number, back?: boolean) {
      add(x, y, r);
      c.arc(x, y, r, from, to, back);
    },
    ellipse(x: number, y: number, rx: number, ry: number, turn: number, from: number, to: number) {
      add(x, y, Math.max(rx, ry));
      c.ellipse(x, y, rx, ry, turn, from, to);
    },
    fill() {
      const color = ink(c.fillStyle);
      if (color) hand.fill(c, color, box);
      else c.fill();
    },
    stroke() {
      const color = ink(c.strokeStyle);
      if (color) hand.stroke(c, color, box);
      else c.stroke();
    },
    fillRect(x: number, y: number, w: number, h: number) {
      const color = ink(c.fillStyle);
      if (!color) return c.fillRect(x, y, w, h);
      c.beginPath();
      c.rect(x, y, w, h);
      hand.fill(c, color, { x0: x, y0: y, x1: x + w, y1: y + h });
    },
  };
  if (hand.bands) {
    own.createLinearGradient = (x0: number, y0: number, x1: number, y1: number) => new Banded(() => c.createLinearGradient(x0, y0, x1, y1));
    own.createRadialGradient = (...a: Parameters<Ctx["createRadialGradient"]>) => new Banded(() => c.createRadialGradient(...a));
  }
  return new Proxy(c, {
    get(target, name) {
      if (typeof name === "string" && Object.hasOwn(own, name)) return own[name];
      const value = Reflect.get(target, name, target) as unknown;
      if (typeof value !== "function") return value;
      const bound = (value as (...args: unknown[]) => unknown).bind(target);
      if (typeof name === "string") own[name] = bound;
      return bound;
    },
    set: (target, name, value) => Reflect.set(target, name, value instanceof Banded ? value.cut(hand.bands ?? 5) : value, target),
  });
}

export const css = (rgb: Rgb, alpha = 1) => (alpha >= 1 ? `rgb(${rgb.map(Math.round).join(",")})` : `rgba(${rgb.map(Math.round).join(",")},${alpha.toFixed(3)})`);
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const light = ([r, g, b]: Rgb) => (r * 0.299 + g * 0.587 + b * 0.114) / 255;
