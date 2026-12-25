import { mix, toRgb } from "./engine";
import { gates, rnd, sheet, wallDecor, wallPath, type Ctx, type Figure, type MazeColors, type Technique } from "./gem-chase-figures";

/**
 * Soft Clay for Gem Chase: every part is given a real rounded height, then lit from the top left dot by dot, so the
 * rolled walls and modelled figures catch light and shade like clay on a table.
 */

const FAR = 1e9;

/** How deep every dot lies inside the shape, in dots (exact Euclidean distance to the nearest dot outside). */
export function depthOf(inside: (i: number) => boolean, w: number, h: number) {
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i += 1) out[i] = inside(i) ? FAR : 0;
  const n = Math.max(w, h);
  const f = new Float32Array(n);
  const v = new Int32Array(n);
  const z = new Float32Array(n + 1);
  const pass = (from: number, step: number, size: number) => {
    let any = false;
    for (let q = 0; q < size; q += 1) {
      f[q] = out[from + q * step];
      any ||= f[q] < FAR;
    }
    if (!any) return;
    let k = 0;
    v[0] = 0;
    z[0] = -FAR;
    z[1] = FAR;
    for (let q = 1; q < size; q += 1) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k -= 1;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k += 1;
      v[k] = q;
      z[k] = s;
      z[k + 1] = FAR;
    }
    k = 0;
    for (let q = 0; q < size; q += 1) {
      while (z[k + 1] < q) k += 1;
      out[from + q * step] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let x = 0; x < w; x += 1) pass(x, w, h);
  for (let y = 0; y < h; y += 1) pass(y * w, 1, w);
  for (let i = 0; i < out.length; i += 1) out[i] = Math.sqrt(out[i]);
  return out;
}

const MARKS = 512;
let thumbs: Float32Array | null = null;

/** Lumps, fingerprints and tool nicks as a height map that repeats without a seam. */
function thumbMarks() {
  if (thumbs) return thumbs;
  const map = new Float32Array(MARKS * MARKS);
  const wave = (cells: number, strength: number, seed: number) => {
    const size = MARKS / cells;
    const at = (x: number, y: number) => rnd(((x + cells) % cells) + ((y + cells) % cells) * 131 + seed) - 0.5;
    for (let y = 0; y < MARKS; y += 1)
      for (let x = 0; x < MARKS; x += 1) {
        const [cx, cy] = [Math.floor(x / size), Math.floor(y / size)];
        const [u, v] = [x / size - cx, y / size - cy];
        const [su, sv] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
        const top = at(cx, cy) + (at(cx + 1, cy) - at(cx, cy)) * su;
        const low = at(cx, cy + 1) + (at(cx + 1, cy + 1) - at(cx, cy + 1)) * su;
        map[y * MARKS + x] += (top + (low - top) * sv) * strength;
      }
  };
  wave(16, 5, 3);
  wave(48, 1.3, 70);
  const stampAt = (cx: number, cy: number, r: number, height: (dx: number, dy: number) => number) => {
    for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) map[((cy + dy + MARKS) % MARKS) * MARKS + ((cx + dx + MARKS) % MARKS)] += height(dx, dy);
  };
  for (let i = 0; i < 17; i += 1) {
    const [turn, r] = [rnd(i + 40) * Math.PI, 24];
    stampAt(Math.floor(rnd(i) * MARKS), Math.floor(rnd(i + 20) * MARKS), r, (dx, dy) => {
      const [u, v] = [dx * Math.cos(turn) + dy * Math.sin(turn), -dx * Math.sin(turn) + dy * Math.cos(turn)];
      const d = Math.hypot(u / 0.72, v);
      if (d >= r) return 0;
      const fade = 1 - (d / r) ** 2;
      return fade * (-1.3 + 0.34 * Math.sin(Math.hypot(u / 0.72, v + 9) * 1.35));
    });
  }
  for (let i = 0; i < 34; i += 1) {
    const [turn, long] = [rnd(i + 200) * Math.PI, 4 + rnd(i + 260) * 7];
    stampAt(Math.floor(rnd(i + 300) * MARKS), Math.floor(rnd(i + 400) * MARKS), 11, (dx, dy) => {
      const [u, v] = [dx * Math.cos(turn) + dy * Math.sin(turn), -dx * Math.sin(turn) + dy * Math.cos(turn)];
      return Math.abs(u) < long && Math.abs(v) < 1.4 ? -0.8 * (1 - Math.abs(v) / 1.4) : 0;
    });
  }
  thumbs = map;
  return map;
}

