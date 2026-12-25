import { mix, withAlpha } from "./engine";
import { paintSprite, pictureStore, stamp, towerRes, type Sprite } from "./stacker-cache";

/**
 * Tower Stacker worlds, which rebuild the whole scene: Old Library, Clockwork and High-Rise.
 * A slab fills exactly the box the game gives it. Slabs and scenery are painted once into cached
 * pictures (stacker-cache.ts); only turning gears, dust, lights and traffic are drawn live.
 */

type Ctx = CanvasRenderingContext2D;
type P3 = [number, number, number];
export type Side = "front" | "right" | "top";
export type WorldFace = { id: Side; len: number; at: (u: number, v: number) => P3 };
export type Solid = { cx: number; cz: number; w: number; d: number; y0: number; y1: number };
type FacePaint = (c: Ctx, face: WorldFace) => void;

export type WorldSlab = Solid & {
  level: number;
  flash: number;
  alpha: number;
  top: boolean;
  /** Everything about the equipped cosmetics that changes the picture. */
  key: string;
  color: string;
  /** Grain, veins or brushing of the equipped material. */
  material: FacePaint | null;
  /** The equipped tower theme's pattern for a face, and what it puts on the top slab. */
  motif: FacePaint | null;
  crown: ((c: Ctx, slab: Solid & { level: number }) => void) | null;
};

export type WorldView = {
  cw: number;
  ch: number;
  camera: number;
  now: number;
  animate: boolean;
  /** Equipped scenery: its name, the light it throws, and a painter for the view itself (null for the default). */
  scenery: string;
  light: string | null;
  view: ((c: Ctx, w: number, h: number) => void) | null;
};

export type StackerWorld = {
  /** The place behind the tower, in screen pixels. */
  sky: (c: Ctx, v: WorldView) => void;
  /** What the tower stands on; its top is the 100 by 100 square at height 0. */
  base: (c: Ctx, now: number, animate: boolean) => void;
  slab: (c: Ctx, slab: WorldSlab) => void;
  /** What moves on a slab, drawn over the finished tower. */
  live?: (c: Ctx, slab: WorldSlab, now: number, animate: boolean) => void;
};

const TAU = Math.PI * 2;
const ISO = Math.cos(Math.PI / 6);
const rnd = (i: number, salt = 0) => {
  const v = Math.sin(i * 12.9898 + salt * 78.233 + 1.7) * 43758.5453;
  return v - Math.floor(v);
};
const pick = <T,>(list: T[], v: number) => list[Math.floor(v * list.length) % list.length];
const mod = (a: number, n: number) => ((a % n) + n) % n;

// ---------------------------------------------------------------------------------------------
// Painting helpers
// ---------------------------------------------------------------------------------------------

const pictures = pictureStore(36_000_000);

/** Scenery parts painted once, at the size they have on the canvas `res` was read from. */
const picture = (key: string, w: number, h: number, res: number, paint: (g: Ctx) => void) =>
  pictures.get(`${key}|${w.toFixed(1)}x${h.toFixed(1)}|${res.toFixed(3)}`, () => paintSprite(res, { x0: 0, y0: 0, x1: w, y1: h }, paint));

/** Pixels to the unit on this canvas. */
const resOf = (c: Ctx) => c.getTransform().a;

/** A picture that changes now and then: painted again at most every `every` ms, and only when `state` has changed. */
function slowPicture(key: string, w: number, h: number, res: number, state: string, now: number, every: number, paint: (g: Ctx) => void) {
  const sprite = picture(key, w, h, res, () => {});
  const last = painted.get(sprite.canvas);
  if (last && (last.state === state || Math.abs(now - last.at) < every)) return sprite;
  painted.set(sprite.canvas, { state, at: now });
  const g = sprite.canvas.getContext("2d");
  if (g) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, sprite.canvas.width, sprite.canvas.height);
    g.setTransform(res, 0, 0, res, 0, 0);
    paint(g);
  }
  return sprite;
}
const painted = new WeakMap<HTMLCanvasElement, { state: string; at: number }>();

function fade(g: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const f = g.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) f.addColorStop(at, color);
  return f;
}

function pool(g: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, withAlpha(color, alpha));
  f.addColorStop(0.4, withAlpha(color, alpha * 0.38));
  f.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = f;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

const fillRect = (g: Ctx, color: string | CanvasGradient, x: number, y: number, w: number, h: number) => {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
};

/** Runs `paint` flat on one face: x runs along the edge, y runs down (on the top face: towards the viewer). */
export function onFace(c: Ctx, b: Solid, side: Side, paint: (w: number, h: number) => void) {
  const x0 = b.cx - b.w / 2;
  const x1 = b.cx + b.w / 2;
  const z0 = b.cz - b.d / 2;
  const z1 = b.cz + b.d / 2;
  c.save();
  if (side === "front") c.transform(ISO, 0.5, 0, 1, (x0 - z1) * ISO, (x0 + z1) / 2 - b.y1);
  else if (side === "right") c.transform(ISO, -0.5, 0, 1, (x1 - z1) * ISO, (x1 + z1) / 2 - b.y1);
  else c.transform(ISO, 0.5, -ISO, 0.5, (x0 - z0) * ISO, (x0 + z0) / 2 - b.y1);
  if (side === "top") paint(b.w, b.d);
  else paint(side === "front" ? b.w : b.d, b.y1 - b.y0);
  c.restore();
}

export const SIDES: Side[] = ["front", "right", "top"];
/** The game's light: top brightest, left side lit, right side in shade. */
const tone = (color: string, side: Side) => (side === "top" ? mix(color, "#ffffff", 0.12) : mix(color, "#000000", side === "front" ? 0.1 : 0.36));

function solid(c: Ctx, b: Solid, color: string) {
  for (const side of SIDES) onFace(c, b, side, (w, h) => fillRect(c, tone(color, side), 0, 0, w + 0.2, h + 0.2));
}

export const boxAt =(cx: number, cz: number, w: number, d: number, y0: number, y1: number): Solid => ({ cx, cz, w, d, y0, y1 });

/** The part of a face between two heights, for the motifs and materials that think in 0 to 1. */
function faceOf(b: Solid, id: Side, inset = 0): WorldFace {
  const x0 = b.cx - b.w / 2;
  const z0 = b.cz - b.d / 2;
  const v = (k: number) => inset + k * (1 - inset * 2);
  const h = b.y1 - b.y0;
  if (id === "front") return { id, len: b.w, at: (u, k) => [x0 + u * b.w, b.y0 + v(k) * h, z0 + b.d] };
  if (id === "right") return { id, len: b.d, at: (u, k) => [x0 + b.w, b.y0 + v(k) * h, z0 + (1 - u) * b.d] };
  return { id, len: b.w, at: (u, k) => [x0 + v(u) * b.w, b.y1, z0 + v(k) * b.d] };
}

function clipFace(c: Ctx, f: WorldFace, paint: () => void) {
  c.save();
  c.beginPath();
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const [x, y, z] = f.at(u, v);
    c.lineTo((x - z) * ISO, (x + z) / 2 - y);
  }
  c.closePath();
  c.clip();
  paint();
  c.restore();
}

// ---------------------------------------------------------------------------------------------
// Slab cache
// ---------------------------------------------------------------------------------------------

const slabs = pictureStore(12_000_000);
/** Room above a slab for what a tower theme puts on it. */
const CROWN = 26;

/** A slab's picture, painted when it first appears; a trimmed slab is a new picture. */
export function slabSprite<T extends WorldSlab>(c: Ctx, world: string, slab: T, paint: (g: Ctx, b: T) => void, topDiffers = !!slab.crown) {
  const res = towerRes(c);
  const top = slab.top && topDiffers;
  const h = slab.y1 - slab.y0;
  const halfW = ((slab.w + slab.d) / 2) * ISO + 2;
  const halfH = (slab.w + slab.d) / 4 + 2;
  const id = `${world}|${slab.key}|${slab.level}|${slab.w.toFixed(1)}|${slab.d.toFixed(1)}|${top}|${res}`;
  const sprite = slabs.get(id, () =>
    paintSprite(res, { x0: -halfW, y0: -halfH - h - (top ? CROWN : 0), x1: halfW, y1: halfH }, (g) => paint(g, { ...slab, cx: 0, cz: 0, y0: 0, y1: h })),
  );
  stamp(c, sprite, (slab.cx - slab.cz) * ISO, (slab.cx + slab.cz) / 2 - slab.y0);
}

/** The white blink of a perfect drop, over the slab's whole outline. */
export function flashOver(c: Ctx, b: WorldSlab) {
  if (b.flash <= 0) return;
  c.fillStyle = withAlpha("#ffffff", b.flash);
  for (const side of SIDES) onFace(c, b, side, (w, h) => c.fillRect(0, 0, w, h));
}

// ---------------------------------------------------------------------------------------------
// Shared: the view outside, dust
// ---------------------------------------------------------------------------------------------

/** A quiet moonlit evening, seen when no scenery is equipped. */
function evening(g: Ctx, w: number, h: number) {
  fillRect(g, fade(g, 0, 0, 0, h, [[0, "#152347"], [0.55, "#3d5686"], [1, "#a9a3a8"]]), 0, 0, w, h);
  for (let i = 0; i < 40; i += 1) fillRect(g, withAlpha("#ffffff", 0.2 + rnd(i, 3) * 0.6), rnd(i, 1) * w, rnd(i, 2) * h * 0.6, 1.2, 1.2);
  pool(g, w * 0.62, h * 0.24, w * 0.5, "#dfe8ff", 0.4);
  g.fillStyle = "#f3f0e2";
  g.beginPath();
  g.arc(w * 0.62, h * 0.24, w * 0.075, 0, TAU);
  g.fill();
}

/** Changes when the view outside does: with the camera, and all the time while things move. */
const viewState = (v: WorldView) => (v.view ? `${Math.round(v.camera / 6)}|${v.animate ? Math.round(v.now) : 0}` : "");

/** The equipped scenery on a small canvas, refreshed a few times a second: it is only seen through glass. */
const outsideView = (v: WorldView, w: number, h: number) => slowPicture(`outside-${v.scenery}`, w, h, 1.5, viewState(v), v.now, 90, (g) => (v.view ? v.view(g, w, h) : evening(g, w, h)));

function dust(c: Ctx, v: WorldView, u: number, count: number, color: string, region: (k: number, l: number) => [number, number]) {
  const t = v.animate ? v.now : 0;
  for (let i = 0; i < count; i += 1) {
    const [x, y] = region(mod(rnd(i, 51) + t * 0.000012 * (0.5 + rnd(i, 52)), 1), mod(rnd(i, 53) + t * 0.00002 * (0.4 + rnd(i, 54)) + v.camera * 0.0005, 1));
    c.fillStyle = withAlpha(color, 0.12 + 0.5 * rnd(i, 55) * (0.6 + 0.4 * Math.sin(t / 1400 + i * 2)));
    c.beginPath();
    c.arc(x + Math.sin(t / 2600 + i) * 7 * u, y, (0.6 + rnd(i, 56) * 1.1) * u, 0, TAU);
    c.fill();
  }
}

const unitOf = (v: WorldView) => Math.min(v.cw / 440, v.ch / 560);

// ---------------------------------------------------------------------------------------------
// Old Library: leather-bound books on a reading desk, in a library without a ceiling
// ---------------------------------------------------------------------------------------------

const GILT = "#e8bf62";
const PAPER = "#f0e0bb";
const LABELS = ["#3a1218", "#13261f", "#1a1d38", "#2b1a10"];

