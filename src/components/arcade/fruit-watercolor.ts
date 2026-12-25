import { mix, toRgb } from "./engine";
import { BOMB_RADIUS, blank, blend, blotOf, boardGrain, clipRound, css, fleshMarks, forms, leafColor, light, livePen, outerMarks, paintMarks, pictures, rnd, skinColor, skinMarks, SPARK, steps, TAU, type Ctx, type Rgb, type Technique } from "./fruit-kit";
import { drawBackdropMotion, drawBlade, drawJuice, drawSplats, paintBackdrop, type FruitKind, type FruitTheme } from "./fruit-look";

/**
 * Fruit Slice's Watercolor. Pictures are laid out flat and then painted: every pixel gets an amount of pigment, thick
 * where a wash dried at its edge or where layers overlap, thin where the water pushed it away, and the paper shines
 * through it. A pencil drawing lies underneath, and fruit keeps a rim of bare paper so it stands off the board.
 */

const PAPER: Rgb = [252, 247, 235];
const picture = pictures(140);
const plain = (theme: FruitTheme): FruitTheme => ({ ...theme, style: "smooth" });

// ---------------------------------------------------------------------------------------------
// Water, pigment and paper
// ---------------------------------------------------------------------------------------------

const N = 256;
let fields: { cloud: Float32Array; tooth: Float32Array; absorb: Float32Array } | null = null;

/** Soft clouds and the tooth of cold-pressed paper, both repeating without a seam, and what each color swallows. */
function water() {
  if (fields) return fields;
  const cloud = new Float32Array(N * N);
  const tooth = new Float32Array(N * N);
  const layer = (into: Float32Array, cells: number, amount: number, salt: number) => {
    const at = (x: number, y: number) => rnd((x % cells) * 57 + (y % cells) * 131 + 1, salt) - 0.5;
    const cell = N / cells;
    for (let y = 0; y < N; y += 1)
      for (let x = 0; x < N; x += 1) {
        const [gx, gy] = [Math.floor(x / cell), Math.floor(y / cell)];
        let [fx, fy] = [(x % cell) / cell, (y % cell) / cell];
        fx = fx * fx * (3 - 2 * fx);
        fy = fy * fy * (3 - 2 * fy);
        const top = at(gx, gy) * (1 - fx) + at(gx + 1, gy) * fx;
        const low = at(gx, gy + 1) * (1 - fx) + at(gx + 1, gy + 1) * fx;
        into[y * N + x] += (top * (1 - fy) + low * fy) * amount;
      }
  };
  for (const [cells, amount] of [[4, 1], [8, 0.6], [16, 0.38], [32, 0.24], [64, 0.12]]) layer(cloud, cells, amount, cells);
  for (const [cells, amount] of [[128, 1], [64, 0.9], [32, 0.3]]) layer(tooth, cells, amount, cells + 3);
  fields = { cloud, tooth, absorb: Float32Array.from({ length: 256 }, (_, i) => Math.log(Math.max(14, i) / 255)) };
  return fields;
}

type Wash = {
  /** Canvas px per world px. */
  k: number;
  /** How much pigment, 1 being the color as it is laid out. */
  load: number;
  /** More or less pigment by place, in world px from the picture's middle. */
  layers?: (x: number, y: number, rough: number) => number;
  /** Width of the bare paper around the shape, in world px. */
  reserve?: number;
  seed?: number;
  /** How far edges wander. */
  wobble?: number;
  edge?: number;
  /** How fast the pigment changes across the sheet. */
  spread?: number;
  /** A sheet painted from edge to edge. */
  opaque?: boolean;
  /** Stronger colors than the layout's, for subjects that need a lot of water. */
  vivid?: number;
};

/** A field between its points, so broad shapes stay smooth. */
function flow(field: Float32Array, x: number, y: number) {
  const [gx, gy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - gx, y - gy];
  const at = (a: number, b: number) => field[((b & 255) << 8) | (a & 255)];
  return (at(gx, gy) * (1 - fx) + at(gx + 1, gy) * fx) * (1 - fy) + (at(gx, gy + 1) * (1 - fx) + at(gx + 1, gy + 1) * fx) * fy;
}

