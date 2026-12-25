"use client";

import { cloneElement, useLayoutEffect, useRef, type ReactElement, type ReactNode, type RefObject } from "react";

/**
 * Art styles for scenery that is SVG (The Descent, The Ascent). A pen redraws every shape of a picture in its own
 * technique, on a canvas, once; the finished sheets stand in for the shapes inside the same <svg>. So the picture
 * keeps its place, its layers and its moving parts (each animated group gets a sheet of its own and keeps its class),
 * and scrolling only ever moves finished pictures: no live filters. The shapes stay the single source: whatever
 * cosmetic is equipped is read with its real colours and goes through the same pen.
 */

export type Rgb = [number, number, number];
export type Poly = { p: number[]; closed: boolean };
export type Ctx = CanvasRenderingContext2D;
/** One shape in sheet pixels. `u` in Env is one CSS pixel. */
export type Shape = {
  polys: Poly[];
  fill: Rgb | null;
  /** The fill's far end when it is a gradient. */
  fill2: Rgb | null;
  fillAlpha: number;
  stroke: Rgb | null;
  strokeAlpha: number;
  width: number;
  round: boolean;
  /** Seams of a brick, plank or tile pattern inside the shape. */
  seams: Poly[] | null;
  seam: Rgb;
  /** Blurred in the original: smoke, glow, mist. */
  soft: number;
  box: [number, number, number, number];
  /** Its shorter side, how much of its box it fills, and a steady random seed. */
  size: number;
  seed: number;
  text?: { value: string; x: number; y: number; px: number; anchor: CanvasTextAlign };
};
export type Env = { u: number; w: number; h: number; zone: number; prop: boolean; first: boolean };
export type Pen = {
  id: string;
  /** Pixel styles: the size of one pixel, in CSS pixels (props are finer). */
  cell?: number;
  /** Room around each sheet for edges and shadows, in CSS pixels. */
  pad?: number;
  /** Lines at least this wide (CSS pixels) are drawn as bodies with an outline, not as strokes. */
  body?: number;
  fill(c: Ctx, s: Shape, e: Env): void;
  line(c: Ctx, s: Shape, e: Env): void;
  text?(s: Shape, e: Env): Rgb;
  finish?(c: Ctx, e: Env): void;
};

/* ------------------------------------------------------------------------------------------------- Small tools */