function spine(g: Ctx, w: number, h: number, leather: string, side: Side, level: number, plain: boolean) {
  const base = tone(leather, side);
  const gilt = side === "front" ? GILT : mix(GILT, "#000000", 0.26);
  fillRect(g, base, 0, 0, w, h);
  if (!plain) {
    const bands = w >= 72 ? 5 : w >= 44 ? 4 : w >= 26 ? 2 : 0;
    const gap = w / (bands + 1);
    const middle = Math.floor(bands / 2);
    for (let i = 0; i <= bands; i += 1) {
      const x = i * gap;
      if (bands >= 4 && i === middle) {
        // The title label: another leather, framed and ruled in gold.
        fillRect(g, tone(pick(LABELS, rnd(level, 4)), side), x + 3, 1.4, gap - 6, h - 2.8);
        g.strokeStyle = gilt;
        g.lineWidth = 0.45;
        g.strokeRect(x + 4, 2.6, gap - 8, h - 5.2);
        fillRect(g, gilt, x + gap * 0.32, h / 2 - 1.5, gap * 0.36, 0.8);
        fillRect(g, gilt, x + gap * 0.4, h / 2 + 0.9, gap * 0.2, 0.6);
      } else if (gap >= 11) {
        // A small gold lozenge stamped between the bands.
        g.fillStyle = gilt;
        g.beginPath();
        g.moveTo(x + gap / 2, h / 2 - 2.6);
        g.lineTo(x + gap / 2 + 1.7, h / 2);
        g.lineTo(x + gap / 2, h / 2 + 2.6);
        g.lineTo(x + gap / 2 - 1.7, h / 2);
        g.fill();
      }
    }
    for (let i = 1; i <= bands; i += 1) {
      const x = i * gap;
      fillRect(g, gilt, x - 2.9, 0.6, 0.5, h - 1.2);
      fillRect(g, gilt, x + 2.4, 0.6, 0.5, h - 1.2);
      fillRect(g, fade(g, x - 1.6, 0, x + 1.7, 0, [[0, mix(base, "#ffffff", 0.34)], [0.45, base], [1, mix(base, "#000000", 0.55)]]), x - 1.6, 0, 3.3, h);
    }
  }
  // Rounded back: light along the upper third, dark where it rolls under.
  fillRect(g, fade(g, 0, 0, 0, h, [[0, "rgb(0 0 0 / 0.3)"], [0.1, "rgb(255 240 210 / 0.1)"], [0.27, "rgb(255 240 210 / 0.34)"], [0.5, "rgb(255 240 210 / 0)"], [0.8, "rgb(0 0 0 / 0.26)"], [1, "rgb(0 0 0 / 0.62)"]]), 0, 0, w, h);
  if (w > 9) for (const x of [0, w - 1.1]) fillRect(g, "rgb(0 0 0 / 0.28)", x, 0, 1.1, h);
}

function pages(g: Ctx, w: number, h: number, leather: string, side: Side, level: number) {
  const board = 2.1;
  const shade = side === "front" ? 0 : 0.2;
  const edge = Math.min(1.6, w * 0.08);
  const cover = tone(leather, side);
  fillRect(g, mix(leather, "#0c0503", 0.8), 0, 0, w, h);
  fillRect(g, mix(PAPER, "#2a1608", shade), edge, board, w - edge * 2, h - board * 2);
  // Sheets of uneven tone, then the shadow the upper board throws on them.
  for (let i = 0; i < 9; i += 1) fillRect(g, withAlpha("#6b4a22", 0.1 + rnd(level * 9 + i, 6) * 0.3), edge, board + 0.6 + i * 1.05, w - edge * 2, 0.32);
  if (w > 30) {
    for (let i = 0; i < 4; i += 1) fillRect(g, withAlpha("#5a3a18", 0.14), edge + rnd(level + i, 7) * (w - 14), board + 1 + rnd(level + i, 8) * 7, 6 + rnd(i, 9) * 9, 0.7);
  }
  fillRect(g, fade(g, 0, board, 0, h - board, [[0, "rgb(30 12 4 / 0.62)"], [0.26, "rgb(30 12 4 / 0.08)"], [0.8, "rgb(30 12 4 / 0)"], [1, "rgb(30 12 4 / 0.24)"]]), edge, board, w - edge * 2, h - board * 2);
  if (w > 40 && rnd(level, 11) > 0.6) {
    const x = w * (0.25 + rnd(level, 12) * 0.5);
    fillRect(g, mix("#b3202c", "#000000", shade), x, h * 0.42, 1.8, h * 0.58);
    fillRect(g, "rgb(0 0 0 / 0.25)", x + 1.8, h * 0.46, 0.7, h * 0.4);
  }
  for (const y of [0, h - board]) {
    fillRect(g, cover, 0, y, w, board);
    fillRect(g, mix(cover, "#fff0d0", 0.42), 0, y, w, 0.55);
    fillRect(g, "rgb(0 0 0 / 0.42)", 0, y + board - 0.45, w, 0.45);
  }
}

function cover(g: Ctx, w: number, d: number, leather: string, level: number, spineLeft: boolean) {
  fillRect(g, tone(leather, "top"), 0, 0, w, d);
  const small = Math.min(w, d);
  for (let i = 0; i < (w * d) / 120; i += 1) fillRect(g, i % 2 ? "rgb(0 0 0 / 0.08)" : "rgb(255 236 200 / 0.07)", rnd(level + i, 13) * w * 0.96, rnd(level + i, 14) * d * 0.96, 3, 1.6);
  fillRect(g, fade(g, 0, 0, w, d, [[0, "rgb(255 232 190 / 0.24)"], [0.5, "rgb(255 232 190 / 0)"], [1, "rgb(0 0 0 / 0.24)"]]), 0, 0, w, d);
  // The hinge: a groove pressed along the spine.
  if (small > 22) {
    if (spineLeft) {
      fillRect(g, "rgb(0 0 0 / 0.3)", 0, d - 7, w, 1.3);
      fillRect(g, "rgb(255 236 200 / 0.2)", 0, d - 5.7, w, 0.7);
    } else {
      fillRect(g, "rgb(0 0 0 / 0.3)", w - 7, 0, 1.3, d);
      fillRect(g, "rgb(255 236 200 / 0.2)", w - 5.7, 0, 0.7, d);
    }
  }
  if (small > 30) {
    const iw = w - (spineLeft ? 8 : 15);
    const id = d - (spineLeft ? 15 : 8);
    g.strokeStyle = GILT;
    g.lineWidth = 1;
    g.strokeRect(4, 4, iw, id);
    g.lineWidth = 0.45;
    g.strokeRect(6.4, 6.4, iw - 4.8, id - 4.8);
    if (small > 52) {
      g.save();
      g.translate(4 + iw / 2, 4 + id / 2);
      const s = Math.min(iw, id) * 0.24;
      for (const k of [1, 0.78]) {
        g.lineWidth = k === 1 ? 0.9 : 0.45;
        g.beginPath();
        for (let i = 0; i <= 64; i += 1) {
          const a = (i / 64) * TAU;
          const r = s * k * (0.82 + 0.18 * Math.cos(a * 8));
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.stroke();
      }
      g.fillStyle = GILT;
      for (let i = 0; i < 8; i += 1) {
        g.rotate(TAU / 8);
        g.beginPath();
        g.ellipse(0, -s * 0.36, s * 0.09, s * 0.24, 0, 0, TAU);
        g.fill();
      }
      g.restore();
    }
    if (level % 3 === 1) {
      // Brass corner pieces.
      for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, d, 1, -1], [w, d, -1, -1]]) {
        g.save();
        g.translate(x, y);
        g.scale(sx, sy);
        g.fillStyle = "#c99a45";
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(12, 0);
        g.quadraticCurveTo(8, 8, 0, 12);
        g.fill();
        fillRect(g, "#fbe3a4", 3, 3, 1.8, 1.8);
        g.restore();
      }
    }
  }
  fillRect(g, "rgb(255 240 212 / 0.5)", 0, d - 0.8, w, 0.8);
  fillRect(g, "rgb(255 240 212 / 0.3)", w - 0.8, 0, 0.8, d);
}

function paintBook(g: Ctx, b: WorldSlab) {
  const leather = mix(mix(b.color, "#4a1c0e", 0.3), rnd(b.level, 2) > 0.5 ? "#ffffff" : "#000000", rnd(b.level, 3) * 0.1);
  // Every other book lies turned, so its spine faces the other way.
  const spineLeft = b.level % 2 === 1;
  for (const side of SIDES) {
    const back = side === (spineLeft ? "front" : "right");
    onFace(g, b, side, (w, h) => {
      if (side === "top") cover(g, w, h, leather, b.level, spineLeft);
      else if (back) spine(g, w, h, leather, side, b.level, !!b.motif);
      else pages(g, w, h, leather, side, b.level);
    });
    if (side !== "top" && !back) continue;
    const f = faceOf(b, side, side === "top" ? 0.16 : 0.12);
    g.save();
    g.globalAlpha = side === "top" ? 0.5 : 0.85;
    if (b.motif) clipFace(g, f, () => b.motif?.(g, f));
    if (b.material) clipFace(g, f, () => b.material?.(g, f));
    g.restore();
  }
  if (b.top) b.crown?.(g, b);
}

const BOOKS = ["#6a2a22", "#7a4a22", "#2f4436", "#2c3550", "#5a3a2a", "#80602f", "#4a2233", "#3c3a36", "#8a6a44"];

function shelfRow(g: Ctx, x0: number, y: number, w: number, h: number, seed: number) {
  fillRect(g, fade(g, 0, y, 0, y + h, [[0, "#0a0503"], [1, "#1c0f08"]]), x0, y, w, h);
  let x = x0 + 1;
  for (let i = 0; x < x0 + w - 5; i += 1) {
    const s = seed * 31 + i;
    const room = x0 + w - x;
    if (rnd(s, 1) > 0.93 && room > 34) {
      // A few books lying flat, with an urn on top.
      for (let k = 0; k < 3; k += 1) {
        const bw = 24 - k * 3;
        fillRect(g, pick(BOOKS, rnd(s + k, 2)), x + k, y + h - 6 - (k + 1) * 6, bw, 5.4);
        fillRect(g, "rgb(255 220 160 / 0.16)", x + k, y + h - 6 - (k + 1) * 6, bw, 1.2);
      }
      g.fillStyle = "#8a6a3a";
      g.beginPath();
      g.ellipse(x + 12, y + h - 31, 5, 6.5, 0, 0, TAU);
      g.fill();
      fillRect(g, "#6a4c26", x + 9.5, y + h - 40, 5, 4);
      x += 28;
      continue;
    }
    const bw = Math.min(room - 1, 5 + rnd(s, 3) * 7);
    const bh = (h - 6) * (0.62 + rnd(s, 4) * 0.32);
    const top = y + h - 6 - bh;
    const lean = rnd(s, 5) > 0.93 && room > 24;
    g.save();
    if (lean) {
      g.translate(x + bw, y + h - 6);
      g.rotate(0.16);
      g.translate(-x - bw + 6, -(y + h - 6));
    }
    fillRect(g, mix(pick(BOOKS, rnd(s, 6)), "#000000", rnd(s, 7) * 0.35), x, top, bw, bh);
    fillRect(g, "rgb(255 222 170 / 0.2)", x + bw * 0.2, top, bw * 0.25, bh);
    fillRect(g, "rgb(0 0 0 / 0.42)", x + bw - 1.3, top, 1.3, bh);
    if (rnd(s, 8) > 0.35) for (const k of [0.13, 0.2, 0.8]) fillRect(g, "rgb(226 178 92 / 0.62)", x, top + bh * k, bw - 1, 0.9);
    g.restore();
    x += bw + 0.5 + (lean ? 9 : 0);
  }
  fillRect(g, fade(g, 0, y, 0, y + h * 0.45, [[0, "rgb(0 0 0 / 0.72)"], [1, "rgb(0 0 0 / 0)"]]), x0, y, w, h * 0.45);
  fillRect(g, "#6b4022", x0, y + h - 6, w, 6);
  fillRect(g, "#a06a38", x0, y + h - 6, w, 1.2);
  fillRect(g, "#2c170b", x0, y + h - 1.6, w, 1.6);
}

function pilaster(g: Ctx, x: number, y: number, w: number, h: number) {
  fillRect(g, fade(g, x, 0, x + w, 0, [[0, "#2c170b"], [0.2, "#7a4a27"], [0.5, "#5c351b"], [1, "#25130a"]]), x, y, w, h);
  for (const k of [0.32, 0.5, 0.68]) fillRect(g, "rgb(0 0 0 / 0.34)", x + w * k - 0.6, y + 12, 1.2, h - 24);
}

const BAY = 236;
const STOREY = 300;
const WINDOW = { x: 124, y: 62, w: 92, h: 226 };

