import { toRgb } from "./engine";
import { BOMB_RADIUS, blank, blend, blotOf, boardGrain, css, fleshMarks, forms, leafColor, light, livePen, outerMarks, paintMarks, pictures, rnd, skinColor, skinMarks, SPARK, TAU, type Ctx, type Rgb, type Technique } from "./fruit-kit";
import { drawBackdropMotion, drawBlade, drawJuice, drawSplats, paintBackdrop, PIXEL_UNIT as PX, type FruitKind, type FruitTheme } from "./fruit-look";

/**
 * Fruit Slice's Pixel: sprites of about thirty pixels for a 16-bit console. The canvas it gets is the small screen that
 * is enlarged at the end. Turning fruit has its own picture for every step of the turn, so pixels never tilt and the
 * light stays at the upper left; boards keep to a dozen colors and mix the rest by dithering.
 */

const picture = pictures(700);
const plain = (theme: FruitTheme): FruitTheme => ({ ...theme, style: "smooth" });
/** Pictures per full turn. */
const TURNS = 24;
/** Each pixel is sampled from the middle of this many finer ones. */
const FINE = 5;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

const NIGHT: Rgb = [40, 14, 78];
const SUN: Rgb = [255, 246, 205];
const LINE: Rgb = [26, 12, 40];

/** A color's ramp: shadows turn violet, lights turn warm. Black stays black, so eyes keep looking. */
const tone = (color: Rgb, level: number): Rgb => (level > 0 && light(color) < 0.18 ? color : level < 0 ? blend(color, NIGHT, [0, 0.27, 0.5][Math.min(2, -level)]) : blend(color, SUN, [0, 0.36, 0.72][Math.min(2, level)]));

/** Where flat drawings are laid out before their pixels are picked. */
let table: Ctx | null = null;

type Shade = (x: number, y: number) => number;

/** A sprite from a flat drawing: hard pixels, shaded in steps, with a dark line around the whole. */
function sprite(size: number, turn: number, flat: (c: Ctx) => void, shade: Shade, line = 0.74, keep = 1) {
  const n = Math.ceil(size / PX) * 2 + 2;
  if (!table || table.canvas.width < n * FINE) table = blank(n * FINE, n * FINE, true)[1];
  const c = table;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, n * FINE, n * FINE);
  c.setTransform(FINE / PX, 0, 0, FINE / PX, (n * FINE) / 2, (n * FINE) / 2);
  c.rotate(turn);
  flat(c);
  c.restore();
  const fine = c.getImageData(0, 0, n * FINE, n * FINE).data;
  const [canvas, g] = blank(n, n);
  const image = g.createImageData(n, n);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? -1 : ((y * FINE + 2) * n * FINE + x * FINE + 2) * 4);
  const solid = (x: number, y: number) => at(x, y) >= 0 && fine[at(x, y) + 3] > 127;
  for (let y = 0; y < n; y += 1)
    for (let x = 0; x < n; x += 1) {
      // What dries away goes pixel by pixel.
      if (keep < 1 && bayer(x, y) > keep) continue;
      let from = at(x, y);
      let color: Rgb | null = null;
      if (solid(x, y)) color = tone([fine[from], fine[from + 1], fine[from + 2]], shade(((x + 0.5 - n / 2) * PX), (y + 0.5 - n / 2) * PX));
      else {
        const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => solid(x + dx, y + dy));
        if (!next || !line) continue;
        from = at(x + next[0], y + next[1]);
        color = blend([fine[from], fine[from + 1], fine[from + 2]], LINE, line);
      }
      image.data.set([color[0], color[1], color[2], 255], (y * n + x) * 4);
    }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** Puts a sprite down on whole pixels, whatever the canvas is turned or moved to. */
function stamp(c: Ctx, canvas: HTMLCanvasElement) {
  const m = c.getTransform();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(canvas, Math.round(m.e - canvas.width / 2), Math.round(m.f - canvas.height / 2));
  c.setTransform(m);
}

