import { mix, toRgb, withAlpha } from "./engine";
import { blank, pictures, rnd, TAU, type Ctx } from "./fruit-kit";
import type { FruitTheme } from "./fruit-look";

/**
 * The surfaces of Fruit Slice's standard look, painted once per size: a ground worked out point by point, things lying
 * at the edges, and light over all of it. The middle stays calm, because that is where the fruit flies.
 */

type Rgb = [number, number, number];
const N = 256;
let field: Float32Array | null = null;

/** Cloudy noise from 0 to 1 that repeats every 256 steps, read between its points. */
function noise(x: number, y: number) {
  if (!field) {
    field = new Float32Array(N * N);
    let low = 9;
    let high = -9;
    for (const [cells, amount] of [[8, 1], [16, 0.55], [32, 0.3], [64, 0.17], [128, 0.09]]) {
      const at = (cx: number, cy: number) => rnd((cx % cells) * 57 + (cy % cells) * 131 + 1, cells);
      const cell = N / cells;
      for (let py = 0; py < N; py += 1)
        for (let px = 0; px < N; px += 1) {
          const [gx, gy] = [Math.floor(px / cell), Math.floor(py / cell)];
          let [fx, fy] = [(px % cell) / cell, (py % cell) / cell];
          fx = fx * fx * (3 - 2 * fx);
          fy = fy * fy * (3 - 2 * fy);
          field[py * N + px] += ((at(gx, gy) * (1 - fx) + at(gx + 1, gy) * fx) * (1 - fy) + (at(gx, gy + 1) * (1 - fx) + at(gx + 1, gy + 1) * fx) * fy) * amount;
        }
    }
    for (const v of field) {
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    for (let i = 0; i < field.length; i += 1) field[i] = (field[i] - low) / (high - low);
  }
  const [gx, gy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - gx, y - gy];
  const [x0, x1, y0, y1] = [gx & 255, (gx + 1) & 255, (gy & 255) << 8, ((gy + 1) & 255) << 8];
  return (field[y0 | x0] * (1 - fx) + field[y0 | x1] * fx) * (1 - fy) + (field[y1 | x0] * (1 - fx) + field[y1 | x1] * fx) * fy;
}

const ramp = (v: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const fract = (v: number) => v - Math.floor(v);

/** Every point of the ground: `paint` starts from `out` and changes it. */
function ground(c: Ctx, w: number, h: number, k: number, paint: (x: number, y: number, out: Rgb) => void) {
  const [canvas, g] = blank(w * k, h * k);
  const image = g.createImageData(canvas.width, canvas.height);
  const out: Rgb = [0, 0, 0];
  for (let y = 0, i = 0; y < canvas.height; y += 1)
    for (let x = 0; x < canvas.width; x += 1, i += 4) {
      paint(x / k, y / k, out);
      image.data[i] = out[0];
      image.data[i + 1] = out[1];
      image.data[i + 2] = out[2];
      image.data[i + 3] = 255;
    }
  g.putImageData(image, 0, 0);
  c.imageSmoothingQuality = "high";
  c.drawImage(canvas, 0, 0, w, h);
}
const put = (out: Rgb, to: Rgb, t: number) => {
  for (let i = 0; i < 3; i += 1) out[i] += (to[i] - out[i]) * t;
};
const set = (out: Rgb, to: Rgb) => {
  out[0] = to[0];
  out[1] = to[1];
  out[2] = to[2];
};
const times = (out: Rgb, v: number) => {
  for (let i = 0; i < 3; i += 1) out[i] *= v;
};
const inks = <T extends Record<string, string>>(colors: T) => Object.fromEntries(Object.entries(colors).map(([name, color]) => [name, toRgb(color)])) as Record<keyof T, Rgb>;

/** The nine points around the last cell asked for, per cell size: neighbors on the ground share them. */
const around = new Map<number, { gx: number; gy: number; points: Float64Array }>();

/** Distance to the nearest and second nearest point of a loose grid, and which cell it was. */
function cells(x: number, y: number, size: number) {
  const u = x / size;
  const v = y / size;
  const gx = Math.floor(u);
  const gy = Math.floor(v);
  let near = around.get(size);
  if (!near) around.set(size, (near = { gx: NaN, gy: NaN, points: new Float64Array(27) }));
  const { points } = near;
  if (near.gx !== gx || near.gy !== gy) {
    near.gx = gx;
    near.gy = gy;
    for (let k = 0; k < 9; k += 1) {
      const [px, py] = [gx + (k % 3) - 1, gy + Math.floor(k / 3) - 1];
      const n = px * 71 + py * 193;
      points[k * 3] = px + 0.12 + rnd(n, 1) * 0.76;
      points[k * 3 + 1] = py + 0.12 + rnd(n, 2) * 0.76;
      points[k * 3 + 2] = n;
    }
  }
  let a = 81;
  let b = 81;
  let id = 0;
  for (let k = 0; k < 27; k += 3) {
    const dx = points[k] - u;
    const dy = points[k + 1] - v;
    const d = dx * dx + dy * dy;
    if (d < a) {
      b = a;
      a = d;
      id = points[k + 2];
    } else if (d < b) b = d;
  }
  return { a: Math.sqrt(a), b: Math.sqrt(b), id };
}

// ---------------------------------------------------------------------------------------------
// Things and light
// ---------------------------------------------------------------------------------------------

/** Painted very small and drawn up large: soft all over. */
function blurred(c: Ctx, w: number, h: number, size: number, op: GlobalCompositeOperation, alpha: number, draw: (g: Ctx) => void) {
  let [canvas, g] = blank(w / size, h / size);
  g.scale(canvas.width / w, canvas.height / h);
  draw(g);
  while (canvas.width < w / 3) {
    const [bigger, b] = blank(canvas.width * 2, canvas.height * 2);
    b.imageSmoothingQuality = "high";
    b.drawImage(canvas, 0, 0, bigger.width, bigger.height);
    [canvas, g] = [bigger, b];
  }
  c.save();
  c.globalCompositeOperation = op;
  c.globalAlpha = alpha;
  c.drawImage(canvas, 0, 0, w, h);
  c.restore();
}

function glow(c: Ctx, x: number, y: number, r: number, color: string, alpha: number, op: GlobalCompositeOperation = "lighter") {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, a] of [[0, 1], [0.25, 0.62], [0.55, 0.2], [1, 0]]) g.addColorStop(at, withAlpha(color, a * alpha));
  c.save();
  c.globalCompositeOperation = op;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

/** Warm where the lamp stands, dark toward the far corner. */
function lamp(c: Ctx, w: number, h: number, warm: string, strength: number, dark = 0.5) {
  glow(c, w * 0.24, h * 0.16, Math.max(w, h) * 0.75, warm, strength, "soft-light");
  const g = c.createRadialGradient(w * 0.42, h * 0.4, h * 0.3, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.6);
  g.addColorStop(0, "rgba(22,6,34,0)");
  g.addColorStop(1, `rgba(22,6,34,${dark})`);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

/** Paints `draw` on a sheet of its own first, so its parts throw one shadow together and none on each other. */
function together(c: Ctx, w: number, h: number, height: number, draw: (g: Ctx) => void) {
  const k = c.getTransform().a;
  const [canvas, g] = blank(w * k, h * k);
  g.scale(k, k);
  g.lineCap = g.lineJoin = "round";
  draw(g);
  lying(c, height, () => c.drawImage(canvas, 0, 0, w, h));
}

/** Runs `draw` with a soft shadow below and to the right of everything it paints. */
function lying(c: Ctx, height: number, draw: () => void, dark = 0.45) {
  const k = c.getTransform().a;
  c.save();
  c.shadowColor = `rgba(20,5,28,${dark})`;
  c.shadowBlur = height * 1.6 * k;
  c.shadowOffsetX = height * 0.55 * k;
  c.shadowOffsetY = height * 0.85 * k;
  draw();
  c.restore();
}

const dot = (c: Ctx, x: number, y: number, rx: number, color: string | CanvasGradient, ry = rx, turn = 0) => {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  c.fill();
};

/** One leaf: two halves, the far one darker, with ribs. */
function leaf(c: Ctx, x: number, y: number, long: number, wide: number, turn: number, color: string, ribs = 4) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  for (const side of [-1, 1]) {
    c.fillStyle = side < 0 ? mix(color, "#fff2b0", 0.2) : mix(color, "#12283f", 0.3);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(long * 0.25, side * wide, long * 0.7, side * wide * 0.8, long, 0);
    c.quadraticCurveTo(long * 0.5, long * 0.02, 0, 0);
    c.fill();
  }
  c.shadowColor = "transparent";
  c.strokeStyle = withAlpha(mix(color, "#fff8d0", 0.5), 0.7);
  c.lineWidth = Math.max(0.5, wide * 0.07);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(long * 0.96, 0);
  for (let i = 1; i <= ribs; i += 1)
    for (const side of [-1, 1]) {
      c.moveTo((i / (ribs + 1)) * long * 0.9, 0);
      c.lineTo((i / (ribs + 1)) * long * 0.9 + long * 0.13, side * wide * 0.48);
    }
  c.stroke();
  c.restore();
}

/** A fern frond bending over, leaflets in pairs. */
function frond(c: Ctx, x: number, y: number, long: number, turn: number, bend: number, color: string) {
  let [px, py, a] = [x, y, turn];
  const n = 22;
  const path: [number, number, number][] = [];
  for (let i = 0; i <= n; i += 1) {
    path.push([px, py, a]);
    a += bend / n;
    px += Math.cos(a) * (long / n);
    py += Math.sin(a) * (long / n);
  }
  c.strokeStyle = mix(color, "#3a2410", 0.4);
  c.lineWidth = 2;
  c.beginPath();
  for (const [sx, sy] of path) c.lineTo(sx, sy);
  c.stroke();
  path.forEach(([sx, sy, sa], i) => {
    const size = long * 0.24 * Math.sin(((i + 2) / (n + 3)) * Math.PI) ** 0.8;
    for (const side of [-1, 1]) {
      const la = sa + side * 1.15;
      c.fillStyle = mix(color, side < 0 ? "#e8f59a" : "#0b2a34", 0.16 + rnd(i, side + 2) * 0.16);
      c.beginPath();
      c.moveTo(sx, sy);
      c.quadraticCurveTo(sx + Math.cos(la - 0.35) * size * 0.6, sy + Math.sin(la - 0.35) * size * 0.6, sx + Math.cos(la) * size, sy + Math.sin(la) * size);
      c.quadraticCurveTo(sx + Math.cos(la + 0.35) * size * 0.5, sy + Math.sin(la + 0.35) * size * 0.5, sx, sy);
      c.fill();
    }
  });
}

/** Shadow of leaves and twigs outside the picture. */
function shade(c: Ctx, w: number, h: number, seed: number, alpha: number, color = "#2a0f3a") {
  blurred(c, w, h, 7, "multiply", alpha, (g) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = g.fillStyle = color;
    for (let b = 0; b < 5; b += 1) {
      const [x, y, a] = [w * (0.02 + rnd(b, seed) * 0.5) + (b % 2) * w * 0.45, -30, 0.7 + rnd(b, seed + 1) * 1.6];
      const long = h * (0.3 + rnd(b, seed + 2) * 0.35);
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
      g.stroke();
      for (let i = 0; i < 16; i += 1) {
        const t = 0.15 + (i / 16) * 0.95;
        const la = a + (i % 2 ? 1 : -1) * (0.7 + rnd(i, seed + b) * 0.5);
        g.beginPath();
        g.ellipse(x + Math.cos(a) * long * t + Math.cos(la) * 24, y + Math.sin(a) * long * t + Math.sin(la) * 24, 27, 11, la, 0, TAU);
        g.fill();
      }
    }
  });
}

