import { blit } from "./canvas-blit";
import { mix, withAlpha } from "./engine";
import { GAP, GROUND, PIPE_W, TIP, extras, hash, type FlutterTheme } from "./flutter-base";
import { LIVE_PILLARS, PAINTED_PILLARS } from "./flutter-painted-pillars";
import { bare, blank, pictureStore } from "./flutter-pen";

/**
 * Flutter's pillars. Every skin fills exactly the outline of the hitbox and is brightest at its point, so the gap
 * always reads clearly. A skin measures along the pillar from its point: `d` = 0 is the point, larger is farther in.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const W = PIPE_W;

/** The standard crystals in each place of the journey: light, bright, body, deep, and their glow as "r, g, b". */
const ROCKS = [
  ["#eafff0", "#5fd3a0", "#167a66", "#0a4a4a", "255, 246, 205"],
  ["#fff3c4", "#ffab4a", "#c4483f", "#6b2348", "255, 236, 170"],
  ["#e2fbff", "#5fd6ff", "#2468b8", "#122f6e", "214, 232, 255"],
  ["#ffffff", "#c9d9e6", "#5f7a94", "#2b3e54", "222, 235, 240"],
  ["#ffe8ff", "#d58aff", "#7336c4", "#33156e", "255, 190, 210"],
] as const;
/** The shade a place throws on the other skins, darker toward the ground and the sky. */
const SHADES = [["#12343c", 0.34], ["#4a1440", 0.5], ["#070d34", 0.62], ["#101822", 0.6], ["#160634", 0.62]] as const;
export const rockColors = (place: number) => ROCKS[place];

/** Skins that move, as [time of one round, pictures in it]. The glint on ice is drawn live instead. */
export const MOVES: Record<string, [number, number]> = { magma: [2200, 8], neon: [1400, 8], coral: [3141, 8], clockwork: [5655, 14] };

/** The outline of one half of a pair: its point is at the top when it stands `up` from the ground. */
export function pillarPath(c: Ctx, up: boolean, y: number, h: number) {
  const [tip, end, s] = up ? [y, y + h, 1] : [y + h, y, -1];
  c.beginPath();
  c.moveTo(0, end);
  c.lineTo(0, tip + s * TIP);
  c.lineTo(W / 2, tip);
  c.lineTo(W, tip + s * TIP);
  c.lineTo(W, end);
  c.closePath();
}

/** One half while it is being drawn: `y(d)` turns a distance from the point into a height. */
type Half = { c: Ctx; y: (d: number) => number; s: number; h: number; seed: number; now: number; animate: boolean; pen: boolean; place: number };

function poly(c: Ctx, points: number[]) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
}
/** A block across the pillar from `d` to `d + size`. */
const block = ({ c, y, s }: Half, x: number, d: number, w: number, size: number) => c.fillRect(x, s > 0 ? y(d) : y(d + size), w, size);
function across(c: Ctx, stops: string[], x0 = 0, x1 = W) {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  stops.forEach((stop, i) => g.addColorStop(i / (stops.length - 1), stop));
  return g;
}
function inward({ c, y }: Half, stops: string[], from: number, to: number) {
  const g = c.createLinearGradient(0, y(from), 0, y(to));
  stops.forEach((stop, i) => g.addColorStop(i / (stops.length - 1), stop));
  return g;
}

/** Bamboo's greens as thinned ink; the rope becomes a red cord. */
const INKED: Record<string, string> = { "#24471f": "#2a2824", "#6aa437": "#7c866a", "#e0f09a": "#f0e8cc", "#a4cf58": "#aab292", "#4f8428": "#5c6250", "#4b8230": "#5e6452", "#b6d870": "#d2d0b0", "#7db043": "#8c957a", "#356722": "#44493c", "#2f5a1f": "#24211f", "#eef7b4": "#f6ecd2", "#1f3f1a": "#24211f", "#c9a067": "#c4432a", "#7c5428": "#6a1c12", "#3f7d2a": "#4c5044", "#8ecb4c": "#24211f" };

/** Three stalks bound together. */
function stalks(half: Half, tone: (green: string) => string) {
  const { c, y, h, seed } = half;
  c.fillStyle = tone("#24471f");
  c.fillRect(0, Math.min(y(0), y(h)), W, h);
  for (const [x, w, k] of [[0, 23, 0], [47, 23, 2], [21, 28, 1]] as const) {
    c.fillStyle = across(c, k === 1 ? [tone("#6aa437"), tone("#e0f09a"), tone("#a4cf58"), tone("#4f8428")] : [tone("#4b8230"), tone("#b6d870"), tone("#7db043"), tone("#356722")], x, x + w);
    c.fillRect(x, Math.min(y(0), y(h)), w, h);
    for (let d = 26 + k * 17 + hash(seed + k) * 14; d < h; d += 58 + k * 5) {
      c.fillStyle = tone("#2f5a1f");
      block(half, x, d, w, 2.6);
      c.fillStyle = tone("#eef7b4");
      block(half, x + 1, d + 2.6, w - 2, 2.2);
    }
    c.fillStyle = tone("#1f3f1a");
    c.fillRect(x + w - 1.6, Math.min(y(0), y(h)), 1.6, h);
  }
  for (let d = 74; d < h; d += 176) {
    // Rope, wound twice.
    c.fillStyle = tone("#c9a067");
    block(half, 0, d, W, 11);
    c.strokeStyle = tone("#7c5428");
    c.lineWidth = 1.5;
    c.beginPath();
    for (let x = -4; x < W; x += 7) {
      c.moveTo(x, y(d));
      c.lineTo(x + 7, y(d + 11));
    }
    c.stroke();
  }
  for (let i = 0; i * 88 < h; i += 1) {
    const d = 112 + i * 88 + hash(seed + i) * 20;
    const side = i % 2 ? 1 : -1;
    const x = i % 2 ? 24 : 46;
    for (const [a, l] of [[0.2, 24], [0.75, 20], [-0.35, 17]]) {
      const [ex, ey] = [x + side * Math.cos(a) * l, y(d) + Math.sin(a) * l];
      const [mx, my] = [(x + ex) / 2, (y(d) + ey) / 2];
      c.fillStyle = a > 0.5 ? tone("#3f7d2a") : tone("#8ecb4c");
      c.beginPath();
      c.moveTo(x, y(d));
      c.quadraticCurveTo(mx + Math.sin(a) * 5, my - 6, ex, ey);
      c.quadraticCurveTo(mx - Math.sin(a) * 5, my + 6, x, y(d));
      c.fill();
    }
  }
}

