import { mix, random, withAlpha } from "./engine";
import type { FruitKind, FruitTheme } from "./fruit-look";

/**
 * What flies out of a sliced fruit and what stays on the board. Every effect is something that happens to fruit: it is
 * peeled, diced, labelled, pressed or visited by bees. Plain shapes and colors only, so each art style can redraw them.
 */

type Ctx = CanvasRenderingContext2D;
export type JuiceParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  /** A second color: the peel of the same fruit. */
  skin: string;
  size: number;
  rot: number;
  spin: number;
  shape: string;
  g: number;
  span: number;
};
export type JuiceSplat = { x: number; y: number; color: string; skin: string; life: number; shape: string; blobs: { dx: number; dy: number; r: number; rot: number; color: string }[] };

const TAU = Math.PI * 2;
const rnd = (i: number, salt = 0) => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export function plainParticle(x: number, y: number, color: string, speed: number): JuiceParticle {
  const angle = Math.random() * TAU;
  const v = random(speed * 0.35, speed);
  return { x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 90, life: 1, color, skin: color, size: random(2, 4.6), rot: 0, spin: 0, shape: "drop", g: 0.8, span: 0.7 };
}

/** The juice itself, stronger than the pale flesh it comes from. */
const JUICES: Record<string, string> = { "#7b3fa0": "#cf4478", "#ff8a1f": "#ffa02b", "#5fb83b": "#a9dc45", "#ff6f7d": "#ff8f74", "#2f9e57": "#ff4a5c", "#f5c51e": "#ffd935", "#f7b92c": "#ffd24a", "#8fd3f4": "#bfeaff", "#c4243f": "#e01f42" };
const juiceOf = (kind: FruitKind) => JUICES[kind.skin] ?? kind.flesh;

/** Pieces per cut that carry the effect; the rest is juice. */
const PIECES: Record<string, { every: number; size: [number, number]; g: number; span: number; pace: number }> = {
  glitter: { every: 6, size: [19, 25], g: 0.45, span: 1.15, pace: 0.7 },
  bubbles: { every: 2, size: [4.5, 6.5], g: 1, span: 1.05, pace: 1 },
  "pixel-cubes": { every: 1, size: [5, 8.5], g: 1, span: 0.95, pace: 1 },
  petals: { every: 4, size: [18, 23], g: 0.12, span: 1.7, pace: 0.55 },
  stars: { every: 3, size: [13, 17], g: 0.7, span: 1.1, pace: 0.9 },
  confetti: { every: 3, size: [11, 14.5], g: 0.22, span: 1.35, pace: 0.75 },
  seeds: { every: 1, size: [3, 4.6], g: 1, span: 0.95, pace: 1 },
  smoothie: { every: 1, size: [4.5, 9], g: 0.95, span: 0.85, pace: 0.8 },
  fireworks: { every: 4, size: [10, 13], g: -0.06, span: 1.7, pace: 0.65 },
};

export function juiceBurst(theme: FruitTheme, x: number, y: number, kind: FruitKind, count: number, speed: number): JuiceParticle[] {
  return Array.from({ length: count }, (_, i) => {
    const p = plainParticle(x, y, theme.juice === "ink" ? mix("#15121c", kind.skin, 0.15) : juiceOf(kind), speed);
    p.skin = kind.skin;
    p.rot = random(0, TAU);
    p.spin = random(-7, 7);
    const piece = PIECES[theme.juice];
    if (!piece) {
      p.shape = theme.juice === "ink" ? "ink" : "default";
      if (p.shape === "default" && i % 4 === 3) p.color = mix(p.color, "#ffffff", 0.4);
      return p;
    }
    // Everything but the pieces is the fruit's own juice.
    if (i % piece.every) return p;
    p.shape = theme.juice;
    p.color = kind.flesh;
    p.size = random(...piece.size);
    p.g = piece.g;
    p.span = piece.span;
    p.vx *= piece.pace;
    p.vy *= piece.pace;
    if (theme.juice === "petals" || theme.juice === "fireworks") p.vy -= 60;
    return p;
  });
}