/** Window light: slanted panes. */
function panes(c: Ctx, w: number, h: number, color: string, alpha: number) {
  blurred(c, w, h, 5, "soft-light", alpha, (g) => {
    g.fillStyle = color;
    g.transform(1, 0.16, -0.42, 1, w * 0.3, -h * 0.06);
    for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) g.fillRect(i * w * 0.2, j * h * 0.27, w * 0.178, h * 0.24);
  });
}

function blossom(c: Ctx, x: number, y: number, r: number, turn: number, tone: string) {
  for (let i = 0; i < 5; i += 1) {
    const a = turn + (i / 5) * TAU;
    c.fillStyle = mix(tone, i % 2 ? "#ffffff" : "#e86a9a", i % 2 ? 0.35 : 0.12);
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x + Math.cos(a - 0.7) * r, y + Math.sin(a - 0.7) * r, x + Math.cos(a - 0.35) * r * 1.25, y + Math.sin(a - 0.35) * r * 1.25, x + Math.cos(a) * r * 0.98, y + Math.sin(a) * r * 0.98);
    c.bezierCurveTo(x + Math.cos(a + 0.35) * r * 1.25, y + Math.sin(a + 0.35) * r * 1.25, x + Math.cos(a + 0.7) * r, y + Math.sin(a + 0.7) * r, x, y);
    c.fill();
  }
  dot(c, x, y, r * 0.2, "#c23a6a");
  for (let i = 0; i < 6; i += 1) dot(c, x + Math.cos(turn + i) * r * 0.36, y + Math.sin(turn + i) * r * 0.36, r * 0.06, "#ffd76a");
}

// ---------------------------------------------------------------------------------------------
// The surfaces
// ---------------------------------------------------------------------------------------------

type Scene = (c: Ctx, w: number, h: number, k: number) => void;

/** Sawn wood: planks along x with rings, fibres and knots. */
function wood(c: Ctx, w: number, h: number, k: number, plank: number, colors: [string, string, string]) {
  const [light, mid, dark] = colors.map(toRgb);
  ground(c, w, h, k, (x, y, out) => {
    const row = Math.floor(y / plank);
    const [ox, tone] = [rnd(row, 3) * 900, rnd(row, 4)];
    let gy = y;
    let ring = 0;
    for (let i = 0; i < 2; i += 1) {
      // The grain bends around a knot.
      const [kx, ky] = [w * rnd(row * 2 + i, 6), (row + 0.25 + rnd(row * 2 + i, 7) * 0.5) * plank];
      if (rnd(row * 2 + i, 8) < 0.45) continue;
      const d = Math.hypot((x - kx) / 2.6, y - ky);
      gy += Math.sign(y - ky) * 13 * Math.exp(-d / 13);
      ring = Math.max(ring, 1 - d / 9);
    }
    const flow = noise((x + ox) / 9, gy / 3.2 + row * 40);
    const rings = fract(flow * 5.5 + gy / 34 + noise((x + ox) / 40, row * 9) * 2.2);
    set(out, mid);
    put(out, light, ramp(rings, 0.1, 0.75) * 0.62 * (0.55 + tone * 0.6));
    put(out, dark, (1 - ramp(rings, 0, 0.12)) * 0.42 + ramp(rings, 0.86, 1) * 0.42);
    const fibre = noise((x + ox) / 5, gy * 2.3);
    put(out, fibre > 0.5 ? light : dark, Math.abs(fibre - 0.5) * 0.62);
    if (ring > 0) put(out, dark, ramp(ring, 0, 0.7) * (0.65 + 0.3 * Math.sin(ring * 22)));
    const seam = Math.min(fract(y / plank), 1 - fract(y / plank)) * plank;
    put(out, dark, (1 - ramp(seam, 0.6, 2.6)) * 0.92);
    if (fract(y / plank) * plank < 5) put(out, light, (1 - ramp(Math.abs(seam - 3.2), 0, 1.4)) * 0.3);
    times(out, 0.93 + tone * 0.14);
  });
}