/** Turns a flat layout into a painting. */
function painted(flat: HTMLCanvasElement, { k, load, layers, reserve = 0, seed = 0, wobble = 1.1, edge = 1, spread = 0.9, opaque = false, vivid = 1 }: Wash) {
  const { cloud, tooth, absorb } = water();
  const [w, h] = [flat.width, flat.height];
  const read = (canvas: HTMLCanvasElement) => canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const src = read(flat);
  // A soft copy tells how far each pixel is from an edge.
  const soften = (radius: number) => {
    const q = Math.max(1, radius * k);
    const [small, s] = blank(Math.max(2, w / q), Math.max(2, h / q));
    s.imageSmoothingQuality = "high";
    s.drawImage(flat, 0, 0, small.width, small.height);
    const [big, b] = blank(w, h, true);
    b.imageSmoothingQuality = "high";
    b.drawImage(small, 0, 0, w, h);
    return read(big);
  };
  const soft = soften(2.6);
  const wide = reserve ? soften(reserve * 1.5) : soft;
  const [canvas, c] = blank(w, h);
  const image = c.createImageData(w, h);
  const out = image.data;
  const [mx, my] = [w / 2, h / 2];
  const [ox, oy] = [Math.floor(rnd(seed, 1) * N), Math.floor(rnd(seed, 2) * N)];
  const push = wobble * k;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const [wx, wy] = [x / k, y / k];
      const [nx, ny] = [(wx * 3 + ox) & 255, (wy * 3 + oy) & 255];
      const wander = cloud[(ny << 8) | nx];
      const wander2 = cloud[(((ny + 90) & 255) << 8) | ((nx + 140) & 255)];
      const sx = Math.min(w - 1, Math.max(0, Math.round(x + wander * push * 2)));
      const sy = Math.min(h - 1, Math.max(0, Math.round(y + wander2 * push * 2)));
      const i = (sy * w + sx) * 4;
      const at = (y * w + x) * 4;
      const grain = tooth[(((Math.floor(wy * 1.6) + oy) & 255) << 8) | ((Math.floor(wx * 1.6) + ox) & 255)];
      const cover = opaque ? 1 : src[i + 3] / 255;
      if (cover < 0.04) {
        // Bare paper, torn off unevenly by the brush.
        if (reserve && wide[at + 3] / 255 > 0.13 + wander * 0.09) {
          out[at] = PAPER[0] - grain * 8;
          out[at + 1] = PAPER[1] - grain * 8;
          out[at + 2] = PAPER[2] - grain * 9;
          out[at + 3] = Math.min(255, (wide[at + 3] / 255 - 0.13 - wander * 0.09) * 255 * 14);
        }
        continue;
      }
      const inside = opaque ? 1 : soft[i + 3] / 255;
      let [r, g, b] = [src[i], src[i + 1], src[i + 2]];
      if (vivid > 1) {
        const grey = r * 0.3 + g * 0.59 + b * 0.11;
        r = Math.min(255, Math.max(0, Math.round(grey + (r - grey) * vivid)));
        g = Math.min(255, Math.max(0, Math.round(grey + (g - grey) * vivid)));
        b = Math.min(255, Math.max(0, Math.round(grey + (b - grey) * vivid)));
      }
      // Where two colors meet, the darker one dries with a hard dark line.
      const step = inside > 0.02 ? (soft[i] * 0.3 + soft[i + 1] * 0.59 + soft[i + 2] * 0.11 - (r * 0.3 + g * 0.59 + b * 0.11)) / 255 : 0;
      const slow = flow(cloud, wx * spread + ox, wy * spread + oy);
      let d = load * (1 + slow * (opaque ? 0.42 : 0.62) + wander * 0.12) + Math.max(0, Math.min(0.5, step)) * 1.5 * edge;
      const rim = Math.max(0, 1 - (inside - 0.5) * 2.3);
      d += rim * rim * 0.85 * edge * load;
      if (layers) d += layers(wx - mx / k, wy - my / k, wander);
      d = Math.max(0.03, d * (1 + grain * 0.3));
      out[at] = (PAPER[0] - grain * 6) * Math.exp(absorb[r] * d);
      out[at + 1] = (PAPER[1] - grain * 6) * Math.exp(absorb[g] * d);
      out[at + 2] = (PAPER[2] - grain * 6) * Math.exp(absorb[b] * d);
      out[at + 3] = reserve ? 255 : cover * 255;
    }
  c.putImageData(image, 0, 0);
  return canvas;
}

