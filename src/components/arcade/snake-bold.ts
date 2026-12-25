import { mix, withAlpha } from "./engine";
import type { Field, Stone } from "./snake-court";
import { BOLD_DUSK } from "./snake-finish";
import { SIGNS } from "./snake-neon";

/** The bold style's boards: rounded tiles in two strong colors, a thick lacquered frame and the map's signs cut from paper. */

type Ctx = CanvasRenderingContext2D;
type Board = { tiles: [string, string]; frame: string; wall: string; dots: string[] };

const BOARDS: Record<string, Board> = {
  tufts: { tiles: ["#ffcf7a", "#ffc163"], frame: "#2f9e6e", wall: "#e8674a", dots: ["#ffb04a", "#ffdf9c"] },
  daisies: { tiles: ["#a6e05a", "#96d64a"], frame: "#2b8f5a", wall: "#d98a4a", dots: ["#ffffff", "#ffe066", "#7cc43a"] },
  gingham: { tiles: ["#ffffff", "#bcd8ff"], frame: "#e84a5a", wall: "#f0a552", dots: ["#8fbcff", "#ff9aa5"] },
  flakes: { tiles: ["#f2f9ff", "#dcecff"], frame: "#3f74d8", wall: "#7fb4f2", dots: ["#b4d4ff", "#ffffff"] },
  ripples: { tiles: ["#5fdcd6", "#48cfcd"], frame: "#f2b35a", wall: "#2f8fb8", dots: ["#a8f5ee", "#2fb8bc"] },
  sprinkles: { tiles: ["#ffcfe4", "#ffb9d7"], frame: "#a24ae0", wall: "#ff5f9f", dots: ["#ff5fa2", "#4fc8f0", "#ffc93a", "#ffffff"] },
  stars: { tiles: ["#4a3a9c", "#40318c"], frame: "#1f1658", wall: "#8f6fe0", dots: ["#ffe27a", "#6f5ac8", "#ffffff"] },
  cracks: { tiles: ["#4a3444", "#3e2a3a"], frame: "#f0522a", wall: "#8a5a68", dots: ["#ff7a2e", "#ffb83a", "#5e4456"] },
  raked: { tiles: ["#f7efdc", "#ece1c8"], frame: "#c8412f", wall: "#7f8c8f", dots: ["#d8caa8", "#ffffff"] },
  toadstools: { tiles: ["#4fa04a", "#439240"], frame: "#5a2f7c", wall: "#a8794f", dots: ["#ff5a48", "#7cc85a", "#fff0d8"] },
  leaves: { tiles: ["#f2b04a", "#e8a03c"], frame: "#9a3a2c", wall: "#7a4a8a", dots: ["#d8502a", "#ffd06a", "#c9702a"] },
};

