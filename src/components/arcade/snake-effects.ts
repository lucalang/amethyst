import { mix, withAlpha } from "./engine";
import { snakeArtStyle } from "./snake-art";
import { mapleLeaf, FALL } from "./snake-frames";

/** The bursts when a fruit is eaten, and the small sign on a snake that is still growing. */

type Ctx = CanvasRenderingContext2D;
type Bite = {
  c: Ctx;
  x: number;
  y: number;
  /** One cell. */
  u: number;
  /** 0–1 over the effect's life. */
  k: number;
  /** The fruit's color. */
  color: string;
  /** All particles; fewer when effects are turned down. */
  full: boolean;
  seed: number;
};

const TAU = Math.PI * 2;
const INK = "#2a1a2e";
const rnd = (n: number) => {
  let h = Math.imul((n * 16) | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out = (t: number) => 1 - (1 - clamp(t)) ** 3;
const wave = (t: number) => Math.sin(clamp(t) * Math.PI);

function dot(c: Ctx, x: number, y: number, r: number, color: string) {
  if (r <= 0.05) return;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = color;
  c.fill();
}

function ring(c: Ctx, x: number, y: number, r: number, width: number, color: string) {
  if (width <= 0.05 || r <= 0) return;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function glow(c: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  // Whole dots have no soft light.
  if (alpha <= 0.01 || r <= 0 || snakeArtStyle() === "pixel") return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(0.45, withAlpha(color, alpha * 0.4));
  g.addColorStop(1, withAlpha(color, 0));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

const shade = (c: Ctx, x: number, y: number, r: number, k = 1) => {
  c.beginPath();
  c.ellipse(x, y, r, r * 0.55, 0, 0, TAU);
  c.fillStyle = `rgb(30 10 40 / ${0.2 * k})`;
  c.fill();
};

function star4(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  c.moveTo(x, y - r);
  for (let i = 1; i <= 4; i += 1) {
    const [a, b] = [(i * Math.PI) / 2 - Math.PI / 2, (i * Math.PI) / 2 - Math.PI * 0.75];
    c.quadraticCurveTo(x + Math.cos(b) * r * 0.1, y + Math.sin(b) * r * 0.1, x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
}

function heart(c: Ctx, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.15, x, y - s * 0.38);
  c.bezierCurveTo(x + s * 0.8, y - s * 1.15, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
  c.closePath();
}

/** A heart like a glazed sweet: dark rim, body, gloss. */
function sweetHeart(c: Ctx, x: number, y: number, s: number, color: string) {
  heart(c, x, y, s * 1.16);
  c.fillStyle = "#ffffff";
  c.fill();
  heart(c, x, y, s);
  c.fillStyle = mix(color, "#8a0f4a", 0.35);
  c.fill();
  heart(c, x - s * 0.05, y - s * 0.07, s * 0.86);
  c.fillStyle = color;
  c.fill();
  c.beginPath();
  c.ellipse(x - s * 0.42, y - s * 0.38, s * 0.24, s * 0.13, -0.7, 0, TAU);
  c.fillStyle = "rgb(255 255 255 / 0.85)";
  c.fill();
}

function comic(c: Ctx, x: number, y: number, outer: number, inner: number, points: number, turn: number, uneven: number) {
  c.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const a = turn + (i / (points * 2)) * TAU;
    const r = (i % 2 ? inner : outer) * (1 + (rnd(i * 7 + 3) - 0.5) * uneven);
    c.lineTo(x + Math.cos(a) * r * 1.16, y + Math.sin(a) * r * 0.9);
  }
  c.closePath();
}

/** A cherry petal: rounded, with a notch at its tip. */
function petal(c: Ctx, x: number, y: number, r: number, turn: number, squash: number, color: string) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(r, r * squash);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(0.2, -0.75, 0.85, -0.66, 1, -0.22);
  c.lineTo(0.84, 0);
  c.lineTo(1, 0.22);
  c.bezierCurveTo(0.85, 0.66, 0.2, 0.75, 0, 0);
  c.closePath();
  const g = c.createLinearGradient(0, 0, 1, 0);
  g.addColorStop(0, mix(color, "#d8357f", 0.5));
  g.addColorStop(0.5, color);
  g.addColorStop(1, mix(color, "#ffffff", 0.45));
  c.fillStyle = g;
  c.fill();
  c.restore();
}

/** A six-armed snow crystal. */
function flake(c: Ctx, x: number, y: number, r: number, turn: number, color: string) {
  c.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = turn + (i / 6) * TAU;
    const at = (far: number, side = 0) => [x + Math.cos(a) * r * far - Math.sin(a) * r * side, y + Math.sin(a) * r * far + Math.cos(a) * r * side] as const;
    c.moveTo(x, y);
    c.lineTo(...at(1));
    for (const s of [-1, 1]) {
      c.moveTo(...at(0.52));
      c.lineTo(...at(0.82, s * 0.28));
    }
  }
  c.strokeStyle = color;
  c.lineWidth = Math.max(0.8, r * 0.17);
  c.lineCap = "round";
  c.stroke();
}

/** Sprays `n` particles that rise in an arc and land; `put` gets place, height, size of life left and its number. */
function spray({ x, y, u, k, seed }: Bite, n: number, near: number, far: number, high: number, put: (px: number, py: number, lift: number, i: number, a: number) => void) {
  for (let i = 0; i < n; i += 1) {
    const a = seed + ((i + rnd(seed * 31 + i) * 0.6) / n) * TAU;
    const d = u * (near + (far - near) * rnd(seed * 7 + i * 13)) * out(k);
    put(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.92, wave(k * 1.2) * u * high * (0.6 + rnd(i * 5 + seed) * 0.7), i, a);
  }
}

const PAPER = ["#ffd23f", "#35b9f1", "#ff4f98", "#5fd06a", "#ff8a3a", "#a277ff"];

export const EFFECTS: Record<string, { life: number; paint: (b: Bite) => void }> = {
  // Soap bubbles wobble upward and burst one after another.
  bubbles: {
    life: 1050,
    paint({ c, x, y, u, k, color, full, seed }) {
      const n = full ? 9 : 5;
      for (let i = 0; i < n; i += 1) {
        const a = seed + i * 2.4;
        const pops = 0.55 + rnd(i * 3 + seed) * 0.4;
        const r = u * (0.13 + rnd(i * 7) * 0.16) * out(k * 4);
        const bx = x + Math.cos(a) * u * (0.35 + rnd(i) * 0.4) * out(k * 1.6) + Math.sin(k * 9 + i) * u * 0.07;
        const by = y + Math.sin(a) * u * 0.25 - k * u * (0.7 + rnd(i + 9) * 0.8);
        if (k > pops) {
          // It bursts: a few drops where the skin was.
          const t = (k - pops) / 0.14;
          if (t < 1) for (let j = 0; j < 6; j += 1) dot(c, bx + Math.cos(j * 1.05 + i) * r * (1 + t * 0.7), by + Math.sin(j * 1.05 + i) * r * (1 + t * 0.7), u * 0.03 * (1 - t), "#ffffff");
          continue;
        }
        const g = c.createRadialGradient(bx - r * 0.2, by - r * 0.25, r * 0.2, bx, by, r);
        g.addColorStop(0, "rgb(190 240 255 / 0.3)");
        g.addColorStop(0.55, "rgb(120 215 255 / 0.42)");
        g.addColorStop(0.76, "rgb(70 180 255 / 0.7)");
        g.addColorStop(0.9, withAlpha(mix(color, "#ff8ae0", 0.6), 0.8));
        g.addColorStop(1, "#ffffff");
        dot(c, bx + r * 0.08, by + r * 0.12, r * 1.06, "rgb(30 50 120 / 0.28)");
        dot(c, bx, by, r, "rgb(255 255 255 / 0.12)");
        c.fillStyle = g;
        c.fill();
        c.beginPath();
        c.ellipse(bx - r * 0.42, by - r * 0.46, r * 0.26, r * 0.14, -0.75, 0, TAU);
        c.fillStyle = "#ffffff";
        c.fill();
        c.beginPath();
        c.arc(bx, by, r * 0.72, 0.35, 1.15);
        c.strokeStyle = "rgb(255 255 255 / 0.75)";
        c.lineWidth = r * 0.09;
        c.stroke();
      }
    },
  },

  // A party popper: tumbling paper and two or three curling streamers.
  confetti: {
    life: 950,
    paint(b) {
      const { c, x, y, u, k, full, seed } = b;
      const gone = 1 - clamp((k - 0.7) / 0.3);
      c.globalAlpha *= gone;
      for (let s = 0; s < (full ? 4 : 2); s += 1) {
        const a = seed + s * 1.7;
        const long = out(k * 1.5);
        c.beginPath();
        for (let t = 0; t <= 1; t += 0.05) {
          const far = u * (0.25 + (0.35 + t * 0.95) * long);
          const curl = Math.sin(t * 13 + k * 6 + s) * u * 0.1 * long;
          c.lineTo(x + Math.cos(a) * far - Math.sin(a) * curl, y + Math.sin(a) * far + Math.cos(a) * curl + k * k * u * 0.4);
        }
        c.strokeStyle = PAPER[(s * 2 + 2) % 6];
        c.lineWidth = u * 0.065;
        c.lineCap = c.lineJoin = "round";
        c.stroke();
      }
      spray(b, full ? 20 : 9, 0.45, 1.5, 0.55, (px, py, lift, i) => {
        shade(c, px, py + u * 0.05, u * 0.05);
        const flip = Math.cos(k * 15 + i * 2);
        const tone = PAPER[i % 6];
        c.save();
        c.translate(px, py - lift);
        c.rotate(i * 1.3 + k * 4);
        c.scale(1, Math.max(0.2, Math.abs(flip)));
        c.fillStyle = flip > 0 ? tone : mix(tone, INK, 0.28);
        if (i % 4 === 3) dot(c, 0, 0, u * 0.07, c.fillStyle);
        else c.fillRect(-u * 0.085, -u * 0.055, u * 0.17, u * 0.11);
        c.restore();
      });
    },
  },

  // One big heart swells, then small ones float off.
  hearts: {
    life: 950,
    paint({ c, x, y, u, k, full, seed }) {
      if (k < 0.42) {
        const s = u * 0.46 * (k < 0.16 ? out(k / 0.16) * 1.15 : 1.15 - (k - 0.16) * 0.5);
        c.save();
        c.globalAlpha *= 1 - clamp((k - 0.28) / 0.14);
        sweetHeart(c, x, y - u * 0.15, s, "#ff3f7e");
        c.restore();
      }
      const t = clamp((k - 0.14) / 0.86);
      if (!t) return;
      const n = full ? 8 : 4;
      c.globalAlpha *= 1 - clamp((t - 0.65) / 0.35);
      for (let i = 0; i < n; i += 1) {
        const a = -Math.PI / 2 + ((i + 0.5) / n - 0.5) * 3.6;
        const d = u * (0.35 + out(t) * (0.55 + rnd(i * 3 + seed) * 0.6));
        const size = u * (0.09 + rnd(i * 5) * 0.09) * out(t * 5);
        sweetHeart(c, x + Math.cos(a) * d + Math.sin(t * 8 + i) * u * 0.07, y + Math.sin(a) * d * 0.8 - t * u * 0.45, size, ["#ff4f8b", "#ff86ae", "#e8286a"][i % 3]);
      }
    },
  },

  // An explosion from an old console, in six hard frames.
  "pixel-burst": {
    life: 620,
    paint({ c, x, y, u, k, color, full, seed }) {
      const p = u / 7;
      const frame = Math.floor(k * 7);
      const tones = ["#ffffff", "#fff27a", "#ffb02e", color, mix(color, INK, 0.45)];
      const reach = [1.5, 3.4, 5.4, 7.2, 8.8, 10, 11][frame] ?? 11;
      const thick = [3, 3.4, 3, 2.4, 1.8, 1.4, 1][frame] ?? 1;
      const [ox, oy] = [Math.round(x / p) * p, Math.round(y / p) * p];
      for (let j = -11; j <= 11; j += 1)
        for (let i = -11; i <= 11; i += 1) {
          const far = Math.hypot(i, j) + (rnd(i * 41 + j * 13 + seed) - 0.5) * 2.4;
          const depth = reach - far;
          if (depth < 0 || depth > thick) continue;
          if (frame > 2 && rnd(i * 17 + j * 29 + seed + frame) < (frame - 2) * (full ? 0.2 : 0.23)) continue;
          c.fillStyle = tones[Math.min(4, Math.floor(depth * 0.9) + (frame < 2 ? 0 : frame - 2) + (rnd(i * 3 + j) > 0.7 ? 1 : 0))];
          c.fillRect(ox + i * p - p / 2, oy + j * p - p / 2, p + 0.4, p + 0.4);
        }
      if (frame > 4) return;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU;
        const d = (3 + frame * 2.6) * p;
        const s = frame > 2 ? p : p * 2;
        c.fillStyle = i % 2 ? "#fff27a" : color;
        c.fillRect(ox + Math.round((Math.cos(a) * d) / p) * p - s / 2, oy + Math.round((Math.sin(a) * d) / p) * p - s / 2, s, s);
      }
    },
  },

  // Little comets spiral out of a flash and leave glitter.
  stardust: {
    life: 900,
    paint({ c, x, y, u, k, full, seed }) {
      glow(c, x, y, u * 1.5, "#ffe9a0", 0.85 * (1 - clamp(k / 0.5)));
      const left = 1 - clamp((k - 0.6) / 0.4);
      const n = full ? 8 : 5;
      const at = (i: number, t: number) => {
        const a = seed + (i / n) * TAU + out(t) * 1.5;
        const d = u * (0.15 + out(t) * (1 + rnd(i * 3) * 0.45));
        return [x + Math.cos(a) * d, y + Math.sin(a) * d] as const;
      };
      for (let i = 0; i < n; i += 1) {
        const tone = ["#ffd75e", "#ffffff", "#9fd8ff"][i % 3];
        c.lineCap = "round";
        for (let j = 0; j < 9; j += 1) {
          c.beginPath();
          c.moveTo(...at(i, Math.max(0, k - j * 0.022)));
          c.lineTo(...at(i, Math.max(0, k - (j + 1) * 0.022)));
          c.strokeStyle = withAlpha(tone, (1 - j / 9) * 0.75 * left);
          c.lineWidth = u * 0.1 * (1 - j / 9);
          c.stroke();
        }
        const [px, py] = at(i, k);
        glow(c, px, py, u * 0.3, tone, 0.5 * left);
        star4(c, px, py, u * 0.22 * left);
        c.fillStyle = mix(tone, "#ffffff", 0.5);
        c.fill();
      }
      for (let i = 0; i < (full ? 16 : 7); i += 1) {
        const [gx, gy] = at(i + rnd(i) * 3, rnd(i * 7) * k);
        dot(c, gx, gy + k * u * 0.12, u * 0.035 * wave(k + rnd(i * 5) * 0.4), "#fff6d0");
      }
    },
  },

  // A blossom opens, lets go, and its petals sail off.
  petals: {
    life: 1050,
    paint(b) {
      const { c, x, y, u, k, full, seed } = b;
      if (k < 0.36) {
        const open = out(k / 0.2);
        const loose = clamp((k - 0.22) / 0.14);
        c.save();
        c.globalAlpha *= 1 - loose;
        for (let i = 0; i < 5; i += 1) petal(c, x, y, u * 0.6 * open, seed + (i / 5) * TAU + open * 0.6, 0.78, "#ffa9cd");
        for (let i = 0; i < 7; i += 1) {
          const a = i * 0.9;
          dot(c, x + Math.cos(a) * u * 0.13 * open, y + Math.sin(a) * u * 0.13 * open, u * 0.03, "#ffe27a");
        }
        c.restore();
      }
      const t = clamp((k - 0.15) / 0.85);
      if (!t) return;
      c.globalAlpha *= clamp(t * 6) * (1 - clamp((t - 0.7) / 0.3));
      const n = full ? 13 : 6;
      for (let i = 0; i < n; i += 1) {
        const a = seed + (i / n) * TAU + out(t) * 1.3;
        const d = u * (0.35 + out(t) * (0.5 + rnd(i * 3 + seed) * 0.75));
        const [px, py] = [x + Math.cos(a) * d + t * u * 0.35, y + Math.sin(a) * d * 0.9 + t * t * u * 0.3];
        shade(c, px + u * 0.04, py + u * 0.14, u * 0.08, 0.8);
        petal(c, px, py, u * (0.17 + rnd(i) * 0.09), a + t * 5 + i, 0.45 + Math.abs(Math.cos(t * 7 + i)) * 0.5, i % 3 ? "#ffb3d3" : "#ff8fbd");
      }
    },
  },

  // The bite thumps the ground: a pressure wave, dust and chips of stone.
  shockwave: {
    life: 760,
    paint(b) {
      const { c, x, y, u, k, color, full } = b;
      const e = out(k);
      const left = 1 - k;
      if (k < 0.2) dot(c, x, y, u * (0.35 + k * 1.6), `rgb(255 255 255 / ${0.85 * (1 - k / 0.2)})`);
      // A wide soft front with a bright, thin lip.
      const r = u * (0.3 + e * 1.75);
      const wide = Math.min(r, u * 0.62 * left + 0.5);
      const g = c.createRadialGradient(x, y, Math.max(0, r - wide), x, y, r);
      g.addColorStop(0, "rgb(255 255 255 / 0)");
      g.addColorStop(0.6, withAlpha(color, 0.3 * left));
      g.addColorStop(1, `rgb(255 255 255 / ${0.75 * left})`);
      c.beginPath();
      c.arc(x, y, r - wide / 2, 0, TAU);
      c.lineWidth = wide;
      c.strokeStyle = g;
      c.stroke();
      ring(c, x, y, r, u * 0.075 * left, "#ffffff");
      ring(c, x, y, r + u * 0.06, u * 0.04 * left, "rgb(40 20 50 / 0.35)");
      if (k > 0.12) ring(c, x, y, u * (0.25 + out((k - 0.12) / 0.88) * 1.15), u * 0.12 * left, withAlpha(mix(color, "#ffffff", 0.4), 0.85 * left));
      if (!full) return;
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU + b.seed;
        dot(c, x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86, u * (0.08 + rnd(i) * 0.09) * wave(k + 0.15), "rgb(255 250 240 / 0.4)");
      }
      spray(b, 9, 0.5, 1.3, 0.5, (px, py, lift, i) => {
        shade(c, px, py + u * 0.04, u * 0.07);
        c.save();
        c.translate(px, py - lift);
        c.rotate(k * 9 + i);
        const s = u * (0.06 + rnd(i * 3) * 0.05) * (1 - k * 0.5);
        c.fillStyle = "#6d5a66";
        c.fillRect(-s, -s * 0.8, s * 2, s * 1.6);
        c.fillStyle = "#b8a6ac";
        c.fillRect(-s, -s * 0.8, s * 1.5, s * 0.9);
        c.restore();
      });
    },
  },

  // A comic panel: jagged star, print dots, a shouted word.
  "nom-burst": {
    life: 850,
    paint({ c, x, y, u, k, color, full, seed }) {
      const pop = k < 0.16 ? out(k / 0.16) * 1.18 : 1.18 - Math.min(0.18, (k - 0.16) * 1.4);
      const s = u * 0.82 * pop * (k > 0.8 ? 1 - out((k - 0.8) / 0.2) : 1);
      if (s < 1) return;
      const by = y - u * 0.4 - out(k) * u * 0.18;
      const turn = seed * 0.7;
      if (full) {
        c.strokeStyle = INK;
        c.lineCap = "round";
        c.lineWidth = u * 0.05 * (1 - k);
        c.beginPath();
        for (let i = 0; i < 12; i += 1) {
          const a = turn + (i / 12) * TAU;
          const [r0, r1] = [s * (1.25 + k * 0.5), s * (1.42 + k * 0.75 + (i % 2) * 0.14)];
          c.moveTo(x + Math.cos(a) * r0 * 1.16, by + Math.sin(a) * r0 * 0.9);
          c.lineTo(x + Math.cos(a) * r1 * 1.16, by + Math.sin(a) * r1 * 0.9);
        }
        if (k < 0.7) c.stroke();
      }
      c.lineJoin = "round";
      comic(c, x + u * 0.07, by + u * 0.09, s * 1.06, s * 0.74, 11, turn, 0.24);
      c.fillStyle = "rgb(30 10 40 / 0.35)";
      c.fill();
      comic(c, x, by, s * 1.06, s * 0.74, 11, turn, 0.24);
      c.fillStyle = mix(color, "#ff3b3b", 0.45);
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = u * 0.06;
      c.stroke();
      c.save();
      comic(c, x, by, s * 0.86, s * 0.62, 11, turn, 0.24);
      c.fillStyle = "#ffe14a";
      c.fill();
      c.clip();
      // Print dots, growing toward the lower right.
      c.fillStyle = "#ffab2e";
      c.beginPath();
      const gap = u * 0.13;
      for (let j = -6; j <= 6; j += 1)
        for (let i = -7; i <= 7; i += 1) {
          const [px, py] = [x + (i + (j % 2 ? 0.5 : 0)) * gap, by + j * gap * 0.86];
          const r = gap * 0.42 * clamp((i + j + 4) / 9);
          if (r < 0.3) continue;
          c.moveTo(px + r, py);
          c.arc(px, py, r, 0, TAU);
        }
      c.fill();
      c.restore();
      // In the pixel look the word is set dot by dot afterwards.
      if (snakeArtStyle() === "pixel") return;
      const word = ["NOM!", "YUM!", "NOM!", "MUNCH!"][Math.floor(Math.abs(seed)) % 4];
      c.save();
      c.translate(x, by);
      c.rotate(-0.13 + Math.sin(k * 30) * 0.05 * (1 - k));
      c.font = `900 ${Math.max(6, s * (word.length > 4 ? 0.4 : 0.56))}px ui-rounded, "Arial Black", system-ui, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineWidth = s * 0.17;
      c.strokeStyle = INK;
      c.strokeText(word, s * 0.03, s * 0.09);
      c.lineWidth = s * 0.13;
      c.strokeText(word, 0, s * 0.04);
      c.fillStyle = "#ffffff";
      c.fillText(word, 0, s * 0.04);
      c.restore();
    },
  },

  // Forked lightning that strikes again and again, and sparks that jump away.
  "static-crackle": {
    life: 640,
    paint({ c, x, y, u, k, full, seed }) {
      const left = 1 - k;
      const strike = Math.floor(k * (full ? 7 : 3));
      const beat = 1 - ((k * (full ? 7 : 3)) % 1) * 0.55;
      glow(c, x, y, u * 1.7, "#5ab8ff", 0.6 * left * beat);
      const n = full ? 6 : 4;
      const bolts: [number, number][][] = [];
      for (let i = 0; i < n; i += 1) {
        const a = seed + ((i + rnd(strike * 11 + i) * 0.7) / n) * TAU;
        const line: [number, number][] = [[x + Math.cos(a) * u * 0.12, y + Math.sin(a) * u * 0.12]];
        const far = u * (0.75 + out(k) * 0.65) * (0.75 + rnd(strike + i * 7) * 0.45);
        for (let j = 1; j <= 6; j += 1) {
          const side = (rnd(i * 7 + j * 13 + strike * 31) - 0.5) * u * 0.32;
          line.push([x + Math.cos(a) * far * (j / 6) - Math.sin(a) * side, y + Math.sin(a) * far * (j / 6) + Math.cos(a) * side]);
        }
        bolts.push(line);
        const [fx, fy] = line[3];
        const fork = a + (rnd(i + strike) > 0.5 ? 0.85 : -0.85);
        bolts.push([line[3], [fx + Math.cos(fork) * far * 0.2, fy + Math.sin(fork) * far * 0.2], [fx + Math.cos(fork + 0.5) * far * 0.36, fy + Math.sin(fork + 0.5) * far * 0.36]]);
      }
      c.lineJoin = "miter";
      c.lineCap = "round";
      for (const [width, color, alpha] of [[0.24, "#2f7dff", 0.3], [0.12, "#6fcaff", 0.75], [0.05, "#ffffff", 1]] as const) {
        c.beginPath();
        for (const line of bolts) line.forEach((p, j) => (j ? c.lineTo(...p) : c.moveTo(...p)));
        c.strokeStyle = withAlpha(color, alpha * Math.min(1, left * 1.6) * beat);
        c.lineWidth = u * width * (0.5 + left * 0.5);
        c.stroke();
      }
      dot(c, x, y, u * 0.24 * left * beat, "rgb(255 255 255 / 0.9)");
      for (let i = 0; i < (full ? 10 : 4); i += 1) {
        const a = seed * 3 + i * 0.63;
        const d = u * (0.4 + out(k) * (0.6 + rnd(i) * 0.7));
        const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d];
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px - Math.cos(a) * u * 0.16 * left, py - Math.sin(a) * u * 0.16 * left);
        c.strokeStyle = i % 2 ? "#ffffff" : "#ffe96b";
        c.lineWidth = u * 0.05 * left;
        c.stroke();
      }
    },
  },

  // A wet blot with runs and flung drops, then it soaks in.
  "ink-splash": {
    life: 1100,
    paint(b) {
      const { c, x, y, u, k, full, seed } = b;
      const grow = out(k / 0.28);
      c.globalAlpha *= 1 - clamp((k - 0.62) / 0.38);
      const blot = (size: number, dx: number, dy: number, color: string) => {
        const n = 13;
        const p = Array.from({ length: n }, (_, i) => {
          const a = seed + (i / n) * TAU;
          const r = u * size * grow * (i % 2 ? 0.56 : 0.85 + rnd(i * 5 + seed * 3) * 0.75);
          return [x + dx * u + Math.cos(a) * r, y + dy * u + Math.sin(a) * r];
        });
        const mid = (i: number) => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2] as const;
        c.beginPath();
        c.moveTo(...mid(n - 1));
        p.forEach(([px, py], i) => c.quadraticCurveTo(px, py, ...mid(i)));
        c.fillStyle = color;
        c.fill();
      };
      const drop = (px: number, py: number, r: number, a: number, long: number) => {
        c.beginPath();
        c.ellipse(px, py, r * long, r, a, 0, TAU);
        c.fillStyle = "#1c1a44";
        c.fill();
        c.beginPath();
        c.ellipse(px - r * 0.3, py - r * 0.35, r * 0.34, r * 0.2, -0.6, 0, TAU);
        c.fillStyle = "rgb(190 200 255 / 0.85)";
        c.fill();
      };
      blot(0.6, 0, 0, "#1c1a44");
      blot(0.43, -0.03, -0.04, "#2e2c72");
      c.beginPath();
      c.ellipse(x - u * 0.15 * grow, y - u * 0.17 * grow, u * 0.13 * grow, u * 0.055 * grow, -0.6, 0, TAU);
      c.fillStyle = "rgb(210 220 255 / 0.85)";
      c.fill();
      spray(b, full ? 13 : 6, 0.65, 1.45, 0.45, (px, py, lift, i, a) => {
        const air = lift > u * 0.03;
        if (air) shade(c, px, py, u * 0.06);
        drop(px, py - lift, u * (0.05 + rnd(i * 3 + seed) * 0.075), a, air ? 1.5 : 1.1);
      });
    },
  },

  // A snowball bursts: puffs of powder, then crystals sinking down.
  "snow-puff": {
    life: 1050,
    paint(b) {
      const { c, x, y, u, k, full, seed } = b;
      const left = 1 - clamp((k - 0.3) / 0.5);
      for (const [dy, tone] of [[0.07, "#a9c4ea"], [0, "#ffffff"]] as const)
        for (let i = 0; i < 11; i += 1) {
          const a = seed + (i / 11) * TAU;
          const d = u * (0.12 + out(k * 1.4) * (0.6 + rnd(i * 3) * 0.35));
          dot(c, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85 + dy * u, u * (0.2 + rnd(i) * 0.12) * out(k * 7) * left, tone);
        }
      spray(b, full ? 14 : 6, 0.5, 1.5, 0.6, (px, py, lift, i) => {
        const r = u * (0.03 + rnd(i * 3) * 0.05) * (1 - k * 0.6);
        shade(c, px, py + u * 0.03, r, 0.6);
        dot(c, px, py - lift, r, "#ffffff");
      });
      const t = clamp((k - 0.1) / 0.9);
      c.globalAlpha *= clamp(t * 6) * (1 - clamp((t - 0.7) / 0.3));
      for (let i = 0; i < (full ? 6 : 3); i += 1) {
        const a = seed * 2 + (i / 6) * TAU;
        const d = u * (0.3 + out(t) * (0.55 + rnd(i * 5) * 0.4));
        const [px, py, r] = [x + Math.cos(a) * d, y + Math.sin(a) * d - u * 0.3 + t * u * 0.4, u * (0.15 + rnd(i * 7) * 0.08)];
        flake(c, px + u * 0.02, py + u * 0.03, r, t * 2 + i, "#5d8fdc");
        flake(c, px, py, r, t * 2 + i, "#ffffff");
      }
    },
  },

  // A small eruption: glowing gobs in high arcs, embers above.
  "ember-burst": {
    life: 950,
    paint(b) {
      const { c, x, y, u, k, full, seed } = b;
      const left = 1 - clamp((k - 0.55) / 0.45);
      glow(c, x, y, u * 1.7, "#ff7a1f", 0.75 * (1 - k));
      if (k < 0.45) {
        const t = k / 0.45;
        for (const [size, tone] of [[0.62, "#e8380f"], [0.46, "#ff8a1f"], [0.28, "#ffe680"]] as const) {
          c.beginPath();
          for (let i = 0; i < 18; i += 1) {
            const a = seed + (i / 18) * TAU;
            const r = u * size * out(t * 2.4) * (1 - t * t) * (i % 2 ? 0.68 : 1.12 + rnd(i) * 0.35);
            c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          }
          c.closePath();
          c.fillStyle = tone;
          c.fill();
        }
      }
      spray(b, full ? 11 : 6, 0.6, 1.5, 0.95, (px, py, lift, i, a) => {
        const r = u * (0.075 + rnd(i * 3 + seed) * 0.06) * left;
        // Lava lights the ground under it.
        glow(c, px, py, u * 0.3, "#ff6a1f", 0.45 * left);
        for (let j = 3; j > 0; j -= 1) dot(c, px - Math.cos(a) * j * r * 0.75, py - lift - Math.sin(a) * j * r * 0.75 + j * r * 0.3, r * (1 - j * 0.2), `rgb(255 ${130 - j * 25} 30 / ${0.6 - j * 0.13})`);
        dot(c, px, py - lift, r, "#d62f0c");
        dot(c, px - r * 0.1, py - lift - r * 0.12, r * 0.74, "#ff8a1f");
        dot(c, px - r * 0.22, py - lift - r * 0.28, r * 0.38, "#fff0a0");
      });
      for (let i = 0; i < (full ? 14 : 5); i += 1) {
        const life = clamp(k * 1.3 - rnd(i * 3) * 0.3);
        dot(c, x + (rnd(i * 5 + seed) - 0.5) * u * 1.9 * out(life) + Math.sin(life * 9 + i) * u * 0.06, y - life * u * (0.7 + rnd(i) * 0.9), u * 0.04 * wave(life), i % 3 ? "#ffc24a" : "#fff3b8");
      }
    },
  },

  // A gust catches a heap of leaves.
  "leaf-swirl": {
    life: 1100,
    paint({ c, x, y, u, k, full, seed }) {
      const fade = 1 - clamp((k - 0.72) / 0.28);
      const e = out(k);
      c.lineCap = "round";
      for (let i = 0; i < 3; i += 1) {
        const start = seed + i * 2.1 + e * 4.4;
        c.beginPath();
        for (let t = 0; t <= 1; t += 0.08) {
          const r = u * (0.35 + e * (0.75 + i * 0.16) + t * 0.16);
          c.lineTo(x + Math.cos(start + t * 1.5) * r, y + Math.sin(start + t * 1.5) * r * 0.9);
        }
        c.strokeStyle = `rgb(255 255 255 / ${0.55 * wave(k * 1.15)})`;
        c.lineWidth = u * 0.045;
        c.stroke();
      }
      c.globalAlpha *= fade * clamp(k * 9);
      const n = full ? 12 : 6;
      for (let i = 0; i < n; i += 1) {
        const a = seed + (i / n) * TAU + e * (3.2 + rnd(i) * 1.4);
        const d = u * (0.22 + e * (0.5 + rnd(i * 3 + seed) * 0.85));
        const lift = wave(k) * u * 0.35 * rnd(i * 7);
        const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.9];
        shade(c, px + u * 0.05, py + u * 0.12, u * 0.09, 0.8);
        mapleLeaf(c, px, py - lift, u * (0.15 + rnd(i * 5) * 0.08), a * 1.6 + i, FALL[i % FALL.length], INK, false);
      }
    },
  },
};

/** The sign on a part of the snake that still has to grow. */
export function paintGrowth(c: Ctx, effect: string, x: number, y: number, r: number, now: number, moving: boolean) {
  const pulse = moving ? 0.88 + 0.12 * Math.sin(now / 120) : 1;
  const spin = moving ? now / 700 : 0.3;
  c.save();
  switch (effect) {
    case "bubbles":
      dot(c, x, y, r * 0.5 * pulse, "rgb(150 225 255 / 0.35)");
      ring(c, x, y, r * 0.5 * pulse, Math.max(1, r * 0.12), "rgb(255 255 255 / 0.95)");
      dot(c, x - r * 0.18, y - r * 0.18, r * 0.11, "#ffffff");
      break;
    case "confetti":
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * TAU + spin * 2;
        c.fillStyle = PAPER[i];
        c.fillRect(x + Math.cos(a) * r * 0.36 - r * 0.13, y + Math.sin(a) * r * 0.36 - r * 0.08, r * 0.26, r * 0.16);
      }
      break;
    case "hearts":
      sweetHeart(c, x, y, r * 0.42 * pulse, "#ff3f7e");
      break;
    case "pixel-burst": {
      const s = r * 0.2;
      for (let j = -1; j <= 1; j += 1)
        for (let i = -1; i <= 1; i += 1) {
          if (i && j) continue;
          c.fillStyle = i || j ? "#ffb02e" : "#ffffff";
          c.fillRect(x + i * s - s / 2, y + j * s - s / 2, s * 1.05, s * 1.05);
        }
      break;
    }
    case "stardust":
      star4(c, x, y, r * 0.66 * pulse);
      c.fillStyle = "#ffe27a";
      c.fill();
      star4(c, x, y, r * 0.34 * pulse);
      c.fillStyle = "#ffffff";
      c.fill();
      break;
    case "petals":
      for (let i = 0; i < 5; i += 1) petal(c, x, y, r * 0.56 * pulse, (i / 5) * TAU + 0.3, 0.8, "#ffa9cd");
      dot(c, x, y, r * 0.1, "#ffe27a");
      break;
    case "shockwave": {
      const t = moving ? (now / 700) % 1 : 0.6;
      ring(c, x, y, r * (0.2 + t * 0.5), Math.max(1, r * 0.13 * (1 - t * 0.6)), "rgb(255 255 255 / 0.9)");
      dot(c, x, y, r * 0.13, "#ffffff");
      break;
    }
    case "nom-burst":
      comic(c, x, y, r * 0.56 * pulse, r * 0.34 * pulse, 8, 0.2, 0);
      c.fillStyle = "#ffe14a";
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = Math.max(1, r * 0.1);
      c.stroke();
      break;
    case "static-crackle": {
      const flick = moving ? Math.floor(now / 70) : 0;
      c.beginPath();
      for (let k = 0; k < 4; k += 1) {
        const a = rnd(flick * 3 + k) * TAU;
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(a + 0.5) * r * 0.32, y + Math.sin(a + 0.5) * r * 0.32);
        c.lineTo(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62);
      }
      for (const [w, color] of [[0.24, "rgb(60 140 255 / 0.6)"], [0.1, "#f2fbff"]] as const) {
        c.strokeStyle = color;
        c.lineWidth = Math.max(1, r * w);
        c.stroke();
      }
      break;
    }
    case "ink-splash":
      c.beginPath();
      c.moveTo(x, y - r * 0.55 * pulse);
      c.quadraticCurveTo(x + r * 0.42, y + r * 0.05, x, y + r * 0.38);
      c.quadraticCurveTo(x - r * 0.42, y + r * 0.05, x, y - r * 0.55 * pulse);
      c.fillStyle = "#1c1a44";
      c.fill();
      dot(c, x - r * 0.07, y + r * 0.06, r * 0.08, "rgb(210 220 255 / 0.9)");
      break;
    case "snow-puff":
      flake(c, x + r * 0.05, y + r * 0.07, r * 0.52 * pulse, spin * 0.6, "rgb(50 90 170 / 0.6)");
      flake(c, x, y, r * 0.52 * pulse, spin * 0.6, "#ffffff");
      break;
    case "ember-burst":
      glow(c, x, y, r * 0.9 * pulse, "#ff7a1f", 0.8);
      dot(c, x, y, r * 0.3 * pulse, "#ff8a1f");
      dot(c, x - r * 0.05, y - r * 0.07, r * 0.16 * pulse, "#fff0a0");
      break;
    case "leaf-swirl":
      mapleLeaf(c, x, y, r * 0.52 * pulse, Math.sin(spin) * 0.5, "#e8872b", INK);
      break;
  }
  c.restore();
}
