import { mix, withAlpha } from "./engine";

/**
 * The Evening Courtyard, Snake's standard look: a paved court in low sun with a planted border,
 * a kerb of cut stones and the shadow of a tree. Also the walls, rocks, bricks and the shading
 * recipe for fruit and objects that belong to it.
 */

type Ctx = CanvasRenderingContext2D;
/** The playing field in pixels; the planted border lies `COURT_PAD` cells outside it. */
export type Field = { x: number; y: number; w: number; h: number; cell: number };

export const COURT_PAD = 1;
export const COURT_INK = "#5a2f3a";
/** Color of every shadow in the evening light. */
export const DUSK = "#4a2a5e";

/** What walls, rocks and boulders are made of on a map. */
export type Stone = {
  side: string;
  rim: string;
  top: string;
  light: string;
  block: [string, string];
  /** Ivy and moss, or none. */
  plants: string[] | null;
  /** Rocks are gumdrops in these colors. */
  gum?: string[];
  snow?: boolean;
  ember?: boolean;
  /** A line round everything, in art styles that have one. */
  ink?: string;
};
export const COURT_STONE: Stone = { side: "#7d4a4c", rim: "#b57a62", top: "#dca67c", light: "#f3d3b0", block: ["#f0c594", "#c98a6c"], plants: ["#5d8a44", "#83a84c", "#456f46"] };

const TAU = Math.PI * 2;
const rnd = (n: number) => (Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0) / 4294967296;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function dot(c: Ctx, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
  c.fillStyle = color;
  c.fill();
}

export function leaf(c: Ctx, x: number, y: number, length: number, width: number, turn: number, color: string, vein?: string) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(length * 0.25, -width, length * 0.75, -width * 0.8, length, 0);
  c.bezierCurveTo(length * 0.75, width * 0.8, length * 0.25, width, 0, 0);
  c.fillStyle = color;
  c.fill();
  if (vein) {
    c.beginPath();
    c.moveTo(length * 0.05, 0);
    c.lineTo(length * 0.88, 0);
    c.strokeStyle = vein;
    c.lineWidth = width * 0.14;
    c.stroke();
  }
  c.restore();
}

/** Places something every `step` cells round the field, `off` cells outside its edge. */
export function around(f: Field, step: number, off: number, place: (x: number, y: number, id: number) => void) {
  const { x, y, w, h, cell: u } = f;
  const o = off * u;
  let id = 0;
  for (let side = 0; side < 4; side += 1) {
    const length = side % 2 ? h : w;
    const count = Math.round((length + u) / (step * u));
    for (let i = 0; i < count; i += 1, id += 1) {
      const t = -o + ((length + 2 * o) * i) / count;
      if (side === 0) place(x + t, y - o, id);
      else if (side === 1) place(x + w + o, y + t, id);
      else if (side === 2) place(x + w - t, y + h + o, id);
      else place(x - o, y + h - t, id);
    }
  }
}

// ---------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------

export function paintCourt(b: Ctx, f: Field) {
  const { x: X, y: Y, w: W, h: H, cell: u } = f;
  b.save();
  b.beginPath();
  b.roundRect(X - u, Y - u, W + 2 * u, H + 2 * u, u * 0.7);
  b.clip();
  b.fillStyle = "#5b3a35";
  b.fillRect(X - u, Y - u, W + 2 * u, H + 2 * u);
  plantBorder(b, f);
  b.fillStyle = "#8a5d50";
  b.beginPath();
  b.roundRect(X - u * 0.3, Y - u * 0.3, W + u * 0.6, H + u * 0.6, u * 0.3);
  b.fill();
  b.fillStyle = "#d9aa78";
  b.fillRect(X, Y, W, H);
  pave(b, f);
  // The kerb's shadow along the two sides the sun comes from.
  b.beginPath();
  b.moveTo(X, Y);
  b.lineTo(X + W, Y);
  b.lineTo(X + W, Y + u * 0.26);
  b.lineTo(X + u * 0.34, Y + u * 0.26);
  b.lineTo(X + u * 0.34, Y + H);
  b.lineTo(X, Y + H);
  b.closePath();
  b.fillStyle = withAlpha(DUSK, 0.34);
  b.fill();
  layKerb(b, f);
  // The sun stands low at the top left; the far corner is already violet.
  const light = b.createRadialGradient(X, Y, 0, X, Y, Math.hypot(W, H) * 1.06);
  light.addColorStop(0, "rgb(255 206 84 / 0.4)");
  light.addColorStop(0.42, "rgb(255 176 90 / 0.1)");
  light.addColorStop(1, "rgb(110 50 150 / 0.3)");
  b.fillStyle = light;
  b.fillRect(X - u * 0.3, Y - u * 0.3, W + u * 0.6, H + u * 0.6);
  b.globalAlpha = 0.5;
  b.fillRect(X - u, Y - u, W + 2 * u, H + 2 * u);
  b.restore();
}

