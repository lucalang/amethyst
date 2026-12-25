import { mix, withAlpha } from "./engine";
import type { SnakeTheme } from "./snake-look";

/**
 * Neon tubes for Snake: glass with a wall, colored gas and a white-hot middle, blacked-out ends with metal caps, and
 * small clips that hold the tubes above a polished floor they shine on.
 */

type Ctx = CanvasRenderingContext2D;

const PAINTED = "#120e1a";
const METAL = "#d9d3e6";

/** The layers of a tube from the outside in: how much of its width each covers, and its color. */
const layers = (color: string) =>
  [
    [1, mix(color, "#120e1a", 0.5)],
    [0.8, color],
    [0.46, mix(color, "#ffffff", 0.45)],
    [0.24, mix(color, "#ffffff", 0.88)],
  ] as const;

/** Strokes the current path as a lit tube. `scale` is the number of real pixels per unit, for the blur. */
export function neonStroke(ctx: Ctx, width: number, color: string, scale: number, ends = true) {
  ctx.save();
  ctx.shadowColor = withAlpha(color, 0.9);
  ctx.shadowBlur = 11 * scale;
  ctx.lineWidth = width * 0.8;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
  for (const [k, tone] of layers(color)) {
    ctx.lineWidth = width * k;
    ctx.strokeStyle = tone;
    ctx.stroke();
  }
  if (!ends) return;
  // The tube starts and ends in one place: a stretch painted black between two metal caps.
  ctx.save();
  ctx.lineCap = "butt";
  for (const [from, long, tone, k] of [[0, 10, PAINTED, 1.15], [0, 2.4, METAL, 1.05], [7.6, 2.4, METAL, 1.05]] as const) {
    ctx.setLineDash([long, 9999]);
    ctx.lineDashOffset = -from;
    ctx.lineWidth = width * k;
    ctx.strokeStyle = tone;
    ctx.stroke();
  }
  ctx.restore();
}

/** Light a piece throws on the floor around it. */
export function neonPool(ctx: Ctx, color: string, radius: number, alpha: number) {
  const g = ctx.createRadialGradient(0, 4, 0, 0, 4, radius);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(0.45, withAlpha(color, alpha * 0.5));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-radius, 4 - radius, radius * 2, radius * 2);
}

/** Polished dark tiles: a lit upper edge, a dark joint and a soft reflection across each one. */
export function neonTiles(b: Ctx, theme: SnakeTheme, ox: number, oy: number, cell: number, cols: number, rows: number) {
  const { neon } = theme.ground;
  const line = Math.max(1, cell * 0.03);
  for (let y = 0; y < rows; y += 1)
    for (let x = 0; x < cols; x += 1) {
      const [px, py] = [ox + x * cell, oy + y * cell];
      const sheen = b.createLinearGradient(px, py, px + cell, py + cell);
      sheen.addColorStop(0, withAlpha(neon, 0.13));
      sheen.addColorStop(0.5, withAlpha(neon, 0.02));
      sheen.addColorStop(1, "rgb(0 0 0 / 0.2)");
      b.fillStyle = sheen;
      b.fillRect(px, py, cell, cell);
      b.fillStyle = withAlpha(mix(neon, "#ffffff", 0.3), 0.2);
      b.fillRect(px + line, py + line, cell - line * 2, line);
      b.fillRect(px + line, py + line, line, cell - line * 2);
      b.fillStyle = "rgb(0 0 0 / 0.4)";
      b.fillRect(px, py + cell - line, cell, line);
      b.fillRect(px + cell - line, py, line, cell);
    }
}

/** A clip that holds a tube off the floor: a clear bracket with a screw, turned across the tube. */
export function neonClip(ctx: Ctx, x: number, y: number, angle: number, size: number, scaleX = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = PAINTED;
  ctx.beginPath();
  ctx.roundRect(-size * 0.5 * scaleX, -size * 0.92, size * scaleX, size * 1.84, size * 0.3);
  ctx.fill();
  ctx.fillStyle = METAL;
  ctx.beginPath();
  ctx.roundRect(-size * 0.27 * scaleX, -size * 0.7, size * 0.54 * scaleX, size * 1.4, size * 0.2);
  ctx.fill();
  ctx.fillStyle = "rgb(40 34 56 / 0.75)";
  ctx.fillRect(-size * 0.27 * scaleX, -size * 0.12, size * 0.54 * scaleX, size * 0.24);
  ctx.restore();
}

