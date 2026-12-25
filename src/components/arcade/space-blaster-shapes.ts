import { mix } from "./engine";
import { TAU, rnd } from "./space-blaster-kit";
import type { WorldHull } from "./space-blaster-worlds";

/**
 * What the ships, enemies and rocks of Space Blaster look like, as plain shapes: the outlines of the standard look plus a
 * few plates and seams. Every art style draws the same shapes in its own technique, so whatever hull, laser or sector is
 * equipped keeps its form and colors.
 */

export type Point = [x: number, y: number];
/** plate: a body part with its own edge. mark: paint on a plate. glass, lamp: shiny or lit. seam: an open line. */
export type Part = { kind: "plate" | "mark" | "glass" | "lamp" | "seam"; points: Point[]; color: string; shade: string; light: string };
export type SectorLook = { base: string; tints: string[]; dust: string; plating: [string, string, string]; core: string; lights: string; feature?: "spiral" | "giant" | "binary" };

/** The points along an outline of M, L, Q, C and Z commands. */
export function outline(d: string): Point[] {
  const points: Point[] = [];
  for (const [, name, rest] of d.matchAll(/([MLQC])([^MLQCZ]*)/g)) {
    const n = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    const [x, y] = points.at(-1) ?? [0, 0];
    if (name === "M" || name === "L") for (let i = 0; i < n.length; i += 2) points.push([n[i], n[i + 1]]);
    else
      for (let i = 1; i <= 8; i += 1) {
        const t = i / 8;
        const u = 1 - t;
        if (name === "Q") points.push([u * u * x + 2 * u * t * n[0] + t * t * n[2], u * u * y + 2 * u * t * n[1] + t * t * n[3]]);
        else points.push([u ** 3 * x + 3 * u * u * t * n[0] + 3 * u * t * t * n[2] + t ** 3 * n[4], u ** 3 * y + 3 * u * u * t * n[1] + 3 * u * t * t * n[3] + t ** 3 * n[5]]);
      }
  }
  return points;
}

export const oval = (x: number, y: number, rx: number, ry = rx, n = rx > 30 ? 64 : 24): Point[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * rx, y + Math.sin((i / n) * TAU) * ry]);

export function pathOf(points: Point[], closed = true) {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  if (closed) p.closePath();
  return p;
}

export function boxOf(points: Point[]) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, size: Math.max(x1 - x0, y1 - y0) };
}

/** Points about `gap` apart along an outline, each with the direction pointing out of the shape. */
export function along(points: Point[], gap: number, closed = true) {
  const out: { x: number; y: number; nx: number; ny: number; at: number }[] = [];
  let area = 0;
  points.forEach(([x, y], i) => {
    const [a, b] = points[(i + 1) % points.length];
    area += x * b - a * y;
  });
  const turn = area > 0 ? 1 : -1;
  let left = 0;
  let total = 0;
  for (let i = 0; i < points.length - (closed ? 0 : 1); i += 1) {
    const [x, y] = points[i];
    const [a, b] = points[(i + 1) % points.length];
    const length = Math.hypot(a - x, b - y);
    if (!length) continue;
    const [dx, dy] = [(a - x) / length, (b - y) / length];
    for (; left < length; left += gap) out.push({ x: x + dx * left, y: y + dy * left, nx: dy * turn, ny: -dx * turn, at: total + left });
    left -= length;
    total += length;
  }
  return out;
}