const SKINS: Record<string, (half: Half) => void> = {
  // Three culms bound together, leaves in between.
  bamboo: (half) => stalks(half, (green) => green),
  // A tower of old brick with lit windows and moss at its crown.
  brick(half) {
    const { c, y, s, h, seed } = half;
    c.fillStyle = "#5c2b2c";
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    const colors = ["#c8613f", "#b34f38", "#d9784c", "#a14336", "#c25a45"];
    for (let row = 0; row * 14 < h + 14; row += 1)
      for (let i = -1; i < 3; i += 1) {
        const n = hash(row * 7 + i * 3 + seed);
        const x = i * 28 + (row % 2 ? 14 : 0);
        c.fillStyle = colors[Math.floor(n * 5)];
        block(half, x + 1, row * 14 + 1, 26, 12);
        if (half.pen) continue;
        c.fillStyle = "rgba(255, 220, 180, 0.35)";
        c.fillRect(x + 1, (s > 0 ? y(row * 14 + 1) : y(row * 14 + 13)), 26, 2);
        c.fillStyle = "rgba(50, 10, 26, 0.3)";
        c.fillRect(x + 1, (s > 0 ? y(row * 14 + 11) : y(row * 14 + 3)) , 26, 2);
      }
    c.fillStyle = "#e4c49a";
    block(half, 0, 34, W, 10);
    c.fillStyle = "#8a5f4c";
    block(half, 0, 44, W, 3);
    for (let d = 92; d < h; d += 154) {
      const [top, foot] = s > 0 ? [y(d), y(d + 48)] : [y(d + 48), y(d)];
      const window = (r: number, color: string | CanvasGradient) => {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(35 - r, foot);
        c.lineTo(35 - r, top + r);
        c.arc(35, top + r, r, Math.PI, 0);
        c.lineTo(35 + r, foot);
        c.closePath();
        c.fill();
      };
      window(17, "#e4c49a");
      const light = c.createLinearGradient(0, top, 0, foot);
      light.addColorStop(0, "#fff0ae");
      light.addColorStop(1, "#ff9d3c");
      window(12, light);
      c.fillStyle = "#5c2b2c";
      c.fillRect(34, top, 2, foot - top);
      c.fillRect(23, top + 24, 24, 2);
      c.fillStyle = "#e4c49a";
      c.fillRect(15, foot, 40, 5);
    }
    if (s > 0) {
      c.fillStyle = "#6fa348";
      c.beginPath();
      c.moveTo(-1, y(20));
      c.lineTo(35, y(-1));
      c.lineTo(71, y(20));
      for (let i = 0; i <= 7; i += 1) c.quadraticCurveTo(71 - i * 10 + 5, y(30 + hash(i + seed) * 12 - Math.abs(i - 3.5) * -1), 71 - i * 10 - 5, y(22 - (3.5 - Math.abs(i - 3.5)) * 4));
      c.closePath();
      c.fill();
    }
  },
  // Twisted sugar: broad red bands with a thin green one, turning round the stick.
  "candy-cane"(half) {
    const { c, y, h } = half;
    c.fillStyle = across(c, ["#e8dcea", "#ffffff", "#fff8fa", "#d9c4da"]);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    const band = (d: number, wide: number, color: string | CanvasGradient) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, y(d + 34));
      c.quadraticCurveTo(W * 0.4, y(d + 30), W, y(d - 12));
      c.lineTo(W, y(d - 12 + wide));
      c.quadraticCurveTo(W * 0.4, y(d + 30 + wide), 0, y(d + 34 + wide));
      c.closePath();
      c.fill();
    };
    for (let d = -40; d < h + 40; d += 76) {
      band(d, 36, across(c, ["#a30f35", "#f2415c", "#e0274a", "#8c0c33"]));
      band(d + 46, 6, across(c, ["#178a5e", "#4fd49a", "#0f6d50"]));
    }
  },
  // A fluted marble column, gold at its head, ivy climbing up.
  temple(half) {
    const { c, y, s, h, seed } = half;
    c.fillStyle = across(c, ["#cdb9a4", "#fff8ea", "#efe0cb", "#a88f86"]);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    for (let x = 5; x < W - 4; x += 10) {
      c.fillStyle = across(c, ["rgba(110, 78, 88, 0.65)", "rgba(190, 160, 150, 0.25)"], x, x + 5);
      if (half.pen) c.fillStyle = "#b39a8e";
      block(half, x, 58, 4.4, h - 58);
    }
    for (let d = 214; d < h; d += 158) {
      c.fillStyle = across(c, ["#a88f86", "#fff8ea", "#a88f86"]);
      block(half, 0, d, W, 9);
      c.fillStyle = "#8f746f";
      block(half, 0, d + 9, W, 2);
    }
    const gold = across(c, ["#9c6a22", "#ffe9a0", "#e0a83c", "#80501a"]);
    c.fillStyle = gold;
    block(half, 0, 0, W, 33);
    c.fillStyle = "#7d4e1b";
    block(half, 0, 31, W, 3);
    c.fillStyle = gold;
    block(half, 0, 46, W, 7);
    c.strokeStyle = "#84561f";
    c.lineWidth = 2;
    c.beginPath();
    for (const side of [-1, 1]) {
      // Scrolls either side of the capital.
      const cx = 35 + side * 20;
      const cy = y(23);
      for (let a = 0; a < 9; a += 0.4) {
        const r = 8 - a * 0.75;
        const [px, py] = [cx + Math.cos(a) * r * side, cy + Math.sin(a) * r * s];
        if (a) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
    }
    c.stroke();
    c.fillStyle = "#fdeec2";
    c.beginPath();
    c.arc(35, y(17), 5, 0, TAU);
    c.fill();
    for (let i = 0; i < 26; i += 1) {
      const d = h - 14 - i * 11;
      if (d < 78) break;
      const x = 14 + Math.sin(i * 0.55 + seed) * 11 + (i % 2 ? 7 : -5);
      const size = 7 + hash(i + seed) * 3.5;
      c.fillStyle = i % 3 ? "#4e8a4a" : "#86b65c";
      c.beginPath();
      c.moveTo(x, y(d) - size);
      c.quadraticCurveTo(x + size, y(d) - size * 0.6, x + size * 0.9, y(d) + size * 0.2);
      c.lineTo(x, y(d) + size);
      c.lineTo(x - size * 0.9, y(d) + size * 0.2);
      c.quadraticCurveTo(x - size, y(d) - size * 0.6, x, y(d) - size);
      c.fill();
    }
  },
  // Clear blue ice with fractures inside and frost at its point.
  ice(half) {
    const { c, y, s, h, seed, pen } = half;
    c.fillStyle = inward(half, ["#f4fdff", "#a9e4fb", "#4fa8dc", "#235f9e"], 0, 340);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    c.fillStyle = inward(half, ["#c9f0ff", "#5fb8e6", "#1d5c9c"], 0, 300);
    poly(c, [0, y(TIP), 19, y(9), 19, y(h), 0, y(h)]);
    c.fillStyle = pen ? "#3f93cf" : "rgba(26, 92, 160, 0.42)";
    poly(c, [52, y(9), W, y(TIP), W, y(h), 52, y(h)]);
    for (let i = 0; i < 8; i += 1) {
      const d = 34 + i * 56 + hash(seed + i * 3) * 26;
      const x = 8 + hash(seed * 7 + i) * 30;
      c.fillStyle = pen ? "#dff6ff" : `rgba(240, 252, 255, ${0.5 - i * 0.045})`;
      poly(c, [x, y(d), x + 25, y(d + 17), x + 15, y(d + 52), x - 6, y(d + 28)]);
      c.fillStyle = pen ? "#8ed0f2" : "rgba(30, 100, 170, 0.22)";
      poly(c, [x + 25, y(d + 17), x + 15, y(d + 52), x + 32, y(d + 40)]);
    }
    c.strokeStyle = "rgba(255, 255, 255, 0.85)";
    c.lineWidth = 1.3;
    c.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const d = 60 + i * 70 + hash(seed + i) * 24;
      c.moveTo(4, y(d));
      c.lineTo(24, y(d + 13));
      c.lineTo(31, y(d + 6));
      c.lineTo(66, y(d + 27));
      c.moveTo(24, y(d + 13));
      c.lineTo(28, y(d + 34));
    }
    c.stroke();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.moveTo(-1, y(TIP));
    c.lineTo(35, y(-1));
    c.lineTo(71, y(TIP));
    // Icicles hang down, whichever way the pillar points.
    for (let i = 0; i < 7; i += 1) {
      const x = 71 - i * 10.3;
      const drip = s > 0 ? 24 + hash(i + seed) * 20 : 23 + hash(i + seed) * 6;
      c.lineTo(x - 5, y(drip));
      c.lineTo(x - 10.3, y(21 - (3 - Math.abs(i - 3)) * 3.4));
    }
    c.closePath();
    c.fill();
  },
  // Cooled basalt in slabs, the fire still running between them.
  magma(half) {
    const { c, y, h, seed, now, animate, pen } = half;
    const beat = animate ? 0.5 + 0.5 * Math.sin((now / 2200) * TAU) : 0.7;
    c.fillStyle = inward(half, ["#fff2a8", "#ffb52e", "#ff6a1c", "#d8321e"], 0, 380);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    for (let row = -1; row * 27 < h; row += 1)
      for (let i = 0; i < 4; i += 1) {
        const at = (dx: number, dd: number, n: number) => [i * 25 - 3 + dx + (hash(row * 3 + i * 7 + n + seed) - 0.5) * 4 + (row % 2 ? 6 : -5), y(row * 27 + dd + 8 + (hash(row * 5 + i * 11 + n + seed) - 0.5) * 4)];
        const gap = 1.6 + beat * 0.6 + Math.max(0, 1.6 - row * 0.5);
        const points = [at(gap - 0.8, 1, 1), at(12, gap - 3, 2), at(25.8 - gap, 1, 3), at(25.8 - gap, 25, 4), at(13, 28.4 - gap, 5), at(gap - 0.8, 25, 6)].flat();
        c.fillStyle = ["#3b2832", "#291b26", "#4a323a"][Math.floor(hash(row * 9 + i + seed) * 3)];
        poly(c, points);
        if (pen) continue;
        c.strokeStyle = "rgba(255, 170, 110, 0.35)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(points[0], points[1]);
        c.lineTo(points[2], points[3]);
        c.lineTo(points[4], points[5]);
        c.stroke();
      }
    if (pen) return;
    const heat = inward(half, [`rgba(255, 140, 40, ${0.26 + beat * 0.2})`, "rgba(255, 70, 20, 0.08)", "rgba(20, 4, 20, 0.35)"], 0, 260);
    c.fillStyle = heat;
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
  },
  // A dark glass sign: tubes along its edge and arrows running to the gap.
  neon(half) {
    const { c, y, h, now, animate, pen } = half;
    c.fillStyle = across(c, ["#1a1238", "#2c1f58", "#120c28"]);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    c.fillStyle = "#3a2a70";
    for (let d = 40; d < h; d += 58) block(half, 0, d, W, 1.6);
    const run = animate ? (now / 1400) % 1 : 0;
    c.lineCap = "round";
    c.lineJoin = "round";
    for (let i = 0; i * 58 < h; i += 1) {
      const d = 64 + i * 58 - run * 58;
      const lit = 1 - Math.min(1, i / 8) * 0.55;
      c.beginPath();
      c.moveTo(21, y(d + 13));
      c.lineTo(35, y(d));
      c.lineTo(49, y(d + 13));
      if (!pen) {
        c.strokeStyle = `rgba(60, 230, 255, ${0.2 * lit})`;
        c.lineWidth = 13;
        c.stroke();
        c.strokeStyle = `rgba(60, 230, 255, ${0.4 * lit})`;
        c.lineWidth = 7;
        c.stroke();
      }
      c.strokeStyle = withAlpha("#c4fbff", lit);
      c.lineWidth = 3;
      c.stroke();
    }
    c.beginPath();
    c.moveTo(6, y(h));
    c.lineTo(6, y(TIP + 5));
    c.lineTo(35, y(8));
    c.lineTo(64, y(TIP + 5));
    c.lineTo(64, y(h));
    if (!pen) {
      c.strokeStyle = "rgba(255, 60, 200, 0.22)";
      c.lineWidth = 18;
      c.stroke();
      c.strokeStyle = "rgba(255, 60, 200, 0.45)";
      c.lineWidth = 9;
      c.stroke();
    }
    c.strokeStyle = "#ffd3f6";
    c.lineWidth = 3.4;
    c.stroke();
  },
  // White bark peeling in curls, dark eyes, autumn leaves and shelf fungus.
  birch(half) {
    const { c, y, s, h, seed } = half;
    c.fillStyle = across(c, ["#cfc2b4", "#fffdf6", "#efe6d8", "#a2938e"]);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    for (let i = 0; i * 17 < h; i += 1) {
      const [n, m] = [hash(i * 3 + seed), hash(i * 7 + seed)];
      const [d, x, w] = [26 + i * 17 + n * 9, n * 50, 10 + m * 24];
      c.fillStyle = m > 0.5 ? "#4a3d3e" : "#8b7a72";
      c.beginPath();
      c.moveTo(x, y(d));
      c.quadraticCurveTo(x + w * 0.4, y(d) - 2.6, x + w, y(d) + 0.6);
      c.quadraticCurveTo(x + w * 0.5, y(d) + 3, x, y(d));
      c.fill();
    }
    for (let d = 96 + hash(seed) * 30; d < h; d += 132) {
      const x = 18 + hash(d + seed) * 30;
      c.fillStyle = "#3b2f32";
      c.beginPath();
      c.moveTo(x - 17, y(d) + 3);
      c.quadraticCurveTo(x, y(d) - 17, x + 17, y(d) + 3);
      c.quadraticCurveTo(x, y(d) + 11, x - 17, y(d) + 3);
      c.fill();
      c.fillStyle = "#a08a7c";
      c.beginPath();
      c.ellipse(x, y(d), 6.5, 4.5, 0, 0, TAU);
      c.fill();
      // Bark coming away.
      c.fillStyle = "#e2ac7c";
      c.beginPath();
      c.moveTo(62, y(d + 44) - 14);
      c.quadraticCurveTo(44, y(d + 44) - 2, 51, y(d + 44) + 15);
      c.lineTo(66, y(d + 44) + 10);
      c.closePath();
      c.fill();
    }
    for (let i = 0; i < 3; i += 1) {
      const d = 62 + i * 13;
      const up = y(d);
      c.fillStyle = "#b0632f";
      c.beginPath();
      c.moveTo(0, up - 3);
      c.quadraticCurveTo(27 - i * 5, up - 7, 26 - i * 5, up + 2);
      c.quadraticCurveTo(12, up + 6, 0, up + 5);
      c.closePath();
      c.fill();
      c.fillStyle = "#f7cd92";
      c.beginPath();
      c.moveTo(0, up - 3);
      c.quadraticCurveTo(27 - i * 5, up - 7, 25 - i * 5, up);
      c.quadraticCurveTo(12, up - 1, 0, up - 1);
      c.closePath();
      c.fill();
    }
    for (let i = 0; i < 15; i += 1) {
      const x = 2 + (i % 8) * 9.4 + hash(i + seed) * 4;
      const d = 5 + Math.abs(x - 35) * 0.42 + (i > 7 ? 13 : 3) + hash(i * 3 + seed) * 7;
      const [size, a] = [7 + hash(i * 5) * 3, hash(i * 9 + seed) * TAU];
      c.fillStyle = ["#ffb52e", "#f08a24", "#ffd65c", "#dc6a2a"][i % 4];
      c.beginPath();
      c.moveTo(x + Math.cos(a) * size, y(d) + Math.sin(a) * size);
      c.quadraticCurveTo(x + Math.cos(a + 1.6) * size * 0.9, y(d) + Math.sin(a + 1.6) * size * 0.9, x - Math.cos(a) * size, y(d) - Math.sin(a) * size);
      c.quadraticCurveTo(x + Math.cos(a - 1.6) * size * 0.9, y(d) + Math.sin(a - 1.6) * size * 0.9, x + Math.cos(a) * size, y(d) + Math.sin(a) * size);
      c.fill();
    }
    void s;
  },
  // A reef grown into a column: brain coral, fans and polyps that open and close.
  coral(half) {
    const { c, y, h, seed, now, animate } = half;
    c.fillStyle = inward(half, ["#ffb39c", "#f4677e", "#b03a78", "#5c2464"], 0, 360);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    for (let i = 0; i * 27 < h; i += 1) {
      const d = 34 + i * 27;
      const x = (i % 2 ? 50 : 18) + hash(i + seed) * 8 - 4;
      const r = 13 + hash(i * 3 + seed) * 5;
      const kind = Math.floor(hash(i * 7 + seed) * 3);
      if (kind === 0) {
        c.fillStyle = "#ffc06a";
        c.beginPath();
        c.arc(x, y(d), r, 0, TAU);
        c.fill();
        // Winding ridges, each with light along its upper side.
        for (const [dy, color, wide] of [[0, "#c2553a", 2.6], [-1.5, "#ffe6a8", 1]] as const) {
          c.strokeStyle = color;
          c.lineWidth = wide;
          c.beginPath();
          for (let k = -2; k <= 2; k += 1) {
            const [half, ly] = [Math.sqrt(Math.max(0, 0.86 - (k * 0.36) ** 2)) * r, y(d) + k * r * 0.36 + dy];
            c.moveTo(x - half, ly);
            for (let n = 0; n < 4; n += 1) c.quadraticCurveTo(x - half + (n + 0.5) * half * 0.5, ly + (n % 2 ? 4 : -4), x - half + (n + 1) * half * 0.5, ly);
          }
          c.stroke();
        }
      } else {
        // An anemone: a ring of arms round a dark mouth.
        const open = animate ? 0.78 + 0.22 * Math.sin((now / 3141) * TAU + i * 1.4) : 0.95;
        c.fillStyle = kind === 1 ? "#ffd9e6" : "#8ff0dc";
        c.beginPath();
        for (let k = 0; k < 11; k += 1) {
          const a = (k / 11) * TAU + i;
          const [px, py] = [x + Math.cos(a) * r * 0.86 * open, y(d) + Math.sin(a) * r * 0.86 * open];
          c.moveTo(px + 3.4, py);
          c.arc(px, py, 3.4, 0, TAU);
        }
        c.fill();
        c.fillStyle = kind === 1 ? "#ff8fb8" : "#35b8a8";
        c.beginPath();
        c.arc(x, y(d), r * 0.72 * open, 0, TAU);
        c.fill();
        c.fillStyle = kind === 1 ? "#a82a62" : "#146a72";
        c.beginPath();
        c.arc(x, y(d), r * 0.26, 0, TAU);
        c.fill();
      }
    }
    c.fillStyle = "#fff0e2";
    for (let i = 0; i < 26; i += 1) {
      const x = hash(i * 5 + seed) * W;
      c.beginPath();
      c.arc(x, y(8 + Math.abs(x - 35) * 0.5 + hash(i * 3 + seed) * (i < 12 ? 14 : h)), 1.3 + hash(i) * 1.1, 0, TAU);
      c.fill();
    }
  },
  // The works of a great clock behind a brass frame.
  clockwork(half) {
    const { c, y, h, now, animate } = half;
    c.fillStyle = inward(half, ["#4a2f22", "#2a1a24"], 0, 300);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    const gear = (x: number, d: number, r: number, teeth: number, turn: number, light: string, dark: string) => {
      const g = c.createLinearGradient(x - r, y(d) - r, x + r, y(d) + r);
      g.addColorStop(0, light);
      g.addColorStop(1, dark);
      c.fillStyle = g;
      c.beginPath();
      for (let i = 0; i < teeth * 4; i += 1) {
        const a = ((i + 0.5) / (teeth * 4)) * TAU + turn;
        const rr = i % 4 < 2 ? r + 4 : r - 1;
        const [px, py] = [x + Math.cos(a) * rr, y(d) + Math.sin(a) * rr];
        if (i) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.closePath();
      c.fill();
      c.fillStyle = "#33202a";
      c.beginPath();
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * TAU + turn;
        const [px, py] = [x + Math.cos(a) * r * 0.58, y(d) + Math.sin(a) * r * 0.58];
        c.moveTo(px + r * 0.2, py);
        c.arc(px, py, r * 0.2, 0, TAU);
      }
      c.fill();
      c.fillStyle = "#fff0b8";
      c.beginPath();
      c.arc(x, y(d), r * 0.2, 0, TAU);
      c.fill();
    };
    const t = animate ? (now / 5655) * TAU : 0.4;
    for (let i = 0; i * 96 < h; i += 1) {
      // A round turns each wheel by whole teeth, so the pictures of one round follow on from each other.
      gear(46, 76 + i * 96, 21, 14, (t * 3) / 14, "#ffe49a", "#a8702a");
      gear(22, 112 + i * 96, 15, 10, (-t * 3) / 10 + 0.2, "#f0a878", "#94452f");
    }
    const brass = across(c, ["#8a5a22", "#ffe7a2", "#c88f3a"], 0, 11);
    c.fillStyle = brass;
    c.fillRect(0, Math.min(y(0), y(h)), 9, h);
    c.fillStyle = across(c, ["#e8b85c", "#a06c28", "#5f3c18"], W - 9, W);
    c.fillRect(W - 9, Math.min(y(0), y(h)), 9, h);
    for (let d = 40; d < h; d += 192) {
      c.fillStyle = across(c, ["#8a5a22", "#ffe7a2", "#d99c40", "#6a421a"]);
      block(half, 0, d, W, 11);
      c.fillStyle = "#6a421a";
      c.beginPath();
      for (let x = 8; x < W; x += 13.5) {
        c.moveTo(x + 2, y(d + 5.5));
        c.arc(x, y(d + 5.5), 2, 0, TAU);
      }
      c.fill();
    }
    c.fillStyle = across(c, ["#a8702a", "#fff0b8", "#e6ae4c", "#80501e"]);
    poly(c, [-1, y(TIP), 35, y(-1), 71, y(TIP), 71, y(TIP + 14), 35, y(14), -1, y(TIP + 14)]);
  },
  // A giant stem climbing with a vine, its lantern flower lit from inside.
  "ink-bamboo": (half) => stalks(half, (green) => INKED[green] ?? green),
  "lantern-flower"(half) {
    const { c, y, h, seed, pen } = half;
    c.fillStyle = across(c, ["#0d3a3c", "#2f7d62", "#55ab7a", "#1f5f52"]);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    if (!pen) {
      c.lineWidth = 1.5;
      for (let i = 1; i < 8; i += 1) {
        const x = 35 - Math.cos((i / 8) * Math.PI) * 35;
        for (const [dx, color] of [[0, "rgba(4, 28, 30, 0.42)"], [1.7, "rgba(190, 240, 200, 0.18)"]] as const) {
          c.strokeStyle = color;
          c.beginPath();
          for (let d = 90; d <= h + 20; d += 20) c.lineTo(x + dx + Math.sin(d / 70 + seed + i * 0.3) * 1.3, y(d));
          c.stroke();
        }
      }
    }
    const leaf = (x: number, at: number, l: number, a: number, color: string) => {
      const [ex, ey] = [x + Math.cos(a) * l, y(at) + Math.sin(a) * l];
      const [nx, ny] = [-Math.sin(a) * l * 0.42, Math.cos(a) * l * 0.42];
      const [mx, my] = [x + Math.cos(a) * l * 0.38, y(at) + Math.sin(a) * l * 0.38];
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x, y(at));
      c.quadraticCurveTo(mx + nx, my + ny, ex, ey);
      c.quadraticCurveTo(mx - nx, my - ny, x, y(at));
      c.fill();
      c.strokeStyle = "rgba(224, 255, 214, 0.6)";
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(x, y(at));
      c.lineTo(x + Math.cos(a) * l * 0.86, y(at) + Math.sin(a) * l * 0.86);
      c.stroke();
    };
    for (let i = 0; 166 + i * 92 < h + 40; i += 1) {
      const d = 166 + i * 92 + hash(seed + i) * 18;
      const side = (i + seed) % 2 ? 1 : -1;
      for (const [dy, color, width] of [[3, "#0b3233", 7], [0, "#8bcf7e", 4.6]] as const) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(35 - side * 42, y(d) + 26 + dy);
        c.bezierCurveTo(35 - side * 14, y(d) + 22 + dy, 35 + side * 12, y(d) - 8 + dy, 35 + side * 42, y(d) - 14 + dy);
        c.stroke();
      }
      leaf(35 - side * 8, d + (half.s > 0 ? 12 : -12), 40, side > 0 ? -0.95 : -2.2, "#2f9168");
      leaf(35 + side * 12, d, 28, side > 0 ? 2 : 1.15, "#1f7560");
    }
    // The flower: petals meet exactly along the pillar's point.
    c.fillStyle = "rgba(4, 24, 28, 0.5)";
    if (!pen) poly(c, [-1, y(0), 71, y(0), 71, y(104), 35, y(136), -1, y(104)]);
    const petal = (points: [number, number][], fill: string | CanvasGradient) => {
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(35, y(-2));
      const [[ax, ad], [bx, bd]] = points;
      c.bezierCurveTo(ax, y(4), bx, y(bd * 0.6), bx, y(bd * 0.75));
      c.quadraticCurveTo(bx, y(bd), 35, y(122));
      c.quadraticCurveTo(ax * 0.7 + 10, y(ad), ax, y(ad * 0.6));
      c.quadraticCurveTo(ax, y(10), 35, y(-2));
      c.fill();
    };
    const lamp = pen ? null : c.createRadialGradient(35, y(56), 4, 35, y(58), 74);
    lamp?.addColorStop(0, "#fffbe0");
    lamp?.addColorStop(0.3, "#ffdf86");
    lamp?.addColorStop(0.66, "#ff9550");
    lamp?.addColorStop(1, "#b8436a");
    c.fillStyle = lamp ?? "#ff9550";
    c.beginPath();
    c.moveTo(-1, y(-2));
    c.lineTo(71, y(-2));
    c.lineTo(71, y(88));
    c.bezierCurveTo(66, y(110), 50, y(122), 35, y(122));
    c.bezierCurveTo(20, y(122), 4, y(110), -1, y(88));
    c.closePath();
    c.fill();
    if (pen) petal([[14, 90], [56, 90]], "#ffd87a");
    const seam = (k: number, bow = 0) => {
      c.moveTo(35, y(-1));
      c.bezierCurveTo(35 + k * 30 + bow, y(14), 35 + k * 39 + bow, y(62), 35 + k * 15, y(122));
    };
    if (!pen) {
      c.strokeStyle = "rgba(196, 70, 70, 0.26)";
      c.lineWidth = 0.8;
      c.beginPath();
      for (let i = -9; i <= 9; i += 1) seam(i / 9.5);
      c.stroke();
    }
    for (const [bow, color, width] of [[0, "rgba(150, 40, 84, 0.72)", 2], [1.8, "rgba(255, 246, 200, 0.75)", 1.1]] as const) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (const k of [-0.78, -0.28, 0.28, 0.78]) seam(k, bow);
      c.stroke();
    }
    // Sepals hold it from below.
    for (const [x, w, tall, color] of [[4, 19, 44, "#1b6352"], [66, 19, 44, "#2b8263"], [19, 19, 36, "#2a7a5e"], [51, 19, 36, "#3d9b70"], [35, 19, 50, "#53b67d"]] as const) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x - w / 2 - 2, y(140));
      c.bezierCurveTo(x - w * 0.75, y(114), x - w * 0.2, y(108), x, y(126 - tall));
      c.bezierCurveTo(x + w * 0.2, y(108), x + w * 0.75, y(114), x + w / 2 + 2, y(140));
      c.fill();
    }
  },
  // An old cemetery gate: wrought iron before dark stone, candles burning in its niches.
  "iron-gate"(half) {
    const { c, y, s, h, seed, pen } = half;
    c.fillStyle = across(c, ["#4d4569", "#7a7096", "#5c5379", "#332c4f"]);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    // Rough courses of stone.
    for (let row = 0; 30 + row * 26 < h; row += 1) {
      const d = 30 + row * 26;
      c.fillStyle = "#2c2645";
      block(half, 0, d, W, 2.4);
      const x = row % 2 ? 24 + hash(row + seed) * 8 : 42 + hash(row + seed) * 8;
      block(half, x, d, 2.4, 26);
      if (pen) continue;
      c.fillStyle = `rgba(214, 206, 240, ${(0.06 + hash(row * 3 + seed) * 0.12).toFixed(2)})`;
      block(half, 0, d + 2.4, x, 23.6);
      c.fillStyle = "rgba(230, 224, 255, 0.2)";
      block(half, 0, d + 2.4, W, 1.4);
    }
    // Niches with a candle each; the flame always points up.
    for (let i = 0; 78 + i * 148 < h + 40; i += 1) {
      const mid = y(78 + i * 148);
      const arch = (grow: number, color: string | CanvasGradient) => {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(35 - 16 - grow, mid + 34 + grow);
        c.lineTo(35 - 16 - grow, mid - 10);
        c.quadraticCurveTo(35 - 15 - grow, mid - 28 - grow, 35, mid - 38 - grow * 1.3);
        c.quadraticCurveTo(35 + 15 + grow, mid - 28 - grow, 35 + 16 + grow, mid - 10);
        c.lineTo(35 + 16 + grow, mid + 34 + grow);
        c.closePath();
        c.fill();
      };
      arch(4.5, "#a79dc6");
      arch(1.5, "#2a2342");
      if (pen) arch(0, "#8a4a52");
      else {
        const warm = c.createRadialGradient(35, mid - 6, 2, 35, mid - 4, 40);
        warm.addColorStop(0, "#ffeeb0");
        warm.addColorStop(0.35, "#ff9d4e");
        warm.addColorStop(0.8, "#7a2f52");
        warm.addColorStop(1, "#3a1f4a");
        arch(0, warm);
      }
      c.fillStyle = "#fff3da";
      c.beginPath();
      c.roundRect(29, mid + 4, 12, 30, [4, 4, 0, 0]);
      c.roundRect(27.5, mid + 6, 4, 14, 2);
      c.fill();
      c.fillStyle = "#e0b98a";
      c.fillRect(37, mid + 8, 4, 26);
      c.fillStyle = "#ffb43f";
      c.beginPath();
      c.moveTo(35, mid - 22);
      c.bezierCurveTo(43, mid - 10, 43, mid + 3, 35, mid + 3);
      c.bezierCurveTo(27, mid + 3, 27, mid - 10, 35, mid - 22);
      c.fill();
      c.fillStyle = "#fffbe0";
      c.beginPath();
      c.ellipse(35, mid - 3, 3, 5.4, 0, 0, TAU);
      c.fill();
    }
    // The iron in front: two bars with spear points and scrolls between the niches.
    const iron = (width: number, color: string, dx: number) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (const x of [8, 62]) {
        c.moveTo(x + dx, y(30));
        c.lineTo(x + dx, y(h + 6));
      }
      for (let i = 0; 152 + i * 148 < h + 30; i += 1) {
        const d = 152 + i * 148;
        c.moveTo(8 + dx, y(d - 17));
        c.lineTo(62 + dx, y(d - 17));
        c.moveTo(8 + dx, y(d + 17));
        c.lineTo(62 + dx, y(d + 17));
        for (const side of [-1, 1]) {
          c.moveTo(35 + dx, y(d));
          c.bezierCurveTo(35 + side * 9 + dx, y(d - 18), 35 + side * 25 + dx, y(d - 12), 35 + side * 21 + dx, y(d + 3));
          c.bezierCurveTo(35 + side * 19 + dx, y(d + 11), 35 + side * 9 + dx, y(d + 9), 35 + side * 12 + dx, y(d + 1));
        }
      }
      c.stroke();
    };
    iron(5.4, "#16122a", 0);
    if (!pen) iron(1.2, "rgba(196, 190, 236, 0.75)", -1.2);
    c.fillStyle = "#16122a";
    for (const x of [8, 62]) poly(c, [x, y(17), x + 6, y(33), x, y(42), x - 6, y(33)]);
    // A pale coping stone along the point.
    c.fillStyle = "#d6cdf0";
    poly(c, [-1, y(TIP), 35, y(-1), 71, y(TIP), 71, y(TIP + 8), 35, y(8), -1, y(TIP + 8)]);
    c.fillStyle = "#1d1834";
    poly(c, [-1, y(TIP + 8), 35, y(8), 71, y(TIP + 8), 71, y(TIP + 11), 35, y(11), -1, y(TIP + 11)]);
    void s;
  },
  // The post of a shrine gate: red lacquer, black bands, gold plates and a rope with folded paper.
  shrine(half) {
    const { c, y, h, seed, pen } = half;
    c.fillStyle = across(c, ["#a3201f", "#f2553a", "#e23a2c", "#8c1722"]);
    c.fillRect(0, Math.min(y(0), y(h)), W, h);
    if (!pen) {
      c.fillStyle = "rgba(255, 214, 180, 0.4)";
      c.fillRect(17, Math.min(y(0), y(h)), 4, h);
      c.strokeStyle = "rgba(96, 10, 22, 0.28)";
      c.lineWidth = 1;
      c.beginPath();
      for (let i = 0; i < 26; i += 1) {
        const [x, d] = [5 + hash(i + seed) * 60, hash(i * 3 + seed) * h];
        c.moveTo(x, y(d));
        c.lineTo(x + 1, y(d + 40 + hash(i) * 50));
      }
      c.stroke();
    }
    for (let i = 0; 116 + i * 190 < h + 30; i += 1) {
      // A band of black lacquer with gold plates, each with a small flower.
      const d = 142 + i * 190;
      c.fillStyle = "#24141f";
      block(half, 0, d, W, 36);
      c.fillStyle = across(c, ["#b9812e", "#ffe9a4", "#d79a3a"]);
      block(half, 0, d, W, 4);
      block(half, 0, d + 32, W, 4);
      c.fillStyle = "#f6c65a";
      for (const x of [16, 54]) {
        c.beginPath();
        for (let k = 0; k < 5; k += 1) {
          const a = (k / 5) * TAU - Math.PI / 2;
          c.moveTo(x + Math.cos(a) * 4.6 + 3.5, y(d + 18) + Math.sin(a) * 4.6);
          c.arc(x + Math.cos(a) * 4.6, y(d + 18) + Math.sin(a) * 4.6, 3.5, 0, TAU);
        }
        c.fill();
      }
      c.fillStyle = "#8c1722";
      c.beginPath();
      c.arc(16, y(d + 18), 2.2, 0, TAU);
      c.arc(54, y(d + 18), 2.2, 0, TAU);
      c.fill();
    }
    for (let i = 0; 72 + i * 190 < h + 30; i += 1) {
      // The rope, twisted thick, and paper that hangs down whichever way the post stands.
      const mid = y(72 + i * 190);
      c.fillStyle = "#ffffff";
      for (const x of [16, 40]) {
        const z = mid + 6;
        poly(c, [x, z, x + 11, z, x + 11, z + 9, x + 16, z + 9, x + 16, z + 20, x + 21, z + 20, x + 14, z + 35, x + 3, z + 35, x + 8, z + 22, x + 2, z + 22, x + 4, z + 11, x - 2, z + 11]);
      }
      if (!pen) {
        c.fillStyle = "rgba(150, 120, 160, 0.4)";
        for (const x of [16, 40]) poly(c, [x + 11, mid + 6, x + 11, mid + 15, x - 2, mid + 17, x + 1, mid + 12]);
      }
      c.fillStyle = "#e9c98c";
      c.beginPath();
      c.moveTo(-2, mid - 9);
      c.quadraticCurveTo(35, mid + 1, 72, mid - 9);
      c.lineTo(72, mid + 5);
      c.quadraticCurveTo(35, mid + 17, -2, mid + 5);
      c.closePath();
      c.fill();
      c.strokeStyle = "#9a6c34";
      c.lineWidth = 1.7;
      c.beginPath();
      for (let x = -6; x < W; x += 9) {
        const bow = (1 - ((x - 31) / 36) ** 2) * 6;
        c.moveTo(x, mid + 4 + bow * 0.9);
        c.quadraticCurveTo(x + 8, mid + 2 + bow, x + 12, mid - 9 + bow);
      }
      c.stroke();
    }
    // The black cap and its gold edge follow the point.
    c.fillStyle = "#24141f";
    poly(c, [-1, y(TIP), 35, y(-1), 71, y(TIP), 71, y(TIP + 21), 35, y(21), -1, y(TIP + 21)]);
    c.fillStyle = across(c, ["#c08a34", "#fff0b8", "#e0a848", "#a06a24"]);
    poly(c, [-1, y(TIP), 35, y(-1), 71, y(TIP), 71, y(TIP + 6), 35, y(6), -1, y(TIP + 6)]);
    poly(c, [-1, y(TIP + 19), 35, y(19), 71, y(TIP + 19), 71, y(TIP + 22), 35, y(22), -1, y(TIP + 22)]);
  },
};

