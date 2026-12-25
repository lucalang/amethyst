import { mix, withAlpha } from "./engine";
import { artFrom, corners, details, eachFace, type Medium, type StyledSlab } from "./stacker-medium";
import { ISO, rnd, shapeOf, trace, type Ctx, type Shape, type Technique } from "./stacker-pens";
import { acacias, BRIGHT, CANDY, cloudCircles, houses, RIBBON, ribbonY, ridgeHeight, type Kit } from "./stacker-scenery";
import type { Side, Solid } from "./stacker-worlds";

/**
 * Voxel: everything is built of small cubes that share the tower's light. It comes from above and the left, so tops
 * are brightest, left sides keep the color and right sides lie in shade; cubes darken where others crowd them.
 */

const NIGHT = "#141030";
const SUN = "#fff4d2";

const lit = (color: string, side: Side, glow = 0) => (side === "top" ? mix(color, SUN, 0.3) : side === "front" ? mix(color, NIGHT, 0.08 * (1 - glow)) : mix(color, NIGHT, 0.38 * (1 - glow)));

// ---------------------------------------------------------------------------------------------
// Models: cubes by their place in a grid (x to the lower right, z to the lower left, y up)
// ---------------------------------------------------------------------------------------------

type Model = Map<number, { x: number; y: number; z: number; color: string }>;
const id = (x: number, y: number, z: number) => (x + 300) * 640000 + (y + 300) * 800 + z + 300;
const put = (m: Model, x: number, y: number, z: number, color: string) => m.set(id(x, y, z), { x, y, z, color });

/** One face of a cube with its rounded edge: a dark seam, then the face, lit along its upper rim. */
function side(g: Ctx, which: Side, x: number, y: number, s: number, color: string, crowded: number, h = s) {
  g.save();
  if (which === "top") g.transform(ISO, 0.5, -ISO, 0.5, x, y);
  else if (which === "front") g.transform(ISO, 0.5, 0, 1, x - ISO * s, y + s / 2);
  else g.transform(ISO, -0.5, 0, 1, x, y + s);
  const tall = which === "top" ? s : h;
  g.fillStyle = mix(color, NIGHT, 0.3 + crowded * 0.2);
  g.fillRect(-0.15, -0.15, s + 0.3, tall + 0.3);
  const e = s * 0.07;
  g.fillStyle = crowded ? mix(color, NIGHT, crowded * 0.34) : color;
  g.fillRect(e, e, s - e * 2, tall - e * 2);
  g.fillStyle = withAlpha(SUN, which === "right" ? 0.14 : 0.3);
  g.fillRect(e, which === "top" ? tall - e * 2.4 : e, s - e * 2, e * 1.4);
  if (which !== "front") g.fillRect(which === "top" ? s - e * 2.4 : e, e, e * 1.4, tall - e * 2);
  g.restore();
}

/** Draws a model with its cell (0, 0, 0) at the origin. `glow` takes the shade off things that shine. */
function build(g: Ctx, m: Model, s: number, glow = 0) {
  const has = (x: number, y: number, z: number) => m.has(id(x, y, z));
  const list = [...m.values()].filter((v) => !has(v.x + 1, v.y, v.z) || !has(v.x, v.y + 1, v.z) || !has(v.x, v.y, v.z + 1));
  list.sort((a, b) => a.x + a.y + a.z - b.x - b.y - b.z);
  for (const { x, y, z, color } of list) {
    const tone = mix(color, rnd(x * 7 + y * 13, z) > 0.5 ? "#ffffff" : NIGHT, rnd(x + y * 31, z + 5) * 0.09);
    const [px, py] = [(x - z) * ISO * s, ((x + z) / 2 - y) * s];
    if (!has(x, y + 1, z)) side(g, "top", px, py, s, lit(tone, "top", glow), (Number(has(x - 1, y + 1, z)) + Number(has(x, y + 1, z - 1)) + Number(has(x + 1, y + 1, z))) * 0.3 * (1 - glow));
    if (!has(x, y, z + 1)) side(g, "front", px, py, s, lit(tone, "front", glow), (Number(has(x, y + 1, z + 1)) + Number(has(x - 1, y, z + 1)) + Number(has(x, y - 1, z + 1))) * 0.28 * (1 - glow));
    if (!has(x + 1, y, z)) side(g, "right", px, py, s, lit(tone, "right", glow), (Number(has(x + 1, y + 1, z)) + Number(has(x + 1, y, z - 1)) + Number(has(x + 1, y - 1, z))) * 0.28 * (1 - glow));
  }
}