const part = (kind: Part["kind"], points: Point[] | string, color: string, shade = mix(color, "#0a0818", 0.55), light = mix(color, "#ffffff", 0.45)): Part => ({ kind, points: typeof points === "string" ? outline(points) : points, color, shade, light });
const flip = (points: Point[]): Point[] => points.map(([x, y]): Point => [-x, y]).reverse();
const pair = (kind: Part["kind"], d: string | Point[], color: string, shade?: string, light?: string) => {
  const right = part(kind, d, color, shade, light);
  return [{ ...right, points: flip(right.points) }, right];
};
const box = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/** The player's ship, nose up. `narrow` is how far it banks, 0 to 1. */
export function shipParts(h: WorldHull, narrow = 0): Part[] {
  const parts = [
    ...pair("plate", "M3.6 12L4 18.6L8.2 18.6L8.8 12Z", mix(h.bodyShade, "#101018", 0.45)),
    part("plate", "M0 -8L23 11L21 18L8 14L-8 14L-21 18L-23 11Z", h.wingMid, h.wingEdge),
    ...pair("mark", "M9.5 2.4L20 11L19 14.8L9.5 11.6Z", mix(h.wingMid, h.wingEdge, 0.42)),
    part("plate", "M0 -25C6 -15 8 0 7 15L-7 15C-8 0 -6 -15 0 -25Z", h.bodyLight, h.bodyShade, "#ffffff"),
  ];
  if (h.decal === "shark") {
    parts.push(part("mark", "M-5.5 -12Q0 -4 5.5 -12L5.4 -7Q0 2 -5.4 -7Z", "#e0263a"));
    for (const k of [-3.6, 3.6]) parts.push(part("mark", [[k - 1.6, -10.4], [k + 1.6, -10.4], [k, -6.4]], "#ffffff", "#ffffff"));
    parts.push(...pair("mark", oval(3.9, -14.6, 1.1), "#111111"));
  } else if (h.decal === "checker") {
    for (let i = 0; i < 3; i += 1) for (let k = 0; k < 2; k += 1) if ((i + k) % 2 === 0) parts.push(...pair("mark", box(13.6 + i * 2.8, 10.4 + k * 3 + i * 0.5, 2.8, 3), "#111111", "#000000"));
  } else if (h.decal === "flames") {
    parts.push(...pair("mark", "M6 2Q12 6 20 8Q14 9 16 12Q10 10 9 13Q7 9 6 12Z", "#ff7a2e"), ...pair("mark", "M6 5Q10 7 14 9Q9 10 6 10Z", "#ffd84a"));
  }
  parts.push(
    part("mark", box(-1.2, 1, 2.4, 11.5), h.stripe),
    part("glass", oval(0, -8, 3.7, 7), mix(h.glassTop, h.glassBottom, 0.6), h.glassBottom, h.glassTop),
    part("lamp", oval(-21.4, 12.4, 1.5, 1.5, 10), "#ff5d5d"),
    part("lamp", oval(21.4, 12.4, 1.5, 1.5, 10), "#7dff9a"),
  );
  const k = 1 - narrow * 0.16;
  return parts.map((p) => ({ ...p, points: p.points.map(([x, y]): Point => [x * k, y]) }));
}

export const RAIDER: Part[] = [
  part("plate", "M-4 -13.4L-3 -5L3 -5L4 -13.4Z", "#6a2030"),
  part("plate", "M0 17L18 -6L15 -11L6 -6L0 -13L-6 -6L-15 -11L-18 -6Z", "#e2584c", "#8a1a2a", "#ffb08c"),
  ...pair("mark", "M14.6 -7.6L15.6 -5.6L5.4 7.4L6 -1.6Z", "#a92c38"),
  part("glass", oval(0, 2, 3.2, 5.4), "#ffe39a", "#d8913c", "#fffbe4"),
];

export const DIVER: Part[] = [
  part("plate", "M0 18L11 -8L4 -4L0 -14L-4 -4L-11 -8Z", "#9a63dc", "#47207f", "#e4c8ff"),
  part("mark", "M0 13L3 1L0 -9L-3 1Z", "#d9b4ff"),
  part("lamp", oval(0, 2, 2.6), "#ffffff", "#c79bff"),
];

export const GUNSHIP: Part[] = [
  ...pair("plate", "M9 -25L9.6 -17L18.4 -17L19 -25Z", "#596086"),
  part("plate", "M-34 -6L-20 -20L20 -20L34 -6L26 14L10 24L-10 24L-26 14Z", "#7078a2", "#2b2e4c", "#a8b0d6"),
  part("plate", "M-14 -15L14 -15L17 -4L9 12L-9 12L-17 -4Z", "#8a92bc", "#434970", "#c2c9ea"),
  ...pair("seam", "M33 -6L17 -4", "#23263f"),
  ...pair("plate", oval(20.5, 5, 6.4), "#3a2c30"),
  ...pair("lamp", oval(20.5, 6, 2.4, 2.4, 14), "#ff8a3d"),
  part("lamp", oval(0, 2, 6), "#ffb347"),
];