export const rnd = (n: number) => {
  let x = Math.imul(n ^ 0x9e3779b1, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise from -1 to 1. */
export const wave = (t: number, seed: number) => {
  const i = Math.floor(t);
  const f = t - i;
  const s = f * f * (3 - 2 * f);
  return (rnd(i * 7919 + seed) * (1 - s) + rnd((i + 1) * 7919 + seed) * s) * 2 - 1;
};
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lum = (c: Rgb) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = (c: Rgb, a = 1) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${a.toFixed(3)})`;
export const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
export const sat = (c: Rgb) => {
  const top = Math.max(...c);
  return top ? (top - Math.min(...c)) / top : 0;
};
/** The same hue at another strength and lightness (both 0 to 1, HSL). */
export function tone(c: Rgb, s: (s: number) => number, l: (l: number) => number): Rgb {
  const [r, g, b] = c.map((v) => v / 255);
  const top = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const d = top - low;
  const light = (top + low) / 2;
  const strong = d ? d / (1 - Math.abs(2 * light - 1)) : 0;
  const hue = !d ? 0 : top === r ? ((g - b) / d + 6) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const S = clamp(s(strong));
  const L = clamp(l(light));
  const k = (1 - Math.abs(2 * L - 1)) * S;
  const x = k * (1 - Math.abs((hue % 2) - 1));
  const m = L - k / 2;
  const [R, G, B] = hue < 1 ? [k, x, 0] : hue < 2 ? [x, k, 0] : hue < 3 ? [0, k, x] : hue < 4 ? [0, x, k] : hue < 5 ? [x, 0, k] : [k, 0, x];
  return [(R + m) * 255, (G + m) * 255, (B + m) * 255];
}

export function sheet(w: number, h: number): Ctx {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return canvas.getContext("2d")!;
}
const tiles = new Map<string, HTMLCanvasElement>();
/** A repeating texture, painted once per key. */
export function tile(key: string, size: number, paint: (c: Ctx, size: number) => void) {
  let made = tiles.get(key);
  if (!made) {
    const c = sheet(size, size);
    paint(c, size);
    made = c.canvas;
    if (tiles.size > 40) tiles.delete(tiles.keys().next().value!);
    tiles.set(key, made);
  }
  return made;
}
/** Tiling grain: every pixel's alpha comes from `at` (0 to 1, seamless when built from `cloudy`). */
export function grain(key: string, size: number, color: Rgb, at: (x: number, y: number) => number) {
  return tile(key, size, (c) => {
    const data = c.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        data.data[i] = color[0];
        data.data[i + 1] = color[1];
        data.data[i + 2] = color[2];
        data.data[i + 3] = clamp(at(x, y)) * 255;
      }
    c.putImageData(data, 0, 0);
  });
}
/** Seamless 2D noise, 0 to 1, repeating every `n` cells (`m` cells down). */
export function cloudy(x: number, y: number, n: number, seed: number, m = n) {
  const at = (i: number, j: number) => rnd((((i % n) + n) % n) * 374761 + (((j % m) + m) % m) * 668265 + seed);
  const i = Math.floor(x);
  const j = Math.floor(y);
  const f = x - i;
  const g = y - j;
  const s = f * f * (3 - 2 * f);
  const t = g * g * (3 - 2 * g);
  return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
}

export function trace(polys: Poly[], dx = 0, dy = 0) {
  const path = new Path2D();
  for (const { p, closed } of polys) {
    if (p.length < 4) continue;
    path.moveTo(p[0] + dx, p[1] + dy);
    for (let i = 2; i < p.length; i += 2) path.lineTo(p[i] + dx, p[i + 1] + dy);
    if (closed) path.closePath();
  }
  return path;
}
/** Points every `step` along a line, so a hand can tremble between the corners. */
export function resample(poly: Poly, step: number): number[] {
  const { p, closed } = poly;
  const out: number[] = [p[0], p[1]];
  const n = p.length;
  for (let i = 2; i < n + (closed ? 2 : 0); i += 2) {
    const ax = p[i - 2];
    const ay = p[i - 1];
    const bx = p[i % n];
    const by = p[(i + 1) % n];
    const parts = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= parts; k++) out.push(ax + ((bx - ax) * k) / parts, ay + ((by - ay) * k) / parts);
  }
  return out;
}
/** The outline of a stroke whose width changes along the way. */
export function ribbon(p: number[], width: (t: number, s: number) => number, sway?: (s: number) => number, caps = false): Poly {
  const n = p.length / 2;
  const left: number[] = [];
  const right: number[] = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 2;
    const b = Math.min(n - 1, i + 1) * 2;
    let dx = p[b] - p[a];
    let dy = p[b + 1] - p[a + 1];
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    if (i) run += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
    const w = width(n > 1 ? i / (n - 1) : 0, run) / 2;
    const o = sway ? sway(run) : 0;
    const x = p[i * 2] - dy * o;
    const y = p[i * 2 + 1] + dx * o;
    if (caps && i === 0) for (let k = 1; k < 5; k++) right.push(x - dy * w * Math.cos((k / 5) * Math.PI) - dx * w * Math.sin((k / 5) * Math.PI), y + dx * w * Math.cos((k / 5) * Math.PI) - dy * w * Math.sin((k / 5) * Math.PI));
    left.push(x - dy * w, y + dx * w);
    right.push(x + dy * w, y - dx * w);
    if (caps && i === n - 1) for (let k = 1; k < 5; k++) left.push(x - dy * w * Math.cos((k / 5) * Math.PI) + dx * w * Math.sin((k / 5) * Math.PI), y + dx * w * Math.cos((k / 5) * Math.PI) + dy * w * Math.sin((k / 5) * Math.PI));
  }
  const back: number[] = [];
  for (let i = right.length - 2; i >= 0; i -= 2) back.push(right[i], right[i + 1]);
  return { p: left.concat(back), closed: true };
}
/** A hand-drawn line: it trembles a little and presses harder in places. */
export function handLine(c: Ctx, polys: Poly[], w: number, color: string, seed: number, shake = 0.5, press = 0.45, taper = true) {
  c.fillStyle = color;
  const step = Math.max(3, w * 1.6);
  polys.forEach((poly, k) => {
    if (poly.p.length < 4) return;
    const s = seed + k * 31;
    const p = resample(poly, step);
    const path = trace([
      ribbon(
        p,
        (t, run) => Math.max(w * 0.35, w * (1 + press * wave(run / (w * 14 + 10), s)) * (taper && !poly.closed ? clamp(Math.min(t, 1 - t) * 7 + 0.4) : 1)),
        (run) => shake * w * wave(run / (w * 9 + 8), s + 99),
      ),
    ]);
    c.fill(path);
  });
}
/** Parallel lines across the current clip. */
export function hatch(c: Ctx, box: Shape["box"], angle: number, gap: number, w: number, color: string, seed: number, broken = 0) {
  const [x0, y0, x1, y1] = box;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const r = Math.hypot(x1 - x0, y1 - y0) / 2 + 2;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = "round";
  c.beginPath();
  // Lines start from a fixed origin, so neighbouring shapes share one ruling.
  const off = ((-cx * dy + cy * dx) % gap) + gap;
  for (let o = -r - (off % gap); o < r; o += gap) {
    const j = wave(o * 0.7, seed) * gap * 0.22;
    const ax = cx - dy * (o + j) - dx * r;
    const ay = cy + dx * (o + j) - dy * r;
    if (!broken) {
      c.moveTo(ax, ay);
      c.lineTo(ax + dx * r * 2, ay + dy * r * 2);
    } else
      for (let t = -rnd(seed + o * 13) * broken; t < r * 2; ) {
        const len = broken * (0.6 + rnd(seed + t * 3 + o) * 0.9);
        c.moveTo(ax + dx * Math.max(0, t), ay + dy * Math.max(0, t));
        c.lineTo(ax + dx * (t + len), ay + dy * (t + len));
        t += len + broken * 0.16;
      }
  }
  c.stroke();
}

/* ------------------------------------------------------------------------------------------------ Reading shapes */

type Mat = [number, number, number, number, number, number];
const ONE: Mat = [1, 0, 0, 1, 0, 0];
const times = (m: Mat, n: Mat): Mat => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
function ownMatrix(el: SVGElement, attribute: "transform" | "patternTransform" = "transform"): Mat {
  const list = (el as SVGGraphicsElement)[attribute as "transform"]?.baseVal;
  let m = ONE;
  if (list) for (let i = 0; i < list.numberOfItems; i++) {
    const t = list.getItem(i).matrix;
    m = times(m, [t.a, t.b, t.c, t.d, t.e, t.f]);
  }
  return m;
}

/** Any path as straight pieces, already moved by `m`. */
function flatten(d: string, m: Mat): Poly[] {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) ?? [];
  const polys: Poly[] = [];
  let at = 0;
  let cmd = "";
  let x = 0, y = 0, sx = 0, sy = 0, hx = 0, hy = 0, last = "";
  let cur: number[] = [];
  const scale = Math.hypot(m[0], m[1]);
  const put = (px: number, py: number) => cur.push(m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]);
  const num = () => Number(tokens[at++]);
  const end = (closed: boolean) => {
    if (cur.length >= 4) polys.push({ p: cur, closed });
    cur = [];
  };
  const cubic = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    const long = (Math.hypot(x1 - x, y1 - y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2)) * scale;
    const n = clamp(Math.ceil(long / 5), 4, 60);
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const s = 1 - t;
      put(s * s * s * x + 3 * s * s * t * x1 + 3 * s * t * t * x2 + t * t * t * x3, s * s * s * y + 3 * s * s * t * y1 + 3 * s * t * t * y2 + t * t * t * y3);
    }
    x = x3;
    y = y3;
  };
  while (at < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[at])) cmd = tokens[at++];
    const rel = cmd === cmd.toLowerCase();
    const c = cmd.toUpperCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    if (c === "Z") {
      end(true);
      x = sx;
      y = sy;
      last = c;
      continue;
    }
    if (c !== "M" && !cur.length) put(x, y);
    if (c === "M") {
      end(false);
      x = ox + num();
      y = oy + num();
      sx = x;
      sy = y;
      put(x, y);
      cmd = rel ? "l" : "L";
    } else if (c === "L") {
      x = ox + num();
      y = oy + num();
      put(x, y);
    } else if (c === "H") put((x = ox + num()), y);
    else if (c === "V") put(x, (y = oy + num()));
    else if (c === "C" || c === "S") {
      const x1 = c === "C" ? ox + num() : last === "C" ? 2 * x - hx : x;
      const y1 = c === "C" ? oy + num() : last === "C" ? 2 * y - hy : y;
      hx = ox + num();
      hy = oy + num();
      cubic(x1, y1, hx, hy, ox + num(), oy + num());
    } else if (c === "Q" || c === "T") {
      hx = c === "Q" ? ox + num() : last === "Q" ? 2 * x - hx : x;
      hy = c === "Q" ? oy + num() : last === "Q" ? 2 * y - hy : y;
      const ex = ox + num();
      const ey = oy + num();
      cubic(x + ((hx - x) * 2) / 3, y + ((hy - y) * 2) / 3, ex + ((hx - ex) * 2) / 3, ey + ((hy - ey) * 2) / 3, ex, ey);
    } else if (c === "A") {
      let rx = Math.abs(num());
      let ry = Math.abs(num());
      const phi = (num() * Math.PI) / 180;
      const large = num();
      const sweep = num();
      const ex = ox + num();
      const ey = oy + num();
      const cos = Math.cos(phi);
      const sin = Math.sin(phi);
      const px = (cos * (x - ex) + sin * (y - ey)) / 2;
      const py = (-sin * (x - ex) + cos * (y - ey)) / 2;
      const grow = Math.sqrt(Math.max(1, (px * px) / (rx * rx) + (py * py) / (ry * ry)));
      rx *= grow;
      ry *= grow;
      const q = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px) / (rx * rx * py * py + ry * ry * px * px || 1)));
      const cx = (q * rx * py) / ry;
      const cy = (-q * ry * px) / rx;
      const mx = cos * cx - sin * cy + (x + ex) / 2;
      const my = sin * cx + cos * cy + (y + ey) / 2;
      const a0 = Math.atan2((py - cy) / ry, (px - cx) / rx);
      let da = Math.atan2((-py - cy) / ry, (-px - cx) / rx) - a0;
      if (sweep && da < 0) da += Math.PI * 2;
      if (!sweep && da > 0) da -= Math.PI * 2;
      const n = clamp(Math.ceil((Math.abs(da) * Math.max(rx, ry) * scale) / 5), 6, 80);
      for (let k = 1; k <= n; k++) {
        const a = a0 + (da * k) / n;
        put(mx + rx * Math.cos(a) * cos - ry * Math.sin(a) * sin, my + rx * Math.cos(a) * sin + ry * Math.sin(a) * cos);
      }
      x = ex;
      y = ey;
    } else at++;
    last = c === "S" ? "C" : c === "T" ? "Q" : c;
  }
  end(false);
  return polys;
}

const attr = (el: Element, name: string, or = 0) => {
  const v = parseFloat(el.getAttribute(name) ?? "");
  return Number.isFinite(v) ? v : or;
};
function pathOf(el: Element): string {
  switch (el.tagName) {
    case "path":
      return el.getAttribute("d") ?? "";
    case "polygon":
    case "polyline":
      return `M${el.getAttribute("points") ?? ""}${el.tagName === "polygon" ? "Z" : ""}`;
    case "line":
      return `M${attr(el, "x1")} ${attr(el, "y1")} L${attr(el, "x2")} ${attr(el, "y2")}`;
    case "rect": {
      const x = attr(el, "x"), y = attr(el, "y"), w = attr(el, "width"), h = attr(el, "height");
      if (!w || !h) return "";
      const r = Math.min(attr(el, "rx", attr(el, "ry")), w / 2, h / 2);
      return r ? `M${x + r} ${y} H${x + w - r} A${r} ${r} 0 0 1 ${x + w} ${y + r} V${y + h - r} A${r} ${r} 0 0 1 ${x + w - r} ${y + h} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + h - r} V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z` : `M${x} ${y} H${x + w} V${y + h} H${x} Z`;
    }
    case "circle":
    case "ellipse": {
      const cx = attr(el, "cx"), cy = attr(el, "cy"), rx = attr(el, "rx", attr(el, "r", attr(el, "ry"))), ry = attr(el, "ry", attr(el, "r", rx));
      return rx && ry ? `M${cx + rx} ${cy} A${rx} ${ry} 0 0 1 ${cx - rx} ${cy} A${rx} ${ry} 0 0 1 ${cx + rx} ${cy} Z` : "";
    }
    default:
      return "";
  }
}

let probe: Ctx | null = null;
const seen = new Map<string, [Rgb, number]>();
/** Any CSS colour as red, green, blue and alpha. */
function colorOf(value: string): [Rgb, number] {
  let c = seen.get(value);
  if (c) return c;
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  probe.canvas.width = probe.canvas.height = 1;
  probe.fillStyle = "#000";
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  c = [[r, g, b], a / 255];
  if (seen.size > 600) seen.clear();
  seen.set(value, c);
  return c;
}

/** Cuts a line into the dashes of its pattern. */
function dashed(polys: Poly[], pattern: number[]): Poly[] {
  if (pattern.length % 2) pattern = pattern.concat(pattern);
  if (pattern.reduce((a, b) => a + b, 0) < 1) return polys;
  const out: Poly[] = [];
  for (const poly of polys) {
    const p = poly.closed ? poly.p.concat(poly.p.slice(0, 2)) : poly.p;
    let k = 0;
    let left = pattern[0];
    let cur = [p[0], p[1]];
    for (let i = 2; i < p.length; i += 2) {
      let ax = p[i - 2], ay = p[i - 1];
      const bx = p[i], by = p[i + 1];
      let d = Math.hypot(bx - ax, by - ay);
      while (d > left) {
        const t = left / d;
        ax += (bx - ax) * t;
        ay += (by - ay) * t;
        d -= left;
        if (k % 2 === 0) out.push({ p: cur.concat(ax, ay), closed: false });
        cur = [ax, ay];
        k = (k + 1) % pattern.length;
        left = Math.max(0.05, pattern[k]);
        if (out.length > 4000) return out;
      }
      left -= d;
      if (k % 2 === 0) cur.push(bx, by);
    }
    if (k % 2 === 0 && cur.length >= 4) out.push({ p: cur, closed: false });
  }
  return out;
}
const lengthOf = (polys: Poly[]) => {
  let sum = 0;
  for (const { p, closed } of polys) {
    for (let i = 2; i < p.length; i += 2) sum += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (closed) sum += Math.hypot(p[0] - p[p.length - 2], p[1] - p[p.length - 1]);
  }
  return sum;
};
function boxOf(polys: Poly[], pad = 0): Shape["box"] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const { p } of polys)
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]);
      x1 = Math.max(x1, p[i]);
      y0 = Math.min(y0, p[i + 1]);
      y1 = Math.max(y1, p[i + 1]);
    }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}

const SHAPES = new Set(["path", "rect", "circle", "ellipse", "polygon", "polyline", "line", "text"]);
const SVG = "http://www.w3.org/2000/svg";

export type DrawOptions = {
  /** Which part of the climb or dive it belongs to: some pens change palette on the way. */
  zone?: number;
  /** A cosmetic (lantern, marker, climber, leaf …): keeps more of its own colours. */
  prop?: boolean;
  /** Shapes that stay live because their colour follows the game. */
  live?: string;
};

class Baker {
  root: SVGSVGElement;
  urls: string[] = [];
  sheets: { image: SVGImageElement; canvas: HTMLCanvasElement }[] = [];
  private items: Shape[] = [];
  private count = 1;
  private first = true;
  /** Sheet pixels per user unit. */
  private k: number;
  private u: number;
  constructor(private out: SVGGElement, private pen: Pen, private o: DrawOptions, unit: number, private dpr: number) {
    this.root = out.ownerSVGElement!;
    const cell = pen.cell ? (o.prop ? pen.cell * 0.6 : pen.cell) : 0;
    this.u = cell ? 1 / cell : dpr;
    this.k = unit * this.u;
  }

  private paint(el: SVGElement, value: string): { a: Rgb; b: Rgb | null; alpha: number; pattern?: SVGPatternElement } | null {
    if (value === "none") return null;
    const ref = value.match(/^url\("?#([^")]+)"?\)/);
    if (!ref) {
      const [a, alpha] = colorOf(value);
      return alpha ? { a, b: null, alpha } : null;
    }
    const def = this.root.querySelector(`#${CSS.escape(ref[1])}`) ?? document.getElementById(ref[1]);
    if (!def) return null;
    if (def.tagName === "pattern") {
      const base = def.querySelector("rect");
      return base ? { a: colorOf(getComputedStyle(base).fill)[0], b: null, alpha: 1, pattern: def as SVGPatternElement } : null;
    }
    const stops = [...def.querySelectorAll("stop")].map((stop) => {
      const cs = getComputedStyle(stop);
      const [c, a] = colorOf(cs.stopColor);
      return { c, a: a * Number(cs.stopOpacity) };
    });
    if (!stops.length) return null;
    const last = stops[stops.length - 1];
    return { a: stops[0].c, b: last.c, alpha: Math.max(stops[0].a, last.a) * (last.a < 0.05 ? 0.6 : 1) };
  }

  private seamsOf(pattern: SVGPatternElement, polys: Poly[], m: Mat): { polys: Poly[]; color: Rgb } | null {
    const line = pattern.querySelector("path");
    if (!line) return null;
    const w = attr(pattern, "width", 10), h = attr(pattern, "height", 10);
    const [x0, y0, x1, y1] = boxOf(polys);
    const d = line.getAttribute("d") ?? "";
    const out: Poly[] = [];
    // The pattern repeats in the shape's own units (nothing patterned is ever turned).
    const u0 = Math.floor((x0 - m[4]) / m[0] / w), u1 = Math.ceil((x1 - m[4]) / m[0] / w), v0 = Math.floor((y0 - m[5]) / m[3] / h), v1 = Math.ceil((y1 - m[5]) / m[3] / h);
    if ((u1 - u0) * (v1 - v0) > 6000) return null;
    for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) out.push(...flatten(d, times(m, [1, 0, 0, 1, u * w, v * h])));
    return { polys: out, color: colorOf(getComputedStyle(line).stroke)[0] };
  }

  private add(el: SVGElement, cs: CSSStyleDeclaration, m: Mat, alpha: number) {
    const seed = this.count++ * 97;
    const fill = this.paint(el, cs.fill);
    const stroke = this.paint(el, cs.stroke);
    const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
    const soft = parseFloat(cs.filter.match(/blur\(([\d.]+)/)?.[1] ?? "0") * this.u;
    const base = { fill2: null, seams: null, seam: [0, 0, 0] as Rgb, soft, seed, round: cs.strokeLinecap === "round" };
    if (el.tagName === "text") {
      const px = parseFloat(cs.fontSize) * scale;
      const x = attr(el, "x"), y = attr(el, "y");
      const at = { value: el.textContent ?? "", x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5], px, anchor: (cs.textAnchor === "middle" ? "center" : cs.textAnchor === "end" ? "right" : "left") as CanvasTextAlign };
      if (fill) this.items.push({ ...base, polys: [], fill: fill.a, fillAlpha: fill.alpha * alpha, stroke: null, strokeAlpha: 0, width: 0, box: [at.x - px * 3, at.y - px, at.x + px * 3, at.y + px * 0.4], size: px, text: at });
      return;
    }
    const polys = flatten(pathOf(el), m);
    if (!polys.length) return;
    const width = parseFloat(cs.strokeWidth) * scale;
    const box = boxOf(polys);
    const shape: Shape = {
      ...base,
      polys,
      fill: fill?.a ?? null,
      fill2: fill?.b ?? null,
      fillAlpha: (fill?.alpha ?? 0) * Number(cs.fillOpacity) * alpha,
      stroke: null,
      strokeAlpha: 0,
      width: 0,
      box,
      size: Math.min(box[2] - box[0], box[3] - box[1]),
    };
    if (fill?.pattern) {
      const seams = this.seamsOf(fill.pattern, polys, m);
      if (seams) [shape.seams, shape.seam] = [seams.polys, seams.color];
    }
    let lines = polys;
    if (stroke && cs.strokeDasharray !== "none") {
      const long = el.hasAttribute("pathLength") ? lengthOf(polys) / attr(el, "pathLength", 1) : scale;
      const pattern = cs.strokeDasharray.split(/[ ,]+/).map((v) => parseFloat(v) * long);
      // The growing stem is one full dash.
      if (pattern[0] < lengthOf(polys) * 0.99) lines = dashed(polys, pattern);
    }
    const strokeAlpha = (stroke?.alpha ?? 0) * Number(cs.strokeOpacity) * alpha;
    const thick = stroke && width >= (this.pen.body ?? 4.5) * this.u;
    if (stroke && !thick && lines === polys && shape.fill) Object.assign(shape, { stroke: stroke.a, strokeAlpha, width });
    if (shape.fill && shape.fillAlpha > 0.01) this.items.push(shape);
    if (!stroke || strokeAlpha < 0.02 || shape.stroke) return;
    if (thick) {
      const caps = base.round;
      const bodies = lines.map((poly) => ribbon(poly.closed ? poly.p.concat(poly.p.slice(0, 2)) : poly.p, () => width, undefined, caps));
      const b = boxOf(bodies);
      this.items.push({ ...shape, polys: bodies, fill: stroke.a, fill2: stroke.b, fillAlpha: strokeAlpha, seams: null, box: b, size: Math.min(width, b[2] - b[0], b[3] - b[1]), seed: seed + 5 });
    } else this.items.push({ ...shape, polys: lines, fill: null, fillAlpha: 0, seams: null, stroke: stroke.a, strokeAlpha, width, box: boxOf(lines, width / 2) });
  }

  private flush(target: SVGGElement) {
    const items = this.items;
    if (!items.length) return;
    this.items = [];
    const { pen, u, k } = this;
    const pad = Math.ceil((pen.pad ?? 5) * u) + 1;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { box, width } of items) {
      x0 = Math.min(x0, box[0] - width / 2);
      y0 = Math.min(y0, box[1] - width / 2);
      x1 = Math.max(x1, box[2] + width / 2);
      y1 = Math.max(y1, box[3] + width / 2);
    }
    x0 = Math.floor(x0 - pad);
    y0 = Math.floor(y0 - pad);
    const w = Math.ceil(x1 + pad - x0), h = Math.ceil(y1 + pad - y0);
    if (!(w > 0 && h > 0) || w > 8000 || h > 8000) return;
    const c = sheet(w, h);
    c.translate(-x0, -y0);
    const env: Env = { u, w, h, zone: this.o.zone ?? 0, prop: Boolean(this.o.prop), first: this.first };
    this.first = false;
    for (const s of items) {
      c.save();
      if (s.text) {
        c.font = `700 ${s.text.px}px Georgia, serif`;
        c.textAlign = s.text.anchor;
        c.fillStyle = css(pen.text ? pen.text(s, env) : s.fill!, s.fillAlpha);
        c.fillText(s.text.value, s.text.x, s.text.y);
      } else {
        c.lineJoin = "round";
        c.lineCap = s.round ? "round" : "butt";
        if (s.fill) pen.fill(c, s, env);
        if (s.stroke) {
          c.restore();
          c.save();
          c.lineJoin = "round";
          c.lineCap = s.round ? "round" : "butt";
          pen.line(c, s, env);
        }
      }
      c.restore();
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    pen.finish?.(c, env);
    const image = document.createElementNS(SVG, "image");
    for (const [name, value] of Object.entries({ x: x0 / k, y: y0 / k, width: w / k, height: h / k })) image.setAttribute(name, value.toFixed(3));
    image.setAttribute("preserveAspectRatio", "none");
    if (pen.cell) image.style.imageRendering = "pixelated";
    target.append(image);
    this.sheets.push({ image, canvas: c.canvas });
  }

  walk(parent: Element, m: Mat, alpha: number, target: SVGGElement, whole: boolean) {
    for (const el of parent.children as unknown as SVGElement[]) {
      const group = el.tagName === "g";
      if (!group && !SHAPES.has(el.tagName)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (this.o.live && el.matches(this.o.live)) {
        this.flush(target);
        const holder = document.createElementNS(SVG, "g");
        holder.setAttribute("transform", `matrix(${m.map((v) => (v / this.k).toFixed(5)).join(" ")})`);
        holder.append(el.cloneNode(true));
        target.append(holder);
        continue;
      }
      const own = ownMatrix(el);
      if (!whole && (cs.animationName !== "none" || el.hasAttribute("data-whole"))) {
        // A moving part: its own group with the same class, so the same animation drives the redrawn picture.
        this.flush(target);
        const holder = document.createElementNS(SVG, "g");
        holder.setAttribute("transform", `matrix(${m.map((v) => (v / this.k).toFixed(5)).join(" ")})`);
        const g = document.createElementNS(SVG, "g");
        g.setAttribute("class", el.getAttribute("class") ?? "");
        g.setAttribute("style", el.getAttribute("style") ?? "");
        const t = el.getAttribute("transform");
        if (t) g.setAttribute("transform", t);
        if (el.hasAttribute("opacity")) g.setAttribute("opacity", el.getAttribute("opacity")!);
        g.style.filter = "none";
        holder.append(g);
        target.append(holder);
        const k: Mat = [this.k, 0, 0, this.k, 0, 0];
        if (group) this.walk(el, k, 1, g, el.hasAttribute("data-whole"));
        else this.add(el, cs, k, 1);
        this.flush(g);
        continue;
      }
      let at = times(m, own);
      const [tx, ty = 0] = cs.translate === "none" ? [0, 0] : cs.translate.split(" ").map(parseFloat);
      if (tx || ty) at = times([1, 0, 0, 1, tx * m[0], ty * m[3]], at);
      const a = alpha * Number(cs.opacity);
      if (a < 0.01) continue;
      if (group) this.walk(el, at, a, target, whole);
      else this.add(el, cs, at, a);
    }
  }

  run(source: Element) {
    this.walk(source, [this.k, 0, 0, this.k, 0, 0], 1, this.out, false);
    this.flush(this.out);
  }
}