/** Dark leaves below, lit rosettes on top, lavender and small flowers between. */
function plantBorder(b: Ctx, f: Field) {
  const u = f.cell;
  around(f, 0.32, 0.55, (x, y, i) => {
    for (let k = 0; k < 4; k += 1) {
      const tone = mix("#1f4238", "#2f6a40", rnd(i + k * 2));
      leaf(b, x + (rnd(i * 9 + k) - 0.5) * u * 0.5, y + (rnd(i * 5 + k) - 0.5) * u * 0.5, u * (0.42 + rnd(i + k) * 0.25), u * 0.13, rnd(i * 3 + k * 7) * TAU, tone);
    }
  });
  around(f, 0.4, 0.62, (x, y, i) => {
    const tone = ["#5fa33c", "#86b93c", "#3f9657", "#a8c84a"][i % 4];
    const [dark, lit] = [mix(tone, "#1f3f4a", 0.5), mix(tone, "#ffe66a", 0.34)];
    const start = rnd(i * 11) * TAU;
    const leaves = 5 + (i % 3);
    const r = u * (0.24 + rnd(i * 7) * 0.16);
    const [cx, cy] = [x + (rnd(i) - 0.5) * u * 0.35, y + (rnd(i * 2) - 0.5) * u * 0.3];
    for (let k = 0; k < leaves; k += 1) {
      const a = start + (k / leaves) * TAU;
      const k2 = clamp(0.5 - Math.cos(a - 0.9) * 0.5);
      leaf(b, cx, cy, r, r * 0.3, a, mix(dark, lit, k2), withAlpha("#fff0b0", 0.16 + k2 * 0.18));
    }
  });
  around(f, 1.15, 0.62, (x, y, i) => {
    const [cx, cy] = [x + (rnd(i * 3) - 0.5) * u * 0.6, y + (rnd(i * 13) - 0.5) * u * 0.24];
    if (i % 3 === 0) {
      for (let k = 0; k < 9; k += 1) dot(b, cx + (rnd(i * 7 + k) - 0.5) * u * 0.5, cy + (rnd(i * 5 + k * 3) - 0.5) * u * 0.34, u * 0.05, ["#b48cdc", "#8d63c2", "#e0bdf2"][k % 3]);
      return;
    }
    const petal = ["#ffd98a", "#ff9d7a", "#fff0dc"][(i >> 1) % 3];
    const r = u * 0.115;
    for (const [shift, size, color] of [[1, 0.82, mix(petal, DUSK, 0.45)], [0, 0.78, petal]] as const)
      for (let k = 0; k < 5; k += 1) {
        const a = (k / 5) * TAU + i;
        dot(b, cx + Math.cos(a) * r + shift * u * 0.02, cy + Math.sin(a) * r + shift * u * 0.03, r * size, color);
      }
    dot(b, cx, cy, r * 0.55, "#d9782a");
  });
}