function arch(g: Ctx, inset: number) {
  const { x, y, w, h } = WINDOW;
  const r = w / 2 - inset;
  g.beginPath();
  g.moveTo(x + inset, y + h - inset);
  g.lineTo(x + inset, y + w / 2);
  g.arc(x + w / 2, y + w / 2, r, Math.PI, 0);
  g.lineTo(x + w - inset, y + h - inset);
  g.closePath();
}

/** One storey of the wall, flat: a gallery, shelves, and either a ladder (left wall) or a tall window (right wall). */
function paintWall(g: Ctx, left: boolean) {
  fillRect(g, "#2a160c", 0, 0, BAY, STOREY);
  for (let r = 0; r < 4; r += 1) {
    shelfRow(g, 14, 44 + r * 64, 92, 64, (left ? 1 : 40) + r);
    if (left) shelfRow(g, 122, 44 + r * 64, 100, 64, 20 + r);
  }
  if (!left) {
    fillRect(g, "#3a2012", 120, 44, 104, 256);
    g.save();
    g.globalCompositeOperation = "destination-out";
    arch(g, 0);
    g.fill();
    g.restore();
    // Stone reveal and leaded bars.
    g.strokeStyle = "#8a6a4a";
    g.lineWidth = 6;
    arch(g, 1);
    g.stroke();
    g.strokeStyle = "#1d110a";
    g.lineWidth = 2.6;
    arch(g, 5);
    g.stroke();
    g.beginPath();
    const { x, y, w, h } = WINDOW;
    g.moveTo(x + w / 2, y + 4);
    g.lineTo(x + w / 2, y + h);
    for (let k = 0; k < 5; k += 1) {
      g.moveTo(x + 4, y + 46 + k * 37);
      g.lineTo(x + w - 4, y + 46 + k * 37);
    }
    g.stroke();
    g.lineWidth = 1.2;
    g.beginPath();
    for (const k of [0.25, 0.75]) {
      g.moveTo(x + w * k, y + 12);
      g.lineTo(x + w * k, y + h);
    }
    g.stroke();
  }
  for (const x of [0, 106, 222]) pilaster(g, x, 40, x === 106 ? 16 : 14, STOREY - 40);
  // The gallery: moulding, floor edge and a turned balustrade.
  fillRect(g, fade(g, 0, 26, 0, 46, [[0, "#8a5630"], [0.35, "#4f2c16"], [1, "#1a0c06"]]), 0, 26, BAY, 20);
  for (let x = 4; x < BAY; x += 10) {
    fillRect(g, "#4a2914", x, 4, 3.4, 22);
    fillRect(g, "#9a6536", x, 4, 1.1, 22);
    g.fillStyle = "#6e4424";
    g.beginPath();
    g.ellipse(x + 1.7, 15, 3, 4.5, 0, 0, TAU);
    g.fill();
  }
  fillRect(g, "#8f5c33", 0, 0, BAY, 5);
  fillRect(g, "#c58c50", 0, 0, BAY, 1.2);
  if (left) {
    // A library ladder on its brass rail.
    fillRect(g, "#c79a4a", 122, 66, 100, 2.4);
    g.save();
    g.translate(150, 62);
    g.transform(1, 0, -0.06, 1, 0, 0);
    fillRect(g, "rgb(0 0 0 / 0.4)", 5, 6, 40, 232);
    for (let y = 12; y < 236; y += 17) {
      fillRect(g, "#a8703c", 2, y, 34, 4);
      fillRect(g, "#4a2812", 2, y + 3, 34, 1.4);
    }
    for (const x of [0, 34]) {
      fillRect(g, "#b57c44", x, 0, 5, 238);
      fillRect(g, "#5a3216", x + 3.6, 0, 1.4, 238);
    }
    g.restore();
  }
  // Brass wall lamps with a milky globe, and the warm pool each one throws.
  const lx = 114;
  pool(g, lx, 128, 150, "#ffa94a", 0.85);
  fillRect(g, "#c79a4a", lx - 1.5, 132, 3, 22);
  fillRect(g, "#c79a4a", lx - 6, 134, 12, 2.4);
  g.fillStyle = "#ffe9b8";
  g.beginPath();
  g.arc(lx, 126, 8, 0, TAU);
  g.fill();
  pool(g, lx, 126, 26, "#fff3d0", 0.9);
}

function librarySky(c: Ctx, v: WorldView) {
  const { cw, ch, camera } = v;
  const u = unitOf(v);
  const reach = cw / 2 / (ISO * u);
  const light = v.light ?? "#b9c8f2";
  const res = resOf(c);
  // One storey repeats on the way up, so the walls are painted once, a storey taller than the screen, and slide.
  const turn = mod(camera * 0.55 + 60, STOREY);
  const rise = STOREY * u;
  // The view, leaning like the wall it is seen through.
  const outside = outsideView(v, WINDOW.w, WINDOW.h);
  const lean = 0.5 * WINDOW.w;
  const view = slowPicture(`window-${v.scenery}`, WINDOW.w * ISO * u, (WINDOW.h + lean) * u, res, viewState(v), v.now, 90, (g) => {
    g.transform(ISO * u, 0.5 * u, 0, u, 0, 0);
    g.drawImage(outside.canvas, 0, 0, WINDOW.w, WINDOW.h);
  });
  for (let bay = 0; bay * BAY < reach; bay += 1) {
    const x = bay * BAY + WINDOW.x;
    for (let s = -2; s * STOREY + turn + x / 2 < ch / u; s += 1) stamp(c, view, cw / 2 + x * ISO * u, (s * STOREY + turn + WINDOW.y + x / 2) * u);
  }
  stamp(c, picture(`library-${light}`, cw, ch + rise, res, (g) => {
    const walls = [picture("wall-left", BAY, STOREY, 2, (q) => paintWall(q, true)), picture("wall-right", BAY, STOREY, 2, (q) => paintWall(q, false))];
    for (const side of [-1, 1]) {
      g.save();
      // Both walls lean away from the corner behind the tower, on the same axes as the slabs.
      g.transform(ISO * u * side, 0.5 * u, 0, u, cw / 2, 0);
      for (let bay = 0; bay * BAY < reach; bay += 1) {
        const x = bay * BAY;
        for (let s = Math.floor(-(x + BAY) / 2 / STOREY); s * STOREY < (ch + rise) / u - x / 2; s += 1) g.drawImage(walls[side < 0 ? 0 : 1].canvas, x, s * STOREY, BAY, STOREY + 0.6);
      }
      fillRect(g, side < 0 ? "rgb(18 7 2 / 0.16)" : "rgb(18 7 2 / 0.3)", 0, -reach, reach + 2, (ch + rise) / u + reach * 2);
      // The far corner sinks into shadow, which sets the tower off.
      fillRect(g, fade(g, 0, 0, 150, 0, [[0, "rgb(12 4 1 / 0.8)"], [1, "rgb(12 4 1 / 0)"]]), 0, -reach, 150, (ch + rise) / u + reach * 2);
      g.restore();
    }
    // Light falls in from the windows on the right.
    g.globalCompositeOperation = "screen";
    for (let s = -2; s * STOREY < (ch + rise) / u; s += 1) {
      g.save();
      g.translate(cw / 2 - 190 * u, (s * STOREY + 90) * u);
      g.scale(u, u);
      for (let i = 0; i < 14; i += 1) {
        const k = i / 13;
        g.fillStyle = fade(g, 340, 90, 30, 330, [[0, withAlpha(light, 0.032)], [0.35, withAlpha(light, 0.022)], [1, withAlpha(light, 0)]]);
        g.beginPath();
        g.moveTo(330 - k * 34, 20 + k * 60);
        g.lineTo(348, 170 - k * 60);
        g.lineTo(30, 400 - k * 90);
        g.lineTo(0, 210 + k * 60);
        g.fill();
      }
      g.restore();
    }
  }), 0, turn * u - rise);
  // The dust that hangs in the light.
  dust(c, v, u, 34, mix("#ffe2ae", light, 0.4), (k, l) => [k * cw, l * ch]);
  stamp(c, picture("library-dim", cw, ch, res, (g) => {
    pool(g, cw * 0.1, ch * 0.1, cw * 0.7, "#ffac50", 0.14);
    fillRect(g, fade(g, 0, 0, 0, ch, [[0, "rgb(12 4 1 / 0.36)"], [0.3, "rgb(12 4 1 / 0)"], [0.62, "rgb(12 4 1 / 0.06)"], [1, "rgb(12 4 1 / 0.78)"]]), 0, 0, cw, ch);
  }));
}

function paintDesk(g: Ctx) {
  const wood = "#7d4825";
  const shaft = boxAt(0, 0, 92, 92, -720, -96);
  solid(g, shaft, "#5a3119");
  for (const side of ["front", "right"] as const) {
    onFace(g, shaft, side, (w, h) => {
      for (let y = 8; y < h; y += 104) panel(g, 9, y, w - 18, 92, side === "front" ? "#6b3b1e" : "#452410");
    });
  }
  const foot = boxAt(0, 0, 118, 118, -98, -84);
  solid(g, foot, wood);
  for (const side of ["front", "right"] as const) onFace(g, foot, side, (w, h) => moulding(g, w, h));
  onFace(g, foot, "top", (w, h) => fillRect(g, "rgb(0 0 0 / 0.42)", 6, 6, w - 6, h - 6));
  const body = boxAt(0, 0, 96, 96, -84, -12);
  solid(g, body, wood);
  for (const side of ["front", "right"] as const) {
    onFace(g, body, side, (w, h) => {
      grain(g, w, h);
      fillRect(g, fade(g, 0, 0, 0, 18, [[0, "rgb(0 0 0 / 0.55)"], [1, "rgb(0 0 0 / 0)"]]), 0, 0, w, 18);
      for (const y of [10, 42]) {
        panel(g, 8, y, w - 16, 26, side === "front" ? "#935a30" : "#5c3318");
        for (const x of [w * 0.3, w * 0.7]) {
          g.strokeStyle = side === "front" ? "#e3b456" : "#a67c34";
          g.lineWidth = 1.8;
          g.beginPath();
          g.arc(x, y + 12, 5, 0.2, Math.PI - 0.2);
          g.stroke();
          for (const q of [-5, 5]) fillRect(g, "#f4d58a", x + q - 1.2, y + 11, 2.4, 2.4);
        }
      }
    });
  }
  const top = boxAt(0, 0, 100, 100, -12, 0);
  solid(g, top, "#8f5530");
  for (const side of ["front", "right"] as const) onFace(g, top, side, (w, h) => moulding(g, w, h));
  onFace(g, top, "top", (w, d) => {
    grain(g, w, d);
    // A green leather writing surface with a tooled gold border.
    fillRect(g, "#1f4a38", 9, 9, w - 18, d - 18);
    fillRect(g, fade(g, 0, 0, w, d, [[0, "rgb(255 230 180 / 0.24)"], [0.6, "rgb(255 230 180 / 0)"], [1, "rgb(0 0 0 / 0.28)"]]), 0, 0, w, d);
    g.strokeStyle = GILT;
    g.lineWidth = 1;
    g.strokeRect(12, 12, w - 24, d - 24);
    g.lineWidth = 0.5;
    g.strokeRect(14.5, 14.5, w - 29, d - 29);
    fillRect(g, "rgb(255 226 178 / 0.65)", 0, d - 1, w, 1);
    fillRect(g, "rgb(255 226 178 / 0.4)", w - 1, 0, 1, d);
  });
}

function panel(g: Ctx, x: number, y: number, w: number, h: number, color: string) {
  fillRect(g, mix(color, "#000000", 0.55), x, y, w, h);
  fillRect(g, mix(color, "#ffffff", 0.24), x + 1.2, y + 1.6, w - 1.2, h - 1.6);
  fillRect(g, color, x + 2.6, y + 3, w - 5.2, h - 6);
}

function moulding(g: Ctx, w: number, h: number) {
  fillRect(g, fade(g, 0, 0, 0, h, [[0, "rgb(255 220 160 / 0.42)"], [0.16, "rgb(0 0 0 / 0.05)"], [0.4, "rgb(0 0 0 / 0.4)"], [0.46, "rgb(255 220 160 / 0.28)"], [0.7, "rgb(0 0 0 / 0.1)"], [1, "rgb(0 0 0 / 0.55)"]]), 0, 0, w, h);
}

