import { mix, withAlpha } from "./engine";
import { artFrom, details, eachFace, edgesOf, type Medium } from "./stacker-medium";
import { lay, pen, ring, rnd, shapeOf, tile, trace, type Ctx, type Points, type Shape, type Technique } from "./stacker-pens";
import { BRIGHT } from "./stacker-scenery";
import type { Side, Solid } from "./stacker-worlds";

/** Hand-drawn: colored pencil and graphite on drawing paper, with sketched double edges and hatching for the shade. */

const PAPER = "#f7f0e0";
const GRAPHITE = "#2c2838";
const TAU = Math.PI * 2;

/** Bare paper between the strokes of a colored pencil, and where the paper's tooth took no color. */
const gaps = tile(200, (g, wrapped) => {
  g.lineCap = "round";
  for (let i = 0; i < 620; i += 1) {
    const [len, bend] = [30 + rnd(i, 1) * 70, (rnd(i, 2) - 0.5) * 5];
    wrapped(rnd(i, 3) * 200, rnd(i, 4) * 200, 105, (x, y) => {
      g.strokeStyle = withAlpha(PAPER, 0.16 + rnd(i, 5) * 0.4);
      g.lineWidth = 0.35 + rnd(i, 6) * 0.75;
      g.beginPath();
      g.moveTo(x - len / 2, y);
      g.quadraticCurveTo(x, y + bend, x + len / 2, y + (rnd(i, 7) - 0.5) * 4);
      g.stroke();
    });
  }
  for (let i = 0; i < 5200; i += 1) {
    g.fillStyle = withAlpha(PAPER, 0.2 + rnd(i, 8) * 0.45);
    g.fillRect(rnd(i, 9) * 199, rnd(i, 10) * 199, 0.5 + rnd(i, 11) * 0.7, 0.5);
  }
});

/** Shade: parallel strokes of a sharp, dark pencil. */
const hatch = tile(120, (g, wrapped) => {
  g.lineCap = "round";
  for (let row = 0; row < 40; row += 1) {
    for (let i = 0; i < 3; i += 1) {
      const id = row * 7 + i;
      const len = 34 + rnd(id, 12) * 14;
      wrapped(i * 40 + rnd(row, 13) * 40, row * 3 + (rnd(id, 14) - 0.5) * 1.1, 60, (x, y) => {
        g.strokeStyle = withAlpha(GRAPHITE, 0.3 + rnd(id, 15) * 0.32);
        g.lineWidth = 0.55 + rnd(id, 16) * 0.35;
        g.beginPath();
        g.moveTo(x - len / 2, y);
        g.quadraticCurveTo(x, y - 0.8, x + len / 2, y + 0.4);
        g.stroke();
      });
    }
  }
});

/** A line drawn by hand: one firm stroke that keeps to the edge and a lighter one that strays. */
function sketch(g: Ctx, pts: Points, closed: boolean, color: string, width: number, seed: number, stray = 0.7) {
  const n = pts.length / 2;
  const at = (i: number): [number, number] => [pts[(i % n) * 2], pts[(i % n) * 2 + 1]];
  g.strokeStyle = color;
  g.lineCap = "round";
  const kept = g.globalAlpha;
  for (const pass of stray ? [0, 1] : [0]) {
    const loose = pass ? stray : 0.16;
    g.globalAlpha = kept * (pass ? 0.5 : 0.95);
    g.lineWidth = width * (pass ? 0.7 : 1);
    g.beginPath();
    const shift = (i: number, salt: number) => (rnd(seed + i * 3 + pass * 50, salt) - 0.5) * 2 * loose;
    for (let i = 0; i < (closed ? n : n - 1); i += 1) {
      const [x0, y0] = at(i);
      const [x1, y1] = at(i + 1);
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      // Long strokes run a little past the corner.
      const over = len > 12 ? (pass ? 1.8 : 0.5) / len : 0;
      const [dx, dy] = [(x1 - x0) * over, (y1 - y0) * over];
      if (!i || over) g.moveTo(x0 - dx + shift(i, 1), y0 - dy + shift(i, 2));
      const bow = len > 12 ? loose * 1.4 : 0;
      g.quadraticCurveTo((x0 + x1) / 2 + bow * (rnd(seed + i, 3) - 0.5), (y0 + y1) / 2 + bow * (rnd(seed + i, 4) - 0.5), x1 + dx + shift(i + 1, 1), y1 + dy + shift(i + 1, 2));
    }
    g.stroke();
  }
  g.globalAlpha = kept;
}

const size = (s: Shape) => Math.min(s.x1 - s.x0, s.y1 - s.y0);

/** Everything inside the shape that a copy moved up and to the left leaves free: its shaded side. */
function shadeSide(g: Ctx, s: Shape, d: number, paint: () => void) {
  g.save();
  trace(g, s);
  g.clip();
  g.beginPath();
  g.rect(s.x0 - 400, s.y0 - 400, s.x1 - s.x0 + 800, s.y1 - s.y0 + 800);
  for (const { pts } of s.lines) {
    for (let i = 0; i < pts.length; i += 2) g[i ? "lineTo" : "moveTo"](pts[i] - d, pts[i + 1] - d * 1.15);
    g.closePath();
  }
  g.clip("evenodd");
  paint();
  g.restore();
}

