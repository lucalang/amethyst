"use client";

import type { GameLook } from "@/lib/game-cosmetics";
import { mix, toRgb, withAlpha } from "./engine";
import { GRAPHITE, GROUT, INK, NEON_DARK, PAPER, isPainted, snakeArtStyle, type SnakeArtStyle } from "./snake-art";
import { BOOK_INK, redraw, toDots } from "./snake-finish";
import type { Pattern } from "./snake-marks";
import { braid, bareFloor, layFloor, mosaicBody, mosaicHead, stoneRim } from "./snake-mosaic";
import { SKIN_TONES, headSkin, paintSkin } from "./snake-skins";
import { COURT_PAD, COURT_STONE, DUSK, paintCourt, paintCourtAir, paintCourtEdge } from "./snake-court";
import { FRAMES, paintBed, paintEdge, paintFrameAir } from "./snake-frames";
import { paintScenery } from "./snake-maps";
import { DOTS } from "./snake-pixel-art";
import { boldStone, paintBold } from "./snake-bold";
import { neonClip, neonFrame, neonRim, neonTiles } from "./snake-neon";
import { beginCrisp, endCrisp, pixelBody, pixelGround, pixelHead, pixelRim, pixelText } from "./snake-pixel";
import { EFFECTS, paintGrowth } from "./snake-effects";
import { paintRibbonBody, paintRibbonHead, paintSplash } from "./snake-ribbon";

/**
 * Snake cosmetics: skins (colors + back pattern), map themes (board colors + scenery), eating and
 * growth effects, and art styles. Shared by the game and the shop preview. Layering: the art style
 * decides how things are rendered (lines, shading, glow); skins and maps supply the colors and
 * patterns it renders, so every combination shows each purchase.
 */

type Ctx = CanvasRenderingContext2D;
export type Point = { x: number; y: number };
export type Seg = { pts: Point[]; d: number[] };
export type SnakePath = { segs: Seg[]; cellDist: number[]; total: number };

const hash = (n: number) => (Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0) / 4294967296;
const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** A polyline with rounded corners, so turns bend instead of kinking. */
export function trace(ctx: Ctx, points: Point[], radius: number) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i += 1) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const before = Math.hypot(b.x - a.x, b.y - a.y) * (i === 1 ? 1 : 0.5);
    const after = Math.hypot(c.x - b.x, c.y - b.y) * (i === points.length - 2 ? 1 : 0.5);
    ctx.arcTo(b.x, b.y, c.x, c.y, Math.min(radius, before, after));
  }
  ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
}

export function pointIn(seg: Seg, d: number): Point {
  const last = seg.d.length - 1;
  for (let i = 1; i <= last; i += 1) {
    if (seg.d[i] >= d) {
      const k = Math.min(1, Math.max(0, (d - seg.d[i - 1]) / (seg.d[i] - seg.d[i - 1] || 1)));
      return { x: seg.pts[i - 1].x + (seg.pts[i].x - seg.pts[i - 1].x) * k, y: seg.pts[i - 1].y + (seg.pts[i].y - seg.pts[i - 1].y) * k };
    }
  }
  return seg.pts[last];
}

export function pointAt(path: SnakePath, d: number): Point {
  const seg = path.segs.find((s) => d <= s.d[s.d.length - 1] + 1e-9) ?? path.segs[path.segs.length - 1];
  return pointIn(seg, d);
}