function grain(g: Ctx, w: number, h: number) {
  g.strokeStyle = "rgb(40 16 4 / 0.26)";
  g.lineWidth = 0.7;
  g.beginPath();
  for (let y = 2, i = 0; y < h; y += 3.4, i += 1) {
    g.moveTo(0, y);
    for (let x = 0; x <= w; x += 10) g.lineTo(x, y + Math.sin(x / 19 + i * 1.7) * 1.1);
  }
  g.stroke();
}

/** Draws a standing base once: 1000 by 960 units, its lower end dissolving into the depth below. */
function baseSprite(c: Ctx, key: string, w: number, h: number, above: number, mask: (g: Ctx) => string | CanvasGradient, paint: (g: Ctx) => void) {
  stamp(c, picture(`base-${key}`, w, h, towerRes(c), (g) => {
    g.translate(w / 2, above);
    paint(g);
    g.globalCompositeOperation = "destination-in";
    fillRect(g, mask(g), -w / 2, -above, w, h);
  }), -w / 2, -above);
}

const sinkAway = (g: Ctx) => fade(g, 0, 240, 0, 700, [[0, "#000000"], [1, "rgb(0 0 0 / 0)"]]);

const library: StackerWorld = {
  sky: librarySky,
  base: (c) => baseSprite(c, "desk", 220, 780, 60, sinkAway, paintDesk),
  slab: (c, b) => {
    slabSprite(c, "library", b, paintBook);
    flashOver(c, b);
  },
};

// ---------------------------------------------------------------------------------------------
// Clockwork: riveted plates with turning wheels, inside a clock tower
// ---------------------------------------------------------------------------------------------

const BRASS = "#c8964a";
const STEEL = "#9aa7b4";

function gearPath(r: number, teeth: number, depth: number) {
  const p = new Path2D();
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i += 1) {
    const a = i * step;
    const at = (radius: number, k: number) => [Math.cos(a + step * k) * radius, Math.sin(a + step * k) * radius] as const;
    p.lineTo(...at(r - depth, 0));
    p.lineTo(...at(r - depth, 0.2));
    p.lineTo(...at(r, 0.34));
    p.lineTo(...at(r, 0.66));
    p.lineTo(...at(r - depth, 0.8));
  }
  p.closePath();
  return p;
}

let wheel: Path2D | null = null;

/** The pairs of little wheels set into a side of a plate; short sides have one, slivers none. */
function wheels(len: number): number[] {
  if (len >= 76) return [len * 0.26, len * 0.74];
  return len >= 22 ? [len / 2] : [];
}
const slotHalf = (len: number) => (len >= 34 ? 9.6 : 5.4);

function rivets(g: Ctx, w: number, y: number, gap: number, color: string) {
  const n = Math.max(1, Math.floor((w - 4) / gap));
  for (let i = 0; i <= n; i += 1) {
    const x = w < 8 ? w / 2 : 2.6 + (i * (w - 5.2)) / n;
    fillRect(g, "rgb(0 0 0 / 0.45)", x - 0.8, y - 0.5, 1.9, 1.7);
    fillRect(g, color, x - 0.8, y - 0.8, 1.5, 1.4);
  }
}

function plateSide(g: Ctx, w: number, h: number, plate: string, trim: string, side: Side, plain: boolean) {
  const body = tone(plate, side);
  const rim = tone(trim, side);
  const shine = side === "front" ? 1 : 0.5;
  fillRect(g, body, 0, 0, w, h);
  fillRect(g, fade(g, 0, 0, w, 0, [[0, `rgb(255 244 220 / ${0.05 * shine})`], [0.3, `rgb(255 244 220 / ${0.34 * shine})`], [0.42, "rgb(255 244 220 / 0)"], [0.8, "rgb(0 0 0 / 0.2)"], [1, `rgb(255 244 220 / ${0.12 * shine})`]]), 0, 0, w, h);
  if (!plain && w > 12) {
    // Engraving: two crossing waves cut into the plate, dark cut and lit lip.
    for (const [dy, color] of [[0, "rgb(20 10 4 / 0.6)"], [0.5, "rgb(255 240 206 / 0.36)"]] as const) {
      g.strokeStyle = color;
      g.lineWidth = 0.5;
      g.beginPath();
      for (const s of [-1, 1]) for (let x = 2; x <= w - 2; x += 1) g[x === 2 ? "moveTo" : "lineTo"](x, h / 2 + dy + Math.sin(x * 0.52) * 2.7 * s);
      g.stroke();
    }
  }
  for (const y of [0, h - 3]) {
    fillRect(g, rim, 0, y, w, 3);
    fillRect(g, mix(rim, "#fff6dc", y ? 0.3 : 0.62), 0, y, w, 0.7);
    fillRect(g, mix(rim, "#120a04", 0.7), 0, y + 2.5, w, 0.6);
    rivets(g, w, y + 1.6, 9, mix(rim, "#fff2cf", 0.6));
  }
  fillRect(g, "rgb(0 0 0 / 0.5)", 0, h - 0.6, w, 0.6);
  const half = slotHalf(w);
  // A tower theme's pattern takes the lit side, so there the plate stays closed.
  for (const x of plain && side === "front" ? [] : wheels(w)) {
    g.fillStyle = mix(rim, "#fff2cf", 0.25);
    g.beginPath();
    g.roundRect(x - half - 0.9, 2.2, half * 2 + 1.8, h - 4.4, 3);
    g.fill();
    g.fillStyle = fade(g, 0, 3, 0, h - 3, [[0, "#070403"], [1, "#2a1a0e"]]);
    g.beginPath();
    g.roundRect(x - half, 3, half * 2, h - 6, 2.4);
    g.fill();
  }
}

function plateTop(g: Ctx, w: number, d: number, plate: string, trim: string) {
  const small = Math.min(w, d);
  fillRect(g, tone(plate, "top"), 0, 0, w, d);
  for (let y = 0.6, i = 0; y < d; y += 1.5, i += 1) fillRect(g, rnd(i, 21) > 0.5 ? "rgb(255 250 235 / 0.09)" : "rgb(0 0 0 / 0.06)", 0, y, w, 0.7);
  fillRect(g, fade(g, 0, 0, w, d, [[0, "rgb(255 246 222 / 0.36)"], [0.4, "rgb(255 246 222 / 0)"], [0.62, "rgb(255 246 222 / 0.2)"], [1, "rgb(0 0 0 / 0.26)"]]), 0, 0, w, d);
  if (small > 50) {
    // Turned rings and a twelve-point rose, like the back of a watch.
    g.save();
    g.translate(w / 2, d / 2);
    for (const [dy, color] of [[0, "rgb(24 12 4 / 0.55)"], [0.6, "rgb(255 244 214 / 0.42)"]] as const) {
      g.strokeStyle = color;
      g.lineWidth = 0.6;
      for (const k of [0.33, 0.3, 0.12]) {
        g.beginPath();
        g.arc(0, dy, small * k, 0, TAU);
        g.stroke();
      }
      g.beginPath();
      for (let i = 0; i <= 120; i += 1) {
        const a = (i / 120) * TAU;
        const r = small * (0.21 + 0.075 * Math.cos(a * 12));
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r + dy);
      }
      g.stroke();
    }
    g.restore();
  }
  const rim = tone(trim, "top");
  const e = Math.min(5, small * 0.16);
  for (const [x, y, rw, rh] of [[0, 0, w, e], [0, d - e, w, e], [0, 0, e, d], [w - e, 0, e, d]]) fillRect(g, rim, x, y, rw, rh);
  g.strokeStyle = "rgb(20 10 4 / 0.5)";
  g.lineWidth = 0.7;
  g.strokeRect(e, e, w - e * 2, d - e * 2);
  if (small > 16) {
    for (const y of [e / 2, d - e / 2]) rivets(g, w, y, 16, "#fff0c8");
    for (const x of [e / 2, w - e / 2]) {
      const n = Math.max(1, Math.round(d / 16));
      for (let i = 1; i < n; i += 1) {
        fillRect(g, "rgb(0 0 0 / 0.4)", x - 0.7, (i * d) / n - 0.4, 1.9, 1.9);
        fillRect(g, "#fff0c8", x - 0.8, (i * d) / n - 0.8, 1.5, 1.5);
      }
    }
  }
  fillRect(g, "rgb(255 250 230 / 0.8)", 0, d - 0.8, w, 0.8);
  fillRect(g, "rgb(255 250 230 / 0.55)", w - 0.8, 0, 0.8, d);
}

/** Plates alternate brass and steel trim, so neighbours never run together. */
const trimOf = (level: number) => (level % 2 ? BRASS : STEEL);

function paintPlate(g: Ctx, b: WorldSlab) {
  const plate = mix(b.color, "#6b4a2c", 0.24);
  for (const side of SIDES) {
    onFace(g, b, side, (w, h) => (side === "top" ? plateTop(g, w, h, plate, trimOf(b.level)) : plateSide(g, w, h, plate, trimOf(b.level), side, !!b.motif)));
    const f = faceOf(b, side, 0.22);
    g.save();
    g.globalAlpha = side === "top" ? 0.55 : 0.8;
    // The turning wheels stay on the shaded side when a tower theme takes the lit one.
    if (b.motif && side !== "right") clipFace(g, f, () => b.motif?.(g, f));
    if (b.material && (side === "top" || !wheels(f.len).length)) clipFace(g, f, () => b.material?.(g, f));
    g.restore();
  }
  if (b.top) b.crown?.(g, b);
}

/** Pictures of the little wheels to one full turn; every plate shows the same ones. */
const WHEEL_STEPS = 108;
const wheelPictures = pictureStore(2_500_000);

/** One wheel, or a meshing pair, lying in a side face; the picture's origin is the middle of the slot. */
function wheelSprite(res: number, side: "front" | "right", brass: boolean, pair: boolean, step: number) {
  return wheelPictures.get(`${side}|${brass}|${pair}|${step}|${res}`, () =>
    paintSprite(res, { x0: -10, y0: -12, x1: 10, y1: 12 }, (c) => {
      wheel ??= gearPath(1, 9, 0.26);
      const turn = (step / WHEEL_STEPS) * TAU;
      const metal = mix(brass ? "#eab65e" : "#d3dde6", "#1c1006", side === "front" ? 0 : 0.34);
      const dark = mix(metal, "#120a04", 0.62);
      c.transform(ISO, side === "front" ? 0.5 : -0.5, 0, 1, 0, 0);
      for (const q of pair ? [-1, 1] : [0]) {
        c.save();
        c.translate(q * 4.2, 0);
        c.rotate(q > 0 ? -turn + TAU / 18 : turn);
        c.scale(4.6, 4.6);
        c.fillStyle = metal;
        c.fill(wheel);
        c.fillStyle = dark;
        for (let i = 0; i < 4; i += 1) {
          c.rotate(TAU / 4);
          c.fillRect(0.24, -0.13, 0.26, 0.26);
        }
        c.fillRect(-0.13, -0.13, 0.26, 0.26);
        c.restore();
      }
    }),
  );
}

function turningWheels(c: Ctx, b: WorldSlab, now: number, animate: boolean) {
  const res = towerRes(c);
  const brass = b.level % 2 === 1;
  const step = mod(Math.round(((animate ? now / 1500 : 0) / TAU) * WHEEL_STEPS) * (brass ? 1 : -1), WHEEL_STEPS);
  const y = -(b.y0 + b.y1) / 2;
  for (const side of b.motif ? (["right"] as const) : (["front", "right"] as const)) {
    const len = side === "front" ? b.w : b.d;
    for (const at of wheels(len)) {
      const x = side === "front" ? b.cx - b.w / 2 + at : b.cx + b.w / 2;
      const z = side === "front" ? b.cz + b.d / 2 : b.cz + b.d / 2 - at;
      stamp(c, wheelSprite(res, side, brass, slotHalf(len) > 6, step), (x - z) * ISO, (x + z) / 2 + y);
    }
  }
}