const board: Scene = (c, w, h, k) => {
  wood(c, w, h, k, h / 4, ["#c98a4e", "#9a5f34", "#4e2717"]);
  // Old knife marks, all worn the same way.
  c.lineCap = "round";
  for (let i = 0; i < 46; i += 1) {
    const [x, y, a, long] = [w * (0.12 + rnd(i, 1) * 0.76), h * (0.14 + rnd(i, 2) * 0.72), -0.5 + rnd(i, 3) * 0.7, 26 + rnd(i, 4) * 70];
    for (const [d, color] of [[0, "rgba(48,18,14,.34)"], [1.1, "rgba(255,214,160,.2)"]] as const) {
      c.strokeStyle = color;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x, y + d);
      c.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long + d);
      c.stroke();
    }
  }
  // The groove that catches the juice.
  for (const [d, color, wide] of [[0, "rgba(46,18,14,.72)", 11], [2.6, "rgba(255,206,146,.36)", 3.4], [-2.8, "rgba(26,8,10,.4)", 4]] as const) {
    c.strokeStyle = color;
    c.lineWidth = wide;
    c.beginPath();
    c.roundRect(26 + d, 26 + d, w - 52, h - 52, 34);
    c.stroke();
  }
  lamp(c, w, h, "#ffd9a0", 0.62, 0.52);
  panes(c, w, h, "#ffe2b0", 0.8);
  shade(c, w, h, 5, 0.42);
  // Herbs left at the corners.
  for (const [x, y, turn, size] of [[-6, h + 8, -0.75, 1.1], [w + 8, 4, 2.3, 0.95]] as const)
    lying(c, 9, () => {
      for (let i = 8; i >= 0; i -= 1) {
        const [px, py] = [x + Math.cos(turn) * i * 13 * size, y + Math.sin(turn) * i * 13 * size];
        for (const side of [-1, 1]) leaf(c, px, py, (40 - i * 2.4) * size, (13 - i * 0.7) * size, turn + side * (0.95 - i * 0.05), i % 3 ? "#4f8f3a" : "#6aa845");
      }
    });
};

const picnic: Scene = (c, w, h, k) => {
  const { cream, red, deep } = inks({ cream: "#f3e3cf", red: "#c4343c", deep: "#8e1a2c" });
  ground(c, w, h, k, (x0, y0, out) => {
    const [x, y] = [x0 * 0.985 + y0 * 0.17, y0 * 0.985 - x0 * 0.17];
    const fold = noise(x / 13 + 30, y / 9) * 0.6 + noise(x / 30, y / 26 + 80) * 0.4;
    const [bx, by] = [x + fold * 16, y + fold * 12];
    const [a, b] = [fract(bx / 92) < 0.5, fract(by / 92) < 0.5];
    set(out, a && b ? deep : a || b ? red : cream);
    // Over and under: threads of the other color show through half-tinted squares.
    const weave = Math.sin(bx * 2.1) * Math.sin(by * 2.1);
    if (a !== b) put(out, cream, ramp(Math.sin((bx + by) * 1.5), 0.05, 0.6) * 0.34);
    times(out, 0.95 + weave * 0.09);
    const stripe = Math.min(Math.abs(fract(bx / 92) - 0.75), Math.abs(fract(by / 92) - 0.75)) * 92;
    if (stripe < 1.6) put(out, red, 0.5);
    times(out, 0.74 + ramp(fold, 0.24, 0.72) * 0.36);
  });
  // The cloth ends before the meadow does.
  const meadow = (px: number, py: number, dir: number) => {
    c.save();
    c.translate(px, py);
    c.scale(dir, dir);
    const hem = () => {
      c.beginPath();
      c.moveTo(-10, -10);
      c.lineTo(w * 0.36, -10);
      c.bezierCurveTo(w * 0.24, 34, w * 0.1, 40, 44, h * 0.2);
      c.bezierCurveTo(30, h * 0.28, 8, h * 0.36, -10, h * 0.4);
      c.closePath();
    };
    hem();
    c.fillStyle = "#35602c";
    c.fill();
    c.strokeStyle = "rgba(24,8,20,.5)";
    c.lineWidth = 5;
    c.stroke();
    c.clip();
    for (let i = 0; i < 420; i += 1) {
      const [x, y] = [rnd(i, 1) * w * 0.36, rnd(i, 2) * h * 0.4];
      const [a, long] = [-1.6 + (rnd(i, 3) - 0.5) * 1.8, 16 + rnd(i, 4) * 22];
      c.strokeStyle = ["#4f8a36", "#6da63f", "#2c5a2e", "#8fbf4e"][i % 4];
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * long * 0.4, y + Math.sin(a) * long * 0.7, x + Math.cos(a) * long, y + Math.sin(a) * long);
      c.stroke();
    }
    for (let i = 0; i < 7; i += 1) {
      const [x, y] = [14 + rnd(i, 7) * w * 0.2, 10 + rnd(i, 8) * h * 0.2];
      for (let p = 0; p < 10; p += 1) dot(c, x + Math.cos((p / 10) * TAU) * 6.5, y + Math.sin((p / 10) * TAU) * 6.5, 4.6, p % 2 ? "#ffffff" : "#e9e6f4", 2, (p / 10) * TAU);
      dot(c, x, y, 3.6, "#ffc93a");
    }
    c.restore();
  };
  meadow(0, 0, 1);
  meadow(w, h, -1);
  shade(c, w, h, 11, 0.62, "#3a1a4a");
  lamp(c, w, h, "#fff0b8", 0.55, 0.44);
};

const bamboo: Scene = (c, w, h, k) => {
  const { light, mid, dark, gap } = inks({ light: "#c9c07a", mid: "#8a8f47", dark: "#3f4a26", gap: "#17140f" });
  const pole = 40;
  ground(c, w, h, k, (x, y, out) => {
    const i = Math.floor(x / pole);
    const u = fract(x / pole) * 2 - 1;
    const knot = 150 + rnd(i, 3) * 60;
    const along = fract((y + rnd(i, 4) * 200) / knot) * knot;
    const joint = Math.min(along, knot - along);
    const wide = 0.9 + 0.07 * (1 - ramp(joint, 0, 9));
    if (Math.abs(u) > wide) return set(out, gap);
    const v = u / wide;
    const round = Math.sqrt(1 - v * v);
    set(out, mid);
    put(out, light, ramp(round * 0.75 - v * 0.5, 0.25, 1.1) * 0.95);
    put(out, dark, ramp(v * 0.8 - round * 0.35, -0.2, 0.75) * 0.95);
    // Dry fibres and pale dust under each joint.
    const fibre = noise(x * 1.7 + i * 30, y / 22);
    put(out, fibre > 0.5 ? light : dark, Math.abs(fibre - 0.5) * 0.6);
    put(out, light, (1 - ramp(Math.abs(along - 7), 0, 6)) * 0.4);
    put(out, dark, (1 - ramp(joint, 0.8, 2.6)) * 0.85);
    times(out, 0.78 + rnd(i, 5) * 0.34);
  });
  // Rope lashing holds the poles.
  for (const y of [70, h - 70])
    lying(c, 6, () => {
      for (let i = -1; i * pole < w + pole; i += 1)
        for (let n = 0; n < 3; n += 1) {
          const [x, yy] = [i * pole + pole / 2, y + n * 9 - 9 + Math.sin(i * 1.7) * 1.5];
          const g = c.createLinearGradient(0, yy - 5, 0, yy + 5);
          g.addColorStop(0, "#e9c88a");
          g.addColorStop(1, "#7a4f2a");
          c.fillStyle = g;
          c.beginPath();
          c.roundRect(x - pole * 0.62, yy - 4.4, pole * 1.24, 8.8, 4.4);
          c.fill();
          c.save();
          c.shadowColor = "transparent";
          c.strokeStyle = "rgba(78,40,20,.55)";
          c.lineWidth = 1.2;
          c.beginPath();
          for (let s = -5; s <= 5; s += 1) {
            c.moveTo(x + s * 4.4 - 2, yy + 4);
            c.lineTo(x + s * 4.4 + 2, yy - 4);
          }
          c.stroke();
          c.restore();
        }
    });
  shade(c, w, h, 23, 0.6, "#1d1a3a");
  lamp(c, w, h, "#ffe9a8", 0.5, 0.62);
  for (const [x, y, dir] of [[w + 6, -4, -1], [-6, h * 0.62, 1]] as const)
    lying(c, 14, () => {
      for (let i = 0; i < 13; i += 1) {
        const a = dir > 0 ? -0.9 + rnd(i, 4) * 2 : 1.6 + rnd(i, 4) * 1.7;
        leaf(c, x + Math.cos(a) * i * 3, y + Math.sin(a) * i * 3, 74 + rnd(i, 5) * 56, 8, a, i % 2 ? "#5f9440" : "#86b04c", 0);
      }
    });
};

