import { mix, toRgb } from "./engine";
import { dot, type Technique } from "./space-blaster-art";
import { TAU, rnd, sprite, tile, type Ctx } from "./space-blaster-kit";
import { GALAXY, GIANT, SUNS, boxOf, clouds, giantParts, oval, pathOf, spiral, type Part, type Point, type SectorLook } from "./space-blaster-shapes";

/**
 * Pixel: the whole field is drawn on a small canvas whose pixels are about two units wide, and only then enlarged. Every
 * figure is set on that grid with a ramp of four tones, hard edges, a dark outline and dithering where a tone turns.
 */

const INK = "#120c20";
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const threshold = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

type Rgb = [number, number, number];
/** Colors as an old console would have them: 32 steps of each. */
const snap = (color: string): Rgb => toRgb(color).map((v) => Math.round(Math.round(v / 8.226) * 8.226)) as Rgb;

/** Shadow to light, with the shadows leaning to violet and the lights to cream. */
const ramp = (p: { color: string; shade: string; light: string }): Rgb[] => [mix(p.shade, "#1c1038", 0.42), mix(p.color, p.shade, 0.6), p.color, mix(p.light, "#fff4d8", 0.18)].map(snap);

let small: HTMLCanvasElement | null = null;
/** Which pixels of a `w` by `h` grid an outline covers. */
function covered(path: Path2D, w: number, h: number, k: number, ox: number, oy: number, least: number, line = 0) {
  small ??= document.createElement("canvas");
  if (small.width < w || small.height < h) [small.width, small.height] = [Math.max(small.width, w), Math.max(small.height, h)];
  const g = small.getContext("2d", { willReadFrequently: true });
  const on = new Uint8Array(w * h);
  if (!g) return on;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.setTransform(k, 0, 0, k, ox, oy);
  g.lineWidth = line / k;
  if (line) g.stroke(path);
  else g.fill(path);
  const { data } = g.getImageData(0, 0, w, h);
  for (let i = 0; i < on.length; i += 1) on[i] = data[i * 4 + 3] >= least ? 1 : 0;
  return on;
}

type Grid = { w: number; h: number; data: Uint8ClampedArray; k: number; ox: number; oy: number };
const set = (grid: Grid, i: number, [r, g, b]: Rgb) => {
  grid.data[i * 4] = r;
  grid.data[i * 4 + 1] = g;
  grid.data[i * 4 + 2] = b;
  grid.data[i * 4 + 3] = 255;
};

/** Runs `paint` on the canvas's pixels, with the origin in the middle of one so that both sides match. */
function pixels(g: Ctx, paint: (grid: Grid) => void) {
  const m = g.getTransform();
  const { width: w, height: h } = g.canvas;
  const image = g.getImageData(0, 0, w, h);
  paint({ w, h, data: image.data, k: m.a, ox: Math.floor(m.e) + 0.5, oy: Math.floor(m.f) + 0.5 });
  g.putImageData(image, 0, 0);
}

function outlined(grid: Grid, on: Uint8Array, color: Rgb, over: boolean) {
  const { w, h, data } = grid;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      if (on[i] || (over && !data[i * 4 + 3])) continue;
      if ((x && on[i - 1]) || (x < w - 1 && on[i + 1]) || (y && on[i - w]) || (y < h - 1 && on[i + w])) set(grid, i, color);
    }
}

