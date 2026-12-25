import { withAlpha } from "./engine";
import { GROUND, RIDGE, WIDTH, extras, hash } from "./flutter-base";
import type { Motes, Scape } from "./flutter-scape";

/**
 * The shapes of every Flutter scenery: ridges that repeat every RIDGE units and what stands on them. How they are lit,
 * colored and put on the screen is up to flutter-scape.ts.
 */

type Ctx = CanvasRenderingContext2D;
type Draw = (x: number, y: number, i: number) => void;
export type Layer = {
  /** Share of the flight speed it moves with: the farther, the slower. */
  speed: number;
  /** Which of the four land colors it takes; its place in the list if left out. */
  land?: number;
  /** Top edge of the land at `x`; left out for a layer that floats. */
  height?: (x: number) => number;
  /** The highest the land gets, and how far things on it rise above that. */
  top: number;
  tall?: number;
  /** A line of light along the ridge. */
  rim?: boolean;
  /** Floats up and down by this much. */
  bob?: number;
  /** Things on the land: `put(count, room, draw)` places `count` of them per round; only 12 different ones.
   *  With `at` it is a landmark that stands in one place. */
  on?: (c: Ctx, q: Scape, put: (count: number, room: number, draw: Draw, at?: number) => void) => void;
};
export type Scene = {
  name: string;
  sky: string[];
  sun: string;
  at: [number, number, number];
  land: string[];
  dark: string;
  mote: string;
  motes: Motes;
  ground: string;
  lip: string;
  stars?: boolean;
  /** Color of its clouds; "" for none. */
  cloud?: string;
  /** Height of the grass along the ground. */
  grass?: number;
  near?: "grass" | "rocks";
  /** Under water: the sky keeps its own colors and no sun or moon stands in it. */
  deep?: boolean;
  back?: (c: Ctx, q: Scape) => void;
  floor?: (c: Ctx, q: Scape) => void;
  layers: Layer[];
};

const TAU = Math.PI * 2;
const TURN = TAU / RIDGE;

// ---------------------------------------------------------------------------------------------
// Ridges
// ---------------------------------------------------------------------------------------------

type Ridge = { height: (x: number) => number; top: number };

const hills = (base: number, amp: number, seed: number, waves: [number, number, number] = [2, 4, 1]): Ridge => ({
  top: GROUND - base - amp * 1.25,
  height: (x) => GROUND - base - amp * (Math.sin(x * TURN * waves[0] + seed) * 0.55 + Math.sin(x * TURN * waves[1] + seed * 2.3) * 0.3 + Math.sin(x * TURN * waves[2] + seed * 5) * 0.4),
});
/** Straight lines between points given as [share of the round, height]. */
function along(points: [number, number][], base: number, amp: number): Ridge {
  const all: [number, number][] = [...points, [points[0][0] + 1, points[0][1]]];
  return {
    top: GROUND - base - amp * Math.max(...points.map((p) => p[1])),
    height(x) {
      let t = (((x / RIDGE) % 1) + 1) % 1;
      if (t < points[0][0]) t += 1;
      const i = all.findIndex((p, k) => k > 0 && t <= p[0]);
      const [a, b] = [all[i - 1], all[i]];
      return GROUND - base - amp * (a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0] || 1));
    },
  };
}
function peakPoints(count: number, seed: number): [number, number][] {
  return Array.from({ length: count }, (_, k) => [(k + (hash(k + seed * 9) - 0.5) * 0.55 + 0.3) / count, k % 2 ? 0.5 + hash(k * 3 + seed) * 0.9 : -0.6 + hash(k * 5 + seed) * 0.5]);
}
const peaks = (count: number, base: number, amp: number, seed: number) => along(peakPoints(count, seed), base, amp);
function mesa(count: number, base: number, amp: number, seed: number) {
  const points: [number, number][] = [];
  for (let k = 0; k < count; k += 1) {
    const at = (t: number, h: number) => points.push([(k + t) / count, h]);
    const [a, b, h] = [0.14 + hash(k + seed) * 0.14, 0.64 + hash(k * 7 + seed) * 0.18, hash(k * 13 + seed)];
    at(a - 0.1, -1);
    at(a - 0.03, h * 0.8 - 0.35);
    at(a, h * 1.2);
    at(a + (b - a) * 0.55, h * 1.2);
    if (h > 0.4) at(a + (b - a) * 0.61, h * 0.75);
    at(b, h * (h > 0.4 ? 0.75 : 1.2));
    at(b + 0.04, h * 0.4 - 0.35);
    at(b + 0.11, -1);
  }
  return along(points, base, amp);
}
/** Banks of cloud: round bumps side by side. */
const banks = (base: number, amp: number, seed: number, count: number): Ridge => ({
  top: GROUND - base - amp * 1.2,
  height(x) {
    const v = (((x / RIDGE) % 1) + 1) % 1 * count;
    const k = Math.floor(v);
    const t = (v - k) * 2 - 1;
    return GROUND - base - amp * (0.5 + hash(k + seed) * 0.6) * Math.sqrt(Math.max(0, 1 - t * t * 0.9));
  },
});

// ---------------------------------------------------------------------------------------------
// Things on the land
// ---------------------------------------------------------------------------------------------