/* ---------------------------------------------------------------------------------------------------- Drawing queue */

type Job = { at: SVGGElement; run: (now: boolean) => void };
const queue: Job[] = [];
let ticking = false;
const near = (el: SVGGElement) => {
  const box = el.ownerSVGElement?.getBoundingClientRect();
  if (!box) return Infinity;
  return box.bottom < 0 ? -box.bottom : box.top > window.innerHeight ? box.top - window.innerHeight : 0;
};
/** Pictures in view are drawn at once; the rest one by one while the page is idle, nearest first. */
function tick() {
  if (!queue.length) {
    ticking = false;
    return;
  }
  let best = 0;
  let gap = Infinity;
  queue.forEach((job, i) => {
    const d = near(job.at);
    if (d < gap) [best, gap] = [i, d];
  });
  queue.splice(best, 1)[0].run(false);
  later();
}
function later() {
  ticking = true;
  if ("requestIdleCallback" in window) window.requestIdleCallback(tick, { timeout: 400 });
  else setTimeout(tick, 30);
}

function draw(source: SVGGElement, out: SVGGElement, pen: Pen, o: DrawOptions, now: boolean): string[] {
  const m = (source.parentNode as SVGGElement).getScreenCTM();
  const unit = clamp(m ? Math.hypot(m.a, m.b) : 1, 0.05, 12);
  const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
  const next = document.createElementNS(SVG, "g");
  out.append(next);
  const baker = new Baker(next, pen, o, unit, dpr);
  baker.run(source);
  const urls: string[] = [];
  if (now) {
    for (const { image, canvas } of baker.sheets) image.setAttribute("href", canvas.toDataURL());
    while (out.firstChild !== next) out.firstChild!.remove();
  } else {
    let left = baker.sheets.length;
    for (const { image, canvas } of baker.sheets)
      canvas.toBlob((blob) => {
        if (blob && next.isConnected) {
          const url = URL.createObjectURL(blob);
          urls.push(url);
          image.setAttribute("href", url);
        }
        if (--left === 0) while (next.isConnected && out.firstChild !== next) out.firstChild!.remove();
      }, "image/webp", 0.92);
  }
  return urls;
}