/** Hard on one side, wet on the other. */
const over = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/** Layers of a round fruit: two darker washes on the shadow side, a bloom and a light left bare. */
const roundLayers = (r: number, seed: number, shine = true) => (x: number, y: number, rough: number) => {
  const [u, v] = [x / r, y / r];
  let d = 0;
  d += over(Math.hypot(u + 0.2, v + 0.24) + rough * 0.05, 0.86, 0.9) * 0.42;
  d += over(Math.hypot(u + 0.42, v + 0.46) + rough * 0.1, 1.02, 1.32) * 0.75;
  const bloom = Math.hypot(u - 0.22 + rnd(seed) * 0.3, v - 0.3) + rough * 0.14;
  d += bloom < 0.42 ? -0.3 * (1 - bloom * 1.6) : Math.max(0, 1 - (bloom - 0.42) / 0.1) * 0.13;
  if (shine) {
    const turn = 0.75;
    const [a, b] = [(u + 0.38) * turn - (v + 0.42) * 0.66, (u + 0.38) * 0.66 + (v + 0.42) * turn];
    d -= (1 - over(Math.hypot(a / 1.75, b) + rough * 0.04, 0.12, 0.155)) * 3;
  }
  return d;
};

/** A graphite line: broken up by the tooth of the paper. */
function pencil(c: Ctx, k: number, draw: (g: Ctx) => void, strength = 0.62) {
  const { tooth } = water();
  const [canvas, g] = blank(c.canvas.width, c.canvas.height, true);
  g.setTransform(c.getTransform());
  g.strokeStyle = "#3f3a47";
  g.lineCap = g.lineJoin = "round";
  draw(g);
  const image = g.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3, n = 0; i < image.data.length; i += 4, n += 1) {
    if (!image.data[i]) continue;
    const [x, y] = [n % canvas.width, Math.floor(n / canvas.width)];
    image.data[i] *= strength * Math.max(0.12, Math.min(1, 0.75 - tooth[((((y / k) * 2.2) & 255) << 8) | (((x / k) * 2.2) & 255)] * 1.3));
  }
  g.putImageData(image, 0, 0);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(canvas, 0, 0);
  c.restore();
}

/** A sheet around the origin with its flat layout painted, then drawn over in pencil. */
function sheet(key: string, half: number, scale: number, flat: (c: Ctx) => void, wash: Omit<Wash, "k">, lines?: (c: Ctx) => void) {
  const k = steps(scale);
  return picture(`${key}@${k}`, () => {
    const [layout, c] = blank(half * 2 * k, half * 2 * k, true);
    c.setTransform(k, 0, 0, k, half * k, half * k);
    flat(c);
    const canvas = painted(layout, { k, ...wash });
    if (lines) {
      const g = canvas.getContext("2d")!;
      g.setTransform(k, 0, 0, k, half * k, half * k);
      pencil(g, k, lines);
    }
    return canvas;
  });
}

const put = (c: Ctx, canvas: HTMLCanvasElement, half: number) => c.drawImage(canvas, -half, -half, half * 2, half * 2);

/** A circle searched for with the pencil: two loose rounds that never quite meet. */
function sketchRound(c: Ctx, r: number, seed: number, from = 0, to = TAU) {
  c.lineWidth = 0.95;
  for (let n = 0; n < 2; n += 1) {
    c.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const a = from + (to - from) * (i / 40) * (n ? 0.62 : 1.02) + (n ? 2.4 * ((to - from) / TAU) : 0);
      const d = r * (1.01 + (n ? 0.045 : 0) + Math.sin(a * 2 + seed + n) * 0.018 + Math.sin(a * 3 + seed * 2) * 0.012);
      c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    c.stroke();
  }
}