/** A great wheel seen face on, with bevelled rim, tapering spokes and a bolted hub. */
function gearPicture(name: string, r: number, teeth: number, spokes: number, metal: string) {
  return picture(`gear-${name}`, r * 2 + 4, r * 2 + 4, 1.6, (g) => {
    g.translate(r + 2, r + 2);
    const depth = Math.min(r * 0.13, 11);
    const body = gearPath(r, teeth, depth);
    const inner = r - depth - r * 0.15;
    const hub = r * 0.24;
    const holes = new Path2D();
    for (let i = 0; i < spokes; i += 1) {
      const a = (i / spokes) * TAU;
      const half = Math.PI / spokes;
      const slim = 0.055 * (6 / spokes) + 0.03;
      holes.moveTo(Math.cos(a + slim) * inner, Math.sin(a + slim) * inner);
      holes.arc(0, 0, inner, a + slim, a + half * 2 - slim);
      holes.arc(0, 0, hub * 1.25, a + half * 2 - slim * 3, a + slim * 3, true);
      holes.closePath();
    }
    const whole = new Path2D(body);
    whole.addPath(holes);
    g.fillStyle = fade(g, -r, -r, r, r, [[0, mix(metal, "#fff1cc", 0.34)], [0.45, metal], [1, mix(metal, "#0a0502", 0.6)]]);
    g.fill(whole, "evenodd");
    g.save();
    g.clip(whole, "evenodd");
    g.lineWidth = 3;
    g.strokeStyle = "rgb(0 0 0 / 0.4)";
    g.stroke(whole);
    g.lineWidth = 1.2;
    for (const [k, color] of [[r - depth - 2, "rgb(255 238 196 / 0.4)"], [r - depth - 4, "rgb(0 0 0 / 0.5)"], [inner + 4, "rgb(255 238 196 / 0.3)"], [inner + 2.6, "rgb(0 0 0 / 0.45)"]] as const) {
      g.strokeStyle = color;
      g.beginPath();
      g.arc(0, 0, k, 0, TAU);
      g.stroke();
    }
    g.restore();
    g.fillStyle = fade(g, -hub, -hub, hub, hub, [[0, mix(metal, "#fff1cc", 0.5)], [1, mix(metal, "#0a0502", 0.55)]]);
    g.beginPath();
    g.arc(0, 0, hub * 0.86, 0, TAU);
    g.fill();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU;
      g.fillStyle = mix(metal, "#0a0502", 0.7);
      g.beginPath();
      g.arc(Math.cos(a) * hub * 0.6, Math.sin(a) * hub * 0.6, hub * 0.1, 0, TAU);
      g.fill();
    }
    g.fillStyle = "#1a0f07";
    g.beginPath();
    g.arc(0, 0, hub * 0.24, 0, TAU);
    g.fill();
  });
}

/** Which of the great wheels may be turned a step further in this frame. */
let nextGear = 0;

/** A great wheel at its present angle. They turn so slowly that taking turns, one wheel to a frame, still looks smooth. */
function turnedGear(gear: Sprite, name: string, r: number, res: number, angle: number, mayTurn: boolean) {
  const size = r * 2 + 6;
  return slowPicture(`turned-${name}`, size, size, res, String(Math.round(angle * r * res * 2.5)), mayTurn ? performance.now() : 0, mayTurn ? 0 : Infinity, (g) => {
    g.translate(size / 2, size / 2);
    g.rotate(angle);
    g.drawImage(gear.canvas, -r - 2, -r - 2, r * 2 + 4, r * 2 + 4);
  });
}

const FACE = 178;
const NUMERALS = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

/** The dial from the inside: iron tracery against lit glass, so the numerals run backwards. */
function paintDial(g: Ctx) {
  const iron = "#170e08";
  const ring = (r: number, width: number, color = iron) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
  };
  // Stone surround with its wedge joints.
  ring(FACE + 13, 26, "#4c3a29");
  ring(FACE + 24, 3, "#6b533a");
  for (let i = 0; i < 28; i += 1) {
    g.save();
    g.rotate((i / 28) * TAU);
    fillRect(g, "#20150c", FACE, -0.8, 26, 1.6);
    g.restore();
  }
  ring(FACE, 7);
  ring(FACE - 40, 3.4);
  ring(FACE - 46, 1.2);
  ring(64, 3);
  ring(24, 4);
  g.fillStyle = iron;
  for (let i = 0; i < 60; i += 1) {
    g.save();
    g.rotate((i / 60) * TAU);
    g.fillRect(-1, -FACE + 3, i % 5 ? 1.4 : 3, i % 5 ? 6 : 10);
    g.restore();
  }
  g.font = "700 25px Georgia, 'Times New Roman', serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let i = 0; i < 12; i += 1) {
    g.save();
    g.rotate((-i / 12) * TAU);
    g.save();
    g.translate(0, -FACE + 26);
    g.scale(-1, 1);
    g.fillText(NUMERALS[i], 0, 0);
    g.restore();
    fillRect(g, iron, -1.4, -FACE + 40, 2.8, FACE - 104);
    // Petals of the tracery.
    g.rotate(TAU / 24);
    g.strokeStyle = iron;
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(0, -64);
    g.quadraticCurveTo(24, -98, 0, -FACE + 42);
    g.quadraticCurveTo(-24, -98, 0, -64);
    g.stroke();
    g.restore();
  }
}

function hand(c: Ctx, angle: number, length: number, width: number) {
  c.save();
  c.rotate(angle);
  c.fillStyle = "#0f0805";
  c.beginPath();
  c.moveTo(-width * 0.5, 24);
  c.lineTo(-width * 0.4, -length * 0.62);
  c.lineTo(-width * 1.5, -length * 0.72);
  c.lineTo(0, -length);
  c.lineTo(width * 1.5, -length * 0.72);
  c.lineTo(width * 0.4, -length * 0.62);
  c.lineTo(width * 0.5, 24);
  c.fill();
  c.restore();
}

/** Dark stone courses, repeating both ways. */
function paintMasonry(g: Ctx) {
  fillRect(g, "#17100b", 0, 0, 240, 160);
  for (let row = 0; row < 5; row += 1) {
    for (let i = -1; i < 4; i += 1) {
      const x = i * 80 + (row % 2) * 40;
      const id = row * 7 + mod(i, 3);
      const color = mix("#37291d", "#241a13", rnd(id, 31));
      fillRect(g, color, x + 1, row * 32 + 1, 78, 30);
      fillRect(g, "rgb(255 220 170 / 0.09)", x + 1, row * 32 + 1, 78, 1.4);
      fillRect(g, "rgb(0 0 0 / 0.3)", x + 1, row * 32 + 28, 78, 3);
      for (let k = 0; k < 7; k += 1) fillRect(g, "rgb(0 0 0 / 0.16)", x + 6 + rnd(id * 5 + k, 32) * 64, row * 32 + 4 + rnd(id * 5 + k, 33) * 22, 5, 1.5);
    }
  }
}

function timber(c: Ctx, x: number, y: number, w: number, h: number) {
  fillRect(c, "#3b2516", x, y, w, h);
  fillRect(c, "#6e4a2b", x, y, w, h * 0.1);
  fillRect(c, "rgb(0 0 0 / 0.5)", x, y + h * 0.78, w, h * 0.22);
}

/** The great bell that hangs above the works. */
function paintBell(g: Ctx) {
  g.fillStyle = "#2a1a0e";
  g.fillRect(-52, -92, 104, 18);
  g.fillRect(-9, -76, 18, 16);
  g.fillStyle = fade(g, -80, 0, 80, 0, [[0, "#3a2412"], [0.28, "#c08c48"], [0.42, "#7a5228"], [0.8, "#38220f"], [1, "#5c3d1e"]]);
  g.beginPath();
  g.moveTo(-34, -60);
  g.quadraticCurveTo(0, -72, 34, -60);
  g.bezierCurveTo(50, -10, 46, 40, 84, 72);
  g.quadraticCurveTo(0, 92, -84, 72);
  g.bezierCurveTo(-46, 40, -50, -10, -34, -60);
  g.fill();
  g.strokeStyle = "rgb(0 0 0 / 0.42)";
  g.lineWidth = 2;
  for (const [y, w] of [[-44, 40], [-36, 42], [40, 58], [48, 62]]) {
    g.beginPath();
    g.moveTo(-w, y);
    g.quadraticCurveTo(0, y + 12, w, y);
    g.stroke();
  }
  g.fillStyle = "#1a0f07";
  g.beginPath();
  g.arc(0, 88, 11, 0, TAU);
  g.fill();
}

/** How far the backdrop runs before dial, wheels and bell come round again. */
const WORKS = 1080;

function clockSky(c: Ctx, v: WorldView) {
  const { cw, ch, camera, now, animate } = v;
  const u = unitOf(v);
  const t = animate ? now : 0;
  const light = mix(v.light ?? "#ffd79a", "#ffd79a", 0.35);
  const W = cw / u;
  const H = ch / u;
  const res = resOf(c) * u;
  c.save();
  c.scale(u, u);
  const slow = camera * 0.34;
  stamp(c, picture("masonry-wall", W, H + 160, res, (g) => {
    const stone = picture("masonry", 240, 160, 2, paintMasonry);
    for (let y = 0; y < H + 160; y += 160) for (let x = mod(W / 2, 240) - 240; x < W; x += 240) g.drawImage(stone.canvas, x, y, 240.5, 160.5);
  }), 0, mod(slow, 160) - 160);
  const size = FACE * 2 + 60;
  for (let n = Math.floor(-(slow + 420) / WORKS); n * WORKS + slow - 420 < H; n += 1) {
    const y0 = n * WORKS + slow;
    const cx = W / 2;
    const cy = y0 + 206;
    if (cy > -FACE - 40 && cy < H + FACE + 40) {
      const glass = picture(`dial-${light}`, size, size, res, (g) => {
        g.translate(size / 2, size / 2);
        g.save();
        g.beginPath();
        g.arc(0, 0, FACE, 0, TAU);
        g.clip();
        fillRect(g, withAlpha(mix(light, "#43270d", 0.8), 0.76), -FACE, -FACE, FACE * 2, FACE * 2);
        pool(g, 60, 30, FACE * 1.1, light, 0.3);
        g.restore();
        paintDial(g);
      });
      // The view outside through milky glass, kept dim enough for light text to read on it.
      const dial = slowPicture(`lit-dial-${v.scenery}`, size, size, res, viewState(v), now, 140, (g) => {
        g.save();
        g.beginPath();
        g.arc(size / 2, size / 2, FACE, 0, TAU);
        g.clip();
        g.drawImage(outsideView(v, 240, 240).canvas, 30, 30, FACE * 2, FACE * 2);
        g.restore();
        stamp(g, glass);
      });
      stamp(c, dial, cx - size / 2, cy - size / 2);
      c.save();
      c.translate(cx, cy);
      hand(c, -(t / 60000) * TAU - 0.95, FACE - 34, 5);
      hand(c, -(t / 720000) * TAU + 1.05, FACE - 84, 7);
      c.restore();
    }
    // Above the dial: a timber frame, the bell and more of the train.
    const by = y0 - 330;
    if (by > -160 && by < H + 160) {
      timber(c, 0, by - 118, W, 26);
      stamp(c, picture("bell", 190, 210, res, (g) => {
        g.translate(95, 102);
        paintBell(g);
      }), cx - 95, by - 102);
    }
  }
  // Shafts and the wheel train, nearer and a little quicker.
  const mid = camera * 0.5;
  const pole = picture("shaft", 24, H + 130, res, (g) => {
    fillRect(g, fade(g, 5, 0, 19, 0, [[0, "#1c1008"], [0.3, "#b98a4c"], [0.5, "#6b4724"], [1, "#160c06"]]), 5, 0, 14, H + 130);
    for (let y = 0; y < H + 130; y += 130) fillRect(g, fade(g, 0, 0, 24, 0, [[0, "#1c1008"], [0.3, "#d5a660"], [0.55, "#77512a"], [1, "#160c06"]]), 0, y, 24, 12);
  });
  for (const x of [W / 2 - 206, W / 2 + 206]) stamp(c, pole, x - 12, mod(mid, 130) - 130);
  const train: [string, number, number, number, number, string, number, number][] = [
    ["a", 118, 36, 6, 1, "#6e4b28", -196, 420],
    ["b", 59, 18, 5, -2, "#8a6a40", -52, 528],
    ["c", 98, 30, 6, 1, "#5b4a3a", 190, 470],
    ["d", 49, 15, 4, -2, "#94703f", 196, 324],
    ["e", 82, 26, 5, -1, "#5b4a3a", -206, 72],
    ["f", 104, 32, 7, 1, "#6e4b28", 214, -60],
    ["g", 66, 20, 5, -1, "#7a5a36", -170, -150],
  ];
  const cycle = 760;
  nextGear = (nextGear + 1) % train.length;
  for (const [i, [name, r, teeth, spokes, dir, metal, gx, gy]] of train.entries()) {
    const y = mod(gy + mid + 200, cycle) - 200;
    if (y - r > H) continue;
    const canvas = turnedGear(gearPicture(name, r, teeth, spokes, metal), name, r, res, (dir * t) / (r * 260), i === nextGear);
    // On a wide screen the works go on to both sides.
    for (const shift of W > 700 ? [0, -Math.sign(gx) * -300] : [0]) stamp(c, canvas, W / 2 + gx + shift - r - 3, y - r - 3);
  }
  // Beams from the dial, broken up by the works.
  const sway = Math.round(Math.sin(t / 6000) * 12) / 2;
  const beamTop = 60 + mod(slow, WORKS) * 0.9;
  if (beamTop < H) {
    const beams = slowPicture(`beams-${light}`, 550, 460, res, String(sway), now, 300, (g) => {
      for (const [x, w, a] of [[-150, 46, 0.14], [-60, 30, 0.11], [36, 56, 0.13], [128, 26, 0.1]]) {
        g.fillStyle = fade(g, 0, 0, 0, 460, [[0, withAlpha(light, 0)], [0.3, withAlpha(light, a)], [1, withAlpha(light, 0)]]);
        g.beginPath();
        g.moveTo(352 + x, 0);
        g.lineTo(352 + x + w, 0);
        g.lineTo(352 + x * 1.7 + w * 2 - 70 + sway, 460);
        g.lineTo(352 + x * 1.7 - 90 + sway, 460);
        g.fill();
      }
    });
    stamp(c, beams, W / 2 - 352, beamTop);
  }
  c.restore();
  dust(c, v, u, 24, mix(light, "#ffffff", 0.3), (k, l) => [k * cw, l * ch]);
  stamp(c, picture("clock-dim", cw, ch, resOf(c), (g) => {
    const f = g.createRadialGradient(cw / 2, ch * 0.4, ch * 0.2, cw / 2, ch * 0.45, Math.max(cw, ch) * 0.72);
    f.addColorStop(0, "rgb(10 5 2 / 0)");
    f.addColorStop(1, "rgb(10 5 2 / 0.72)");
    fillRect(g, f, 0, 0, cw, ch);
  }));
}