/** One paving stone per cell: worn edges, fine streaks, now and then a crack or a weed. */
function pave(b: Ctx, f: Field) {
  const u = f.cell;
  const [cols, rows] = [Math.round(f.w / u), Math.round(f.h / u)];
  const gap = Math.max(0.6, u * 0.022);
  for (let row = 0; row < rows; row += 1)
    for (let col = 0; col < cols; col += 1) {
      const i = row * cols + col;
      const [x, y] = [f.x + col * u, f.y + row * u];
      b.save();
      b.beginPath();
      b.roundRect(x + gap, y + gap, u - 2 * gap, u - 2 * gap, u * 0.09);
      b.fillStyle = mix((col + row) % 2 ? "#ecc083" : "#f6d298", rnd(i * 7) > 0.5 ? "#f7deb0" : "#d8a878", rnd(i * 3) * 0.2);
      b.fill();
      b.clip();
      b.lineWidth = u * 0.07;
      b.strokeStyle = "rgb(255 240 200 / 0.42)";
      b.beginPath();
      b.moveTo(x + gap, y + u);
      b.lineTo(x + gap, y + gap);
      b.lineTo(x + u, y + gap);
      b.stroke();
      b.strokeStyle = "rgb(120 60 70 / 0.16)";
      b.beginPath();
      b.moveTo(x + u - gap, y);
      b.lineTo(x + u - gap, y + u - gap);
      b.lineTo(x, y + u - gap);
      b.stroke();
      for (let k = 0; k < 3; k += 1) {
        if (rnd(i * 13 + k) <= 0.45) continue;
        b.beginPath();
        b.ellipse(x + rnd(i + k * 5) * u, y + rnd(i * 2 + k) * u, u * (0.1 + rnd(i * k + 3) * 0.2), u * 0.035, -0.25, 0, TAU);
        b.fillStyle = k % 2 ? "rgb(255 246 214 / 0.2)" : "rgb(160 96 80 / 0.1)";
        b.fill();
      }
      if (rnd(i * 29) > 0.93) {
        b.beginPath();
        b.moveTo(x + u * 0.1, y + u * 0.3);
        b.lineTo(x + u * 0.4, y + u * 0.45);
        b.lineTo(x + u * 0.55, y + u * 0.9);
        b.strokeStyle = "rgb(140 80 70 / 0.35)";
        b.lineWidth = u * 0.03;
        b.stroke();
      }
      b.restore();
      if (rnd(i * 41) > 0.95) for (let k = 0; k < 5; k += 1) leaf(b, x + u * 0.02, y + u * 0.02, u * 0.17, u * 0.045, k * 1.25 + i, k % 2 ? "#8aa84c" : "#64883f");
    }
}

function layKerb(b: Ctx, f: Field) {
  const { x: X, y: Y, w: W, h: H, cell: u } = f;
  const t = u * 0.3;
  const q = u * 0.02;
  for (let side = 0; side < 4; side += 1) {
    const length = (side % 2 ? H : W) + t;
    const count = Math.round(length / (u * 0.95));
    const s = length / count;
    for (let i = 0; i < count; i += 1) {
      const [x, y, w, h] = [
        [X - t + i * s, Y - t, s, t],
        [X + W, Y - t + i * s, t, s],
        [X + i * s, Y + H, s, t],
        [X - t, Y + i * s, t, s],
      ][side];
      const face = b.createLinearGradient(x, y, x + w * 0.5, y + h);
      face.addColorStop(0, mix("#ffe3b0", "#d9a27e", rnd(side * 50 + i) * 0.5));
      face.addColorStop(1, mix("#c98f72", "#a86a66", rnd(side * 9 + i) * 0.6));
      b.beginPath();
      b.roundRect(x + q, y + q, w - 2 * q, h - 2 * q, u * 0.07);
      b.fillStyle = face;
      b.fill();
    }
  }
}

// ---------------------------------------------------------------------------
// Above the board
// ---------------------------------------------------------------------------

let canopy: HTMLCanvasElement | null = null;

/** Shadow of a tree that stands outside the picture, painted once. */
export function treeShadow() {
  if (canopy) return canopy;
  const size = 420;
  canopy = document.createElement("canvas");
  canopy.width = canopy.height = size;
  const c = canopy.getContext("2d");
  if (!c) return canopy;
  c.filter = "blur(3px)";
  c.strokeStyle = DUSK;
  c.lineCap = "round";
  const branch = (x: number, y: number, a: number, length: number, forks: number, id: number) => {
    const [x2, y2] = [x + Math.cos(a) * length, y + Math.sin(a) * length];
    c.lineWidth = 1.5 + forks * 2.2;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
    for (let i = 0; i < 9; i += 1) {
      const t = (i + 1) / 9;
      leaf(c, x + (x2 - x) * t, y + (y2 - y) * t, 24 + rnd(id * 17 + i) * 16, 8, a + (i % 2 ? 1 : -1) * (0.6 + rnd(id + i * 3) * 0.5), DUSK);
    }
    if (!forks) return;
    [-0.55, 0.5, -0.05].forEach((turn, k) => branch(x2, y2, a + turn + (rnd(id * 5 + k) - 0.5) * 0.4, length * 0.72, forks - 1, id * 3 + k + 1));
  };
  branch(size + 6, -20, 2.45, 92, 2, 3);
  branch(size + 20, 120, 2.95, 74, 1, 8);
  branch(-20, size + 10, -0.7, 60, 1, 21);
  return canopy;
}