const marble: Scene = (c, w, h, k) => {
  const { base, cloud, white, gold, sun } = inks({ base: "#1c1a26", cloud: "#3b3650", white: "#cfcbe2", gold: "#c8923a", sun: "#ffe2a0" });
  const slab = Math.max(260, w / 3);
  ground(c, w, h, k, (x, y, out) => {
    const id = Math.floor(x / slab) * 7 + Math.floor(y / (h / 2)) * 3;
    const [ox, oy] = [x + id * 173, y + id * 91];
    const [warpX, warpY] = [noise(ox / 8, oy / 8) * 46, noise(ox / 8 + 90, oy / 8 + 40) * 46];
    set(out, base);
    put(out, cloud, ramp(noise((ox + warpX) / 6, (oy + warpY) / 6), 0.38, 0.85) * 0.8);
    const vein = (scale: number, shift: number, sharp: number) => Math.max(0, 1 - Math.abs(noise((ox + warpX) / scale + shift, (oy + warpY) / (scale * 0.62)) - 0.5) * sharp);
    put(out, white, vein(15, 7, 60) ** 2 * 0.3 + vein(9, 60, 26) ** 3 * 0.1);
    const rich = vein(16, 130, 40) ** 2 * ramp(noise(ox / 20, oy / 20 + 60), 0.42, 0.62);
    put(out, gold, rich * 0.95);
    put(out, sun, rich ** 4 * 0.6);
    // Brass strips between the slabs.
    const seam = Math.min(Math.abs(fract(x / slab + 0.5) - 0.5) * slab, Math.abs(y - h / 2));
    if (x > 4 && x < w - 4 && seam < 2.6) put(out, gold, 0.9 - seam * 0.16);
    else if (seam < 4.4) times(out, 0.6);
  });
  blurred(c, w, h, 6, "screen", 0.24, (g) => {
    // The room's windows on the polish.
    g.fillStyle = "#b9b4ff";
    g.transform(1, 0.1, -0.5, 1, w * 0.36, 0);
    for (let i = 0; i < 2; i += 1) g.fillRect(i * w * 0.17, -20, w * 0.15, h * 0.62);
  });
  lamp(c, w, h, "#ffd9a8", 0.5, 0.5);
};

const beach: Scene = (c, w, h, k) => {
  const { sand, pale, wet, sea, lagoon, deep, foam } = inks({ sand: "#dcb67c", pale: "#f3dcab", wet: "#a87a50", sea: "#2f9fb0", lagoon: "#7fd6cc", deep: "#14607f", foam: "#fbfdf6" });
  const shoreAt = (x: number) => h * 0.2 + Math.sin(x / 120 + 1) * 16 + noise(x / 9, 3) * 34 - (x / w - 0.5) * 46;
  ground(c, w, h, k, (x, y, out) => {
    const d = y - shoreAt(x);
    if (d < 0) {
      set(out, sea);
      put(out, lagoon, ramp(d, -86, -4) * 0.9);
      put(out, deep, ramp(-d, 60, 170) * 0.8);
      // Light dancing on the bottom.
      const net = Math.abs(noise(x / 5 + noise(x / 9, y / 9) * 9, y / 3.4) - 0.5);
      put(out, foam, (1 - ramp(net, 0.0, 0.055)) * 0.42);
      const crest = Math.abs(d + 46 + noise(x / 7, 60) * 22);
      put(out, foam, (1 - ramp(crest, 0, 6)) * 0.7);
    } else {
      set(out, sand);
      const wave = Math.sin(y / 5.2 + noise(x / 16, y / 16) * 15 + x / 80);
      put(out, pale, ramp(wave, -0.1, 1) * 0.6);
      put(out, wet, ramp(-wave, 0.35, 1) * 0.28);
      const grain = rnd(Math.floor(x * 1.3) + Math.floor(y * 1.3) * 911, 3);
      times(out, 0.93 + grain * 0.13);
      put(out, wet, (1 - ramp(d, 14, 74)) * 0.72);
      put(out, lagoon, (1 - ramp(d, 6, 50)) * 0.14);
    }
    const lace = noise(x / 2.6, y / 2.6);
    put(out, foam, (1 - ramp(Math.abs(d - 4), 3, 13)) * (lace > 0.42 ? 0.95 : 0.35));
    if (d > 10 && d < 34 && Math.abs(lace - 0.5) < 0.035) put(out, foam, 0.55);
  });
  // Shells, a starfish and pebbles, washed up at the sides.
  const shells: [number, number, number, number][] = [[w * 0.07, h * 0.54, 17, 0.5], [w * 0.94, h * 0.62, 20, -0.7], [w * 0.9, h * 0.93, 14, 0.2], [w * 0.16, h * 0.92, 12, 2]];
  lying(c, 5, () => {
    for (const [x, y, r, turn] of shells) {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      for (let i = 0; i < 9; i += 1) {
        const a = Math.PI * (1.12 + (i / 8) * 0.76);
        dot(c, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.58, i % 2 ? "#f7cdbb" : "#e3937f", r * 0.17, a);
      }
      dot(c, 0, 0, r * 0.24, "#c9705f");
      c.restore();
    }
    c.save();
    c.translate(w * 0.05, h * 0.8);
    c.fillStyle = "#e0673c";
    c.beginPath();
    for (let i = 0; i < 40; i += 1) {
      const a = (i / 40) * TAU;
      const d = 14 + 19 * Math.max(0, Math.cos(a * 2.5)) ** 0.001 * (0.5 + 0.5 * Math.cos(a * 5)) ** 1.6;
      c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    c.fill();
    c.shadowColor = "transparent";
    for (let i = 0; i < 5; i += 1) for (let n = 0; n < 5; n += 1) dot(c, Math.cos((i / 5) * TAU) * (5 + n * 5), Math.sin((i / 5) * TAU) * (5 + n * 5), 1.7 - n * 0.16, "#ffc79a");
    c.restore();
    for (let i = 0; i < 20; i += 1) dot(c, w * (i % 2 ? 0.02 + rnd(i, 1) * 0.12 : 0.88 + rnd(i, 1) * 0.11), h * (0.45 + rnd(i, 2) * 0.52), 2 + rnd(i, 3) * 3.6, ["#8f7f78", "#efe2cd", "#6f6470"][i % 3], 1.6 + rnd(i, 3) * 2.4, rnd(i) * 3);
  });
  // A palm leans over the beach.
  blurred(c, w, h, 5, "multiply", 0.5, (g) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#4a3a78";
    for (let i = 0; i < 9; i += 1) {
      const a = 1.7 + (i / 8) * 1.75;
      for (let n = 0; n < 15; n += 1) {
        const [d, long] = [34 + n * h * 0.038, 46 * Math.sin(((n + 2) / 18) * Math.PI)];
        const [px, py] = [w * 1.03 + Math.cos(a + n * 0.02) * d, h * 0.34 + Math.sin(a + n * 0.02) * d];
        // Leaflets on both sides of the rib, swept toward its tip.
        for (const side of [-1, 1]) {
          const la = a + n * 0.02 + side * 0.5;
          g.beginPath();
          g.ellipse(px + Math.cos(la) * long * 0.5, py + Math.sin(la) * long * 0.5, long * 0.55, 4.6, la, 0, TAU);
          g.fill();
        }
      }
    }
  });
  lamp(c, w, h, "#fff2c0", 0.4, 0.3);
};