/** Small things: pressed-down color with a thin outline. */
const technique: Technique = {
  fill: (c, s, color, alpha) => {
    const small = size(s);
    const kept = c.globalAlpha;
    c.fillStyle = withAlpha(color, Math.min(1, alpha * 1.05));
    trace(c, s);
    c.fill();
    if (small < 5 || alpha < 0.3) return;
    c.globalAlpha = kept * alpha;
    for (const { pts } of s.lines) sketch(c, pts, true, mix(color, GRAPHITE, 0.72), 0.65, pts.length, 0);
    c.globalAlpha = kept;
  },
  stroke: (c, s, color, alpha, width) => {
    const kept = c.globalAlpha;
    c.globalAlpha = kept * Math.min(1, alpha * 1.25);
    for (const { pts, closed } of s.lines) sketch(c, pts, closed, color, Math.min(2.6, Math.max(0.6, width * 0.8)), pts.length, width > 1.5 ? 0.8 : 0);
    c.globalAlpha = kept;
  },
};

/** Lays color on the paper and hatches it by how much light the face gets. */
function face(g: Ctx, side: Side, w: number, h: number, color: string, seed: number) {
  g.fillStyle = side === "top" ? mix(color, PAPER, 0.3) : side === "front" ? mix(color, GRAPHITE, 0.04) : mix(color, GRAPHITE, 0.3);
  g.fillRect(0, 0, w, h);
  if (side === "top") {
    lay(g, gaps, 0, 0, w, h, 0.8, seed, 0.35, 0.9);
    // The pencil leans in along the two far edges.
    lay(g, hatch, 0, 0, w, h, 0.9, seed, -0.5, 0.16);
  } else if (side === "front") {
    lay(g, gaps, 0, 0, w, h, 0.75, seed, -0.95, 0.75);
    lay(g, hatch, 0, 0, w, h, 0.95, seed, -0.95, 0.42);
  } else {
    lay(g, gaps, 0, 0, w, h, 0.75, seed, -0.8, 0.4);
    lay(g, hatch, 0, 0, w, h, 0.8, seed, -0.85, 0.85);
    lay(g, hatch, 0, 0, w, h, 0.95, seed + 1, 0.7, 0.6);
  }
}

function edges(g: Ctx, b: Solid, seed: number) {
  const { outer, inner } = edgesOf(b);
  sketch(g, outer, true, GRAPHITE, 1.25, seed, 0.75);
  for (const [i, line] of inner.entries()) sketch(g, line, false, GRAPHITE, i < 2 ? 1.05 : 0.9, seed + i * 9, 0.6);
}