const dot = (c: Ctx, x: number, y: number, r: number, color: string, ry = r, turn = 0) => {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, Math.max(0.05, r), Math.max(0.05, ry), turn, 0, TAU);
  c.fill();
};
const poly = (c: Ctx, color: string, points: [number, number][]) => {
  c.fillStyle = color;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  c.fill();
};

/** A slice of star fruit, seeds and all. */
function starSlice(c: Ctx, r: number, skin: string, flesh: string) {
  const star = (d: number, dent: number): [number, number][] =>
    Array.from({ length: 20 }, (_, i) => {
      const k = i % 4;
      const reach = k === 0 || k === 1 ? 1 : dent;
      const a = (Math.floor(i / 4) / 5) * TAU + (k === 0 ? -0.13 : k === 1 ? 0.13 : k === 2 ? 0.5 : 0.76) - Math.PI / 2;
      return [Math.cos(a) * d * reach, Math.sin(a) * d * reach];
    });
  poly(c, skin, star(r, 0.5));
  poly(c, flesh, star(r * 0.8, 0.48));
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU - Math.PI / 2;
    dot(c, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, r * 0.1, "#6a4a1f", r * 0.05, a);
  }
}

/** The little oval label from the shop. */
function sticker(c: Ctx, r: number, skin: string, n: number) {
  const [ground, sign] = [["#e0413a", "#fff3d0"], ["#2467b0", "#ffe07a"], ["#f2b32a", "#7a2a18"], ["#2f8f56", "#fdf6df"]][n % 4];
  dot(c, 0, 0, r, "#fffaf0", r * 0.72);
  dot(c, 0, 0, r * 0.86, ground, r * 0.58);
  dot(c, 0, -r * 0.05, r * 0.3, sign, r * 0.28);
  dot(c, r * 0.13, -r * 0.33, r * 0.16, sign, r * 0.07, -0.5);
  c.fillStyle = sign;
  for (let i = 0; i < 4; i += 1) c.fillRect(-r * 0.36 + i * r * 0.2, r * 0.32, r * 0.12, r * 0.1);
  dot(c, 0, -r * 0.05, r * 0.16, mix(skin, ground, 0.3));
}

function cube(c: Ctx, r: number, flesh: string, skin: string) {
  const [w, h] = [r * 0.87, r * 0.5];
  poly(c, mix(flesh, "#ffffff", 0.3), [[0, -r], [w, -h], [0, 0], [-w, -h]]);
  poly(c, mix(flesh, skin, 0.16), [[-w, -h], [0, 0], [0, r], [-w, h]]);
  poly(c, mix(flesh, "#3a1030", 0.3), [[w, -h], [0, 0], [0, r], [w, h]]);
  // One side still wears the peel.
  poly(c, skin, [[-w, h * 0.45], [0, r * 0.72], [0, r], [-w, h]]);
}

function umbrella(c: Ctx, r: number, open: number, colors: [string, string]) {
  c.strokeStyle = "#e0bd86";
  c.lineWidth = r * 0.12;
  c.beginPath();
  c.moveTo(0, -r * 0.3);
  c.lineTo(r * 0.12, r * 1.25);
  c.stroke();
  // Seen a little from above: eight paper panels around the tip.
  const wide = r * (0.25 + open * 0.8);
  const [tipY, midY, tall] = [-r * 0.62, -r * 0.18, r * (0.2 + open * 0.3)];
  const rim = (i: number): [number, number] => [Math.cos((i / 8) * TAU + 0.2) * wide, midY + Math.sin((i / 8) * TAU + 0.2) * tall];
  for (const i of [5, 4, 6, 3, 7, 2, 0, 1]) {
    const [a, b, m] = [rim(i), rim(i + 1), rim(i + 0.5)];
    c.fillStyle = i > 3 ? mix(colors[i % 2], "#3a1840", 0.12) : colors[i % 2];
    c.beginPath();
    c.moveTo(0, tipY);
    c.lineTo(a[0], a[1]);
    c.quadraticCurveTo(m[0] * 0.94, midY + (m[1] - midY) * 0.86, b[0], b[1]);
    c.closePath();
    c.fill();
  }
  c.strokeStyle = "rgba(90,40,70,.35)";
  c.lineWidth = r * 0.035;
  c.beginPath();
  for (let i = 0; i < 5; i += 1) {
    c.moveTo(0, tipY);
    c.lineTo(...rim(i));
  }
  c.stroke();
  dot(c, 0, tipY, r * 0.1, "#e0bd86");
}

