import { mix, withAlpha } from "./engine";
import { artFrom, details, eachFace, edgesOf, type Medium } from "./stacker-medium";
import { box, lay, pen, rnd, shapeOf, star, tile, toneAt, trace, type Ctx, type Points, type Shape, type Technique } from "./stacker-pens";
import type { Side, Solid } from "./stacker-worlds";

/** Carved wood: slabs cut from real timber and stained in the block's color, scenery as a stained relief on boards. */

const DARK = "#2a1208";
const LIGHT = "#fff0cf";
const TAU = Math.PI * 2;

const SIZE = 256;
/** Smooth noise that repeats after `nx` by `ny` cells. */
function smooth(x: number, y: number, nx: number, ny: number, salt: number) {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - x0, y - y0];
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const at = (i: number, j: number) => rnd((((i % nx) + nx) % nx) + (((j % ny) + ny) % ny) * 57, salt);
  const top = at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u;
  return top * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v;
}

/** Long grain running along x: year rings cut lengthwise, fine fibres and pores. */
const grain = tile(SIZE / 2, (g) => {
  const image = g.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const [u, v] = [x / SIZE, y / SIZE];
      const bend = smooth(u * 3, v * 4, 3, 4, 1) * 2.4 + smooth(u * 6, v * 10, 6, 10, 2) * 0.5;
      // Rings are soft on one side and end in a sharp dark line on the other.
      const ringed = (v * 11 + bend) % 1;
      const late = ringed ** 4;
      const fibre = smooth(u * 10, v * 128, 10, 128, 3) - 0.5;
      const tone = 0.3 - late * 0.75 + fibre * 0.5 + (smooth(u * 2, v * 3, 2, 3, 4) - 0.5) * 0.5;
      const i = (y * SIZE + x) * 4;
      const dark = tone < 0;
      [image.data[i], image.data[i + 1], image.data[i + 2]] = dark ? [44, 18, 6] : [255, 236, 200];
      image.data[i + 3] = Math.min(255, Math.abs(tone) * (dark ? 190 : 105));
    }
  }
  g.putImageData(image, 0, 0);
  g.lineCap = "round";
  for (let i = 0; i < 260; i += 1) {
    g.strokeStyle = withAlpha(DARK, 0.25 + rnd(i, 5) * 0.35);
    g.lineWidth = 0.35;
    const [x, y, len] = [rnd(i, 6) * 120, rnd(i, 7) * 128, 1.5 + rnd(i, 8) * 5];
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + len, y);
    g.stroke();
  }
});

/** Shallow scoops left by a round chisel, each dark on the near side and light on the far one. */
const scoops = tile(150, (g, wrapped) => {
  for (let i = 0; i < 130; i += 1) {
    const [rx, ry, turn] = [6 + rnd(i, 11) * 5, 2.6 + rnd(i, 12) * 1.6, (rnd(i, 13) - 0.5) * 0.35];
    wrapped(((i % 10) + rnd(i, 14) * 0.7) * 15, (Math.floor(i / 10) + rnd(i, 15) * 0.6) * 11.5, 14, (x, y) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      const hollow = g.createLinearGradient(0, -ry, 0, ry);
      hollow.addColorStop(0, withAlpha(DARK, 0.36));
      hollow.addColorStop(0.4, withAlpha(DARK, 0.06));
      hollow.addColorStop(0.6, withAlpha(LIGHT, 0.06));
      hollow.addColorStop(1, withAlpha(LIGHT, 0.38));
      g.fillStyle = hollow;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, TAU);
      g.fill();
      g.restore();
    });
  }
});

/** Stain lets some of the timber's own color through. */
const stain = (color: string) => mix(color, "#a0622c", 0.2);

const width = (s: Shape) => Math.min(s.x1 - s.x0, s.y1 - s.y0);

/** Inlays are let into the wood: a dark cut on the lit side, a light lip on the other. Lines are cut as grooves. */
const technique: Technique = {
  fill: (c, s, color, alpha) => {
    const kept = c.globalAlpha;
    const small = width(s);
    c.globalAlpha = kept * alpha;
    if (small > 1.6 && alpha > 0.25) {
      const d = Math.min(0.9, small * 0.12);
      c.fillStyle = withAlpha(DARK, 0.75);
      trace(c, s, -d, -d);
      c.fill();
      c.fillStyle = withAlpha(LIGHT, 0.6);
      trace(c, s, d, d);
      c.fill();
    }
    c.fillStyle = mix(color, "#a0622c", 0.12);
    trace(c, s);
    c.fill();
    if (small > 5) {
      c.save();
      c.clip();
      lay(c, grain, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, 0.9, Math.round(s.x1 - s.x0), 0, 0.8);
      c.restore();
    }
    c.globalAlpha = kept;
  },
  stroke: (c, s, color, alpha, line) => {
    const kept = c.globalAlpha;
    c.globalAlpha = kept * Math.min(1, alpha * 1.3);
    c.lineCap = "round";
    c.lineWidth = Math.max(0.8, line * 0.8);
    c.strokeStyle = withAlpha(LIGHT, 0.5);
    trace(c, s, 0.4, 0.6);
    c.stroke();
    c.strokeStyle = withAlpha(DARK, 0.6);
    trace(c, s, -0.3, -0.4);
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth *= 0.7;
    trace(c, s);
    c.stroke();
    c.globalAlpha = kept;
  },
};