const pencil: Medium = {
  name: "pencil",
  ink: (scenery) => (BRIGHT.has(scenery) ? GRAPHITE : "#fffaf0"),
  technique,
  sky: (g, w, h, stops, scenery) => {
    const bright = BRIGHT.has(scenery);
    const fade = g.createLinearGradient(0, 0, 0, h);
    for (const [at, color] of stops) fade.addColorStop(at, mix(color, PAPER, bright ? 0.16 : 0.1));
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    lay(g, hatch, 0, 0, w, h, 2.1, 3, -0.62, bright ? 0.1 : 0.4);
    lay(g, gaps, 0, 0, w, h, 1.5, 1, -0.55, bright ? 0.85 : 0.42);
    lay(g, gaps, 0, 0, w, h, 2.3, 2, -0.75, bright ? 0.6 : 0.26);
    // Along the sides the strokes end before the sheet does.
    g.strokeStyle = PAPER;
    g.lineCap = "round";
    const rim = (x: number, y: number, dx: number, dy: number, i: number) => {
      const len = 2 + rnd(i, 21) * 5 + Math.sin(i / 9) * 1.5;
      g.lineWidth = 4 + rnd(i, 22) * 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + dx * len + dy * 3, y + dy * len - dx * 3);
      g.stroke();
    };
    for (let y = 0, i = 0; y < h; y += 3.2, i += 1) {
      rim(0, y, 1, 0, i);
      rim(w, y, -1, 0, i + 900);
    }
  },
  kit: (g) => ({
    g,
    piece: (color, outlines, soft) => {
      const s = shapeOf(...outlines);
      const small = size(s);
      const seed = Math.round(s.x1 - s.x0);
      const light = mix(color, PAPER, 0.12);
      g.save();
      trace(g, s);
      g.clip();
      g.fillStyle = light;
      g.fillRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
      if (small > 8) lay(g, gaps, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, 1.1, seed, -0.7, 0.8);
      g.restore();
      if (small > 8) {
        shadeSide(g, s, Math.min(20, small * 0.2), () => {
          g.fillStyle = withAlpha(mix(color, "#3a3f78", 0.45), 0.35);
          g.fillRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
          lay(g, hatch, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, 1.25, seed, -0.75, 0.75);
        });
        shadeSide(g, s, Math.min(9, small * 0.09), () => lay(g, hatch, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, 1.1, seed + 3, 0.6, 0.6));
      }
      if (!soft) for (const { pts } of s.lines) sketch(g, pts, true, mix(color, GRAPHITE, 0.8), 1.3, seed, small > 12 ? 0.9 : 0);
    },
    flat: (color, outlines) => {
      const s = shapeOf(...outlines);
      trace(g, s);
      g.fillStyle = color;
      g.fill();
      if (size(s) > 12) {
        g.save();
        g.clip();
        lay(g, gaps, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, 1, 4, -0.7, 0.75);
        g.restore();
        for (const { pts } of s.lines) sketch(g, pts, true, mix(color, GRAPHITE, 0.6), 0.9, 5, 0.6);
      }
    },
    line: (color, width, pts) => {
      if (width > 4) {
        g.strokeStyle = mix(color, GRAPHITE, 0.75);
        g.lineCap = "round";
        g.lineWidth = width + 1.8;
        trace(g, { ...shapeOf(), lines: [{ pts, closed: false }] });
        g.stroke();
      }
      sketch(g, pts, false, color, width, 7, width > 3 ? 0.5 : 0.7);
    },
  }),
  own: {
    // A low sun: bare paper in the middle, warm rings of color closing in from the edge.
    disc: (g, p) => {
      g.fillStyle = mix(p.color, "#fffdf4", 0.35);
      trace(g, shapeOf(ring(0, 0, p.s)));
      g.fill();
      for (let i = 0; i < 9; i += 1) {
        const r = p.s * (1 - (i * i) / 130);
        g.globalAlpha = 0.75 - i * 0.075;
        sketch(g, ring(0, 0, r), true, i % 3 ? "#eda04c" : "#d97a34", 1.5 - i * 0.07, i * 7, 1.3);
      }
      g.globalAlpha = 1;
    },
    // Left bare: the white of the paper is the brightest thing on it.
    star: (g, p) => {
      const r = p.s === 2 ? 5 : 2.6;
      for (let i = 0; i < (p.s === 2 ? 4 : 3); i += 1) {
        const a = (i / (p.s === 2 ? 4 : 3)) * Math.PI + p.seed * 0.5;
        sketch(g, [-Math.cos(a) * r, -Math.sin(a) * r, Math.cos(a) * r, Math.sin(a) * r], false, PAPER, 1, i, 0);
      }
    },
    // A curtain of upright strokes, pressed hard below and lifted off above.
    ribbon: (g, p) => {
      g.lineCap = "round";
      for (let x = -8, i = 0; x < p.area[2] + 8; x += 1.7, i += 1) {
        const k = (x / p.area[2]) * TAU;
        const y = Math.sin(k + p.seed * 1.7) * 22 + Math.sin(k * 3 + p.seed) * 6 + 14;
        const len = 34 + rnd(i, 31) * 26;
        for (const [from, to, alpha] of [[0, 0.45, 0.62], [0.35, 0.75, 0.36], [0.65, 1, 0.18]]) {
          g.strokeStyle = withAlpha(i % 5 ? p.color : PAPER, alpha * (0.6 + rnd(i, 32) * 0.4));
          g.lineWidth = 0.7 + rnd(i, 33) * 0.8;
          g.beginPath();
          g.moveTo(x + from * 5, y - len * from + rnd(i, 34) * 5);
          g.lineTo(x + to * 5, y - len * to);
          g.stroke();
        }
      }
    },
  },
  slab: (g, b) => {
    const seed = b.level * 5;
    // A breath of bare paper around the slab keeps its edge clear on any background.
    g.strokeStyle = PAPER;
    g.lineWidth = 3;
    trace(g, shapeOf(edgesOf(b).outer));
    g.stroke();
    eachFace(g, b, (side, w, h) => {
      face(g, side, w, h, b.color, seed + side.length);
      details(g, b, technique, side, w, h);
      if (b.motif) lay(g, gaps, 0, 0, w, h, 0.75, seed + 2, -0.9, 0.4);
      if (b.motif && side === "right") lay(g, hatch, 0, 0, w, h, 0.8, seed, -0.85, 0.65);
    });
    edges(g, b, seed);
    if (b.top && b.crown) b.crown(pen(g, technique), b);
  },
  base: (g, b, color) => {
    eachFace(g, b, (side, w, h) => {
      face(g, side, w, h, color, 40 + side.length);
      if (side === "top") return;
      // A plinth of big stones under a cap.
      const line = mix(color, GRAPHITE, 0.85);
      lay(g, hatch, 0, 13, w, 7, 0.8, 3, 0.1, 0.9);
      sketch(g, [0, 12, w, 12], false, line, 1.1, 3);
      for (let y = 20, row = 0; y < h; y += 40, row += 1) {
        sketch(g, [0, y, w, y], false, line, 0.9, row);
        for (const k of row % 2 ? [0.3, 0.78] : [0.52]) sketch(g, [w * k, y + 1, w * k, y + 39], false, line, 0.8, row * 3);
        lay(g, hatch, 0, y + 33, w, 7, 0.8, row, 0.15, 0.55);
      }
    });
    edges(g, b, 77);
  },
};

export const pencilArt = artFrom(pencil);