/** Shapes redrawn by a pen, in place, inside any <svg>. A new `rev` draws them again. */
export function Drawn({ pen, rev, zone, prop, live, children }: DrawOptions & { pen?: Pen; rev?: string; children: ReactNode }) {
  const box = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const g = box.current;
    if (!pen || !g) return;
    const [source, out] = g.children as unknown as SVGGElement[];
    let urls: string[] = [];
    let size = 0;
    let fine = 0;
    let gone = false;
    const run = (now: boolean) => {
      if (gone) return;
      const m = g.getScreenCTM();
      size = m ? Math.hypot(m.a, m.b) : 1;
      const old = urls;
      urls = draw(source, out, pen, { zone, prop, live }, now);
      old.forEach((url) => URL.revokeObjectURL(url));
    };
    const ask = () => {
      const i = queue.findIndex((job) => job.at === g);
      if (i >= 0) queue.splice(i, 1);
      if (near(g) <= 0) run(true);
      else {
        queue.push({ at: g, run });
        if (!ticking) later();
      }
    };
    ask();
    // Drawn again only when the page changes its size for good.
    const resized = () => {
      window.clearTimeout(fine);
      fine = window.setTimeout(() => {
        const m = g.getScreenCTM();
        const s = m ? Math.hypot(m.a, m.b) : size;
        if (Math.abs(s / size - 1) > 0.15) ask();
      }, 250);
    };
    const watch = new ResizeObserver(resized);
    if (g.ownerSVGElement) watch.observe(g.ownerSVGElement);
    return () => {
      gone = true;
      watch.disconnect();
      window.clearTimeout(fine);
      const i = queue.findIndex((job) => job.at === g);
      if (i >= 0) queue.splice(i, 1);
      out.replaceChildren();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [pen, rev, zone, prop, live]);
  if (!pen) return children;
  return (
    <g ref={box}>
      <g style={{ display: "none" }}>{children}</g>
      <g />
    </g>
  );
}