/** Growth rings on a sawn end, round a heart that lies somewhere below the slab. */
function endGrain(g: Ctx, w: number, h: number, seed: number) {
  const [cx, cy] = [w * (0.3 + rnd(seed, 21) * 0.4), h + 10 + rnd(seed, 22) * 14];
  const far = Math.hypot(Math.max(cx, w - cx), cy) + 4;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  for (let r = 6, i = 0; r < far; r += 1.5 + rnd(seed + i, 23) * 1.5, i += 1) {
    g.strokeStyle = withAlpha(DARK, 0.26 + rnd(seed + i, 24) * 0.34);
    g.lineWidth = 0.45 + rnd(seed + i, 25) * 0.6;
    g.beginPath();
    g.ellipse(cx, cy, r * 1.25, r, 0, Math.PI, TAU);
    g.stroke();
    if (i % 3 === 0) {
      g.strokeStyle = withAlpha(LIGHT, 0.22);
      g.beginPath();
      g.ellipse(cx, cy, r * 1.25 + 0.8, r + 0.7, 0, Math.PI, TAU);
      g.stroke();
    }
  }
  // Drying cracks run from the heart outwards.
  for (let i = 0; i < 3; i += 1) {
    const a = Math.PI * (1.15 + rnd(seed + i, 26) * 0.7);
    const from = 12 + rnd(seed + i, 27) * 14;
    g.strokeStyle = withAlpha(DARK, 0.6);
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * from * 1.25, cy + Math.sin(a) * from);
    g.lineTo(cx + Math.cos(a + 0.03) * (from + 13) * 1.25, cy + Math.sin(a + 0.03) * (from + 13));
    g.stroke();
  }
  g.restore();
}

/** A chamfer along the four sides of a face: `near` is the light on its upper side, `low` the shade below. */
function bevel(g: Ctx, w: number, h: number, size: number, upper: string, lower: string, left: string, right: string) {
  const strip = (color: string, pts: Points) => {
    g.fillStyle = color;
    trace(g, shapeOf(pts));
    g.fill();
  };
  strip(upper, [0, 0, w, 0, w - size, size, size, size]);
  strip(lower, [0, h, w, h, w - size, h - size, size, h - size]);
  strip(left, [0, 0, size, size, size, h - size, 0, h]);
  strip(right, [w, 0, w - size, size, w - size, h - size, w, h]);
}

function face(g: Ctx, side: Side, w: number, h: number, color: string, seed: number) {
  const body = stain(color);
  g.fillStyle = side === "top" ? mix(body, LIGHT, 0.16) : side === "front" ? mix(body, DARK, 0.1) : mix(body, DARK, 0.42);
  g.fillRect(0, 0, w, h);
  if (side === "right") {
    lay(g, grain, 0, 0, w, h, 0.5, seed, 0, 0.35);
    endGrain(g, w, h, seed);
  } else {
    lay(g, grain, 0, 0, w, h, side === "top" ? 1 : 0.8, seed, 0, 1, 1.7);
    lay(g, scoops, 0, 0, w, h, side === "top" ? 1 : 0.62, seed, 0, side === "top" ? 0.62 : 0.75);
  }
}

function shapeEdges(g: Ctx, side: Side, w: number, h: number, size: number) {
  const s = Math.min(size, w / 3, h / 3);
  if (side === "top") bevel(g, w, h, s, withAlpha(DARK, 0.1), withAlpha(LIGHT, 0.72), withAlpha(DARK, 0.06), withAlpha(LIGHT, 0.5));
  else if (side === "front") bevel(g, w, h, s, withAlpha(LIGHT, 0.5), withAlpha(DARK, 0.62), withAlpha(LIGHT, 0.34), withAlpha(DARK, 0.18));
  else bevel(g, w, h, s, withAlpha(LIGHT, 0.24), withAlpha(DARK, 0.7), withAlpha(LIGHT, 0.2), withAlpha(DARK, 0.34));
}

