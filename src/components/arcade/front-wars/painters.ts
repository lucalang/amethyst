"use client";

import { TEX, clamp01, groundAt, ink, ramp, textures, type LandJob, type LandPainter } from "../land-canvas";
import type { PatternDef, Rgb } from "./look";

/**
 * How the map is made in each art style, pixel by pixel at screen sharpness: stacked wooden layers, a carved woodcut
 * block, watercolour washes, phosphor vectors, cross stitches. The map style's colors, the owners' colors and your
 * pattern are only ever read here, so all of them stay recognisable in every technique.
 */

export type LandColors = { nations: readonly Rgb[]; pattern: PatternDef | null; world: { w: number; h: number } };

const MASK = TEX - 1;
const tex = (X: number, Y: number) => ((Y & MASK) << 8) | (X & MASK);

/** Your pattern at a pixel: a brightness change in [-1, 1], or 2 for its accent color. Rounded between its dots. */
function patternReader({ pattern, world }: LandColors) {
  if (!pattern) return null;
  const W = world.w * 2;
  const H = world.h * 2;
  const seen = new Int8Array(W * H).fill(-128);
  const dot = (x: number, y: number) => {
    const cx = x < 0 ? 0 : x >= W ? W - 1 : x;
    const cy = y < 0 ? 0 : y >= H ? H - 1 : y;
    const i = cy * W + cx;
    if (seen[i] === -128) seen[i] = Math.round(Math.max(-1, Math.min(2, pattern.at(cx, cy))) * 60);
    return seen[i] / 60;
  };
  return (X: number, Y: number, s: number) => {
    const u = ((X + 0.5) / s) * 2 - 0.5;
    const v = ((Y + 0.5) / s) * 2 - 0.5;
    if (s < 5) return dot(Math.round(u), Math.round(v));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = clamp01((u - i - 0.5) * 2 + 0.5);
    const b = clamp01((v - j - 0.5) * 2 + 0.5);
    const top = dot(i, j) * (1 - a) + dot(i + 1, j) * a;
    const bottom = dot(i, j + 1) * (1 - a) + dot(i + 1, j + 1) * a;
    return top * (1 - b) + bottom * b;
  };
}

/** Land of someone else close by? The coast is no border: only land you could lose has one. */
function bordersLand({ K, stride }: LandJob, o: number, d: number) {
  const k = K[o];
  const at = d * stride;
  const [a, b, c, e] = [K[o - d], K[o + d], K[o - at], K[o + at]];
  return (a >= 0 && a !== k) || (b >= 0 && b !== k) || (c >= 0 && c !== k) || (e >= 0 && e !== k);
}

/* ------------------------------------------------------------------------------------------------- Diorama */