/** Leaf shadows that sway a little and dust in the sun; `now` is 0 when effects are turned down. */
export function paintCourtAir(c: Ctx, f: Field, now: number) {
  const { x, y, w, h, cell: u } = f;
  const base = c.globalAlpha;
  c.save();
  c.beginPath();
  c.roundRect(x - u, y - u, w + 2 * u, h + 2 * u, u * 0.7);
  c.clip();
  c.globalAlpha = base * 0.24;
  const sway = Math.sin(now / 2600) * u * 0.14;
  c.drawImage(treeShadow(), x - w * 0.03 + sway, y - u + sway * 0.5, w * 1.12, h * 1.12);
  c.globalAlpha = base;
  if (now)
    for (let i = 0; i < 12; i += 1) {
      const t = (now / 15000 + rnd(i * 7)) % 1;
      dot(c, x + ((rnd(i * 3) + t * 0.25) % 1) * w, y + ((rnd(i * 5) - t * 0.4 + 1) % 1) * h, u * 0.05, `rgb(255 240 180 / ${0.65 * Math.sin(t * Math.PI)})`);
    }
  c.restore();
}

/** The frame only speaks up when the edges are open (dashed) or a Dimension layer is on. */
export function paintCourtEdge(c: Ctx, f: Field, now: number, wrap: boolean, layer: string | null) {
  if (!wrap && !layer) return;
  const u = f.cell;
  c.save();
  c.strokeStyle = layer ?? "#8ff0ff";
  c.lineWidth = u * 0.16;
  c.lineCap = "round";
  if (wrap) {
    c.setLineDash([u * 0.45, u * 0.55]);
    c.lineDashOffset = -now / 60;
  }
  c.beginPath();
  c.roundRect(f.x, f.y, f.w, f.h, u * 0.2);
  c.stroke();
  c.restore();
}

// ---------------------------------------------------------------------------
// Walls, rocks and bricks
// ---------------------------------------------------------------------------

/** Neighbouring cells melted into one shape. */
function joined(b: Ctx, cells: Set<number>, grid: number, ox: number, oy: number, u: number, inset: number, radius: number, dx: number, dy: number, color: string) {
  const a = inset * u;
  const side = u - 2 * a;
  b.beginPath();
  for (const c of cells) {
    const col = c % grid;
    const [x, y] = [ox + (col + dx) * u, oy + (Math.floor(c / grid) + dy) * u];
    b.roundRect(x + a, y + a, side, side, radius * u);
    if (col < grid - 1 && cells.has(c + 1)) b.rect(x + u / 2, y + a, u, side);
    if (cells.has(c + grid)) b.rect(x + a, y + u / 2, side, u);
  }
  b.fillStyle = color;
  b.fill();
}

function wallShadow(b: Ctx, cells: Set<number>, grid: number, ox: number, oy: number, u: number, dusk: string) {
  joined(b, cells, grid, ox, oy, u, 0.05, 0.16, 0.3, 0.32, withAlpha(dusk, 0.3));
  joined(b, cells, grid, ox, oy, u, 0.05, 0.16, 0.15, 0.16, withAlpha(dusk, 0.2));
}

/** Maze walls: low masonry in the map's own stone, joined wherever cells touch. */
export function paintWalls(b: Ctx, cells: Set<number>, grid: number, ox: number, oy: number, u: number, stone: Stone, dusk: string) {
  wallShadow(b, cells, grid, ox, oy, u, dusk);
  if (stone.ink) {
    joined(b, cells, grid, ox, oy, u, -0.03, 0.2, 0, 0.08, stone.ink);
    joined(b, cells, grid, ox, oy, u, -0.02, 0.2, 0, -0.03, stone.ink);
  }
  joined(b, cells, grid, ox, oy, u, 0.03, 0.16, 0, 0.08, stone.side);
  joined(b, cells, grid, ox, oy, u, 0.05, 0.16, 0, -0.03, stone.rim);
  joined(b, cells, grid, ox, oy, u, 0.13, 0.12, -0.02, -0.06, stone.top);
  for (const c of cells) {
    const [x, y] = [ox + (c % grid) * u, oy + Math.floor(c / grid) * u];
    for (let k = 0; k < 2; k += 1) {
      b.beginPath();
      b.roundRect(x + u * (0.15 + k * 0.37), y + u * (0.1 + (rnd(c + k) - 0.5) * 0.04), u * 0.33, u * 0.66, u * 0.07);
      b.fillStyle = mix(stone.block[0], stone.block[1], rnd(c * 5 + k) * 0.7);
      b.fill();
    }
    if (stone.ember && rnd(c * 3) > 0.5) glowCrack(b, x + u * 0.5, y + u * 0.42, u * 0.34, c);
    if (!stone.plants || rnd(c * 3) <= 0.62) continue;
    for (let k = 0; k < 7; k += 1) leaf(b, x + rnd(c + k) * u * 0.8, y + rnd(c * 2 + k) * u * 0.7, u * 0.24, u * 0.08, rnd(c * 7 + k) * TAU, stone.plants[k % 3]);
  }
}