const turnOf = (c: Ctx) => {
  const m = c.getTransform();
  return ((Math.round((Math.atan2(m.b, m.a) / TAU) * TURNS) % TURNS) + TURNS) % TURNS;
};

/** A ball's shading in five steps with dithered seams, and a hard shine. */
const ball = (r: number): Shade => (x, y) => {
  const [u, v] = [x / r, y / r];
  const d = u * u + v * v;
  if (d > 1.1) return u + v > 0.35 ? -1 : 0;
  const lit = -u * 0.52 - v * 0.6 + Math.sqrt(Math.max(0, 1 - d)) * 0.62;
  if (Math.hypot((u + 0.42) * 1.05, v + 0.46) < 0.17) return 2;
  const step = lit * 2.9 - 1.22 + (bayer(Math.floor(x / PX), Math.floor(y / PX)) - 0.5) * 0.75;
  return Math.max(-2, Math.min(1, Math.round(step - 0.15)));
};

/** Circles only come out clean when their radius is a whole number of pixels. */
const wholePixels = (r: number) => Math.round(r / PX) * PX;

function fruit(c: Ctx, kind: FruitKind, theme: FruitTheme) {
  const r = wholePixels(kind.radius);
  const turn = turnOf(c);
  stamp(
    c,
    picture(`f|${kind.skin}|${theme.skin}|${turn}`, () =>
      sprite(
        kind.radius * 1.35,
        (turn / TURNS) * TAU,
        (g) => {
          g.scale(r, r);
          if (kind.leaf) {
            const { leaf, stem } = forms();
            g.strokeStyle = "#8a5a34";
            g.lineWidth = 0.13;
            g.stroke(stem);
            g.fillStyle = leafColor(theme.skin);
            g.fill(leaf);
          }
          paintMarks(g, outerMarks(kind));
          g.beginPath();
          g.arc(0, 0, 1, 0, TAU);
          g.clip();
          g.fillStyle = skinColor(kind, theme.skin);
          g.fillRect(-1, -1, 2, 2);
          paintMarks(g, skinMarks(kind, theme.skin).filter((mark) => !mark.faint));
        },
        ball(r),
      ),
    ),
  );
}

function half(c: Ctx, kind: FruitKind, theme: FruitTheme) {
  const r = wholePixels(kind.radius);
  const turn = turnOf(c);
  const angle = (turn / TURNS) * TAU;
  stamp(
    c,
    picture(`h|${kind.skin}|${theme.skin}|${turn}`, () =>
      sprite(
        kind.radius * 1.1,
        angle,
        (g) => {
          g.scale(r, r);
          g.beginPath();
          g.arc(0, 0, 1, 0, Math.PI);
          g.clip();
          g.fillStyle = skinColor(kind, theme.skin);
          g.fillRect(-1, 0, 2, 1);
          paintMarks(g, fleshMarks(kind, theme.skin));
        },
        (x, y) => {
          // Back into the half's own directions: a bright wet cut, a darker rind below.
          const [u, v] = [(x * Math.cos(angle) + y * Math.sin(angle)) / r, (-x * Math.sin(angle) + y * Math.cos(angle)) / r];
          const d = Math.hypot(u, v);
          if (v < 0.11 && d < 0.84) return 1;
          return d > 0.88 && (x + y) / r > 0.5 ? -1 : 0;
        },
      ),
    ),
  );
}