/** Every height step is a sheet of painted wood glued on the one below, with a cut edge, a rim of light and a shadow. */
function diorama(colors: LandColors): LandPainter {
  const { streak, relief, cloud } = textures();
  const pattern = patternReader(colors);
  const step = (s: number, px: number) => Math.round(px * Math.min(7, Math.max(1.6, 1 + (s / px) * 0.42)));
  return {
    id: "diorama",
    margin: (s, px) => step(s, px) * 2 + 3,
    depth: (_, px) => px * 4.6,
    heights: true,
    paint(job) {
      const { x0, y0, w, h, m, stride, K, E, V, s, px, out, row } = job;
      const lift = step(s, px);
      const down = lift * stride;
      const half = (lift >> 1) * stride;
      const rim = Math.max(1, Math.round(px)) * (stride + 1);
      const far = Math.round(lift * 1.6) * (stride + 1);
      const mid = lift * (stride + 1);
      const near = Math.max(1, lift >> 1) * (stride + 1);
      const band = px * Math.min(4.5, Math.max(1.4, (s / px) * 0.55));
      const reach = Math.ceil(band) + 2;
      const level = (o: number) => (K[o] < 0 ? 0 : V[o] > 2.45 ? 3 : V[o] > 1.55 ? 2 : 1);
      for (let y = 0; y < h; y += 1) {
        let o = (y + m) * stride + m;
        let i = y * row * 4;
        const Y = y0 + y;
        for (let x = 0; x < w; x += 1, o += 1, i += 4) {
          const X = x0 + x;
          const t = tex(X, Y);
          const top = level(o);
          let r: number;
          let g: number;
          let b: number;
          const above = o - down;
          const wall = level(above) > top ? above : half && level(o - half) > top ? o - half : -1;
          if (wall >= 0) {
            // The cut edge of the sheet above: the owner's paint, darker, over plywood layers.
            const owner = K[wall];
            const c = owner > 0 ? colors.nations[owner] : null;
            const ply = ((Y / px) | 0) % 3 === 0 ? 0.42 : 0.54;
            [r, g, b] = c ? [c[0] * ply, c[1] * ply, c[2] * ply] : [176 * ply, 132 * ply, 88 * ply];
          } else {
            const owner = K[o];
            groundAt(job, X, Y);
            if (owner > 0) {
              const c = colors.nations[owner];
              r = c[0] * 0.86 + ink.r * 0.14;
              g = c[1] * 0.86 + ink.g * 0.14;
              b = c[2] * 0.86 + ink.b * 0.14;
              if (owner === 1 && pattern) {
                const p = pattern(X, Y, s);
                if (p > 1.2) {
                  const a = colors.pattern!.accent;
                  [r, g, b] = [r + (a[0] - r) * 0.85, g + (a[1] - g) * 0.85, b + (a[2] - b) * 0.85];
                } else if (p >= 0) [r, g, b] = [r + (255 - r) * p * 0.5, g + (255 - g) * p * 0.5, b + (255 - b) * p * 0.5];
                else [r, g, b] = [r * (1 + p * 0.55), g * (1 + p * 0.55), b * (1 + p * 0.55)];
              }
              const d = E[o] * s;
              if (d < band && bordersLand(job, o, reach)) {
                const light = owner === 1 ? 0.8 : 0.36;
                [r, g, b] = [c[0] + (255 - c[0]) * light, c[1] + (255 - c[1]) * light, c[2] + (255 - c[2]) * light];
                // The saw line between two pieces.
                if (d < px * 0.7) [r, g, b] = [r * 0.38, g * 0.36, b * 0.36];
              }
            } else [r, g, b] = [ink.r, ink.g, ink.b];
            let k: number;
            if (top) {
              // Brushed paint on wood grain, each higher sheet a touch lighter.
              k = 0.9 + top * 0.045 + (streak[t] - 0.5) * 0.2 + relief[t] * 0.22;
              if (level(o - rim) < top) k += 0.34;
              else if (level(o + rim) < top) k -= 0.12;
            } else {
              // Poured resin: smooth, with long slow glints.
              const glint = Math.abs(cloud[t] - 0.52);
              k = 0.94 + (cloud[t] - 0.5) * 0.2 + (glint < 0.012 ? 0.3 : glint < 0.024 ? 0.12 : 0);
            }
            let shade = 0;
            if (level(o - near) > top) shade += 0.2;
            if (level(o - mid) > top) shade += 0.15;
            if (level(o - far) > top) shade += 0.09;
            k *= 1 - shade;
            r *= k;
            g *= k;
            b *= k;
          }
          out[i] = r;
          out[i + 1] = g;
          out[i + 2] = b;
          out[i + 3] = 255;
        }
      }
    },
  };
}

/* ------------------------------------------------------------------------------------------------- Woodcut */