function glowCrack(b: Ctx, x: number, y: number, r: number, id: number) {
  for (const [width, color] of [[0.34, "rgb(255 90 20 / 0.35)"], [0.13, "#ffb04a"]] as const) {
    b.beginPath();
    b.moveTo(x - r, y + (rnd(id) - 0.5) * r);
    b.lineTo(x - r * 0.2, y + (rnd(id * 3) - 0.5) * r);
    b.lineTo(x + r * 0.3, y + (rnd(id * 5) - 0.5) * r);
    b.lineTo(x + r, y + (rnd(id * 7) - 0.5) * r);
    b.lineWidth = r * width;
    b.lineCap = b.lineJoin = "round";
    b.strokeStyle = color;
    b.stroke();
  }
}

/** Boulders: mossy, under snow, glowing or made of sugar, as the map has them. */
export function paintRocks(b: Ctx, cells: Set<number>, grid: number, ox: number, oy: number, u: number, stone: Stone, dusk: string) {
  wallShadow(b, cells, grid, ox, oy, u, dusk);
  const corners = 9;
  for (const c of cells) {
    const [x, y] = [ox + ((c % grid) + 0.5) * u, oy + (Math.floor(c / grid) + 0.5) * u];
    const gum = stone.gum?.[c % stone.gum.length];
    const tones = gum ? [mix(gum, dusk, 0.45), gum, mix(gum, "#ffffff", 0.22), mix(gum, "#ffffff", 0.65)] : stone.side === COURT_STONE.side ? ["#6d4a5a", "#ad8580", "#d3aa94", "#f3d3b0"] : [stone.side, stone.rim, stone.top, stone.light];
    const points = Array.from({ length: corners }, (_, k) => {
      const a = (k / corners) * TAU + rnd(c) * 0.6;
      const r = u * 0.46 * (gum ? 0.97 : 0.86 + rnd(c * 9 + k) * 0.2);
      return [Math.cos(a) * r, Math.sin(a) * r * 0.94];
    });
    const lump = (scale: number, shift: number, color: string) => {
      const mid = (k: number) => {
        const [p, q] = [points[k % corners], points[(k + 1) % corners]];
        return [x - shift * 0.86 * u + ((p[0] + q[0]) / 2) * scale, y - shift * u + ((p[1] + q[1]) / 2) * scale] as const;
      };
      b.beginPath();
      b.moveTo(...mid(corners - 1));
      points.forEach((p, k) => b.quadraticCurveTo(x - shift * 0.86 * u + p[0] * scale, y - shift * u + p[1] * scale, ...mid(k)));
      b.fillStyle = color;
      b.fill();
    };
    b.save();
    if (stone.ink) lump(1.2, 0, stone.ink);
    lump(1.03, 0, tones[0]);
    b.clip();
    lump(0.94, 0.06, tones[1]);
    lump(0.7, 0.12, tones[2]);
    lump(0.36, 0.2, tones[3]);
    if (gum) for (let k = 0; k < 16; k += 1) dot(b, x + (rnd(c * 3 + k) - 0.5) * u * 0.8, y + (rnd(c * 5 + k * 3) - 0.5) * u * 0.8, u * 0.025, "rgb(255 255 255 / 0.8)");
    if (stone.snow) {
      lump(0.86, 0.17, "#c3d6ee");
      lump(0.8, 0.2, "#ffffff");
    }
    if (stone.ember && c % 2) glowCrack(b, x, y + u * 0.08, u * 0.36, c);
    if (stone.plants && c % 3 === 0) for (let k = 0; k < 8; k += 1) dot(b, x + (rnd(c * k + 1) - 0.1) * u * 0.42, y + rnd(c + k * 3) * u * 0.4, u * 0.06, stone.plants[k % 2 ? 1 : 0]);
    b.restore();
  }
}

