import { mix, withAlpha } from "./engine";
import { artFrom, corners, details, eachFace, type Medium } from "./stacker-medium";
import { box, ISO, lay, pen, ring, rnd, shapeOf, tile, toneAt, trace, type Ctx, type Points, type Shape, type Technique } from "./stacker-pens";
import { acacias, BRIGHT, CANDY, cloudCircles, houses, RIBBON, ridgeHeight, type Kit } from "./stacker-scenery";
import type { Side } from "./stacker-worlds";

/** Bauhaus poster: a few flat inks on poster paper, circles, bars and triangles, and one bold shadow. */

const PAPER = "#f0e6d0";
const INK = "#1b1a1f";
const TAU = Math.PI * 2;

/** Print on rough paper: the ink skips the paper's low spots and lies a little unevenly. */
const print = tile(180, (g) => {
  for (let i = 0; i < 9000; i += 1) {
    g.fillStyle = i % 3 ? withAlpha(PAPER, 0.1 + rnd(i, 1) * 0.26) : withAlpha(INK, 0.06 + rnd(i, 2) * 0.12);
    const d = 0.4 + rnd(i, 3) * 0.5;
    g.fillRect(rnd(i, 4) * 179, rnd(i, 5) * 179, d, d);
  }
  for (let i = 0; i < 90; i += 1) {
    g.fillStyle = withAlpha(PAPER, 0.5);
    g.beginPath();
    g.arc(2 + rnd(i, 6) * 176, 2 + rnd(i, 7) * 176, 0.3 + rnd(i, 8) * 0.55, 0, TAU);
    g.fill();
  }
});

/** The inks are printed on cream paper, which warms every color a little. */
const ink = (color: string) => mix(color, PAPER, 0.06);
const shade = (color: string, k = 0.5) => mix(color, INK, k);

const fill = (g: Ctx, color: string, ...outlines: Points[]) => {
  g.fillStyle = color;
  trace(g, shapeOf(...outlines));
  g.fill();
};

const technique: Technique = {
  fill: (c, s, color, alpha) => {
    c.fillStyle = withAlpha(ink(color), alpha > 0.45 ? alpha : alpha * 1.3);
    trace(c, s);
    c.fill();
  },
  stroke: (c, s, color, alpha, width) => {
    c.strokeStyle = withAlpha(ink(color), Math.min(1, alpha * 1.5));
    c.lineWidth = Math.max(1.1, width);
    c.lineCap = "butt";
    c.lineJoin = "miter";
    trace(c, s);
    c.stroke();
  },
};

/** Cuts a shape in two along an upright line: ink in the light, a darker ink in the shade. */
function halved(g: Ctx, s: Shape, color: string, at = 0.5, dark = 0.26) {
  g.fillStyle = ink(color);
  trace(g, s);
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = shade(ink(color), dark);
  g.fillRect(s.x0 + (s.x1 - s.x0) * at, s.y0, s.x1 - s.x0, s.y1 - s.y0);
  g.restore();
}

const printed = (g: Ctx, s: Shape) => {
  g.save();
  trace(g, s);
  g.clip();
  lay(g, print, s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0, 1, Math.round(s.x1), 0, 0.9);
  g.restore();
};

const kit = (g: Ctx): Kit => ({
  g,
  piece: (color, outlines, soft) => {
    const s = shapeOf(...outlines);
    if (soft) fill(g, ink(color), ...outlines);
    else halved(g, s, color);
    printed(g, s);
  },
  flat: (color, outlines) => fill(g, ink(color), ...outlines),
  line: (color, width, pts) => {
    g.strokeStyle = ink(color);
    g.lineWidth = width;
    g.lineJoin = "miter";
    trace(g, { ...shapeOf(pts), lines: [{ pts, closed: false }] });
    g.stroke();
  },
});