export const DRONE: Part[] = [part("plate", oval(0, 0, 7.6, 7.6, 6), "#7ec832", "#2c5a14", "#dcff9a"), part("lamp", oval(0, 0, 2.6, 2.6, 14), "#e8ffc0")];

/** The seeker missile, pointing right. */
export const MISSILE: Part[] = [part("plate", "M-7 -2.4L4 -2.4L4 2.4L-7 2.4Z", "#e8ecff", "#8a90b4"), part("plate", "M3.4 -2.6L9 0L3.4 2.6Z", "#ff6b6b"), ...[-1, 1].map((s) => part("plate", [[-7, s * 2], [-3, s * 2], [-8, s * 5]], "#ff6b6b"))];

export function bossParts(s: SectorLook, core: string): Part[] {
  const [hi, mid, lo] = s.plating;
  const body = mix(hi, mid, 0.55);
  return [
    ...pair("plate", "M30 -50L31 -40L49 -36L50 -46Z", mix(mid, lo, 0.4)),
    part("plate", "M-86 -10L-60 -40L-22 -46L22 -46L60 -40L86 -10L70 22L36 30L20 48L-20 48L-36 30L-70 22Z", body, lo, hi),
    ...pair("mark", "M58 -34L79 -11L66 16L48 -6L30 10L22 -12L26 -40Z", mix(mid, lo, 0.25), lo, mid),
    part("plate", "M-22 -46L22 -46L14 -16L22 8L15 43L-15 43L-22 8L-14 -16Z", mix(hi, mid, 0.25), mix(mid, lo, 0.5), mix(hi, "#ffffff", 0.4)),
    ...pair("seam", "M60 -10L30 10L36 28", lo),
    ...pair("seam", "M12 -38L9 -20", lo),
    ...pair("plate", oval(54, 8, 11), "#3a3352", "#14101f", "#6d6390"),
    ...pair("lamp", oval(54, 9, 4.6), core),
    ...pair("lamp", oval(40, -38, 4), s.lights),
    ...[24, 31, 38].map((y) => part("mark", box(-8, y, 16, 2.6), mix(mid, lo, 0.6))),
    part("plate", oval(0, 6, 17), "#3a3352", "#14101f", "#6d6390"),
    part("lamp", oval(0, 6, 12), core),
  ];
}

export const ROCK_KINDS = 3;
/** One of a few rocks, turned to `angle`; `r` is its size in the game. */
export function rockParts(r: number, kind: number, molten: boolean, angle: number): Part[] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const turn = ([x, y]: Point): Point => [x * cos - y * sin, x * sin + y * cos];
  const seed = kind * 31 + 5;
  const n = 11;
  const edge = Array.from({ length: n }, (_, i): Point => {
    const k = r * (0.8 + rnd(seed + i) * 0.27);
    return turn([Math.cos((i / n) * TAU) * k, Math.sin((i / n) * TAU) * k]);
  });
  const [color, shade, light] = molten ? ["#7a4a3e", "#2a161a", "#c08068"] : [["#8c86ae", "#322d4c", "#cfcaea"], ["#8a8fae", "#2e3350", "#ccd4ee"], ["#9a86a4", "#3b2b48", "#dccbe4"]][kind];
  const parts = [part("plate", edge, color, shade, light)];
  const holes = r < 14 ? 1 : 3;
  for (let i = 0; i < holes; i += 1) {
    const a = (i / 3) * TAU + rnd(seed + 40 + i) * 1.4;
    const d = r * (holes === 1 ? 0.25 : 0.38 + rnd(seed + 50 + i) * 0.14);
    const size = r * (0.17 + rnd(seed + 60 + i) * 0.13);
    const [x, y] = turn([Math.cos(a) * d, Math.sin(a) * d]);
    parts.push(molten ? part("lamp", oval(x, y, size, size, 14), "#ff8a2c", "#c8380e", "#ffe08a") : part("mark", oval(x, y, size, size * 0.92, 14), mix(color, shade, 0.7), shade, mix(color, shade, 0.4)));
  }
  if (molten && r > 14) for (const a of [0.4, 2.5, 4.4]) parts.push(part("seam", [[0.12, 0.05], [0.4, -0.1], [0.62, 0.12], [0.84, 0]].map(([d, o]) => turn([Math.cos(a + o) * d * r, Math.sin(a + o) * d * r])), "#ff9a3c"));
  return parts;
}