/** Turns a flat shape on `flat` (its own colors) into clay: `round` is how far in from the edge it curves, in units. */
function model(flat: HTMLCanvasElement, k: number, round: number, marks: number, seed: number) {
  const [w, h] = [flat.width, flat.height];
  const g = flat.getContext("2d", { willReadFrequently: true })!;
  const image = g.getImageData(0, 0, w, h);
  const px = image.data;
  const slab = round === 0;
  const depth = slab ? null : depthOf((i) => px[i * 4 + 3] > 127, w, h);
  const bumps = thumbMarks();
  const high = new Float32Array(w * h);
  const reach = round * k;
  const map = 1.7 / k;
  const [ox, oy] = [Math.floor(rnd(seed) * MARKS), Math.floor(rnd(seed + 1) * MARKS)];
  for (let y = 0; y < h; y += 1) {
    const row = ((Math.floor(y * map) + oy) % MARKS) * MARKS;
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      let z = 0;
      if (depth) {
        if (!depth[i]) continue;
        const t = 1 - Math.min(1, depth[i] / reach);
        z = reach * 0.62 * Math.sqrt(1 - t * t);
      }
      high[i] = z + bumps[row + ((Math.floor(x * map) + ox) % MARKS)] * marks * k;
    }
  }
  if (depth) {
    // The edge is made of dots, so its first heights are evened out or every step would show as a crease.
    for (let turn = 0; turn < (w * h < 40000 ? 3 : 1); turn += 1)
      for (const step of [1, w]) {
        let before = 0;
        for (let i = step; i < high.length - step; i += 1) {
          before = step === 1 ? high[i - 1] : high[i - w];
          if (depth[i]) high[i] = (before + high[i] * 2 + high[i + step]) / 4;
        }
      }
  }
  for (let y = 0; y < h; y += 1) {
    const [up, down] = [y ? -w : 0, y < h - 1 ? w : 0];
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      if (!px[i * 4 + 3]) continue;
      const [left, right] = [x ? -1 : 0, x < w - 1 ? 1 : 0];
      // A wide slope, so single dots do not show as steps.
      const sx = (high[i + right + up] + high[i + right] * 2 + high[i + right + down] - high[i + left + up] - high[i + left] * 2 - high[i + left + down]) / 8;
      const sy = (high[i + down + left] + high[i + down] * 2 + high[i + down + right] - high[i + up + left] - high[i + up] * 2 - high[i + up + right]) / 8;
      const long = Math.sqrt(sx * sx + sy * sy + 1);
      const facing = (sx * 0.47 + sy * 0.6 + 0.65) / long;
      const lit = facing / 0.65;
      const shine = Math.max(0, (sx * 0.26 + sy * 0.34 + 0.904) / long);
      const gloss = shine ** 22 * 0.11 * (depth ? 1 : 0.5);
      const o = i * 4;
      if (lit < 1) {
        // Shade turns warm and deep rather than black.
        const t = Math.min(1, (1 - Math.max(0, lit)) * 0.72);
        px[o] = px[o] * (1 - t * 0.82) + 34 * t * 0.5;
        px[o + 1] = px[o + 1] * (1 - t * 0.92) + 12 * t * 0.5;
        px[o + 2] = px[o + 2] * (1 - t * 0.86) + 30 * t * 0.5;
      } else {
        const t = Math.min(0.55, (lit - 1) * 0.85);
        px[o] += (255 - px[o]) * t;
        px[o + 1] += (250 - px[o + 1]) * t;
        px[o + 2] += (238 - px[o + 2]) * t;
      }
      px[o] += (255 - px[o]) * gloss;
      px[o + 1] += (252 - px[o + 1]) * gloss;
      px[o + 2] += (244 - px[o + 2]) * gloss;
    }
  }
  g.putImageData(image, 0, 0);
  return flat;
}

/** Presses a finished lump onto `g`, with the shadow it throws on what lies below. */
function press(g: Ctx, lump: HTMLCanvasElement, k: number, drop: number, strength = 0.5) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (drop) {
    g.shadowColor = `rgba(30, 10, 24, ${strength})`;
    g.shadowBlur = drop * 1.5 * k;
    g.shadowOffsetX = drop * 0.55 * k;
    g.shadowOffsetY = drop * k;
  }
  g.drawImage(lump, 0, 0);
  g.restore();
}

/** Clay is never as dark or as loud as light on a screen. */
export const clayTone = (color: string) => {
  const [r, g, b] = toRgb(color);
  const light = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
  return light < 0.2 ? mix(color, "#8d7f94", 0.3 * (1 - light / 0.2) + 0.04) : mix(color, "#c9a58c", 0.08);
};