const poster: Medium = {
  name: "poster",
  ink: (scenery) => (BRIGHT.has(scenery) ? INK : PAPER),
  technique,
  sky: (g, w, h, stops, scenery) => {
    const at = (k: number) => ink(toneAt(stops, k));
    fill(g, at(0.12), box(0, 0, w, h));
    // The sky's colors as one great disc behind the tower, a slanting field, and a quarter circle in the corner.
    const r = Math.min(w, h) * 0.44;
    const [cx, cy] = [w * 0.5, h * 0.36];
    const plain = scenery === "default";
    fill(g, at(0.4), [0, h * 0.62, w, h * 0.3, w, h, 0, h]);
    fill(g, at(0.72), [0, h * 0.86, w, h * 0.54, w, h, 0, h]);
    fill(g, at(1), [0, h * 1.06, w, h * 0.76, w, h, 0, h]);
    const disc = plain ? "#c9493f" : mix(at(0.55), BRIGHT.has(scenery) ? PAPER : at(1), 0.5);
    // Where the scenery brings its own sun, a quarter circle in the corner takes the disc's place.
    if (scenery === "sunset" || scenery === "savanna") {
      fill(g, at(0.3), ring(0, 0, w * 0.62));
      fill(g, at(0.12), ring(0, 0, w * 0.44));
      fill(g, disc, ring(0, 0, w * 0.26));
    } else fill(g, disc, ring(cx, cy, r));
    if (plain) {
      fill(g, "#e0a63a", ring(0, 0, w * 0.3));
      fill(g, at(0.12), ring(0, 0, w * 0.2));
      fill(g, ink("#2f6f8f"), box(w * 0.9, 0, w * 0.1, h * 0.36));
      for (let i = 0; i < 5; i += 1) fill(g, PAPER, box(w * 0.06, h * (0.72 + i * 0.022), w * 0.16, h * 0.009));
    }
    // The tower throws a long flat shadow over the sheet.
    const u = Math.min(w / 440, h / 560);
    const [sx, sy] = [w / 2, h * 0.44];
    const reach = Math.max(w, h);
    g.fillStyle = withAlpha(INK, BRIGHT.has(scenery) ? 0.2 : 0.38);
    trace(g, shapeOf([sx, sy, sx + 87 * u, sy, sx + 87 * u + reach, sy + reach * 0.75, sx + 87 * u + reach, h + reach, sx, h + reach]));
    g.fill();
    lay(g, print, 0, 0, w, h, 1.1, 3);
  },
  kit,
  own: {
    // Three half circles standing on one straight line.
    cloud: (g, p) => {
      const base = 13 * p.s;
      const domes = [[1, 0.8], [2, 0.64], [0, 1]].map(([n]) => cloudCircles(p.s)[n]);
      const outline = (x: number, r: number): Points => ring(x, base, r, r, 0, Math.PI, TAU);
      for (const [n, [x, , r]] of domes.entries()) {
        const s = shapeOf(outline(x, r * 1.22));
        halved(g, s, n === 2 ? p.color : shade(p.color, 0.12), 0.5, 0.2);
        printed(g, s);
      }
      fill(g, shade(ink(p.color), 0.62), box(-42 * p.s, base, 88 * p.s, 3.4 * p.s));
    },
    disc: (g, p) => {
      fill(g, ink(p.color), ring(0, 0, p.s));
      fill(g, mix(ink(p.color), "#d8502e", 0.72), ring(0, 0, p.s, p.s, 0, 0, Math.PI));
      for (const k of [0.16, 0.36, 0.56, 0.76]) fill(g, ink(p.color), box(-p.s, p.s * k, p.s * 2, p.s * 0.075));
      printed(g, shapeOf(ring(0, 0, p.s)));
    },
    // Peaks as plain triangles, one side lit and one in shade.
    ridge: (g, p) => {
      const foot = p.area[3] + 10;
      for (let x = -20, n = 0; x < p.w + 80; x += 80, n += 2) {
        const top = -ridgeHeight(n, p.s, p.seed);
        const half = 62 + rnd(n, p.seed) * 26;
        const drop = (foot - top) * (half / 70);
        fill(g, mix(ink(p.color), PAPER, 0.16), [x, top, x, foot, x - drop, foot]);
        fill(g, shade(ink(p.color), 0.35), [x, top, x + drop, foot, x, foot]);
      }
      printed(g, shapeOf(box(p.area[0], p.area[1], p.w + 10, foot - p.area[1])));
    },
    // Rows of half circles, one behind the other.
    sea: (g, p) => {
      const rows = 5;
      for (let row = 0; row < rows; row += 1) {
        const [r, y] = [9 + row * 5, (row / rows) ** 1.25 * p.s];
        const color = ink(["#63acd4", "#f0e6d0", "#3d83b1", "#2c6e9e", "#1d4f78"][row]);
        fill(g, color, box(-6, y + r, p.w + 12, p.s + 40));
        for (let x = -r + (row % 2) * r; x < p.w + r; x += r * 2) fill(g, color, ring(x + r, y + r + 0.5, r, r, 0, Math.PI, TAU));
      }
      printed(g, shapeOf(box(-4, 0, p.w + 8, p.s + 4)));
    },
    dash: (g) => fill(g, PAPER, box(0, 0, 20, 2.6)),
    skyline: (g, p) => {
      for (const [i, h] of houses(p.w).entries()) {
        const wall = i % 2 ? "#2d2658" : "#40356f";
        fill(g, wall, box(h.x, -h.h, h.w + 4, h.h + 8));
        fill(g, shade(wall, 0.45), box(h.x + h.w * 0.72, -h.h, h.w * 0.28 + 4, h.h + 8));
        if (i % 3 === 1) fill(g, ["#c9493f", "#e0a63a"][i % 2], ring(h.x + h.w / 2, -h.h, h.w * 0.36, h.w * 0.36, 0, Math.PI, TAU));
        for (const [x, y] of h.lit) fill(g, "#f4c95d", box(h.x + x, -h.h + y, 6, 8.5));
      }
      printed(g, shapeOf(box(-6, -256, p.w + 12, 260)));
    },
    // The curtain as a row of straight stripes under one even wave.
    ribbon: (g, p) => {
      for (let x = 0, i = 0; x < RIBBON; x += RIBBON / 58, i += 1) {
        const k = (x / RIBBON) * TAU;
        const y = Math.sin(k + p.seed * 1.7) * 22 + Math.sin(k * 3 + p.seed) * 6;
        fill(g, i % 2 ? shade(ink(p.color), 0.42) : ink(p.color), box(x, y - 26, RIBBON / 58 - 3, i % 2 ? 26 : 42));
      }
    },
    planet: (g, p) => {
      const turn = -0.35;
      const band = (from: number, to: number) => kit(g).line("#f4d9ff", 6, ring(0, 0, 70, 15, turn, from, to));
      band(Math.PI, TAU);
      fill(g, "#efaf62", ring(0, 0, p.s));
      fill(g, "#a8483f", ring(0, 0, p.s, p.s, turn, 0, Math.PI));
      fill(g, INK, ring(0, 0, p.s, p.s, turn, -0.35 * Math.PI, 0.35 * Math.PI));
      printed(g, shapeOf(ring(0, 0, p.s)));
      band(0, Math.PI);
    },
    savanna: (g, p) => {
      for (const t of acacias(p.w)) {
        fill(g, INK, [t.x - 2, 4, t.x + 4, 4, t.x + 4, -t.h, t.x - 2, -t.h]);
        fill(g, INK, [t.x - 2, -t.h * 0.45, t.x - 18, -t.h, t.x - 13, -t.h, t.x + 1, -t.h * 0.55]);
        halved(g, shapeOf(ring(t.x + 1, -t.h, t.crown, t.crown * 0.62, 0, Math.PI, TAU)), "#6d7a35", 0.5, 0.45);
      }
      fill(g, ink(p.color), box(-6, 0, p.w + 12, 90));
      for (let i = 0; i < 3; i += 1) fill(g, "#c9793a", box(-6, 8 + i * 9, p.w + 12, 2.4));
      printed(g, shapeOf(box(-4, 0, p.w + 8, 50)));
    },
    bird: (g, p) => {
      const lift = 3 + p.seed * 1.8;
      fill(g, INK, [-10, -lift, 0, 2.5, 0, -2]);
      fill(g, INK, [10, -lift, 0, 2.5, 0, -2]);
    },
    lolly: (g, p) => {
      fill(g, INK, box(1, 4, 4, 170));
      fill(g, PAPER, box(-3, 4, 4, 170));
      for (let k = 3; k >= 0; k -= 1) {
        const color = ink(CANDY[(p.seed + k) % 4]);
        fill(g, color, ring(0, 0, 9 + k * 6.6));
        fill(g, shade(color, 0.3), ring(0, 0, 9 + k * 6.6, 9 + k * 6.6, 0, -Math.PI / 2, Math.PI / 2));
      }
      printed(g, shapeOf(ring(0, 0, 29)));
    },
    star: (g, p) => (p.s === 2 ? fill(g, PAPER, [0, -5, 1.4, -1.4, 5, 0, 1.4, 1.4, 0, 5, -1.4, 1.4, -5, 0, -1.4, -1.4]) : fill(g, p.seed ? PAPER : "#e9b949", ring(0, 0, 1.5))),
    drop: (g, p) => kit(g).line(p.color, 1.8, [0, 0, -5, 14]),
  },
  slab: (g, b) => {
    const plate = (side: Side) => (side === "top" ? mix(b.color, PAPER, 0.3) : side === "front" ? ink(b.color) : shade(ink(b.color), 0.62));
    eachFace(g, b, (side, w, h) => {
      g.fillStyle = plate(side);
      g.fillRect(-0.2, -0.2, w + 0.4, h + 0.4);
      details(g, b, technique, side, w, h);
      if (side === "right" && b.motif) {
        // The shaded side stays in shade whatever is printed on it.
        g.fillStyle = withAlpha(INK, 0.46);
        g.fillRect(0, 0, w, h);
      }
      lay(g, print, 0, 0, w, h, 0.8, b.level + side.length);
    });
    // Between the inks the paper shows as a fine even line; along the front edge it is what the eye lines up with.
    const k = corners(b);
    g.strokeStyle = PAPER;
    g.lineJoin = "miter";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(...k.left);
    g.lineTo(...k.front);
    g.lineTo(...k.right);
    g.stroke();
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(...k.front);
    g.lineTo(...k.lowFront);
    g.stroke();
    // Slabs of one color part along a line of ink.
    g.strokeStyle = INK;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(...k.lowLeft);
    g.lineTo(...k.lowFront);
    g.lineTo(...k.lowRight);
    g.stroke();
    if (b.top && b.crown) b.crown(pen(g, technique), b);
  },
  base: (g, b, color) => {
    const body = ink(color);
    const accent = mix(body, PAPER, 0.62);
    eachFace(g, b, (side, w, h) => {
      const dark = side === "right" ? 0.62 : 0;
      fill(g, side === "top" ? mix(body, PAPER, 0.25) : shade(body, dark), box(0, 0, w, h));
      if (side === "top") return;
      // Stripes, a disc and a quarter circle: the column is a poster of its own.
      fill(g, shade(accent, dark), box(0, 22, w, 9), box(0, 37, w, 5), box(0, 47, w, 2.5));
      fill(g, shade("#c9493f", dark * 0.8), ring(w / 2, 110, 34));
      fill(g, shade("#e0a63a", dark * 0.8), ring(w / 2, 110, 34, 34, 0, Math.PI / 2, Math.PI * 1.5));
      fill(g, shade(accent, dark), [0, 260, w, 160, w, 260], box(0, 270, w, 8));
      fill(g, shade("#2f6f8f", dark * 0.8), [0, 290, ...ring(0, 290, w * 0.9, w * 0.9, 0, 0, Math.PI / 2)]);
      lay(g, print, 0, 0, w, h, 0.9, 5);
    });
    g.strokeStyle = PAPER;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-100 * ISO, 0);
    g.lineTo(0, 50);
    g.lineTo(100 * ISO, 0);
    g.stroke();
  },
};

export const posterArt = artFrom(poster);