function bomb(c: Ctx, _theme: FruitTheme, now: number, animate: boolean) {
  const r = BOMB_RADIUS;
  const beat = animate ? Math.floor(now / 110) % 4 : 0;
  // A dithered red ring beats around the bomb.
  stamp(
    c,
    picture(`halo|${beat}`, () => {
      const n = 34;
      const [canvas, g] = blank(n, n);
      g.fillStyle = "#ff3b3b";
      const reach = 14 + [0, 1, 2, 1][beat];
      for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) < reach && (x + y) % 2) g.fillRect(x, y, 1, 1);
      return canvas;
    }),
  );
  stamp(
    c,
    picture(`bomb|${beat % 2}`, () =>
      sprite(
        r * 1.85,
        0,
        (g) => {
          const { cap, fuse, cross, blots } = forms();
          g.save();
          g.translate(SPARK[0] * r, SPARK[1] * r);
          for (const [color, d] of beat % 2 ? [["#ff6a1f", 9], ["#ffe14a", 5]] as const : [["#ffb02e", 7], ["#fffbd0", 3.5]] as const) {
            g.save();
            g.scale(d, d);
            g.fillStyle = color;
            g.fill(blots[beat % 2]);
            g.restore();
          }
          g.restore();
          g.scale(r, r);
          g.strokeStyle = "#e3c48d";
          g.lineWidth = 0.1;
          g.stroke(fuse);
          g.fillStyle = "#8d7fa3";
          g.fill(cap);
          g.fillStyle = "#ff3b3b";
          g.beginPath();
          g.arc(0, 0, 1, 0, TAU);
          g.fill();
          g.fillStyle = "#3a3150";
          g.beginPath();
          g.arc(0, 0, 0.84, 0, TAU);
          g.fill();
          g.strokeStyle = "#ff3b3b";
          g.lineWidth = 0.24;
          g.stroke(cross);
        },
        // Red stays pure; only the iron is shaded.
        (x, y) => (Math.hypot(x, y) > r * 0.84 || Math.min(Math.abs(x - y), Math.abs(x + y)) < r * 0.2 ? 0 : ball(r)(x, y) === 2 ? 2 : Math.min(0, ball(r)(x, y))),
      ),
    ),
  );
}

// ---------------------------------------------------------------------------------------------
// Boards: a dozen colors each
// ---------------------------------------------------------------------------------------------

const PALETTES: Record<string, string[]> = {
  picnic: ["#fbf3e2", "#efe2cd", "#eaa9a0", "#df8f88", "#c95a5c", "#b23f4b"],
  bamboo: ["#16260f", "#24361b", "#3a5c22", "#4f7a2e", "#6b9a3f", "#8dbb55", "#b4d878"],
  marble: ["#121017", "#1a1820", "#24212b", "#2f2c38", "#454154", "#7a6a3a", "#c49f3a"],
  beach: ["#6fc0f0", "#94d5f8", "#cdefff", "#fff6c2", "#1f8fb3", "#2fabc2", "#4fd0d6", "#ffffff", "#f6dfa8", "#ecc98a", "#ddb373", "#c29454"],
  sakura: ["#241433", "#38204a", "#54305a", "#74406a", "#9a5a7c", "#c47a98", "#e39ab4", "#3a2230", "#ff9fbd", "#ffc2d6"],
  "night-market": ["#0e0a1c", "#17102a", "#22163a", "#331f48", "#5a3a4a", "#a8323e", "#c96a2b", "#f4e3c1", "#ffcf7a", "#ff4d4d", "#ffb347"],
  space: ["#06041a", "#0f0a2c", "#1b1244", "#2c1c66", "#453090", "#7a3d6b", "#b0607a", "#ffb37a", "#d9c0f0", "#ffffff"],
  diner: ["#4aaba4", "#5fc4b8", "#8fdcd0", "#f8fbff", "#c8d2de", "#9aa6b6", "#d63a4a", "#f4ead8", "#1e1e26", "#ff7a9a"],
  greenhouse: ["#fbfdf2", "#e2f5da", "#c8e8bf", "#b0d8a2", "#97c98a", "#3f8a3a", "#66ad55", "#7a5a3a", "#c46a3a"],
  volcano: ["#140c10", "#1f1014", "#3a1614", "#5f2014", "#93301a", "#cf4a1a", "#ff6a1a", "#ff8a24", "#ffb02e", "#ffdc6a"],
};