function figure(grid: Grid, parts: Part[], rim = true) {
  const { w, h, k, ox, oy } = grid;
  const all = new Uint8Array(w * h);
  for (const p of parts) {
    const b = boxOf(p.points);
    if (p.kind === "seam") {
      const on = covered(pathOf(p.points, false), w, h, k, ox, oy, 120, 1.15);
      const tone = snap(p.color === "#ff9a3c" ? "#ffb03a" : mix(p.color, INK, 0.5));
      for (let i = 0; i < on.length; i += 1) if (on[i] && all[i]) set(grid, i, tone);
      continue;
    }
    const tiny = b.size * k < 3.4;
    const on = covered(pathOf(p.points), w, h, k, ox, oy, tiny ? 70 : p.kind === "mark" ? 100 : 120);
    const tones = ramp(p);
    const size = b.size * k;
    // Plates are cut out of each other by a line of shadow.
    if (p.kind !== "mark" && !tiny) outlined(grid, on, p.kind === "plate" ? tones[0] : snap(INK), true);
    const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    for (let i = 0; i < on.length; i += 1) {
      if (!on[i]) continue;
      const [x, y] = [i % w, Math.floor(i / w)];
      if (p.kind !== "mark" || !all[i]) all[i] = 1;
      if (tiny || p.kind === "mark") {
        set(grid, i, size > 12 && (y - oy) / k > cy + b.h * 0.15 && threshold(x, y) < 0.5 ? tones[1] : tones[2]);
        continue;
      }
      const [dx, dy] = [((x + 0.5 - ox) / k - cx) / (b.w || 1), ((y + 0.5 - oy) / k - cy) / (b.h || 1)];
      if (p.kind === "lamp") {
        const d = Math.hypot(dx + 0.06, dy + 0.06) * 2;
        set(grid, i, d < 0.42 ? [255, 255, 255] : d < 0.74 && size > 5 ? snap(mix(p.color, "#ffffff", 0.45)) : d > 0.86 && size > 8 ? tones[1] : tones[2]);
        continue;
      }
      const lit = 1.72 - dx * 1.5 - dy * 1.9;
      // Only large faces are dithered; on small ones it would just look like dirt.
      const level = Math.max(0, Math.min(3, Math.floor(lit + (size > 15 ? (threshold(x, y) - 0.5) * 0.62 : 0))));
      set(grid, i, tones[level]);
    }
    if (p.kind === "plate" && size > 6) {
      // One bright pixel row along the lit edge.
      for (let i = w; i < on.length; i += 1) if (on[i] && !on[i - w] && (i % w) + 0.5 - ox < size * 0.22) set(grid, i, tones[3]);
    }
  }
  if (rim) outlined(grid, all, snap(INK), false);
}

const body = (g: Ctx, parts: Part[]) => pixels(g, (grid) => figure(grid, parts));

/** Flat shapes laid over each other, for flames and lasers. */
function flat(g: Ctx, shapes: [points: Point[], color: string, line?: number][], rim: boolean) {
  pixels(g, (grid) => {
    const all = new Uint8Array(grid.w * grid.h);
    for (const [points, color, line] of shapes) {
      const on = covered(pathOf(points, !line), grid.w, grid.h, grid.k, grid.ox, grid.oy, 96, line);
      const tone = snap(color);
      for (let i = 0; i < on.length; i += 1)
        if (on[i]) {
          all[i] = 1;
          set(grid, i, tone);
        }
    }
    if (rim) outlined(grid, all, snap(INK), false);
  });
}