/** Flat blocks of color on rag paper under one black key block: tapering cuts along borders, engraved waves at sea. */
function woodcut(colors: LandColors): LandPainter {
  const { streak, cloud, grain } = textures();
  const pattern = patternReader(colors);
  /** How far the cuts run in from a border, in pixels: short on a whole-world view, a finger's breadth up close. */
  const reachOf = (s: number, px: number) => px * Math.min(16, 4.5 + (s / px) * 2);
  return {
    id: "woodcut",
    margin: () => 5,
    depth: reachOf,
    heights: true,
    coast: true,
    paint(job) {
      const { x0, y0, w, h, m, stride, K, E, V, C, s, px, out, row } = job;
      const period = px * Math.min(6, 3.6 + (s / px) * 0.22);
      const reach = reachOf(s, px);
      const line = 1.15 * px;
      // One cut: how much ink a groove pattern leaves at this phase for a given width (0 to 1), with a soft edge.
      const cut = (phase: number, width: number, size: number) => {
        const f = phase - Math.floor(phase);
        const d = Math.abs(f - 0.5) * 2;
        return clamp01(((width - d) * size) / 2 / 0.8 + 0.5) * (width > 0 ? 1 : 0);
      };
      for (let y = 0; y < h; y += 1) {
        let o = (y + m) * stride + m;
        let i = y * row * 4;
        const Y = y0 + y;
        for (let x = 0; x < w; x += 1, o += 1, i += 4) {
          const X = x0 + x;
          const t = tex(X, Y);
          const owner = K[o];
          const wobble = (cloud[t] - 0.5) * 16 * px;
          const d = E[o] * s;
          let r: number;
          let g: number;
          let b: number;
          let black = 0;
          // Where the block's grain didn't take the ink, paper shows through.
          const bare = ramp(streak[t], 0.66, 0.82) * 0.34;
          if (owner < 0) {
            groundAt(job, X, Y);
            const tone = 0.68;
            r = ink.r * tone + 214 * (1 - tone);
            g = ink.g * tone + 212 * (1 - tone);
            b = ink.b * tone + 192 * (1 - tone);
            const off = Math.max(0, (C[o] - 0.5) * s);
            const gap = period * 1.7;
            // (Coast distances are only known up to 24 tiles.)
            const rings = Math.min(gap * 4, 22 * s);
            if (off < rings) black = cut(off / gap, 0.44 * (1 - off / (rings * 1.1)), gap);
            else {
              const wave = Y + Math.sin(X / (9 * px) + Math.floor(Y / gap / 2)) * 1.8 * px;
              black = cut(wave / (gap * 1.25), 0.3 * ramp(streak[t], 0.36, 0.62), gap * 1.25);
            }
            if (d < 1.5 * px) black = 1;
            [r, g, b] = [r + (240 - r) * bare, g + (228 - g) * bare, b + (200 - b) * bare];
          } else {
            const height = V[o];
            if (owner === 0) {
              groundAt(job, X, Y);
              r = ink.r * 0.68 + 240 * 0.32;
              g = ink.g * 0.68 + 226 * 0.32;
              b = ink.b * 0.68 + 196 * 0.32;
              if (height > 2.4) black = cut((X - Y * 0.8 + wobble) / period, 0.5, period * 0.75);
              else if (height > 1.6) black = cut((X - Y * 0.8 + wobble) / (period * 1.6), 0.24, period);
              else black = cut((Y + wobble) / (period * 2.4), 0.16 * ramp(streak[t], 0.5, 0.7), period * 2.4);
              if (d < line * 0.8) black = 1;
            } else {
              const c = colors.nations[owner];
              r = c[0] * 0.88 + 240 * 0.12;
              g = c[1] * 0.88 + 226 * 0.12;
              b = c[2] * 0.88 + 196 * 0.12;
              if (owner === 1 && pattern && d > 3.2 * px) {
                const p = pattern(X, Y, s);
                if (p > 1.2) {
                  const a = colors.pattern!.accent;
                  [r, g, b] = [r + (a[0] - r) * 0.85, g + (a[1] - g) * 0.85, b + (a[2] - b) * 0.85];
                } else if (p >= 0) {
                  const q = p > 0.22 ? 0.55 : p * 0.6;
                  [r, g, b] = [r + (246 - r) * q, g + (234 - g) * q, b + (206 - b) * q];
                } else {
                  const q = 1 + (p < -0.18 ? -0.4 : p * 0.8);
                  [r, g, b] = [r * q, g * q, b * q];
                }
              }
              const border = d < reach && bordersLand(job, o, Math.min(m, Math.ceil(line + 2)));
              // Cuts run in from the edge and taper off: wide against the line, gone a finger's breadth inside.
              const taper = 1 - d / reach;
              if (taper > 0) black = cut((X + Y + wobble) / period, 0.66 * taper, period * 0.7) * 0.86;
              if (height > 2.4) black = Math.max(black, cut((X - Y * 0.8 + wobble) / (period * 1.3), 0.26, period) * 0.7);
              if (owner === 1 && d < 3.1 * px && d >= line * 0.8) {
                // Your border keeps a clean strip of bare paper.
                if (border || E[o] < 1) {
                  black = 0;
                  [r, g, b] = [252, 243, 218];
                }
              } else if (d < line) black = 1;
            }
            [r, g, b] = [r + (242 - r) * bare, g + (230 - g) * bare, b + (204 - b) * bare];
          }
          const press = 0.95 + grain[t] * 0.08;
          // The black block prints a little thin in places too.
          const a = black * (0.93 - ramp(streak[t], 0.74, 0.9) * 0.3);
          out[i] = (r + (30 - r) * a) * press;
          out[i + 1] = (g + (22 - g) * a) * press;
          out[i + 2] = (b + (17 - b) * a) * press;
          out[i + 3] = 255;
        }
      }
    },
  };
}