// ---------------------------------------------------------------------------------------------
// The pieces
// ---------------------------------------------------------------------------------------------

function fruit(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const half = r * 1.45;
  const seed = r + kind.skin.charCodeAt(2);
  const { leaf, vein, stem } = forms();
  put(
    c,
    sheet(
      `f|${kind.skin}|${theme.skin}`,
      half,
      scale,
      (g) => {
        if (kind.leaf) {
          g.save();
          g.scale(r, r);
          g.strokeStyle = "#7a4a2a";
          g.lineWidth = 0.1;
          g.lineCap = "round";
          g.stroke(stem);
          g.fillStyle = leafColor(theme.skin);
          g.fill(leaf);
          g.restore();
        }
        g.save();
        g.scale(r, r);
        paintMarks(g, outerMarks(kind));
        g.restore();
        g.save();
        clipRound(g, r);
        g.fillStyle = skinColor(kind, theme.skin);
        g.fillRect(-r, -r, r * 2, r * 2);
        g.scale(r, r);
        paintMarks(g, skinMarks(kind, theme.skin));
        g.restore();
      },
      { load: 0.82, reserve: 3.4, seed, layers: roundLayers(r, seed, theme.skin !== "glossy") },
      (g) => {
        sketchRound(g, r, seed);
        g.scale(r, r);
        g.lineWidth = 0.9 / r;
        for (const mark of outerMarks(kind)) g.stroke(mark.path);
        if (!kind.leaf) return;
        g.stroke(leaf);
        g.stroke(vein);
      },
    ),
    half,
  );
}

function half(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const size = r * 1.25;
  const seed = r + kind.skin.charCodeAt(3);
  put(
    c,
    sheet(
      `h|${kind.skin}|${theme.skin}`,
      size,
      scale,
      (g) => {
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI);
        g.closePath();
        g.clip();
        g.fillStyle = skinColor(kind, theme.skin);
        g.fillRect(-r, 0, r * 2, r);
        g.scale(r, r);
        paintMarks(g, fleshMarks(kind, theme.skin));
      },
      { load: 1, reserve: 3, seed, layers: (x, y, rough) => over(Math.hypot(x / r + 0.16, y / r + 0.16) + rough * 0.06, 0.72, 0.82) * 0.35 - (y < r * 0.09 && x < r * 0.3 && x > -r * 0.74 ? 1.4 : 0) },
      (g) => {
        sketchRound(g, r, seed, 0, Math.PI);
        // The cut was drawn with a ruler's haste, past both ends.
        g.beginPath();
        g.moveTo(-r * 1.1, 0.4);
        g.lineTo(r * 1.08, -0.6);
        g.stroke();
      },
    ),
    size,
  );
}