/** Fills every cell inside the balls; each is given by its place on the screen and its radius, in pixels. */
function balls(m: Model, s: number, list: [number, number, number][], color: (x: number, y: number, z: number) => string, squash = 1) {
  for (const [sx, sy, r] of list) {
    const [cx, cy] = [sx / (2 * ISO * s), -sy / s];
    const n = Math.ceil(r / s);
    for (let x = Math.floor(cx - n); x <= cx + n; x += 1)
      for (let z = Math.floor(-cx - n); z <= -cx + n; z += 1)
        for (let y = Math.floor(cy - n); y <= cy + n; y += 1) if ((x - cx) ** 2 + (z + cx) ** 2 + ((y - cy) / squash) ** 2 < (r / s) ** 2) put(m, x, y, z, color(x, y, z));
  }
}

/** A standing sheet of cubes that faces the viewer, `deep` layers thick; `at` gives a cell's color or leaves it out. */
function sheet(m: Model, s: number, x0: number, x1: number, y0: number, y1: number, deep: number, at: (px: number, py: number, layer: number) => string | null) {
  for (let d = 0; d < deep; d += 1)
    for (let k = Math.floor(x0 / ISO / s); k <= x1 / ISO / s; k += 1) {
      if ((((k + d) % 2) + 2) % 2) continue;
      const [x, z] = [(d + k) / 2, (d - k) / 2];
      for (let y = Math.floor(-y1 / s); y <= -y0 / s; y += 1) {
        const color = at(k * ISO * s, (d / 2 - y) * s, d);
        if (color) put(m, x, y, z, color);
      }
    }
}

// ---------------------------------------------------------------------------------------------
// Slabs
// ---------------------------------------------------------------------------------------------

/** Cubes this size, stretched a hair so that a whole number fits and the slab keeps its exact size. */
const CUBE = 14 / 3;
const cells = (len: number) => Math.max(1, Math.round(len / CUBE));

const reliefs = new Map<number, CanvasPattern | null>();
const RELIEF = 12;
/**
 * The light on a wall of 12 by 12 cubes, `u` pixels each, to be laid over their colors: seams, lit rims, and no two
 * quite alike. It is painted at the size it is used, which keeps the seams sharp.
 */
function cubeRelief(u: number) {
  const known = reliefs.get(u);
  if (known) return known;
  const thin = Math.max(1, Math.round(u * 0.1));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = RELIEF * u;
  const g = canvas.getContext("2d");
  if (!g) return null;
  for (let i = 0; i < RELIEF; i += 1) {
    for (let k = 0; k < RELIEF; k += 1) {
      const [x, y] = [i * u, k * u];
      const v = rnd(i * 13 + k, 3);
      g.fillStyle = v > 0.5 ? withAlpha("#ffffff", (v - 0.5) * 0.3) : withAlpha(NIGHT, (0.5 - v) * 0.3);
      g.fillRect(x, y, u, u);
      g.fillStyle = withAlpha(SUN, 0.32);
      g.fillRect(x, y, u - thin, thin);
      g.fillRect(x, y, thin, u - thin);
      g.fillStyle = withAlpha(NIGHT, 0.34);
      g.fillRect(x, y + u - thin, u, thin);
      g.fillRect(x + u - thin, y, thin, u);
    }
  }
  const made = g.createPattern(canvas, "repeat");
  if (reliefs.size > 6) reliefs.clear();
  reliefs.set(u, made);
  return made;
}

/** Fine shapes and lines are drawn plainly; the face is then broken down into one color for each cube. */
const plain: Technique = {
  fill: (c, s, color, alpha) => {
    c.fillStyle = withAlpha(color, alpha);
    trace(c, s);
    c.fill();
  },
  stroke: (c, s, color, alpha, width) => {
    c.strokeStyle = withAlpha(color, Math.min(1, alpha * 1.5));
    c.lineWidth = Math.max(1.6, width);
    trace(c, s);
    c.stroke();
  },
};