function paintDrum(g: Ctx) {
  const shaft = boxAt(0, 0, 78, 78, -720, -70);
  solid(g, shaft, "#6a4a2c");
  for (const side of ["front", "right"] as const) {
    onFace(g, shaft, side, (w, h) => {
      for (let y = 0; y < h; y += 92) {
        const lit = side === "front";
        panel(g, 9, y + 18, w - 18, 66, lit ? "#5a412b" : "#36261a");
        fillRect(g, fade(g, 0, y, 0, y + 12, [[0, lit ? "#e0b065" : "#8a673a"], [1, lit ? "#6a4a24" : "#38260f"]]), 0, y, w, 12);
        rivets(g, w, y + 6, 11, lit ? "#ffe6b0" : "#b08a52");
        // Cross bracing in each bay.
        g.strokeStyle = lit ? "#a87c44" : "#5f4526";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(13, y + 22);
        g.lineTo(w - 13, y + 80);
        g.moveTo(w - 13, y + 22);
        g.lineTo(13, y + 80);
        g.stroke();
      }
    });
  }
  const collar = boxAt(0, 0, 112, 112, -76, -62);
  solid(g, collar, BRASS);
  for (const side of ["front", "right"] as const) onFace(g, collar, side, (w, h) => {
    moulding(g, w, h);
    rivets(g, w, 7, 10, "#ffe9b6");
  });
  const body = boxAt(0, 0, 94, 94, -62, -12);
  solid(g, body, "#59616b");
  for (const side of ["front", "right"] as const) {
    onFace(g, body, side, (w, h) => {
      fillRect(g, fade(g, 0, 0, 0, h, [[0, "rgb(0 0 0 / 0.55)"], [0.3, "rgb(0 0 0 / 0)"], [1, "rgb(0 0 0 / 0.3)"]]), 0, 0, w, h);
      g.fillStyle = tone(BRASS, side);
      g.beginPath();
      g.arc(w / 2, h / 2, 21.5, 0, TAU);
      g.fill();
      g.fillStyle = "#0c0704";
      g.beginPath();
      g.arc(w / 2, h / 2, 18.5, 0, TAU);
      g.fill();
      for (const x of [9, w - 9]) for (const y of [9, h - 9]) fillRect(g, tone("#c9d2da", side), x - 1.5, y - 1.5, 3, 3);
    });
  }
  const top = boxAt(0, 0, 100, 100, -12, 0);
  for (const side of SIDES) onFace(g, top, side, (w, h) => (side === "top" ? plateTop(g, w, h, "#6f7781", BRASS) : plateSide(g, w, h, "#6f7781", BRASS, side, false)));
}

const clockwork: StackerWorld = {
  sky: clockSky,
  base: (c, now, animate) => {
    baseSprite(c, "drum", 220, 780, 60, sinkAway, paintDrum);
    // The drive wheels behind the round ports.
    const t = animate ? now / 5200 : 0;
    const gear = gearPicture("drive", 40, 20, 5, BRASS);
    for (const side of ["front", "right"] as const) {
      const drive = slowPicture(`drive-${side}`, 40, 60, towerRes(c), String(Math.round(t * 30)), now, 40, (g) => {
        g.translate(20, 30);
        g.transform(ISO, side === "front" ? 0.5 : -0.5, 0, 1, 0, 0);
        g.rotate(side === "front" ? t : -t);
        g.scale(0.43, 0.43);
        g.drawImage(gear.canvas, -42, -42, 84, 84);
        if (side === "right") {
          g.fillStyle = "rgb(16 8 2 / 0.42)";
          g.beginPath();
          g.arc(0, 0, 41, 0, TAU);
          g.fill();
        }
      });
      stamp(c, drive, (side === "front" ? -47 : 47) * ISO - 20, 23.5 + 37 - 30);
    }
    // The first plate sits on this one, so its own slots get wheels too.
    turningWheels(c, { ...boxAt(0, 0, 100, 100, -12, 0), level: 1, flash: 0, alpha: 1, top: false, key: "", color: BRASS, material: null, motif: null, crown: null }, now, animate);
  },
  slab: (c, b) => {
    slabSprite(c, "clockwork", b, paintPlate);
    flashOver(c, b);
  },
  live: turningWheels,
};

// ---------------------------------------------------------------------------------------------
// High-Rise: one floor at a time, out of the streets and into the stars
// ---------------------------------------------------------------------------------------------

const LIT = ["#ffd88c", "#ffc873", "#ffe9bd", "#ffbf6a"];

function floorSide(g: Ctx, w: number, h: number, stoneColor: string, side: Side, level: number, plain: boolean) {
  const wall = tone(stoneColor, side);
  const bright = tone(mix(stoneColor, "#ffffff", 0.36), side);
  const dim = side === "front" ? 0 : 0.3;
  fillRect(g, wall, 0, 0, w, h);
  if (!plain && w > 7) {
    const seed = level * 37 + (side === "front" ? 0 : 500);
    fillRect(g, "#0b1220", 1.4, 3, w - 2.8, 8);
    const n = Math.max(1, Math.round((w - 2.8) / 7.6));
    const pw = (w - 2.8) / n;
    const service = level % 8 === 0;
    // A few neighbouring rooms belong together, so lights come in groups.
    for (let i = 0; i < n; i += 1) {
      const x = 1.4 + i * pw;
      if (service) {
        for (let k = 0; k < 5; k += 1) fillRect(g, mix(wall, "#ffffff", 0.14), x + 0.5, 3.6 + k * 1.5, pw - 1, 0.7);
        continue;
      }
      const lit = rnd(seed + Math.floor(i / 2), 41) > 0.5 && rnd(seed + i, 42) > 0.18;
      if (lit) {
        const glow = mix(pick(LIT, rnd(seed + i, 43)), "#5a2c08", dim * 0.5);
        fillRect(g, fade(g, 0, 3, 0, 11, [[0, mix(glow, "#ffffff", 0.35)], [0.5, glow], [1, mix(glow, "#8a4a18", 0.5)]]), x + 0.5, 3.5, pw - 1, 7);
        const room = rnd(seed + i, 44);
        if (room > 0.72) fillRect(g, "rgb(80 36 10 / 0.7)", x + pw * 0.3, 7.6, pw * 0.34, 2.9);
        else if (room < 0.22) fillRect(g, "rgb(120 60 20 / 0.55)", x + 0.5, 3.5, pw * 0.26, 7);
      } else {
        fillRect(g, fade(g, 0, 3, 0, 11, [[0, mix("#7f9cc4", "#0a1020", dim)], [0.42, mix("#38507a", "#0a1020", dim)], [1, "#141f38"]]), x + 0.5, 3.5, pw - 1, 7);
        fillRect(g, "rgb(210 228 255 / 0.2)", x + pw * 0.55, 3.5, pw * 0.16, 7);
      }
      fillRect(g, mix(wall, "#000000", 0.3), x + pw / 2 - 0.2, 3.5, 0.45, 7);
    }
    // Piers in the wall color every third window keep the block color in view.
    for (let i = 0; i <= n; i += 3) {
      const x = Math.min(w - 2, 1.4 + i * pw - 1.1);
      fillRect(g, wall, x, 2, 2.2, 10);
      fillRect(g, bright, x, 2, 0.6, 10);
    }
    fillRect(g, "rgb(0 0 0 / 0.42)", 0, 2.6, w, 1);
    if (level % 5 === 2) {
      // A balcony rail along this floor.
      for (let x = 1.5; x < w - 1; x += 2.4) fillRect(g, mix("#e6ecf4", "#101828", dim), x, 8, 0.4, 3.6);
      fillRect(g, mix("#f4f7fb", "#101828", dim), 0.8, 7.7, w - 1.6, 0.6);
    }
  }
  // Ledges above and below, lit on top and dark underneath: every floor has a clear edge.
  fillRect(g, bright, 0, 0, w, 2.4);
  fillRect(g, mix(bright, "#ffffff", 0.5), 0, 0, w, 0.6);
  fillRect(g, bright, 0, h - 2.7, w, 2.2);
  fillRect(g, mix(bright, "#ffffff", 0.35), 0, h - 2.7, w, 0.5);
  fillRect(g, "rgb(4 8 20 / 0.72)", 0, h - 0.8, w, 0.8);
}

function roof(g: Ctx, w: number, d: number, stoneColor: string, level: number, top: boolean) {
  const small = Math.min(w, d);
  const rim = tone(mix(stoneColor, "#ffffff", 0.36), "top");
  const e = Math.min(4, small * 0.16);
  fillRect(g, rim, 0, 0, w, d);
  fillRect(g, mix(stoneColor, "#2b3244", 0.62), e, e, w - e * 2, d - e * 2);
  for (let i = 0; i < (w * d) / 90; i += 1) fillRect(g, i % 2 ? "rgb(255 255 255 / 0.07)" : "rgb(0 0 0 / 0.12)", e + rnd(level + i, 45) * (w - e * 2 - 2), e + rnd(level + i, 46) * (d - e * 2 - 2), 1.6, 1.6);
  // The parapet throws a shadow inwards.
  fillRect(g, "rgb(4 8 20 / 0.42)", e, e, w - e * 2, 2.2);
  fillRect(g, "rgb(4 8 20 / 0.42)", e, e, 2.2, d - e * 2);
  if (top && small > 50) {
    g.save();
    g.translate(w / 2, d / 2);
    g.strokeStyle = "#f6d26b";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, small * 0.25, 0, TAU);
    g.stroke();
    g.rotate(-Math.PI / 4);
    const s = small * 0.1;
    for (const q of [-1, 1]) fillRect(g, "#f4f6fa", q * s - 1.4, -s * 1.3, 2.8, s * 2.6);
    fillRect(g, "#f4f6fa", -s, -1.3, s * 2, 2.6);
    g.restore();
    for (const [x, y] of [[e + 5, d - e - 5], [w - e - 5, e + 5], [w - e - 5, d - e - 5]]) {
      pool(g, x, y, 6, "#ff6a5a", 0.6);
      fillRect(g, "#ffb0a0", x - 1, y - 1, 2, 2);
    }
  }
  fillRect(g, "rgb(255 255 255 / 0.55)", 0, d - 0.7, w, 0.7);
  fillRect(g, "rgb(255 255 255 / 0.35)", w - 0.7, 0, 0.7, d);
}