function board(w: number, h: number) {
  const [canvas, c] = blank(w, h);
  c.scale(1 / PX, 1 / PX);
  const wood = ["#7a4a29", "#6d4124", "#8a5631", "#5c351d", "#472815"].map(toRgb);
  const { lines, knots } = boardGrain(w * PX, h * PX);
  // Which line of grain a pixel lies on is read from a drawing whose colors are only numbers.
  const [, g] = blank(w * 3, h * 3, true);
  g.scale(3 / PX, 3 / PX);
  g.lineCap = "butt";
  g.fillStyle = "rgb(0,0,0)";
  g.fillRect(0, 0, w * PX, h * PX);
  for (const { path, at } of lines) {
    g.strokeStyle = at % 5 === 1 ? "rgb(160,0,0)" : at % 5 === 3 ? "rgb(80,0,0)" : "rgb(0,0,0)";
    g.lineWidth = 10;
    g.stroke(path);
  }
  for (const { path, at } of lines) {
    g.strokeStyle = "rgb(240,0,0)";
    g.lineWidth = PX;
    g.setLineDash([60 + rnd(at, 1) * 190, 25 + rnd(at, 2) * 110]);
    g.lineDashOffset = rnd(at, 3) * 200;
    g.stroke(path);
  }
  g.setLineDash([]);
  for (const { x, y, r } of knots)
    for (const [d, v] of [[1.05, 240], [0.86, 80], [0.6, 240], [0.4, 254]] as const) {
      g.fillStyle = `rgb(${v},0,0)`;
      g.beginPath();
      g.ellipse(x, y, r * d * 1.25, r * d * 0.72, 0, 0, TAU);
      g.fill();
    }
  const read = g.getImageData(0, 0, w * 3, h * 3).data;
  const [, out] = blank(1, 1);
  const image = out.createImageData(w, h);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const v = read[((y * 3 + 1) * w * 3 + x * 3 + 1) * 4];
      let color = v > 250 ? wood[4] : v > 200 ? wood[3] : v > 120 ? wood[2] : v > 40 ? wood[1] : wood[0];
      // Darker toward the rim, in two dithered steps.
      const far = Math.hypot((x / w - 0.5) * 1.15, y / h - 0.48) * 2 - 0.62;
      if (far > bayer(x, y) * 0.8) color = v > 200 ? wood[4] : v > 120 ? wood[0] : v > 40 ? wood[3] : wood[1];
      image.data.set([color[0], color[1], color[2], 255], (y * w + x) * 4);
    }
  c.canvas.getContext("2d")!.putImageData(image, 0, 0);
  return canvas;
}