/** One long strip of peel, curled up like a spring roll. The outside is the fruit's skin, the inside pale. */
function peel(c: Ctx, r: number, stretch: number, skin: string, flesh: string) {
  const at = (t: number, inset: number): [number, number] => {
    const [a, far] = [t * 1.65 * TAU, r * (0.2 + t * 0.82) - inset];
    return [Math.cos(a) * far + (t - 0.4) * r * stretch, Math.sin(a) * far * 0.86];
  };
  const band = (from: number, to: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    const half = (t: number) => Math.min(1, t * 5, (1 - t) * 4) * r * 0.31;
    for (let i = 0; i <= 30; i += 1) c.lineTo(...at(i / 30, half(i / 30) * from));
    for (let i = 30; i >= 0; i -= 1) c.lineTo(...at(i / 30, half(i / 30) * to));
    c.closePath();
    c.fill();
  };
  band(-1, 1, skin);
  band(0.15, 1, mix(flesh, "#fff6e0", 0.6));
  band(-0.72, -0.45, mix(skin, "#ffffff", 0.4));
}

function bee(c: Ctx, r: number, now: number) {
  const beat = Math.sin(now / 9 + r * 50) * 0.5;
  for (const side of [-1, 1]) dot(c, -r * 0.1 + side * r * 0.22, -r * 0.62, r * 0.55, "rgba(236,246,255,.85)", r * 0.26, side * 0.9 - Math.PI / 2 + beat * side);
  dot(c, 0, 0, r * 0.95, "#ffc22e", r * 0.58);
  for (const x of [-0.42, 0.02, 0.44]) dot(c, x * r, 0, r * 0.12, "#2b1a12", r * 0.54 * Math.sqrt(1 - x * x));
  dot(c, r * 0.86, -r * 0.04, r * 0.34, "#2b1a12");
  dot(c, r * 0.96, -r * 0.12, r * 0.09, "#ffffff");
}

/** A drop that stretches along its way and rounds off as it slows down. */
export function dropPath(c: Ctx, p: JuiceParticle, r: number) {
  const speed = Math.hypot(p.vx, p.vy) || 1;
  const [ux, uy] = [p.vx / speed, p.vy / speed];
  const tail = r * (1.2 + Math.min(2.6, speed / 130));
  const turn = Math.atan2(uy, ux);
  c.beginPath();
  c.moveTo(p.x - ux * tail, p.y - uy * tail);
  c.quadraticCurveTo(p.x - uy * r * 0.95 - ux * r * 0.2, p.y + ux * r * 0.95 - uy * r * 0.2, p.x + Math.cos(turn + 1.4) * r, p.y + Math.sin(turn + 1.4) * r);
  c.arc(p.x, p.y, r, turn + 1.4, turn - 1.4, true);
  c.quadraticCurveTo(p.x + uy * r * 0.95 - ux * r * 0.2, p.y - ux * r * 0.95 - uy * r * 0.2, p.x - ux * tail, p.y - uy * tail);
}

const UMBRELLAS: [string, string][] = [["#ff6f91", "#fff0d8"], ["#2fb6b0", "#fff0d8"], ["#ffae3b", "#fff6e2"], ["#7a6ff0", "#ffe9f4"]];