const rnd = (n: number) => {
  let h = Math.imul((n * 16) | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function boldStone(kind: string): { stone: Stone; dusk: string } {
  const { wall, dots } = BOARDS[kind];
  const top = mix(wall, "#ffffff", 0.08);
  const stone: Stone = { side: mix(wall, BOLD_DUSK, 0.45), rim: mix(wall, BOLD_DUSK, 0.12), top, light: mix(wall, "#ffffff", 0.7), block: [top, top], plants: null };
  if (kind === "sprinkles") stone.gum = dots.slice(0, 3);
  return { stone, dusk: BOLD_DUSK };
}

export function paintBold(b: Ctx, kind: string, f: Field) {
  const { x, y, w, h, cell: u } = f;
  const { tiles, frame, dots } = BOARDS[kind];
  const slab = (grow: number, dy: number, radius: number, color: string, less = 0) => {
    b.beginPath();
    b.roundRect(x - grow * u, y - grow * u + dy * u, w + 2 * grow * u, h + (2 * grow - less) * u, radius * u);
    b.fillStyle = color;
    b.fill();
  };
  b.save();
  // Frame: dark foot, face, a line of light along the top.
  slab(1, 0, 0.8, mix(frame, BOLD_DUSK, 0.5));
  slab(1, 0, 0.8, frame, 0.16);
  b.lineCap = b.lineJoin = "round";
  b.beginPath();
  b.moveTo(x - u * 0.35, y - u * 0.87);
  b.lineTo(x + w * 0.45, y - u * 0.87);
  b.moveTo(x + w * 0.45 + u * 0.35, y - u * 0.87);
  b.lineTo(x + w * 0.45 + u * 0.7, y - u * 0.87);
  b.strokeStyle = "rgb(255 255 255 / 0.55)";
  b.lineWidth = u * 0.08;
  b.stroke();

  // Signs, each with a hard shadow; closed shapes are filled.
  let id = 0;
  const sign = (px: number, py: number) => {
    const { tone, paths } = SIGNS[kind][id++ % 2];
    const near = Math.abs(brightness(tone) - brightness(frame)) < 42;
    const color = near ? mix(tone, "#ffffff", 0.75) : mix(tone, "#ffffff", 0.18);
    b.save();
    b.translate(px, py);
    b.scale(u / 33, u / 33);
    for (const [dx, dy, fill, line] of [[1.4, 2.2, withAlpha(BOLD_DUSK, 0.45), withAlpha(BOLD_DUSK, 0)], [0, 0, color, mix(color, BOLD_DUSK, 0.55)]] as const) {
      b.save();
      b.translate(dx, dy);
      for (const d of paths) {
        const path = new Path2D(d);
        b.fillStyle = b.strokeStyle = fill;
        b.lineWidth = 3;
        b.stroke(path);
        b.fill(path);
        b.strokeStyle = line;
        b.lineWidth = 0.9;
        b.stroke(path);
      }
      b.restore();
    }
    b.restore();
  };
  const off = u * 0.53;
  for (const side of [0, 1, 2, 3]) {
    const long = (side % 2 ? h : w) + 2 * off;
    const n = Math.max(2, Math.round(long / (u * 1.95)));
    for (let i = 0; i < n; i += 1)
      for (const k of [i / n, (i + 0.5) / n]) {
        const at = k * long;
        const [px, py] = side === 0 ? [x - off + at, y - off] : side === 1 ? [x + w + off, y - off + at] : side === 2 ? [x + w + off - at, y + h + off - u * 0.08] : [x - off, y + h + off - at];
        if (k === i / n) sign(px, py);
        else {
          b.beginPath();
          b.arc(px, py, u * 0.09, 0, Math.PI * 2);
          b.fillStyle = mix(frame, "#ffffff", 0.45);
          b.fill();
        }
      }
  }

  // Tiles in their tray.
  slab(0.12, 0, 0.3, mix(tiles[1], BOLD_DUSK, 0.5));
  const [cols, rows] = [Math.round(w / u), Math.round(h / u)];
  for (let j = 0; j < rows; j += 1)
    for (let i = 0; i < cols; i += 1) {
      const c = kind === "gingham" ? ((i % 2) + (j % 2)) / 2 : (i + j) % 2;
      const [px, py] = [x + i * u, y + j * u];
      b.beginPath();
      b.roundRect(px + u * 0.025, py + u * 0.025, u * 0.95, u * 0.95, u * 0.17);
      b.fillStyle = mix(tiles[0], tiles[1], c);
      b.fill();
      // Now and then a small cut-out lies on a tile.
      const v = j * cols + i;
      if (rnd(v * 3 + cols) > 0.13) continue;
      const [mx, my, tone] = [px + u * (0.35 + rnd(v * 5) * 0.3), py + u * (0.35 + rnd(v * 7) * 0.3), dots[Math.floor(rnd(v * 11) * dots.length)]];
      const petals = Math.floor(rnd(v * 13) * 3);
      b.fillStyle = tone;
      b.beginPath();
      if (petals === 0) b.arc(mx, my, u * 0.1, 0, Math.PI * 2);
      else if (petals === 1) b.ellipse(mx, my, u * 0.17, u * 0.06, rnd(v * 17) * 3, 0, Math.PI * 2);
      else for (let k = 0; k < 4; k += 1) {
        const a = k * (Math.PI / 2) + rnd(v * 19);
        b.moveTo(mx + Math.cos(a) * u * 0.08 + u * 0.065, my + Math.sin(a) * u * 0.08);
        b.arc(mx + Math.cos(a) * u * 0.08, my + Math.sin(a) * u * 0.08, u * 0.065, 0, Math.PI * 2);
      }
      b.fill();
    }
  // The frame's hard shadow on the tiles.
  b.beginPath();
  b.roundRect(x - 0.12 * u, y - 0.12 * u, w + 0.24 * u, h + 0.24 * u, 0.3 * u);
  b.clip();
  b.fillStyle = withAlpha(BOLD_DUSK, 0.26);
  b.fillRect(x - u, y - u, w + 2 * u, u * 1.2);
  b.fillRect(x - u, y + u * 0.2, u * 1.08, h);
  b.restore();
}

function brightness(color: string) {
  const v = parseInt(color.slice(1), 16);
  return ((v >> 16) & 255) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11;
}