function paintFloor(g: Ctx, b: WorldSlab) {
  const wall = mix(b.color, "#4a5068", 0.2);
  // With a tower theme, every other floor wears its pattern in place of windows.
  const dressed = b.motif && b.level % 2 === 0 ? b.motif : null;
  for (const side of SIDES) {
    onFace(g, b, side, (w, h) => (side === "top" ? roof(g, w, h, wall, b.level, b.top && !b.crown) : floorSide(g, w, h, wall, side, b.level, !!dressed)));
    const f = faceOf(b, side, 0.2);
    if (dressed && side !== "top") clipFace(g, f, () => dressed(g, f));
    if (b.material) {
      g.save();
      g.globalAlpha = side === "top" ? 0.6 : 0.42;
      clipFace(g, f, () => b.material?.(g, f));
      g.restore();
    }
  }
  if (b.top) {
    const small = Math.min(b.w, b.d);
    if (!b.crown && small > 44) {
      // Air handlers in the far corner, low enough not to hide the edge.
      for (const [x, z, s] of [[0.15, 0.13, 9], [0.32, 0.13, 7]]) {
        const unit = boxAt(-b.w / 2 + b.w * x, -b.d / 2 + b.d * z, s, 8, b.y1, b.y1 + 4.5);
        solid(g, unit, "#aab4c4");
        onFace(g, unit, "front", (w) => {
          for (let y = 1; y < 4; y += 1.1) fillRect(g, "rgb(10 16 30 / 0.55)", 1, y, w - 2, 0.5);
        });
      }
    }
    b.crown?.(g, b);
  }
}

/** One city block's tower for the skyline: setbacks, a window grid and some kind of roof. */
function skylineTower(g: Ctx, x: number, foot: number, size: number, h: number, wall: string, glow: number, seed: number) {
  const steps = rnd(seed, 61) > 0.45 ? 2 : 1;
  let y = 0;
  let s = size;
  g.save();
  g.translate(x, foot);
  for (let k = 0; k < steps; k += 1) {
    const rise = steps === 1 ? h : k ? h * 0.32 : h * 0.68;
    const b = boxAt(0, 0, s, s * 0.9, y, y + rise);
    solid(g, b, wall);
    for (const side of ["front", "right"] as const) {
      onFace(g, b, side, (w, height) => {
        const cols = Math.max(2, Math.floor((w - 4) / 6));
        const gap = (w - 4) / cols;
        const tall = rnd(seed, 62) > 0.6;
        for (let r = 5, row = 0; r < height - 4; r += 8, row += 1) {
          const party = rnd(seed * 3 + row, 63) > 0.86;
          for (let i = 0; i < cols; i += 1) {
            const on = party || rnd(seed * 91 + row * 17 + i, side === "front" ? 64 : 65) > 0.66;
            g.fillStyle = on ? withAlpha(pick(LIT, rnd(seed + row + i, 66)), glow * (side === "front" ? 1 : 0.72)) : "rgb(6 12 28 / 0.34)";
            g.fillRect(2 + i * gap + gap * 0.18, r, gap * 0.62, tall ? 6.4 : 4.4);
          }
        }
        fillRect(g, "rgb(190 210 255 / 0.16)", 0, 0, w, 1.4);
      });
    }
    y += rise;
    s *= 0.66;
  }
  const kind = rnd(seed, 67);
  if (kind > 0.62) {
    fillRect(g, mix(wall, "#cfdcf4", 0.25), -0.9, -y - 34, 1.8, 34);
    pool(g, 0, -y - 35, 8, "#ff5a4a", 0.9);
  } else if (kind > 0.3) {
    // A timber water tank on legs.
    fillRect(g, mix(wall, "#000000", 0.4), -5, -y - 7, 10, 7);
    fillRect(g, fade(g, -7, 0, 7, 0, [[0, "#6a5648"], [1, "#2a2224"]]), -7, -y - 19, 14, 13);
    g.fillStyle = "#3a3034";
    g.beginPath();
    g.moveTo(-8, -y - 19);
    g.lineTo(0, -y - 26);
    g.lineTo(8, -y - 19);
    g.fill();
  }
  g.restore();
}

type Layer = { name: string; pace: number; gap: number; size: number; low: number; high: number; wall: string; glow: number; foot: number };
const LAYERS: Layer[] = [
  { name: "far", pace: 0.34, gap: 40, size: 34, low: 170, high: 320, wall: "#2c4066", glow: 0.42, foot: -40 },
  { name: "middle", pace: 0.48, gap: 62, size: 48, low: 140, high: 320, wall: "#22314f", glow: 0.7, foot: 10 },
  { name: "near", pace: 0.68, gap: 104, size: 74, low: 90, high: 250, wall: "#1b2540", glow: 0.95, foot: 60 },
];

/** A soft bank of cloud: overlapping puffs lit from above. */
function paintCloud(g: Ctx, w: number, seed: number) {
  for (let i = 0; i < 26; i += 1) {
    const k = rnd(seed + i, 71);
    const r = (0.07 + 0.1 * Math.sin(k * Math.PI) * (0.5 + rnd(seed + i, 72))) * w;
    const x = w * (0.16 + k * 0.68);
    const y = w * 0.31 - Math.sin(k * Math.PI) * w * 0.05 + (rnd(seed + i, 73) - 0.5) * w * 0.05;
    const f = g.createRadialGradient(x - r * 0.2, y - r * 0.4, 0, x, y, r);
    f.addColorStop(0, "rgb(206 218 244 / 0.36)");
    f.addColorStop(0.55, "rgb(132 150 192 / 0.2)");
    f.addColorStop(1, "rgb(90 108 156 / 0)");
    g.fillStyle = f;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

let dark = { key: "", page: 0, step: 0, at: 0, state: "" };

function citySky(c: Ctx, v: WorldView) {
  const { cw, ch, camera, now, animate } = v;
  const u = unitOf(v);
  const t = animate ? now : 0;
  const W = cw / u;
  const H = ch / u;
  const climb = Math.min(1, camera / 1300);
  const dpr = resOf(c);
  if (v.view) {
    // The equipped scenery is the sky, seen after dark. It lies far away, so a few pictures a second are enough. The next
    // one is painted out of sight, in two steps, so that no single frame has to do it all.
    const key = `${v.scenery}|${cw}x${ch}|${dpr}`;
    const pages = [0, 1].map((n) => picture(`after-dark-${n}-${v.scenery}`, cw, ch, dpr, () => {}));
    const night = picture("night-veil", cw, ch, dpr, (g) => fillRect(g, fade(g, 0, 0, 0, ch, [[0, "rgb(8 14 38 / 0.62)"], [1, "rgb(10 18 44 / 0.52)"]]), 0, 0, cw, ch));
    const first = dark.key !== key;
    if (first) dark = { key, page: 1, step: 0, at: now, state: "" };
    const state = viewState(v);
    const g = pages[1 - dark.page].canvas.getContext("2d");
    if (g && dark.step === 0 && dark.state !== state && (first || Math.abs(now - dark.at) >= 60)) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      v.view(g, cw, ch);
      dark = { ...dark, step: first ? 2 : 1, at: now, state };
    } else if (dark.step === 1) dark.step = 2;
    if (g && dark.step === 2) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      stamp(g, night);
      dark = { ...dark, step: 0, page: 1 - dark.page };
    }
    stamp(c, pages[dark.page]);
  } else {
    stamp(c, slowPicture("dusk", cw, ch, dpr, climb.toFixed(2), now, 0, (g) => {
      fillRect(g, fade(g, 0, 0, 0, ch, [[0, mix("#0a1631", "#03060f", climb)], [0.5, mix("#1d3157", "#070d20", climb)], [0.82, mix("#6d5a66", "#14203f", climb)], [1, mix("#c98a5c", "#22325a", climb)]]), 0, 0, cw, ch);
    }));
  }
  const res = dpr * u;
  c.save();
  c.scale(u, u);
  const starry = v.view ? climb * 0.8 : 0.3 + climb * 0.7;
  for (let i = 0; i < 110; i += 1) {
    const twinkle = 0.7 + 0.3 * Math.sin(t / 900 + i * 1.9);
    const s = i % 9 ? 1.3 : 2.3;
    c.fillStyle = withAlpha(i % 5 ? "#ffffff" : "#ffe2b8", starry * twinkle * (0.2 + rnd(i, 76) * 0.8) * (i < 45 ? 1 : climb));
    c.fillRect(rnd(i, 74) * W, mod(rnd(i, 75) * H + camera * 0.05, H), s, s);
  }
  if (!v.view) {
    const my = 78 + camera * 0.06;
    stamp(c, picture("moon", 180, 180, res, (g) => {
      pool(g, 90, 90, 90, "#dfe8ff", 0.26);
      g.fillStyle = "#eceadd";
      g.beginPath();
      g.arc(90, 90, 19, 0, TAU);
      g.fill();
      g.fillStyle = "rgb(150 156 176 / 0.4)";
      for (const [x, y, r] of [[-6, -4, 5], [5, 5, 4], [6, -8, 2.6]]) {
        g.beginPath();
        g.arc(90 + x, 90 + y, r, 0, TAU);
        g.fill();
      }
    }), W * 0.8 - 90, my - 90);
  }
  const haze = mix(v.light ?? "#e0a070", "#e0a070", 0.4);
  for (const [n, layer] of LAYERS.entries()) {
    const height = 390;
    const y = layer.foot + camera * layer.pace;
    if (y > H) continue;
    // Each row of buildings is one picture, down to the bottom of the screen at its highest.
    const city = picture(`city-${layer.name}-${haze}`, W, Math.max(height, H - layer.foot), res, (g) => {
      const count = Math.ceil(W / layer.gap) + 2;
      for (const row of [0, 1]) {
        for (let i = -1; i < count; i += 1) {
          const seed = n * 1000 + row * 300 + i + 7;
          // Lower in the middle: the tower needs a calm place to stand out from.
          const x = (i + row * 0.5) * layer.gap + (rnd(seed, 68) - 0.5) * layer.gap * 0.4;
          const calm = Math.min(1, 0.9 - n * 0.2 + Math.abs(x - W / 2) / 260);
          skylineTower(g, x, height + row * 14, layer.size * (0.8 + rnd(seed, 69) * 0.4), (layer.low + rnd(seed, 70) * (layer.high - layer.low)) * calm, layer.wall, layer.glow, seed);
        }
      }
      // Below the picked height the buildings end, as the street glow and the podium's crossing cover their feet.
      g.clearRect(0, height, W, H);
      // Street glow hangs between the rows of buildings.
      fillRect(g, fade(g, 0, 90, 0, height, [[0, withAlpha(haze, 0)], [1, withAlpha(haze, 0.34 - n * 0.08)]]), 0, 90, W, H + 90);
      // Under the nearest row lie dark streets, which the lit crossing around the podium fades into.
      if (n === LAYERS.length - 1) fillRect(g, fade(g, 0, height - 150, 0, height - 10, [[0, "rgb(24 31 47 / 0)"], [1, "#181f2f"]]), 0, height - 150, W, H + 150);
    });
    stamp(c, city, 0, y);
  }
  // Clouds drift past on the way up and thin out near the top.
  for (let i = 0; i < 12; i += 1) {
    const at = 900 + i * 80;
    const y = H * 0.5 + (camera - at) * (0.55 + rnd(i, 77) * 0.35);
    if (y < -330 || y > H) continue;
    const s = 0.8 + rnd(i, 78) * 0.9;
    const x = mod(rnd(i, 79) * (W + 420) + t * 0.004 * (0.5 + rnd(i, 80)), W + 420) - 370;
    stamp(c, picture(`cloud-${i}`, 320 * s, 190 * s, res, (g) => {
      g.globalAlpha = 0.85;
      g.drawImage(picture("cloud", 320, 190, 1.5, (q) => paintCloud(q, 320, 5)).canvas, 0, 0, 320 * s, 190 * s);
    }), x, y);
  }
  c.restore();
}