function space(g: Ctx, s: SectorLook, width: number, height: number) {
  const at = clouds(s, width, height);
  // Five tones for each color of the sector, and nothing else.
  const tones = new Map(s.tints.map((tint) => [tint, [0, 0.13, 0.27, 0.42, 0.58].map((t) => snap(mix(s.base, tint, t)))]));
  pixels(g, (grid) => {
    const { w, h, k } = grid;
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const c = at(x / k, (y / h) * height);
        const v = c.thick * (0.3 + c.lead * 0.7) * 4.6 - 0.55;
        set(grid, y * w + x, tones.get(c.tint)![Math.max(0, Math.min(4, Math.floor(v + threshold(x, y))))]);
      }
    const near = { ...grid };
    const put = (x: number, y: number, parts: Part[], rim = true) => figure({ ...near, ox: Math.round(x * k) + 0.5, oy: Math.round(y * k) + 0.5 }, parts, rim);
    if (s.feature === "giant") put(width * GIANT.x, height * GIANT.y, giantParts(Math.min(width, height) * GIANT.r).map((p) => (p.kind === "mark" ? { ...p, color: mix(p.color, s.base, 0.32) } : p)));
    const plot = (x: number, y: number, color: Rgb) => {
      const [px, py] = [Math.round(x * k), Math.round(y * k)];
      if (px >= 0 && py >= 0 && px < w && py < h) set(grid, py * w + px, color);
    };
    if (s.feature === "giant") {
      // Night falls over the planet in dithered steps.
      const r = Math.min(width, height) * GIANT.r;
      const dark = snap(mix(s.base, "#2a0f18", 0.4));
      for (let y = 0; y < h; y += 1)
        for (let x = 0; x < w; x += 1) {
          const [dx, dy] = [(x / k - width * GIANT.x) / r, (y / k - height * GIANT.y) / r];
          if (dx * dx + dy * dy < 0.985 && dx * 0.75 + dy * 0.85 - 0.12 > threshold(x, y) * 0.9) set(grid, y * w + x, dark);
        }
    } else if (s.feature === "binary")
      for (const sun of SUNS) {
        const [sx, sy] = [width * sun.x, height * sun.y];
        const glow = [0.7, 0.42, 0.2].map((t) => snap(mix(s.base, sun.color, t)));
        for (let y = -sun.r * 3; y < sun.r * 3; y += 1 / k)
          for (let x = -sun.r * 3; x < sun.r * 3; x += 1 / k) {
            const d = Math.hypot(x, y) / sun.r;
            const [px, py] = [Math.round((sx + x) * k), Math.round((sy + y) * k)];
            const step = Math.floor((d - 1) * 1.6 + threshold(px, py) * 0.9);
            if (d > 1 && d < 2.9 && step < 3) plot(sx + x, sy + y, glow[Math.max(0, step)]);
          }
        put(sx, sy, [{ kind: "plate", points: oval(0, 0, sun.r), color: mix(sun.color, "#fff6d8", 0.5), shade: sun.color, light: "#fffdf0" }], false);
      }
    else if (s.feature === "spiral") {
      const [gx, gy] = [width * GALAXY.x, height * GALAXY.y];
      const stars = ["#fff4d0", "#ffd98a", "#a8c4ff", "#6a86e0", "#4a5cb0"].map(snap);
      for (const p of spiral(520)) plot(gx + p.x * 1.05, gy + p.y * 1.05, stars[Math.max(0, Math.min(4, Math.floor(p.t * 4 + p.seed * 1.4)))]);
      put(gx, gy, [{ kind: "plate", points: oval(0, 0, 13, 7), color: "#ffe6a8", shade: "#ffcf7a", light: "#ffffff" }], false);
    }
    const dust = [mix(s.base, s.dust, 0.35), mix(s.base, s.dust, 0.6)].map(snap);
    for (let i = 0; i < 130; i += 1) plot(rnd(i + 0.4) * width, rnd(i + 0.9) * height, dust[i % 2]);
  });
}

/** Explosions in five drawn frames: flash, fireball, hollow fire, smoke rings, last embers. */
function blast(g: Ctx, r: number, color: string, frame: number, seed: number) {
  const fire = ["#ffffff", "#fff3a0", mix(color, "#ffc02e", 0.55), mix(color, "#f0501e", 0.55), "#7a2236", "#33203e"].map(snap);
  pixels(g, (grid) => {
    const { w, h, k, ox, oy } = grid;
    const all = new Uint8Array(w * h);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const [dx, dy] = [(x + 0.5 - ox) / k, (y + 0.5 - oy) / k];
        const a = Math.atan2(dy, dx);
        const lumps = 0.84 + 0.1 * Math.sin(a * 5 + seed) + 0.07 * Math.sin(a * 9 + seed * 3);
        const d = Math.hypot(dx, dy) / (r * lumps);
        if (d > 1) continue;
        const hollow = [0, 0, 0.36, 0.62, 0.8][frame];
        const noise = 0.5 + 0.5 * Math.sin(dx * 0.42 + seed) * Math.cos(dy * 0.47 + seed * 2);
        if (d < hollow * (0.75 + noise * 0.4)) continue;
        if (frame === 4 && threshold(x, y) > 0.5) continue;
        const heat = d * [1.7, 3.4, 3.1, 2.6, 2][frame] + [0, 0, 0.9, 2.3, 3.4][frame] + noise * 0.9 + (threshold(x, y) - 0.5) * 0.7;
        const i = y * w + x;
        all[i] = 1;
        set(grid, i, fire[Math.max(0, Math.min(5, Math.floor(heat)))]);
      }
    if (frame < 3) outlined(grid, all, fire[4], false);
  });
}