/** Everything around the shape throws its shadow inward from far off the picture, so only the soft rim lands on it. */
function rim(g: Ctx, s: Shape, dx: number, dy: number, blur: number, color: string) {
  const k = g.getTransform().a;
  const far = 4000;
  g.save();
  g.shadowColor = color;
  g.shadowBlur = blur * k;
  g.shadowOffsetX = (far + dx) * k;
  g.shadowOffsetY = dy * k;
  g.fillStyle = "#000";
  g.beginPath();
  g.rect(s.x0 - 60 - far, s.y0 - 60, s.x1 - s.x0 + 120, s.y1 - s.y0 + 120);
  for (const { pts } of s.lines) {
    for (let i = 0; i < pts.length; i += 2) g[i ? "lineTo" : "moveTo"](pts[i] - far, pts[i + 1]);
    g.closePath();
  }
  g.fill("evenodd");
  g.restore();
}

/** A piece sawn out of a board, stained, its edge rounded over, lying on the picture. */
function relief(g: Ctx, s: Shape, color: string, deep: number) {
  const k = g.getTransform().a;
  g.save();
  g.shadowColor = withAlpha("#0d0402", 0.6);
  g.shadowBlur = deep * 1.6 * k;
  g.shadowOffsetX = deep * 0.55 * k;
  g.shadowOffsetY = deep * 0.95 * k;
  g.fillStyle = stain(color);
  trace(g, s);
  g.fill();
  g.restore();
  g.save();
  trace(g, s);
  g.clip();
  const seed = Math.round((s.x1 - s.x0) * 3 + s.y0);
  lay(g, grain, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, 1.25, seed, (rnd(seed, 31) - 0.5) * 0.3, 0.95, 1.5);
  if (width(s) > 18) lay(g, scoops, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, 1, seed, 0, 0.4);
  rim(g, s, -deep * 0.5, -deep * 0.7, deep * 1.1, withAlpha(DARK, 0.75));
  rim(g, s, deep * 0.45, deep * 0.6, deep * 0.8, withAlpha(LIGHT, 0.75));
  g.restore();
}