/* ------------------------------------------------------------------------------------------------- Watercolour */

/** Washes on rough paper: pigment runs to the edges and dries there, settles in the hollows, and blooms where wet met wet. */
function watercolour(colors: LandColors): LandPainter {
  const { cloud, tooth, relief, streak } = textures();
  const pattern = patternReader(colors);
  /** Pigment pools shrink with the zoom. */
  const pool = (s: number, px: number) => Math.min(1, 0.45 + (s / px) * 0.12);
  return {
    id: "watercolour",
    margin: (_, px) => Math.ceil(3 * px) + 2,
    depth: (s, px) => px * 9 * pool(s, px),
    heights: true,
    coast: true,
    paint(job) {
      const { x0, y0, w, h, m, stride, K, E, V, C, s, px, out, row } = job;
      const waver = Math.min(2.6 * px, s * 0.7) * 2;
      const fine = px > 1.4 ? 1 : 0;
      const shore = Math.min(26 * px, 8 * px + s * 3);
      const dry = 2.4 * px * pool(s, px);
      for (let y = 0; y < h; y += 1) {
        const line = (y + m) * stride + m;
        let i = y * row * 4;
        const Y = y0 + y;
        for (let x = 0; x < w; x += 1, i += 4) {
          const X = x0 + x;
          const t = tex(X, Y);
          const t2 = tex(X + 97, Y + 151);
          // A brush never follows the line exactly.
          const o = line + x + Math.round((tooth[tex(X >> 2, Y >> 2)] - 0.5) * waver) + Math.round((tooth[tex((X >> 2) + 80, (Y >> 2) + 33)] - 0.5) * waver) * stride;
          const owner = K[o];
          const d = E[o] * s;
          // Two sizes of cloud, so the blooms never line up in rows.
          const bloom = cloud[tex((X >> fine) + 97, (Y >> fine) + 151)] * 0.62 + cloud[tex((X >> (fine + 1)) + 31, (Y >> (fine + 1)) + 77)] * 0.38;
          let r: number;
          let g: number;
          let b: number;
          let wet = 0.78 + (bloom - 0.5) * 0.62 + (tooth[t] - 0.5) * 0.34;
          // Backruns: a hard ragged line where a wet patch pushed the pigment outward.
          const run = bloom - 0.585;
          if (run > 0 && run < 0.05) wet += 0.26 * (1 - run / 0.05);
          let bare = 0;
          if (owner < 0) {
            groundAt(job, X, Y);
            [r, g, b] = [ink.r * 0.9 + 14, ink.g * 0.95 + 16, ink.b + 22];
            const off = Math.max(0, (C[o] - 0.5) * s);
            // Laid in long level strokes, thinned with water toward the shore.
            wet = (0.92 + (bloom - 0.5) * 0.24 + (tooth[t] - 0.5) * 0.16) * (0.66 + 0.36 * ramp(off, 0, shore));
            wet += (streak[t2] - 0.5) * 0.36 + 0.34 * Math.exp(-Math.abs(off - shore * 0.2) / (1.6 * px));
            if (d < 1.1 * px) bare = 1;
          } else {
            if (owner === 0) {
              groundAt(job, X, Y);
              [r, g, b] = [ink.r, ink.g, ink.b];
            } else {
              const c = colors.nations[owner];
              [r, g, b] = [c[0], c[1], c[2]];
              wet -= 0.02;
            }
            const edge = owner === 1 ? 2.3 * px : 0.75 * px;
            if (d < edge) bare = 1;
            else wet += (owner ? 0.85 : 0.4) * Math.exp(-(d - edge) / dry);
            // Hills are a second glaze over the dry first one.
            const glaze = owner ? 0.16 : 0.34;
            if (V[o] > 2.42) wet += glaze + glaze * Math.exp(-((V[o] - 2.42) * s) / (2 * px));
            else if (V[o] > 1.58) wet += glaze * 0.4 + glaze * 0.6 * Math.exp(-((V[o] - 1.58) * s) / (2 * px));
            if (owner === 1 && pattern && !bare) {
              const p = pattern(X, Y, s);
              if (p > 1.2) {
                const a = colors.pattern!.accent;
                [r, g, b] = [r + (a[0] - r) * 0.9, g + (a[1] - g) * 0.9, b + (a[2] - b) * 0.9];
                wet *= 0.7;
              } else wet -= p * (p > 0 ? 0.7 : 0.75);
            }
          }
          if (bare) wet = 0.06 + tooth[t] * 0.08;
          let k: number;
          if (wet < 1) {
            const v = wet < 0 ? 0 : wet;
            r = 251 + (r - 251) * v;
            g = 246 + (g - 246) * v;
            b = 235 + (b - 235) * v;
          } else {
            // Thicker pigment: darker, and stronger in color.
            const v = Math.min(1, (wet - 1) * 0.62);
            r *= 1 - v * (1 - r / 420);
            g *= 1 - v * (1 - g / 420);
            b *= 1 - v * (1 - b / 420);
          }
          k = 1 + relief[t] * 0.16;
          if (k > 1.08) k = 1.08;
          out[i] = r * k;
          out[i + 1] = g * k;
          out[i + 2] = b * k;
          out[i + 3] = 255;
        }
      }
    },
  };
}