/** The big landmarks of some sectors, in field coordinates (480 by 640). */
export const GIANT = { x: 0.85, y: 0.5, r: 0.42 };
export function giantParts(r: number): Part[] {
  const bands = ["#a85a2a", "#d08a4a", "#8a3a1a", "#e8b070", "#b06a3a", "#7a3018"];
  const parts = [part("plate", oval(0, 0, r), "#b06a3a", "#2e100a", "#ffd9a0")];
  for (let i = 0; i < 11; i += 1) {
    const [top, bottom] = [-r + (i * r * 2) / 11, -r + ((i + 1) * r * 2) / 11];
    const row = (y0: number, seed: number) => Array.from({ length: 25 }, (_, k): Point => {
      const y = Math.max(-r * 0.995, Math.min(r * 0.995, y0 + Math.sin(k * 0.7 + seed * 2.3) * r * 0.022));
      return [((k / 24) * 2 - 1) * Math.sqrt(r * r - y * y), y];
    });
    parts.push(part("mark", [...row(top, i), ...row(bottom, i + 1).reverse()], bands[i % 6]));
  }
  parts.push(part("mark", oval(-r * 0.3, r * 0.25, r * 0.18, r * 0.09), "#d8491f"), part("mark", oval(-r * 0.3, r * 0.25, r * 0.1, r * 0.045), "#f0905a"));
  return parts;
}
export const SUNS = [
  { x: 0.25, y: 0.3, r: 30, color: "#ffb070" },
  { x: 0.75, y: 0.62, r: 21, color: "#9ad8ff" },
];
/** Both arms of the spiral galaxy around its heart: position, distance (0 to 1) and place across the arm. */
export function spiral(count: number) {
  return Array.from({ length: count * 2 }, (_, n) => {
    const t = Math.floor(n / 2) / count;
    const a = (n % 2) * Math.PI + t * Math.PI * 3.2;
    const d = 8 + t * 128;
    const off = rnd(n + 7) - 0.5;
    return { x: Math.cos(a) * d + off * 26 * t, y: (Math.sin(a) * d + (rnd(n + 90) - 0.5) * 22 * t) * 0.5, t, a, seed: rnd(n + 400) };
  });
}
export const GALAXY = { x: 0.62, y: 0.45 };

/** Where a sector's clouds are: how thick at a place, which of its colors, and how clearly that color leads there. Repeats downwards. */
export function clouds(s: SectorLook, width: number, height: number) {
  const seed = s.tints[0].charCodeAt(1) + s.tints[1].charCodeAt(2) * 3;
  const puffs = Array.from({ length: 11 }, (_, i) => ({ x: rnd(seed + i * 3) * width, y: ((i + rnd(seed + i * 5)) / 11) * height, r: 60 + rnd(seed + i * 7) * 95, tint: i % s.tints.length }));
  return (x: number, y: number) => {
    let sum = 0;
    let best = 0;
    let other = 0;
    let tint = 0;
    const wobble = Math.sin(x / 31 + Math.sin((y / height) * TAU * 3) * 2) * 13 + Math.sin((y / height) * TAU * 9 + x / 17) * 8;
    for (const p of puffs) {
      let dy = Math.abs(y - p.y);
      dy = Math.min(dy, height - dy);
      const d = (Math.hypot(x - p.x + wobble, dy * 1.15) + wobble * 0.6) / p.r;
      const v = Math.exp(-d * d * 1.7);
      sum += v;
      if (v > best) {
        if (p.tint !== tint) other = best;
        [best, tint] = [v, p.tint];
      } else if (p.tint !== tint && v > other) other = v;
    }
    return { thick: Math.min(1, sum), tint: s.tints[tint], lead: Math.min(1, ((best - other) / (best + other + 0.001)) * 3) };
  };
}