/** The standard crystal, in the colors of the place. */
function crystal(half: Half) {
  const { c, y, h, seed, pen, place } = half;
  const [lit, a, b, d] = ROCKS[place];
  c.fillStyle = inward(half, [a, b, b, d], 0, 330);
  c.fillRect(0, Math.min(y(0), y(h)), W, h);
  c.fillStyle = pen ? mix(b, d, 0.35) : inward(half, [withAlpha(b, 0.8), withAlpha(d, 0.8)], 0, 260);
  poly(c, [0, y(h), 0, y(TIP), 24, y(6), 24, y(h)]);
  c.fillStyle = pen ? b : inward(half, [withAlpha(b, 0.4), withAlpha(d, 0.4)], 0, 260);
  poly(c, [50, y(h), 50, y(8), W, y(TIP), W, y(h)]);
  if (pen) {
    c.fillStyle = a;
    poly(c, [24, y(h), 24, y(6), 35, y(0), 50, y(8), 50, y(h)]);
  }
  for (let i = 0; i < 7; i += 1) {
    const at = 24 + i * 62 + hash(seed + i * 3) * 30;
    const x = hash(seed * 7 + i) * 40;
    c.fillStyle = pen ? mix(a, lit, 0.6) : withAlpha(lit, 0.26 * (1 - i / 8));
    poly(c, [x, y(at), x + 34, y(at + 26), x + 22, y(at + 84), x - 8, y(at + 40)]);
  }
}