/** A terracotta brick block (Wall). */
export function paintCourtBrick(c: Ctx, x: number, y: number, s: number, ink?: string) {
  const [left, top] = [x - s / 2, y - s / 2];
  const slab = (dx: number, dy: number, h: number, r: number, color: string) => {
    c.beginPath();
    c.roundRect(left + dx * s, top + dy * s, s, h * s, r * s);
    c.fillStyle = color;
    c.fill();
  };
  slab(0.2, 0.22, 1, 0.14, withAlpha(DUSK, 0.28));
  if (ink) {
    c.beginPath();
    c.roundRect(left - s * 0.05, top - s * 0.05, s * 1.1, s * 1.1, s * 0.15);
    c.fillStyle = ink;
    c.fill();
  }
  slab(0, 0, 1, 0.12, ink ?? "#7c3733");
  [
    [0, 0, 0.6],
    [0.62, 0, 0.38],
    [0, 0.33, 0.36],
    [0.38, 0.33, 0.62],
    [0, 0.66, 0.6],
    [0.62, 0.66, 0.38],
  ].forEach(([a, b, w], k) => {
    c.beginPath();
    c.roundRect(left + s * (0.04 + a * 0.92), top + s * (0.03 + b * 0.92), s * (w * 0.92 - 0.02), s * 0.26, s * 0.05);
    c.fillStyle = mix("#ec8a5c", "#c25a45", ((k * 7) % 5) / 5);
    c.fill();
  });
  slab(0, 0, 0.12, 0.06, "rgb(255 226 170 / 0.3)");
}

// ---------------------------------------------------------------------------
// Fruit and objects
// ---------------------------------------------------------------------------

/** Fills a shape (in a 100-unit box) as if the low sun lit it from the upper left. */
export function courtShade(c: Ctx, shape: () => void, base: string, shade: string, line: number, shift: number, gloss: boolean) {
  // See-through shades only say "darker": the evening supplies the color.
  const low = mix(shade.startsWith("rgb") ? mix(base, "#2a1030", 0.4) : shade, DUSK, 0.22);
  shape();
  const light = c.createLinearGradient(-30, -36, 32, 40);
  light.addColorStop(0, mix(base, "#ffe9a8", 0.42));
  light.addColorStop(0.42, base);
  light.addColorStop(1, low);
  c.fillStyle = light;
  c.fill();
  c.save();
  shape();
  c.clip();
  c.save();
  c.translate(-shift * 0.7, -shift * 0.8);
  shape();
  c.lineWidth = shift * 1.5;
  c.strokeStyle = withAlpha(low, 0.34);
  c.stroke();
  c.restore();
  shape();
  c.lineWidth = 3;
  c.strokeStyle = "rgb(255 214 150 / 0.35)";
  c.stroke();
  if (gloss) {
    c.beginPath();
    c.ellipse(-17, -15, 7, 13, 0.7, 0, TAU);
    c.fillStyle = "rgb(255 250 230 / 0.62)";
    c.fill();
    dot(c, -5, -27, 3, "rgb(255 250 230 / 0.75)");
  }
  c.restore();
  if (line <= 0) return;
  shape();
  c.lineWidth = line * 0.42;
  c.strokeStyle = mix(low, "#2a1030", 0.45);
  c.stroke();
}

const shadows = new Map<string, HTMLCanvasElement>();

/** A sprite's own outline as its shadow on the floor; each one is made once per size. */
export function castShadow(c: Ctx, sprite: HTMLCanvasElement, id: string, x: number, y: number, size: number) {
  let shadow = shadows.get(id);
  if (!shadow) {
    shadow = document.createElement("canvas");
    shadow.width = sprite.width;
    shadow.height = sprite.height;
    const s = shadow.getContext("2d");
    if (!s) return;
    s.drawImage(sprite, 0, 0);
    s.globalCompositeOperation = "source-in";
    s.fillStyle = DUSK;
    s.fillRect(0, 0, shadow.width, shadow.height);
    if (shadows.size > 300) shadows.clear();
    shadows.set(id, shadow);
  }
  const base = c.globalAlpha;
  c.globalAlpha = base * 0.34;
  c.drawImage(shadow, x - size / 2 + size * 0.075, y - size / 2 + size * 0.085, size, size);
  c.globalAlpha = base;
}