/* ------------------------------------------------------------------------------------------------- Console */

/** A vector tube: borders and coasts are bright beam traces with a halo, land is dim raster in its owner's color. */
function consoleTube(colors: LandColors): LandPainter {
  const { cloud } = textures();
  const pattern = patternReader(colors);
  /** Halos shrink with the zoom, so small countries keep their own color. */
  const halo = (s: number, px: number) => Math.min(1, 0.3 + (s / px) * 0.14);
  return {
    id: "console",
    margin: () => 5,
    depth: (s, px) => px * 13 * halo(s, px),
    heights: true,
    paint(job) {
      const { x0, y0, w, h, m, stride, K, E, V, s, px, out, row } = job;
      const beam = 0.9 * px;
      const wide = halo(s, px);
      const glowMine = 4.2 * px * wide;
      const glow = 3 * px * wide;
      const grid = Math.round(72 * px);
      const dots = Math.max(3, Math.round(6 * px));
      for (let y = 0; y < h; y += 1) {
        let o = (y + m) * stride + m;
        let i = y * row * 4;
        const Y = y0 + y;
        const raster = ((Y / px) | 0) % 6 < 3 ? 1 : 0;
        const scan = ((Y / px) | 0) % 3 === 2 ? 0.78 : 1.04;
        for (let x = 0; x < w; x += 1, o += 1, i += 4) {
          const X = x0 + x;
          const owner = K[o];
          const d = E[o] * s;
          groundAt(job, X, Y);
          let r: number;
          let g: number;
          let b: number;
          if (owner < 0) {
            r = ink.r * 0.3;
            g = ink.g * 0.32 + 9;
            b = ink.b * 0.32 + 8;
            const line = X % grid < px || Y % grid < px;
            const tick = (X % grid < 3 * px && Y % grid < 3 * px) || (line && ((X + Y) % (grid / 8 | 0)) < 2);
            if (line) [r, g, b] = [r + 5, g + (tick ? 60 : 24), b + (tick ? 42 : 17)];
            // The coast, traced once.
            const a = Math.exp(-Math.max(0, d - beam) / (glow * 0.9));
            r += 70 * a;
            g += 215 * a;
            b += 160 * a;
          } else if (owner === 0) {
            const lit = X % dots < px && Y % dots < px ? 0.8 : 0.4;
            r = ink.r * lit;
            g = ink.g * lit + 10;
            b = ink.b * lit + 6;
            // Contour lines at each height step.
            const near = Math.min(Math.abs(V[o] - 1.55), Math.abs(V[o] - 2.45)) * s;
            if (V[o] > 1.2) {
              const a = clamp01(1.3 - near / px) * 0.62;
              r += ink.r * a * 0.6;
              g += (ink.g * 0.5 + 70) * a;
              b += (ink.b * 0.4 + 40) * a;
            }
          } else {
            const c = colors.nations[owner];
            let k = raster ? 0.5 : 0.35;
            let accent = false;
            if (owner === 1 && pattern) {
              const p = pattern(X, Y, s);
              accent = p > 1.2;
              if (!accent) k *= 1 + p * (p > 0 ? 1.5 : 0.75);
            }
            if (accent) [r, g, b] = colors.pattern!.accent;
            else {
              r = c[0] * k + ink.r * 0.07;
              g = c[1] * k + ink.g * 0.07 + 4;
              b = c[2] * k + ink.b * 0.07 + 3;
            }
            const mine = owner === 1;
            const edge = d < 14 * px ? Math.exp(-Math.max(0, d - beam * (mine ? 1.5 : 1)) / (mine ? glowMine : glow)) : 0;
            if (edge > 0.01) {
              const land = d < beam * 3 ? bordersLand(job, o, m) : true;
              const a = land ? edge : edge * 0.55;
              const white = mine ? 0.8 : 0.3;
              const core = d < beam * (mine ? 1.6 : 1.1) ? 1 : 0.62;
              r += (c[0] + (255 - c[0]) * white - r) * a * core;
              g += (c[1] + (255 - c[1]) * white - g) * a * core;
              b += (c[2] + (255 - c[2]) * white - b) * a * core;
            }
          }
          // The beam's own lines.
          const k = (0.92 + cloud[tex(X, Y)] * 0.16) * scan;
          out[i] = r * k;
          out[i + 1] = g * k;
          out[i + 2] = b * k;
          out[i + 3] = 255;
        }
      }
    },
  };
}