/** One half of a pair, from `y` down over `h`. */
export function drawPillar(c: Ctx, theme: FlutterTheme, up: boolean, top: number, h: number, seed: number, now: number, animate: boolean, place = 0, live = false) {
  const s = up ? 1 : -1;
  const tip = up ? top : top + h;
  const half: Half = { c, y: (d) => tip + s * d, s, h, seed, now, animate, pen: Boolean(extras(c).panorama), place };
  const skin = SKINS[theme.obstacle] as ((half: Half) => void) | undefined;
  c.lineJoin = "round";
  pillarPath(c, up, top, h);
  const painted = half.pen ? undefined : PAINTED_PILLARS[theme.obstacle];
  if (painted) {
    c.save();
    c.clip();
    c.save();
    c.translate(0, tip);
    c.scale(1, s);
    painted(c, seed, up);
    c.restore();
    if (!live) LIVE_PILLARS[theme.obstacle]?.(c, tip, s, seed, now, SHADES[place][0], place);
    if (place) {
      const [shade, deep] = SHADES[place];
      c.fillStyle = inward(half, [withAlpha(shade, 0.04), withAlpha(shade, deep * 0.4), withAlpha(shade, deep * 0.8)], 20, 380);
      c.fillRect(0, Math.min(tip, half.y(h)), W, h);
    }
    c.restore();
    return;
  }
  if (half.pen) {
    // One solid piece underneath, for pens that shape it.
    c.fillStyle = skin ? ({ bamboo: "#7db043", brick: "#b9533a", "candy-cane": "#fff4f6", temple: "#e8d8c2", ice: "#9fdcf6", magma: "#ff7a24", neon: "#1a1238", birch: "#f4ecdf", coral: "#ee6f84", clockwork: "#8a5a2a", "lantern-flower": "#2f7d62", "ink-bamboo": "#93a07a", "iron-gate": "#5c5379", shrine: "#e23a2c" }[theme.obstacle] ?? "#888888") : ROCKS[place][2];
    c.fill();
  }
  c.save();
  c.clip();
  (skin ?? crystal)(half);
  if (!half.pen) {
    if (skin) {
      // Round in the light: a shadow down the right, everything deeper farther from the point.
      c.fillStyle = across(c, ["rgba(20, 6, 30, 0.22)", "rgba(20, 6, 30, 0)", "rgba(20, 6, 30, 0)", "rgba(20, 6, 30, 0.34)"]);
      c.fillRect(0, Math.min(tip, half.y(h)), W, h);
      const [shade, deep] = SHADES[place];
      c.fillStyle = inward(half, [withAlpha(shade, place ? 0.06 : 0), withAlpha(shade, deep * 0.55), withAlpha(shade, deep)], 20, 380);
      c.fillRect(0, Math.min(tip, half.y(h)), W, h);
    }
    c.restore();
    const lit = skin ? "#fffaf0" : ROCKS[place][0];
    c.strokeStyle = inward(half, [withAlpha(lit, 0.95), withAlpha(lit, 0)], 0, 240);
    c.lineWidth = skin ? 2.2 : 1.6;
    c.beginPath();
    c.moveTo(1, half.y(skin ? 150 : TIP));
    c.lineTo(1, half.y(TIP));
    c.lineTo(W / 2, half.y(1));
    c.lineTo(W - 1, half.y(TIP));
    c.lineTo(W - 1, half.y(h));
    if (!skin) {
      c.moveTo(50, half.y(8));
      c.lineTo(50, half.y(h));
    }
    c.stroke();
  } else c.restore();
}

