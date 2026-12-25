import { mix, withAlpha } from "./engine";
import { around, dot, leaf, treeShadow, type Field, type Stone } from "./snake-court";

/**
 * What surrounds the other maps in the standard look. Every map has a bed (the strip one cell wide
 * around the field), an edge between bed and field, its own stone for walls and rocks, and air:
 * whatever moves above the board.
 */

type Ctx = CanvasRenderingContext2D;
type Frame = {
  /** Color of shadows here. */
  dusk: string;
  stone: Stone;
  bed: (b: Ctx, f: Field) => void;
  edge: (b: Ctx, f: Field) => void;
  /** Light over the finished board: from the upper left to the far corner. */
  light: [string, string];
  /** `now` is 0 when effects are turned down. */
  air: (c: Ctx, f: Field, now: number) => void;
};

const TAU = Math.PI * 2;
/** Even noise: neighbouring numbers give unrelated values, so nothing lines up in rows. */
const rnd = (n: number) => {
  let h = Math.imul((n * 16) | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const pick = <T,>(list: readonly T[], n: number) => list[Math.floor(rnd(n) * list.length) % list.length];
const jitter = (n: number, size: number) => (rnd(n) - 0.5) * size;

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

function flood(b: Ctx, f: Field, color: string) {
  b.fillStyle = color;
  b.fillRect(f.x - f.cell, f.y - f.cell, f.w + 2 * f.cell, f.h + 2 * f.cell);
}

/** A band round the field, from its edge outward. */
function band(b: Ctx, f: Field, wide: number, color: string, radius = 0) {
  const t = wide * f.cell;
  b.beginPath();
  b.roundRect(f.x - t, f.y - t, f.w + 2 * t, f.h + 2 * t, radius * f.cell);
  b.rect(f.x, f.y, f.w, f.h);
  b.fillStyle = color;
  b.fill("evenodd");
}

/** Lays pieces end to end along the field's edge; corners belong to the piece that starts there. */
function row(f: Field, wide: number, long: number, put: (x: number, y: number, w: number, h: number, id: number, side: number) => void) {
  const t = wide * f.cell;
  let id = 0;
  for (let side = 0; side < 4; side += 1) {
    const length = (side % 2 ? f.h : f.w) + t;
    const count = Math.max(1, Math.round(length / (long * f.cell)));
    const s = length / count;
    for (let i = 0; i < count; i += 1, id += 1) {
      if (side === 0) put(f.x - t + i * s, f.y - t, s, t, id, side);
      else if (side === 1) put(f.x + f.w, f.y - t + i * s, t, s, id, side);
      else if (side === 2) put(f.x + i * s, f.y + f.h, s, t, id, side);
      else put(f.x - t, f.y + i * s, t, s, id, side);
    }
  }
}

/** A round thing lit from the upper left, with its shadow. */
function ball(b: Ctx, x: number, y: number, r: number, color: string, dusk: string, gloss = 0.5) {
  dot(b, x + r * 0.3, y + r * 0.36, r, withAlpha(dusk, 0.3));
  const g = b.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, mix(color, "#ffffff", gloss));
  g.addColorStop(0.5, color);
  g.addColorStop(1, mix(color, dusk, 0.42));
  b.beginPath();
  b.arc(x, y, r, 0, TAU);
  b.fillStyle = g;
  b.fill();
}

/** Leaves round a middle, dark on the far side and lit on the near one. */
function rosette(b: Ctx, x: number, y: number, r: number, color: string, dusk: string, leaves: number, thin: number, turn: number, lit = "#fff08a") {
  for (let k = 0; k < leaves; k += 1) {
    const a = turn + (k / leaves) * TAU;
    const sun = 0.5 - Math.cos(a - 0.9) * 0.5;
    leaf(b, x, y, r, r * thin, a, mix(mix(color, dusk, 0.45), mix(color, lit, 0.3), sun), withAlpha(lit, 0.12 + sun * 0.16));
  }
}

function bloom(b: Ctx, x: number, y: number, r: number, petal: string, heart: string, dusk: string, petals = 5, turn = 0) {
  for (const [shift, size, color] of [[1, 0.9, mix(petal, dusk, 0.5)], [0, 0.84, petal]] as const)
    for (let k = 0; k < petals; k += 1) {
      const a = turn + (k / petals) * TAU;
      const wide = petals > 6 ? 0.56 : 0.86;
      dot(b, x + Math.cos(a) * r * 0.62 + shift * r * 0.14, y + Math.sin(a) * r * 0.62 + shift * r * 0.2, r * size * wide * 0.62, color);
    }
  dot(b, x, y, r * 0.36, heart);
  dot(b, x - r * 0.08, y - r * 0.1, r * 0.16, mix(heart, "#ffffff", 0.5));
}

/** The edge's shadow on the field, along the two sides the light comes from. */
function inset(b: Ctx, f: Field, dusk: string, alpha: number, deep = 0.28) {
  const t = deep * f.cell;
  b.fillStyle = withAlpha(dusk, alpha);
  b.fillRect(f.x, f.y, f.w, t);
  b.fillRect(f.x, f.y + t, t * 1.2, f.h - t);
}

/** Small things that drift across the board. */
function drift(c: Ctx, f: Field, now: number, count: number, speed: number, dx: number, dy: number, draw: (x: number, y: number, id: number, t: number) => void) {
  for (let i = 0; i < count; i += 1) {
    const t = (now / (speed * (0.8 + rnd(i * 7) * 0.5)) + rnd(i * 3 + 1)) % 1;
    const wrap = (v: number) => ((v % 1) + 1) % 1;
    draw(f.x - f.cell + wrap(rnd(i * 5 + 2) + t * dx) * (f.w + 2 * f.cell), f.y - f.cell + wrap(rnd(i * 11 + 4) + t * dy) * (f.h + 2 * f.cell), i, t);
  }
}

function canopy(c: Ctx, f: Field, now: number, alpha: number) {
  const sway = Math.sin(now / 2600) * f.cell * 0.14;
  const base = c.globalAlpha;
  c.globalAlpha = base * alpha;
  c.drawImage(treeShadow(), f.x - f.w * 0.03 + sway, f.y - f.cell + sway * 0.5, f.w * 1.12, f.h * 1.12);
  c.globalAlpha = base;
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

/** A fir from above: three rings of branches, each with snow on the side that faces the sky. */
function fir(b: Ctx, x: number, y: number, r: number, id: number, dusk: string) {
  dot(b, x + r * 0.3, y + r * 0.36, r * 0.92, withAlpha(dusk, 0.32));
  for (const [size, green, snow] of [[1, "#1f5a52", 0.42], [0.72, "#2c7263", 0.6], [0.42, "#3f8c76", 0.85]] as const) {
    const points = 11;
    for (let k = 0; k < points; k += 1) {
      const a = (k / points) * TAU + id + size * 2;
      leaf(b, x, y, r * size, r * size * 0.2, a, green);
      leaf(b, x + Math.cos(a) * r * size * 0.3, y + Math.sin(a) * r * size * 0.3, r * size * 0.62, r * size * 0.13 * snow * 1.6, a, k % 4 === 1 ? "#dbe9f8" : "#ffffff");
    }
  }
  dot(b, x, y, r * 0.12, "#ffffff");
}

function mushroom(b: Ctx, x: number, y: number, r: number, cap: string, dusk: string, id: number) {
  ball(b, x, y, r, cap, dusk, 0.35);
  for (let k = 0; k < 6; k += 1) {
    const a = id + k * 1.12;
    const far = r * (k ? 0.58 : 0.08);
    b.beginPath();
    b.ellipse(x + Math.cos(a) * far, y + Math.sin(a) * far, r * (0.2 - (k % 3) * 0.04), r * (0.17 - (k % 3) * 0.04), a, 0, TAU);
    b.fillStyle = "#fff6e6";
    b.fill();
  }
}

function pumpkin(b: Ctx, x: number, y: number, r: number, id: number, dusk: string) {
  dot(b, x + r * 0.3, y + r * 0.36, r, withAlpha(dusk, 0.34));
  for (let k = 0; k < 8; k += 1) {
    const a = id + (k / 8) * TAU;
    const [px, py] = [x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5];
    const lit = 0.5 - Math.cos(a - 0.9) * 0.5;
    b.beginPath();
    b.ellipse(px, py, r * 0.54, r * 0.3, a, 0, TAU);
    b.fillStyle = mix("#b84a16", "#ffa63a", lit);
    b.fill();
    b.strokeStyle = "rgb(110 35 10 / 0.35)";
    b.lineWidth = r * 0.05;
    b.stroke();
  }
  dot(b, x, y, r * 0.2, "#5d6b2c");
  leaf(b, x, y, r * 0.5, r * 0.1, id * 2, "#86934a");
}

function cactus(b: Ctx, x: number, y: number, r: number, id: number, dusk: string) {
  ball(b, x, y, r, pick(["#4f8f78", "#5b9a6a", "#417f7c"], id), dusk, 0.25);
  for (let k = 0; k < 9; k += 1) {
    const a = id + (k / 9) * TAU;
    b.beginPath();
    b.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2);
    b.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
    b.strokeStyle = "rgb(20 50 70 / 0.4)";
    b.lineWidth = r * 0.08;
    b.stroke();
    for (const far of [0.45, 0.72, 0.98]) dot(b, x + Math.cos(a + 0.12) * r * far, y + Math.sin(a + 0.12) * r * far, r * 0.045, "#f4f0ff");
  }
  if (rnd(id * 3) > 0.35) bloom(b, x, y, r * 0.5, pick(["#ff8ac0", "#ffd36b", "#ff9d7a"], id * 7), "#fff3b0", dusk, 7, id);
}

function lolly(b: Ctx, x: number, y: number, r: number, turn: number, color: string, dusk: string) {
  b.lineCap = "round";
  for (const [shift, tone] of [[0.12, withAlpha(dusk, 0.3)], [0, "#ffffff"]] as const) {
    b.beginPath();
    b.moveTo(x + shift * r, y + shift * r * 1.4);
    b.lineTo(x + Math.cos(turn) * r * 2.1 + shift * r, y + Math.sin(turn) * r * 2.1 + shift * r * 1.4);
    b.strokeStyle = tone;
    b.lineWidth = r * 0.24;
    b.stroke();
  }
  ball(b, x, y, r, color, dusk, 0.35);
  b.beginPath();
  for (let k = 0; k <= 40; k += 1) b.lineTo(x + Math.cos(k * 0.36 + turn) * r * 0.021 * k, y + Math.sin(k * 0.36 + turn) * r * 0.021 * k);
  b.strokeStyle = "rgb(255 255 255 / 0.85)";
  b.lineWidth = r * 0.17;
  b.stroke();
}

function gumdrop(b: Ctx, x: number, y: number, r: number, color: string, dusk: string, id: number) {
  ball(b, x, y, r, color, dusk, 0.45);
  for (let k = 0; k < 12; k += 1) dot(b, x + jitter(id + k, r * 1.4), y + jitter(id * 3 + k, r * 1.4), r * 0.055, "rgb(255 255 255 / 0.75)");
}

/** A coral bush: forked arms that end in little knobs. */
function coral(b: Ctx, x: number, y: number, r: number, color: string, id: number, dusk: string) {
  b.lineCap = "round";
  const arms = 7;
  for (const [shift, tone] of [[r * 0.16, withAlpha(dusk, 0.35)], [0, mix(color, dusk, 0.25)], [-r * 0.05, mix(color, "#ffffff", 0.16)]] as const)
    for (let k = 0; k < arms; k += 1) {
      const a = id + (k / arms) * TAU;
      const mid = r * 0.55;
      b.strokeStyle = tone;
      b.lineWidth = r * (shift < 0 ? 0.1 : 0.24);
      b.beginPath();
      b.moveTo(x + shift, y + shift);
      b.lineTo(x + Math.cos(a) * mid + shift, y + Math.sin(a) * mid + shift);
      for (const fork of [-0.4, 0.42]) {
        b.moveTo(x + Math.cos(a) * mid + shift, y + Math.sin(a) * mid + shift);
        b.lineTo(x + Math.cos(a + fork) * r + shift, y + Math.sin(a + fork) * r + shift);
      }
      b.stroke();
    }
}

function starfish(b: Ctx, x: number, y: number, r: number, color: string, turn: number, dusk: string) {
  const arm = (dx: number, dy: number, tone: string, size: number) => {
    b.beginPath();
    for (let k = 0; k < 10; k += 1) {
      const a = turn + (k / 10) * TAU;
      const far = r * size * (k % 2 ? 0.42 : 1);
      b.lineTo(x + dx + Math.cos(a) * far, y + dy + Math.sin(a) * far);
    }
    b.closePath();
    b.lineJoin = "round";
    b.fillStyle = b.strokeStyle = tone;
    b.lineWidth = r * 0.3 * size;
    b.stroke();
    b.fill();
  };
  arm(r * 0.18, r * 0.24, withAlpha(dusk, 0.35), 1);
  arm(0, 0, mix(color, dusk, 0.25), 1);
  arm(-r * 0.05, -r * 0.07, color, 0.8);
  for (let k = 0; k < 5; k += 1) for (const far of [0.25, 0.5, 0.75]) dot(b, x + Math.cos(turn + (k / 5) * TAU) * r * far, y + Math.sin(turn + (k / 5) * TAU) * r * far, r * 0.055, "rgb(255 255 255 / 0.8)");
}

/** An uneven stone, lit on top. */
function stone(b: Ctx, x: number, y: number, r: number, color: string, id: number, dusk: string) {
  const lump = (dx: number, dy: number, size: number, tone: string) => {
    b.beginPath();
    for (let k = 0; k <= 9; k += 1) {
      const a = ((k % 9) / 9) * TAU;
      const far = r * size * (0.84 + rnd(id * 9 + (k % 9)) * 0.28);
      b.lineTo(x + dx + Math.cos(a) * far, y + dy + Math.sin(a) * far * 0.9);
    }
    b.lineJoin = "round";
    b.fillStyle = b.strokeStyle = tone;
    b.lineWidth = r * 0.25;
    b.stroke();
    b.fill();
  };
  lump(r * 0.24, r * 0.3, 0.92, withAlpha(dusk, 0.32));
  lump(0, 0, 0.92, mix(color, dusk, 0.45));
  lump(-r * 0.08, -r * 0.1, 0.72, color);
  lump(-r * 0.2, -r * 0.26, 0.36, mix(color, "#ffffff", 0.32));
}

const MAPLE = [[0, -1], [0.17, -0.52], [0.5, -0.68], [0.42, -0.3], [0.98, -0.34], [0.72, -0.06], [0.9, 0.12], [0.36, 0.3], [0.42, 0.52], [0.06, 0.42]];

export function mapleLeaf(b: Ctx, x: number, y: number, r: number, turn: number, color: string, dusk: string, shadow = true) {
  const draw = (dx: number, dy: number, tone: string) => {
    b.save();
    b.translate(x + dx, y + dy);
    b.rotate(turn);
    b.scale(r, r);
    b.beginPath();
    for (const [px, py] of MAPLE) b.lineTo(px, py);
    for (const [px, py] of [...MAPLE].reverse()) b.lineTo(-px, py);
    b.closePath();
    b.fillStyle = tone;
    b.fill();
    if (dx === 0) {
      b.beginPath();
      for (const [px, py] of [[0, -0.85], [0.6, -0.4], [-0.6, -0.4]]) {
        b.moveTo(0, 0.7);
        b.quadraticCurveTo(0, 0.2, px, py);
      }
      b.strokeStyle = withAlpha(mix(color, "#fff0c0", 0.6), 0.6);
      b.lineWidth = 0.06;
      b.stroke();
    }
    b.restore();
  };
  if (shadow) draw(r * 0.12, r * 0.2, withAlpha(dusk, 0.3));
  draw(0, 0, color);
}

export const FALL = ["#d4531f", "#e8872b", "#f0b43c", "#b8341f", "#c9702a", "#9a7a2c"];

// ---------------------------------------------------------------------------
// Maps
// ---------------------------------------------------------------------------

export const FRAMES: Record<string, Frame> = {
  // Spring Meadow: a wooden fence, and behind it the flowers nobody mows.
  daisies: {
    dusk: "#1f3f5a",
    stone: { side: "#5f6f70", rim: "#8e9c94", top: "#bcc6b6", light: "#e6ecd8", block: ["#cfd8c4", "#93a398"], plants: ["#5da637", "#8cc653", "#3f8a3a"] },
    light: ["rgb(255 250 170 / 0.3)", "rgb(30 110 120 / 0.2)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#3c7a35");
      around(f, 0.16, 0.6, (x, y, i) => {
        const tone = pick(["#4f9a35", "#74bb42", "#97d155", "#3b8a3f"], i * 3);
        for (let k = 0; k < 3; k += 1) leaf(b, x + jitter(i * 5 + k, u * 0.3), y + jitter(i * 7 + k, u * 0.85), u * (0.26 + rnd(i + k) * 0.22), u * 0.045, -Math.PI / 2 + jitter(i * 11 + k, 1.5), tone);
      });
      around(f, 0.42, 0.66, (x, y, i) => {
        const [cx, cy, r] = [x + jitter(i * 3, u * 0.3), y + jitter(i * 13, u * 0.42), u * (0.13 + rnd(i * 17) * 0.06)];
        const kind = rnd(i * 19);
        if (kind < 0.34) bloom(b, cx, cy, r * 1.15, "#ffffff", "#ffc52e", this.dusk, 9, i);
        else if (kind < 0.6) bloom(b, cx, cy, r * 1.2, "#f2503c", "#3a1a2c", this.dusk, 4, i);
        else if (kind < 0.8) bloom(b, cx, cy, r, "#5f8cf2", "#dfe9ff", this.dusk, 8, i);
        else bloom(b, cx, cy, r * 0.9, "#ffd84a", "#f08a1f", this.dusk, 6, i);
      });
    },
    edge(b, f) {
      const u = f.cell;
      inset(b, f, this.dusk, 0.26);
      band(b, f, 0.26, "#6a4630", 0.1);
      row(f, 0.24, 1.9, (x, y, w, h, i) => {
        const flat = w > h;
        const q = u * 0.02;
        b.beginPath();
        b.roundRect(x + q, y + q, w - 2 * q, h - 2 * q, u * 0.05);
        const g = flat ? b.createLinearGradient(0, y, 0, y + h) : b.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, "#f0c98e");
        g.addColorStop(0.5, mix("#d8a262", "#c98c50", rnd(i)));
        g.addColorStop(1, "#9c6438");
        b.fillStyle = g;
        b.fill();
        b.strokeStyle = "rgb(110 60 30 / 0.4)";
        b.lineWidth = Math.max(0.6, u * 0.018);
        b.beginPath();
        for (const k of [0.36, 0.66]) {
          b.moveTo(flat ? x + w * 0.08 : x + w * k, flat ? y + h * k : y + h * 0.08);
          b.lineTo(flat ? x + w * 0.9 : x + w * k, flat ? y + h * k : y + h * 0.9);
        }
        b.stroke();
        ball(b, x + (flat ? 0 : w / 2), y + (flat ? h / 2 : 0), u * 0.17, "#d9a566", this.dusk, 0.4);
        dot(b, x + (flat ? 0 : w / 2), y + (flat ? h / 2 : 0), u * 0.055, "#9c6438");
      });
    },
    air(c, f, now) {
      // Cloud shadows wander over the grass, now and then a butterfly.
      const u = f.cell;
      drift(c, f, now, 3, 46000, 1, 0.25, (x, y, i) => {
        const r = f.w * (0.17 + i * 0.03);
        const g = c.createRadialGradient(x, y, r * 0.3, x, y, r);
        g.addColorStop(0, "rgb(20 70 70 / 0.16)");
        g.addColorStop(1, "rgb(20 70 70 / 0)");
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      });
      if (now)
        drift(c, f, now, 3, 21000, 0.8, -0.5, (x, y, i, t) => {
          const flap = 0.35 + Math.abs(Math.sin(now / 90 + i)) * 0.65;
          const color = ["#ffffff", "#ffe066", "#a8c8ff"][i];
          const py = y + Math.sin(t * 40) * u * 0.25;
          for (const s of [-1, 1]) {
            c.beginPath();
            c.ellipse(x + s * u * 0.09 * flap, py, u * 0.09 * flap, u * 0.13, s * 0.4, 0, TAU);
            c.fillStyle = color;
            c.fill();
          }
        });
    },
  },

  // Gingham Picnic: the cloth's lace hem on the lawn, with the picnic round it.
  gingham: {
    dusk: "#26386e",
    stone: { side: "#7a4a2c", rim: "#b57a45", top: "#dca566", light: "#ffe0a4", block: ["#f0c283", "#c98a4e"], plants: null },
    light: ["rgb(255 236 160 / 0.26)", "rgb(60 60 150 / 0.16)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#4c8f3a");
      around(f, 0.14, 0.7, (x, y, i) => {
        for (let k = 0; k < 3; k += 1) leaf(b, x + jitter(i * 5 + k, u * 0.3), y + jitter(i * 7 + k, u * 0.7), u * (0.2 + rnd(i + k) * 0.16), u * 0.036, -Math.PI / 2 + jitter(i * 11 + k, 1.7), pick(["#5da637", "#86c64a", "#3f8a3a", "#a9dc68"], i * 3 + k));
      });
      around(f, 1.55, 0.72, (x, y, i) => {
        const [cx, cy] = [x + jitter(i * 3, u * 0.4), y + jitter(i * 5, u * 0.1)];
        const kind = i % 5;
        if (kind === 0) bloom(b, cx, cy, u * 0.16, "#ffffff", "#ffc52e", this.dusk, 9, i);
        else if (kind === 1) {
          // A plate with a cookie on it.
          ball(b, cx, cy, u * 0.25, "#f4f7ff", this.dusk, 0.8);
          b.beginPath();
          b.arc(cx, cy, u * 0.17, 0, TAU);
          b.strokeStyle = "#e0484f";
          b.lineWidth = u * 0.025;
          b.stroke();
          ball(b, cx, cy, u * 0.115, "#c98a4a", this.dusk, 0.35);
          for (let k = 0; k < 5; k += 1) dot(b, cx + jitter(i + k, u * 0.14), cy + jitter(i * 2 + k, u * 0.14), u * 0.02, "#5a2f1c");
        } else if (kind === 2) for (const [dx, dy] of [[-0.12, 0], [0.12, 0.05]]) {
          ball(b, cx + dx * u, cy + dy * u, u * 0.11, "#e8323f", this.dusk, 0.4);
          rosette(b, cx + dx * u, cy + dy * u - u * 0.05, u * 0.09, "#4c9a3a", this.dusk, 5, 0.3, i);
        }
        else if (kind === 3) {
          // A jar of jam with a cloth lid.
          ball(b, cx, cy, u * 0.21, "#d8324a", this.dusk, 0.3);
          for (let k = 0; k < 12; k += 1) dot(b, cx + Math.cos((k / 12) * TAU) * u * 0.17, cy + Math.sin((k / 12) * TAU) * u * 0.17, u * 0.05, k % 2 ? "#ffffff" : "#ff8a9a");
          dot(b, cx, cy, u * 0.15, "#fff3e0");
          dot(b, cx, cy, u * 0.06, "#e0484f");
        } else bloom(b, cx, cy, u * 0.13, "#ffd84a", "#f08a1f", this.dusk, 6, i);
      });
    },
    edge(b, f) {
      const u = f.cell;
      // Lace scallops, each with its eyelet, over their own shadow.
      for (const [dx, dy, tone] of [[0.07, 0.1, withAlpha(this.dusk, 0.35)], [0, 0, "#ffffff"]] as const)
        around(f, 0.5, 0.2, (x, y) => dot(b, x + dx * u, y + dy * u, u * 0.21, tone));
      band(b, f, 0.22, "#ffffff");
      around(f, 0.5, 0.2, (x, y) => {
        dot(b, x, y, u * 0.09, "#c3d6f4");
        for (let k = 0; k < 6; k += 1) dot(b, x + Math.cos(k * 1.05) * u * 0.15, y + Math.sin(k * 1.05) * u * 0.15, u * 0.022, "#9fc0ec");
      });
      b.strokeStyle = "#5f8fd8";
      b.lineWidth = u * 0.07;
      b.strokeRect(f.x - u * 0.03, f.y - u * 0.03, f.w + u * 0.06, f.h + u * 0.06);
    },
    air: (c, f, now) => canopy(c, f, now, 0.17),
  },

  // Snowfield: firs under snow round a drifted-in wall.
  flakes: {
    dusk: "#2a4a86",
    stone: { side: "#5b7096", rim: "#8fa6c6", top: "#dfeaf7", light: "#ffffff", block: ["#f7fbff", "#cfdff0"], plants: null, snow: true },
    light: ["rgb(255 244 214 / 0.3)", "rgb(70 90 190 / 0.24)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#b9d0ea");
      around(f, 0.3, 0.7, (x, y, i) => dot(b, x + jitter(i, u * 0.3), y + jitter(i * 3, u * 0.4), u * (0.24 + rnd(i * 5) * 0.14), pick(["#d7e6f6", "#c7daf0", "#eaf3fc"], i * 7)));
      around(f, 0.92, 0.66, (x, y, i) => fir(b, x + jitter(i * 3, u * 0.24), y + jitter(i * 5, u * 0.14), u * (0.4 + rnd(i * 7) * 0.14), i * 1.7, this.dusk));
      around(f, 1.9, 0.52, (x, y, i) => {
        for (let k = 0; k < 4; k += 1) ball(b, x + jitter(i * 3 + k, u * 0.34), y + jitter(i * 5 + k, u * 0.26), u * 0.055, "#e0303f", this.dusk, 0.6);
      });
    },
    edge(b, f) {
      const u = f.cell;
      inset(b, f, this.dusk, 0.22, 0.3);
      band(b, f, 0.26, "#7f97bb", 0.12);
      row(f, 0.24, 0.8, (x, y, w, h, i) => {
        const q = u * 0.025;
        b.beginPath();
        b.roundRect(x + q, y + q, w - 2 * q, h - 2 * q, u * 0.07);
        b.fillStyle = mix("#a9bcd8", "#8aa2c6", rnd(i));
        b.fill();
      });
      // Snow lies on the wall in soft heaps.
      around(f, 0.34, 0.16, (x, y, i) => dot(b, x + u * 0.03, y + u * 0.05, u * (0.13 + rnd(i * 3) * 0.05), "#b4c9e6"));
      around(f, 0.34, 0.16, (x, y, i) => dot(b, x, y, u * (0.12 + rnd(i * 3) * 0.05), "#ffffff"));
    },
    air(c, f, now) {
      const u = f.cell;
      if (now) drift(c, f, now, 34, 15000, 0.35, 1, (x, y, i, t) => dot(c, x + Math.sin(t * 18 + i) * u * 0.2, y, u * (0.035 + rnd(i) * 0.045), `rgb(255 255 255 / ${0.55 + rnd(i * 3) * 0.4})`));
    },
  },

  // Tide Pool: wet rocks, coral and starfish round clear water.
  ripples: {
    dusk: "#0c3f5c",
    stone: { side: "#3e6470", rim: "#6f9a9a", top: "#a5c7bb", light: "#e6f4dc", block: ["#c4dccb", "#86aea8"], plants: ["#2f8f6e", "#5bb98a", "#1f7062"] },
    light: ["rgb(255 250 200 / 0.26)", "rgb(10 60 130 / 0.26)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#e0c68e");
      around(f, 0.12, 0.7, (x, y, i) => dot(b, x + jitter(i, u * 0.4), y + jitter(i * 3, u * 0.6), u * (0.03 + rnd(i * 5) * 0.04), pick(["#f4e2b0", "#c9a66c", "#fff4d0"], i * 7)));
      around(f, 0.62, 0.6, (x, y, i) => stone(b, x + jitter(i * 3, u * 0.3), y + jitter(i * 5, u * 0.3), u * (0.24 + rnd(i * 7) * 0.16), pick(["#7fa09c", "#9a9488", "#6d8c98", "#b0a58e"], i * 9), i, this.dusk));
      around(f, 1.5, 0.64, (x, y, i) => {
        const [cx, cy] = [x + jitter(i * 13, u * 0.5), y + jitter(i * 17, u * 0.12)];
        const kind = i % 4;
        if (kind === 0) coral(b, cx, cy, u * 0.36, pick(["#ff6f61", "#ff9ec2", "#ffa94d"], i), i, this.dusk);
        else if (kind === 1) starfish(b, cx, cy, u * 0.25, pick(["#ff8a4a", "#f2585f", "#ffc14a"], i * 3), i, this.dusk);
        else if (kind === 2) rosette(b, cx, cy, u * 0.42, "#2f9a72", this.dusk, 9, 0.13, i, "#c8ff9a");
        else {
          // A shell: ribs fanned out from its hinge.
          for (let k = 0; k < 7; k += 1) leaf(b, cx, cy + u * 0.12, u * 0.32, u * 0.07, -Math.PI / 2 + (k - 3) * 0.3, k % 2 ? "#ffe3d2" : "#f5b8a6");
          dot(b, cx, cy + u * 0.12, u * 0.06, "#e89a88");
        }
      });
    },
    edge(b, f) {
      const u = f.cell;
      // Wet sand, then the line of foam where the water ends.
      b.lineJoin = "round";
      b.strokeStyle = "rgb(140 105 60 / 0.45)";
      b.lineWidth = u * 0.24;
      b.strokeRect(f.x - u * 0.1, f.y - u * 0.1, f.w + u * 0.2, f.h + u * 0.2);
      inset(b, f, this.dusk, 0.2, 0.22);
      around(f, 0.21, 0.02, (x, y, i) => dot(b, x + jitter(i * 3, u * 0.05), y + jitter(i * 5, u * 0.05), u * (0.075 + rnd(i) * 0.06), "#ffffff"));
      around(f, 0.4, -0.12, (x, y, i) => dot(b, x + jitter(i, u * 0.14), y + jitter(i * 3, u * 0.14), u * 0.035, "rgb(255 255 255 / 0.8)"));
    },
    air(c, f, now) {
      const u = f.cell;
      // Sun on the water: soft glints that come and go.
      c.strokeStyle = "#ffffff";
      c.lineCap = "round";
      for (let i = 0; i < 18; i += 1) {
        const k = now ? Math.max(0, Math.sin(now / 900 + rnd(i * 3) * TAU)) : 0.4;
        const [x, y] = [f.x + rnd(i * 5) * f.w, f.y + rnd(i * 7) * f.h];
        c.beginPath();
        c.moveTo(x - u * 0.2 * k, y);
        c.quadraticCurveTo(x, y - u * 0.07, x + u * 0.2 * k, y);
        c.lineWidth = u * 0.045 * k;
        if (k > 0.05) c.stroke();
      }
    },
  },

  // Candy Land: a candy cane kerb, icing, and sweets pressed into it.
  sprinkles: {
    dusk: "#7a1f6a",
    stone: { side: "#a23a7e", rim: "#e86cae", top: "#ff9ccb", light: "#ffe0ef", block: ["#ffc4de", "#ff8ac0"], plants: null, gum: ["#ff6f9f", "#5fd3c4", "#ffcf4a", "#a98bff"] },
    light: ["rgb(255 250 210 / 0.26)", "rgb(150 60 190 / 0.2)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#f58bbf");
      around(f, 0.36, 0.72, (x, y, i) => ball(b, x + jitter(i, u * 0.2), y + jitter(i * 3, u * 0.24), u * (0.24 + rnd(i * 5) * 0.08), pick(["#fff4fa", "#ffe3f0", "#ffd3e8"], i * 7), this.dusk, 0.8));
      around(f, 0.1, 0.66, (x, y, i) => {
        const a = rnd(i * 9) * TAU;
        const [px, py] = [x + jitter(i, u * 0.3), y + jitter(i * 3, u * 0.6)];
        b.beginPath();
        b.moveTo(px, py);
        b.lineTo(px + Math.cos(a) * u * 0.09, py + Math.sin(a) * u * 0.09);
        b.lineCap = "round";
        b.lineWidth = u * 0.045;
        b.strokeStyle = pick(["#ff5fa2", "#3fc6d8", "#ffc93a", "#8a6cff", "#5fd06a"], i * 7);
        b.stroke();
      });
      around(f, 1.05, 0.64, (x, y, i) => {
        const [cx, cy] = [x + jitter(i * 13, u * 0.3), y + jitter(i * 17, u * 0.1)];
        const tone = pick(["#ff4f8b", "#35bfd0", "#ffb52e", "#8b6cf0", "#58c95e"], i * 5);
        if (i % 3 === 0) lolly(b, cx, cy, u * 0.23, rnd(i) * TAU, tone, this.dusk);
        else if (i % 3 === 1) gumdrop(b, cx, cy, u * 0.2, tone, this.dusk, i);
        else {
          // A wrapped sweet.
          const a = rnd(i * 3) * TAU;
          for (const s of [0, Math.PI]) for (const t of [-0.32, 0, 0.32]) leaf(b, cx + Math.cos(a + s) * u * 0.12, cy + Math.sin(a + s) * u * 0.12, u * 0.2, u * 0.06, a + s + t, mix(tone, "#ffffff", 0.4));
          ball(b, cx, cy, u * 0.16, tone, this.dusk, 0.6);
        }
      });
    },
    edge(b, f) {
      const u = f.cell;
      inset(b, f, this.dusk, 0.22);
      band(b, f, 0.27, "#b3246a", 0.14);
      const t = u * 0.25;
      b.save();
      b.beginPath();
      b.roundRect(f.x - t, f.y - t, f.w + 2 * t, f.h + 2 * t, u * 0.12);
      b.rect(f.x, f.y, f.w, f.h);
      b.clip("evenodd");
      flood(b, f, "#ffffff");
      b.strokeStyle = "#f0386f";
      b.lineWidth = u * 0.17;
      b.beginPath();
      for (let d = -f.h - 2 * u; d < f.w + 2 * u; d += u * 0.48) {
        b.moveTo(f.x + d, f.y - u);
        b.lineTo(f.x + d + f.h + 2 * u, f.y + f.h + u);
      }
      b.stroke();
      b.restore();
      // A round bar: bright along its top, dark below.
      b.strokeStyle = "rgb(255 255 255 / 0.75)";
      b.lineWidth = u * 0.05;
      b.strokeRect(f.x - t * 0.68, f.y - t * 0.68, f.w + t * 1.36, f.h + t * 1.36);
      b.strokeStyle = "rgb(140 20 90 / 0.3)";
      b.lineWidth = u * 0.07;
      b.strokeRect(f.x - u * 0.035, f.y - u * 0.035, f.w + u * 0.07, f.h + u * 0.07);
    },
    air(c, f, now) {
      const u = f.cell;
      for (let i = 0; i < 14; i += 1) {
        const k = now ? Math.max(0, Math.sin(now / 700 + rnd(i * 3) * TAU)) : 0;
        if (k < 0.05) continue;
        sparkle(c, f.x + rnd(i * 5) * f.w, f.y + rnd(i * 7) * f.h, u * 0.16 * k, `rgb(255 255 255 / ${0.9 * k})`);
      }
    },
  },

  // Desert Night: a clay-brick rim, cacti in bloom and lanterns.
  stars: {
    dusk: "#150f3c",
    stone: { side: "#3a2f66", rim: "#6a589e", top: "#9482c4", light: "#d3c6f4", block: ["#a898d6", "#7664aa"], plants: null },
    light: ["rgb(190 210 255 / 0.22)", "rgb(20 8 70 / 0.34)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#43357a");
      around(f, 0.42, 0.72, (x, y, i) => {
        b.beginPath();
        b.ellipse(x + jitter(i, u * 0.3), y + jitter(i * 3, u * 0.4), u * (0.3 + rnd(i * 5) * 0.2), u * 0.1, -0.2, 0, TAU);
        b.fillStyle = pick(["#5b4a98", "#4d3e88", "#6b59a8"], i * 7);
        b.fill();
      });
      around(f, 0.55, 0.68, (x, y, i) => {
        if (rnd(i * 23) > 0.5) stone(b, x + jitter(i * 3, u * 0.3), y + jitter(i * 5, u * 0.3), u * (0.1 + rnd(i * 7) * 0.09), "#8473b4", i, this.dusk);
        else rosette(b, x + jitter(i * 3, u * 0.3), y + jitter(i * 5, u * 0.3), u * 0.26, "#7d86ad", this.dusk, 9, 0.12, i, "#dfe6ff");
      });
      around(f, 1.3, 0.62, (x, y, i) => {
        const [cx, cy] = [x + jitter(i * 13, u * 0.5), y + jitter(i * 17, u * 0.1)];
        if (i % 4 !== 2) return cactus(b, cx, cy, u * (0.24 + rnd(i) * 0.09), i, this.dusk);
        // A lantern and the light it throws.
        const g = b.createRadialGradient(cx, cy, 0, cx, cy, u * 1.15);
        g.addColorStop(0, "rgb(255 200 90 / 0.75)");
        g.addColorStop(0.35, "rgb(255 160 70 / 0.3)");
        g.addColorStop(1, "rgb(255 140 60 / 0)");
        b.fillStyle = g;
        b.fillRect(cx - u * 1.2, cy - u * 1.2, u * 2.4, u * 2.4);
        dot(b, cx, cy, u * 0.19, "#3a2030");
        dot(b, cx, cy, u * 0.14, "#ffd36b");
        dot(b, cx, cy, u * 0.07, "#fffbe0");
        for (let k = 0; k < 4; k += 1) {
          b.beginPath();
          b.moveTo(cx, cy);
          b.lineTo(cx + Math.cos((k * TAU) / 4 + 0.78) * u * 0.18, cy + Math.sin((k * TAU) / 4 + 0.78) * u * 0.18);
          b.strokeStyle = "#3a2030";
          b.lineWidth = u * 0.03;
          b.stroke();
        }
      });
    },
    edge(b, f) {
      const u = f.cell;
      inset(b, f, this.dusk, 0.36);
      band(b, f, 0.28, "#241a50", 0.12);
      row(f, 0.26, 0.62, (x, y, w, h, i) => {
        const q = u * 0.025;
        b.beginPath();
        b.roundRect(x + q, y + q, w - 2 * q, h - 2 * q, u * 0.06);
        const g = b.createLinearGradient(x, y, x + w * 0.4, y + h);
        g.addColorStop(0, mix("#b9a8e6", "#9d8bd0", rnd(i)));
        g.addColorStop(1, mix("#5d4c94", "#6d5aa2", rnd(i * 3)));
        b.fillStyle = g;
        b.fill();
        if (i % 3) return;
        // Every third brick carries a painted diamond.
        const [cx, cy] = [x + w / 2, y + h / 2];
        b.beginPath();
        for (const [dx, dy] of [[0, -0.08], [0.08, 0], [0, 0.08], [-0.08, 0]]) b.lineTo(cx + dx * u, cy + dy * u);
        b.closePath();
        b.fillStyle = "#ffcf6b";
        b.fill();
      });
    },
    air(c, f, now) {
      const u = f.cell;
      drift(c, f, now, now ? 12 : 0, 17000, 0.3, -0.4, (x, y, i, t) => {
        const k = Math.max(0, Math.sin(t * 24 + i));
        dot(c, x, y, u * 0.12, `rgb(255 220 120 / ${0.16 * k})`);
        dot(c, x, y, u * 0.04, `rgb(255 240 170 / ${0.9 * k})`);
      });
    },
  },

  // Lava Rock: a moat of lava between broken basalt.
  cracks: {
    dusk: "#0c0508",
    stone: { side: "#1c1216", rim: "#4a3a40", top: "#6d5a5e", light: "#a08a88", block: ["#7c686a", "#54444a"], plants: null, ember: true },
    light: ["rgb(255 170 90 / 0.12)", "rgb(60 0 20 / 0.3)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#d8380f");
      around(f, 0.2, 0.62, (x, y, i) => {
        b.beginPath();
        b.ellipse(x + jitter(i, u * 0.3), y + jitter(i * 3, u * 0.7), u * (0.12 + rnd(i * 5) * 0.2), u * 0.055, jitter(i * 9, 1.4), 0, TAU);
        b.fillStyle = pick(["#ff8a1f", "#ffc23a", "#ff5a14", "#fff0a0"], i * 7);
        b.fill();
      });
      around(f, 0.66, 0.82, (x, y, i) => {
        const [cx, cy, r] = [x + jitter(i * 3, u * 0.3), y + jitter(i * 5, u * 0.22), u * (0.25 + rnd(i * 7) * 0.15)];
        stone(b, cx, cy, r, pick(["#4a3a3e", "#5a4648", "#3a2c32"], i * 9), i, this.dusk);
        if (rnd(i * 11) < 0.45) return;
        b.beginPath();
        b.moveTo(cx - r * 0.6, cy + jitter(i, r));
        b.lineTo(cx, cy + jitter(i * 3, r * 0.5));
        b.lineTo(cx + r * 0.6, cy + jitter(i * 7, r));
        b.lineWidth = u * 0.03;
        b.strokeStyle = "#ff9a3a";
        b.stroke();
      });
    },
    edge(b, f) {
      const u = f.cell;
      row(f, 0.36, 0.72, (x, y, w, h, i) => {
        const q = u * 0.03;
        const cut = (k: number) => rnd(i * 13 + k) * u * 0.1;
        const shape = (d: number) => {
          b.beginPath();
          b.moveTo(x + q + cut(1), y + q + cut(2) - d);
          b.lineTo(x + w - q - cut(3), y + q + cut(4) - d);
          b.lineTo(x + w - q - cut(5) * 0.4, y + h - q - cut(6) * 0.4 - d);
          b.lineTo(x + q + cut(7) * 0.4, y + h - q - cut(8) * 0.4 - d);
          b.closePath();
        };
        shape(0);
        b.fillStyle = "#170d10";
        b.fill();
        shape(u * 0.05);
        const g = b.createLinearGradient(x, y, x + w * 0.5, y + h);
        g.addColorStop(0, mix("#8a7274", "#6d585c", rnd(i)));
        g.addColorStop(1, "#33262b");
        b.fillStyle = g;
        b.fill();
      });
      // The glow of the moat creeps over the rim into the field.
      for (const [wide, alpha] of [[1.5, 0.07], [0.9, 0.09], [0.45, 0.12]]) {
        b.strokeStyle = `rgb(255 90 20 / ${alpha})`;
        b.lineWidth = wide * u;
        b.strokeRect(f.x, f.y, f.w, f.h);
      }
    },
    air(c, f, now) {
      const u = f.cell;
      const pulse = now ? (Math.sin(now / 1100) + 1) / 2 : 0.5;
      c.strokeStyle = `rgb(255 170 60 / ${0.1 + pulse * 0.16})`;
      c.lineWidth = u * 0.55;
      c.strokeRect(f.x - u * 0.66, f.y - u * 0.66, f.w + u * 1.32, f.h + u * 1.32);
      if (now) drift(c, f, now, 20, 9000, 0.12, -0.8, (x, y, i, t) => dot(c, x + Math.sin(t * 20 + i) * u * 0.12, y, u * (0.025 + rnd(i) * 0.03), `rgb(255 ${170 + Math.floor(rnd(i * 3) * 70)} 70 / ${Math.sin(t * Math.PI)})`));
    },
  },

  // Zen Garden: a bamboo rail in a bed of moss, with stones and fallen maple leaves.
  raked: {
    dusk: "#2f3350",
    stone: { side: "#5a5c60", rim: "#85878a", top: "#aeb0ac", light: "#dcdcd2", block: ["#c0c1ba", "#8f918f"], plants: ["#6f8f42", "#93ab55", "#53743a"] },
    light: ["rgb(255 232 180 / 0.28)", "rgb(90 70 130 / 0.18)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#4c6b35");
      around(f, 0.13, 0.7, (x, y, i) => dot(b, x + jitter(i, u * 0.4), y + jitter(i * 3, u * 0.7), u * (0.08 + rnd(i * 5) * 0.1), pick(["#5f8240", "#7a9c4a", "#8fb056", "#4a6f3a"], i * 7)));
      around(f, 0.07, 0.7, (x, y, i) => dot(b, x + jitter(i * 11, u * 0.3), y + jitter(i * 13, u * 0.7), u * 0.025, pick(["#a9c86a", "#c5dc86", "#3f5f30"], i * 7)));
      around(f, 1.35, 0.66, (x, y, i) => {
        const [cx, cy] = [x + jitter(i * 13, u * 0.6), y + jitter(i * 17, u * 0.12)];
        if (i % 3 !== 1) {
          stone(b, cx, cy, u * (0.22 + rnd(i) * 0.12), pick(["#9a9c9a", "#83878c", "#b0aca0"], i * 3), i, this.dusk);
          for (let k = 0; k < 7; k += 1) dot(b, cx + jitter(i + k, u * 0.3), cy + u * 0.12 + jitter(i * 3 + k, u * 0.16), u * 0.04, "#7a9c4a");
        } else rosette(b, cx, cy, u * 0.36, "#5f8f48", this.dusk, 11, 0.14, i);
      });
      around(f, 0.9, 0.66, (x, y, i) => mapleLeaf(b, x + jitter(i * 19, u * 0.7), y + jitter(i * 23, u * 0.34), u * (0.11 + rnd(i) * 0.04), rnd(i * 5) * TAU, pick(["#d8402c", "#e8762c", "#c42f3a"], i * 7), this.dusk));
    },
    edge(b, f) {
      const u = f.cell;
      inset(b, f, this.dusk, 0.22, 0.24);
      band(b, f, 0.26, "#4a4a22", 0.1);
      row(f, 0.24, 1.3, (x, y, w, h, i) => {
        const flat = w > h;
        const g = flat ? b.createLinearGradient(0, y, 0, y + h) : b.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, "#d9d98a");
        g.addColorStop(0.35, mix("#b9bd62", "#a8b058", rnd(i)));
        g.addColorStop(1, "#6f7434");
        b.beginPath();
        b.roundRect(x, y, w, h, u * 0.08);
        b.fillStyle = g;
        b.fill();
        // The knot between two canes.
        b.fillStyle = "#7c7f3a";
        b.fillRect(x - (flat ? u * 0.03 : 0), y - (flat ? 0 : u * 0.03), flat ? u * 0.06 : w, flat ? h : u * 0.06);
        b.fillStyle = "rgb(255 255 220 / 0.6)";
        b.fillRect(x + (flat ? u * 0.04 : 0), y + (flat ? 0 : u * 0.04), flat ? u * 0.025 : w, flat ? h : u * 0.025);
        if (i % 3) return;
        // Bound with dark cord.
        b.fillStyle = "#3a2a28";
        for (const k of [0.46, 0.52, 0.58]) b.fillRect(x + (flat ? w * k : -u * 0.02), y + (flat ? -u * 0.02 : h * k), flat ? u * 0.045 : w + u * 0.04, flat ? h + u * 0.04 : u * 0.045);
      });
    },
    air(c, f, now) {
      const u = f.cell;
      canopy(c, f, now, 0.13);
      if (now) drift(c, f, now, 4, 26000, 0.5, 0.9, (x, y, i, t) => mapleLeaf(c, x + Math.sin(t * 16 + i) * u * 0.4, y, u * 0.12, t * 9 + i, pick(["#d8402c", "#e8762c"], i), "#2f3350"));
    },
  },

  // Toadstool Grove: mossy logs, ferns and the big mushrooms.
  toadstools: {
    dusk: "#0c2a38",
    stone: { side: "#3c4a42", rim: "#66776a", top: "#90a08a", light: "#c8d6b0", block: ["#a3b298", "#72836f"], plants: ["#4f8a38", "#7fb04a", "#2f6a3a"] },
    light: ["rgb(230 255 140 / 0.26)", "rgb(10 30 80 / 0.34)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#24402a");
      around(f, 0.42, 0.66, (x, y, i) => {
        // Fern fronds: a rib with leaflets on both sides.
        const a = rnd(i * 3) * TAU;
        const long = u * (0.45 + rnd(i * 5) * 0.25);
        const [cx, cy] = [x + jitter(i * 7, u * 0.3), y + jitter(i * 9, u * 0.4)];
        const tone = pick(["#3f7a38", "#5c9a42", "#2f6a44", "#79b04c"], i * 11);
        for (let k = 1; k < 8; k += 1) {
          const [px, py] = [cx + Math.cos(a) * long * (k / 8), cy + Math.sin(a) * long * (k / 8)];
          for (const s of [-1, 1]) leaf(b, px, py, long * 0.3 * (1.1 - k / 9), u * 0.032, a + s * 1.05, k % 2 ? tone : mix(tone, "#d8f07a", 0.2));
        }
      });
      around(f, 1.12, 0.66, (x, y, i) => {
        const [cx, cy] = [x + jitter(i * 13, u * 0.4), y + jitter(i * 17, u * 0.1)];
        if (i % 4 === 3) {
          // Glowing little ones.
          for (let k = 0; k < 4; k += 1) {
            const [gx, gy] = [cx + jitter(i * 3 + k, u * 0.5), cy + jitter(i * 5 + k, u * 0.34)];
            const g = b.createRadialGradient(gx, gy, 0, gx, gy, u * 0.26);
            g.addColorStop(0, "rgb(140 255 220 / 0.55)");
            g.addColorStop(1, "rgb(140 255 220 / 0)");
            b.fillStyle = g;
            b.fillRect(gx - u * 0.3, gy - u * 0.3, u * 0.6, u * 0.6);
            ball(b, gx, gy, u * 0.075, "#9af5dc", this.dusk, 0.8);
          }
          return;
        }
        mushroom(b, cx, cy, u * (0.2 + rnd(i) * 0.14), pick(["#d8322a", "#e2572c", "#b8283f"], i * 3), this.dusk, i);
        mushroom(b, cx + jitter(i * 7, u * 0.2) + u * 0.27, cy + jitter(i * 11, u * 0.3), u * 0.11, "#e8653a", this.dusk, i * 2);
      });
    },
    edge(b, f) {
      const u = f.cell;
      inset(b, f, this.dusk, 0.34, 0.3);
      band(b, f, 0.3, "#1f1a18", 0.14);
      row(f, 0.28, 2.3, (x, y, w, h, i) => {
        const flat = w > h;
        const q = u * 0.02;
        const g = flat ? b.createLinearGradient(0, y, 0, y + h) : b.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, "#a5835c");
        g.addColorStop(0.45, mix("#7d5c3e", "#6a4c34", rnd(i)));
        g.addColorStop(1, "#3c2a22");
        b.beginPath();
        b.roundRect(x + q, y + q, w - 2 * q, h - 2 * q, u * 0.1);
        b.fillStyle = g;
        b.fill();
        b.strokeStyle = "rgb(40 24 18 / 0.5)";
        b.lineWidth = Math.max(0.6, u * 0.022);
        b.beginPath();
        for (let k = 0; k < 5; k += 1) {
          const [a, c] = [0.08 + rnd(i * 7 + k) * 0.6, 0.2 + k * 0.15];
          b.moveTo(flat ? x + w * a : x + w * c, flat ? y + h * c : y + h * a);
          b.lineTo(flat ? x + w * (a + 0.24) : x + w * c, flat ? y + h * c : y + h * (a + 0.24));
        }
        b.stroke();
        // Moss on some logs, tree rings where they end.
        const [ex, ey] = [x + (flat ? u * 0.05 : w / 2), y + (flat ? h / 2 : u * 0.05)];
        dot(b, ex, ey, u * 0.13, "#d8b98a");
        for (const r of [0.095, 0.055]) {
          b.beginPath();
          b.arc(ex, ey, u * r, 0, TAU);
          b.strokeStyle = "#a07c52";
          b.lineWidth = u * 0.018;
          b.stroke();
        }
        if (rnd(i * 5) > 0.4) for (let k = 0; k < 14; k += 1) dot(b, x + (flat ? w * (0.3 + rnd(i + k) * 0.5) : rnd(i * 3 + k) * w), y + (flat ? rnd(i * 3 + k) * h : h * (0.3 + rnd(i + k) * 0.5)), u * (0.04 + rnd(k) * 0.03), pick(["#6f9a42", "#8fba50", "#4f7f3a"], i + k * 7));
      });
    },
    air(c, f, now) {
      const u = f.cell;
      // Shafts of light through the crowns, and spores in them.
      const shift = now ? Math.sin(now / 5000) * u * 0.6 : 0;
      for (const [at, wide, alpha] of [[0.1, 1.4, 0.1], [0.36, 2.3, 0.08], [0.68, 1.1, 0.09]]) {
        const x = f.x + at * f.w + shift;
        c.beginPath();
        c.moveTo(x, f.y - u);
        c.lineTo(x + wide * u, f.y - u);
        c.lineTo(x + wide * u * 1.7 + f.h * 0.42, f.y + f.h + u);
        c.lineTo(x + f.h * 0.42 - wide * u * 0.3, f.y + f.h + u);
        c.closePath();
        c.fillStyle = `rgb(240 255 170 / ${alpha})`;
        c.fill();
      }
      if (now) drift(c, f, now, 16, 20000, 0.2, -0.5, (x, y, i, t) => dot(c, x, y + Math.sin(t * 14 + i) * u * 0.2, u * 0.045, `rgb(200 255 190 / ${0.75 * Math.sin(t * Math.PI)})`));
    },
  },

  // Autumn Orchard: leaf heaps, pumpkins and apples along a plank fence.
  leaves: {
    dusk: "#4a1f3c",
    stone: { side: "#6a4a42", rim: "#9a7566", top: "#c8a088", light: "#f3d6b0", block: ["#d8b295", "#a07a68"], plants: ["#c9702a", "#e0a03a", "#a8412a"] },
    light: ["rgb(255 214 110 / 0.34)", "rgb(120 30 90 / 0.24)"],
    bed(b, f) {
      const u = f.cell;
      flood(b, f, "#6b3a1e");
      around(f, 0.13, 0.66, (x, y, i) => mapleLeaf(b, x + jitter(i, u * 0.4), y + jitter(i * 3, u * 0.7), u * (0.17 + rnd(i * 5) * 0.08), rnd(i * 7) * TAU, mix(pick(FALL, i * 9), this.dusk, 0.12 + rnd(i * 11) * 0.22), this.dusk));
      around(f, 0.36, 0.66, (x, y, i) => mapleLeaf(b, x + jitter(i * 13, u * 0.4), y + jitter(i * 17, u * 0.6), u * (0.17 + rnd(i * 5) * 0.06), rnd(i * 19) * TAU, pick(FALL, i * 23), this.dusk));
      around(f, 1.7, 0.62, (x, y, i) => {
        const [cx, cy] = [x + jitter(i * 13, u * 0.6), y + jitter(i * 17, u * 0.08)];
        if (i % 2) return pumpkin(b, cx, cy, u * (0.25 + rnd(i) * 0.08), i, this.dusk);
        for (const [dx, dy] of [[-0.16, 0.02], [0.1, -0.07], [0.06, 0.17]]) {
          ball(b, cx + dx * u, cy + dy * u, u * 0.12, pick(["#d8302c", "#e2512f", "#b9c23a"], i + dx * 100), this.dusk, 0.4);
          dot(b, cx + dx * u, cy + dy * u, u * 0.02, "#4a2a1c");
        }
      });
    },
    edge(b, f) {
      const u = f.cell;
      inset(b, f, this.dusk, 0.28);
      band(b, f, 0.27, "#4a2618", 0.1);
      row(f, 0.25, 1.15, (x, y, w, h, i) => {
        const flat = w > h;
        const q = u * 0.022;
        const g = flat ? b.createLinearGradient(0, y, 0, y + h) : b.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, mix("#d08a54", "#bd7443", rnd(i)));
        g.addColorStop(1, mix("#8a4a2a", "#74401f", rnd(i * 3)));
        b.beginPath();
        b.roundRect(x + q, y + q, w - 2 * q, h - 2 * q, u * 0.04);
        b.fillStyle = g;
        b.fill();
        for (const k of [0, 1]) dot(b, x + (flat ? (k ? w - u * 0.09 : u * 0.09) : w / 2), y + (flat ? h / 2 : k ? h - u * 0.09 : u * 0.09), u * 0.03, "#3c1f18");
      });
      // Leaves blown against the fence.
      around(f, 1.25, 0.06, (x, y, i) => mapleLeaf(b, x + jitter(i * 3, u * 0.8), y + jitter(i * 5, u * 0.3), u * 0.15, rnd(i * 7) * TAU, pick(FALL, i * 9), this.dusk));
    },
    air(c, f, now) {
      const u = f.cell;
      canopy(c, f, now, 0.13);
      if (now) drift(c, f, now, 7, 17000, 0.6, 0.9, (x, y, i, t) => mapleLeaf(c, x + Math.sin(t * 14 + i) * u * 0.5, y, u * 0.14, t * 11 + i, pick(FALL, i * 3), "#4a1f3c"));
    },
  },
};