const sakura: Scene = (c, w, h, k) => {
  const { deep, water, sky, moon, stone, moss } = inks({ deep: "#141c3f", water: "#2c3a6b", sky: "#8a5a94", moon: "#ffe0c2", stone: "#5a5470", moss: "#4a6a4c" });
  const [mx, my] = [w * 0.6, h * 0.52];
  ground(c, w, h, k, (x, y, out) => {
    const wave = Math.sin(y / 5 + noise(x / 12, y / 8) * 9) * 4;
    set(out, deep);
    put(out, water, ramp(noise((x + wave) / 14, y / 5), 0.3, 0.75) * 0.85);
    put(out, sky, ramp(noise((x + wave * 3) / 30 + 50, y / 12), 0.42, 0.8) * 0.55 * (1 - y / h) + 0.05);
    // The moon breaks up on the water.
    const d = Math.hypot(x + wave * (1 + Math.abs(y - my) / 40) - mx, (y - my) * 0.95);
    put(out, moon, (1 - ramp(d, 50, 74)) * (0.3 + 0.5 * ramp(Math.sin(y / 3.4 + noise(x / 9, y / 9) * 6), -0.9, 0.2)));
    put(out, moon, (1 - ramp(d, 60, 260)) * 0.17);
    for (const [rx, ry, s] of [[w * 0.24, h * 0.7, 9], [w * 0.82, h * 0.3, 7]]) {
      const ring = Math.hypot(x - rx, (y - ry) * 1.7);
      put(out, moon, Math.max(0, Math.sin(ring / s * 2)) ** 4 * (1 - ramp(ring, 20, 88)) * 0.3);
    }
    // Stones of the bank along the lower edge.
    const bank = h - 44 - noise(x / 16, 9) * 46 + Math.abs(x - w * 0.5) * -0.05;
    if (y > bank) {
      const { a, b, id } = cells(x, y, 46);
      set(out, stone);
      times(out, 0.55 + rnd(id) * 0.4 + ramp(0.6 - a, 0, 0.6) * 0.4);
      put(out, moss, ramp(noise(x / 6, y / 6), 0.5, 0.7) * 0.7);
      put(out, deep, 1 - ramp(b - a, 0.02, 0.14));
    } else if (y > bank - 5) put(out, moon, 0.2);
  });
  // Two carp just under the surface.
  for (const [x, y, turn, tone] of [[w * 0.34, h * 0.42, 0.5, "#ff8d5c"], [w * 0.84, h * 0.66, 3.5, "#ffe9dc"]] as const) {
    c.save();
    c.globalAlpha = 0.5;
    c.translate(x, y);
    c.rotate(turn);
    c.fillStyle = tone;
    c.beginPath();
    c.moveTo(44, 0);
    c.bezierCurveTo(30, -17, -10, -14, -36, -2);
    c.quadraticCurveTo(-52, -16, -66, -17);
    c.quadraticCurveTo(-56, 0, -64, 15);
    c.quadraticCurveTo(-50, 10, -36, 3);
    c.bezierCurveTo(-10, 15, 30, 17, 44, 0);
    c.fill();
    for (const s of [-1, 1]) dot(c, 12, s * 15, 13, tone, 5, s * 0.8 + Math.PI * 0.9);
    c.fillStyle = tone === "#ffe9dc" ? "#e8583a" : "#fff1e4";
    for (const [px, r] of [[20, 9], [-6, 8], [-26, 4]]) dot(c, px, (px % 5) - 1, r, c.fillStyle as string, r * 0.7);
    c.restore();
  }
  lamp(c, w, h, "#ffb3cf", 0.4, 0.42);
  // Branches in from both upper corners, heavy with blossom.
  together(c, w, h, 15, (g) => {
    for (const [sx, dir] of [[-10, 1], [w + 10, -1]] as const) {
      const flowers: [number, number, number, number, string][] = [];
      const twig = (x: number, y: number, a: number, long: number, wide: number, seed: number) => {
        const [ex, ey] = [x + Math.cos(a) * long, y + Math.sin(a) * long];
        g.strokeStyle = "#38202c";
        g.lineWidth = wide;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + Math.cos(a - 0.3) * long * 0.5, y + Math.sin(a - 0.3) * long * 0.5, ex, ey);
        g.stroke();
        g.strokeStyle = "rgba(214,150,150,.35)";
        g.lineWidth = wide * 0.24;
        g.stroke();
        if (wide > 2) for (const [n, turn] of [-0.62, 0.05, 0.5].entries()) twig(ex, ey, a + turn * dir, long * (0.6 + rnd(seed, n) * 0.24), wide * 0.55, seed * 3 + n + 1);
        for (let i = 0; i < 3; i += 1) {
          const t = 0.2 + rnd(seed + i, 5) * 0.8;
          flowers.push([x + (ex - x) * t + (rnd(seed + i, 6) - 0.5) * 24, y + (ey - y) * t + (rnd(seed + i, 7) - 0.5) * 24, 6 + rnd(seed + i, 8) * 7, rnd(i, seed) * 6, ["#ffc4da", "#ff9ec2", "#ffe0ec"][(seed + i) % 3]]);
        }
      };
      twig(sx, 26, dir > 0 ? 0.3 : Math.PI - 0.3, w * 0.1, 13, dir > 0 ? 3 : 8);
      for (const [x, y, r, turn, tone] of flowers) blossom(g, x, y, r, turn, tone);
    }
  });
};