/* ------------------------------------------------------------------------------------------------- Sampler */

const STITCH = 48;
type Stitch = { thread: Float32Array; cloth: Float32Array };

/** One cross stitch seen from above, already averaged for the size it will have: how much thread and cloth each point shows. */
function stitchPicture(size: number, half: boolean): Stitch {
  const thread = new Float32Array(STITCH * STITCH);
  const cloth = new Float32Array(STITCH * STITCH);
  const spread = Math.max(1, Math.min(9, Math.round(STITCH / size)));
  const at = (x: number, y: number): [number, number] => {
    // Holes in the linen where the needle went through, in all four corners.
    const hole = Math.min(Math.hypot(x, y), Math.hypot(1 - x, y), Math.hypot(x, 1 - y), Math.hypot(1 - x, 1 - y));
    const over = Math.abs(x + y - 1) / Math.SQRT2;
    const under = Math.abs(x - y) / Math.SQRT2;
    const along = (x - y) * 0.5 + 0.5;
    const thick = half ? 0.31 : 0.235;
    if (over < thick) {
      const round = over / thick;
      const twist = Math.sin((along * 9 + (x + y - 1) * 5) * Math.PI) * 0.07;
      return [1.16 - round * round * 0.36 + twist + (x + y < 1 ? 0.07 : -0.05), 0];
    }
    if (!half && under < thick) {
      const round = under / thick;
      const twist = Math.sin((((x + y) * 0.5) * 9 + (x - y) * 5) * Math.PI) * 0.06;
      const shade = ramp(over, thick, thick + 0.2) * 0.28;
      return [0.74 + shade - round * round * 0.28 + twist, 0];
    }
    const weave = 0.9 + 0.1 * Math.sin(x * Math.PI * 6) * Math.sin(y * Math.PI * 6);
    return [0, weave * (0.62 + ramp(hole, 0.08, 0.2) * 0.3) * (0.8 + ramp(Math.min(over, half ? 1 : under), thick, thick + 0.14) * 0.2)];
  };
  const sharpT = new Float32Array(STITCH * STITCH);
  const sharpC = new Float32Array(STITCH * STITCH);
  for (let y = 0; y < STITCH; y += 1) {
    for (let x = 0; x < STITCH; x += 1) {
      const [a, b] = at((x + 0.5) / STITCH, (y + 0.5) / STITCH);
      sharpT[y * STITCH + x] = a;
      sharpC[y * STITCH + x] = b;
    }
  }
  const from = -((spread - 1) >> 1);
  for (let y = 0; y < STITCH; y += 1) {
    for (let x = 0; x < STITCH; x += 1) {
      let a = 0;
      let b = 0;
      for (let j = from; j < from + spread; j += 1) {
        for (let i = from; i < from + spread; i += 1) {
          const p = ((y + j + STITCH) % STITCH) * STITCH + ((x + i + STITCH) % STITCH);
          a += sharpT[p];
          b += sharpC[p];
        }
      }
      thread[y * STITCH + x] = a / (spread * spread);
      cloth[y * STITCH + x] = b / (spread * spread);
    }
  }
  return { thread, cloth };
}