// ---------------------------------------------------------------------------------------------
// Finished pictures
// ---------------------------------------------------------------------------------------------

/** Longer than any half that can appear, so moving gates and drifting pillars only slide the same picture. */
const LENGTH = 460;
const PAD = 4;
const pictures = pictureStore(36e6);

/** Painted pillars hold still; their light is in the painting. */
const movesOf = (theme: FlutterTheme) => (PAINTED_PILLARS[theme.obstacle] ? undefined : MOVES[theme.obstacle]);

function picture(theme: FlutterTheme, up: boolean, kind: number, frame: number, place: number, k: number) {
  return pictures.get(`${theme.obstacle}|${up}|${kind}|${frame}|${place}|${k}`, () => {
    const [canvas, g] = blank(Math.round((W + PAD * 2) * k), Math.round((LENGTH + PAD) * k));
    g.setTransform(k, 0, 0, k, PAD * k, up ? PAD * k : 0);
    const moves = movesOf(theme);
    drawPillar(g, theme, up, 0, LENGTH, 4 + kind * 3, moves ? (frame / moves[1]) * moves[0] : 0, Boolean(moves), place, true);
    return canvas;
  });
}

const glows = new Map<number, HTMLCanvasElement>();
/** Light round the point of a standard crystal. */
function glow(place: number) {
  let made = glows.get(place);
  if (!made) {
    const [canvas, g] = blank(120, 120);
    const light = g.createRadialGradient(60, 60, 2, 60, 60, 60);
    light.addColorStop(0, `rgba(${ROCKS[place][4]}, 0.5)`);
    light.addColorStop(1, `rgba(${ROCKS[place][4]}, 0)`);
    g.fillStyle = light;
    g.fillRect(0, 0, 120, 120);
    glows.set(place, (made = canvas));
  }
  return made;
}

