import { mix, withAlpha } from "./engine";
import { artFrom, details, eachFace, edgesOf, type Medium } from "./stacker-medium";
import { pen, ring, rnd, shapeOf, star, toneAt, trace, type Ctx, type Points, type Shape, type Technique } from "./stacker-pens";
import { BRIGHT, RIBBON, ribbonY } from "./stacker-scenery";
import type { Side } from "./stacker-worlds";

/** Toon Ink: a drawn cartoon. Three flat tones per color, hard shadow shapes, and brush lines that swell and thin out. */

const INK = "#17111f";
const TAU = Math.PI * 2;

/** The shadow tone leans towards violet, the light one towards warm yellow. */
const shadow = (color: string, k = 0.36) => mix(color, "#2b1652", k);
const light = (color: string, k = 0.45) => mix(color, "#fffbe0", k);

/**
 * One stroke of the brush along the points. It is heavy where the shape turns away from the light, thin where it faces
 * it, and open lines taper off at both ends.
 */
function brush(g: Ctx, pts: Points, closed: boolean, color: string, width: number) {
  const list: [number, number][] = [];
  const n = pts.length / 2;
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const [x0, y0, x1, y1] = [pts[i * 2], pts[i * 2 + 1], pts[((i + 1) % n) * 2], pts[((i + 1) % n) * 2 + 1]];
    const steps = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 9));
    for (let k = 0; k < steps; k += 1) list.push([x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps]);
  }
  if (!closed) list.push([pts[n * 2 - 2], pts[n * 2 - 1]]);
  let area = 0;
  for (let i = 0; i < list.length; i += 1) {
    const [a, b] = [list[i], list[(i + 1) % list.length]];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const turn = area > 0 ? 1 : -1;
  g.fillStyle = color;
  const m = list.length;
  for (let i = 0; i < (closed ? m : m - 1); i += 1) {
    const [a, b] = [list[i], list[(i + 1) % m]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [((b[1] - a[1]) / len) * turn, (-(b[0] - a[0]) / len) * turn];
    const thick = (k: number) => {
      // Thick open lines are things (a stick, a ring), not strokes: they keep their width to the end.
      const away = closed ? 0.62 + 0.6 * Math.max(0, nx * 0.55 + ny * 0.83) : width > 4 ? 1 : Math.min(1, 0.3 + Math.min(k, m - 1 - k) * 0.4);
      return (width * away * (0.88 + 0.24 * Math.sin(k * 0.9 + m))) / 2;
    };
    const [p, q] = [thick(i), thick(i + 1)];
    g.beginPath();
    g.moveTo(a[0] + nx * p, a[1] + ny * p);
    g.lineTo(b[0] + nx * q, b[1] + ny * q);
    g.lineTo(b[0] - nx * q, b[1] - ny * q);
    g.lineTo(a[0] - nx * p, a[1] - ny * p);
    g.fill();
    g.beginPath();
    g.arc(b[0], b[1], q, 0, TAU);
    g.fill();
  }
}

const width = (s: Shape) => Math.min(s.x1 - s.x0, s.y1 - s.y0);

/** Base tone, a hard shadow away from the light, a bright line along the lit rim, then ink. */
function cel(g: Ctx, s: Shape, color: string, line: number, deep = Math.min(20, width(s) * 0.2)) {
  g.fillStyle = shadow(color);
  trace(g, s);
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = color;
  trace(g, s, -deep, -deep * 1.1);
  g.fill();
  // Things as wide as the whole field have no one lit rim.
  if (deep > 2 && s.x1 - s.x0 < 300) {
    g.strokeStyle = light(color, 0.75);
    g.lineWidth = Math.min(4.5, deep * 0.38);
    g.lineCap = "round";
    // Cut into a long and a short dash, as a brush would set them.
    const round = (s.x1 - s.x0 + s.y1 - s.y0) * 1.4;
    g.setLineDash([round * 0.17, round * 0.035, round * 0.04, round * 0.75]);
    g.lineDashOffset = -round * 0.52;
    trace(g, s, deep * 0.52, deep * 0.56);
    g.stroke();
    g.setLineDash([]);
  }
  g.restore();
  if (line) for (const { pts } of s.lines) brush(g, pts, true, INK, line);
}

const technique: Technique = {
  fill: (c, s, color, alpha) => {
    const small = width(s);
    const kept = c.globalAlpha;
    c.globalAlpha = kept * Math.min(1, alpha * 1.25);
    c.fillStyle = color;
    trace(c, s);
    c.fill();
    // Tiny parts stay plain color: ink around every speck would only make a dark mess.
    if (small > 4.5 && alpha > 0.5) for (const { pts } of s.lines) brush(c, pts, true, INK, small > 9 ? 1.5 : 1);
    c.globalAlpha = kept;
  },
  stroke: (c, s, color, alpha, line) => {
    const kept = c.globalAlpha;
    c.globalAlpha = kept * Math.min(1, alpha * 1.6);
    for (const { pts, closed } of s.lines) {
      if (line > 2.4) brush(c, pts, closed, INK, line + 2);
      brush(c, pts, closed, color, Math.max(1.1, line * 1.15));
    }
    c.globalAlpha = kept;
  },
};

/** Flat light on a face: a hard shadow shape in one corner and a glint in the other. */
function face(g: Ctx, side: Side, w: number, h: number, color: string, seed: number) {
  const base = side === "top" ? light(color, 0.26) : side === "front" ? color : shadow(color, 0.42);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const cut = 0.3 + rnd(seed, 1) * 0.3;
  if (side === "front") {
    // The slab rolls under: a shadow that runs along the foot and climbs at the far end.
    g.fillStyle = shadow(color, 0.24);
    trace(g, shapeOf([0, h * 0.72, w * cut, h * 0.72, w * (cut + 0.12), h * 0.5, w, h * 0.42, w, h, 0, h]));
    g.fill();
  } else if (side === "right") {
    g.fillStyle = shadow(color, 0.6);
    trace(g, shapeOf([0, h * 0.62, w * cut, h * 0.62, w * (cut + 0.1), h * 0.38, w, h * 0.3, w, h, 0, h]));
    g.fill();
  }
}

function glints(g: Ctx, side: Side, w: number, h: number, color: string) {
  g.fillStyle = withAlpha(light(color, 0.86), side === "right" ? 0.4 : 0.92);
  if (side === "top") {
    // Two slanting bars of reflected sky in the far corner.
    const s = Math.min(w, h);
    for (const [at, thick] of [[0.16, 0.1], [0.32, 0.035]]) {
      trace(g, shapeOf([6, s * at + s * thick, s * at + s * thick, 6, s * at + s * thick * 2, 6, 6, s * at + s * thick * 2]));
      g.fill();
    }
    return;
  }
  const y = 2;
  if (w < 14) return;
  g.beginPath();
  g.roundRect(4, y, w * 0.42, 1.7, 0.85);
  g.roundRect(4 + w * 0.42 + 3, y, Math.min(5, w * 0.1), 1.7, 0.85);
  g.fill();
}

const toon: Medium = {
  name: "toon",
  ink: (scenery) => (BRIGHT.has(scenery) ? INK : "#fffbe6"),
  technique,
  // Broad flat bands with a drawn edge, and printed dots that lead from one into the next.
  sky: (g, w, h, stops) => {
    const bands = 5;
    g.fillStyle = toneAt(stops, 0.04);
    g.fillRect(0, 0, w, h);
    for (let i = 1; i <= bands; i += 1) {
      const y = (i / (bands + 1)) * h;
      const pts: Points = [-20, h + 20];
      for (let x = -20; x <= w + 20; x += 12) pts.push(x, y + Math.sin(x / (52 + i * 9) + i * 2.3) * 9 + Math.sin(x / 23 + i) * 2.5);
      pts.push(w + 20, h + 20);
      const color = toneAt(stops, i / bands);
      g.fillStyle = color;
      for (let row = 0; row < 5; row += 1) {
        const r = 2.7 - row * 0.5;
        for (let x = row % 2 ? 0 : 6; x < w + 12; x += 12) {
          g.beginPath();
          g.arc(x, y + Math.sin(x / (52 + i * 9) + i * 2.3) * 9 + Math.sin(x / 23 + i) * 2.5 - 5 - row * 6.5, r, 0, TAU);
          g.fill();
        }
      }
      trace(g, shapeOf(pts));
      g.fill();
    }
  },
  kit: (g) => ({
    g,
    piece: (color, outlines, soft) => {
      const s = shapeOf(...outlines);
      cel(g, s, color, soft ? 1.6 : Math.min(4.4, 1.6 + width(s) * 0.045), soft ? 2.5 : undefined);
    },
    flat: (color, outlines) => {
      const s = shapeOf(...outlines);
      g.fillStyle = color;
      trace(g, s);
      g.fill();
      if (width(s) > 4) for (const { pts } of s.lines) brush(g, pts, true, INK, width(s) > 12 ? 1.8 : 1.1);
    },
    line: (color, line, pts) => {
      if (line > 2.4) brush(g, pts, false, INK, line + 4);
      brush(g, pts, false, color, line * 1.15);
    },
  }),
  own: {
    star: (g, p) => {
      if (p.s !== 2) return cel(g, shapeOf(ring(0, 0, 1.5)), "#fffbe6", 0);
      cel(g, shapeOf(star(0, 0, 6, 4, 0.3)), "#ffe98a", 1.3, 0);
    },
    disc: (g, p) => {
      g.fillStyle = withAlpha(p.color, 0.32);
      trace(g, shapeOf(ring(0, 0, p.s * 1.24)));
      g.fill();
      // A sun has no shadow side: a deeper yellow takes its place.
      const s = shapeOf(ring(0, 0, p.s));
      g.fillStyle = "#ffb545";
      trace(g, s);
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = "#ffe07a";
      trace(g, s, -p.s * 0.14, -p.s * 0.16);
      g.fill();
      g.fillStyle = "#fffbe0";
      trace(g, shapeOf(ring(-p.s * 0.42, -p.s * 0.48, p.s * 0.26, p.s * 0.13, -0.85), ring(-p.s * 0.68, -p.s * 0.12, p.s * 0.07)));
      g.fill();
      g.restore();
      brush(g, s.lines[0].pts, true, INK, 3.6);
    },
    // A band of light in three flat tones with a scalloped foot.
    ribbon: (g, p) => {
      const layer = (up: number, down: number, color: string) => {
        const top: Points = [];
        const low: Points = [];
        for (let i = -4; i <= 68; i += 1) {
          const x = (i / 64) * RIBBON;
          top.push(x, ribbonY(x, p.seed) - up - (((i % 2) + 2) % 2) * 5);
          low.unshift(ribbonY(x, p.seed) + down + (((i % 4) + 4) % 4 < 2 ? 5 : 0));
          low.unshift(x);
        }
        g.fillStyle = color;
        trace(g, shapeOf([...top, ...low]));
        g.fill();
        return low;
      };
      layer(44, 0, withAlpha(p.color, 0.28));
      layer(26, 4, withAlpha(p.color, 0.6));
      const foot = layer(8, 8, light(p.color, 0.25));
      brush(g, foot, false, INK, 2.2);
    },
  },
  slab: (g, b) => {
    eachFace(g, b, (side, w, h) => {
      face(g, side, w, h, b.color, b.level * 3 + side.length);
      details(g, b, technique, side, w, h);
      if (b.motif && side === "right") {
        g.fillStyle = withAlpha("#2b1652", 0.34);
        g.fillRect(0, 0, w, h);
      }
      glints(g, side, w, h, b.color);
    });
    const { outer, inner } = edgesOf(b);
    for (const line of inner) brush(g, line, false, INK, 2);
    brush(g, outer, true, INK, 2.9);
    if (b.top && b.crown) b.crown(pen(g, technique), b);
  },
  // Drawn blocks of stone under a jutting slab.
  base: (g, b, color) => {
    const stone = mix(color, "#8a80a8", 0.16);
    eachFace(g, b, (side, w, h) => {
      face(g, side, w, h, stone, 2);
      if (side === "top") return;
      const base = side === "front" ? stone : shadow(stone, 0.42);
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      g.fillStyle = shadow(base, 0.34);
      g.fillRect(0, 15, w, 7);
      for (let y = 15, row = 0; y < h; y += 42, row += 1) {
        const cuts = row % 2 ? [0, 0.34, 0.8, 1] : [0, 0.58, 1];
        for (let i = 0; i + 1 < cuts.length; i += 1) {
          const [x, wide] = [cuts[i] * w, (cuts[i + 1] - cuts[i]) * w];
          g.fillStyle = shadow(base, 0.22);
          trace(g, shapeOf([x + wide, y, x + wide, y + 42, x, y + 42, x + 4, y + 34, x + wide - 8, y + 33, x + wide - 7, y + 4]));
          g.fill();
          g.fillStyle = withAlpha(light(base, 0.6), 0.75);
          g.fillRect(x + 5, y + (row ? 5 : 10), wide * 0.4, 2);
          if (i) brush(g, [x, y, x, y + 42], false, INK, 1.7);
        }
        brush(g, [0, y, w, y], false, INK, row ? 2 : 2.6);
      }
    });
    const { outer, inner } = edgesOf(b);
    for (const line of inner) brush(g, line, false, INK, 2.4);
    brush(g, outer, true, INK, 3);
  },
};

export const toonArt = artFrom(toon);