let low: HTMLCanvasElement | null = null;
/** How many screen pixels one drawn pixel takes. */
let block = 1;

export const pixel: Technique = {
  name: "pixel",
  body,
  pad: 5,
  turns: 16,
  begin(c) {
    const m = c.getTransform();
    block = Math.max(1, Math.round(m.a * 2));
    low ??= document.createElement("canvas");
    const [w, h] = [Math.ceil(c.canvas.width / block), Math.ceil(c.canvas.height / block)];
    if (low.width !== w || low.height !== h) [low.width, low.height] = [w, h];
    const g = low.getContext("2d");
    if (!g) return c;
    g.setTransform(m.a / block, 0, 0, m.a / block, Math.round(m.e / block), Math.round(m.f / block));
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    return g;
  },
  over(c) {
    if (!low) return;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = false;
    c.drawImage(low, 0, 0, low.width * block, low.height * block);
    c.restore();
  },
  back(c, s, width, height, scroll, speed, now, animate) {
    tile(c, `pixel|${s.base}${s.tints[0]}`, width, height, scroll * 0.12, s.base, (g) => space(g, s, width, height), true);
    for (let i = 0; i < 46; i += 1) {
      const z = 0.25 + rnd(i + 11) * 0.8;
      const [x, y] = [rnd(i + 33) * width, (rnd(i) * height + scroll * z) % height];
      c.fillStyle = z > 0.75 ? "#ffffff" : z > 0.45 ? "#a8b4e0" : "#6a74a8";
      const streak = speed > 8 ? Math.min(60, speed * z) : 0;
      for (let d = 0; d <= streak; d += 1.8) dot(c, x, y - d, 1);
      // The nearest ones sparkle as a small plus.
      if (i % 7 === 0 && !streak && (!animate || Math.floor(now / 340 + i) % 4 < 2)) {
        c.fillStyle = "#7f8fd8";
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) dot(c, x + ox / c.getTransform().a, y + oy / c.getTransform().a, 1);
      }
    }
  },
  flame(g, color, frame) {
    const long = [22, 17, 27][frame];
    const tongue = (w: number, l: number): Point[] => [[-w, 0], [-w * 1.1, l * 0.45], [-w * 0.5, l * 0.72], [0, l], [w * 0.5, l * 0.72], [w * 1.1, l * 0.45], [w, 0]];
    flat(g, [[tongue(4.6, long), mix(color, "#4a1a4a", 0.35)], [tongue(3.4, long * 0.78), color], [tongue(1.9, long * 0.48), mix(color, "#ffffff", 0.75)]], false);
  },
  shot(g, shape, color, core) {
    const b = boxOf(shape);
    const wide = b.w < 7;
    const star = shape.length === 8;
    const orb = shape.length === 18;
    const grown = shape.map(([x, y]): Point => [x * (wide ? 1.9 : star ? 1.5 : 1.25), y * (star ? 1.5 : 1.12)]);
    flat(g, [[grown, color], [shape.map(([x, y]): Point => [x * (wide ? 0.75 : orb ? 0.5 : 0.6), y * (orb ? 0.5 : 0.66)]), core]], true);
  },
  enemyShot(g, r, color) {
    flat(g, [[oval(0, 0, r * 1.45), mix(color, "#ff2038", 0.25)], [oval(0, 0, r * 0.82), "#ffffff"]], true);
  },
  particle(c, p, back) {
    const t = p.life / p.max;
    if (back !== (p.kind === "smoke" || p.kind === "debris")) return;
    if (p.kind === "spark") {
      const color = mix(p.color, "#c03a2a", t > 0.5 ? 0 : 0.45);
      for (let i = 0; i < 3; i += 1) {
        c.fillStyle = i ? color : t > 0.4 ? "#ffffff" : color;
        if (i < 1 + t * 3) dot(c, p.x - p.vx * 0.02 * i, p.y - p.vy * 0.02 * i, 1);
      }
      return;
    }
    if (p.kind === "debris") {
      c.fillStyle = INK;
      dot(c, p.x, p.y, 3);
      c.fillStyle = Math.sin(p.angle * 2) > 0 ? mix(p.color, "#ffffff", 0.35) : p.color;
      if (t > 0.15) dot(c, p.x, p.y, 2);
      return;
    }
    if (p.kind === "glow" && p.size < 7) {
      c.fillStyle = t > 0.6 ? mix(p.color, "#ffffff", 0.4) : t > 0.3 ? p.color : mix(p.color, "#4a1a4a", 0.5);
      dot(c, p.x, p.y, t > 0.55 ? 2 : 1);
      return;
    }
    c.save();
    c.translate(p.x, p.y);
    if (p.kind === "smoke") {
      const step = Math.max(2, Math.round((p.size * (1 + (1 - t))) / 2) * 2);
      const thin = t < 0.5 ? 1 : 0;
      const tone = mix(p.color, "#8a86b0", 0.3);
      sprite(c, `pixel|smoke|${tone}|${step}|${thin}`, step * 2 + 6, step * 2 + 6, (g) =>
        pixels(g, (grid) => {
          const [dark, lit] = [snap(mix(tone, INK, 0.35)), snap(mix(tone, "#ffffff", 0.18))];
          for (let i = 0; i < grid.w * grid.h; i += 1) {
            const [x, y] = [i % grid.w, Math.floor(i / grid.w)];
            const [dx, dy] = [(x + 0.5 - grid.ox) / grid.k, (y + 0.5 - grid.oy) / grid.k];
            if (Math.hypot(dx, dy) > step || (thin && (x + y) % 2)) continue;
            set(grid, i, dx + dy < -step * 0.25 ? lit : dark);
          }
        }),
      );
    } else if (p.kind === "ring") {
      const r = Math.round(((p.size * (1 - t * t) + 2) * c.getTransform().a)) / c.getTransform().a;
      const thick = t > 0.6 ? 2.4 : 1.2;
      const color = t > 0.3 ? p.color : mix(p.color, "#2a1a4a", 0.5);
      sprite(c, `pixel|ring|${r.toFixed(1)}|${thick}|${color}`, r * 2 + 10, r * 2 + 10, (g) => flat(g, [[[...oval(0, 0, r, r, 48), [r, 0]], color, thick]], false));
    } else {
      const step = Math.max(6, Math.round((p.size * 0.92) / 4) * 4);
      const frame = Math.min(4, Math.floor((1 - t) * 5));
      sprite(c, `pixel|blast|${step}|${p.color}|${frame}|${Math.floor(p.angle) % 3}`, step * 2 + 8, step * 2 + 8, (g) => blast(g, step, p.color, frame, 1 + (Math.floor(p.angle) % 3) * 2.1));
    }
    c.restore();
  },
  pickup(g, color, _sign, _k, repair) {
    pixels(g, (grid) => {
      figure(grid, [{ kind: "plate", points: oval(0, 0, 12), color, shade: mix(color, INK, 0.45), light: "#ffffff" }]);
      // Signs this small have to be set by hand.
      const rows = repair ? ["..#..", "..#..", "#####", "..#..", "..#.."] : ["...##", "..##.", ".##..", "#####", "..##.", ".##..", "##..."];
      for (const [reach, tone] of [[1, mix(color, INK, 0.7)], [0, "#ffffff"]] as const)
        rows.forEach((row, y) =>
          [...row].forEach((mark, x) => {
            if (mark !== "#") return;
            const at = (Math.floor(grid.oy) + y - (rows.length >> 1)) * grid.w + Math.floor(grid.ox) + x - 2;
            for (const o of reach ? [-1, 1, -grid.w, grid.w] : [0]) set(grid, at + o, snap(tone));
          }),
        );
    });
  },
  shield(g) {
    const arc = (from: number, to: number) => Array.from({ length: 14 }, (_, i): Point => [Math.cos(from + ((to - from) * i) / 13) * 29, Math.sin(from + ((to - from) * i) / 13) * 29]);
    flat(g, [[arc(0, TAU), "#3a8ac8", 1.4], [arc(3.4, 4.9), "#c8f6ff", 1.4], [arc(0.4, 1.6), "#8fe9ff", 1.4], [arc(3.55, 4.1).map(([x, y]): Point => [x * 0.87, y * 0.87]), "#ffffff", 1.2]], false);
  },
  aim: { color: "#ff4a78", width: 2, dash: [] },
};