/** The gleam that wanders down a pair of ice pillars. */
export function drawGlint(c: Ctx, gapY: number, gap: number, seed: number, now: number) {
  const sweep = ((now / 9 + seed * 40) % (GROUND + 200)) - 60;
  if (sweep + 14 >= gapY - gap / 2 - TIP && sweep - 28 <= gapY + gap / 2 + TIP) return;
  c.fillStyle = "rgba(255, 255, 255, 0.35)";
  poly(c, [3, sweep, W - 3, sweep - 28, W - 3, sweep - 14, 3, sweep + 14]);
}

/** One pair in pillar-local coordinates (x from 0 to PIPE_W). */
export function drawObstacle(c: Ctx, theme: FlutterTheme, gapY: number, seed: number, now: number, animate: boolean, gap = GAP, place = 0) {
  const k = Math.min(3, c.getTransform().a);
  const kind = Math.abs(Math.round(seed)) % 3;
  const moves = animate ? movesOf(theme) : undefined;
  const frame = moves ? Math.floor((now / moves[0]) * moves[1]) % moves[1] : 0;
  for (const up of [false, true]) blit(c, picture(theme, up, moves ? 0 : kind, frame, place, k), -PAD, up ? gapY + gap / 2 - PAD : gapY - gap / 2 - LENGTH, W + PAD * 2, LENGTH + PAD);
  const parts = LIVE_PILLARS[theme.obstacle];
  if (parts) for (const s of [-1, 1]) parts(c, gapY + (s * gap) / 2, s, kind, animate ? now : 0, SHADES[place][0], place);
  if (!theme.obstacle) {
    const alpha = c.globalAlpha;
    c.globalAlpha = alpha * (animate ? 0.75 + 0.25 * Math.sin(now / 700 + seed) : 0.85);
    for (const side of [-1, 1]) c.drawImage(glow(place), W / 2 - 60, gapY + (side * gap) / 2 - 60);
    c.globalAlpha = alpha;
  } else if (animate && theme.obstacle === "ice") drawGlint(c, gapY, gap, seed, now);
}