function backdrop(theme: FruitTheme, w: number, h: number) {
  const [nw, nh] = [Math.ceil(w / PX), Math.ceil(h / PX)];
  if (theme.background === "default") return board(nw, nh);
  const [, c] = blank(nw * 3, nh * 3, true);
  c.scale(3 / PX, 3 / PX);
  // Nothing may be thinner than a pixel, or it would break into crumbs.
  const pen = livePen(c, {
    fill: (g) => g.fill(),
    stroke(g, color) {
      if (color.alpha < 0.16 && theme.background !== "marble") return;
      const width = g.lineWidth;
      g.lineWidth = Math.max(PX, width);
      g.stroke();
      g.lineWidth = width;
    },
  });
  paintBackdrop(pen, plain(theme), w, h);
  const src = c.getImageData(0, 0, nw * 3, nh * 3).data;
  const colors = PALETTES[theme.background].map(toRgb);
  const [canvas, g] = blank(nw, nh);
  const image = g.createImageData(nw, nh);
  const known = new Map<number, number>();
  for (let y = 0; y < nh; y += 1)
    for (let x = 0; x < nw; x += 1) {
      const i = ((y * 3 + 1) * nw * 3 + x * 3 + 1) * 4;
      const key = ((src[i] >> 2) << 12) | ((src[i + 1] >> 2) << 6) | (src[i + 2] >> 2);
      let pair = known.get(key);
      if (pair === undefined) {
        // The best mix of two of the board's colors: which two, and how much of the second.
        let best = 1e9;
        pair = 0;
        for (let a = 0; a < colors.length; a += 1)
          for (let b = a; b < colors.length; b += 1) {
            const [p, q] = [colors[a], colors[b]];
            const gap = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
            const t = gap ? Math.max(0, Math.min(1, ((src[i] - p[0]) * (q[0] - p[0]) + (src[i + 1] - p[1]) * (q[1] - p[1]) + (src[i + 2] - p[2]) * (q[2] - p[2])) / gap)) : 0;
            const step = Math.round(t * 4);
            const at = blend(p, q, step / 4);
            // Far-apart colors make a coarse pattern, so they have to earn it.
            const off = (at[0] - src[i]) ** 2 + (at[1] - src[i + 1]) ** 2 + (at[2] - src[i + 2]) ** 2 + (step % 4 ? gap * 0.09 : 0);
            if (off < best) [best, pair] = [off, a * 1000 + b * 10 + step];
          }
        known.set(key, pair);
      }
      const color = colors[(pair % 10) / 4 > bayer(x, y) ? Math.floor(pair / 10) % 100 : Math.floor(pair / 1000)];
      image.data.set([color[0], color[1], color[2], 255], (y * nw + x) * 4);
    }
  g.putImageData(image, 0, 0);
  return canvas;
}

// ---------------------------------------------------------------------------------------------
// Moving parts
// ---------------------------------------------------------------------------------------------

let scratch: [HTMLCanvasElement, Ctx] | null = null;
type Area = { x0: number; y0: number; x1: number; y1: number };

/** Runs the game's own drawing on a spare screen and keeps only whole pixels of it, with a dark line around them. */
function hard(c: Ctx, area: Area, draw: (g: Ctx) => void, { line = true, faint = 1 } = {}) {
  const { width: w, height: h } = c.canvas;
  const x0 = Math.max(0, Math.floor(area.x0 / PX) - 2);
  const y0 = Math.max(0, Math.floor(area.y0 / PX) - 2);
  const bw = Math.min(w, Math.ceil(area.x1 / PX) + 2) - x0;
  const bh = Math.min(h, Math.ceil(area.y1 / PX) + 2) - y0;
  if (bw <= 0 || bh <= 0) return;
  if (!scratch || scratch[0].width < w || scratch[0].height < h) scratch = blank(w, h, true);
  const g = scratch[1];
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(x0, y0, bw, bh);
  g.setTransform(1 / PX, 0, 0, 1 / PX, 0, 0);
  g.save();
  draw(g);
  g.restore();
  const image = g.getImageData(x0, y0, bw, bh);
  const { data } = image;
  const px = new Uint32Array(data.buffer);
  const solid = new Uint8Array(bw * bh);
  for (let i = 0; i < solid.length; i += 1) {
    const a = data[i * 4 + 3];
    // Faint things break up into a dithered pattern; everything else is there or not.
    solid[i] = a && (faint > 1 ? (a / 255) * faint > bayer((i % bw) + x0, Math.floor(i / bw) + y0) : a > 90) ? 1 : 0;
  }
  for (let i = 0; i < solid.length; i += 1) {
    if (solid[i]) {
      px[i] |= 0xff000000;
      continue;
    }
    px[i] = 0;
    if (!line) continue;
    const x = i % bw;
    const from = x && solid[i - 1] ? i - 1 : x < bw - 1 && solid[i + 1] ? i + 1 : i >= bw && solid[i - bw] ? i - bw : i + bw < solid.length && solid[i + bw] ? i + bw : -1;
    if (from >= 0) px[i] = 0xff28101c;
  }
  g.putImageData(image, x0, y0);
  const m = c.getTransform();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(scratch[0], x0, y0, bw, bh, x0, y0, bw, bh);
  c.setTransform(m);
}