/** The frame as one long tube on clips, its two ends meeting at the bottom. */
export function neonRim(ctx: Ctx, x: number, y: number, w: number, h: number, cell: number, wrap: boolean, color: string) {
  for (const [width, alpha] of [[16, 0.08], [10, 0.14], [6, 0.3]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = withAlpha(color, alpha);
    ctx.stroke();
  }
  for (const [k, tone] of layers(color)) {
    ctx.lineWidth = 3.6 * k;
    ctx.strokeStyle = tone;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  if (wrap) return;
  const every = Math.max(cell * 3, 48);
  for (const [long, side] of [[w, 0], [h, 1]] as const) {
    const n = Math.max(2, Math.round(long / every));
    for (let i = 0; i < n; i += 1)
      for (const far of [0, 1]) {
        if (!side && far && n % 2 && i === (n - 1) / 2) continue;
        const at = ((i + 0.5) / n) * long;
        if (side) neonClip(ctx, x + (far ? w - 1.8 : 1.8), y + at, Math.PI / 2, 3.2);
        else neonClip(ctx, x + at, y + (far ? h - 1.8 : 1.8), 0, 3.2);
      }
  }
  // Where the ends meet.
  ctx.fillStyle = PAINTED;
  ctx.fillRect(x + w / 2 - 9, y + h - 4.4, 18, 4.4);
  ctx.fillStyle = METAL;
  ctx.fillRect(x + w / 2 - 9, y + h - 4, 3, 3.6);
  ctx.fillRect(x + w / 2 + 6, y + h - 4, 3, 3.6);
}

// ---------------------------------------------------------------------------
// Frame
// ---------------------------------------------------------------------------

export type Sign = { tone: string; paths: string[] };
/** Two signs for every map, 20 units across: bent from thin tubes here, cut from paper in the bold style. */
export const SIGNS: Record<string, Sign[]> = {
  tufts: [
    { tone: "#ff7d9c", paths: ["M0 -2C-6 -10 6 -10 0 -2C8 -8 10 3 1 0C8 7 -1 11 0 2C-4 11 -10 5 -1 0C-10 2 -8 -8 0 -2"] },
    { tone: "#7dff8a", paths: ["M-8 6C-8 -4 0 -8 8 -6C7 3 0 8 -8 6L3 -2"] },
  ],
  daisies: [
    { tone: "#ffffff", paths: ["M0 -3C-4 -11 4 -11 0 -3M3 -1C11 -6 11 3 3 1M2 3C7 11 -1 11 0 3M-2 3C-10 9 -11 1 -3 0M-3 -1C-11 -5 -6 -11 -1 -3"] },
    { tone: "#ffd84a", paths: ["M0 7C-10 7 -9 -7 -1 -1L0 7L1 -1C9 -7 10 7 0 7M0 7L0 -3"] },
  ],
  gingham: [
    { tone: "#ff5d6c", paths: ["M0 9C-9 2 -9 -5 0 -4C9 -5 9 2 0 9M-4 -5L0 -9L4 -5"] },
    { tone: "#ffe07a", paths: ["M-9 5L0 -8L9 5C4 8 -4 8 -9 5M-3 2L-3 2.2M3 1L3 1.2"] },
  ],
  flakes: [
    { tone: "#c8f2ff", paths: ["M0 -9L0 9M-8 -4.5L8 4.5M-8 4.5L8 -4.5M-3 -8L0 -5L3 -8M-3 8L0 5L3 8"] },
    { tone: "#7dffc8", paths: ["M0 -9L5 -2L2 -2L7 5L-7 5L-2 -2L-5 -2ZM0 5L0 9"] },
  ],
  ripples: [
    { tone: "#ffb84a", paths: ["M-9 0C-4 -8 4 -7 7 0C4 7 -4 8 -9 0M7 0L11 -5L11 5ZM-5 -1L-5 -0.8"] },
    { tone: "#ff7fb0", paths: ["M0 -9L2.6 -3L9 -2.6L4 1.6L5.8 8L0 4.4L-5.8 8L-4 1.6L-9 -2.6L-2.6 -3Z"] },
  ],
  sprinkles: [
    { tone: "#ff6fc4", paths: ["M0 -9A5.5 5.5 0 1 1 -0.1 -9M0 2L0 10M0 -3.5A2 2 0 1 1 2.5 -3"] },
    { tone: "#6fe8ff", paths: ["M-5 0A5 5 0 1 1 5 0A5 5 0 1 1 -5 0M-5 0L-10 -4L-10 4ZM5 0L10 -4L10 4Z"] },
  ],
  stars: [
    { tone: "#7dff9a", paths: ["M-2.5 9L-2.5 -6C-2.5 -10 2.5 -10 2.5 -6L2.5 9M-2.5 3L-7 3L-7 -3M2.5 0L7 0L7 -5"] },
    { tone: "#ffe27a", paths: ["M5 -8C-8 -9 -9 8 4 8C-2 5 -2 -4 5 -8"] },
  ],
  cracks: [
    { tone: "#ff7a2e", paths: ["M0 9C-9 8 -7 -1 -2 -9C-1 -4 2 -4 3 -6C8 1 8 8 0 9M0 9C-3 6 -1 3 0 1C2 4 3 7 0 9"] },
    { tone: "#ffc24a", paths: ["M-10 8L-4 -4L4 -4L10 8ZM-4 -4L-1 1L1 -2L4 -4M0 -7L0 -10"] },
  ],
  raked: [
    { tone: "#a8ff8a", paths: ["M0 9L0 -9M0 -4C4 -9 9 -8 9 -8C8 -3 4 -2 0 -1M0 2C-4 -3 -9 -2 -9 -2C-8 3 -4 4 0 5"] },
    { tone: "#ff8f7a", paths: ["M-9 -7L9 -7M-7 -3L7 -3M-5 -7L-6 9M5 -7L6 9"] },
  ],
  toadstools: [
    { tone: "#ff5a48", paths: ["M-9 0C-9 -11 9 -11 9 0ZM-3 0L-3 8L3 8L3 0M-3.5 -4L-3.5 -3.8M3 -5L3 -4.8"] },
    { tone: "#8affd8", paths: ["M-5 2C-5 -7 5 -7 5 2ZM0 2L0 9"] },
  ],
  leaves: [
    { tone: "#ff9a3a", paths: ["M0 -9L2 -5L5 -6L4 -2L9 -2L5 2L6 5L0 4L-6 5L-5 2L-9 -2L-4 -2L-5 -6L-2 -5ZM0 4L0 10"] },
    { tone: "#ff5d5d", paths: ["M0 -5C-10 -9 -9 9 -2 9L0 8L2 9C9 9 10 -9 0 -5M0 -5C0 -8 2 -10 4 -10"] },
  ],
};

/** A dark panel round the floor, edged by a second tube, with the map's signs lit up on it. */
export function neonFrame(b: Ctx, theme: SnakeTheme, x: number, y: number, w: number, h: number, u: number) {
  const { neon, kind } = theme.ground;
  const scale = b.getTransform().a;
  b.save();
  b.beginPath();
  b.roundRect(x - u, y - u, w + 2 * u, h + 2 * u, u * 0.7);
  b.fillStyle = "#0b0816";
  b.fill();
  b.clip();
  // Light from the inner tube falls off across the panel.
  for (const [wide, alpha] of [[1.7, 0.07], [1.1, 0.09], [0.6, 0.12]]) {
    b.lineWidth = wide * u;
    b.strokeStyle = withAlpha(neon, alpha);
    b.strokeRect(x, y, w, h);
  }
  const signs = SIGNS[kind];
  let id = 0;
  const put = (px: number, py: number) => {
    const { tone, paths } = signs[id++ % signs.length];
    b.save();
    b.translate(px, py);
    b.scale(u / 31, u / 31);
    neonPool(b, tone, 24, 0.42);
    b.lineCap = b.lineJoin = "round";
    for (const d of paths) {
      const path = new Path2D(d);
      b.save();
      b.shadowColor = tone;
      b.shadowBlur = 0.2 * u * scale;
      b.lineWidth = 2.1;
      b.strokeStyle = tone;
      b.stroke(path);
      b.restore();
      b.lineWidth = 0.85;
      b.strokeStyle = mix(tone, "#ffffff", 0.8);
      b.stroke(path);
    }
    b.restore();
  };
  // Small lamps sit between the signs.
  const lamp = (px: number, py: number) => {
    b.beginPath();
    b.arc(px, py, u * 0.055, 0, Math.PI * 2);
    b.fillStyle = mix(neon, "#ffffff", 0.55);
    b.shadowColor = neon;
    b.shadowBlur = u * 0.3 * scale;
    b.fill();
    b.shadowBlur = 0;
  };
  const off = u * 0.5;
  for (const side of [0, 1, 2, 3]) {
    const long = (side % 2 ? h : w) + u;
    const n = Math.max(2, Math.round(long / (u * 2)));
    for (let i = 0; i < n; i += 1)
      for (const [k, draw] of [[i / n, put], [(i + 0.5) / n, lamp]] as const) {
        const at = k * long;
        if (side === 0) draw(x - off + at, y - off);
        else if (side === 1) draw(x + w + off, y - off + at);
        else if (side === 2) draw(x + w + off - at, y + h + off);
        else draw(x - off, y + h + off - at);
      }
  }
  b.beginPath();
  b.roundRect(x - u * 0.94, y - u * 0.94, w + u * 1.88, h + u * 1.88, u * 0.64);
  for (const [k, tone] of layers(neon)) {
    b.lineWidth = u * 0.085 * k;
    b.strokeStyle = tone;
    b.stroke();
  }
  b.restore();
}