/** Pictures of the pillars as they will look in a later place. */
export function warmPillars(theme: FlutterTheme, scale: number, place: number) {
  const frames = movesOf(theme)?.[1] ?? 1;
  for (const up of [false, true]) for (let frame = 0; frame < frames; frame += 1) for (let kind = 0; kind < (frames > 1 ? 1 : 3); kind += 1) picture(theme, up, kind, frame, place, Math.min(3, scale));
}

/** A place's shade over a pair drawn by an art style, laid on the finished picture. */
export function shadePillars(c: Ctx, gapY: number, gap: number, place: number) {
  if (!place) return;
  const raw = bare(c);
  const [shade, deep] = SHADES[place];
  for (const up of [false, true]) {
    const tip = up ? gapY + gap / 2 : gapY - gap / 2;
    const s = up ? 1 : -1;
    const path = new Path2D();
    path.moveTo(0, tip + s * TIP);
    path.lineTo(W / 2, tip);
    path.lineTo(W, tip + s * TIP);
    path.lineTo(W, up ? GROUND : -40);
    path.lineTo(0, up ? GROUND : -40);
    path.closePath();
    const g = raw.createLinearGradient(0, tip, 0, tip + s * 360);
    g.addColorStop(0, withAlpha(shade, 0.05));
    g.addColorStop(1, withAlpha(shade, deep));
    raw.fillStyle = g;
    raw.fill(path);
  }
}
