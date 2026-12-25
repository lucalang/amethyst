import { mix, withAlpha } from "./engine";
import type { FruitTheme } from "./fruit-look";

/**
 * Fruit Slice's blades. A swipe becomes one smooth ribbon with a width of its own along the way; every blade is built on
 * that. Only plain shapes with plain colors, so each art style can redraw them.
 */

type Ctx = CanvasRenderingContext2D;
export type TrailPoint = { x: number; y: number; t: number };
/** A place on the ribbon: across it (nx, ny), how fresh it is, how far along from tail to tip, and its own fixed number. */
type Spot = { x: number; y: number; nx: number; ny: number; fresh: number; u: number; id: number; age: number };

const rnd = (i: number, salt = 0) => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** The swipe as a curve through its samples, in short even steps. */
function trace(points: TrailPoint[], now: number, ms: number): Spot[] {
  const out: Spot[] = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i += 1) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n - 1, i + 2)]];
    const long = Math.hypot(c.x - b.x, c.y - b.y);
    const cuts = Math.min(10, Math.max(1, Math.ceil(long / 9)));
    for (let k = i ? 1 : 0; k <= cuts; k += 1) {
      const t = k / cuts;
      const curve = (p0: number, p1: number, p2: number, p3: number) =>
        0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
      const at = b.t + (c.t - b.t) * t;
      out.push({ x: curve(a.x, b.x, c.x, d.x), y: curve(a.y, b.y, c.y, d.y), nx: 0, ny: 0, fresh: Math.max(0, 1 - (now - at) / ms), u: 0, id: Math.round(at) + k * 7, age: now - at });
    }
  }
  out.forEach((spot, i) => {
    const [a, b] = [out[Math.max(0, i - 1)], out[Math.min(out.length - 1, i + 1)]];
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    spot.nx = -(b.y - a.y) / long;
    spot.ny = (b.x - a.x) / long;
    spot.u = i / Math.max(1, out.length - 1);
  });
  return out;
}

/** How thick the ribbon is here: nothing at the tail, full near the tip, and a point at the very end. */
const swell = (s: Spot) => s.fresh * Math.min(1, s.u * 1.5) * Math.min(1, (1 - s.u) * 9 + 0.12);

/** A strip of the ribbon between two sides, in half widths from -1 to 1. */
function strip(c: Ctx, spots: Spot[], width: number, color: string, from: number | ((s: Spot) => number) = -1, to: number | ((s: Spot) => number) = 1) {
  const at = (side: number | ((s: Spot) => number), s: Spot) => (typeof side === "number" ? side : side(s)) * width * swell(s);
  c.fillStyle = color;
  c.beginPath();
  for (const s of spots) c.lineTo(s.x + s.nx * at(to, s), s.y + s.ny * at(to, s));
  for (let i = spots.length - 1; i >= 0; i -= 1) c.lineTo(spots[i].x + spots[i].nx * at(from, spots[i]), spots[i].y + spots[i].ny * at(from, spots[i]));
  c.closePath();
  c.fill();
}

/** Spots at fixed places of the swipe, about `gap` ms apart, so what grows there stays there. */
const every = (spots: Spot[], gap: number) => spots.filter((s, i) => i && Math.floor(s.id / gap) !== Math.floor(spots[i - 1].id / gap));

const poly = (c: Ctx, color: string, ...points: [number, number][]) => {
  c.fillStyle = color;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  c.fill();
};
const dot = (c: Ctx, x: number, y: number, r: number, color: string) => {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2);
  c.fill();
};