function bomb(c: Ctx, _theme: FruitTheme, now: number, animate: boolean, scale: number) {
  const r = BOMB_RADIUS;
  const size = r * 1.9;
  const { cap, fuse, cross } = forms();
  // A wet red halo that breathes.
  const halo = sheet("halo", r * 1.9, Math.min(1, scale), (g) => { g.fillStyle = "#ff4a3d"; g.beginPath(); g.arc(0, 0, r * 1.42, 0, TAU); g.fill(); }, { load: 0.62, seed: 5, wobble: 4 });
  c.save();
  c.globalAlpha = 0.72 + (animate ? Math.sin(now / 120) * 0.2 : 0);
  put(c, halo, size);
  c.restore();
  put(
    c,
    sheet(
      "bomb",
      size,
      scale,
      (g) => {
        g.scale(r, r);
        g.lineCap = "round";
        g.strokeStyle = "#b98a4a";
        g.lineWidth = 0.12;
        g.stroke(fuse);
        g.fillStyle = "#6d6384";
        g.fill(cap);
        g.fillStyle = "#e8322f";
        g.beginPath();
        g.arc(0, 0, 1.03, 0, TAU);
        g.fill();
        g.fillStyle = "#2b2839";
        g.beginPath();
        g.arc(0, 0, 0.88, 0, TAU);
        g.fill();
      },
      { load: 1.05, reserve: 3, seed: 11, layers: roundLayers(r, 4) },
      (g) => sketchRound(g, r * 1.03, 3),
    ),
    size,
  );
  // The warning cross is body color, laid on last and opaque.
  put(
    c,
    sheet("cross", size, scale, (g) => { g.scale(r, r); g.lineCap = "round"; g.strokeStyle = "#ff3b30"; g.lineWidth = 0.23; g.stroke(cross); }, { load: 0.85, reserve: 1.3, seed: 8, wobble: 0.6 }),
    size,
  );
  const beat = animate ? Math.floor(now / 90) % 2 : 0;
  c.save();
  c.translate(SPARK[0] * r, SPARK[1] * r);
  c.rotate(beat * 1.3);
  const lit = sheet("spark", 14, scale, (g) => { g.scale(9, 9); g.fillStyle = "#ff7a1f"; g.fill(forms().blots[1]); g.fillStyle = "#ffe14a"; g.beginPath(); g.arc(0, 0, 0.42, 0, TAU); g.fill(); }, { load: 0.9, reserve: 1.6, seed: 2 });
  put(c, lit, 14 * (beat ? 1.12 : 0.95));
  c.restore();
}

// ---------------------------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------------------------

function board(c: Ctx, w: number, h: number) {
  c.fillStyle = "#b9814c";
  c.fillRect(0, 0, w, h);
  const { lines, knots } = boardGrain(w, h);
  c.lineCap = "round";
  for (const { path, at } of lines) {
    c.strokeStyle = at % 4 === 1 ? "#b07a47" : at % 4 === 3 ? "#c8955f" : "#b9814c";
    c.lineWidth = 5 + rnd(at, 5) * 9;
    c.stroke(path);
  }
  for (const { path, at } of lines) {
    if (at % 2) continue;
    c.strokeStyle = "#8d5729";
    c.lineWidth = 1 + rnd(at, 2) * 1.6;
    c.setLineDash([80 + rnd(at, 6) * 160, 40 + rnd(at, 7) * 120]);
    c.stroke(path);
  }
  c.setLineDash([]);
  for (const { x, y, r } of knots)
    for (const [d, color] of [[1, "#a0652f"], [0.62, "#8a5227"], [0.3, "#6b3c1c"]] as const) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, r * d * 1.2, r * d * 0.7, 0.08, 0, TAU);
      c.fill();
    }
}