function sparkle(c: Ctx, x: number, y: number, r: number, color: string) {
  c.beginPath();
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * TAU;
    const far = k % 2 ? r * 0.22 : r;
    c.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

const clipTo = (c: Ctx, f: Field) => {
  c.beginPath();
  c.roundRect(f.x - f.cell, f.y - f.cell, f.w + 2 * f.cell, f.h + 2 * f.cell, f.cell * 0.7);
  c.clip();
};

/** Everything outside the field; painted before the ground. */
export function paintBed(b: Ctx, kind: string, f: Field) {
  b.save();
  clipTo(b, f);
  FRAMES[kind].bed(b, f);
  b.restore();
}

/** The edge and the light, painted over the finished ground. */
export function paintEdge(b: Ctx, kind: string, f: Field) {
  const u = f.cell;
  const frame = FRAMES[kind];
  b.save();
  clipTo(b, f);
  frame.edge(b, f);
  const light = b.createRadialGradient(f.x, f.y, 0, f.x, f.y, Math.hypot(f.w, f.h) * 1.06);
  light.addColorStop(0, frame.light[0]);
  light.addColorStop(0.45, withAlpha(frame.light[0], 0.04));
  light.addColorStop(1, frame.light[1]);
  b.fillStyle = light;
  b.fillRect(f.x - u, f.y - u, f.w + 2 * u, f.h + 2 * u);
  b.restore();
}

export function paintFrameAir(c: Ctx, kind: string, f: Field, now: number) {
  c.save();
  clipTo(c, f);
  FRAMES[kind].air(c, f, now);
  c.restore();
}