export function drawJuice(c: Ctx, particles: JuiceParticle[]) {
  for (const p of particles) {
    const seed = Math.floor(p.size * 9973);
    if (!(p.shape in PIECES)) {
      const r = p.size * (0.45 + p.life * 0.6);
      c.fillStyle = p.color;
      dropPath(c, p, r);
      c.fill();
      if (p.shape !== "ink" && r > 1.6) dot(c, p.x - r * 0.3, p.y - r * 0.35, r * 0.28, "rgba(255,255,255,.8)");
      continue;
    }
    // Pieces keep their size and only shrink away at the very end.
    const r = p.size * Math.min(1, p.life * 5);
    c.save();
    c.translate(p.x, p.y);
    switch (p.shape) {
      case "glitter":
        c.rotate(p.rot * 0.45);
        peel(c, r, 0.55 + Math.sin(Math.min(1, (1 - p.life) * 2.2) * Math.PI) * 0.5 + (1 - p.life) * 0.35, p.skin, p.color);
        break;
      case "bubbles":
        dot(c, 0, 0, r, "#3b1d1a");
        dot(c, r * 0.12, r * 0.18, r * 0.72, "#5a2f27");
        dot(c, -r * 0.32, -r * 0.38, r * 0.27, "#ffe9d6", r * 0.18, -0.6);
        break;
      case "pixel-cubes":
        c.rotate(p.rot * 0.6);
        cube(c, r, p.color, p.skin);
        break;
      case "petals":
        c.rotate(Math.sin(p.rot * 1.4) * 0.45);
        umbrella(c, r, Math.min(1, 0.25 + (1 - p.life) * 9), UMBRELLAS[seed % 4]);
        break;
      case "stars":
        c.rotate(p.rot);
        starSlice(c, r, mix(p.skin, "#e6b322", 0.35), mix(p.color, "#fff6b8", 0.5));
        break;
      case "confetti":
        c.rotate(p.rot * 0.7);
        c.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(p.rot * 1.3)));
        sticker(c, r, p.skin, seed);
        break;
      case "seeds": {
        c.rotate(p.rot);
        const color = seed % 3 ? "#4a2a16" : "#f0dcae";
        poly(c, color, Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU; return [Math.cos(a) * r * 1.5, Math.sin(a) * r * 0.85 * (0.62 - Math.cos(a) * 0.38)]; }));
        dot(c, -r * 0.6, -r * 0.22, r * 0.42, mix(color, "#ffffff", 0.5), r * 0.14);
        break;
      }
      case "smoothie": {
        c.rotate(p.rot * 0.4);
        dot(c, 0, 0, r, mix(p.color, "#fff4e6", 0.35), r * 0.86);
        c.strokeStyle = mix(p.skin, "#ffffff", 0.18);
        c.lineWidth = r * 0.3;
        c.beginPath();
        for (let i = 0; i <= 12; i += 1) c.lineTo(Math.cos(i * 0.62) * r * 0.055 * i, Math.sin(i * 0.62) * r * 0.05 * i);
        c.stroke();
        break;
      }
      case "fireworks": {
        // Bees weave on their way out and always look where they fly.
        const sway = Math.sin(p.life * 17 + seed) * 11;
        c.translate(sway * 0.7, Math.cos(p.life * 13 + seed) * 7);
        if (p.vx < 0) c.scale(-1, 1);
        c.rotate(Math.max(-0.6, Math.min(0.6, p.vy / 400)));
        bee(c, r, p.life * 1700);
        break;
      }
    }
    c.restore();
  }
}

export function makeSplat(theme: FruitTheme, x: number, y: number, kind: FruitKind): JuiceSplat {
  const color = theme.juice === "ink" ? "#15121c" : juiceOf(kind);
  return {
    x,
    y,
    color,
    skin: kind.skin,
    life: 1,
    shape: theme.juice,
    blobs: Array.from({ length: 5 }, () => ({ dx: random(-1, 1) * kind.radius, dy: random(-1, 1) * kind.radius * 0.8, r: random(0.25, 0.55) * Math.min(48, kind.radius), rot: random(0, TAU), color })),
  };
}

/** The outline of a stain: a blot with uneven arms, some of which let go of a drop. */
export function blotPath(c: Ctx, x: number, y: number, r: number, seed: number) {
  const arms = Array.from({ length: 8 }, (_, i) => ({ a: ((i + (rnd(i, seed) - 0.5) * 0.8) / 8) * TAU, long: 0.1 + rnd(i, seed + 4) ** 1.7 * 0.75, wide: 0.11 + rnd(i, seed + 7) * 0.12 }));
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * TAU;
    let d = 0.56 + Math.sin(a * 2 + seed) * 0.06;
    for (const arm of arms) d += arm.long * Math.exp(-(((Math.abs(((a - arm.a + Math.PI * 3) % TAU) - Math.PI)) / arm.wide) ** 2));
    c.lineTo(x + Math.cos(a) * d * r, y + Math.sin(a) * d * r * 0.86);
  }
  c.closePath();
  for (const arm of arms) {
    if (arm.long < 0.3) continue;
    const [d, dropR] = [(0.78 + arm.long) * r, r * (0.05 + arm.wide * 0.35)];
    c.moveTo(x + Math.cos(arm.a) * d + dropR, y + Math.sin(arm.a) * d * 0.86);
    c.arc(x + Math.cos(arm.a) * d, y + Math.sin(arm.a) * d * 0.86, dropR, 0, TAU);
  }
}