function poly(c: Ctx, points: number[]) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
}
function dot(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

function pine(c: Ctx, x: number, y: number, h: number) {
  const w = h * 0.26;
  poly(c, [x, y - h, x + w * 0.62, y - h * 0.62, x + w * 0.36, y - h * 0.62, x + w * 0.85, y - h * 0.34, x + w * 0.5, y - h * 0.34, x + w, y, x - w, y, x - w * 0.5, y - h * 0.34, x - w * 0.85, y - h * 0.34, x - w * 0.36, y - h * 0.62, x - w * 0.62, y - h * 0.62]);
}
/** The lit or snowy left half of a pine. */
function pineSide(c: Ctx, x: number, y: number, h: number) {
  const w = h * 0.26;
  poly(c, [x, y - h, x - w * 0.62, y - h * 0.62, x - w * 0.2, y - h * 0.68, x - w * 0.85, y - h * 0.34, x - w * 0.24, y - h * 0.42, x - w, y, x - w * 0.36, y - h * 0.1]);
}
function cactus(c: Ctx, x: number, y: number, h: number) {
  const w = h * 0.2;
  c.beginPath();
  c.roundRect(x - w / 2, y - h, w, h, [w / 2, w / 2, 0, 0]);
  c.roundRect(x - w * 1.9, y - h * 0.72, w * 0.8, h * 0.34, w * 0.4);
  c.roundRect(x - w * 1.9, y - h * 0.46, w * 1.7, w * 0.8, w * 0.35);
  c.roundRect(x + w * 1.1, y - h * 0.86, w * 0.8, h * 0.36, w * 0.4);
  c.roundRect(x + w * 0.2, y - h * 0.58, w * 1.7, w * 0.8, w * 0.35);
  c.fill();
}
/** A round-crowned tree in one outline. */
function tree(c: Ctx, x: number, y: number, h: number) {
  c.beginPath();
  c.rect(x - 1.2, y - h * 0.6, 2.4, h * 0.62);
  c.ellipse(x, y - h * 0.75, h * 0.24, h * 0.36, 0, 0, TAU);
  c.fill();
}
function palm(c: Ctx, x: number, y: number, h: number, i: number) {
  const lean = (hash(i * 3) - 0.35) * h * 0.4;
  const [tx, ty] = [x + lean, y - h];
  c.beginPath();
  c.moveTo(x - h * 0.035, y + 3);
  c.quadraticCurveTo(x + lean * 0.2, y - h * 0.55, tx - 1.4, ty);
  c.lineTo(tx + 1.4, ty);
  c.quadraticCurveTo(x + lean * 0.2 + h * 0.05, y - h * 0.5, x + h * 0.035, y + 3);
  c.fill();
  c.beginPath();
  for (const [a, l] of [[-2.9, 0.46], [-2.3, 0.5], [-1.5, 0.36], [-0.8, 0.5], [-0.15, 0.48], [0.45, 0.34], [2.75, 0.34]]) {
    const [ex, ey] = [tx + Math.cos(a) * h * l, ty + Math.sin(a) * h * l * 0.6 + h * 0.13];
    const [mx, my] = [tx + Math.cos(a) * h * l * 0.55, ty + Math.sin(a) * h * l * 0.75 - h * 0.05];
    c.moveTo(tx, ty + 1);
    c.quadraticCurveTo(mx, my - h * 0.03, ex, ey);
    c.quadraticCurveTo(mx, my + h * 0.07, tx, ty + 3);
  }
  c.fill();
}

/** Snow (or light) on the points of a mountain ridge, with a ragged lower edge. */
function caps(put: (count: number, room: number, draw: Draw) => void, c: Ctx, count: number, seed: number, ridge: Ridge, lit: string, shade: string, deep = 0.42) {
  const points = peakPoints(count, seed);
  put(1, RIDGE, (x) => {
    points.forEach(([t], k) => {
      if (k % 2 === 0) return;
      const at = t * RIDGE;
      const base = x + at;
      const y = ridge.height(at);
      const [left, right] = [points[k - 1][0] * RIDGE, (points[(k + 1) % count][0] + (k + 1 === count ? 1 : 0)) * RIDGE];
      const [lx, rx] = [(left - at) * deep, (right - at) * deep];
      const [ly, ry] = [ridge.height(at + lx), ridge.height(at + rx)];
      const drop = Math.max(ly, ry) - y;
      c.fillStyle = lit;
      poly(c, [base, y, base + lx, ly, base + lx * 0.62, ly - drop * 0.16, base + lx * 0.42, ly + drop * 0.12, base + lx * 0.12, ly - drop * 0.2, base + rx * 0.14, y + drop * 1.05]);
      c.fillStyle = shade;
      poly(c, [base, y, base + rx * 0.14, y + drop * 1.05, base + rx * 0.36, ry - drop * 0.18, base + rx * 0.62, ry + drop * 0.1, base + rx * 0.8, ry - drop * 0.2, base + rx, ry]);
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Sceneries
// ---------------------------------------------------------------------------------------------

type Look = Pick<Scene, "sky" | "sun" | "at" | "land" | "dark" | "mote" | "ground" | "lip">;
/** The standard places take all their colors from the place itself. */
const own: Look = { sky: [], sun: "255 255 255", at: [0, 0, 0], land: ["#000000", "#000000", "#000000", "#000000"], dark: "#000000", mote: "#ffffff", ground: "#000000", lip: "#000000" };

const dayPeaks = peaks(8, 170, 105, 1);
const stormPeaks = [peaks(8, 170, 105, 16), peaks(10, 112, 84, 19), peaks(14, 62, 60, 22), peaks(16, 22, 39, 25)];

function standing(q: Scape, depth: number, draw: Draw, c: Ctx, skip = 0.35): Draw {
  return (x, y, i) => {
    if (hash(i * 11 + depth) < skip) return;
    c.fillStyle = q.land[depth];
    draw(x, y + 4, i);
  };
}

export const SCENES: Record<string, Scene> = {
  "day-hills": {
    ...own,
    name: "day",
    motes: "dust",
    grass: 17,
    near: "grass",
    layers: [
      { speed: 0.1, ...dayPeaks, on: (c, q, put) => caps(put, c, 8, 1, dayPeaks, "#cfe9da", "#b9dccd", 0.34) },
      { speed: 0.2, ...hills(112, 56, 4, [1, 3, 2]), rim: true, tall: 30, on: (c, q, put) => put(24, 30, standing(q, 1, (x, y, i) => tree(c, x, y, 18 + hash(i) * 20), c)) },
      { speed: 0.34, ...hills(62, 40, 7), rim: true, tall: 50, on: (c, q, put) => put(24, 30, standing(q, 2, (x, y, i) => tree(c, x, y, 28 + hash(i) * 32), c)) },
      { speed: 0.52, ...hills(22, 26, 10, [2, 5, 1]), rim: true, tall: 90, on: (c, q, put) => put(24, 40, standing(q, 3, (x, y, i) => tree(c, x, y, 40 + hash(i) * 44), c)) },
    ],
  },
  "sunset-mesa": {
    ...own,
    name: "sunset-mesa",
    motes: "dust",
    grass: 9,
    near: "rocks",
    layers: [
      { speed: 0.1, ...mesa(3, 170, 70, 6) },
      { speed: 0.2, ...mesa(4, 112, 56, 9), rim: true },
      { speed: 0.34, ...mesa(5, 62, 40, 12), rim: true, tall: 40, on: (c, q, put) => put(12, 30, standing(q, 2, (x, y, i) => cactus(c, x, y, 22 + hash(i) * 20), c)) },
      { speed: 0.52, ...mesa(6, 22, 26, 15), rim: true, tall: 60, on: (c, q, put) => put(12, 40, standing(q, 3, (x, y, i) => cactus(c, x, y, 36 + hash(i) * 34), c)) },
    ],
  },
  "night-woods": {
    ...own,
    name: "night-woods",
    motes: "fireflies",
    cloud: "",
    grass: 17,
    near: "grass",
    layers: [
      { speed: 0.1, ...hills(170, 70, 11) },
      { speed: 0.2, ...hills(112, 56, 14, [1, 3, 2]), rim: true, tall: 50, on: (c, q, put) => put(36, 30, standing(q, 1, (x, y, i) => pine(c, x, y, 32 + hash(i) * 30), c)) },
      { speed: 0.34, ...hills(62, 40, 17), rim: true, tall: 80, on: (c, q, put) => put(36, 30, standing(q, 2, (x, y, i) => pine(c, x, y, 44 + hash(i) * 46), c)) },
      { speed: 0.52, ...hills(22, 26, 20, [2, 5, 1]), rim: true, tall: 110, on: (c, q, put) => put(24, 40, standing(q, 3, (x, y, i) => pine(c, x, y, 60 + hash(i) * 66), c)) },
    ],
  },
  "storm-peaks": {
    ...own,
    name: "storm-peaks",
    motes: "rain",
    grass: 17,
    near: "grass",
    layers: [
      { speed: 0.1, ...stormPeaks[0], on: (c, q, put) => caps(put, c, 8, 16, stormPeaks[0], "#a9b9c2", "#8799a4") },
      { speed: 0.2, ...stormPeaks[1], on: (c, q, put) => caps(put, c, 10, 19, stormPeaks[1], "#8598a4", "#677a87", 0.3) },
      { speed: 0.34, ...stormPeaks[2], tall: 60, on: (c, q, put) => put(24, 30, standing(q, 2, (x, y, i) => pine(c, x, y + 10, 36 + hash(i) * 36), c)) },
      { speed: 0.52, ...stormPeaks[3], tall: 90, on: (c, q, put) => put(24, 40, standing(q, 3, (x, y, i) => pine(c, x, y + 10, 50 + hash(i) * 54), c)) },
    ],
  },
  "space-rocks": {
    ...own,
    name: "space-rocks",
    motes: "dust",
    cloud: "",
    near: "rocks",
    layers: [
      { speed: 0.1, ...hills(170, 70, 21) },
      { speed: 0.2, ...hills(112, 56, 24, [1, 3, 2]), rim: true },
      { speed: 0.34, ...hills(62, 40, 27), rim: true },
      { speed: 0.52, ...hills(22, 26, 30, [2, 5, 1]), rim: true },
      {
        speed: 0.26,
        top: 270,
        bob: 5,
        on: (c, q, put) =>
          put(6, 50, (x, _, i) => {
            const [y, s] = [310 + hash(i) * 140, 14 + hash(i * 5) * 22];
            const rock = c.createLinearGradient(x, y - s, x, y + s);
            rock.addColorStop(0, "#b8669c");
            rock.addColorStop(0.5, "#6a3a80");
            rock.addColorStop(1, "#29154a");
            c.fillStyle = rock;
            poly(c, [x - s, y - s * 0.3, x - s * 0.2, y - s * 0.6, x + s, y - s * 0.35, x + s * 0.7, y + s * 0.1, x + s * 0.1, y + s, x - s * 0.5, y + s * 0.3]);
          }),
      },
    ],
  },

  // The sun going down behind the sea, sailing boats and a coast of palms.
  sunset: {
    name: "sunset",
    sky: ["#46306e", "#b4527f", "#ff8f63", "#ffdf9a"],
    sun: "255 232 160",
    at: [290, 412, 58],
    land: ["#b3587e", "#84406f", "#5a2c60", "#36194a"],
    dark: "#230f36",
    mote: "#ffe2a6",
    motes: "dust",
    ground: "#4a2350",
    lip: "#e08a5e",
    grass: 11,
    near: "grass",
    layers: [
      { speed: 0.08, ...peaks(10, 128, 40, 4) },
      {
        speed: 0.12,
        top: 438,
        height: () => 438,
        tall: 50,
        on: (c, q, put) => {
          if (!extras(c).panorama) {
            // Sea: deeper toward the shore, with the light broken on the waves.
            const sea = c.createLinearGradient(0, 438, 0, GROUND);
            sea.addColorStop(0, q.tone("#f09a68", 1));
            sea.addColorStop(0.35, q.tone("#b0557a", 1));
            sea.addColorStop(1, q.tone("#4e2a62", 1));
            c.fillStyle = sea;
            c.fillRect(0, 438, RIDGE, GROUND - 434);
            for (let i = 0; i < 190; i += 1) {
              const t = hash(i * 3) ** 1.5;
              c.fillStyle = `rgba(255, 226, 170, ${(0.42 - t * 0.3).toFixed(2)})`;
              c.fillRect(hash(i) * RIDGE, 441 + t * 100, 10 + hash(i * 5) * 30 * (0.5 + t), 1.1 + t * 1.6);
            }
          }
          put(4, 40, (x, _, i) => {
            const s = 15 + hash(i * 3) * 13;
            const y = 446 + s * 0.45;
            c.fillStyle = q.tone("#ffe9c4", 1);
            poly(c, [x + 1, y - s * 1.9, x + s * 0.95, y - s * 0.35, x + 1, y - s * 0.35]);
            c.fillStyle = q.tone("#f4b08c", 1);
            poly(c, [x - 1, y - s * 1.6, x - 1, y - s * 0.35, x - s * 0.7, y - s * 0.35]);
            c.fillStyle = q.land[2];
            poly(c, [x - s * 0.9, y - s * 0.24, x + s, y - s * 0.24, x + s * 0.62, y + s * 0.14, x - s * 0.6, y + s * 0.14]);
          });
        },
      },
      { speed: 0.34, ...hills(16, 34, 5, [2, 5, 3]), rim: true, tall: 130, on: (c, q, put) => put(12, 60, standing(q, 2, (x, y, i) => palm(c, x, y, 58 + hash(i) * 40, i), c)) },
      { speed: 0.55, ...hills(4, 20, 9, [3, 5, 2]), rim: true, tall: 220, on: (c, q, put) => put(12, 90, standing(q, 3, (x, y, i) => palm(c, x, y, 104 + hash(i) * 56, i), c, 0.5)) },
    ],
  },

  // Old giants of trees with light falling between them.
  forest: {
    name: "forest",
    sky: ["#6fa796", "#b9d9a8", "#fbf0bf"],
    sun: "255 246 196",
    at: [300, 210, 30],
    land: ["#9cc3a2", "#6b9f7c", "#3b7457", "#1b4640"],
    dark: "#0c2a2c",
    mote: "#fff7c4",
    motes: "dust",
    ground: "#245042",
    lip: "#8dbb5a",
    cloud: "",
    grass: 19,
    near: "grass",
    layers: [
      { speed: 0.08, ...hills(150, 40, 3), tall: 170, on: (c, q, put) => put(36, 40, standing(q, 0, (x, y, i) => pine(c, x, y + 20, 110 + hash(i) * 80), c, 0.1)) },
      { speed: 0.17, ...hills(80, 36, 6, [1, 3, 2]), tall: 200, on: (c, q, put) => put(36, 50, standing(q, 1, (x, y, i) => pine(c, x, y + 14, 110 + hash(i) * 110), c, 0.15)) },
      {
        speed: 0.32,
        ...hills(34, 24, 8),
        tall: 560,
        rim: true,
        on: (c, q, put) => {
          if (!extras(c).panorama)
            // Shafts of light between the trunks.
            for (let i = 0; i < 7; i += 1) {
              const x = i * 137 + hash(i) * 40;
              const light = c.createLinearGradient(0, 60, 0, 520);
              light.addColorStop(0, withAlpha("#fff6c0", q.place === 0 ? 0.3 : 0.1));
              light.addColorStop(1, withAlpha("#fff6c0", 0));
              c.fillStyle = light;
              for (const at of [x, x - RIDGE]) poly(c, [at + 90, -40, at + 150, -40, at + 30, 540, at - 60, 540]);
            }
          put(12, 90, (x, y, i) => {
            if (hash(i * 5) < 0.42) return;
            const w = 15 + hash(i) * 15;
            c.fillStyle = q.land[2];
            c.beginPath();
            c.moveTo(x - w * 1.35, y + 10);
            c.quadraticCurveTo(x - w * 0.5, y - 50, x - w * 0.46, -30);
            c.lineTo(x + w * 0.46, -30);
            c.quadraticCurveTo(x + w * 0.5, y - 50, x + w * 1.35, y + 10);
            c.closePath();
            c.fill();
            c.beginPath();
            for (const [t, side] of [[0.24, 1], [0.42, -1], [0.6, 1]]) {
              const by = y * (1 - t) - 60 * t + hash(i + t) * 40;
              c.moveTo(x, by + 8);
              c.quadraticCurveTo(x + side * 34, by - 4, x + side * 66, by - 26);
              c.quadraticCurveTo(x + side * 34, by - 10, x, by - 6);
              for (const [dx, dy, r] of [[56, -24, 13], [40, -16, 11], [68, -32, 10]]) {
                c.moveTo(x + side * dx + r * 1.6, by + dy);
                c.ellipse(x + side * dx, by + dy, r * 1.6, r * 0.7, side * -0.3, 0, TAU);
              }
            }
            c.fill();
          });
        },
      },
      {
        speed: 0.54,
        ...hills(14, 16, 12, [3, 5, 2]),
        rim: true,
        tall: 60,
        on: (c, q, put) =>
          put(24, 50, (x, y, i) => {
            const h = 26 + hash(i) * 24;
            if (i % 4 === 3) {
              // A pair of toadstools catching the light.
              for (const [dx, s] of [[0, 1], [13, 0.66]]) {
                c.fillStyle = q.tone("#efe3c4", 3);
                c.beginPath();
                c.roundRect(x + dx - 2.4 * s, y - 13 * s, 4.8 * s, 17 * s, 2);
                c.fill();
                c.fillStyle = q.tone("#d9573f", 3);
                c.beginPath();
                c.moveTo(x + dx - 11 * s, y - 11 * s);
                c.quadraticCurveTo(x + dx, y - 30 * s, x + dx + 11 * s, y - 11 * s);
                c.closePath();
                c.fill();
              }
              return;
            }
            c.fillStyle = q.land[3];
            c.beginPath();
            for (const a of [-1.25, -0.8, -0.35, 0.1, 0.5, 0.95, 1.35]) {
              const [ex, ey] = [x + Math.sin(a) * h * 1.15, y - Math.cos(a) * h * 0.95 + 8];
              c.moveTo(x - 2, y + 5);
              c.quadraticCurveTo(x + Math.sin(a) * h * 0.5, y - h * 0.95, ex, ey);
              c.quadraticCurveTo(x + Math.sin(a) * h * 0.45 + 4, y - h * 0.62, x + 2, y + 5);
            }
            c.fill();
          }),
      },
    ],
  },

  // A mountain village in the snow, windows lit.
  snow: {
    name: "snow",
    sky: ["#5b78b4", "#a9c1e6", "#f8dcd8"],
    sun: "255 238 226",
    at: [120, 250, 26],
    land: ["#90a9d2", "#7f9ac8", "#c3d5ec", "#eaf2fb"],
    dark: "#4a6798",
    mote: "#ffffff",
    motes: "snow",
    ground: "#dfeaf7",
    lip: "#ffffff",
    layers: (() => {
      const [far, near] = [peaks(8, 180, 130, 2), peaks(10, 110, 96, 7)];
      const cabin = (c: Ctx, q: Scape, x: number, y: number, s: number, depth: number) => {
        c.fillStyle = q.tone("#5d4256", depth);
        c.fillRect(x - s, y - s * 0.8, s * 2, s * 0.95);
        c.fillStyle = q.tone("#f8fbff", depth);
        poly(c, [x - s * 1.35, y - s * 0.7, x, y - s * 1.75, x + s * 1.35, y - s * 0.7]);
        c.fillStyle = q.tone("#c2d3ec", depth);
        poly(c, [x, y - s * 1.75, x + s * 1.35, y - s * 0.7, x + s * 0.55, y - s * 0.7]);
        c.fillStyle = "#ffd27a";
        c.beginPath();
        c.rect(x - s * 0.62, y - s * 0.5, s * 0.42, s * 0.42);
        c.rect(x + s * 0.2, y - s * 0.5, s * 0.42, s * 0.42);
        c.fill();
      };
      return [
        { speed: 0.08, ...far, on: (c, q, put) => caps(put, c, 8, 2, far, q.tone("#f4f8ff", 0), q.tone("#bccfec", 0), 0.62) },
        { speed: 0.17, ...near, on: (c, q, put) => caps(put, c, 10, 7, near, q.tone("#ffffff", 1), q.tone("#b3c8e8", 1), 0.5) },
        {
          speed: 0.34,
          ...hills(52, 30, 5),
          rim: true,
          tall: 90,
          on: (c, q, put) => {
            put(36, 30, (x, y, i) => {
              if (hash(i * 7) < 0.3) return;
              const h = 40 + hash(i) * 40;
              c.fillStyle = q.tone("#5f82ad", 2);
              pine(c, x, y + 5, h);
              c.fillStyle = q.tone("#edf4fd", 2);
              pineSide(c, x, y + 5, h);
            });
            put(6, 40, (x, y, i) => cabin(c, q, x, y + 4, 11 + hash(i) * 5, 2));
          },
        },
        {
          speed: 0.54,
          ...hills(12, 20, 9, [2, 5, 3]),
          rim: true,
          tall: 130,
          on: (c, q, put) =>
            put(12, 60, (x, y, i) => {
              if (i % 5 === 2) return cabin(c, q, x, y + 5, 22, 3);
              if (hash(i * 7) < 0.25) return;
              const h = 80 + hash(i) * 56;
              c.fillStyle = q.tone("#31517f", 3);
              pine(c, x, y + 8, h);
              c.fillStyle = q.tone("#f7fbff", 3);
              pineSide(c, x, y + 8, h);
            }),
        },
      ] as Layer[];
    })(),
  },

  // Dunes, great pyramids and a palm oasis.
  desert: {
    name: "desert",
    sky: ["#d9824f", "#f6bd7c", "#fff0cc"],
    sun: "255 250 218",
    at: [130, 160, 36],
    land: ["#efb87c", "#e09a5c", "#c67a45", "#93502f"],
    dark: "#4a2320",
    mote: "#fff2cc",
    motes: "dust",
    ground: "#b56a3a",
    lip: "#f3c27c",
    cloud: "#fff4dc",
    layers: [
      {
        speed: 0.09,
        ...hills(110, 26, 3, [2, 3, 1]),
        tall: 190,
        on: (c, q, put) =>
          put(3, 190, (x, y, i) => {
            const h = 120 + hash(i * 3) * 80;
            c.fillStyle = q.tone("#ffdba2", 0);
            poly(c, [x, y - h, x - h * 0.86, y + 30, x + h * 0.24, y + 30]);
            c.fillStyle = q.tone("#c98452", 0);
            poly(c, [x, y - h, x + h * 0.24, y + 30, x + h * 0.86, y + 30]);
          }),
      },
      { speed: 0.19, ...hills(80, 40, 6, [1, 3, 2]), rim: true },
      {
        speed: 0.34,
        ...hills(40, 36, 2, [2, 3, 1]),
        rim: true,
        tall: 110,
        on: (c, q, put) =>
          put(12, 60, (x, y, i) => {
            if (i % 6 === 1) {
              // What is left of a temple.
              c.fillStyle = q.tone("#e3a76c", 2);
              for (const [dx, h] of [[-30, 44], [-12, 52], [6, 50], [24, 26]]) {
                c.fillRect(x + dx - 4, y - h, 8, h + 8);
                c.fillRect(x + dx - 6, y - h, 12, 4);
              }
              c.fillRect(x - 38, y - 58, 52, 7);
              return;
            }
            if (hash(i * 5) < 0.4) return;
            c.fillStyle = q.tone("#5e4a35", 2);
            palm(c, x, y + 4, 40 + hash(i) * 28, i);
          }),
      },
      { speed: 0.55, ...hills(8, 30, 9, [2, 5, 3]), rim: true, tall: 130, on: (c, q, put) => put(12, 60, standing(q, 3, (x, y, i) => (i % 2 ? cactus(c, x, y, 40 + hash(i) * 34) : palm(c, x, y, 66 + hash(i) * 30, i)), c, 0.55)) },
    ],
    floor(c, q) {
      // Ripples the wind left in the sand.
      c.strokeStyle = withAlpha(q.lip, 0.35);
      c.lineWidth = 1.6;
      for (let row = 0; row < 5; row += 1) {
        c.beginPath();
        for (let x = 0; x <= RIDGE; x += 8) c.lineTo(x, 12 + row * 11 + Math.sin(x * TURN * (9 + row) + row * 2) * 3);
        c.stroke();
      }
    },
  },

  // Northern lights over a frozen fjord.
  night: {
    name: "night",
    sky: ["#040a24", "#0b2348", "#1c5a6c"],
    sun: "226 240 255",
    at: [96, 120, 20],
    land: ["#27547a", "#17395e", "#0e2546", "#07142c"],
    dark: "#040b1c",
    mote: "#c9fff0",
    motes: "snow",
    ground: "#12305a",
    lip: "#7fd8d0",
    stars: true,
    cloud: "",
    layers: (() => {
      const [far, mid] = [peaks(10, 150, 100, 5), peaks(12, 84, 70, 9)];
      return [
        {
          speed: 0.03,
          top: -70,
          bob: 5,
          on: (c, q, put) => {
            if (q.place === 1 || q.place === 3) return;
            const pen = extras(c).panorama;
            put(1, RIDGE, (x0) => {
              for (const [base, amp, h, color, seed] of [[150, 34, 190, "#4ff0b0", 1], [220, 26, 150, "#59c8f0", 4], [120, 30, 130, "#a77bff", 7]] as const) {
                const y = (x: number) => base + Math.sin(x * TURN * 2 + seed) * amp + Math.sin(x * TURN * 5 + seed * 2) * amp * 0.4;
                if (pen) {
                  for (let part = 0; part < 6; part += 1) {
                    c.beginPath();
                    const [a, b] = [part * 160 + 12, part * 160 + 132];
                    for (let x = a; x <= b; x += 12) c.lineTo(x0 + x, y(x));
                    for (let x = b; x >= a; x -= 12) c.lineTo(x0 + x - 10, y(x) - h * 0.45 * (0.5 + 0.5 * Math.sin(((x - a) / (b - a)) * Math.PI)));
                    c.closePath();
                    c.fillStyle = withAlpha(color, 0.72);
                    if (hash(part + seed) > 0.35) c.fill();
                  }
                  continue;
                }
                // Curtains of light: thin upright rays, strongest at their lower hem.
                for (let x = 0; x < RIDGE; x += 3) {
                  const power = Math.max(0, 0.35 + 0.65 * Math.sin(x * TURN * 3 + seed * 3)) * (0.55 + 0.45 * hash(x * 0.37 + seed));
                  if (power < 0.06) continue;
                  const ray = c.createLinearGradient(0, y(x) - h * (0.6 + power * 0.4), 0, y(x) + 10);
                  ray.addColorStop(0, withAlpha(color, 0));
                  ray.addColorStop(0.86, withAlpha(color, 0.34 * power));
                  ray.addColorStop(1, withAlpha(color, 0));
                  c.fillStyle = ray;
                  c.fillRect(x, y(x) - h, 3.4, h + 12);
                }
              }
            });
          },
        },
        { speed: 0.09, ...far, on: (c, q, put) => caps(put, c, 10, 5, far, q.tone("#a9e0e4", 0), q.tone("#5c97b4", 0), 0.5) },
        { speed: 0.2, ...mid, on: (c, q, put) => caps(put, c, 12, 9, mid, q.tone("#79b4c8", 1), q.tone("#3d7394", 1), 0.4) },
        { speed: 0.36, ...hills(34, 28, 17), rim: true, tall: 80, on: (c, q, put) => put(36, 30, standing(q, 2, (x, y, i) => pine(c, x, y + 6, 40 + hash(i) * 42), c)) },
      ] as Layer[];
    })(),
  },

  // A big city at dusk, office lights coming on.
  city: {
    name: "city",
    sky: ["#2f3472", "#a8638f", "#ffb58a"],
    sun: "255 224 186",
    at: [330, 330, 40],
    land: ["#9a7aa6", "#6a5a92", "#443f74", "#272850"],
    dark: "#15152f",
    mote: "#ffdf9a",
    motes: "none",
    ground: "#2c2c52",
    lip: "#8a83b8",
    layers: (() => {
      const block = (c: Ctx, q: Scape, depth: number, x: number, y: number, i: number, w: number, h: number, pane: number) => {
        const top = y - h;
        const side = c.createLinearGradient(x, 0, x + w, 0);
        side.addColorStop(0, q.tone(["#b490b4", "#8673a8", "#5b5590", "#363768"][depth], depth));
        side.addColorStop(1, q.land[depth]);
        c.fillStyle = side;
        c.beginPath();
        if (i % 4 === 1) {
          // Set back in steps.
          c.rect(x, top + h * 0.2, w, h);
          c.rect(x + w * 0.16, top + h * 0.08, w * 0.68, h * 0.2);
          c.rect(x + w * 0.34, top, w * 0.32, h * 0.12);
        } else if (i % 4 === 3) {
          c.moveTo(x, y + 6);
          c.lineTo(x, top + w * 0.4);
          c.lineTo(x + w, top);
          c.lineTo(x + w, y + 6);
          c.closePath();
        } else c.rect(x, top, w, h + 6);
        c.fill();
        c.fillStyle = q.land[depth];
        if (i % 4 === 1) c.fillRect(x + w / 2 - 1, top - h * 0.16, 2, h * 0.17);
        if (i % 4 === 2) {
          // Water tank on the roof.
          c.beginPath();
          c.rect(x + w * 0.2, top - pane * 2.6, pane * 2.4, pane * 1.9);
          c.rect(x + w * 0.2 + 1, top - pane, 1.4, pane);
          c.rect(x + w * 0.2 + pane * 2.4 - 2.4, top - pane, 1.4, pane);
          c.fill();
        }
        if (!depth) return;
        c.fillStyle = withAlpha("#ffd58a", depth === 1 ? 0.62 : 0.92);
        c.beginPath();
        const first = i % 4 === 1 ? h * 0.26 : i % 4 === 3 ? w * 0.5 : pane;
        for (let wy = first; wy < h - pane; wy += pane * 1.9)
          for (let wx = pane * 0.8; wx < w - pane; wx += pane * 1.7) if (hash(i * 97 + wy * 3 + wx) > 0.55) c.rect(x + wx, top + wy, pane * 0.9, pane * 1.15);
        c.fill();
      };
      const row = (speed: number, base: number, depth: number, count: number, w: number, low: number, high: number, pane: number): Layer => ({
        speed,
        ...hills(base, 0, 1),
        tall: high + 40,
        on: (c, q, put) => put(count, w * 1.6, (x, y, i) => block(c, q, depth, x, y, i, w * (0.75 + hash(i * 3) * 0.4), low + hash(i * 5) * (high - low), pane)),
      });
      return [row(0.07, 60, 0, 24, 40, 110, 270, 4), row(0.15, 30, 1, 24, 42, 90, 260, 5), row(0.29, 10, 2, 12, 66, 80, 220, 7), row(0.5, 0, 3, 12, 74, 40, 130, 8.5)];
    })(),
    floor(c, q) {
      // The wet street: lamps and their reflections.
      for (let i = 0; i < 16; i += 1) {
        const x = i * 60 + 20;
        const pool = c.createRadialGradient(x, 14, 0, x, 14, 34);
        pool.addColorStop(0, withAlpha("#ffd58a", 0.5));
        pool.addColorStop(1, withAlpha("#ffd58a", 0));
        c.fillStyle = pool;
        c.fillRect(x - 34, 2, 68, 50);
      }
      c.fillStyle = withAlpha(q.lip, 0.8);
      for (let x = 0; x < RIDGE; x += 48) c.fillRect(x, 40, 26, 3);
    },
  },

  // A research station on a small moon, a blue world rising behind it.
  space: {
    name: "space",
    sky: ["#04030d", "#0e1230", "#23346c"],
    sun: "186 226 255",
    at: [0, 0, 0],
    land: ["#5b679c", "#46508a", "#333a6c", "#1e2246"],
    dark: "#0a0c20",
    mote: "#cfe6ff",
    motes: "dust",
    ground: "#4a5488",
    lip: "#a9b8e8",
    stars: true,
    cloud: "",
    near: "rocks",
    back(c, q) {
      if (q.place) return;
      const [x, y, r] = [330, 225, 92];
      const air = c.createRadialGradient(x, y, r * 0.9, x, y, r * 1.6);
      air.addColorStop(0, "rgba(110, 190, 255, 0.45)");
      air.addColorStop(1, "rgba(110, 190, 255, 0)");
      c.fillStyle = air;
      c.fillRect(x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
      const world = c.createRadialGradient(x - 36, y - 40, 8, x, y, r);
      world.addColorStop(0, "#c8f1ff");
      world.addColorStop(0.45, "#4aa3e6");
      world.addColorStop(1, "#143a86");
      c.fillStyle = world;
      dot(c, x, y, r);
      c.save();
      c.beginPath();
      c.arc(x, y, r - 1, 0, TAU);
      c.clip();
      c.fillStyle = "rgba(126, 214, 150, 0.85)";
      for (const [dx, dy, w, h, a] of [[-40, -26, 34, 17, 0.5], [-14, 6, 20, 30, 0.2], [44, 34, 36, 16, -0.4], [50, -44, 22, 12, 0.3]]) {
        c.beginPath();
        c.ellipse(x + dx, y + dy, w, h, a, 0, TAU);
        c.fill();
      }
      c.strokeStyle = "rgba(255, 255, 255, 0.75)";
      c.lineCap = "round";
      for (const [dx, dy, w, l] of [[-62, -54, 60, 5], [-20, -10, 74, 4], [-74, 30, 66, 6], [10, 58, 52, 5]]) {
        c.lineWidth = l;
        c.beginPath();
        c.moveTo(x + dx, y + dy);
        c.quadraticCurveTo(x + dx + w / 2, y + dy - 8, x + dx + w, y + dy + 4);
        c.stroke();
      }
      const night = c.createLinearGradient(x - 40, y - 60, x + 80, y + 70);
      night.addColorStop(0, "rgba(5, 8, 32, 0)");
      night.addColorStop(0.5, "rgba(5, 8, 32, 0.12)");
      night.addColorStop(1, "rgba(5, 8, 32, 0.82)");
      if (!extras(c).cut) {
        c.fillStyle = night;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      c.restore();
    },
    layers: [
      { speed: 0.09, ...hills(120, 50, 4, [2, 5, 1]), rim: true },
      { speed: 0.18, ...hills(76, 36, 8, [1, 4, 2]), rim: true },
      {
        speed: 0.34,
        ...hills(40, 18, 5),
        rim: true,
        tall: 80,
        on: (c, q, put) =>
          put(12, 70, (x, y, i) => {
            const s = 18 + hash(i) * 14;
            if (i % 3 === 0) {
              // A dome with a lit garden inside.
              c.fillStyle = q.tone("#8fe6d8", 2);
              c.beginPath();
              c.arc(x, y, s, Math.PI, 0);
              c.closePath();
              c.fill();
              c.fillStyle = q.tone("#2f7f6e", 2);
              c.beginPath();
              for (const [dx, r] of [[-0.5, 0.3], [0, 0.44], [0.48, 0.28]]) {
                c.moveTo(x + dx * s + r * s, y - 2);
                c.arc(x + dx * s, y - 2, r * s, 0, Math.PI, true);
              }
              c.fill();
              c.strokeStyle = q.tone("#e6fbff", 2);
              c.lineWidth = 1.6;
              c.beginPath();
              c.arc(x, y, s, Math.PI, 0);
              c.moveTo(x, y - s);
              c.lineTo(x, y);
              c.moveTo(x + s * 0.5, y);
              c.ellipse(x, y, s * 0.5, s, 0, 0, Math.PI, true);
              c.stroke();
            } else if (i % 3 === 1) {
              c.fillStyle = q.tone("#dfe6fa", 2);
              c.beginPath();
              c.roundRect(x - s, y - s * 0.62, s * 2, s * 0.8, [s * 0.5, s * 0.5, 0, 0]);
              c.rect(x + s * 0.5, y - s * 1.9, 2.4, s * 1.4);
              c.fill();
              c.fillStyle = "#ffcf7a";
              c.beginPath();
              for (const dx of [-0.6, -0.15, 0.3]) c.rect(x + dx * s, y - s * 0.38, s * 0.26, s * 0.24);
              c.fill();
              c.fillStyle = q.tone("#aab8e2", 2);
              c.beginPath();
              c.ellipse(x + s * 0.55, y - s * 1.95, s * 0.44, s * 0.2, -0.6, 0, TAU);
              c.fill();
            }
          }),
      },
      {
        speed: 0.54,
        ...hills(12, 14, 9, [3, 5, 2]),
        rim: true,
        on: (c, q, put) =>
          put(12, 60, (x, y, i) => {
            const s = 14 + hash(i) * 20;
            c.fillStyle = q.dark;
            c.beginPath();
            c.ellipse(x, y + 12, s, s * 0.26, 0, 0, TAU);
            c.fill();
            c.strokeStyle = q.tone("#7f8cc4", 3);
            c.lineWidth = 2;
            c.beginPath();
            c.ellipse(x, y + 12, s, s * 0.26, 0, 0.2, Math.PI - 0.2);
            c.stroke();
          }),
      },
    ],
  },

  // Under the sea: light from above, coral heads, kelp and passing fish.
  reef: {
    name: "reef",
    sky: ["#9ff0e2", "#2cacc4", "#0b567f"],
    sun: "226 255 246",
    at: [240, -20, 30],
    deep: true,
    land: ["#2b93ae", "#1c7493", "#125574", "#0a3752"],
    dark: "#062338",
    mote: "#e6fffa",
    motes: "bubbles",
    ground: "#c9ab74",
    lip: "#f4e2b0",
    cloud: "",
    near: "grass",
    back(c, q) {
      if (extras(c).cut) return;
      for (let i = 0; i < 6; i += 1) {
        const x = 30 + i * 84;
        const ray = c.createLinearGradient(0, 0, 0, 470);
        ray.addColorStop(0, withAlpha("#f2fffb", q.place ? 0.12 : 0.34));
        ray.addColorStop(1, withAlpha("#f2fffb", 0));
        c.fillStyle = ray;
        const spread = (x - WIDTH / 2) * 0.7;
        poly(c, [x, -4, x + 16 + (i % 3) * 14, -4, x + spread + 60, 470, x + spread - 20, 470]);
      }
    },
    layers: (() => {
      const fan = (c: Ctx, x: number, y: number, s: number, i: number) => {
        c.beginPath();
        for (let k = 0; k < 7; k += 1) {
          const a = -1.15 + k * 0.38;
          const l = s * (0.72 + hash(i + k) * 0.4);
          const [ex, ey] = [x + Math.sin(a) * l, y - Math.cos(a) * l];
          c.moveTo(x - 3, y + 5);
          c.quadraticCurveTo(x + Math.sin(a) * l * 0.4, y - l * 0.6, ex, ey);
          c.lineTo(ex + 5, ey + 2);
          c.quadraticCurveTo(x + Math.sin(a) * l * 0.45 + 6, y - l * 0.45, x + 5, y + 5);
          c.moveTo(ex + 7.5, ey + 1);
          c.arc(ex + 2.5, ey + 1, 5, 0, TAU);
        }
        c.fill();
      };
      const kelp = (c: Ctx, x: number, y: number, h: number, i: number) => {
        c.beginPath();
        c.moveTo(x - 2, y + 6);
        const at = (t: number) => x + Math.sin(t * 5 + i) * 9 * t;
        for (let t = 0; t <= 1.001; t += 0.1) c.lineTo(at(t) - 2, y - h * t);
        for (let t = 1; t >= 0; t -= 0.1) c.lineTo(at(t) + 2, y - h * t);
        for (let k = 1; k < 9; k += 1) {
          const [px, py, side] = [at(k / 9), y - h * (k / 9), k % 2 ? 1 : -1];
          c.moveTo(px, py);
          c.quadraticCurveTo(px + side * 9, py - 16, px + side * 20, py - 14);
          c.quadraticCurveTo(px + side * 12, py - 2, px, py + 4);
        }
        c.fill();
      };
      /** A ship that went down long ago, half in the sand. */
      const wreck = (c: Ctx, q: Scape, x: number, y: number) => {
        c.save();
        c.translate(x, y);
        c.rotate(-0.16);
        c.fillStyle = q.tone("#1f7a98", 0);
        c.beginPath();
        c.moveTo(-104, -34);
        c.lineTo(-92, 34);
        c.lineTo(74, 40);
        c.quadraticCurveTo(108, 20, 128, -30);
        c.lineTo(84, -12);
        c.lineTo(-52, -10);
        c.lineTo(-62, -36);
        c.closePath();
        c.rect(-34, -112, 5, 104);
        c.rect(30, -78, 5, 70);
        c.rect(-58, -90, 52, 3.5);
        c.moveTo(-56, -86);
        c.quadraticCurveTo(-46, -60, -54, -38);
        c.lineTo(-40, -52);
        c.lineTo(-28, -40);
        c.quadraticCurveTo(-18, -62, -10, -86);
        c.closePath();
        c.fill();
        c.fillStyle = q.tone("#5cc0d2", 0);
        c.beginPath();
        for (const px of [-70, -40, -10, 20, 50]) c.roundRect(px, 6, 11, 10, 2);
        c.fill();
        c.restore();
      };
      /** A rounded head of brain coral with winding grooves. */
      const brain = (c: Ctx, q: Scape, x: number, y: number, r: number, light: string, dark: string) => {
        const g = c.createLinearGradient(0, y - r, 0, y + 6);
        g.addColorStop(0, q.tone(light, 3));
        g.addColorStop(1, q.tone(dark, 3));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x - r * 1.2, y + 8);
        c.bezierCurveTo(x - r * 1.35, y - r * 0.9, x - r * 0.5, y - r * 1.12, x, y - r);
        c.bezierCurveTo(x + r * 0.6, y - r * 1.14, x + r * 1.35, y - r * 0.7, x + r * 1.2, y + 8);
        c.closePath();
        c.fill();
        c.strokeStyle = q.tone(dark, 3);
        c.lineWidth = 2;
        c.lineCap = "round";
        c.beginPath();
        for (let k = 0; k < 4; k += 1) {
          const ly = y - r * (0.76 - k * 0.25);
          const wide = r * (0.62 + k * 0.16);
          c.moveTo(x - wide, ly);
          for (let n = 0; n < 5; n += 1) c.quadraticCurveTo(x - wide + ((n + 0.5) * wide * 2) / 5, ly + (n % 2 ? 8 : -8), x - wide + ((n + 1) * wide * 2) / 5, ly);
        }
        c.stroke();
      };
      return [
        { speed: 0.08, ...hills(150, 60, 2, [2, 5, 3]), tall: 140, on: (c, q, put) => {
            put(12, 60, standing(q, 0, (x, y, i) => fan(c, x, y, 30 + hash(i) * 26, i), c, 0.2));
            put(1, 140, (x, y) => wreck(c, q, x, y - 12), 300);
          } },
        {
          speed: 0.14,
          top: 190,
          bob: 5,
          on: (c, q, put) =>
            put(24, 30, (x, _, i) => {
              const [y, s] = [210 + (i % 3) * 14 + Math.floor(i / 6) * 90, 6 + hash(i) * 4];
              if (i > 8 && i < 11) return;
              c.fillStyle = q.tone(i < 6 ? "#ffd76a" : "#ff9a7a", 1);
              c.beginPath();
              c.moveTo(x + s * 1.5, y);
              c.quadraticCurveTo(x, y - s * 0.95, x - s, y);
              c.lineTo(x - s * 1.7, y - s * 0.6);
              c.lineTo(x - s * 1.7, y + s * 0.6);
              c.lineTo(x - s, y);
              c.quadraticCurveTo(x, y + s * 0.95, x + s * 1.5, y);
              c.fill();
            }),
        },
        {
          speed: 0.32,
          ...hills(46, 40, 6, [2, 4, 3]),
          rim: true,
          tall: 170,
          on: (c, q, put) => {
            put(12, 40, (x, y, i) => {
              c.fillStyle = q.tone(i % 2 ? "#1f7f6c" : "#2b9474", 2);
              kelp(c, x, y, 90 + hash(i) * 90, i);
            });
            put(12, 60, (x, y, i) => {
              c.fillStyle = q.tone(["#e8627a", "#f09a5a", "#a868c8", "#f0709a"][i % 4], 2);
              if (hash(i * 9) > 0.3) fan(c, x, y, 26 + hash(i) * 20, i);
            });
          },
        },
        {
          speed: 0.54,
          ...hills(8, 22, 11, [3, 5, 2]),
          rim: true,
          tall: 80,
          on: (c, q, put) =>
            put(12, 60, (x, y, i) => {
              c.fillStyle = q.tone(["#ff7f8a", "#ffb35a", "#c07ae0", "#ff8ab4"][(i * 5) % 4], 3);
              if (i % 4 === 1) return brain(c, q, x, y, 24 + hash(i) * 14, ...((i % 8 === 1 ? ["#ffd07a", "#c8663f"] : ["#ff9fb0", "#a83a72"]) as [string, string]));
              if (i % 3) return fan(c, x, y, 34 + hash(i) * 28, i);
              // Tube sponges.
              c.beginPath();
              const tubes = [[-13, 26], [0, 42], [13, 32]];
              for (const [dx, h] of tubes) c.roundRect(x + dx - 6.5, y - h, 13, h + 8, 5);
              c.fill();
              c.fillStyle = q.tone("#5a2350", 3);
              c.beginPath();
              for (const [dx, h] of tubes) {
                c.moveTo(x + dx + 4, y - h + 3);
                c.ellipse(x + dx, y - h + 3, 4, 2.2, 0, 0, TAU);
              }
              c.fill();
            }),
        },
      ] as Layer[];
    })(),
    floor(c, q) {
      for (let i = 0; i < 60; i += 1) {
        c.fillStyle = withAlpha(i % 3 ? q.lip : q.dark, 0.4);
        c.beginPath();
        c.ellipse(hash(i) * RIDGE, 8 + hash(i * 3) * 54, 3 + hash(i * 5) * 5, 1.6 + hash(i * 7) * 1.4, 0, 0, TAU);
        c.fill();
      }
    },
  },

  // Spring below the great mountain: cherry trees, a pagoda, petals in the wind.
  blossom: {
    name: "blossom",
    sky: ["#e58fae", "#ffc9c4", "#fff0dc"],
    sun: "255 244 224",
    at: [96, 200, 34],
    land: ["#cf9ec4", "#e08fb0", "#b8648f", "#74406a"],
    dark: "#3f2246",
    mote: "#ffb3cf",
    motes: "petals",
    ground: "#7a8f58",
    lip: "#c8d684",
    cloud: "#ffffff",
    grass: 14,
    near: "grass",
    layers: (() => {
      const cherry = (c: Ctx, q: Scape, depth: number, x: number, y: number, h: number, i: number) => {
        c.fillStyle = q.tone("#5a3048", depth);
        c.beginPath();
        c.moveTo(x - h * 0.06, y + 5);
        c.quadraticCurveTo(x + h * 0.03, y - h * 0.3, x - h * 0.05, y - h * 0.62);
        c.lineTo(x + h * 0.02, y - h * 0.62);
        c.quadraticCurveTo(x + h * 0.06, y - h * 0.42, x + h * 0.24, y - h * 0.62);
        c.quadraticCurveTo(x + h * 0.1, y - h * 0.34, x + h * 0.07, y + 5);
        c.fill();
        for (const [color, dx, dy, k] of [["#d9688f", 0.05, 0.09, 1], ["#f58fb2", 0, 0, 0.96], ["#ffc4d6", -0.07, -0.09, 0.62]] as const) {
          c.fillStyle = q.tone(color, depth);
          c.beginPath();
          if (extras(c).cut) {
            // One bumpy outline, since a pen gives every circle an edge of its own.
            const at = (a: number, r: number) => [x + (dx + 0.04 + Math.cos(a) * 0.4 * k * r) * h, y + (dy - 0.8 + Math.sin(a) * 0.29 * k * r) * h] as const;
            c.moveTo(...at(hash(i), 1));
            for (let b = 1; b <= 8; b += 1) c.quadraticCurveTo(...at(hash(i) + ((b - 0.5) / 8) * TAU, 1.32 + hash(i * 7 + b) * 0.12), ...at(hash(i) + (b / 8) * TAU, 1));
            c.closePath();
            c.fill();
            continue;
          }
          for (let b = 0; b < 6; b += 1) {
            const a = (b / 6) * TAU + hash(i);
            const r = h * (0.17 + hash(i * 7 + b) * 0.06) * k;
            const [px, py] = [x + (dx + Math.cos(a) * 0.25 * k + 0.04) * h, y + (dy - 0.8 + Math.sin(a) * 0.13 * k) * h];
            c.moveTo(px + r, py);
            c.arc(px, py, r, 0, TAU);
          }
          c.fill("nonzero");
        }
      };
      return [
        {
          speed: 0.04,
          ...hills(120, 16, 2),
          tall: 230,
          on: (c, q, put) =>
            put(1, RIDGE, (x0, y) => {
              for (const x of [x0 + 330]) {
                c.fillStyle = q.tone("#a98cc4", 0);
                c.beginPath();
                c.moveTo(x - 250, y + 30);
                c.quadraticCurveTo(x - 80, y - 90, x - 26, y - 200);
                c.lineTo(x - 8, y - 194);
                c.lineTo(x + 10, y - 202);
                c.lineTo(x + 28, y - 196);
                c.quadraticCurveTo(x + 84, y - 90, x + 250, y + 30);
                c.closePath();
                c.fill();
                c.fillStyle = q.tone("#ffffff", 0);
                poly(c, [x - 26, y - 200, x - 8, y - 194, x + 10, y - 202, x + 28, y - 196, x + 62, y - 124, x + 46, y - 134, x + 30, y - 108, x + 14, y - 136, x - 4, y - 104, x - 20, y - 134, x - 36, y - 112, x - 48, y - 134, x - 64, y - 120]);
              }
            }),
        },
        {
          speed: 0.17,
          ...hills(76, 38, 5, [1, 3, 2]),
          rim: true,
          tall: 120,
          on: (c, q, put) => {
            put(24, 40, (x, y, i) => {
              if (hash(i * 7) > 0.35) cherry(c, q, 1, x, y, 34 + hash(i) * 22, i);
            });
            put(2, 60, (x, y) => {
              // A five-roofed pagoda.
              for (let k = 0; k < 5; k += 1) {
                const [w, top] = [27 - k * 3.6, y - 14 - k * 17];
                c.fillStyle = q.tone("#f4dcc8", 1);
                c.fillRect(x - w * 0.55, top - 4, w * 1.1, 18);
                c.fillStyle = q.tone("#a8425a", 1);
                c.beginPath();
                c.moveTo(x - w * 1.2, top - 1);
                c.quadraticCurveTo(x - w * 0.6, top - 5, x - w * 0.4, top - 12);
                c.lineTo(x + w * 0.4, top - 12);
                c.quadraticCurveTo(x + w * 0.6, top - 5, x + w * 1.2, top - 1);
                c.closePath();
                c.fill();
              }
              c.fillRect(x - 1, y - 116, 2, 24);
            });
          },
        },
        {
          speed: 0.33,
          ...hills(34, 28, 8),
          rim: true,
          tall: 110,
          on: (c, q, put) =>
            put(12, 70, (x, y, i) => {
              if (hash(i * 7) > 0.25) cherry(c, q, 2, x, y, 62 + hash(i) * 32, i);
            }),
        },
        {
          speed: 0.54,
          ...hills(6, 18, 11, [3, 5, 2]),
          rim: true,
          tall: 160,
          on: (c, q, put) =>
            put(6, 100, (x, y, i) => {
              if (i % 3 !== 1) return cherry(c, q, 3, x, y, 112 + hash(i) * 40, i);
              // A red gate on the path.
              c.fillStyle = q.tone("#c8324a", 3);
              c.beginPath();
              c.rect(x - 27, y - 66, 7, 74);
              c.rect(x + 20, y - 66, 7, 74);
              c.rect(x - 34, y - 54, 68, 6);
              c.moveTo(x - 46, y - 78);
              c.quadraticCurveTo(x, y - 70, x + 46, y - 78);
              c.lineTo(x + 43, y - 66);
              c.quadraticCurveTo(x, y - 60, x - 43, y - 66);
              c.closePath();
              c.fill();
            }),
        },
      ] as Layer[];
    })(),
  },

  // Islands adrift above the clouds, water falling off their edges.
  "sky-islands": {
    name: "sky-islands",
    sky: ["#2f7fd8", "#7fc2f2", "#fff0d6"],
    sun: "255 250 224",
    at: [110, 170, 32],
    land: ["#cfe6fa", "#e4f0fc", "#dcebfb", "#f3f8ff", "#ffffff"],
    dark: "#9ab8e0",
    mote: "#ffffff",
    motes: "dust",
    ground: "#f4f8ff",
    lip: "#ffffff",
    cloud: "#ffffff",
    layers: (() => {
      const island = (c: Ctx, q: Scape, depth: number, x: number, y: number, w: number, i: number) => {
        // The waterfall first, so the island sits on top of it.
        const water = c.createLinearGradient(0, y, 0, y + w * 1.7);
        water.addColorStop(0, withAlpha("#e6f8ff", 0.95));
        water.addColorStop(1, withAlpha("#e6f8ff", extras(c).cut ? 0.9 : 0));
        c.fillStyle = water;
        c.beginPath();
        c.moveTo(x + w * 0.2, y);
        c.lineTo(x + w * 0.31, y);
        c.lineTo(x + w * 0.35, y + w * (extras(c).cut ? 0.95 : 1.7));
        c.lineTo(x + w * 0.17, y + w * (extras(c).cut ? 0.95 : 1.7));
        c.closePath();
        c.fill();
        const rock = c.createLinearGradient(x - w * 0.5, y, x + w * 0.4, y + w * 0.6);
        rock.addColorStop(0, q.tone("#c89a72", depth));
        rock.addColorStop(0.5, q.tone("#94664e", depth));
        rock.addColorStop(1, q.tone("#5a3e4c", depth));
        c.fillStyle = rock;
        poly(c, [x - w * 0.5, y, x + w * 0.5, y, x + w * 0.42, y + w * 0.16, x + w * 0.24, y + w * 0.3, x + w * 0.12, y + w * 0.62, x, y + w * 0.78, x - w * 0.1, y + w * 0.5, x - w * 0.26, y + w * 0.36, x - w * 0.42, y + w * 0.14]);
        c.fillStyle = q.tone("#5fae4e", depth);
        c.beginPath();
        c.moveTo(x - w * 0.54, y + 2);
        c.quadraticCurveTo(x - w * 0.3, y - w * 0.13, x, y - w * 0.09);
        c.quadraticCurveTo(x + w * 0.32, y - w * 0.12, x + w * 0.54, y + 2);
        for (let k = 0; k < 6; k += 1) c.quadraticCurveTo(x + w * (0.45 - k * 0.18), y + w * (0.06 + hash(i + k) * 0.08), x + w * (0.36 - k * 0.18), y + 3);
        c.closePath();
        c.fill();
        for (const [dx, h] of [[-0.28, 0.42], [-0.1, 0.56], [0.1, 0.34]]) {
          c.fillStyle = q.tone("#2f7a56", depth);
          pine(c, x + dx * w, y - w * 0.06, h * w);
          c.fillStyle = q.tone("#6cc07a", depth);
          pineSide(c, x + dx * w, y - w * 0.06, h * w);
        }
        if (i % 3) return;
        c.fillStyle = q.tone("#fff6e4", depth);
        c.fillRect(x + w * 0.33, y - w * 0.24, w * 0.16, w * 0.2);
        c.fillStyle = q.tone("#d9573f", depth);
        poly(c, [x + w * 0.3, y - w * 0.23, x + w * 0.41, y - w * 0.36, x + w * 0.52, y - w * 0.23]);
      };
      return [
        { speed: 0.06, ...banks(120, 70, 2, 7) },
        { speed: 0.13, top: 190, tall: 40, bob: 3, on: (c, q, put) => put(4, 60, (x, _, i) => island(c, q, 0, x, 225 + hash(i * 3) * 130, 62 + hash(i) * 26, i)) },
        { speed: 0.2, ...banks(62, 60, 5, 9), rim: true },
        { speed: 0.28, top: 220, tall: 60, bob: 5, on: (c, q, put) => put(3, 90, (x, _, i) => island(c, q, 2, x, 280 + hash(i * 5) * 110, 112 + hash(i) * 36, i)) },
        { speed: 0.5, ...banks(8, 50, 8, 11), rim: true },
      ] as Layer[];
    })(),
  },

  // A garden at night, seen by something very small: ferns like trees, lantern flowers and a huge moon.
  "moonlit-garden": {
    name: "moonlit-garden",
    sky: ["#081531", "#1d4a68", "#6fb3b0"],
    sun: "240 248 226",
    at: [344, 176, 58],
    land: ["#3b7d88", "#235a6b", "#123c4e", "#092431"],
    dark: "#04141d",
    mote: "#dcff8a",
    motes: "fireflies",
    ground: "#1c5347",
    lip: "#7cc99a",
    stars: true,
    cloud: "",
    grass: 17,
    near: "grass",
    back(c, q) {
      if (extras(c).cut || q.place === 4 || q.place === 1) return;
      // Dark seas on the moon.
      const [x, y, r] = q.at;
      c.save();
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.clip();
      for (const [dx, dy, size] of [[-0.4, -0.36, 0.34], [0.22, -0.26, 0.26], [-0.5, 0.12, 0.24], [0.44, 0.1, 0.2], [-0.12, 0.24, 0.2], [0.16, 0.56, 0.16]]) {
        c.fillStyle = "rgba(122, 158, 164, 0.32)";
        dot(c, x + dx * r, y + dy * r, size * r);
        dot(c, x + (dx + 0.08) * r, y + (dy + 0.07) * r, size * r * 0.72);
      }
      c.restore();
    },
    layers: (() => {
      const leafy = (c: Ctx, x: number, y: number, l: number, w: number, a: number, bend: number) => {
        const [ex, ey] = [x + Math.cos(a) * l, y + Math.sin(a) * l];
        const [nx, ny] = [-Math.sin(a), Math.cos(a)];
        const [mx, my] = [(x + ex) / 2 + nx * bend, (y + ey) / 2 + ny * bend];
        c.moveTo(x, y);
        c.quadraticCurveTo(mx + nx * w, my + ny * w, ex, ey);
        c.quadraticCurveTo(mx - nx * w, my - ny * w, x, y);
      };
      /** Cow parsley from below: rays that open into a flat umbrella of small flower heads. */
      const umbel = (c: Ctx, x: number, y: number, h: number, i: number) => {
        const lean = (hash(i * 3) - 0.5) * h * 0.25;
        const s = h * 0.25;
        const [tx, ty] = [x + lean, y - h];
        c.beginPath();
        c.moveTo(x - 2.6, y + 8);
        c.quadraticCurveTo(x, y - h * 0.5, tx - 1.2, ty);
        c.lineTo(tx + 1.2, ty);
        c.quadraticCurveTo(x + 4, y - h * 0.5, x + 2.6, y + 8);
        for (let k = 0; k < 7; k += 1) {
          const a = -Math.PI / 2 + ((k - 3) / 3) * 1.12;
          const [px, py] = [tx + Math.cos(a) * s, ty + Math.sin(a) * s * 0.62];
          leafy(c, tx, ty, Math.hypot(px - tx, py - ty), 1.5, Math.atan2(py - ty, px - tx), 0);
          for (const [dx, dy, r] of [[-0.13, 0.02, 0.085], [0, -0.05, 0.1], [0.13, 0.02, 0.08]]) {
            c.moveTo(px + (dx + r) * s, py + dy * s);
            c.arc(px + dx * s, py + dy * s, r * s, 0, TAU);
          }
        }
        c.fill();
      };
      const fern = (c: Ctx, x: number, y: number, h: number, i: number) => {
        const lean = (i % 2 ? 1 : -1) * h * (0.3 + hash(i) * 0.2);
        const at = (t: number): [number, number] => [x + lean * t * t, y + 6 - h * (t - 0.2 * t * t * t)];
        c.beginPath();
        c.moveTo(...at(0));
        for (let t = 0.1; t <= 1.001; t += 0.1) c.lineTo(...at(t));
        for (let t = 1; t >= 0; t -= 0.1) c.lineTo(at(t)[0] + 2.6 * (1 - t) + 0.4, at(t)[1]);
        for (let k = 3; k < 19; k += 1) {
          const t = k / 19;
          const [px, py] = at(t);
          const size = h * 0.27 * Math.sin(Math.PI * Math.min(1, t * 0.88 + 0.14));
          const run = Math.atan2(-(1 - 0.6 * t * t) * h, 2 * lean * t);
          for (const side of [-1, 1]) leafy(c, px, py, size, size * 0.17, run + side * 1.1, side * -size * 0.12);
        }
        c.fill();
      };
      /** An arching stem with lantern flowers, the smaller sisters of the pillars. */
      const lantern = (c: Ctx, q: Scape, depth: number, x: number, y: number, h: number, i: number) => {
        const side = i % 2 ? 1 : -1;
        const at = (t: number): [number, number] => {
          const u = 1 - t;
          return [x + 3 * u * t * t * side * h * 0.1 + t * t * t * side * h * 0.5, y + 6 - (3 * u * u * t * h * 0.8 + 3 * u * t * t * h + t * t * t * h * 0.84)];
        };
        c.fillStyle = q.tone("#3f8a72", depth);
        c.beginPath();
        for (let t = 0; t <= 1.001; t += 0.05) c.lineTo(at(t)[0] - 1.6 * (1 - t) - 0.5, at(t)[1]);
        for (let t = 1; t >= -0.001; t -= 0.05) c.lineTo(at(t)[0] + 1.6 * (1 - t) + 0.5, at(t)[1] + 1);
        c.closePath();
        c.fill();
        for (let k = 0; k < 4; k += 1) {
          const [px, py] = at(0.6 + k * 0.13);
          const r = h * (0.066 - k * 0.008);
          const cy = py + r * 1.5;
          if (!extras(c).cut) {
            const halo = c.createRadialGradient(px, cy, 0, px, cy, r * 3.6);
            halo.addColorStop(0, "rgba(255, 190, 100, 0.5)");
            halo.addColorStop(1, "rgba(255, 170, 90, 0)");
            c.fillStyle = halo;
            dot(c, px, cy, r * 3.6);
          }
          const fill = c.createLinearGradient(0, cy - r, 0, cy + r * 1.3);
          fill.addColorStop(0, "#ff9a5c");
          fill.addColorStop(1, "#ffe9a0");
          c.fillStyle = fill;
          c.beginPath();
          c.moveTo(px, cy - r);
          c.bezierCurveTo(px + r * 1.3, cy - r * 0.8, px + r, cy + r * 0.7, px, cy + r * 1.4);
          c.bezierCurveTo(px - r, cy + r * 0.7, px - r * 1.3, cy - r * 0.8, px, cy - r);
          c.fill();
        }
      };
      return [
        {
          speed: 0.06,
          ...hills(70, 20, 3),
          tall: 370,
          on: (c, q, put) => {
            put(12, 90, standing(q, 0, (x, y, i) => umbel(c, x, y, 150 + hash(i) * 170, i), c, 0.12));
            put(24, 40, (x, y, i) => {
              c.beginPath();
              leafy(c, x, y + 8, 110 + hash(i * 5) * 130, 5, -Math.PI / 2 + (hash(i) - 0.5) * 0.6, (hash(i * 7) - 0.5) * 60);
              c.fill();
            });
          },
        },
        {
          speed: 0.18,
          ...hills(36, 22, 7),
          rim: true,
          tall: 260,
          on: (c, q, put) => {
            put(12, 130, standing(q, 1, (x, y, i) => fern(c, x, y, 120 + hash(i) * 90, i), c, 0.1));
            put(6, 130, (x, y, i) => lantern(c, q, 1, x, y, 170 + hash(i * 3) * 80, i));
          },
        },
        {
          speed: 0.42,
          ...hills(8, 16, 12, [3, 5, 2]),
          rim: true,
          tall: 130,
          on: (c, q, put) => {
            put(12, 90, (x, y, i) => {
              // Broad leaves in a fan, each a little lighter than the one behind.
              for (let k = 0; k < 5; k += 1) {
                c.fillStyle = q.tone(["#0e4048", "#1c6a62", "#134f54", "#2a8070", "#185a5a"][k], 2);
                c.beginPath();
                leafy(c, x, y + 10, 62 + hash(i * 5 + k) * 44, 21, -Math.PI / 2 + (k - 2) * 0.5, (k - 2) * 5);
                c.fill();
              }
            });
            put(4, 60, (x0, y) => {
              for (const [dx, h] of [[0, 62], [27, 38], [-22, 30]]) {
                const x = x0 + dx;
                c.fillStyle = q.tone("#cfd8c4", 2);
                c.beginPath();
                c.moveTo(x - h * 0.1, y + 8);
                c.quadraticCurveTo(x - h * 0.03, y - h * 0.4, x - h * 0.07, y - h * 0.72);
                c.lineTo(x + h * 0.07, y - h * 0.72);
                c.quadraticCurveTo(x + h * 0.06, y - h * 0.3, x + h * 0.13, y + 8);
                c.fill();
                c.fillStyle = q.tone("#d8647e", 2);
                c.beginPath();
                c.moveTo(x - h * 0.44, y - h * 0.58);
                c.bezierCurveTo(x - h * 0.38, y - h * 1.12, x + h * 0.38, y - h * 1.12, x + h * 0.44, y - h * 0.58);
                c.quadraticCurveTo(x, y - h * 0.74, x - h * 0.44, y - h * 0.58);
                c.fill();
                c.fillStyle = q.tone("#ffe6dc", 2);
                for (const [px, py, r] of [[-0.2, -0.76, 0.06], [0.05, -0.88, 0.075], [0.24, -0.74, 0.05]]) dot(c, x + px * h, y + py * h, r * h);
              }
            });
          },
        },
      ] as Layer[];
    })(),
  },

  // An old house on its hill, bare trees, and a graveyard before the gate.
  "haunted-manor": {
    name: "haunted-manor",
    sky: ["#130b2c", "#432a68", "#a2608c"],
    sun: "250 236 190",
    at: [336, 158, 46],
    land: ["#68457f", "#452d66", "#2b1c49", "#170f2e"],
    dark: "#0b0719",
    mote: "#a6ecff",
    motes: "fireflies",
    ground: "#2d2347",
    lip: "#8f78b4",
    stars: true,
    cloud: "#b58ac8",
    grass: 13,
    near: "grass",
    layers: (() => {
      const bare = (c: Ctx, x: number, y: number, h: number, i: number) => {
        // One crooked trunk that keeps dividing.
        c.beginPath();
        const grow = (px: number, py: number, a: number, l: number, w: number, deep: number) => {
          const [ex, ey] = [px + Math.cos(a) * l, py + Math.sin(a) * l];
          const [nx, ny] = [-Math.sin(a), Math.cos(a)];
          const bend = (hash(i * 13 + deep * 7 + l) - 0.5) * l * 0.4;
          const [mx, my] = [(px + ex) / 2 + nx * bend, (py + ey) / 2 + ny * bend];
          c.moveTo(px + nx * w, py + ny * w);
          c.quadraticCurveTo(mx + nx * w * 0.8, my + ny * w * 0.8, ex + nx * w * 0.5, ey + ny * w * 0.5);
          c.lineTo(ex - nx * w * 0.5, ey - ny * w * 0.5);
          c.quadraticCurveTo(mx - nx * w * 0.8, my - ny * w * 0.8, px - nx * w, py - ny * w);
          c.closePath();
          if (!deep) return;
          const open = 0.42 + hash(i * 5 + deep) * 0.3;
          grow(ex, ey, a - open, l * 0.68, w * 0.56, deep - 1);
          grow(ex, ey, a + open * 0.8, l * 0.74, w * 0.56, deep - 1);
        };
        grow(x, y + 8, -Math.PI / 2 + (hash(i * 3) - 0.5) * 0.4, h * 0.42, h * 0.045, 4);
        c.fill();
      };
      const roof = (c: Ctx, x: number, y: number, w: number, h: number) => {
        // A tall roof that curves in, with a spike.
        c.beginPath();
        c.moveTo(x - w / 2 - 5, y);
        c.quadraticCurveTo(x - w * 0.16, y - h * 0.32, x - 1.4, y - h);
        c.lineTo(x, y - h - 13);
        c.lineTo(x + 1.4, y - h);
        c.quadraticCurveTo(x + w * 0.16, y - h * 0.32, x + w / 2 + 5, y);
        c.closePath();
        c.fill();
      };
      const pane = (c: Ctx, x: number, y: number, w: number, h: number) => {
        c.moveTo(x - w / 2, y);
        c.lineTo(x - w / 2, y - h * 0.62);
        c.quadraticCurveTo(x - w / 2, y - h, x, y - h);
        c.quadraticCurveTo(x + w / 2, y - h, x + w / 2, y - h * 0.62);
        c.lineTo(x + w / 2, y);
        c.closePath();
      };
      const manor = (c: Ctx, q: Scape, x: number, y: number) => {
        const [wall, side, tile] = [q.tone("#4d3370", 1), q.tone("#38234f", 1), q.tone("#221538", 1)];
        const box = (color: string, bx: number, w: number, h: number) => {
          c.fillStyle = color;
          c.fillRect(x + bx - w / 2, y - h, w, h + 14);
        };
        box(side, 58, 58, 78);
        box(wall, -4, 74, 92);
        box(side, -54, 34, 128);
        box(wall, 24, 26, 150);
        c.fillStyle = tile;
        // The wing's broken roof, the main gable and both towers.
        poly(c, [x + 24, y - 76, x + 40, y - 112, x + 82, y - 106, x + 94, y - 76]);
        poly(c, [x - 48, y - 90, x - 6, y - 142, x + 38, y - 90]);
        roof(c, x - 54, y - 126, 34, 62);
        roof(c, x + 24, y - 148, 28, 76);
        c.fillRect(x + 62, y - 134, 9, 30);
        c.fillStyle = withAlpha("#ffd36a", 0.96);
        c.beginPath();
        for (const [px, py, w, h] of [[-24, -52, 10, 20], [-4, -52, 10, 20], [-24, -16, 10, 20], [-54, -92, 9, 20], [24, -116, 9, 22], [54, -44, 10, 18], [72, -44, 10, 18], [54, -10, 10, 16]]) pane(c, x + px, y + py, w, h);
        c.moveTo(x + 1, y - 108);
        c.arc(x - 5, y - 108, 6.5, 0, TAU);
        c.fill();
        c.fillStyle = tile;
        c.beginPath();
        pane(c, x - 2, y + 12, 16, 32);
        c.fill();
        for (const [px, py, h] of [[-24, -52, 20], [-4, -52, 20], [-24, -16, 20], [54, -44, 18], [72, -44, 18], [54, -10, 16]]) {
          c.fillRect(x + px - 0.7, y + py - h, 1.4, h);
          c.fillRect(x + px - 5, y + py - h * 0.5, 10, 1.4);
        }
        // An overgrown hedge hides where the walls meet the hill.
        c.fillStyle = q.tone("#2a1a47", 1);
        c.beginPath();
        for (let k = 0; k < 17; k += 1) {
          const [bx, br] = [x - 92 + k * 12, 10 + hash(k * 7) * 7];
          if (Math.abs(bx - x + 2) < 9) continue;
          c.moveTo(bx + br, y + 13);
          c.arc(bx, y + 13, br, 0, TAU);
        }
        c.fill();
      };
      return [
        { speed: 0.05, ...hills(140, 54, 2, [1, 3, 5]), tall: 90, on: (c, q, put) => put(24, 30, standing(q, 0, (x, y, i) => pine(c, x, y + 6, 34 + hash(i) * 40), c)) },
        {
          speed: 0.1,
          top: 60,
          bob: 5,
          on: (c, q, put) =>
            put(12, 30, (x, _, i) => {
              // Bats, in loose groups.
              const [y, s] = [90 + (i % 4) * 34 + hash(i) * 40, 6 + hash(i * 3) * 6];
              const lift = (hash(i * 7) - 0.3) * s;
              c.fillStyle = q.tone("#1c1033", 1);
              c.beginPath();
              c.moveTo(x - s * 2, y - lift);
              c.quadraticCurveTo(x - s, y - s * 0.9 - lift * 0.4, x - s * 0.34, y - s * 0.1);
              c.lineTo(x - s * 0.24, y - s * 0.55);
              c.lineTo(x, y - s * 0.24);
              c.lineTo(x + s * 0.24, y - s * 0.55);
              c.lineTo(x + s * 0.34, y - s * 0.1);
              c.quadraticCurveTo(x + s, y - s * 0.9 - lift * 0.4, x + s * 2, y - lift);
              c.quadraticCurveTo(x + s * 1.3, y - s * 0.1, x + s * 1.1, y + s * 0.42);
              c.quadraticCurveTo(x + s * 0.5, y, x, y + s * 0.6);
              c.quadraticCurveTo(x - s * 0.5, y, x - s * 1.1, y + s * 0.42);
              c.quadraticCurveTo(x - s * 1.3, y - s * 0.1, x - s * 2, y - lift);
              c.fill();
            }),
        },
        {
          speed: 0.17,
          land: 1,
          ...along([[0.02, 0.2], [0.12, 0.85], [0.22, 1], [0.33, 1], [0.42, 0.7], [0.55, 0.15], [0.7, 0.55], [0.84, 0.4]], 62, 74),
          rim: true,
          tall: 235,
          on: (c, q, put) => {
            put(24, 60, standing(q, 1, (x, y, i) => bare(c, x, y, 46 + hash(i) * 44, i), c, 0.5));
            put(1, 120, (x, y) => manor(c, q, x, y + 10), 265);
          },
        },
        {
          speed: 0.36,
          land: 2,
          ...hills(30, 24, 9),
          rim: true,
          tall: 170,
          on: (c, q, put) => put(12, 110, standing(q, 2, (x, y, i) => bare(c, x, y, 110 + hash(i) * 60, i + 4), c, 0.3)),
        },
        {
          speed: 0.56,
          land: 3,
          ...hills(5, 10, 11, [3, 5, 2]),
          tall: 74,
          on: (c, q, put) => {
            put(24, 40, (x, y, i) => {
              // The iron fence, with a gap here and there.
              if (hash(i * 11) > 0.72) return;
              c.fillStyle = q.tone("#1a1233", 3);
              c.beginPath();
              c.rect(x - 22, y - 30, 44, 2.4);
              c.rect(x - 22, y - 9, 44, 2.4);
              for (let k = 0; k < 5; k += 1) {
                const px = x - 19 + k * 9;
                c.rect(px - 1, y - 38, 2, 46);
                c.moveTo(px, y - 46);
                c.lineTo(px + 3, y - 38);
                c.lineTo(px, y - 34);
                c.lineTo(px - 3, y - 38);
                c.closePath();
              }
              c.fill();
            });
            put(12, 40, (x, y, i) => {
              if (hash(i * 5) < 0.25) return;
              const [w, h] = [24 + hash(i) * 8, 34 + hash(i * 3) * 16];
              c.save();
              c.translate(x, y + 6);
              c.rotate((hash(i * 7) - 0.5) * 0.24);
              const stone = c.createLinearGradient(-w / 2, 0, w / 2, 0);
              stone.addColorStop(0, q.tone("#a596c4", 3));
              stone.addColorStop(1, q.tone("#54457a", 3));
              c.fillStyle = stone;
              c.beginPath();
              if (i % 3) {
                c.moveTo(-w / 2, 6);
                c.lineTo(-w / 2, -h * 0.62);
                c.quadraticCurveTo(-w / 2, -h, 0, -h);
                c.quadraticCurveTo(w / 2, -h, w / 2, -h * 0.62);
                c.lineTo(w / 2, 6);
              } else {
                const t = w * 0.15;
                for (const [px, py] of [[-t, 6], [-t, -h * 0.5], [-w * 0.45, -h * 0.5], [-w * 0.45, -h * 0.76], [-t, -h * 0.76], [-t, -h * 1.1], [t, -h * 1.1], [t, -h * 0.76], [w * 0.45, -h * 0.76], [w * 0.45, -h * 0.5], [t, -h * 0.5], [t, 6]]) c.lineTo(px, py);
              }
              c.closePath();
              c.fill();
              if (i % 3) {
                c.fillStyle = q.tone("#4a3c6c", 3);
                for (let k = 0; k < 3; k += 1) c.fillRect(-w * 0.26, -h * (0.7 - k * 0.15), w * (0.52 - k * 0.1), 2);
              }
              c.restore();
            });
          },
        },
      ] as Layer[];
    })(),
  },

  // Brass roofs and chimneys in golden smoke, airships between the towers.
  "brass-city": {
    name: "brass-city",
    sky: ["#4a3448", "#b8694c", "#f8c878"],
    sun: "255 238 186",
    at: [318, 352, 50],
    land: ["#d39a66", "#a4643f", "#6d3d34", "#3c2229"],
    dark: "#1e1118",
    mote: "#ffe2a0",
    motes: "dust",
    ground: "#4d2c2a",
    lip: "#e0a552",
    cloud: "#ffe2b8",
    near: "rocks",
    layers: (() => {
      const lit = (c: Ctx, x: number, w: number, a: string, b: string) => {
        const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
        g.addColorStop(0, a);
        g.addColorStop(1, b);
        return g;
      };
      const cog = (c: Ctx, x: number, y: number, r: number, teeth: number) => {
        c.beginPath();
        for (let i = 0; i < teeth * 4; i += 1) {
          const [a, rr] = [((i + 0.5) / (teeth * 4)) * TAU, i % 4 < 2 ? r : r * 0.82];
          if (i) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
          else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        c.closePath();
        c.fill();
      };
      const house = (c: Ctx, q: Scape, depth: number, x: number, y: number, w: number, h: number, i: number) => {
        const [bright, wall, dark, brass] = [["#e6b27a", "#c98a5a", "#a76c4a", "#f2cc8a"], ["#c98450", "#94583a", "#673a2e", "#efb75e"], ["#96573f", "#643830", "#3c2129", "#dc9a48"], ["#5e3530", "#3c2228", "#20131c", "#b67a38"]][depth].map((color) => q.tone(color, depth));
        const top = y - h;
        c.fillStyle = lit(c, x, w, bright, wall);
        c.fillRect(x - w / 2, top, w, h + 12);
        const kind = i % 4;
        // Dome, stepped tower, chimney stacks or a pitched roof.
        if (kind === 0) {
          c.fillStyle = lit(c, x, w, brass, dark);
          c.beginPath();
          c.moveTo(x - w * 0.56, top + 2);
          c.bezierCurveTo(x - w * 0.54, top - w * 0.6, x - w * 0.16, top - w * 0.62, x, top - w * 0.88);
          c.bezierCurveTo(x + w * 0.16, top - w * 0.62, x + w * 0.54, top - w * 0.6, x + w * 0.56, top + 2);
          c.closePath();
          c.fill();
          c.fillStyle = dark;
          c.fillRect(x - 1, top - w * 1.12, 2, w * 0.28);
          c.fillRect(x - w * 0.58, top - 1, w * 1.16, 4);
        } else if (kind === 1) {
          c.fillStyle = dark;
          for (const [dx, tall] of [[-0.3, 0.46], [0.02, 0.7], [0.3, 0.36]]) {
            c.fillRect(x + dx * w - w * 0.07, top - tall * w, w * 0.14, tall * w + 2);
            c.fillStyle = brass;
            c.fillRect(x + dx * w - w * 0.1, top - tall * w - 3, w * 0.2, 4);
            c.fillStyle = dark;
          }
          c.fillRect(x - w * 0.54, top - 1, w * 1.08, 4);
        } else if (kind === 2) {
          c.fillStyle = dark;
          poly(c, [x - w * 0.6, top + 2, x - w * 0.22, top - w * 0.5, x + w * 0.22, top - w * 0.5, x + w * 0.6, top + 2]);
          c.fillStyle = brass;
          c.fillRect(x - w * 0.24, top - w * 0.53, w * 0.48, 3);
        } else {
          c.fillStyle = dark;
          poly(c, [x - w * 0.58, top + 2, x, top - w * 0.72, x + w * 0.58, top + 2]);
          c.fillStyle = brass;
          cog(c, x, top - w * 0.22, w * 0.17, 8);
        }
        if (!depth) return;
        c.fillStyle = withAlpha("#ffe08c", 0.95);
        c.beginPath();
        const s = w / (depth === 1 ? 5.2 : 4.6);
        for (let wy = top + s * 0.7; wy < y - s; wy += s * 1.75)
          for (let k = 0; k < 3; k += 1)
            if (hash(i * 31 + k * 7 + wy) > 0.42) {
              const wx = x - w * 0.32 + k * w * 0.32;
              c.moveTo(wx - s * 0.32, wy + s);
              c.lineTo(wx - s * 0.32, wy + s * 0.3);
              c.quadraticCurveTo(wx, wy - s * 0.2, wx + s * 0.32, wy + s * 0.3);
              c.lineTo(wx + s * 0.32, wy + s);
              c.closePath();
            }
        c.fill();
      };
      const clock = (c: Ctx, q: Scape, x: number, y: number) => {
        const [bright, wall, dark, brass] = ["#dc9a60", "#96583c", "#5a312b", "#f6c46c"].map((color) => q.tone(color, 1));
        c.fillStyle = lit(c, x, 60, bright, wall);
        c.fillRect(x - 27, y - 206, 54, 226);
        c.fillStyle = dark;
        poly(c, [x - 36, y - 204, x - 9, y - 262, x - 3, y - 300, x + 3, y - 300, x + 9, y - 262, x + 36, y - 204]);
        c.fillStyle = brass;
        c.fillRect(x - 33, y - 208, 66, 6);
        c.fillRect(x - 30, y - 136, 60, 5);
        c.fillStyle = dark;
        dot(c, x, y - 170, 25);
        c.fillStyle = brass;
        dot(c, x, y - 170, 22.5);
        c.fillStyle = "#fff4cf";
        dot(c, x, y - 170, 18.5);
        c.fillStyle = q.tone("#4a2826", 1);
        for (let k = 0; k < 12; k += 1) dot(c, x + Math.sin((k / 12) * TAU) * 15, y - 170 - Math.cos((k / 12) * TAU) * 15, k % 3 ? 0.9 : 1.7);
        poly(c, [x - 1.6, y - 168, x + 1.6, y - 168, x + 0.7, y - 184, x - 0.7, y - 184]);
        poly(c, [x - 1, y - 171.6, x - 1, y - 168.4, x + 11, y - 164, x + 11.6, y - 165.4]);
        c.fillStyle = withAlpha("#ffe08c", 0.95);
        c.beginPath();
        for (let row = 0; row < 4; row += 1) for (const dx of [-13, 0, 13]) c.roundRect(x + dx - 3, y - 120 + row * 27, 6, 14, [3, 3, 0, 0]);
        c.fill();
      };
      const airship = (c: Ctx, q: Scape, x: number, y: number, s: number, i: number) => {
        const [a, b, d] = [["#f3d09a", "#b8693f", "#6a3530"], ["#d98a6a", "#97413c", "#5a2630"]][i % 2].map((color) => q.tone(color, 1));
        c.fillStyle = d;
        poly(c, [x - s * 0.82, y, x - s * 1.22, y - s * 0.34, x - s * 1.12, y, x - s * 1.22, y + s * 0.34]);
        const skin = c.createLinearGradient(0, y - s * 0.4, 0, y + s * 0.4);
        skin.addColorStop(0, a);
        skin.addColorStop(1, b);
        c.fillStyle = skin;
        c.beginPath();
        c.moveTo(x - s * 1.06, y);
        c.bezierCurveTo(x - s * 0.7, y - s * 0.5, x + s * 0.55, y - s * 0.52, x + s, y);
        c.bezierCurveTo(x + s * 0.55, y + s * 0.52, x - s * 0.7, y + s * 0.5, x - s * 1.06, y);
        c.fill();
        c.fillStyle = withAlpha(d, 0.9);
        c.beginPath();
        c.ellipse(x - s * 0.05, y, s * 0.95, s * 0.055, 0, 0, TAU);
        c.rect(x - s * 0.34, y + s * 0.37, s * 0.03, s * 0.2);
        c.rect(x + s * 0.24, y + s * 0.37, s * 0.03, s * 0.2);
        c.fill();
        c.beginPath();
        c.moveTo(x - s * 0.42, y + s * 0.5);
        c.lineTo(x + s * 0.4, y + s * 0.5);
        c.lineTo(x + s * 0.28, y + s * 0.7);
        c.lineTo(x - s * 0.32, y + s * 0.7);
        c.closePath();
        c.fill();
        c.fillStyle = "#ffe08c";
        for (let k = 0; k < 4; k += 1) c.fillRect(x - s * 0.28 + k * s * 0.15, y + s * 0.54, s * 0.08, s * 0.07);
      };
      const street = (speed: number, base: number, depth: number, count: number, w: number, low: number, high: number): Layer => ({
        speed,
        land: depth,
        ...hills(base, 0, 1),
        tall: high + 90,
        on: (c, q, put) => put(count, w * 1.4, (x, y, i) => house(c, q, depth, x, y, w * (0.75 + hash(i * 3) * 0.5), low + hash(i * 5) * (high - low), i)),
      });
      const mid = street(0.17, 26, 1, 24, 40, 60, 190);
      return [
        street(0.06, 62, 0, 24, 42, 80, 220),
        { speed: 0.1, top: 70, tall: 40, bob: 5, on: (c, q, put) => put(4, 90, (x, _, i) => airship(c, q, x, 118 + (i % 3) * 58, 38 + hash(i) * 26, i)) },
        {
          ...mid,
          tall: 330,
          on: (c, q, put) => {
            mid.on?.(c, q, put);
            put(1, 60, (x, y) => clock(c, q, x, y), 350);
          },
        },
        street(0.32, 8, 2, 12, 68, 50, 150),
        {
          speed: 0.54,
          land: 3,
          ...hills(0, 0, 1),
          tall: 130,
          on: (c, q, put) => {
            put(12, 80, (x, y, i) => {
              // Pipes with valves, and wheels half sunk in the ground.
              const [dark, brass] = [q.tone("#3a2027", 3), q.tone("#a86d34", 3)];
              if (i % 3 === 0) {
                c.fillStyle = brass;
                cog(c, x, y + 4, 40 + hash(i) * 16, 14);
                c.fillStyle = dark;
                dot(c, x, y + 4, 24);
                c.fillStyle = brass;
                dot(c, x, y + 4, 9);
                return;
              }
              const h = 34 + hash(i * 3) * 56;
              c.fillStyle = lit(c, x, 16, brass, dark);
              c.beginPath();
              c.moveTo(x - 7, y + 8);
              c.lineTo(x - 7, y - h);
              c.quadraticCurveTo(x - 7, y - h - 20, x + 13, y - h - 20);
              c.lineTo(x + 40, y - h - 20);
              c.lineTo(x + 40, y - h - 6);
              c.lineTo(x + 14, y - h - 6);
              c.quadraticCurveTo(x + 7, y - h - 6, x + 7, y - h);
              c.lineTo(x + 7, y + 8);
              c.closePath();
              c.fill();
              c.fillStyle = q.tone("#d99c48", 3);
              c.fillRect(x - 10, y - h * 0.5, 20, 6);
              c.fillRect(x + 36, y - h - 23, 6, 20);
              cog(c, x, y - h * 0.5 - 9, 8, 6);
            });
          },
        },
      ] as Layer[];
    })(),
  },

  // A burning mountain, broken temples and something with wings in the smoke.
  "dragon-peak": {
    name: "dragon-peak",
    sky: ["#200f2b", "#7c2838", "#f58a48"],
    sun: "255 214 140",
    at: [88, 372, 34],
    land: ["#9c4448", "#6a2b3d", "#43192f", "#230e1f"],
    dark: "#12060f",
    mote: "#ffb04a",
    motes: "embers",
    ground: "#3a1826",
    lip: "#c4583c",
    cloud: "#c8685a",
    near: "rocks",
    layers: (() => {
      const volcano = (c: Ctx, q: Scape, x: number, y: number) => {
        const top = y - 232;
        const pen = extras(c).cut;
        // Smoke, lit from below.
        for (const [dx, dy, r, color] of [[60, -96, 44, "#5a2a3c"], [18, -70, 38, "#74333f"], [96, -124, 40, "#4a2236"], [-8, -34, 26, "#b8533f"], [12, -44, 22, "#d9703f"]] as const) {
          c.fillStyle = q.tone(color, 0);
          dot(c, x + dx, top + dy, r);
          dot(c, x + dx + r * 0.7, top + dy + r * 0.3, r * 0.72);
        }
        if (!pen) {
          const glow = c.createRadialGradient(x, top, 4, x, top, 120);
          glow.addColorStop(0, "rgba(255, 190, 90, 0.8)");
          glow.addColorStop(1, "rgba(255, 110, 50, 0)");
          c.fillStyle = glow;
          c.fillRect(x - 120, top - 120, 240, 240);
        }
        const side = c.createLinearGradient(x - 120, 0, x + 130, 0);
        side.addColorStop(0, q.tone("#a84a48", 0));
        side.addColorStop(1, q.tone("#5a2438", 0));
        c.fillStyle = side;
        c.beginPath();
        c.moveTo(x - 235, y + 60);
        c.quadraticCurveTo(x - 90, y - 50, x - 36, top + 2);
        c.lineTo(x - 18, top + 8);
        c.lineTo(x + 2, top + 1);
        c.lineTo(x + 20, top + 9);
        c.lineTo(x + 40, top);
        c.quadraticCurveTo(x + 100, y - 50, x + 240, y + 60);
        c.closePath();
        c.fill();
        // Lava spills over the lowest lip and finds its way down, splitting as it goes.
        const stream = (points: readonly (readonly [number, number, number])[], k: number) => {
          c.beginPath();
          const side = (n: number, dir: number): [number, number] => [x + points[n][0] + dir * points[n][2] * k, top + points[n][1]];
          c.moveTo(...side(0, -1));
          const run = (dir: number, order: number[]) => {
            for (let j = 1; j < order.length; j += 1) {
              const [px, py] = side(order[j - 1], dir);
              const [ex, ey] = side(order[j], dir);
              c.bezierCurveTo(px, py + (ey - py) * 0.55, ex, ey - (ey - py) * 0.45, ex, ey);
            }
          };
          const order = points.map((_, n) => n);
          run(-1, order);
          c.lineTo(...side(points.length - 1, 1));
          run(1, order.reverse());
          c.closePath();
          c.fill();
        };
        for (const [color, k] of [["#ff6a2a", 1], ["#ffd676", 0.42]] as const) {
          c.fillStyle = color;
          stream([[2, 3, 17], [4, 26, 7], [-8, 58, 5.5], [6, 92, 6], [-4, 128, 4.5], [10, 168, 4], [2, 216, 1]], k);
          stream([[-7, 56, 4], [-24, 84, 3.6], [-22, 116, 3.4], [-40, 150, 2.6], [-38, 184, 0.6]], k);
          stream([[5, 90, 4], [25, 118, 3.4], [22, 144, 3], [42, 184, 2.4], [40, 212, 0.6]], k);
        }
        c.fillStyle = "#ffb04e";
        c.beginPath();
        c.ellipse(x + 2, top + 5, 24, 4, 0, 0, TAU);
        c.fill();
      };
      const dragon = (c: Ctx, q: Scape, x: number, y: number, s: number) => {
        c.fillStyle = q.tone("#2a0f1d", 1);
        const to = (px: number, py: number): [number, number] => [x + px * s, y + py * s];
        // Horned head, long neck, body and a tail with a barb.
        c.beginPath();
        c.moveTo(...to(1.62, -0.3));
        c.lineTo(...to(1.34, -0.46));
        c.lineTo(...to(1.0, -0.66));
        c.lineTo(...to(1.14, -0.4));
        c.bezierCurveTo(...to(0.86, -0.36), ...to(0.72, -0.12), ...to(0.36, -0.14));
        c.bezierCurveTo(...to(-0.2, -0.2), ...to(-0.7, 0.02), ...to(-1.1, 0.2));
        c.bezierCurveTo(...to(-1.5, 0.36), ...to(-1.8, 0.24), ...to(-2.02, 0));
        c.lineTo(...to(-2.3, -0.02));
        c.lineTo(...to(-2.12, 0.26));
        c.bezierCurveTo(...to(-1.8, 0.5), ...to(-1.4, 0.5), ...to(-1.0, 0.36));
        c.bezierCurveTo(...to(-0.6, 0.24), ...to(-0.2, 0.26), ...to(0.24, 0.16));
        c.bezierCurveTo(...to(0.8, 0.06), ...to(0.94, -0.16), ...to(1.2, -0.2));
        c.closePath();
        c.fill();
        // Bat wings: an arm up to the claw, then three scallops back to the body.
        for (const [dx, k, lean] of [[0.34, 0.86, 0.5], [0, 1, 0]]) {
          const w = (px: number, py: number) => to(dx + (px + lean * -py * 0.5) * k, py * k - 0.06);
          c.beginPath();
          c.moveTo(...w(0.34, 0));
          c.quadraticCurveTo(...w(0.42, -0.7), ...w(0.06, -1.02));
          c.quadraticCurveTo(...w(-0.4, -1.4), ...w(-1.0, -1.5));
          c.quadraticCurveTo(...w(-0.86, -1.16), ...w(-1.12, -0.86));
          c.quadraticCurveTo(...w(-0.78, -0.9), ...w(-0.78, -0.46));
          c.quadraticCurveTo(...w(-0.5, -0.5), ...w(-0.34, 0.06));
          c.closePath();
          c.fill();
        }
      };
      const crags = peaks(12, 92, 78, 7);
      return [
        {
          speed: 0.04,
          ...hills(108, 22, 5),
          tall: 390,
          on: (c, q, put) =>
            put(1, 240, (x, y) => volcano(c, q, x, y), 296),
        },
        { speed: 0.09, top: 90, tall: 60, bob: 6, on: (c, q, put) => put(3, 70, (x, _, i) => dragon(c, q, x, 130 + i * 62, 22 + i * 7)) },
        {
          speed: 0.18,
          land: 1,
          ...crags,
          rim: true,
          tall: 20,
          on: (c, q, put) => {
            caps(put, c, 12, 7, crags, q.tone("#b0504a", 1), q.tone("#521f35", 1), 0.5);
            put(12, 60, (x, y, i) => {
              // Cracks with fire in them.
              if (hash(i * 3) < 0.4) return;
              c.fillStyle = "#ff8a3a";
              poly(c, [x - 1.6, y + 44, x + 2, y + 44, x + 6, y + 62, x + 1, y + 76, x + 5, y + 98, x - 3, y + 78, x, y + 62]);
            });
          },
        },
        {
          speed: 0.34,
          land: 2,
          ...hills(32, 26, 8, [2, 5, 3]),
          rim: true,
          tall: 150,
          on: (c, q, put) =>
            put(6, 90, (x, y, i) => {
              // What is left of a temple: columns, some with their beam.
              const [lit, dim, dark] = ["#b8625a", "#6d2f40", "#33142a"].map((color) => q.tone(color, 2));
              const tall = 74 + hash(i) * 34;
              const set = i % 2 ? [[-34, 1], [0, 1], [34, 1]] : [[-26, 0.62], [12, 1], [40, 0.34]];
              for (const [dx, k] of set) {
                const g = c.createLinearGradient(x + dx - 8, 0, x + dx + 8, 0);
                g.addColorStop(0, lit);
                g.addColorStop(1, dim);
                c.fillStyle = g;
                c.fillRect(x + dx - 7, y - tall * k, 14, tall * k + 34);
                c.fillStyle = dark;
                for (const fx of [-3, 1.6]) c.fillRect(x + dx + fx, y - tall * k + 4, 1.5, tall * k + 28);
                c.fillStyle = lit;
                if (k === 1) c.fillRect(x + dx - 10, y - tall - 6, 20, 7);
                else poly(c, [x + dx - 7, y - tall * k + 1, x + dx - 3, y - tall * k - 7, x + dx + 2, y - tall * k - 2, x + dx + 7, y - tall * k + 1]);
              }
              if (i % 2 === 0) return;
              c.fillStyle = dim;
              c.fillRect(x - 48, y - tall - 17, 96, 12);
              poly(c, [x - 52, y - tall - 17, x - 6, y - tall - 40, x + 16, y - tall - 30, x + 20, y - tall - 17]);
            }),
        },
        {
          speed: 0.56,
          land: 3,
          ...hills(2, 12, 12, [3, 5, 2]),
          tall: 110,
          on: (c, q, put) =>
            put(12, 70, (x, y, i) => {
              // Basalt, broken into posts, with embers between.
              const n = 3 + (i % 3);
              for (let k = 0; k < n; k += 1) {
                const [w, h] = [15, 26 + hash(i * 7 + k) * 56];
                const px = x + (k - n / 2) * 14;
                c.fillStyle = q.tone(["#3f1a2c", "#56242f", "#321427"][k % 3], 3);
                poly(c, [px, y + 8, px, y - h + 4, px + w * 0.6, y - h, px + w, y - h + 6, px + w, y + 8]);
                c.fillStyle = q.tone("#a84a3e", 3);
                poly(c, [px, y - h + 4, px + w * 0.6, y - h, px + w, y - h + 6, px + w * 0.4, y - h + 9]);
              }
              if (i % 2) return;
              c.fillStyle = "#ff9240";
              poly(c, [x - 2, y + 6, x - 4, y - 12, x, y - 24, x + 2, y - 10, x + 1, y + 6]);
            }),
        },
      ] as Layer[];
    })(),
    floor(c) {
      // Lava under the crust.
      for (const [color, w] of [["#ff6a2a", 3.4], ["#ffd06a", 1.3]] as const) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.lineJoin = "round";
        c.beginPath();
        for (let i = 0; i < 16; i += 1) {
          const x = i * 60 + hash(i) * 14;
          c.moveTo(x, 12 + hash(i * 3) * 10);
          c.lineTo(x + 16, 24 + hash(i * 5) * 12);
          c.lineTo(x + 30, 20 + hash(i * 7) * 10);
          c.lineTo(x + 46, 44 + hash(i * 11) * 16);
        }
        c.stroke();
      }
    },
  },

  // Steep old mountains in the mist, a red sun and leaning pines. This is the base for the art styles; the painting
  // itself is in flutter-painted.ts.
  "ink-peaks": {
    name: "ink-peaks",
    sky: ["#d9d2bd", "#eadfc4", "#f6ecd2"],
    sun: "196 62 40",
    at: [352, 186, 40],
    land: ["#c4c4b8", "#8f968f", "#5b625e", "#34393a"],
    dark: "#1c1e20",
    mote: "#5d5a50",
    motes: "none",
    ground: "#8d8468",
    lip: "#38352f",
    cloud: "",
    layers: (() => {
      /** Rounded steep heads that stand close together. */
      const heads = (count: number, base: number, low: number, high: number, seed: number) => {
        const list = Array.from({ length: count }, (_, i) => ({ x: ((i + 0.2 + hash(i + seed) * 0.6) / count) * RIDGE, h: low + hash(i * 3 + seed) * (high - low), w: 46 + hash(i * 5 + seed) * 44 }));
        return {
          top: GROUND - base - high - 6,
          height(x: number) {
            let top = low * 0.3;
            for (const p of list) {
              const d = Math.abs(((((x - p.x + RIDGE / 2) % RIDGE) + RIDGE) % RIDGE) - RIDGE / 2) / p.w;
              if (d < 2) top = Math.max(top, p.h / (1 + d ** 3.2 * 1.6));
            }
            return GROUND - base - top - Math.sin(x * TURN * 31) * 2;
          },
        };
      };
      const leaning = (c: Ctx, x: number, y: number, h: number, side: number) => {
        c.beginPath();
        c.moveTo(x - h * 0.045, y + 8);
        c.quadraticCurveTo(x - side * h * 0.05, y - h * 0.5, x + side * h * 0.26, y - h * 0.96);
        c.lineTo(x + side * h * 0.3, y - h * 0.94);
        c.quadraticCurveTo(x + side * h * 0.05, y - h * 0.46, x + h * 0.05, y + 8);
        for (const [dx, dy, r] of [[0.34, 0.95, 0.24], [-0.2, 0.7, 0.24], [0.48, 0.62, 0.26], [-0.24, 0.44, 0.22]]) {
          const [px, py] = [x + side * dx * h, y - dy * h];
          c.moveTo(px - r * h, py + h * 0.05);
          c.quadraticCurveTo(px - r * h * 0.5, py - h * 0.12, px, py - h * 0.1);
          c.quadraticCurveTo(px + r * h * 0.5, py - h * 0.12, px + r * h, py + h * 0.05);
          c.quadraticCurveTo(px, py + h * 0.01, px - r * h, py + h * 0.05);
        }
        c.fill();
      };
      return [
        { speed: 0.06, ...heads(7, 40, 110, 270, 3) },
        { speed: 0.14, ...heads(6, 10, 90, 220, 8), tall: 20, on: (c, q, put) => put(24, 20, standing(q, 1, (x, y, i) => tree(c, x, y, 7 + hash(i) * 6), c)) },
        { speed: 0.32, ...heads(8, 0, 34, 84, 5), rim: true, tall: 130, on: (c, q, put) => put(6, 90, standing(q, 3, (x, y, i) => leaning(c, x, y, 84 + hash(i) * 40, i % 2 ? 1 : -1), c, 0.1)) },
      ] as Layer[];
    })(),
  },
};