const around = (points: { x: number; y: number }[], reach: number): Area => {
  const area = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
  for (const { x, y } of points) {
    area.x0 = Math.min(area.x0, x - reach);
    area.y0 = Math.min(area.y0, y - reach);
    area.x1 = Math.max(area.x1, x + reach);
    area.y1 = Math.max(area.y1, y + reach);
  }
  return area;
};

export const pixel: Technique = {
  backdrop,
  fruit,
  half,
  bomb,
  motion(c, theme, w, h, now) {
    const glow = theme.background === "night-market" || theme.background === "greenhouse" || theme.background === "diner";
    hard(c, { x0: 0, y0: 0, x1: w, y1: h }, (g) => drawBackdropMotion(g, plain(theme), w, h, now), { line: false, faint: glow ? 1.5 : 1 });
  },
  blade(c, points, now, ms, theme) {
    if (points.length < 2) return;
    hard(c, around(points, 30), (g) => {
      g.lineWidth = 1;
      drawBlade(livePen(g, {
        fill(p, color) {
          p.fillStyle = css(color.rgb, color.alpha < 0.3 ? 0.4 : 1);
          p.fill();
        },
        stroke(p, color) {
          if (color.alpha < 0.32) return;
          p.strokeStyle = color.css;
          p.lineWidth = Math.max(PX * 0.9, p.lineWidth);
          p.stroke();
        },
      }), points, now, ms, plain(theme));
    });
  },
  juice(c, particles, theme) {
    if (!particles.length) return;
    if (theme.juice !== "default" && theme.juice !== "ink") {
      hard(c, around(particles, 48), (g) => drawJuice(livePen(g, { fill: (p, color) => { p.fillStyle = color.css; p.fill(); }, stroke: (p, color) => { p.strokeStyle = color.css; p.lineWidth = Math.max(PX, p.lineWidth); p.stroke(); } }), particles.map((p) => ({ ...p, size: p.size * 1.35 * Math.min(1, 0.45 + p.life) }))));
      return;
    }
    // Drops are square and get smaller in whole pixels.
    const m = c.getTransform();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const drops = particles.map((p) => ({ p, n: Math.max(1, Math.round((p.size / PX) * 2.7 * (0.35 + p.life * 0.75))), x: Math.round(p.x / PX), y: Math.round(p.y / PX) }));
    c.fillStyle = css(LINE);
    for (const { n, x, y } of drops) {
      c.fillRect(x - 1, y, n + 2, n);
      c.fillRect(x, y - 1, n, n + 2);
    }
    for (const { p, n, x, y } of drops) {
      const color = toRgb(p.color);
      c.fillStyle = css(color);
      c.fillRect(x, y, n, n);
      if (n < 2) continue;
      c.fillStyle = css(tone(color, -1));
      c.fillRect(x + 1, y + n - 1, n - 1, 1);
      c.fillStyle = css(tone(color, 2));
      c.fillRect(x, y, 1, 1);
    }
    c.setTransform(m);
  },
  splats(c, splats, theme) {
    if (!splats.length) return;
    if (theme.juice !== "default" && theme.juice !== "ink") {
      hard(c, around(splats, 78), (g) => drawSplats(g, splats), { line: false, faint: 3.2 });
      return;
    }
    for (const splat of splats) {
      const color = theme.juice === "ink" ? "#2c2440" : splat.color;
      const n = blotOf(splat);
      const step = Math.ceil(Math.min(1, splat.life * 1.7) * 6);
      if (!step) continue;
      c.save();
      c.translate(splat.x, splat.y);
      stamp(
        c,
        picture(`s|${color}|${n}|${step}`, () =>
          sprite(48, n, (g) => { g.scale(36, 32); g.fillStyle = color; g.fill(forms().blots[n]); }, (x, y) => (Math.hypot(x + 6, y + 7) < 4 ? 2 : x + y > 14 ? -1 : 0), 0.45, (step / 6) * 0.94),
        ),
      );
      c.restore();
    }
  },
};