const market: Scene = (c, w, h, k) => {
  const { night, plum, street, lampish } = inks({ night: "#0f0b22", plum: "#3a1c46", street: "#241630", lampish: "#ffa94a" });
  const curb = h * 0.82;
  ground(c, w, h, k, (x, y, out) => {
    set(out, night);
    put(out, plum, ramp(y / h, 0.1, 0.8) * 0.8 + noise(x / 20, y / 20) * 0.18);
    if (y < curb) return;
    // Wet paving stones with the lights in them.
    const row = Math.floor((y - curb) / 17);
    const [sx, sy] = [fract((x + row * 27) / 54) * 54, fract((y - curb) / 17) * 17];
    set(out, street);
    times(out, 0.8 + rnd(row * 31 + Math.floor((x + row * 27) / 54), 2) * 0.5);
    put(out, lampish, ramp(noise(x / 5, y / 26), 0.5, 0.85) * 0.5);
    if (sx < 2 || sy < 2) times(out, 0.55);
  });
  // Lights of the far street, out of focus.
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 74; i += 1) {
    const [x, y, r] = [rnd(i, 1) * w, h * (0.34 + rnd(i, 2) ** 0.7 * 0.4), 5 + rnd(i, 3) * 19];
    const color = ["#ff9a3c", "#ffce6a", "#ff5a4a", "#ff7ab0", "#5ac8d8"][Math.floor(rnd(i, 4) * 5)];
    dot(c, x, y, r, withAlpha(color, 0.07 + rnd(i, 5) * 0.09));
    c.strokeStyle = withAlpha(color, 0.12);
    c.lineWidth = 1.4;
    c.stroke();
  }
  c.restore();
  // Stalls: striped awnings, warm shelves, goods on hooks.
  const wide = w / Math.max(3, Math.round(w / 215));
  for (let i = 0; i * wide < w; i += 1) {
    const [x, top] = [i * wide + 6, curb - 150 + rnd(i, 1) * 26];
    const span = wide - 12;
    const inside = c.createLinearGradient(0, top, 0, curb);
    inside.addColorStop(0, "#ffc766");
    inside.addColorStop(0.55, "#c4622c");
    inside.addColorStop(1, "#5a2330");
    c.fillStyle = inside;
    c.fillRect(x + 8, top + 20, span - 16, curb - top - 20);
    c.fillStyle = "#4a1f28";
    for (const y of [62, 92]) c.fillRect(x + 8, top + y, span - 16, 4);
    for (let n = 0; n * 17 < span - 40; n += 1) {
      const gx = x + 22 + n * 17;
      const tone = ["#7a2a2a", "#c98a2a", "#3f6a4a", "#8a3a5a"][Math.floor(rnd(n, i + 3) * 4)];
      c.fillStyle = tone;
      if (i % 2) {
        c.beginPath();
        c.roundRect(gx - 5, top + 40 + rnd(n, 7) * 8, 10, 22, 4);
        c.fill();
      } else dot(c, gx, top + 55, 7, tone);
      dot(c, gx, top + 85, 6.5, mix(tone, "#ffd27a", 0.4));
      c.strokeStyle = "#3a1622";
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(gx, top + 20);
      c.lineTo(gx, top + 31 + rnd(n, 9) * 5);
      c.stroke();
    }
    lying(c, 7, () => {
      c.fillStyle = "#5a2a26";
      c.fillRect(x, curb - 36, span, 40);
      c.fillStyle = "#7e4232";
      c.fillRect(x - 4, curb - 40, span + 8, 8);
      const bands = 8;
      for (let n = 0; n < bands; n += 1) {
        const [ax, aw] = [x - 8 + (n / bands) * (span + 16), (span + 16) / bands];
        const tone = n % 2 ? "#f3dfc0" : ["#b52f3a", "#2f7a78", "#c9742a"][i % 3];
        const cloth = c.createLinearGradient(0, top - 14, 0, top + 32);
        cloth.addColorStop(0, mix(tone, "#1a0a2a", 0.5));
        cloth.addColorStop(0.75, tone);
        cloth.addColorStop(1, mix(tone, "#ffb35a", 0.35));
        c.fillStyle = cloth;
        c.beginPath();
        c.moveTo(ax + (x + span / 2 - ax) * 0.1, top - 14);
        c.lineTo(ax + aw + (x + span / 2 - ax - aw) * 0.1, top - 14);
        c.lineTo(ax + aw, top + 22);
        c.arc(ax + aw / 2, top + 22, aw / 2, 0, Math.PI);
        c.closePath();
        c.fill();
      }
    });
    glow(c, x + span / 2, top + 60, span * 0.8, "#ff9a3c", 0.3);
  }
  // Two strings of paper lanterns above.
  for (const line of [0, 1]) {
    const count = Math.max(4, Math.round(w / (line ? 150 : 190)));
    const at = (t: number): [number, number] => [t * w, (line ? 16 : 40) + Math.sin(t * Math.PI) * (line ? 26 : 46)];
    c.strokeStyle = "#5a3a4a";
    c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i <= 30; i += 1) c.lineTo(...at(i / 30));
    c.stroke();
    for (let i = 0; i < count; i += 1) {
      const [x, y] = at((i + (line ? 0.95 : 0.45)) / count);
      const r = line ? 14 : 22;
      const tone = ["#ff4a3a", "#ffae3a", "#ff7a4a", "#ffd06a"][(i + line) % 4];
      glow(c, x, y + r, r * 5, tone, 0.36);
      const paper = c.createRadialGradient(x, y + r * 1.25, 1, x, y + r, r * 1.2);
      paper.addColorStop(0, "#fff6d0");
      paper.addColorStop(0.45, mix(tone, "#fff0b0", 0.35));
      paper.addColorStop(1, mix(tone, "#5a0a2a", 0.4));
      dot(c, x, y + r, r, paper, r * 1.08);
      c.strokeStyle = withAlpha("#6a1420", 0.4);
      c.lineWidth = 1;
      for (let n = -3; n <= 3; n += 1) {
        const yy = y + r + n * r * 0.27;
        c.beginPath();
        c.ellipse(x, yy, r * Math.sqrt(Math.max(0, 1 - (n * 0.25) ** 2)), r * 0.09, 0, 0, Math.PI);
        c.stroke();
      }
      c.fillStyle = "#2a1420";
      c.fillRect(x - r * 0.4, y - r * 0.14, r * 0.8, r * 0.2);
      c.fillRect(x - r * 0.4, y + r * 1.98, r * 0.8, r * 0.18);
      c.strokeStyle = "#e0483a";
      c.lineWidth = 1.6;
      for (const dx of [-3, 0, 3]) {
        c.beginPath();
        c.moveTo(x + dx, y + r * 2.1);
        c.lineTo(x + dx * 1.2, y + r * 2.9);
        c.stroke();
      }
    }
  }
  lamp(c, w, h, "#ffb060", 0.25, 0.4);
};

const space: Scene = (c, w, h, k) => {
  const { night, violet, teal, rose, star } = inks({ night: "#070716", violet: "#4a2a86", teal: "#1f6a86", rose: "#c2497f", star: "#ffffff" });
  const [px, py, pr] = [w * 0.86, h * 1.02, h * 0.52];
  const land = [toRgb("#e0a36a"), toRgb("#b5604e"), toRgb("#f3d3a2"), toRgb("#7a3a52")];
  ground(c, w, h, k, (x, y, out) => {
    set(out, night);
    const [nx, ny] = [x + noise(x / 9, y / 9) * 60, y + noise(x / 9 + 70, y / 9) * 60];
    const belt = 1 - Math.min(1, Math.abs(y - h * 0.62 + x * 0.42 - w * 0.12) / (h * 0.42));
    const gas = noise(nx / 7, ny / 7);
    put(out, violet, ramp(gas, 0.3, 0.9) * belt * 0.95);
    put(out, rose, ramp(noise(nx / 9 + 40, ny / 9), 0.52, 0.92) * belt * 0.7);
    put(out, teal, ramp(noise(nx / 12 + 130, ny / 12 + 20), 0.5, 0.9) * 0.45);
    times(out, 0.6 + ramp(noise(nx / 4, ny / 4 + 90), 0.3, 0.7) * 0.6);
    const s = rnd(Math.floor(x * 1.2) * 7 + Math.floor(y * 1.2) * 1319, 5);
    if (s > 0.9975) put(out, star, (s - 0.9975) * 380);
    // A banded planet rises at the lower right.
    const d = Math.hypot(x - px, y - py) / pr;
    if (d < 1) {
      const [u, v] = [(x - px) / pr, (y - py) / pr];
      const z = Math.sqrt(1 - d * d);
      const band = (v * 0.94 + u * 0.32) * 5.2 + noise((u * 60) / (z + 0.4) + 20, v * 46) * 1.5;
      const i = Math.floor(band + 40) % 4;
      set(out, land[i]);
      put(out, land[(i + 1) % 4], ramp(fract(band + 40), 0.35, 1));
      const lit = ramp(-u * 0.72 - v * 0.62 + z * 0.12, -0.05, 0.75);
      times(out, 0.16 + lit * 0.98);
      put(out, teal, ramp(d, 0.86, 1) * 0.55 * lit);
    } else put(out, [150, 214, 255], (1 - ramp(d, 1, 1.1)) * 0.5 * ramp((px - x) / pr + (py - y) / pr, 0.2, 1.4));
  });
  for (let i = 0; i < 16; i += 1) {
    const [x, y, r] = [rnd(i, 1) * w, rnd(i, 2) * h * 0.72, 5 + rnd(i, 3) * 10];
    glow(c, x, y, r * 1.6, ["#bcd0ff", "#ffe0b0", "#ffb9d0"][i % 3], 0.75);
    dot(c, x, y, 1.4, "#ffffff");
  }
  // We look out through a hatch.
  const frame = (d: number, color: string | CanvasGradient) => {
    c.fillStyle = color;
    c.beginPath();
    c.rect(-5, -5, w + 10, h + 10);
    c.roundRect(d, d, w - d * 2, h - d * 2, 64);
    c.fill("evenodd");
  };
  const steel = c.createLinearGradient(0, 0, w * 0.6, h);
  for (const [at, color] of [[0, "#b9bdd2"], [0.3, "#6c6f8a"], [0.6, "#3a3b52"], [1, "#24243a"]] as const) steel.addColorStop(at, color);
  lying(c, 16, () => frame(24, steel), 0.8);
  c.lineWidth = 2;
  for (const [d, color] of [[24, "rgba(10,8,24,.8)"], [21, "rgba(230,236,255,.5)"], [9, "rgba(10,8,24,.45)"], [7.5, "rgba(230,236,255,.25)"]] as const) {
    c.strokeStyle = color;
    c.beginPath();
    c.roundRect(d, d, w - d * 2, h - d * 2, 64);
    c.stroke();
  }
  const bolts = (from: number, to: number, place: (v: number) => [number, number]) => {
    const n = Math.round((to - from) / 92);
    for (let i = 0; i <= n; i += 1) {
      const [x, y] = place(from + ((to - from) * i) / n);
      dot(c, x + 0.8, y + 1.2, 4, "rgba(10,8,24,.7)");
      dot(c, x, y, 3.6, "#8d90a8");
      dot(c, x - 0.8, y - 0.9, 1.6, "#eef0ff");
    }
  };
  for (const y of [14.5, h - 14.5]) bolts(70, w - 70, (x) => [x, y]);
  for (const x of [14.5, w - 14.5]) bolts(70, h - 70, (y) => [x, y]);
};