function backdrop(theme: FruitTheme, w: number, h: number, scale: number) {
  // Washes are soft: more than this many pixels would only cost time.
  const k = Math.min(scale, 1.25);
  const [layout, c] = blank(Math.floor(w * k), Math.floor(h * k), true);
  c.scale(k, k);
  const outlines: { box: { x0: number; y0: number; x1: number; y1: number } }[] = [];
  if (theme.background === "default") board(c, w, h);
  else
    paintBackdrop(
      livePen(c, {
        fill(g, color, box) {
          g.fill();
          const [bw, bh] = [box.x1 - box.x0, box.y1 - box.y0];
          if (color.alpha > 0.5 && bw > 16 && bh > 10 && bw < w * 0.5 && bh < h * 0.6) outlines.push({ box });
        },
        stroke: (g) => g.stroke(),
      }),
      plain(theme),
      w,
      h,
    );
  // The darker the subject, the more water: every board ends up light enough for the fruit to stand out.
  const [tiny, t] = blank(8, 8, true);
  t.drawImage(layout, 0, 0, tiny.width, tiny.height);
  const data = t.getImageData(0, 0, 8, 8).data;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
  const mean = Math.max(0.03, sum / 64 / 255);
  const load = Math.min(0.95, Math.max(0.24, Math.log(0.45 + mean * 0.4) / Math.log(Math.min(0.9, mean))));
  const { cloud } = water();
  const wet = painted(layout, {
    k,
    load,
    seed: theme.background.length,
    wobble: 1.5,
    edge: 0.7,
    spread: 0.4,
    opaque: true,
    vivid: mean < 0.25 ? 2 : 1.12,
    layers(x, y, rough) {
      // The wash stops short of the sheet's edge, where the brush left it.
      const torn = flow(cloud, x * 0.35 + 500, y * 0.35 + 500);
      const edge = Math.min(w / 2 - Math.abs(x), h / 2 - Math.abs(y)) + torn * 13 + rough * 1.5;
      if (edge < 7) return -3;
      const d = Math.max(0, 1 - (edge - 7) / 3) * load * 0.45;
      // Backruns: water crept back into the drying wash and left a crinkled line.
      const field = flow(cloud, x * 0.22 + 400, y * 0.22 + 300) + rough * 0.05;
      return d + (field > 0.3 ? -0.16 * load : Math.max(0, 1 - (0.3 - field) / 0.022) * 0.16 * load);
    },
  });
  const g = wet.getContext("2d")!;
  g.setTransform(k, 0, 0, k, 0, 0);
  pencil(
    g,
    k,
    (p) => {
      p.lineWidth = 1;
      // Construction marks around the things in the scene, and the frame of the picture.
      for (const { box } of outlines.slice(0, 40)) {
        const [mx, my, rx, ry] = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, (box.x1 - box.x0) / 2 + 2, (box.y1 - box.y0) / 2 + 2];
        p.beginPath();
        p.moveTo(mx - rx - 5, my + ry);
        p.lineTo(mx + rx + 4, my + ry + 1);
        p.moveTo(mx - rx, my - ry - 5);
        p.lineTo(mx - rx + 1, my + ry + 4);
        p.stroke();
      }
      if (theme.background === "default")
        for (const { path, at } of boardGrain(w, h).lines) if (at % 3 === 0) {
          p.setLineDash([120 + rnd(at, 1) * 200, 70 + rnd(at, 2) * 160]);
          p.stroke(path);
        }
      p.setLineDash([]);
      p.beginPath();
      for (const [x0, y0, x1, y1] of [[4, 9, w - 3, 8], [8, 3, 9, h - 4], [3, h - 9, w - 5, h - 8], [w - 8, 5, w - 9, h - 3]]) {
        p.moveTo(x0, y0);
        p.lineTo(x1, y1);
      }
      p.stroke();
    },
    0.5,
  );
  return wet;
}

// ---------------------------------------------------------------------------------------------
// Brush strokes and splashes
// ---------------------------------------------------------------------------------------------

/** Washes for moving parts: a thin layer with a darker dried edge. `bare` first lifts the color off the paper beneath. */
const washPen = (c: Ctx, bare: number, strength = 1) =>
  livePen(c, {
    fill(g, color) {
      if (bare) {
        g.strokeStyle = css(PAPER, Math.min(1, color.alpha * bare));
        g.lineWidth = 3.4;
        g.lineJoin = "round";
        g.stroke();
      }
      g.fillStyle = css(blend(color.rgb, PAPER, 0.06), Math.min(0.92, color.alpha * strength));
      g.fill();
      g.strokeStyle = css(blend(color.rgb, [40, 20, 70], 0.45), Math.min(1, color.alpha * strength * 0.85));
      g.lineWidth = 1.2;
      g.stroke();
    },
    stroke(g, color) {
      const width = g.lineWidth;
      if (bare) {
        g.strokeStyle = css(PAPER, Math.min(1, color.alpha * bare));
        g.lineWidth = width + 2.6;
        g.stroke();
      }
      g.lineWidth = width;
      g.strokeStyle = css(color.rgb, Math.min(1, color.alpha * strength));
      g.stroke();
    },
  });