/** Street level below the podium's roof. */
const STREET = -86;

function tree(g: Ctx, x: number, z: number) {
  const sx = (x - z) * ISO;
  const sy = (x + z) / 2 - STREET - 3;
  g.fillStyle = "rgb(0 0 0 / 0.3)";
  g.beginPath();
  g.ellipse(sx + 3, sy + 1, 9, 4, 0, 0, TAU);
  g.fill();
  fillRect(g, "#3a2a1e", sx - 0.9, sy - 9, 1.8, 9);
  for (let i = 0; i < 9; i += 1) {
    const a = i * 2.4;
    g.fillStyle = mix("#1f4a3a", "#7da35c", rnd(i + x, 81) * 0.6 + (i % 3) * 0.1);
    g.beginPath();
    g.arc(sx + Math.cos(a) * 4.4, sy - 14 + Math.sin(a) * 4, 4, 0, TAU);
    g.fill();
  }
}

function lampPost(g: Ctx, x: number, z: number) {
  const sx = (x - z) * ISO;
  const sy = (x + z) / 2 - STREET - 3;
  g.save();
  g.translate(sx, sy);
  g.scale(1, 0.5);
  pool(g, 0, 0, 30, "#ffc36a", 0.5);
  g.restore();
  fillRect(g, "#121826", sx - 0.7, sy - 25, 1.4, 25);
  pool(g, sx, sy - 26, 9, "#ffdf9c", 0.9);
  fillRect(g, "#fff3cf", sx - 1.6, sy - 27.6, 3.2, 2.8);
}

function paintStreet(g: Ctx) {
  const ground = boxAt(0, 0, 900, 900, STREET - 1, STREET);
  onFace(g, ground, "top", (w, d) => {
    fillRect(g, "#1f2636", 0, 0, w, d);
    for (let i = 0; i < 1500; i += 1) fillRect(g, i % 2 ? "rgb(255 255 255 / 0.03)" : "rgb(0 0 0 / 0.1)", rnd(i, 82) * w, rnd(i, 83) * d, 4, 1.6);
    // Avenues run past the block on all four sides.
    for (const at of [w / 2 - 118, w / 2 + 118]) {
      for (let k = 0; k < w; k += 18) {
        fillRect(g, "rgb(236 206 126 / 0.75)", k, at - 0.8, 9, 1.6);
        fillRect(g, "rgb(236 206 126 / 0.75)", at - 0.8, k, 1.6, 9);
      }
    }
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        for (let k = 0; k < 6; k += 1) {
          fillRect(g, "rgb(226 232 242 / 0.7)", w / 2 + x * 118 - 17 + k * 6.2, d / 2 + y * 90 - 5, 3.2, 10);
          fillRect(g, "rgb(226 232 242 / 0.7)", w / 2 + x * 90 - 5, d / 2 + y * 118 - 17 + k * 6.2, 10, 3.2);
        }
      }
    }
  });
  // Low neighbours on the blocks around, roofs seen from above; the ones in front stay below the podium.
  const lots: [number, number, number, number, string][] = [
    [0, -218, 150, 46, "#5b4a50"], [218, -218, 150, 58, "#34435f"],
    [-218, 0, 150, 60, "#4b4658"], [218, 0, 150, 34, "#5a4c4e"],
    [-218, 218, 150, 26, "#38455f"], [0, 218, 150, 30, "#54484f"], [218, 218, 150, 20, "#3b4a69"],
  ];
  const lot = ([x, z, s, h, wall]: (typeof lots)[number], i: number) => {
    solid(g, boxAt(x, z, s + 20, s + 20, STREET, STREET + 3), "#59606e");
    const b = boxAt(x, z, s, s, STREET + 3, STREET + 3 + h);
    solid(g, b, wall);
    for (const side of ["front", "right"] as const) {
      onFace(g, b, side, (w, height) => {
        for (let y = 5, r = 0; y < height - 6; y += 13, r += 1) {
          for (let k = 0; k < 13; k += 1) {
            const on = rnd(i * 77 + r * 19 + k, side === "front" ? 84 : 85) > 0.5;
            fillRect(g, on ? withAlpha(pick(LIT, rnd(k + r, 86)), side === "front" ? 0.95 : 0.75) : "rgb(8 14 30 / 0.55)", 6 + k * 10.8, y, 6.4, 8.2);
          }
        }
        fillRect(g, "rgb(255 255 255 / 0.2)", 0, 0, w, 1.6);
      });
    }
    onFace(g, b, "top", (w, d) => {
      fillRect(g, "rgb(8 13 28 / 0.4)", 5, 5, w - 10, d - 10);
      fillRect(g, "rgb(4 8 20 / 0.45)", 5, 5, w - 10, 4);
      fillRect(g, "rgb(4 8 20 / 0.45)", 5, 5, 4, d - 10);
      // Warm skylights, and a roof garden on every third house.
      for (let k = 0; k < 3; k += 1) fillRect(g, k ? "rgb(255 214 140 / 0.75)" : "rgb(120 150 200 / 0.4)", 24 + k * 34, d - 44, 20, 12);
      if (i % 3 === 0) fillRect(g, "#2f5a45", 20, 22, 60, 34);
    });
    for (const [dx, dz, q] of [[34, -34, 20], [46, -4, 13]]) solid(g, boxAt(x + dx, z + dz, q, q * 0.8, b.y1, b.y1 + q * 0.55), "#8b95a8");
  };
  lots.slice(0, 3).forEach(lot);
  const walk = boxAt(0, 0, 176, 176, STREET, STREET + 3);
  solid(g, walk, "#7a8090");
  onFace(g, walk, "top", (w, d) => {
    g.strokeStyle = "rgb(10 16 30 / 0.25)";
    g.lineWidth = 0.7;
    g.beginPath();
    for (let k = 11; k < w; k += 11) {
      g.moveTo(k, 0);
      g.lineTo(k, d);
      g.moveTo(0, k);
      g.lineTo(w, k);
    }
    g.stroke();
    // Light spills out of the lobby.
    fillRect(g, fade(g, 0, d - 38, 0, d, [[0, "rgb(255 206 128 / 0.8)"], [1, "rgb(255 206 128 / 0)"]]), 38, d - 38, w - 76, 38);
    fillRect(g, fade(g, w - 38, 0, w, 0, [[0, "rgb(255 206 128 / 0.6)"], [1, "rgb(255 206 128 / 0)"]]), w - 38, 38, 38, d - 76);
  });
  for (const [x, z] of [[78, -62], [78, -20], [-62, 78], [-20, 78]]) tree(g, x, z);
  // The podium: a tall glass lobby between stone piers, a canopy, then a cornice.
  const lobby = boxAt(0, 0, 100, 100, STREET + 3, -26);
  solid(g, lobby, "#6f7688");
  for (const side of ["front", "right"] as const) {
    onFace(g, lobby, side, (w, h) => {
      const k = side === "front" ? 0 : 0.22;
      fillRect(g, fade(g, 0, 0, 0, h, [[0, mix("#fff0c4", "#5a2c08", k)], [0.5, mix("#ffc66c", "#5a2c08", k)], [1, mix("#c67a34", "#3a1a04", k)]]), 5, 6, w - 10, h - 6);
      for (let i = 0; i < 4; i += 1) {
        fillRect(g, "rgb(96 44 12 / 0.5)", 14 + i * 22, h - 15, 9, 11);
        fillRect(g, "rgb(255 250 226 / 0.9)", 16 + i * 22, 13, 5, 2.4);
      }
      for (let x = 5; x < w - 5; x += 7.5) fillRect(g, "rgb(40 24 16 / 0.75)", x, 6, 0.8, h - 6);
      fillRect(g, "rgb(40 24 16 / 0.75)", 5, 26, w - 10, 1);
      for (const x of [0, 30.5, 61, 91.5]) {
        fillRect(g, tone("#a9afbd", side), x, 0, 8.5, h);
        fillRect(g, tone("#d8dde8", side), x, 0, 1.4, h);
      }
      fillRect(g, "#18202f", w / 2 - 7, h - 24, 14, 24);
      fillRect(g, mix("#ffdf9e", "#5a2c08", k), w / 2 - 5.6, h - 22, 5, 22);
      fillRect(g, mix("#ffdf9e", "#5a2c08", k), w / 2 + 0.6, h - 22, 5, 22);
    });
  }
  solid(g, boxAt(0, 56, 38, 14, -58, -55), "#2b3346");
  onFace(g, boxAt(0, 56, 38, 14, -58, -55), "front", (w) => fillRect(g, "#ffd88c", 1, 0.8, w - 2, 1.4));
  solid(g, boxAt(56, 0, 14, 38, -58, -55), "#2b3346");
  onFace(g, boxAt(56, 0, 14, 38, -58, -55), "right", (w) => fillRect(g, "#e0b468", 1, 0.8, w - 2, 1.4));
  for (const [y0, y1, level] of [[-26, -13, 3], [-13, 0, 4]]) {
    const b = boxAt(0, 0, 100, 100, y0, y1);
    for (const side of SIDES) onFace(g, b, side, (w, h) => (side === "top" ? roof(g, w, h, "#7f8698", 1, false) : floorSide(g, w, h, "#7f8698", side, level, false)));
  }
  for (const [x, z] of [[82, 82], [82, -82], [-82, 82], [0, 84], [84, 30]]) lampPost(g, x, z);
  lots.slice(3).forEach((l, i) => lot(l, i + 3));
}

/** Head and tail lights on the two avenues in front of the podium. */
function traffic(c: Ctx, now: number, animate: boolean) {
  const t = animate ? now : 0;
  for (let i = 0; i < 12; i += 1) {
    const along = mod(rnd(i, 87) * 420 + t * (0.022 + rnd(i, 88) * 0.012), 420) - 210;
    const away = i % 2 === 0;
    const lane = 118 + (away ? -7 : 7);
    const run = away ? along : -along;
    const front = i % 4 < 2;
    const [x, z] = front ? [run, lane] : [lane, run];
    const fadeOut = Math.min(1, (210 - Math.abs(along)) / 60);
    const sx = (x - z) * ISO;
    const sy = (x + z) / 2 - STREET - 2;
    const slope = front ? 0.5 / ISO : -0.5 / ISO;
    c.save();
    c.globalAlpha *= fadeOut;
    c.transform(1, slope, 0, 1, sx, sy);
    fillRect(c, "rgb(0 0 0 / 0.4)", -5, 1, 11, 3);
    fillRect(c, pick(["#aab4c6", "#8a3a34", "#36507a", "#d8b04a"], rnd(i, 89)), -5, -3, 10, 4.4);
    fillRect(c, "#141c2c", -2.6, -5.4, 5.4, 2.8);
    // Which end shows white depends on where the car is heading on screen.
    const ahead = (front ? run === along : run !== along) ? 1 : -1;
    fillRect(c, "#fff3cc", ahead > 0 ? 4 : -5.4, -2, 1.5, 1.8);
    fillRect(c, "#ff4a3a", ahead > 0 ? -5.4 : 4, -2, 1.5, 1.8);
    c.restore();
  }
}

const highrise: StackerWorld = {
  sky: citySky,
  base: (c, now, animate) => {
    baseSprite(c, "street", 800, 720, 240, (g) => {
      const f = g.createRadialGradient(0, 130, 120, 0, 130, 370);
      f.addColorStop(0, "#000000");
      f.addColorStop(0.72, "#000000");
      f.addColorStop(1, "rgb(0 0 0 / 0)");
      return f;
    }, paintStreet);
    traffic(c, now, animate);
  },
  slab: (c, b) => {
    // Pieces that fall as far as the street are gone.
    const sunk = STREET - b.y0;
    if (sunk > 40) return;
    if (sunk > 0) c.globalAlpha *= 1 - sunk / 40;
    slabSprite(c, "highrise", b, paintFloor, true);
    flashOver(c, b);
  },
};

/** Keyed by the shop's item slugs. */
export const STACKER_WORLDS = { "world-old-library": library, "world-clockwork": clockwork, "world-high-rise": highrise } satisfies Record<string, StackerWorld>;
export type StackerWorldId = keyof typeof STACKER_WORLDS;