const scratch: { canvas: HTMLCanvasElement | null; small: HTMLCanvasElement | null } = { canvas: null, small: null };

function face(g: Ctx, which: Side, w: number, h: number, b: StyledSlab | null, color: string, seed: number, paint?: (x: number, y: number) => string | null) {
  const [nx, ny] = [cells(w), Math.max(1, Math.round(h / CUBE))];
  g.fillStyle = lit(color, which);
  g.fillRect(0, 0, w, h);
  if (b && (b.motif || b.material)) {
    // Three pixels to a cube, then averaged: patterns turn into colored cubes.
    const canvas = (scratch.canvas ??= document.createElement("canvas"));
    const small = (scratch.small ??= document.createElement("canvas"));
    canvas.width = nx * 3;
    canvas.height = ny * 3;
    small.width = nx;
    small.height = ny;
    const [q, r] = [canvas.getContext("2d"), small.getContext("2d")];
    if (q && r) {
      q.fillStyle = lit(color, which);
      q.fillRect(0, 0, nx * 3, ny * 3);
      q.setTransform((nx * 3) / w, 0, 0, (ny * 3) / h, 0, 0);
      details(q, b, plain, which, w, h);
      if (which === "right" && b.motif) {
        q.fillStyle = withAlpha(NIGHT, 0.32);
        q.fillRect(0, 0, w, h);
      }
      r.imageSmoothingEnabled = true;
      r.drawImage(canvas, 0, 0, nx * 3, ny * 3, 0, 0, nx, ny);
      g.imageSmoothingEnabled = false;
      g.drawImage(small, 0, 0, nx, ny, 0, 0, w, h);
      g.imageSmoothingEnabled = true;
    }
  }
  if (paint) {
    for (let x = 0; x < nx; x += 1)
      for (let y = 0; y < ny; y += 1) {
        const tint = paint(x, y);
        if (!tint) continue;
        g.fillStyle = lit(tint, which);
        g.fillRect((x * w) / nx, (y * h) / ny, w / nx + 0.1, h / ny + 0.1);
      }
  }
  // The face's own transform squeezes x a little; what counts is the size along the upright edge.
  const u = Math.max(4, Math.round(CUBE * Math.abs(g.getTransform().d || 1) * (which === "top" ? 2 : 1)));
  const pattern = cubeRelief(u);
  if (pattern) {
    const [sx, sy] = [w / nx / u, h / ny / u];
    const shift = Math.floor(rnd(seed, 9) * RELIEF) * u;
    pattern.setTransform(new DOMMatrix().scale(sx, sy).translate(-shift, which === "top" ? -shift : 0));
    g.fillStyle = pattern;
    g.fillRect(0, 0, w, h);
  }
}

/** The dark seams between cubes also notch the outline, so the edge is made of cubes too, without moving. */
function rims(g: Ctx, b: Solid) {
  const k = corners(b);
  const along = (from: [number, number], to: [number, number], n: number, color: string, width: number, gap: number) => {
    const [dx, dy] = [(to[0] - from[0]) / n, (to[1] - from[1]) / n];
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let i = 0; i < n; i += 1) {
      g.moveTo(from[0] + dx * (i + gap), from[1] + dy * (i + gap));
      g.lineTo(from[0] + dx * (i + 1 - gap), from[1] + dy * (i + 1 - gap));
    }
    g.stroke();
  };
  g.lineCap = "butt";
  g.strokeStyle = withAlpha(NIGHT, 0.75);
  g.lineWidth = 1.1;
  trace(g, shapeOf([...k.back, ...k.right, ...k.lowRight, ...k.lowFront, ...k.lowLeft, ...k.left]));
  g.stroke();
  // Light catches the front edge cube by cube.
  along(k.left, k.front, cells(b.w), withAlpha(SUN, 0.95), 1.1, 0.1);
  along(k.front, k.right, cells(b.d), withAlpha(SUN, 0.72), 1.1, 0.1);
}

type Lump = [x: number, z: number, h: number, color: string];