const wood: Medium = {
  name: "wood",
  ink: () => "#fff3da",
  technique,
  // Boards side by side, each stained in the sky's color at its height.
  sky: (g, w, h, stops) => {
    const board = Math.max(56, h / 10);
    for (let y = 0, i = 0; y < h; y += board, i += 1) {
      const tone = toneAt(stops, Math.min(1, (y + board / 2) / h));
      g.fillStyle = mix(mix(tone, "#8a5426", 0.08), i % 2 ? DARK : LIGHT, 0.04 + rnd(i, 41) * 0.05);
      g.fillRect(0, y, w, board);
      lay(g, grain, 0, y, w, board, 1.9, i * 7 + 2, 0, 1, 2.2);
      const round = g.createLinearGradient(0, y, 0, y + board);
      round.addColorStop(0, withAlpha(LIGHT, 0.3));
      round.addColorStop(0.05, withAlpha(LIGHT, 0.08));
      round.addColorStop(0.5, withAlpha(DARK, 0));
      round.addColorStop(0.94, withAlpha(DARK, 0.2));
      round.addColorStop(1, withAlpha(DARK, 0.75));
      g.fillStyle = round;
      g.fillRect(0, y, w, board);
      g.fillStyle = withAlpha("#0d0402", 0.7);
      g.fillRect(0, y - 0.8, w, 1.3);
    }
    const dim = g.createRadialGradient(w / 2, h * 0.42, h * 0.25, w / 2, h * 0.45, h * 0.8);
    dim.addColorStop(0, withAlpha("#160702", 0));
    dim.addColorStop(1, withAlpha("#160702", 0.42));
    g.fillStyle = dim;
    g.fillRect(0, 0, w, h);
  },
  kit: (g) => ({
    g,
    piece: (color, outlines, soft) => {
      const s = shapeOf(...outlines);
      relief(g, s, color, Math.min(soft ? 2.4 : 5, Math.max(0.6, width(s) * 0.09)));
    },
    flat: (color, outlines) => technique.fill(g, shapeOf(...outlines), color, 1),
    line: (color, line, pts) => {
      const k = g.getTransform().a;
      const s: Shape = { ...shapeOf(pts), lines: [{ pts, closed: false }] };
      g.lineCap = "round";
      g.lineJoin = "round";
      g.save();
      g.shadowColor = withAlpha("#0d0402", 0.6);
      g.shadowBlur = 2.5 * k;
      g.shadowOffsetY = 1.4 * k;
      g.strokeStyle = mix(stain(color), DARK, 0.35);
      g.lineWidth = line;
      trace(g, s);
      g.stroke();
      g.restore();
      g.strokeStyle = stain(color);
      g.lineWidth = line * 0.72;
      trace(g, s, -line * 0.08, -line * 0.12);
      g.stroke();
      g.strokeStyle = withAlpha(LIGHT, 0.6);
      g.lineWidth = line * 0.24;
      trace(g, s, -line * 0.18, -line * 0.22);
      g.stroke();
    },
  }),
  own: {
    // Little stars of pale maple, inlaid.
    star: (g, p) => technique.fill(g, shapeOf(star(0, 0, p.s === 2 ? 5.4 : 2.7, p.s === 2 ? 5 : 4, 0.42)), "#f6dfae", 1),
  },
  slab: (g, b) => {
    const seed = b.level * 7;
    eachFace(g, b, (side, w, h) => {
      face(g, side, w, h, b.color, seed + side.length);
      details(g, b, technique, side, w, h);
      if (b.motif) lay(g, grain, 0, 0, w, h, 0.8, seed, 0, 0.45);
      shapeEdges(g, side, w, h, side === "top" ? 2.2 : 1.9);
    });
    g.strokeStyle = withAlpha("#160702", 0.8);
    g.lineWidth = 0.9;
    trace(g, shapeOf(edgesOf(b).outer));
    g.stroke();
    if (b.top && b.crown) b.crown(pen(g, technique), b);
  },
  // A carved post: a moulded cap, then fluted panels.
  base: (g, b: Solid, color) => {
    eachFace(g, b, (side, w, h) => {
      if (side === "top") {
        face(g, side, w, h, color, 3);
        return shapeEdges(g, side, w, h, 2.2);
      }
      const body = mix(stain(color), DARK, side === "front" ? 0.12 : 0.44);
      g.fillStyle = body;
      g.fillRect(0, 0, w, h);
      // The grain of a post runs upright.
      lay(g, grain, 0, 0, w, h, 1.1, side.length, Math.PI / 2, 1, 2);
      const shade = (y: number, tall: number, stops: Points) => {
        const f = g.createLinearGradient(0, y, 0, y + tall);
        for (let i = 0; i < stops.length; i += 2) f.addColorStop(stops[i], stops[i + 1] < 0 ? withAlpha(DARK, -stops[i + 1]) : withAlpha(LIGHT, stops[i + 1]));
        g.fillStyle = f;
        g.fillRect(0, y, w, tall);
      };
      shade(0, 15, [0, 0.5, 0.14, 0.05, 0.85, -0.25, 1, -0.7]);
      shade(15, 9, [0, -0.5, 0.5, 0.3, 1, -0.45]);
      shade(24, 5, [0, 0.35, 0.5, 0, 1, -0.6]);
      for (let y = 38; y < h; y += 150) {
        const panel = box(9, y, w - 18, 138);
        rim(g, shapeOf(box(0, y - 9, w, 156)), 0, 0, 1, withAlpha(DARK, 0.2));
        g.save();
        trace(g, shapeOf(panel));
        g.clip();
        g.fillStyle = withAlpha(DARK, 0.3);
        g.fillRect(9, y, w - 18, 138);
        for (let x = 14; x < w - 16; x += 12) {
          const flute = g.createLinearGradient(x, 0, x + 10, 0);
          flute.addColorStop(0, withAlpha("#0d0402", 0.7));
          flute.addColorStop(0.45, withAlpha(DARK, 0.15));
          flute.addColorStop(0.85, withAlpha(LIGHT, side === "front" ? 0.5 : 0.26));
          flute.addColorStop(1, withAlpha(DARK, 0.1));
          g.fillStyle = flute;
          g.beginPath();
          g.roundRect(x, y + 7, 10, 124, 5);
          g.fill();
        }
        g.restore();
        g.lineWidth = 1.2;
        g.strokeStyle = withAlpha(DARK, 0.7);
        g.strokeRect(9, y, w - 18, 138);
        g.strokeStyle = withAlpha(LIGHT, 0.32);
        g.strokeRect(10, y + 1.2, w - 18, 138);
      }
      g.fillStyle = withAlpha(DARK, 0.16);
      if (side === "right") g.fillRect(0, 0, w, h);
      bevel(g, w, h, 1.6, withAlpha(LIGHT, 0.4), withAlpha(DARK, 0), withAlpha(LIGHT, 0.35), withAlpha(DARK, 0.3));
    });
  },
};

export const woodArt = artFrom(wood);