/** What an effect leaves lying in its stain. */
export function drawLeftovers(c: Ctx, s: JuiceSplat, alpha: number) {
  const grown = Math.min(1, (1 - s.life) * 7);
  c.globalAlpha *= alpha;
  s.blobs.slice(0, 3).forEach((blob, i) => {
    c.save();
    c.translate(s.x + blob.dx * 1.15, s.y + blob.dy * 1.15);
    const seed = Math.floor(blob.rot * 997);
    switch (s.shape) {
      case "glitter":
        c.rotate(blob.rot);
        if (i < 1) peel(c, 18, 0.7, s.skin, s.color);
        break;
      case "bubbles":
        for (const [x, y] of [[0, 0], [9, 5], [-4, 9]]) {
          dot(c, x, y, 5, "#3b1d1a");
          dot(c, x - 1.6, y - 1.9, 1.3, "#ffe9d6");
        }
        break;
      case "pixel-cubes":
        c.rotate((blob.rot % 0.6) - 0.3);
        cube(c, 7, s.color, s.skin);
        break;
      case "petals":
        c.rotate(blob.rot);
        if (i < 1) umbrella(c, 19, 0.75, UMBRELLAS[seed % 4]);
        break;
      case "stars":
        c.rotate(blob.rot);
        if (i < 2) starSlice(c, 14, mix(s.skin, "#e6b322", 0.35), mix(s.color, "#fff6b8", 0.5));
        break;
      case "confetti":
        c.rotate(blob.rot);
        if (i < 2) sticker(c, 12, s.skin, seed);
        break;
      case "seeds": {
        // A seed that fell in the wet sprouts before the stain is gone.
        dot(c, 0, 0, 3.4, "#4a2a16", 2.4, blob.rot);
        const up = 13 * Math.min(1, (1 - s.life) * 3);
        c.strokeStyle = "#5c9c3c";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(2, -up * 0.6, 0, -up);
        c.stroke();
        for (const side of [-1, 1]) dot(c, side * up * 0.28, -up - up * 0.12, up * 0.34, side < 0 ? "#7ec24e" : "#5fae3a", up * 0.16, side * -0.5);
        break;
      }
      case "smoothie":
        c.rotate(blob.rot);
        c.strokeStyle = mix(s.color, "#fff4e6", 0.6);
        c.lineWidth = 3.4;
        c.beginPath();
        for (let k = 0; k <= 22 * grown; k += 1) c.lineTo(Math.cos(k * 0.5) * k * 0.62, Math.sin(k * 0.5) * k * 0.5);
        if (i < 2) c.stroke();
        break;
      case "fireworks":
        // Honey, already set into comb.
        for (let k = 0; k < 4; k += 1) {
          const [hx, hy] = [[0, 0], [9.6, 5.5], [0, 11], [-9.6, 5.5]][k];
          const cell = (r: number): [number, number][] => Array.from({ length: 6 }, (_, n) => [hx + Math.cos((n / 6) * TAU) * r, hy + Math.sin((n / 6) * TAU) * r]);
          if (k > 3 * grown || i > 1) continue;
          poly(c, "#e09a1c", cell(6));
          poly(c, "#ffcf57", cell(4));
        }
        break;
    }
    c.restore();
  });
}

/** Stains stay long enough to be read and never cover what flies over them. */
export function drawSplats(c: Ctx, splats: JuiceSplat[]) {
  for (const s of splats) {
    const fade = Math.min(1, s.life * 2.4);
    const seed = Math.floor(s.blobs[0].rot * 7);
    c.fillStyle = withAlpha(s.color, 0.5 * fade);
    c.beginPath();
    blotPath(c, s.x, s.y, 34 * (0.75 + Math.min(1, (1 - s.life) * 9) * 0.25), seed);
    c.fill();
    c.save();
    drawLeftovers(c, s, fade);
    c.restore();
  }
}