export function drawBlade(c: Ctx, points: TrailPoint[], now: number, ms: number, theme: FruitTheme) {
  if (points.length < 2) return;
  const spots = trace(points, now, ms);
  const tip = spots[spots.length - 1];
  if (!tip) return;
  const [fx, fy] = [tip.ny, -tip.nx];
  switch (theme.blade) {
    case "katana": {
      // Dark spine, bright edge, and the wavy temper line between them.
      strip(c, spots, 8, "#5d6b82");
      strip(c, spots, 8, "#aebdd2", -0.45, 1);
      strip(c, spots, 8, "#f6fbff", (s) => 0.35 + Math.sin(s.id * 0.16) * 0.16, 1);
      const glint = every(spots, 60).at(-1);
      if (glint) poly(c, withAlpha("#ffffff", glint.fresh), [glint.x - fx * 26, glint.y - fy * 26], [glint.x + glint.nx * 3, glint.y + glint.ny * 3], [glint.x + fx * 26, glint.y + fy * 26], [glint.x - glint.nx * 3, glint.y - glint.ny * 3]);
      return;
    }
    case "ink-brush": {
      // Every hair draws its own line; each runs dry at its own point, so the tail breaks up into streaks.
      const broad = (s: Spot) => 1 / Math.sqrt(Math.max(0.1, s.fresh));
      for (let i = 0; i < 9; i += 1) {
        const [side, dry] = [-1 + i * 0.222, 0.35 + rnd(i, 2) * 0.5];
        strip(c, spots, 12, "#17131f", (s) => side * broad(s), (s) => (side + 0.25 * Math.max(0.12, Math.min(1, (s.fresh / dry) ** 2))) * broad(s));
      }
      for (const s of every(spots, 14)) {
        const [side, far] = [rnd(s.id) < 0.5 ? -1 : 1, 11 + rnd(s.id, 2) * 13];
        dot(c, s.x + s.nx * side * far, s.y + s.ny * side * far, (0.8 + rnd(s.id, 3) * 2.4) * s.fresh, "#17131f");
      }
      return;
    }
    case "flame": {
      const tongues = every(spots, 13);
      for (const [size, color] of [[1, "#d92b12"], [0.72, "#ff7a1a"], [0.42, "#ffd34a"]] as const) {
        for (const s of tongues) {
          const long = (20 + rnd(s.id, 1) * 24 + Math.sin(now / 50 + s.id) * 5) * swell(s) * size;
          const wide = 11 * swell(s) * size;
          // Tongues lean back from the swipe and curl upward.
          const [ex, ey] = [s.x - fx * long * 0.9 + Math.sin(now / 70 + s.id) * 3, s.y - fy * long * 0.9 - long * 0.62];
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(s.x + fx * wide, s.y + fy * wide);
          c.quadraticCurveTo(s.x - fx * long * 0.1, s.y - long * 0.75, ex, ey);
          c.quadraticCurveTo(s.x - fx * long * 0.7, s.y - fy * long * 0.7 + wide * 0.2, s.x - fx * wide, s.y - fy * wide + wide * 0.5);
          c.closePath();
          c.fill();
        }
        strip(c, spots, 9 * size, color);
      }
      strip(c, spots, 2.4, "#fffbe0");
      for (const s of every(spots, 22)) dot(c, s.x + (rnd(s.id, 5) - 0.5) * 26, s.y - s.age * 0.16 - 6, 1.9 * s.fresh, "#ffb02e");
      return;
    }
    case "frost": {
      strip(c, spots, 7, "#8fdcf7");
      for (const s of every(spots, 8)) {
        // Splinters of ice stand off the edge like a feather, some catching the light.
        for (const side of [-1, 1]) {
          const long = (9 + rnd(s.id, side + 2) * 17) * swell(s);
          const [ax, ay] = [s.nx * side * 0.85 - fx * 0.75, s.ny * side * 0.85 - fy * 0.75];
          poly(c, rnd(s.id, side + 5) < 0.45 ? "#ffffff" : "#bdeeff", [s.x + fx * 3.4, s.y + fy * 3.4], [s.x + ax * long, s.y + ay * long], [s.x - fx * 3.4, s.y - fy * 3.4]);
        }
      }
      strip(c, spots, 2.6, "#ffffff");
      return;
    }
    case "starlight": {
      // A constellation: the swipe is joined up from star to star.
      strip(c, spots, 9, withAlpha("#5b6cff", 0.3));
      const stars = every(spots, 26).map((s) => ({ ...s, x: s.x + s.nx * (rnd(s.id) - 0.5) * 20, y: s.y + s.ny * (rnd(s.id) - 0.5) * 20 }));
      stars.push({ ...tip });
      c.strokeStyle = "#cdd6ff";
      c.lineWidth = 1.5;
      c.beginPath();
      for (const s of stars) c.lineTo(s.x, s.y);
      c.stroke();
      for (const s of stars) {
        const r = (2.6 + rnd(s.id, 3) * 2.8) * Math.min(1, s.fresh * 1.5);
        dot(c, s.x, s.y, r * 1.9, withAlpha("#8f9dff", 0.4));
        dot(c, s.x, s.y, r, "#fffbe8");
      }
      return;
    }
    case "rainbow": {
      // Pulled ribbon candy: five stripes side by side that fold over as the ribbon twists.
      const stripes = ["#ff5f7e", "#fff1df", "#ffb43f", "#fff1df", "#3fc7b4"];
      // The ribbon rolls as it is pulled: its stripes bunch up and spread, and the turned side falls into shade.
      const turn = (s: Spot) => 0.76 + 0.24 * Math.cos(s.id * 0.07);
      const lean = (s: Spot) => 0.22 * Math.sin(s.id * 0.07);
      stripes.forEach((color, i) => strip(c, spots, 18, color, (s) => (-1 + i * 0.4) * turn(s) + lean(s), (s) => (-1 + (i + 1) * 0.4 + 0.02) * turn(s) + lean(s)));
      strip(c, spots, 18, "rgba(90,10,60,.28)", (s) => -turn(s) + lean(s), (s) => -turn(s) + lean(s) + 0.5 * (1 - Math.cos(s.id * 0.07)) * 0.7);
      strip(c, spots, 18, "#ffffff", (s) => turn(s) * 0.5 + lean(s), (s) => turn(s) * 0.62 + lean(s));
      return;
    }
    case "lightning": {
      const beat = Math.floor(now / 45);
      const bolt = (wide: number, color: string, salt: number, spread: number) => {
        c.strokeStyle = color;
        c.lineWidth = wide;
        c.lineJoin = "miter";
        c.beginPath();
        spots.forEach((s, i) => {
          if (i % 2 && i < spots.length - 1) return;
          const off = i === spots.length - 1 ? 0 : (rnd(i, beat + salt) - 0.5) * spread * Math.min(1, s.fresh * 1.6);
          c.lineTo(s.x + s.nx * off, s.y + s.ny * off);
        });
        c.stroke();
      };
      bolt(8, withAlpha("#5ad8ff", 0.35), 0, 20);
      bolt(3.4, "#aef4ff", 0, 20);
      bolt(1.4, "#ffffff", 0, 20);
      // Side branches jump out for a single beat.
      for (const s of every(spots, 24)) {
        if (rnd(s.id, beat) < 0.45) continue;
        const side = rnd(s.id, 3) < 0.5 ? -1 : 1;
        const long = (16 + rnd(s.id, beat + 1) * 22) * s.fresh;
        c.strokeStyle = "#c9f8ff";
        c.lineWidth = 1.7;
        c.beginPath();
        c.moveTo(s.x, s.y);
        for (let k = 1; k <= 3; k += 1) c.lineTo(s.x + (s.nx * side + fx * 0.5) * long * (k / 3) + (rnd(k, beat + s.id) - 0.5) * 9, s.y + (s.ny * side + fy * 0.5) * long * (k / 3) + (rnd(k, beat + s.id + 9) - 0.5) * 9);
        c.stroke();
      }
      return;
    }
    case "laser": {
      const hum = 0.85 + 0.15 * Math.sin(now / 28);
      strip(c, spots, 12 * hum, withAlpha("#ff2fd0", 0.32));
      strip(c, spots, 6.5, "#ff4fd8");
      strip(c, spots, 3, "#ffffff");
      // Rings of air are left standing behind the beam.
      for (const s of every(spots, 40)) {
        c.strokeStyle = withAlpha("#ff9aea", s.fresh);
        c.lineWidth = 1.6;
        c.beginPath();
        c.ellipse(s.x, s.y, 3 + s.age * 0.02, 8 + s.age * 0.1, Math.atan2(fy, fx), 0, Math.PI * 2);
        c.stroke();
      }
      return;
    }
    case "vine": {
      strip(c, spots, 5, "#2f6b2a");
      strip(c, spots, 5, "#8fcf57", 0.05, (s) => 0.5 + Math.sin(s.id * 0.12) * 0.35);
      for (const s of every(spots, 15)) {
        const side = Math.floor(s.id / 15) % 2 ? 1 : -1;
        const grow = Math.min(1, s.age / 45) * Math.min(1, s.fresh * 2.2) * (0.75 + rnd(s.id, 2) * 0.5);
        const turn = Math.atan2(s.ny * side + fy * 0.8, s.nx * side + fx * 0.8);
        const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
        for (const [size, color] of [[1, "#3f8f35"], [0.6, "#7cc653"]] as const) {
          const [long, wide] = [20 * grow * size, 6.5 * grow * size];
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(s.x, s.y);
          c.quadraticCurveTo(s.x + ux * long * 0.45 - uy * wide, s.y + uy * long * 0.45 + ux * wide, s.x + ux * long, s.y + uy * long);
          c.quadraticCurveTo(s.x + ux * long * 0.45 + uy * wide, s.y + uy * long * 0.45 - ux * wide, s.x, s.y);
          c.fill();
        }
        if (rnd(s.id, 7) < 0.3) dot(c, s.x - ux * 5, s.y - uy * 5, 3 * grow, "#ff8fb0");
      }
      return;
    }
    case "shadow": {
      // Smoke: dark puffs that swell as they age, with the edge still glowing under them.
      for (const [grow, alpha, color] of [[1.5, 0.16, "#4b2f73"], [1, 0.3, "#2a1a3f"], [0.55, 0.4, "#5d3c8c"]] as const)
        for (const s of every(spots, 5)) {
          const puff = (3 + rnd(s.id, 1) * 7 + s.age * 0.06) * Math.min(1, s.fresh * 2) * grow;
          const off = (rnd(s.id, 2) - 0.5) * (8 + s.age * 0.13);
          dot(c, s.x + s.nx * off, s.y + s.ny * off - s.age * 0.09 - puff * 0.3, puff, withAlpha(color, alpha));
        }
      strip(c, spots, 7, "#1c1029");
      strip(c, spots, 3, "#a678ff");
      strip(c, spots, 1.1, "#f1e6ff");
      return;
    }
    default:
      strip(c, spots, 9.5, withAlpha("#ff3b3b", 0.4));
      strip(c, spots, 6, "#ff5a48");
      strip(c, spots, 3.2, mix("#ff5a48", "#ffffff", 0.94));
  }
}

/** Light the swipe throws on the board, thinning out at both ends. */
export function drawBladeGlow(c: Ctx, points: TrailPoint[], now: number, ms: number, color: string) {
  const spots = trace(points, now, ms);
  if (spots.length < 2) return;
  for (const [width, alpha] of [[26, 0.06], [19, 0.08], [12.5, 0.12]]) strip(c, spots, width, withAlpha(color, alpha));
}