/** What a tower theme puts on the top slab, as columns of cubes on the slab's own grid. */
function crownOf(b: StyledSlab, nx: number, nz: number): Lump[] {
  const out: Lump[] = [];
  const each = (at: (x: number, z: number, u: number, v: number) => [number, string] | null) => {
    for (let x = 0; x < nx; x += 1)
      for (let z = 0; z < nz; z += 1) {
        const cube = at(x, z, (x + 0.5) / nx - 0.5, (z + 0.5) / nz - 0.5);
        if (cube) out.push([x, z, ...cube]);
      }
  };
  switch (b.theme) {
    case "toys": {
      const [sx, sz] = [Math.max(1, Math.round(b.w / 25)), Math.max(1, Math.round(b.d / 25))];
      each((x, z) => {
        const [fx, fz] = [(((x + 0.5) / nx) * sx) % 1, (((z + 0.5) / nz) * sz) % 1];
        return Math.abs(fx - 0.5) < 0.29 && Math.abs(fz - 0.5) < 0.29 ? [1, mix(b.color, "#ffffff", 0.12)] : null;
      });
      break;
    }
    case "castle":
      each((x, z) => {
        const rim = x < 2 || z < 2 || x >= nx - 2 || z >= nz - 2;
        const along = x < 2 || x >= nx - 2 ? z : x;
        return rim && along % 4 < 2 ? [1.6, b.color] : null;
      });
      break;
    case "cake": {
      const colors = ["#ff5e7e", "#ffd166", "#4cc9f0", "#7ae582", "#b388ff"];
      each((x, z, u, v) => {
        if (Math.hypot(u * nx, v * nz) < Math.min(1.9, nx / 3)) return [2, "#d7263d"];
        return rnd(x * 31 + z, 11) > 0.955 ? [0.5, colors[Math.floor(rnd(x + z * 7, 12) * 5)]] : null;
      });
      break;
    }
    case "sushi": {
      const fish = ["#ff8a5c", "#e84a5f", "#ffb07a"][b.level % 3];
      each((x, z, u, v) => ((u / 0.42) ** 2 + (v / 0.3) ** 2 < 1 ? [(u / 0.42) ** 2 + (v / 0.3) ** 2 < 0.6 ? 1.5 : 1, (x + z) % 6 === 0 ? "#ffe6da" : fish] : null));
      break;
    }
    case "pagoda":
      each((x, z, u, v) => {
        const far = Math.max(Math.abs(u) * nx, Math.abs(v) * nz);
        return far < 1 ? [3.4, "#d4a24a"] : far < 2.2 ? [1.2, "#d4a24a"] : far < 3.2 ? [0.6, "#3a4848"] : null;
      });
      break;
    case "pancakes":
      each((x, z, u, v) => {
        if (Math.max(Math.abs(u) * nx, Math.abs(v) * nz) < Math.min(2.6, nx * 0.16)) return [1.8, "#ffe680"];
        return Math.hypot(u, v) < 0.33 + (rnd(x + z * 3, 13) - 0.5) * 0.05 ? [0.5, "#a0521a"] : null;
      });
  }
  return out;
}