/** A whole picture (an <svg> element, or a plain component that returns one) redrawn by a pen. */
export function drawn(art: ReactNode, pen: Pen | undefined, options: DrawOptions & { rev?: string } = {}): ReactNode {
  if (!pen || !art) return art;
  let el = art as ReactElement<{ children?: ReactNode }>;
  while (typeof el.type === "function") el = (el.type as (props: unknown) => ReactElement<{ children?: ReactNode }>)(el.props);
  return cloneElement(
    el,
    undefined,
    <Drawn pen={pen} {...options}>
      {el.props.children}
    </Drawn>,
  );
}

/** Paper, cloth and glass for the page around the pictures: painted once, handed to the stylesheet as variables. */
const sheets = new Map<string, string>();
export function useSheets(root: RefObject<HTMLElement | null>, id: string | undefined, paint: Record<string, () => HTMLCanvasElement> | undefined) {
  useLayoutEffect(() => {
    const el = root.current?.closest<HTMLElement>("[data-style]");
    if (!el || !id || !paint) return;
    const names = Object.keys(paint);
    for (const name of names) {
      const key = `${id}:${name}`;
      let url = sheets.get(key);
      if (!url) sheets.set(key, (url = `url(${paint[name]().toDataURL()})`));
      el.style.setProperty(name, url);
    }
    return () => names.forEach((name) => el.style.removeProperty(name));
  }, [root, id, paint]);
}