const diner: Scene = (c, w, h, k) => {
  const { cream, teal, line, white } = inks({ cream: "#ecdcc0", teal: "#1f6a70", line: "#1a1722", white: "#ffffff" });
  const [tile, bar] = [78, 92];
  ground(c, w, h, k, (x, y, out) => {
    const [a, b] = [(x + y) / 1.4142, (x - y) / 1.4142 + 700];
    const [i, j] = [Math.floor(a / tile), Math.floor(b / tile)];
    const dark = (i + j) % 2 === 0;
    set(out, dark ? teal : cream);
    // Speckled linoleum with a worn, waxed shine.
    const chip = noise(x * 6 + i * 13, y * 6 + j * 29);
    if (chip > 0.7) put(out, dark ? white : teal, 0.2);
    if (chip < 0.28) put(out, line, 0.16);
    times(out, 0.9 + rnd(i * 31 + j * 7) * 0.12);
    const edge = Math.min(fract(a / tile), 1 - fract(a / tile), fract(b / tile), 1 - fract(b / tile)) * tile;
    put(out, line, (1 - ramp(edge, 0.3, 1.8)) * 0.75);
    if (edge > 2 && edge < 4) put(out, white, 0.12);
    put(out, white, ramp(noise(x / 30, y / 60), 0.5, 0.9) * 0.16);
  });
  blurred(c, w, h, 6, "screen", 0.5, (g) => {
    // Neon runs down the wax.
    for (const [x, color] of [[w * 0.2, "#ff3d8a"], [w * 0.52, "#ff8a3d"], [w * 0.8, "#2fd6e0"]] as const) {
      const run = g.createLinearGradient(0, bar, 0, h * 0.85);
      run.addColorStop(0, color);
      run.addColorStop(1, "#000000");
      g.fillStyle = run;
      g.fillRect(x - w * 0.09, bar, w * 0.18, h);
    }
  });
  // The counter: red front, ribbed chrome, and stools before it.
  lying(c, 20, () => {
    const front = c.createLinearGradient(0, 0, 0, bar);
    front.addColorStop(0, "#5a0f1e");
    front.addColorStop(0.5, "#c22b35");
    front.addColorStop(1, "#7a1626");
    c.fillStyle = front;
    c.fillRect(0, 0, w, bar);
  }, 0.7);
  for (const [y, tall] of [[0, 14], [bar - 24, 24]]) {
    const chrome = c.createLinearGradient(0, y, 0, y + tall);
    for (const [at, color] of [[0, "#f6f8ff"], [0.28, "#9aa3b8"], [0.42, "#3a3c50"], [0.55, "#d8deec"], [0.8, "#8a90a6"], [1, "#2a2a3a"]] as const) chrome.addColorStop(at, color);
    c.fillStyle = chrome;
    c.fillRect(0, y, w, tall);
  }
  const seats = Math.max(3, Math.round(w / 210));
  for (let i = 0; i < seats; i += 1) {
    const [x, y] = [((i + 0.5) / seats) * w, bar + 30];
    lying(c, 14, () => dot(c, x, y, 35, "#c9cfde"), 0.65);
    c.strokeStyle = "#5c6278";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, 32, 0, TAU);
    c.stroke();
    const seat = c.createRadialGradient(x - 9, y - 10, 2, x, y, 30);
    for (const [at, color] of [[0, "#ff8a7a"], [0.4, "#d8323c"], [1, "#7a1022"]] as const) seat.addColorStop(at, color);
    dot(c, x, y, 28, seat);
    c.strokeStyle = "rgba(90,8,24,.55)";
    c.lineWidth = 1.6;
    c.beginPath();
    for (let s = 0; s < 8; s += 1) {
      c.moveTo(x, y);
      c.lineTo(x + Math.cos((s / 8) * TAU) * 27, y + Math.sin((s / 8) * TAU) * 27);
    }
    c.stroke();
    dot(c, x, y, 3.4, "#ffd3c4");
  }
  lamp(c, w, h, "#ffd0b0", 0.35, 0.55);
};

const greenhouse: Scene = (c, w, h, k) => {
  const { stone, pale, moss, earth } = inks({ stone: "#7d7a68", pale: "#b8b092", moss: "#4f7a34", earth: "#2a231c" });
  ground(c, w, h, k, (x, y, out) => {
    const [wx, wy] = [x + noise(x / 7, y / 7) * 18, y + noise(x / 7 + 60, y / 7) * 18];
    const { a, b, id } = cells(wx, wy, 104);
    const gap = b - a;
    set(out, stone);
    put(out, pale, ramp(noise(x / 5 + (id % 50), y / 5), 0.35, 0.8) * 0.6 + rnd(id) * 0.25);
    times(out, 0.7 + rnd(id, 4) * 0.28 + ramp(gap, 0.05, 0.3) * 0.12);
    put(out, moss, ramp(noise(x / 9, y / 9 + 40) + (0.2 - gap) * 1.1, 0.5, 0.78) * 0.85);
    if (gap < 0.16) {
      set(out, earth);
      put(out, moss, ramp(noise(x / 2.4, y / 2.4), 0.3, 0.7) * 0.95);
      times(out, 0.62 + ramp(gap, 0.03, 0.16) * 0.42);
    }
  });
  panes(c, w, h, "#fff6c0", 1);
  shade(c, w, h, 31, 0.5, "#10324a");
  lamp(c, w, h, "#f3ffb0", 0.5, 0.5);
  // Ferns crowd in from every side, the nearest ones brightest.
  for (const [layer, color, size] of [[0, "#1f4f34", 1.15], [1, "#35783a", 0.95], [2, "#6aa840", 0.72]] as const)
    lying(c, 10, () => {
      const count = Math.round((w + h) / 88);
      for (let i = 0; i < count; i += 1) {
        const n = i + layer * 40;
        const side = i % 4;
        const along = (Math.floor(i / 4) + 0.5 + (rnd(n, 1) - 0.5) * 0.8) / Math.ceil(count / 4);
        // Fewer in the middle of the long sides.
        if (side % 2 === 0 && Math.abs(along - 0.5) < 0.16) continue;
        const [x, y] = side === 0 ? [along * w, -14] : side === 1 ? [w + 14, along * h] : side === 2 ? [along * w, h + 14] : [-14, along * h];
        const a = Math.atan2(h / 2 - y, w / 2 - x) + (rnd(n, 2) - 0.5) * 1.5;
        frond(c, x, y, (86 + rnd(n, 3) * 66) * size * (side % 2 ? 1 : 0.85), a, (rnd(n, 4) - 0.5) * 1.8, color);
      }
    });
  for (const [x, y] of [[w * 0.05, h * 0.9], [w * 0.93, h * 0.08], [w * 0.1, h * 0.96]]) lying(c, 6, () => blossom(c, x, y, 17, x, "#ffd9f0"));
};