function crown(g: Ctx, b: StyledSlab) {
  const [nx, nz] = [cells(b.w), cells(b.d)];
  const [cw, cd] = [b.w / nx, b.d / nz];
  const list = crownOf(b, nx, nz);
  const tall = new Map(list.map(([x, z, h]) => [x * 100 + z, h]));
  for (const [x, z, h, color] of list.sort((p, q) => p[0] + p[1] - q[0] - q[1])) {
    const cube: Solid = { cx: b.cx - b.w / 2 + (x + 0.5) * cw, cz: b.cz - b.d / 2 + (z + 0.5) * cd, w: cw, d: cd, y0: b.y1, y1: b.y1 + h * CUBE };
    const hidden = { front: (tall.get(x * 100 + z + 1) ?? 0) >= h, right: (tall.get((x + 1) * 100 + z) ?? 0) >= h, top: false };
    eachFace(g, cube, (which, w, high) => {
      if (hidden[which]) return;
      g.fillStyle = mix(lit(color, which), NIGHT, 0.34);
      g.fillRect(-0.1, -0.1, w + 0.2, high + 0.2);
      for (let y = 0; y < high - 0.2; y += CUBE) {
        const cell = which === "top" ? high : Math.min(CUBE, high - y);
        g.fillStyle = lit(mix(color, "#ffffff", rnd(x * 5 + z, 14) * 0.12), which);
        g.fillRect(0.25, y + 0.25, w - 0.5, cell - 0.5);
        g.fillStyle = withAlpha(SUN, which === "right" ? 0.16 : 0.4);
        g.fillRect(0.25, y + 0.25, w - 0.5, 0.5);
        if (which === "top") break;
      }
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Effects: every shape falls apart into a few cubes
// ---------------------------------------------------------------------------------------------

function cubelet(c: Ctx, x: number, y: number, s: number, color: string) {
  const [w, h] = [ISO * s * 0.62, s * 0.36];
  const quad = (tone: string, pts: number[]) => {
    c.fillStyle = tone;
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(x + pts[i], y + pts[i + 1]);
    c.fill();
  };
  quad(lit(color, "top"), [0, -h * 2, w, -h, 0, 0, -w, -h]);
  quad(lit(color, "front"), [-w, -h, 0, 0, 0, h * 1.9, -w, h * 0.9]);
  quad(lit(color, "right"), [w, -h, 0, 0, 0, h * 1.9, w, h * 0.9]);
}

const inside = (s: Shape, x: number, y: number) => {
  let odd = false;
  for (const { pts } of s.lines) {
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      if (pts[i + 1] > y !== pts[j + 1] > y && x < ((pts[j] - pts[i]) * (y - pts[i + 1])) / (pts[j + 1] - pts[i + 1]) + pts[i]) odd = !odd;
    }
  }
  return odd;
};

const technique: Technique = {
  fill: (c, s, color, alpha) => {
    if (alpha <= 0.02) return;
    const kept = c.globalAlpha;
    c.globalAlpha = kept * alpha;
    const [w, h] = [s.x1 - s.x0, s.y1 - s.y0];
    if (w > 46) {
      // A whole face of light or paint stays one sheet.
      c.fillStyle = color;
      trace(c, s);
      c.fill();
    } else if (w < 5 || h < 4) cubelet(c, (s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, Math.min(5, Math.max(2.6, (w + h) / 2)), color);
    else {
      const step = 3.1;
      const [n, m] = [Math.ceil(w / step), Math.ceil(h / step)];
      for (let k = 0; k < m; k += 1)
        for (let i = 0; i < n; i += 1) {
          const [x, y] = [(s.x0 + s.x1) / 2 + (i - (n - 1) / 2) * step, (s.y0 + s.y1) / 2 + (k - (m - 1) / 2) * step];
          if (inside(s, x, y)) cubelet(c, x, y, step * 1.25, color);
        }
    }
    c.globalAlpha = kept;
  },
  stroke: (c, s, color, alpha, width) => {
    const kept = c.globalAlpha;
    c.globalAlpha = kept * Math.min(1, alpha * 1.2);
    const size = Math.min(5, Math.max(2.6, width * 1.5));
    for (const { pts, closed } of s.lines) {
      const n = pts.length / 2;
      let carry = 0;
      for (let i = 0; i < (closed ? n : n - 1); i += 1) {
        const [x0, y0, x1, y1] = [pts[i * 2], pts[i * 2 + 1], pts[((i + 1) % n) * 2], pts[((i + 1) % n) * 2 + 1]];
        const len = Math.hypot(x1 - x0, y1 - y0);
        const gap = size * 1.5;
        for (; carry < len; carry += gap) cubelet(c, x0 + ((x1 - x0) * carry) / len, y0 + ((y1 - y0) * carry) / len, size, color);
        carry -= len;
      }
    }
    c.globalAlpha = kept;
  },
};

// ---------------------------------------------------------------------------------------------
// Scenery
// ---------------------------------------------------------------------------------------------

const kit = (g: Ctx): Kit => ({
  g,
  piece: (color, outlines) => technique.fill(g, shapeOf(...outlines), color, 1),
  flat: (color, outlines) => technique.fill(g, shapeOf(...outlines), color, 1),
  line: (color, width, pts) => technique.stroke(g, { ...shapeOf(pts), lines: [{ pts, closed: false }] }, color, 1, width),
});

/** The ground each scenery stands on: its top layer, what lies below, and flecks in it. */
const SOIL: Record<string, [string, string, string]> = {
  day: ["#6fae4a", "#8a5f3c", "#6e4a30"],
  sunset: ["#7a4a5c", "#4c2e40", "#603a4e"],
  "ocean-view": ["#ecd9ac", "#cdb07a", "#b8965f"],
  night: ["#3c4a78", "#2a3050", "#39406a"],
  city: ["#5c5c72", "#3a3a4a", "#4c4c60"],
  aurora: ["#e8f6fa", "#3f6670", "#5a8792"],
  space: ["#8c8ca0", "#5a5a6e", "#46465a"],
  savanna: ["#c99a4a", "#8a5a2a", "#6e4520"],
  "candy-clouds": ["#fff0f6", "#f2a8c8", "#e889b4"],
  storm: ["#59636e", "#3a4048", "#4a525c"],
  default: ["#6a5a78", "#4c4460", "#5c5272"],
};

const voxel: Medium = {
  name: "voxel",
  ink: (scenery) => (BRIGHT.has(scenery) ? "#1d2b4a" : "#f4f1ff"),
  technique,
  // A far wall of large tiles, each one color, every one a shade off its neighbours.
  sky: (g, w, h, stops) => {
    const s = 20;
    const fade = document.createElement("canvas");
    fade.width = 1;
    fade.height = Math.ceil(h / s) + 1;
    const q = fade.getContext("2d");
    if (!q) return;
    const tones = q.createLinearGradient(0, 0, 0, fade.height);
    for (const [at, color] of stops) tones.addColorStop(at, color);
    q.fillStyle = tones;
    q.fillRect(0, 0, 1, fade.height);
    g.imageSmoothingEnabled = false;
    g.drawImage(fade, 0, 0, 1, fade.height, 0, 0, w, fade.height * s);
    for (let y = 0, k = 0; y < h; y += s, k += 1) {
      for (let x = 0, i = 0; x < w; x += s, i += 1) {
        const v = rnd(i * 17 + k * 5, k);
        g.fillStyle = v > 0.5 ? withAlpha("#ffffff", (v - 0.5) * 0.16) : withAlpha(NIGHT, (0.5 - v) * 0.22);
        g.fillRect(x, y, s, s);
        g.fillStyle = withAlpha("#ffffff", 0.07);
        g.fillRect(x, y, s, 1.4);
        g.fillRect(x, y, 1.4, s);
        g.fillStyle = withAlpha(NIGHT, 0.13);
        g.fillRect(x, y + s - 1.4, s, 1.4);
        g.fillRect(x + s - 1.4, y, 1.4, s);
      }
    }
  },
  kit,
  own: {
    cloud: (g, p) => {
      const m: Model = new Map();
      const s = 6.5;
      balls(m, s, cloudCircles(p.s).map(([x, y, r]) => [x, y, r * 0.86]), (_, y) => mix(p.color, "#8fa4d8", y < 0 ? 0.14 : 0));
      build(g, m, s, p.color === "#2a3038" || p.color === "#4a525e" ? 0 : 0.4);
    },
    disc: (g, p) => {
      const m: Model = new Map();
      const s = p.s > 60 ? 9 : 6.5;
      // Seen from this side a ball of cubes looks a fifth larger than it is.
      balls(m, s, [[0, 0, p.s * 0.84]], (_, y) => mix("#fff6c4", "#ff8a34", Math.min(1, Math.max(0, 0.55 - (y * s) / p.s / 1.7))));
      build(g, m, s, 0.45);
    },
    crescent: (g, p) => {
      const m: Model = new Map();
      sheet(m, 5, -34, 34, -34, 34, 2, (x, y) => (Math.hypot(x, y) < p.s && Math.hypot(x - 12, y + 6) > 25 ? p.color : null));
      build(g, m, 5, 0.55);
    },
    ridge: (g, p) => {
      const m: Model = new Map();
      const s = 8.5;
      const high = (x: number) => {
        const n = Math.max(0, x / 40);
        const k = n - Math.floor(n);
        return ridgeHeight(Math.floor(n), p.s, p.seed) * (1 - k) + ridgeHeight(Math.floor(n) + 1, p.s, p.seed) * k;
      };
      sheet(m, s, -12, p.w + 12, -p.s - 10, p.area[3] + 20, 7, (x, y, layer) => {
        const top = -high(x) + layer * (5 + rnd(Math.round(x / 20), layer) * 9);
        return y > top ? (y < top + s * 1.2 ? mix(p.color, "#ffb08a", 0.22) : p.color) : null;
      });
      build(g, m, s);
    },
    sea: (g, p) => {
      const s = 9;
      const rows = Math.ceil(p.s / (s / 2)) + 4;
      const m: Model = new Map();
      for (let row = 0; row < rows; row += 1)
        for (let k = -1; k <= p.w / ISO / s + 1; k += 1) {
          if ((k + row) % 2) continue;
          const [x, z] = [(row + k) / 2, (row - k) / 2];
          const wave = Math.sin(x * 0.75) + Math.sin(z * 0.6 + x * 0.3);
          const far = row / rows;
          put(m, x, wave > 1 ? 1 : 0, z, wave > 1.55 ? "#e8f8ff" : mix(mix("#7cc0e2", "#2468a0", Math.min(1, far * 1.3)), "#ffffff", Math.max(0, wave) * 0.08));
        }
      g.fillStyle = "#1f5c8c";
      g.fillRect(-4, s, p.w + 8, p.s + 20);
      build(g, m, s, 0.2);
    },
    dash: (g) => {
      for (const [x, y] of [[0, 0], [6, 1.6], [12, 0], [18, 1.6]]) cubelet(g, x, y, 5, "#ffffff");
    },
    skyline: (g, p) => {
      const s = 7;
      for (const [n, h] of houses(p.w).entries()) {
        const m: Model = new Map();
        const wide = Math.max(2, Math.round(h.w / (2 * ISO * s)));
        const tall = Math.round((h.h - h.w / 2 / ISO) / s);
        for (let x = 0; x < wide; x += 1)
          for (let z = 0; z < wide; z += 1)
            for (let y = -4; y <= tall; y += 1) {
              if (x < wide - 1 && z < wide - 1 && y < tall) continue;
              const along = x === wide - 1 ? z : x;
              const window = y > 0 && y < tall - 1 && y % 2 === 0 && along % 2 === 0 && (x === wide - 1) !== (z === wide - 1);
              const on = rnd(n * 41 + y * 7 + along, x === wide - 1 ? 21 : 22) > 0.42;
              put(m, x, y, z, window ? (on ? "#ffd27a" : "#1a1636") : y === tall ? mix(h.color, "#ffffff", 0.12) : h.color);
            }
        g.save();
        g.translate(h.x + h.w / 2, -wide * s * 0.5);
        build(g, m, s, 0.1);
        g.restore();
      }
    },
    // Upright strings of cubes that fade out towards the top.
    ribbon: (g, p) => {
      const n = 94;
      const step = RIBBON / n;
      for (let i = -1; i <= n; i += 1) {
        const x = (i + 0.5) * step;
        const foot = Math.round((ribbonY(x, p.seed) + 12) / 4) * 4;
        const tall = 5 + Math.round(rnd((i + n) % n, 24) * 4);
        for (let k = tall; k >= 0; k -= 1) {
          g.globalAlpha = (1 - k / (tall + 1)) ** 1.5 * 0.85;
          cubelet(g, x, foot - k * 7.4, 9.5, mix(p.color, "#ffffff", k ? 0.05 : 0.35));
        }
      }
      g.globalAlpha = 1;
    },
    planet: (g, p) => {
      const m: Model = new Map();
      const s = 5.5;
      const r = p.s / s;
      balls(m, s, [[0, 0, p.s * 0.84]], (_, y) => ["#ffcf8a", "#e8a26c", "#c97868", "#a35c78", "#8a4a7a"][Math.min(4, Math.max(0, Math.floor(((r - y) / (2 * r)) * 5 + Math.sin(y * 2) * 0.3)))]);
      for (let x = -14; x <= 14; x += 1)
        for (let z = -14; z <= 14; z += 1) {
          const far = Math.hypot(x, z);
          // Tilted towards the viewer and up to the right, like the ring in the normal scenery.
          if (far > r * 1.14 && far < r * 1.44) put(m, x, Math.round((x - z) * 0.27 + (x + z) * 0.27), z, far < r * 1.28 ? "#f4d9ff" : "#cfa8e6");
        }
      build(g, m, s, 0.1);
    },
    savanna: (g, p) => {
      const s = 6;
      for (const t of acacias(p.w)) {
        const m: Model = new Map();
        const high = Math.round(t.h / s);
        for (let y = -1; y < high; y += 1) put(m, 0, y, 0, "#5a3a22");
        const wide = t.crown / s / 1.5;
        // Two branches, each a step further out and up, that end under the crown.
        for (let k = 1; k < wide * 0.6; k += 1) {
          put(m, -k, Math.min(high - 1, Math.round(high * 0.5 + k)), k, "#5a3a22");
          put(m, k, Math.min(high - 1, Math.round(high * 0.6 + k)), -k, "#5a3a22");
        }
        for (let x = -9; x <= 9; x += 1)
          for (let z = -9; z <= 9; z += 1)
            for (let y = 0; y < 2; y += 1) if (Math.hypot(x, z) < wide - y * 1.6 + rnd(x * 3 + z, 25) * 0.7) put(m, x, high + y, z, rnd(x + z * 5, y) > 0.4 ? "#6f8238" : "#5a6b2e");
        g.save();
        g.translate(t.x, 0);
        build(g, m, s);
        g.restore();
      }
      const ground: Model = new Map();
      sheet(ground, 8, -12, p.w + 12, -10, 70, 6, (x, y, layer) => {
        const top = -layer * 2 + rnd(Math.round(x / 14), layer) * 5;
        return y > top ? (y < top + 9 ? (rnd(Math.round(x), layer) > 0.3 ? "#a8763a" : "#8a5a2a") : "#5a3a1e") : null;
      });
      build(g, ground, 8);
    },
    bird: (g, p) => {
      for (const k of [-2, -1, 1, 2, 0]) cubelet(g, k * 3.4, k ? -Math.abs(k) * (1.4 + p.seed) - 0.5 : 0, 4.4, "#3a2414");
    },
    lolly: (g, p) => {
      const m: Model = new Map();
      const s = 5;
      sheet(m, s, -4, 4, 0, 175, 1, (x) => (Math.abs(x) < 3 ? "#fff6ee" : null));
      sheet(m, s, -34, 34, -34, 34, 2, (x, y) => {
        const far = Math.hypot(x, y);
        // The colors wind outwards, as in rolled candy.
        return far < 30 ? CANDY[Math.floor(p.seed + far / 7.5 + Math.atan2(y, x) / (Math.PI * 2) + 4) % 4] : null;
      });
      build(g, m, s, 0.2);
    },
    star: (g, p) => cubelet(g, 0, 0, p.s === 2 ? 5 : 3, p.s === 2 ? "#fff0b8" : "#ffffff"),
    drop: (g, p) => {
      for (let k = 0; k < 3; k += 1) cubelet(g, -k * 1.7, k * 4.6, 2.8, p.color);
    },
  },
  slab: (g, b) => {
    eachFace(g, b, (which, w, h) => face(g, which, w, h, b, b.color, b.level * 3 + which.length));
    rims(g, b);
    if (b.top && b.crown) crown(g, b);
  },
  // A block of ground, cut out like a sample: turf or snow on top, soil and stones below.
  base: (g, b, _color, scenery) => {
    const [turf, soil, fleck] = SOIL[scenery] ?? SOIL.default;
    eachFace(g, b, (which, w, h) =>
      face(g, which, w, h, null, which === "top" ? turf : soil, 5, (x, y) => {
        const n = which === "front" ? x : 60 - x;
        if (which === "top") return rnd(x * 3 + y * 7, y) > 0.8 ? mix(turf, soil, 0.2) : null;
        if (y < 3 + rnd(n, 31) * 3) return rnd(n + y * 9, 32) > 0.6 ? mix(turf, "#ffffff", 0.08) : turf;
        const patch = rnd(Math.floor((n + (y >> 2)) / 3) + Math.floor(y / 2) * 19, 33);
        return patch > 0.86 ? fleck : patch < 0.05 ? mix(soil, "#d8d0c8", 0.34) : null;
      }),
    );
    rims(g, b);
  },
};

export const voxelArt = artFrom(voxel);