/** Every square is a real cross stitch in floss; the sea is worked in half stitches, so the linen shows through. */
function sampler(colors: LandColors): LandPainter {
  const { pattern } = colors;
  const pictures = new Map<number, [Stitch, Stitch]>();
  /** Tiles per stitch: one each up close, a few when zoomed out, so a stitch is always big enough to read as one. */
  const tilesPer = (s: number, px: number) => {
    if (s >= 21 * px) return 0.5;
    for (const n of [1, 2, 3, 4, 5, 6, 8, 10]) if (s * n >= 3.6 * px) return n;
    return 12;
  };
  const line = { cx: new Int32Array(129), lx: new Int32Array(129) };
  let cells = new Float32Array(0);
  const tinted = new Float32Array(3);
  return {
    id: "sampler",
    margin: () => 0,
    depth: () => 1,
    reach: (s) => tilesPer(s, 1) * 2,
    flat: true,
    paint(job) {
      const { x0, y0, w, h, s, px, out, row, source } = job;
      const n = tilesPer(s, px);
      const q = s * n;
      const size = Math.round(q);
      let pair = pictures.get(size);
      if (!pair) {
        pair = [stitchPicture(size, false), stitchPicture(size, true)];
        if (pictures.size > 12) pictures.delete(pictures.keys().next().value!);
        pictures.set(size, pair);
      }
      const { keys, ground, w: gw, h: gh } = source;
      const cx0 = Math.floor(x0 / q);
      const cy0 = Math.floor(y0 / q);
      const cw = Math.floor((x0 + w) / q) - cx0 + 1;
      const ch = Math.floor((y0 + h) / q) - cy0 + 1;
      if (cells.length < cw * ch * 4) cells = new Float32Array(cw * ch * 8);
      const tileAt = (cx: number, cy: number) => {
        const x = Math.min(gw - 1, Math.max(0, Math.floor((cx + 0.5) * n)));
        const y = Math.min(gh - 1, Math.max(0, Math.floor((cy + 0.5) * n)));
        return y * gw + x;
      };
      for (let j = 0; j < ch; j += 1) {
        for (let i = 0; i < cw; i += 1) {
          const [cx, cy] = [cx0 + i, cy0 + j];
          const t = tileAt(cx, cy);
          const owner = keys[t];
          tinted[0] = ground![t * 3];
          tinted[1] = ground![t * 3 + 1];
          tinted[2] = ground![t * 3 + 2];
          source.tint?.(t, tinted, 0);
          let [r, g, b] = tinted;
          if (owner > 0) {
            const c = colors.nations[owner];
            const [a, e, f, d] = [keys[tileAt(cx - 1, cy)], keys[tileAt(cx + 1, cy)], keys[tileAt(cx, cy - 1)], keys[tileAt(cx, cy + 1)]];
            const edge = (a >= 0 && a !== owner) || (e >= 0 && e !== owner) || (f >= 0 && f !== owner) || (d >= 0 && d !== owner);
            if (edge && owner === 1) [r, g, b] = [c[0] * 0.14 + 218, c[1] * 0.14 + 214, c[2] * 0.14 + 200];
            else if (edge) {
              const dark = n > 2 ? 0.7 : 0.56;
              [r, g, b] = [c[0] * dark, c[1] * dark, c[2] * dark];
            }
            else {
              [r, g, b] = [c[0] * 0.9 + r * 0.1, c[1] * 0.9 + g * 0.1, c[2] * 0.9 + b * 0.1];
              if (owner === 1 && pattern) {
                // The strongest of the pattern's dots under this stitch, so its thin lines survive.
                let p = 0;
                const [gx, gy] = [Math.floor(cx * n * 2), Math.floor(cy * n * 2)];
                for (let q = 0; q < (n < 1 ? 1 : 4); q += 1) {
                  const v = pattern.at(gx + (q & 1), gy + (q >> 1));
                  if (Math.abs(v) > Math.abs(p)) p = v;
                }
                if (p > 1.5) [r, g, b] = pattern.accent;
                else if (p >= 0) [r, g, b] = [r + (255 - r) * p * 0.6, g + (255 - g) * p * 0.6, b + (255 - b) * p * 0.6];
                else [r, g, b] = [r * (1 + p * 0.6), g * (1 + p * 0.6), b * (1 + p * 0.6)];
              }
            }
          }
          // No two lengths of floss take the dye quite the same.
          let dye = Math.imul(cx, 374761393) ^ Math.imul(cy, 668265263);
          dye = Math.imul(dye ^ (dye >>> 13), 1274126177);
          const k = 1 + (((dye >>> 24) & 255) / 255 - 0.5) * 0.13;
          const p = (j * cw + i) * 4;
          cells[p] = r * k;
          cells[p + 1] = g * k;
          cells[p + 2] = b * k;
          cells[p + 3] = owner < 0 ? 1 : 0;
        }
      }
      for (let x = 0; x < w; x += 1) {
        const u = (x0 + x + 0.5) / q;
        const c = Math.floor(u);
        line.cx[x] = c - cx0;
        line.lx[x] = Math.floor((u - c) * STITCH);
      }
      for (let y = 0; y < h; y += 1) {
        const v = (y0 + y + 0.5) / q;
        const c = Math.floor(v);
        const up = (c - cy0) * cw;
        const ly = Math.floor((v - c) * STITCH) * STITCH;
        let i = y * row * 4;
        for (let x = 0; x < w; x += 1, i += 4) {
          const p = (up + line.cx[x]) * 4;
          const picture = pair[cells[p + 3]];
          const at = ly + line.lx[x];
          const a = picture.thread[at];
          // The linen takes on some color from the floss over it, more under the open half stitches.
          const cloth = picture.cloth[at];
          const tint = cells[p + 3] ? 0.6 : 0.3;
          out[i] = cells[p] * (a + tint * cloth) + 240 * (1 - tint) * cloth;
          out[i + 1] = cells[p + 1] * (a + tint * cloth) + 230 * (1 - tint) * cloth;
          out[i + 2] = cells[p + 2] * (a + tint * cloth) + 208 * (1 - tint) * cloth;
          out[i + 3] = 255;
        }
      }
    },
  };
}

const PAINTERS: Record<string, (colors: LandColors) => LandPainter> = { diorama, woodcut, watercolour, console: consoleTube, sampler };

/** The painter for an art style, or null for the plain map. */
export const landPainter = (style: string, colors: LandColors) => PAINTERS[style]?.(colors) ?? null;