const volcano: Scene = (c, w, h, k) => {
  const { rock, ash, black, lava, hot, white } = inks({ rock: "#3a3038", ash: "#6a5a60", black: "#0f0a10", lava: "#e8390f", hot: "#ffab2e", white: "#fff3b8" });
  ground(c, w, h, k, (x, y, out) => {
    const [wx, wy] = [x + noise(x / 6, y / 6) * 26, y + noise(x / 6 + 80, y / 6) * 26];
    const { a, b, id } = cells(wx, wy, 88);
    const small = cells(wx + 500, wy, 30);
    const gap = b - a;
    set(out, rock);
    put(out, ash, ramp(0.62 - a, 0, 0.6) * 0.5 + noise(x / 4, y / 4) * 0.24 - 0.1);
    times(out, 0.62 + rnd(id) * 0.4);
    put(out, black, (1 - ramp(small.b - small.a, 0.01, 0.09)) * 0.5);
    // Heat rises from below and from the edges; the middle has cooled.
    const out0 = Math.hypot((x / w - 0.5) * 1.7, (y / h - 0.42) * 1.8);
    const heat = ramp(out0 + noise(x / 16, y / 16) * 0.5, 0.62, 1.28);
    const crack = 1 - ramp(gap, 0.02, 0.05 + heat * 0.12);
    put(out, black, (1 - ramp(gap, 0.02, 0.13)) * 0.9);
    put(out, lava, Math.max(crack * Math.min(1, heat * 1.5), (1 - ramp(gap, 0.05, 0.36)) * heat * 0.5));
    put(out, hot, crack * ramp(heat, 0.25, 0.8) * (1 - ramp(gap, 0.0, 0.07)));
    put(out, white, crack * ramp(heat, 0.6, 1) * (1 - ramp(gap, 0, 0.03)) * 0.9);
  });
  glow(c, w * 0.5, h * 1.12, w * 0.6, "#ff5a1a", 0.42);
  glow(c, 0, h * 0.5, h * 0.5, "#ff4a1a", 0.2);
  glow(c, w, h * 0.35, h * 0.5, "#ff4a1a", 0.2);
  const smoke = c.createLinearGradient(0, 0, 0, h * 0.5);
  smoke.addColorStop(0, "rgba(28,12,34,.7)");
  smoke.addColorStop(1, "rgba(28,12,34,0)");
  c.fillStyle = smoke;
  c.fillRect(0, 0, w, h * 0.5);
};

const SCENES: Record<string, Scene> = { default: board, picnic, bamboo, marble, beach, sakura, "night-market": market, space, diner, greenhouse, volcano };
const painted = pictures(3);

export function paintScene(theme: FruitTheme, w: number, h: number, scale: number) {
  // Widths go in steps, so dragging a window does not paint a new picture for every pixel.
  const wide = Math.max(200, Math.round(w / 50) * 50);
  const k = Math.min(2, Math.max(0.5, Math.ceil(scale * 4) / 4));
  return painted(`${theme.background}|${wide}|${h}|${k}`, () => {
    const [canvas, c] = blank(wide * k, h * k);
    c.scale(k, k);
    c.lineJoin = "round";
    (SCENES[theme.background] ?? board)(c, wide, h, Math.min(1.25, k));
    return canvas;
  });
}

// ---------------------------------------------------------------------------------------------
// What moves
// ---------------------------------------------------------------------------------------------

const drift = (i: number, now: number, seconds: number) => fract(rnd(i, 3) + now / 1000 / seconds);

export function sceneMotion(c: Ctx, theme: FruitTheme, w: number, h: number, now: number) {
  c.save();
  switch (theme.background) {
    case "sakura":
      for (let i = 0; i < 16; i += 1) {
        const t = drift(i, now, 11 + rnd(i, 1) * 6);
        const [x, y] = [fract(rnd(i, 2) + t * 0.18) * w + Math.sin(t * 20 + i) * 16, t * (h + 40) - 20];
        c.save();
        c.translate(x, y);
        c.rotate(t * 9 + i);
        c.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 24 + i)));
        c.fillStyle = i % 3 ? "#ffc2d8" : "#fff0f5";
        c.globalAlpha = 0.85 * Math.min(1, t * 8, (1 - t) * 8);
        c.beginPath();
        c.moveTo(-6, 0);
        c.quadraticCurveTo(0, -6, 6, -1.5);
        c.lineTo(4.6, 0);
        c.lineTo(6, 1.5);
        c.quadraticCurveTo(0, 6, -6, 0);
        c.fill();
        c.restore();
      }
      break;
    case "night-market":
      for (let i = 0; i < 6; i += 1) glow(c, ((i + 0.5) / 6) * w, 60, 120, i % 2 ? "#ffae3a" : "#ff5a3a", 0.05 + 0.05 * Math.sin(now / 700 + i * 1.9));
      for (let i = 0; i < 5; i += 1) {
        // Steam from the stalls.
        const t = drift(i, now, 6);
        glow(c, rnd(i, 1) * w + Math.sin(t * 5 + i) * 18, h * 0.62 - t * 130, 30 + t * 44, "#ffe2c8", 0.09 * Math.sin(t * Math.PI), "source-over");
      }
      break;
    case "space": {
      for (let i = 0; i < 12; i += 1) glow(c, 40 + rnd(i, 5) * (w - 80), 40 + rnd(i, 6) * h * 0.5, 7, "#ffffff", 0.35 + 0.35 * Math.sin(now / 500 + i * 2.4));
      // Every now and then something crosses the window.
      const t = fract(now / 9000);
      if (t < 0.09) {
        const [x, y] = [w * (0.1 + t * 7), h * (0.12 + t * 1.6)];
        const tail = c.createLinearGradient(x - 90, y - 22, x, y);
        tail.addColorStop(0, "rgba(190,220,255,0)");
        tail.addColorStop(1, "rgba(255,255,255,.9)");
        c.strokeStyle = tail;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x - 90, y - 22);
        c.lineTo(x, y);
        c.stroke();
      }
      break;
    }
    case "volcano":
      glow(c, w * 0.5, h * 1.1, w * 0.55, "#ff5a1a", 0.12 + 0.08 * Math.sin(now / 900));
      for (let i = 0; i < 26; i += 1) {
        const t = drift(i, now, 4 + rnd(i, 1) * 4);
        const [x, y] = [rnd(i, 2) * w + Math.sin(t * 9 + i) * 24, h + 10 - t * h * 0.95];
        c.globalAlpha = Math.min(1, (1 - t) * 1.6);
        dot(c, x, y, 1.1 + rnd(i, 4) * 1.6, i % 3 ? "#ff9a3a" : "#ffe08a");
      }
      break;
    case "greenhouse":
      for (let i = 0; i < 18; i += 1) {
        const t = drift(i, now, 16);
        glow(c, rnd(i, 2) * w + Math.sin(t * 7 + i) * 40, rnd(i, 4) * h - t * 60, 5 + rnd(i, 5) * 4, "#fff8c0", 0.5 * Math.sin(t * Math.PI));
      }
      break;
    case "diner":
      for (const [x, color, pace] of [[0.2, "#ff3d8a", 640], [0.52, "#ff8a3d", 910], [0.8, "#2fd6e0", 780]] as const)
        glow(c, x * w, 100, 190, color, 0.1 + 0.05 * Math.sin(now / pace) - (Math.sin(now / 97) * Math.sin(now / 1310) > 0.86 ? 0.08 : 0));
      break;
    case "beach": {
      // The last wave breathes in and out.
      const reach = Math.sin(now / 1500) * 9;
      c.strokeStyle = "rgba(255,255,255,.5)";
      c.lineWidth = 4;
      c.beginPath();
      for (let x = 0; x <= w; x += 14) c.lineTo(x, h * 0.2 + Math.sin(x / 120 + 1) * 16 + 14 + noise(x / 9, 3) * 34 - (x / w - 0.5) * 46 + reach + Math.sin(x / 19 + now / 1900) * 2.5);
      c.stroke();
      break;
    }
    case "default":
    case "bamboo":
    case "marble":
      // Dust in the lamp's light.
      for (let i = 0; i < 11; i += 1) {
        const t = drift(i, now, 19);
        glow(c, w * (0.08 + rnd(i, 2) * 0.62) + t * 40, h * (0.1 + rnd(i, 4) * 0.6) + Math.sin(t * 6 + i) * 22, 3.6 + rnd(i, 5) * 3, "#ffeccb", 0.42 * Math.sin(t * Math.PI));
      }
      break;
  }
  c.restore();
}