/** The parts of the body path between two distances from the head. */
export function slice(path: SnakePath, a: number, b: number): Point[][] {
  const out: Point[][] = [];
  if (b <= a) return out;
  for (const seg of path.segs) {
    const last = seg.d.length - 1;
    if (seg.d[last] < a || seg.d[0] > b) continue;
    const from = Math.max(a, seg.d[0]);
    const to = Math.min(b, seg.d[last]);
    const pts = [pointIn(seg, from)];
    for (let i = 0; i <= last; i += 1) if (seg.d[i] > from && seg.d[i] < to) pts.push(seg.pts[i]);
    pts.push(pointIn(seg, to));
    out.push(pts);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

type Skin = { hues: [string, string]; marks: [string, string] | null; glow?: [string, string]; pattern: Pattern };

const SKINS: Record<string, Skin> = {
  default: { hues: ["#46b03c", "#3d82d6"], marks: null, pattern: "spots" },
  "coral-bands": { hues: ["#ff7757", "#1fa596"], marks: ["#fff1d6", "#e9fffb"], pattern: "bands" },
  peppermint: { hues: ["#fdf6f3", "#f1f7ff"], marks: ["#e0263a", "#2a7de1"], glow: ["#ff5470", "#5aa8ff"], pattern: "diagonal" },
  "midnight-stripe": { hues: ["#2b2d7c", "#6d2a64"], marks: ["#ffd447", "#7ff0ff"], glow: ["#7c86ff", "#ff6fd8"], pattern: "stripe" },
  tiger: { hues: ["#ff8d1f", "#f7cb4c"], marks: ["#2b1b26", "#2b1b26"], pattern: "chevrons" },
  "milk-snake": { hues: ["#cf2229", "#e8772c"], marks: ["#1e1418", "#1e1418"], pattern: "rings" },
  "snow-leopard": { hues: ["#dadde4", "#ead9b9"], marks: ["#4a4652", "#5a4a3a"], glow: ["#e8eeff", "#ffe9c4"], pattern: "rosettes" },
  galaxy: { hues: ["#2a1f5e", "#103b5c"], marks: ["#fff7c2", "#d6f3ff"], glow: ["#b78bff", "#6fd0ff"], pattern: "stars" },
  diamondback: { hues: ["#cba46a", "#a6b577"], marks: ["#4a3020", "#3a3a22"], glow: ["#ffc46b", "#d8f07a"], pattern: "diamonds" },
  "emerald-boa": { hues: ["#0f9f58", "#1c80c2"], marks: ["#f4fff2", "#f0f8ff"], glow: ["#3dffa0", "#5ad0ff"], pattern: "zigzag" },
  aurora: { hues: ["#10153a", "#240f38"], marks: ["#4dffb0", "#ff7ad9"], glow: ["#4dffb0", "#c98bff"], pattern: "aurora" },
};

type Decor = "tufts" | "daisies" | "gingham" | "flakes" | "ripples" | "sprinkles" | "stars" | "cracks" | "raked" | "toadstools" | "leaves";
type Ground = { board: string; check: string; decor: string; rim: string; wrapRim: string; neon: string; kind: Decor };

const GROUNDS: Record<string, Ground> = {
  default: { board: "#f3e3b5", check: "#e9d49b", decor: "#c9ae6a", rim: "#7a5a2e", wrapRim: "#3f8fd8", neon: "#ffcf5a", kind: "tufts" },
  meadow: { board: "#a3d76c", check: "#94cb5e", decor: "#ffffff", rim: "#3f6e22", wrapRim: "#2f7fd0", neon: "#7dff8a", kind: "daisies" },
  gingham: { board: "#f6f8fc", check: "#9fc0ec", decor: "#ffffff", rim: "#35588e", wrapRim: "#e0484f", neon: "#6fb6ff", kind: "gingham" },
  snowfield: { board: "#eef4fb", check: "#dde8f5", decor: "#a9c3e2", rim: "#5a7896", wrapRim: "#3f8fd8", neon: "#9fe8ff", kind: "flakes" },
  "tide-pool": { board: "#86d9d2", check: "#73cdc7", decor: "#ffffff", rim: "#1f6f7a", wrapRim: "#ffb23f", neon: "#3ff0e0", kind: "ripples" },
  "candy-land": { board: "#ffd0e2", check: "#ffbcd5", decor: "#ff5fa2", rim: "#c2457a", wrapRim: "#3fa7d8", neon: "#ff6fc4", kind: "sprinkles" },
  "desert-night": { board: "#6e5d9c", check: "#62528f", decor: "#ffe9a8", rim: "#2b2050", wrapRim: "#7fd1ff", neon: "#b48cff", kind: "stars" },
  "lava-rock": { board: "#43373a", check: "#3a2f32", decor: "#ff7a2e", rim: "#1a1214", wrapRim: "#ffb020", neon: "#ff7a2e", kind: "cracks" },
  "zen-garden": { board: "#ece6d8", check: "#e4ddcd", decor: "#b9ae98", rim: "#5d5446", wrapRim: "#c0503a", neon: "#e8e2ff", kind: "raked" },
  "toadstool-grove": { board: "#5f8a3e", check: "#557e37", decor: "#d93b2b", rim: "#2f4a1c", wrapRim: "#f0c040", neon: "#ff5a48", kind: "toadstools" },
  "autumn-orchard": { board: "#c79a4e", check: "#bd8f45", decor: "#c4461e", rim: "#5e3a17", wrapRim: "#3f8fd8", neon: "#ff9a3a", kind: "leaves" },
};

export type SnakeTheme = { key: string; style: SnakeArtStyle; skin: Skin; ground: Ground; effect: string };
/** `tones` are all colors of a patterned skin, `faded` how far a dead snake has lost them. */
export type SnakeColors = { body: string; edge: string; mark: string; tones?: string[]; faded?: number };

const STYLES: SnakeArtStyle[] = ["bold", "storybook", "pixel", "hand-drawn", "clay", "neon", "mosaic"];
export const DEAD = "#9b9488";

export function snakeTheme(look: GameLook): SnakeTheme {
  const style = STYLES.find((s) => s === look.style) ?? "cartoon";
  const skin = SKINS[look.skin] ?? SKINS.default;
  let ground = GROUNDS[look.map] ?? GROUNDS.default;
  if (style === "neon") {
    ground = {
      ...ground,
      board: mix(ground.board, NEON_DARK, 0.78),
      check: mix(ground.check, NEON_DARK, ground.kind === "gingham" ? 0.55 : 0.7),
      decor: ground.neon,
      rim: ground.neon,
      wrapRim: mix(ground.wrapRim, "#ffffff", 0.2),
    };
  } else if (style === "hand-drawn") {
    ground = { ...ground, board: mix(ground.board, PAPER, 0.55), check: mix(ground.check, PAPER, 0.45), rim: GRAPHITE };
  } else if (style === "mosaic") {
    // Stone tesserae are a little chalky, and the frame is a band of dark grout.
    ground = { ...ground, board: mix(ground.board, "#e8dcc4", 0.18), check: mix(ground.check, "#d8c8a8", 0.18), rim: mix(ground.rim, GROUT, 0.5) };
  }
  if ((isPainted(style) || style === "mosaic") && ground.kind === "tufts") ground = { ...ground, board: "#e9c591" };
  const effect = look.effect ?? "";
  return { key: [style, look.skin ?? "", look.map ?? "", effect].join("|"), style, skin, ground, effect };
}

/** The standard look plays in the Evening Courtyard (snake-court.ts), which needs room for its border. */
const inCourt = (theme: SnakeTheme) => theme.ground.kind === "tufts";
/** How many cells of border the board needs on every side. */
export const boardPad = (theme: SnakeTheme) => (theme.style === "hand-drawn" || theme.style === "clay" ? 0 : COURT_PAD);
/** What walls and rocks are made of on this map, and the color of their shadows. */
export function mapStone(theme: SnakeTheme) {
  const { stone, dusk } = FRAMES[theme.ground.kind] ?? { stone: COURT_STONE, dusk: DUSK };
  if (theme.style === "bold") return boldStone(theme.ground.kind);
  return { stone: theme.style === "storybook" ? { ...stone, ink: BOOK_INK } : stone, dusk };
}

/** The standard snake and its partner in the evening light. */
const COURT_SNAKES = [
  { body: "#5fb83c", edge: "#1d5138", mark: "#2f8a3e" },
  { body: "#4d8fdc", edge: "#2a3577", mark: "#3565b8" },
];

export function snakeColors(theme: SnakeTheme, which: number, fade = 0): SnakeColors {
  const { pattern } = theme.skin;
  if (isPainted(theme.style) && pattern === "spots") {
    const c = COURT_SNAKES[which % 2];
    return { body: mix(c.body, DEAD, fade), edge: mix(c.edge, DEAD, fade), mark: mix(c.mark, DEAD, fade) };
  }
  return { ...plainColors(theme, which, fade), ...(pattern === "spots" ? null : { tones: SKIN_TONES[pattern][which % 2], faded: fade }) };
}

function plainColors(theme: SnakeTheme, which: number, fade: number): SnakeColors {
  const { skin, style } = theme;
  const hue = skin.hues[which % 2];
  const mark = skin.marks?.[which % 2];
  if (style === "neon") {
    const glow = skin.glow?.[which % 2] ?? hue;
    return { body: mix(mix(hue, NEON_DARK, 0.7), DEAD, fade), edge: mix(glow, DEAD, fade), mark: mix(mark ?? glow, DEAD, fade) };
  }
  if (style === "hand-drawn") {
    const body = mix(mix(hue, PAPER, 0.28), DEAD, fade);
    return { body, edge: GRAPHITE, mark: mark ? mix(mark, DEAD, fade) : mix(body, GRAPHITE, 0.35) };
  }
  const body = mix(hue, DEAD, fade);
  if (style === "mosaic") return { body, edge: mix(GROUT, DEAD, fade * 0.5), mark: mark ? mix(mark, DEAD, fade) : mix(body, GROUT, 0.3) };
  const edge = style === "clay" ? mix(hue, "#1a1010", 0.38) : mix(hue, INK, 0.65);
  return { body, edge, mark: mark ? mix(mark, DEAD, fade) : mix(body, edge, 0.3) };
}

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------

const floors = new Map<string, HTMLCanvasElement>();

/** Board base, checks and scenery for the map theme, finished in the art style. */
export function paintGround(b: Ctx, theme: SnakeTheme, ox: number, oy: number, cell: number, cols: number, rows: number, corner: number, tint = (c: string) => c) {
  const style = theme.style;
  if (style === "pixel") return pixelGround(b, theme, ox, oy, cols, rows, tint, () => dotPainting(theme, cols, rows));
  if (theme.ground.kind === "tufts" && (style === "hand-drawn" || style === "clay")) return layGround(b, theme, ox, oy, cell, cols, rows, corner, tint);
  // The others take long to paint, so they are kept: a new brick on the board must not lay all of it again.
  const { a, e, f } = b.getTransform();
  const { width, height } = b.canvas;
  const key = [theme.key, a, e, f, width, height, ox, oy, cell, cols, rows, corner].join("|");
  let floor = floors.get(key);
  if (!floor) {
    floor = document.createElement("canvas");
    floor.width = width;
    floor.height = height;
    const c = floor.getContext("2d", { willReadFrequently: style !== "cartoon" && style !== "neon" });
    if (!c) return;
    c.setTransform(a, 0, 0, a, e, f);
    layGround(c, theme, ox, oy, cell, cols, rows, corner, (color) => color);
    if (floors.size >= 2) floors.delete(floors.keys().next().value!);
    floors.set(key, floor);
  }
  b.save();
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.drawImage(floor, 0, 0);
  b.restore();
  // A layer's tint mixes a color into everything, which is the same as a thin coat of it on top.
  const [dark, light] = [toRgb(tint("#000000")), toRgb(tint("#ffffff"))];
  const coat = 1 - (light[0] - dark[0]) / 255;
  if (coat < 0.01) return;
  b.fillStyle = `rgb(${dark.map((v) => Math.min(255, Math.round(v / coat))).join(" ")} / ${coat})`;
  b.beginPath();
  b.roundRect(ox, oy, cols * cell, rows * cell, corner);
  b.fill();
}

/** The standard painting of a map, frame included, in dots. */
function dotPainting(theme: SnakeTheme, cols: number, rows: number) {
  const [w, h] = [(cols + 2) * DOTS, (rows + 2) * DOTS];
  const big = document.createElement("canvas");
  [big.width, big.height] = [w * 3, h * 3];
  const c = big.getContext("2d", { willReadFrequently: true })!;
  const cell = DOTS * 3;
  const board = theme.ground.kind === "tufts" ? "#e9c591" : theme.ground.board;
  layGround(c, { ...theme, style: "cartoon", ground: { ...theme.ground, board } }, cell, cell, cell, cols, rows, 0, (color) => color);
  return toDots(big, w, h);
}

function layGround(b: Ctx, theme: SnakeTheme, ox: number, oy: number, cell: number, cols: number, rows: number, corner: number, tint: (c: string) => string) {
  const g = theme.ground;
  const style = theme.style;
  const w = cols * cell;
  const h = rows * cell;
  const field = { x: ox, y: oy, w, h, cell };
  if (style === "bold") return paintBold(b, g.kind, field);
  if (style === "storybook" || style === "mosaic") {
    // These start from the standard painting and draw it again their own way.
    layGround(b, { ...theme, style: "cartoon" }, ox, oy, cell, cols, rows, corner, tint);
    if (style !== "mosaic") return redraw(b, style, ox - cell, oy - cell, w + 2 * cell, h + 2 * cell, cell);
    b.save();
    b.beginPath();
    b.roundRect(ox - cell, oy - cell, w + 2 * cell, h + 2 * cell, cell * 0.7);
    b.clip();
    redraw(b, "stone", ox, oy, w, h, cell);
    braid(b, ox, oy, w, h, cell, theme);
    layFloor(b, ox - cell, oy - cell, w + 2 * cell, h + 2 * cell, cell, bareFloor(theme, tint));
    b.restore();
    return;
  }
  const framed = style === "cartoon";
  if (framed && inCourt(theme)) return paintCourt(b, field);
  if (framed) {
    paintBed(b, g.kind, field);
    corner = 0;
  }
  if (style === "neon") neonFrame(b, theme, ox, oy, w, h, cell);
  b.beginPath();
  b.roundRect(ox, oy, w, h, corner);
  b.fillStyle = tint(g.board);
  b.fill();
  b.save();
  b.clip();
  b.fillStyle = tint(g.check);
  if (g.kind === "gingham") {
    b.globalAlpha = 0.5;
    for (let y = 0; y < rows; y += 2) b.fillRect(ox, oy + y * cell, w, cell);
    for (let x = 0; x < cols; x += 2) b.fillRect(ox + x * cell, oy, cell, h);
    b.globalAlpha = 1;
  } else {
    for (let y = 0; y < rows; y += 1)
      for (let x = y % 2; x < cols; x += 2) {
        if (style === "clay") {
          b.beginPath();
          b.roundRect(ox + (x + 0.07) * cell, oy + (y + 0.07) * cell, cell * 0.86, cell * 0.86, cell * 0.24);
          b.fill();
        } else b.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
  }

  const salt = cols * 31;
  const spot = (c: number) => ({ x: ox + ((c % cols) + 0.25 + hash(c) * 0.5) * cell, y: oy + (Math.floor(c / cols) + 0.3 + hash(c * 7) * 0.4) * cell });
  const chance = (c: number, p: number) => hash(c + salt) <= p;
  const n = cols * rows;
  b.lineCap = "round";
  b.lineJoin = "round";
  b.lineWidth = Math.max(1, cell * 0.05);
  if (style === "neon") {
    // The scenery is set in thin tubes too, so it glows on the polished tiles.
    neonTiles(b, theme, ox, oy, cell, cols, rows);
    b.save();
    b.shadowColor = withAlpha(g.neon, 0.9);
    b.shadowBlur = cell * 0.22 * (Math.hypot(b.getTransform().a, b.getTransform().b) || 1);
  }
  if (g.kind !== "tufts") paintScenery(b, theme, ox, oy, cell, cols, rows);
  else if (style === "neon") {
    // Sprigs that grow between the stones: a bent stalk with leaves on both sides.
    for (let c = 0; c < n; c += 1) {
      if (!chance(c, 0.09)) continue;
      const { x, y } = spot(c);
      const turn = hash(c * 5) * Math.PI * 2;
      b.save();
      b.translate(x, y);
      b.rotate(turn);
      b.scale(cell / 20, cell / 20);
      b.lineWidth = 1;
      for (const [d, color] of [["M-7 0Q0 -3 7 0", "#4fd07a"], ["M-3 -1.4C-3 -6 1 -7 3 -6C2 -3 0 -1.6 -3 -1.4M1 -1.4C1 3 4 5 7 4C6 1 4 -1 1 -1.4", "#7dff9a"], ["M7 0A1.7 1.7 0 1 1 10.4 0A1.7 1.7 0 1 1 7 0", g.neon]]) {
        b.strokeStyle = withAlpha(color, 0.75);
        b.stroke(new Path2D(d));
      }
      b.restore();
    }
  } else {
    b.strokeStyle = tint(g.decor);
    b.beginPath();
    for (let c = 0; c < n; c += 1) {
      if (!chance(c, 0.12)) continue;
      const { x, y } = spot(c);
      b.moveTo(x - cell * 0.1, y - cell * 0.08);
      b.lineTo(x, y + cell * 0.06);
      b.lineTo(x + cell * 0.1, y - cell * 0.1);
    }
    b.stroke();
  }

  if (style === "hand-drawn") {
    // Wobbly pencil grid and paper fibres.
    b.strokeStyle = withAlpha(GRAPHITE, 0.16);
    b.lineWidth = Math.max(0.8, cell * 0.025);
    b.beginPath();
    for (let x = 1; x < cols; x += 1) {
      const j = (hash(x * 13) - 0.5) * cell * 0.12;
      b.moveTo(ox + x * cell + j, oy);
      b.lineTo(ox + x * cell - j, oy + h);
    }
    for (let y = 1; y < rows; y += 1) {
      const j = (hash(y * 29) - 0.5) * cell * 0.12;
      b.moveTo(ox, oy + y * cell + j);
      b.lineTo(ox + w, oy + y * cell - j);
    }
    b.stroke();
    b.strokeStyle = withAlpha(GRAPHITE, 0.07);
    b.beginPath();
    for (let c = 0; c < n; c += 1) {
      if (hash(c * 23 + 5) > 0.3) continue;
      const { x, y } = spot(c * 3 + 1);
      b.moveTo(x, y);
      b.quadraticCurveTo(x + cell * 0.1, y - cell * 0.08, x + cell * 0.22, y + cell * 0.02);
    }
    b.stroke();
  } else if (style === "neon") {
    b.restore();
  } else if (style === "clay") {
    // Thumb-pressed dimples.
    for (let c = 0; c < n; c += 1) {
      if (hash(c * 19 + 3) > 0.14) continue;
      const { x, y } = spot(c * 5 + 2);
      b.beginPath();
      b.arc(x, y, cell * 0.12, 0, Math.PI * 2);
      b.fillStyle = "rgb(0 0 0 / 0.06)";
      b.fill();
      b.beginPath();
      b.arc(x - cell * 0.03, y - cell * 0.03, cell * 0.08, 0, Math.PI * 2);
      b.fillStyle = "rgb(255 255 255 / 0.16)";
      b.fill();
    }
  }

  // Finish shared by every look: faint per-cell variation so the ground never reads as one flat
  // fill, a soft fall-off toward the corners and a shadow cast inward by the frame.
  if (style !== "neon") {
    for (let y = 0; y < rows; y += 1)
      for (let x = 0; x < cols; x += 1) {
        const v = hash(x * 7919 + y * 104729 + 11) - 0.5;
        if (Math.abs(v) < 0.2) continue;
        b.fillStyle = v > 0 ? `rgb(255 255 255 / ${(v * 0.08).toFixed(3)})` : `rgb(0 0 0 / ${(-v * 0.09).toFixed(3)})`;
        b.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
  }
  const falloff = b.createRadialGradient(ox + w / 2, oy + h / 2, Math.min(w, h) * 0.3, ox + w / 2, oy + h / 2, Math.hypot(w, h) * 0.55);
  falloff.addColorStop(0, "rgb(0 0 0 / 0)");
  falloff.addColorStop(1, `rgb(0 0 0 / ${style === "neon" ? 0.3 : 0.13})`);
  b.fillStyle = falloff;
  b.fillRect(ox, oy, w, h);
  const scale = Math.hypot(b.getTransform().a, b.getTransform().b) || 1;
  b.save();
  b.shadowColor = style === "neon" ? "rgb(0 0 0 / 0.5)" : "rgb(20 12 4 / 0.24)";
  b.shadowBlur = cell * 0.55 * scale;
  b.shadowOffsetY = cell * 0.1 * scale;
  b.lineWidth = cell;
  b.strokeStyle = "#000";
  b.beginPath();
  b.roundRect(ox - cell / 2, oy - cell / 2, w + cell, h + cell, corner + cell / 2);
  b.stroke();
  b.restore();
  b.restore();
  if (framed) paintEdge(b, g.kind, field);
}

/** The board's outer frame. `air` is the time for moving light, 0 when it should hold still, null in the dark. */
export function paintRim(ctx: Ctx, theme: SnakeTheme, x: number, y: number, w: number, h: number, corner: number, cell: number, wrap: boolean, override: string | null, air: number | null = 0) {
  if (isPainted(theme.style)) {
    const field = { x, y, w, h, cell };
    if (air !== null && theme.style !== "bold") {
      if (inCourt(theme)) paintCourtAir(ctx, field, air);
      else paintFrameAir(ctx, theme.ground.kind, field, air);
    }
    return paintCourtEdge(ctx, field, air ?? 0, wrap, override);
  }
  const color = override ?? (wrap ? theme.ground.wrapRim : theme.ground.rim);
  if (theme.style === "pixel") return pixelRim(ctx, x, y, w, h, wrap, color);
  ctx.beginPath();
  ctx.roundRect(x + 1.5, y + 1.5, w - 3, h - 3, corner);
  if (wrap) ctx.setLineDash([Math.max(4, cell * 0.4), Math.max(4, cell * 0.3)]);
  if (theme.style === "neon") return neonRim(ctx, x, y, w, h, cell, wrap, color);
  if (theme.style === "mosaic") {
    ctx.setLineDash([]);
    // The open edge must stand out from all the small stones.
    if (wrap) return paintCourtEdge(ctx, { x, y, w, h, cell }, air ?? 0, wrap, override);
    return stoneRim(ctx, color);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = wrap ? 2.5 : 3;
  ctx.stroke();
  ctx.setLineDash([]);
}

// ---------------------------------------------------------------------------
// Snake
// ---------------------------------------------------------------------------

/** The plain snake's spot on one cell of its back. */
function drawSpot(ctx: Ctx, p: Point, angle: number, w: number, id: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  if (id % 2) ctx.arc(p.x, p.y, w * 0.17, 0, Math.PI * 2);
  else ctx.ellipse(p.x, p.y, w * 0.11, w * 0.2, angle, 0, Math.PI * 2);
  ctx.fill();
}

export type Area = { x: number; y: number; w: number; h: number };

export type BodySpec = {
  path: SnakePath;
  px: (p: Point) => Point;
  cell: number;
  sections: { from: number; to: number; ghost: boolean }[];
  neck: number;
  blobs: { d: number; r: number }[];
  /** Distances of swallowed-fruit bulges. */
  swallows: number[];
  gaps: number[];
  marks: { d: number; id: number; angle: number }[];
  colors: SnakeColors;
  ghost: SnakeColors;
  theme: SnakeTheme;
  now: number;
  moving: boolean;
  /** Pale sections are drawn solid instead of dashed (a dead snake fading out). */
  solidGhost?: boolean;
  /** The playing field, set when the snake may leave it on one side and return on the other. */
  clip?: Area;
};

/** Small overlapping scales in staggered rows along the body, open toward the tail. */
function paintScales(ctx: Ctx, spec: BodySpec, width: number, color: string) {
  const { path, px, cell, sections, neck } = spec;
  const pitch = 0.2;
  const r = width * 0.13;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.7, cell * 0.03);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const sec of sections) {
    if (sec.ghost) continue;
    let row = Math.round(sec.from / pitch);
    for (let d = row * pitch + pitch; d < Math.min(sec.to, neck) - 0.1; d += pitch, row += 1) {
      const a = pointAt(path, d);
      const b = pointAt(path, Math.min(d + 0.05, path.total));
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-4) continue;
      const tx = (b.x - a.x) / len;
      const ty = (b.y - a.y) / len;
      const angle = Math.atan2(ty, tx);
      const p = px(a);
      for (const lane of row % 2 ? [-0.5, 0.5] : [-1, 0, 1]) {
        const ox = p.x - ty * lane * width * 0.24;
        const oy = p.y + tx * lane * width * 0.24;
        ctx.moveTo(ox + Math.cos(angle - 1.3) * r, oy + Math.sin(angle - 1.3) * r);
        ctx.arc(ox, oy, r, angle - 1.3, angle + 1.3);
      }
    }
  }
  ctx.stroke();
  ctx.lineCap = "butt";
}

/** The body: outline, fill, the skin's markings and the art style's shading. */
export function paintSnakeBody(ctx: Ctx, spec: BodySpec) {
  const { path, px, cell, sections, neck, theme, colors, ghost } = spec;
  const style = theme.style;
  const width = cell * 0.72;
  if (isPainted(style)) {
    paintRibbonBody(ctx, spec, colors.tones ? (shape) => paintSkin(ctx, spec, colors.faded ?? 0, shape) : undefined);
    paintSwallows(ctx, spec, width);
    return;
  }
  if (spec.clip) {
    const { clip, ...rest } = spec;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
    ctx.clip();
    paintSnakeBody(ctx, rest);
    ctx.restore();
    return;
  }
  if (style === "pixel") {
    pixelBody(ctx, spec);
    paintSwallows(ctx, spec, width);
    return;
  }
  const edge = Math.max(1.4, cell * 0.08);
  const corner = cell * 0.5;
  const sectionAt = (d: number) => sections.find((sec) => d >= sec.from - 1e-6 && d <= sec.to + 1e-6);
  ctx.lineJoin = "round";
  ctx.lineCap = "butt";

  const tube = (color: (ghost: boolean) => string, extra: number, dashed = false, from = 0, trim = 0, blobs = true, target: Ctx = ctx) => {
    const w = Math.max(0.5, width + extra * 2);
    for (const sec of sections) {
      target.strokeStyle = color(sec.ghost);
      target.lineWidth = w;
      if (dashed && sec.ghost && !spec.solidGhost) target.setLineDash([cell * 0.22, cell * 0.14]);
      for (const part of slice(path, sec.from + from, Math.min(sec.to, neck) - trim)) {
        trace(target, part.map(px), corner);
        target.stroke();
      }
      target.setLineDash([]);
    }
    if (!blobs) return;
    for (const blob of spec.blobs) {
      const sec = sectionAt(blob.d);
      if (!sec) continue;
      const p = px(pointAt(path, blob.d));
      target.fillStyle = color(sec.ghost);
      target.beginPath();
      target.arc(p.x, p.y, Math.max(0.5, blob.r + extra), 0, Math.PI * 2);
      target.fill();
    }
  };
  const edgeOf = (g: boolean) => (g ? ghost.edge : colors.edge);
  const bodyOf = (g: boolean) => (g ? ghost.body : colors.body);

  if (style === "clay") {
    const shadow = mix(theme.ground.board, "#3a2414", 0.22);
    ctx.save();
    ctx.translate(cell * 0.05, cell * 0.1);
    tube(() => shadow, edge * 0.6);
    ctx.restore();
    tube(edgeOf, edge * 0.45, true);
  } else if (style === "mosaic") {
    // A flat shadow: next to the stones a soft one would hardly show, and it costs a whole extra layer.
    const shadow = mix(theme.ground.board, "#1a120a", 0.42);
    ctx.save();
    ctx.translate(cell * 0.05, cell * 0.1);
    tube(() => shadow, edge);
    ctx.restore();
    tube(edgeOf, edge, true);
  } else if (style === "neon") {
    // Light on the floor, then the tube round the body: glass wall, gas, white-hot middle, gas again.
    // The light keeps one width to the tail: tapered in steps it would add up there and flare.
    ctx.lineCap = "round";
    for (const [grow, alpha] of [[7, 0.06], [5, 0.09], [3.4, 0.14], [2.2, 0.26]])
      for (const sec of sections) {
        ctx.strokeStyle = withAlpha(edgeOf(sec.ghost), alpha);
        ctx.lineWidth = width * 0.86 + edge * grow * 2;
        for (const part of slice(path, sec.from, Math.max(sec.from + 0.05, sec.to - 0.3))) {
          trace(ctx, part.map(px), corner);
          ctx.stroke();
        }
      }
    tube((g) => mix(edgeOf(g), NEON_DARK, 0.5), edge * 1.35, true);
    tube(edgeOf, edge * 1.12, true);
    tube((g) => mix(edgeOf(g), "#ffffff", 0.82), edge * 0.78, true);
    tube(edgeOf, edge * 0.42, true);
    tube((g) => mix(bodyOf(g), edgeOf(g), 0.3), 0);
  } else if (style === "hand-drawn") {
    ctx.save();
    ctx.translate(cell * 0.06, cell * 0.05);
    tube((g) => mix(edgeOf(g), theme.ground.board, 0.55), edge * 0.6, true);
    ctx.restore();
    tube(edgeOf, edge * 0.7, true);
  }
  const rich = colors.tones !== undefined;
  if (rich) {
    if (style !== "mosaic") tube(bodyOf, style === "neon" ? -width * 0.1 : 0);
    else tube(edgeOf, 0);
    paintSkin(ctx, spec, colors.faded ?? 0);
  } else if (style === "mosaic") {
    mosaicBody(ctx, spec);
  } else {
    tube(bodyOf, style === "neon" ? -width * 0.1 : 0);
    if (style === "clay") paintScales(ctx, spec, width, "rgb(0 0 0 / 0.05)");
  }

  if (style === "clay" && !rich) {
    ctx.save();
    ctx.translate(-cell * 0.05, -cell * 0.08);
    tube((g) => (g ? ghost.body : mix(colors.body, "#ffffff", 0.2)), -width * 0.2);
    ctx.lineCap = "round";
    tube(() => "rgb(255 255 255 / 0.35)", -width * 0.42, false, 0.3, 0.1, false);
    ctx.restore();
  } else if (style === "hand-drawn") {
    // Pencil hatching on the shaded side of every segment.
    ctx.strokeStyle = withAlpha(GRAPHITE, 0.4);
    ctx.lineWidth = Math.max(0.8, cell * 0.03);
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const m of spec.marks) {
      const p = px(pointAt(path, m.d));
      for (let k = -1; k <= 1; k += 1) {
        const x = p.x + width * 0.12 + k * cell * 0.11;
        const y = p.y + width * 0.12;
        ctx.moveTo(x - width * 0.12, y + width * 0.12);
        ctx.lineTo(x + width * 0.12, y - width * 0.12);
      }
    }
    ctx.stroke();
  }

  if (!rich && style !== "mosaic") {
    for (const m of spec.marks) {
      const color = sectionAt(m.d)?.ghost ? ghost.mark : colors.mark;
      if (style === "neon") {
        ctx.globalAlpha *= 0.28;
        drawSpot(ctx, px(pointAt(path, m.d)), m.angle, width * 1.22, m.id, color);
        ctx.globalAlpha /= 0.28;
      }
      drawSpot(ctx, px(pointAt(path, m.d)), m.angle, width, m.id, color);
    }
  }

  if (style === "neon") {
    // Clips hold the tubes on both sides of every third segment; they stay on the floor while the snake moves on.
    const off = width / 2 + edge * 0.78;
    for (const m of spec.marks) {
      if (m.id % 3 || sectionAt(m.d)?.ghost) continue;
      const p = px(pointAt(path, m.d));
      for (const side of [-1, 1]) neonClip(ctx, p.x - Math.sin(m.angle) * off * side, p.y + Math.cos(m.angle) * off * side, m.angle, edge * 1.5);
    }
    // The tube's two ends meet at the tail: blacked-out glass under a metal cap.
    const tip = pointAt(path, path.total);
    const before = pointAt(path, Math.max(0, path.total - 0.1));
    const end = px(tip);
    neonClip(ctx, end.x + Math.sign(Math.round((tip.x - before.x) * 100)) * width * 0.27, end.y + Math.sign(Math.round((tip.y - before.y) * 100)) * width * 0.27, Math.atan2(tip.y - before.y, tip.x - before.x), edge * 1.9);
  }

  // Cheese holes: a dashed ring marks each safe gap.
  for (const d of spec.gaps) {
    const p = px(pointAt(path, d));
    ctx.beginPath();
    ctx.arc(p.x, p.y, width * 0.34, 0, Math.PI * 2);
    ctx.setLineDash([cell * 0.1, cell * 0.08]);
    ctx.strokeStyle = withAlpha(colors.edge, 0.75);
    ctx.lineWidth = Math.max(1, cell * 0.06);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  paintSwallows(ctx, spec, width);
}

/** The growth effect's mark on every swallowed fruit. */
function paintSwallows(ctx: Ctx, spec: BodySpec, width: number) {
  const { path, px, theme, now, moving } = spec;
  if (!theme.effect) return;
  for (const d of spec.swallows) {
    const p = px(pointAt(path, d));
    if (theme.style !== "pixel") paintGrowth(ctx, theme.effect, p.x, p.y, width * 0.6, now, moving);
    else {
      paintGrowth(beginCrisp(p.x, p.y, 10), theme.effect, p.x, p.y, width * 0.68, now, moving);
      endCrisp(ctx, p.x, p.y);
    }
  }
}

export type HeadSpec = {
  x: number;
  y: number;
  angle: number;
  cell: number;
  /** Mouth opening after a bite, 0–1. */
  eat: number;
  colors: SnakeColors;
  theme: SnakeTheme;
  dead: boolean;
  hungry: boolean;
  happy: boolean;
  blinking: boolean;
  tongue: boolean;
  dizzy: boolean;
  worried: boolean;
  now: number;
  moving: boolean;
  /** Fruit it can eat, in pixels: the eyes follow the nearest one and the jaws open for it. */
  prey?: Point[];
  /** Milliseconds since the crash. */
  since?: number;
  clip?: Area;
};

export function paintSnakeHead(ctx: Ctx, h: HeadSpec) {
  const { cell, colors, theme } = h;
  const style = theme.style;
  if (isPainted(style)) {
    const { tones, edge, faded } = colors;
    if (!tones) return paintRibbonHead(ctx, h);
    return paintRibbonHead(ctx, h, () => {
      const m = ctx.getTransform();
      const [rx, ry] = [cell * 0.62, cell * 0.53];
      ctx.globalAlpha *= 1 - (faded ?? 0);
      ctx.drawImage(headSkin(theme, tones, edge, rx, ry, Math.hypot(m.a, m.b)), cell * 0.09 - rx, -ry, rx * 2, ry * 2);
      ctx.globalAlpha /= Math.max(0.01, 1 - (faded ?? 0));
    });
  }
  if (h.clip) {
    const { clip, ...rest } = h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
    ctx.clip();
    paintSnakeHead(ctx, rest);
    ctx.restore();
    return;
  }
  if (style === "pixel") return pixelHead(ctx, h);
  const edge = Math.max(1.4, cell * 0.08);
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(h.angle);
  const r = cell * (0.42 + h.eat * 0.08);
  const head = (grow: number) => {
    ctx.beginPath();
    ctx.ellipse(cell * 0.05, 0, r * 1.12 + grow, r + grow, 0, 0, Math.PI * 2);
  };
  if (style === "neon") {
    for (const [grow, color] of [
      [4.6, withAlpha(colors.edge, 0.12)],
      [3, withAlpha(colors.edge, 0.2)],
      [1.35, mix(colors.edge, NEON_DARK, 0.5)],
      [1.12, colors.edge],
      [0.78, mix(colors.edge, "#ffffff", 0.82)],
      [0.42, colors.edge],
    ] as const) {
      head(edge * grow);
      ctx.fillStyle = color;
      ctx.fill();
    }
  } else if (style === "clay") {
    ctx.save();
    ctx.translate(cell * 0.06, cell * 0.08);
    head(edge * 0.6);
    ctx.fillStyle = mix(theme.ground.board, "#3a2414", 0.22);
    ctx.fill();
    ctx.restore();
  } else if (style === "hand-drawn") {
    ctx.save();
    ctx.translate(cell * 0.05, cell * 0.05);
    head(edge * 0.7);
    ctx.fillStyle = mix(colors.edge, theme.ground.board, 0.55);
    ctx.fill();
    ctx.restore();
  }
  if (style !== "neon") {
    head(style === "clay" ? edge * 0.45 : style === "hand-drawn" ? edge * 0.7 : edge);
    ctx.fillStyle = colors.edge;
    ctx.fill();
  }
  head(0);
  if (style === "clay") {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.2);
    g.addColorStop(0, mix(colors.body, "#ffffff", 0.35));
    g.addColorStop(0.6, colors.body);
    g.addColorStop(1, mix(colors.body, "#000000", 0.2));
    ctx.fillStyle = g;
  } else if (style === "neon") {
    const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.15);
    g.addColorStop(0, colors.body);
    g.addColorStop(1, mix(colors.body, colors.edge, 0.4));
    ctx.fillStyle = g;
  } else ctx.fillStyle = colors.body;
  ctx.fill();
  if (colors.tones) {
    ctx.save();
    ctx.globalAlpha *= 1 - (colors.faded ?? 0);
    const m = ctx.getTransform();
    const [rx, ry] = [cell * 0.42 * 1.12, cell * 0.42];
    ctx.drawImage(headSkin(theme, colors.tones, colors.edge, rx, ry, Math.hypot(m.a, m.b)), cell * 0.05 - r * 1.12, -r, r * 2.24, r * 2);
    ctx.restore();
    if (style !== "neon" && style !== "hand-drawn") {
      // Light from the upper left, whichever way the head points.
      ctx.save();
      head(0);
      ctx.rotate(-h.angle);
      const [x, y] = [cell * 0.05 * Math.cos(h.angle), cell * 0.05 * Math.sin(h.angle)];
      const g = ctx.createRadialGradient(x - r * 0.32, y - r * 0.45, r * 0.05, x, y, r * 1.15);
      const soft = 0.7;
      g.addColorStop(0, `rgb(255 253 244 / ${0.42 * soft})`);
      g.addColorStop(0.32, `rgb(255 253 244 / ${0.1 * soft})`);
      g.addColorStop(0.55, "rgb(30 12 20 / 0)");
      g.addColorStop(1, `rgb(30 12 20 / ${0.42 * soft})`);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
  } else if (style === "mosaic") mosaicHead(ctx, h, r, head);
  // Mouth: open toward fruit just ahead, tongue out after a crash, an occasional tongue flick.
  if (h.hungry || h.dead) {
    ctx.beginPath();
    ctx.ellipse(r * 0.98, 0, r * 0.26, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#3a1020";
    ctx.fill();
  }
  if (h.dead || h.tongue) {
    ctx.strokeStyle = "#ff5d7a";
    ctx.lineWidth = Math.max(1.2, cell * 0.07);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(r * 1.05, 0);
    ctx.lineTo(r * 1.05 + cell * 0.22, 0);
    ctx.moveTo(r * 1.05 + cell * 0.22, 0);
    ctx.lineTo(r * 1.05 + cell * 0.32, -cell * 0.08);
    ctx.moveTo(r * 1.05 + cell * 0.22, 0);
    ctx.lineTo(r * 1.05 + cell * 0.32, cell * 0.08);
    ctx.stroke();
  }
  const inkColor = style === "hand-drawn" ? GRAPHITE : INK;
  for (const side of [-1, 1]) {
    const ex = cell * 0.16;
    const ey = side * cell * 0.21;
    ctx.beginPath();
    ctx.arc(ex - cell * 0.12, ey * 1.25, cell * 0.06, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha("#ff7d9c", 0.45);
    ctx.fill();
    ctx.strokeStyle = style === "neon" ? "#ffffff" : inkColor;
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, cell * 0.055);
    if (h.dead) {
      const k = cell * 0.075;
      ctx.beginPath();
      ctx.moveTo(ex - k, ey - k);
      ctx.lineTo(ex + k, ey + k);
      ctx.moveTo(ex + k, ey - k);
      ctx.lineTo(ex - k, ey + k);
      ctx.stroke();
      continue;
    }
    if (h.happy || h.blinking) {
      ctx.beginPath();
      if (h.happy) ctx.arc(ex, ey, cell * 0.08, Math.PI * 0.5 + 0.4, Math.PI * 1.5 - 0.4);
      else {
        ctx.moveTo(ex, ey - cell * 0.09);
        ctx.lineTo(ex, ey + cell * 0.09);
      }
      ctx.stroke();
      continue;
    }
    ctx.strokeStyle = inkColor;
    ctx.beginPath();
    ctx.arc(ex, ey, cell * 0.135, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = Math.max(0.8, cell * 0.035);
    ctx.stroke();
    if (h.dizzy) {
      // Dizzy spiral eyes while controls are scrambled.
      ctx.beginPath();
      for (let k = 0; k <= 14; k += 1) {
        const a = k * 0.75 + (h.moving ? h.now / 160 : 0);
        const rr = cell * 0.008 * k;
        ctx.lineTo(ex + Math.cos(a) * rr, ey + Math.sin(a) * rr);
      }
      ctx.lineWidth = Math.max(0.8, cell * 0.03);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(ex + cell * 0.045, ey, cell * 0.072, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + cell * 0.065, ey - cell * 0.03, cell * 0.024, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    if (h.worried) {
      ctx.beginPath();
      ctx.moveTo(ex - cell * 0.1, ey - side * cell * 0.2);
      ctx.lineTo(ex + cell * 0.08, ey - side * cell * 0.13);
      ctx.lineWidth = Math.max(1, cell * 0.05);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Eating effects
// ---------------------------------------------------------------------------

export const eatLife = (effect: string) => EFFECTS[effect]?.life ?? 560;

/** The burst when a fruit is eaten; `k` runs 0–1 over `eatLife`. `full` adds particles and spin. */
export function drawEatEffect(ctx: Ctx, effect: string, x: number, y: number, cell: number, k: number, color: string, full: boolean, seed: number, reach = 0.85) {
  if (k >= 1) return;
  const draw = (c: Ctx) => {
    if (!EFFECTS[effect]) return plainBite(c, x, y, cell, k, color, full, seed, reach);
    c.save();
    EFFECTS[effect].paint({ c, x, y, u: cell, k, color, full, seed });
    c.restore();
  };
  if (snakeArtStyle() !== "pixel") return draw(ctx);
  draw(beginCrisp(x, y, cell * 2.6));
  endCrisp(ctx, x, y);
  // Letters this small only read when they are set dot by dot.
  if (effect === "nom-burst" && k > 0.06 && k < 0.8) pixelText(ctx, "NOM", x, y - cell * (0.4 + easeOut(k) * 0.18), 22, "#e0263a");
}

function plainBite(ctx: Ctx, x: number, y: number, cell: number, k: number, color: string, full: boolean, seed: number, reach: number) {
  if (isPainted(snakeArtStyle())) return paintSplash(ctx, x, y, cell, k, color, seed, reach);
  const e = easeOut(k);
  const fadeOut = 1 - k;
  ctx.strokeStyle = withAlpha(color, fadeOut * 0.7);
  ctx.lineWidth = Math.max(1, cell * 0.09);
  ctx.beginPath();
  ctx.arc(x, y, cell * (0.3 + e * reach), 0, Math.PI * 2);
  ctx.stroke();
  if (!full) return;
  ctx.fillStyle = withAlpha(color, fadeOut);
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2 + seed;
    const d = cell * (0.3 + e * (reach + 0.2));
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, cell * 0.1 * fadeOut, 0, Math.PI * 2);
    ctx.fill();
  }
}