export function clay(maze: MazeColors): Technique {
  const floor = mix(clayTone(maze.background), maze.floor, 0.05);
  const body = mix(clayTone(maze.surface), maze.wall, 0.24);
  return {
    id: "clay",
    background: maze.background,
    foreground: maze.foreground,
    muted: mix(maze.foreground, maze.background, 0.35),
    font: "ui-rounded, 'Arial Rounded MT Bold', 'Nunito', system-ui, sans-serif",
    paint(g, grid, tile) {
      const [cols, rows] = [grid[0].length, grid.length];
      const k = g.getTransform().a;
      const layer = () => {
        const s = sheet(cols * tile * k, rows * tile * k, true);
        s.g.setTransform(k, 0, 0, k, 0, 0);
        s.g.lineJoin = s.g.lineCap = "round";
        return s;
      };
      const put = (lump: HTMLCanvasElement, drop: number, strength?: number) => {
        const s = sheet(lump.width, lump.height);
        press(s.g, lump, k, drop, strength);
        g.drawImage(s.canvas, 0, 0, cols * tile, rows * tile);
      };
      // The table: a slab rolled flat, with the marks of the hands that did it.
      const base = layer();
      base.g.fillStyle = floor;
      base.g.fillRect(0, 0, cols * tile, rows * tile);
      put(model(base.canvas, k, 0, 0.3, 5), 0);
      const outline = wallPath(grid, tile, 2.2, 7, 0.7);
      const walls = layer();
      walls.g.fillStyle = body;
      walls.g.fill(outline);
      put(model(walls.canvas, k, 9.4, 0.2, 11), 3.2, 0.7);
      // The equipped material, pressed on in small pieces.
      for (const part of wallDecor(grid, tile, maze.texture)) {
        const s = layer();
        s.g.clip(wallPath(grid, tile, 4.6, 5));
        s.g.fillStyle = s.g.strokeStyle = part.color;
        if (part.line) {
          s.g.lineWidth = part.line * 1.1;
          s.g.globalAlpha = 0.7;
          s.g.stroke(part.path);
          put(s.canvas, 0);
        } else {
          s.g.fill(part.path);
          put(model(s.canvas, k, 1.8, 0.1, 17), 0.7, 0.45);
        }
      }
      // A rolled string in the wall color marks the edge the player steers by.
      const string = layer();
      string.g.strokeStyle = clayTone(maze.wall);
      string.g.lineWidth = 3.1;
      string.g.stroke(wallPath(grid, tile, 3.9, 5.6, 0.5));
      put(model(string.canvas, k, 1.6, 0.12, 23), 0.9, 0.5);
      const door = layer();
      door.g.strokeStyle = clayTone(maze.foreground);
      door.g.lineWidth = 4;
      door.g.beginPath();
      for (const p of gates(grid, tile)) {
        door.g.moveTo(p.x - tile / 2 + 2, p.y);
        door.g.lineTo(p.x + tile / 2 - 2, p.y);
      }
      door.g.stroke();
      put(model(door.canvas, k, 2, 0.1, 31), 1);
    },
    figure: (g, k, figure) => clayFigure(g, k, figure),
  };
}

function clayFigure(g: Ctx, k: number, { kind, body, bodyLine, color, parts, pose }: Figure) {
  const { width, height } = g.canvas;
  const m = g.getTransform();
  const shape = (p: Path2D, tint: string, line: number | undefined, round: number, inside: Path2D | null, marks = 0.1) => {
    const s = sheet(width, height, true);
    s.g.setTransform(m);
    s.g.lineJoin = s.g.lineCap = "round";
    if (inside) s.g.clip(inside);
    s.g.fillStyle = s.g.strokeStyle = tint;
    if (line) {
      s.g.lineWidth = line;
      s.g.stroke(p);
    } else {
      s.g.fill(p);
      if (!inside && kind !== "spark") {
        // Corners round off, as they do under a thumb.
        s.g.lineWidth = pose.r * 0.1;
        s.g.stroke(p);
      }
    }
    return model(s.canvas, k, round, marks, pose.r + round);
  };
  const { r } = pose;
  if (body) press(g, shape(body, clayTone(color), bodyLine, bodyLine ? bodyLine / 2 : kind === "gem" ? r * 0.5 : r * 0.72, null), k, kind === "spark" ? 0.5 : kind === "glimmer" ? 1 : 1.9, 0.6);
  for (const part of parts) {
    if (part.role === "eye") press(g, shape(part.path, "#fffaf0", undefined, r * 0.3, null, 0), k, 0.6, 0.45);
    else if (part.role === "pupil") press(g, shape(part.path, part.color, undefined, r * 0.16, null, 0), k, 0.3, 0.4);
    else if (part.role === "mouth") press(g, shape(part.path, part.color, part.line, (part.line ?? 1) / 2, null, 0), k, 0.4, 0.4);
    else press(g, shape(part.path, clayTone(part.color), part.line, part.line ? part.line / 2 : r * (kind === "prism" ? 0.3 : 0.14), part.role === "mark" ? body : null, 0.05), k, 0.45, 0.35);
  }
}