const drop = (color: string, n: number, scale: number) =>
  sheet(`d|${color}|${n}`, 13, Math.min(scale, 2), (g) => {
    g.fillStyle = color;
    g.beginPath();
    if (n) {
      // A thrown drop with its tail behind it.
      g.moveTo(8, 0);
      g.bezierCurveTo(8, -6, 0, -4.5, -11, -0.6);
      g.bezierCurveTo(0, 4.5, 8, 6, 8, 0);
    } else g.arc(0, 0, 7.5, 0, TAU);
    g.fill();
  }, { load: 1.1, reserve: 1.4, seed: n + 3, wobble: 0.8, layers: (x, y) => (color.startsWith("rgb(") && light(toRgb(color)) < 0.25 ? 0 : Math.hypot(x + (n ? -3 : 2), y + 2.2) < 1.8 ? -2 : 0) });

export const watercolor: Technique = {
  backdrop,
  fruit,
  half,
  bomb,
  motion: (c, theme, w, h, now) => drawBackdropMotion(washPen(c, theme.background === "sakura" ? 0.8 : 0), plain(theme), w, h, now),
  blade(c, points, now, ms, theme) {
    const n = points.length;
    drawBlade(washPen(c, 1.4, 1.9), points, now, ms, plain(theme));
    if (n < 3) return;
    // Bristles ran dry along the stroke and left bare lines.
    c.lineCap = "round";
    c.strokeStyle = css(PAPER, 0.55);
    for (let b = -1; b <= 1; b += 2) {
      c.lineWidth = 0.8;
      c.setLineDash([9, 13]);
      c.beginPath();
      for (let i = Math.floor(n * 0.35); i < n; i += 1) {
        const [p, q] = [points[Math.max(0, i - 1)], points[Math.min(n - 1, i + 1)]];
        const long = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        const off = b * 2.4 * (i / n) * (1 - (now - points[i].t) / ms);
        c.lineTo(points[i].x - ((q.y - p.y) / long) * off, points[i].y + ((q.x - p.x) / long) * off);
      }
      c.stroke();
    }
    c.setLineDash([]);
  },
  juice(c, particles, theme, scale) {
    if (theme.juice !== "default" && theme.juice !== "ink") return drawJuice(washPen(c, 0.7, 2), particles.map((p) => ({ ...p, size: p.size * 1.25 })));
    particles.forEach((p, i) => {
      const speed = Math.hypot(p.vx, p.vy);
      const size = p.size * (0.75 + p.life * 0.7) * 2.1;
      c.save();
      c.globalAlpha = Math.min(1, p.life * 2.2);
      c.translate(p.x, p.y);
      c.rotate(Math.atan2(p.vy, p.vx));
      c.scale(size / 13, size / 13);
      put(c, drop(p.color, speed > 130 && i % 3 ? 1 : 0, scale), 13);
      c.restore();
    });
  },
  splats(c, splats, theme, scale) {
    if (theme.juice !== "default" && theme.juice !== "ink") {
      c.save();
      c.globalAlpha = 0.9;
      drawSplats(washPen(c, 0, 2), splats);
      c.restore();
      return;
    }
    for (const splat of splats) {
      const n = blotOf(splat);
      const color = theme.juice === "ink" ? "#2b2540" : mix(splat.color, "#d8303a", 0.08);
      const [r, g] = toRgb(color);
      const size = 58;
      const wet = sheet(`s|${color}|${n}`, size, Math.min(scale, 1.4), (s) => { s.scale(44, 44); s.fillStyle = color; s.fill(forms().blots[n]); }, { load: r > 230 && g > 190 ? 1.5 : 0.95, seed: n + 20, wobble: 1.6, edge: 1.3, layers: (x, y, rough) => { const d = Math.hypot(x - 6, y + 4) / 44 + rough * 0.12; return d < 0.3 ? -0.35 : Math.max(0, 1 - (d - 0.3) / 0.08) * 0.35; } });
      const grown = 0.8 + Math.min(1, (1 - splat.life) * 6) * 0.25;
      c.save();
      c.globalAlpha = Math.min(1, splat.life * 1.5) * 0.8;
      c.translate(splat.x, splat.y);
      c.rotate(splat.blobs[0].rot);
      c.scale(grown, grown);
      put(c, wet, size);
      c.restore();
    }
  },
};
