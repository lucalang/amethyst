import { mix, withAlpha } from "./engine";
import { BOMB_RADIUS, blank, blend, blotOf, boardGrain, clipRound, css, fleshColor, fleshMarks, forms, leafColor, light, livePen, outerMarks, pictures, rnd, skinColor, skinMarks, sortOf, SPARK, steps, TAU, type Ctx, type Ink, type Rgb, type Technique } from "./fruit-kit";
import { drawBackdropMotion, drawBlade, drawJuice, drawSplats, paintBackdrop, type FruitKind, type FruitTheme } from "./fruit-look";

/**
 * Fruit Slice's Neon Sign. Fruit are bent glass tubes on smoked glass: a hot core in colored gas, a glint along the
 * glass, black caps where the current goes in and steel clips that hold them. The board is a wall at night, painted with
 * the equipped background, and every sign that flies past throws its light on it.
 */

const picture = pictures(160);
const plain = (theme: FruitTheme): FruitTheme => ({ ...theme, style: "smooth" });
/** Gas never glows dark: colors are lifted until they shine. */
const gas = (color: string) => {
  // Full strength first, white only for hues that stay dim even then.
  const rgb = rgbOf(color);
  const k = 255 / Math.max(60, ...rgb);
  const strong = rgb.map((v) => Math.min(255, v * k)) as Rgb;
  const grey = Math.min(...strong) * 0.3;
  const pure = strong.map((v) => (v - grey) * (255 / (255 - grey))) as Rgb;
  return css(blend(pure, [255, 255, 255], Math.max(0, 0.42 - light(pure)) * 0.75));
};
const rgbOf = (color: string): Rgb => {
  const m = /(\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(color);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  const v = parseInt(color.slice(1), 16);
  return [v >> 16, (v >> 8) & 255, v & 255];
};

function sign(key: string, half: number, scale: number, paint: (c: Ctx, k: number) => void) {
  const k = steps(scale);
  return picture(`${key}@${k}`, () => {
    const [canvas, c] = blank(half * 2 * k, half * 2 * k);
    c.setTransform(k, 0, 0, k, half * k, half * k);
    c.lineCap = c.lineJoin = "round";
    paint(c, k);
    return canvas;
  });
}

const put = (c: Ctx, canvas: HTMLCanvasElement, half: number) => c.drawImage(canvas, -half, -half, half * 2, half * 2);

/** The gas in a fruit: its own hue; pink ones lean away from the red that means danger. */
const gasOf = (kind: FruitKind, skin: string) => {
  const hue = sortOf(kind) === "peach" ? "#ff6fc4" : kind.skin;
  return skin === "default" || skin === "polka" ? hue : skin === "cosmic" ? mix(hue, "#9a7bff", 0.22) : sortOf(kind) === "peach" && skin !== "golden" ? hue : skinColor(kind, skin);
};

/** One lit glass tube along a path. `k` is canvas px per unit, for the glow. */
function tube(c: Ctx, k: number, path: Path2D, color: string, width: number, glow = 1) {
  const lit = gas(color);
  const line = (style: string, w: number) => {
    c.strokeStyle = style;
    c.lineWidth = w;
    c.stroke(path);
  };
  if (glow) {
    c.save();
    c.shadowColor = lit;
    c.shadowBlur = width * 4.2 * k * glow;
    line(withAlpha(lit, 0.85), width * 0.9);
    c.shadowBlur = width * 1.5 * k * glow;
    line(withAlpha(lit, 0.85), width * 0.9);
    c.restore();
  }
  // The glass itself, darker at its edges, then the gas and its hot middle.
  line(mix(lit, "#12081e", 0.5), width);
  line(lit, width * 0.76);
  line(mix(lit, "#ffffff", 0.45), width * 0.46);
  line(mix(lit, "#ffffff", 0.88), width * 0.24);
  c.save();
  c.translate(-width * 0.27, -width * 0.27);
  line("rgba(255,255,255,.4)", width * 0.1);
  c.restore();
}

/** The black cap at the end of a tube, with its steel ring. The tube comes in from `turn`. */
function cap(c: Ctx, x: number, y: number, turn: number, width: number) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.fillStyle = "#0d0a12";
  c.fillRect(-width * 0.5, -width * 0.72, width * 1.7, width * 1.44);
  c.fillStyle = "#b9b4c6";
  c.fillRect(-width * 0.5, -width * 0.72, width * 0.3, width * 1.44);
  c.fillStyle = "rgba(255,255,255,.3)";
  c.fillRect(-width * 0.1, -width * 0.5, width * 1.2, width * 0.25);
  c.restore();
}

/** A steel clip across the tube, screwed to the glass behind it. */
function clip(c: Ctx, x: number, y: number, turn: number, width: number) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.fillStyle = "#4b4658";
  c.fillRect(-width * 1.3, -width * 0.27, width * 2.6, width * 0.54);
  c.fillStyle = "#e9e5f2";
  c.fillRect(-width * 1.3, -width * 0.27, width * 2.6, width * 0.18);
  c.restore();
}

const arc = (r: number, from: number, to: number) => {
  const path = new Path2D();
  path.arc(0, 0, r, from, to);
  return path;
};

/** Smoked glass, faintly lit in the color of the tube in front of it. */
function plate(c: Ctx, r: number, color: string, shape: Path2D) {
  c.fillStyle = "rgba(11,7,20,.82)";
  c.fill(shape);
  c.save();
  c.clip(shape);
  const lit = c.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
  lit.addColorStop(0, withAlpha(gas(color), 0.3));
  lit.addColorStop(1, withAlpha(gas(color), 0.5));
  c.fillStyle = lit;
  c.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
  c.fillStyle = "rgba(255,255,255,.07)";
  c.beginPath();
  c.moveTo(-r, r * 0.35);
  c.lineTo(r * 0.35, -r);
  c.lineTo(-r, -r);
  c.fill();
  c.restore();
}

/** What a skin looks like as a sign: lines become thin tubes, surfaces become colored glass with a tube around them. */
function skinTubes(c: Ctx, k: number, kind: FruitKind, skin: string) {
  const base = gasOf(kind, skin);
  const thin = 0.085;
  const line = (draw: (p: Path2D) => void, color: string, width = thin) => {
    const path = new Path2D();
    draw(path);
    tube(c, k, path, color, width, 0.7);
  };
  switch (skin) {
    case "polka":
      // The painted flower of the porcelain, bent from white tube.
      for (let i = 0; i < 6; i += 1) line((p) => { const a = (i / 6) * TAU; p.moveTo(0, 0); p.quadraticCurveTo(Math.cos(a - 0.5) * 0.36, Math.sin(a - 0.5) * 0.36, Math.cos(a) * 0.52, Math.sin(a) * 0.52); p.quadraticCurveTo(Math.cos(a + 0.5) * 0.36, Math.sin(a + 0.5) * 0.36, 0, 0); }, "#ffffff", 0.06);
      line((p) => p.arc(0, 0, 0.72, 0, TAU), mix(kind.skin, "#ffffff", 0.3), 0.06);
      return;
    case "glossy":
      line((p) => p.ellipse(0, -0.42, 0.46, 0.17, 0, 0, TAU), "#ffffff");
      for (let i = 0; i < 16; i += 1) line((p) => p.arc(Math.cos((i / 16) * TAU) * 0.72, Math.sin((i / 16) * TAU) * 0.72, 0.012, 0, TAU), "#ffffff", 0.07);
      return;
    case "frosted":
      line((p) => { p.moveTo(-0.7, -0.12); for (let i = 0; i < 5; i += 1) p.quadraticCurveTo(-0.56 + i * 0.28, i % 2 ? 0 : 0.16, -0.42 + i * 0.28, -0.12); }, "#bfeaff");
      for (const [x, y, r] of [[-0.25, -0.44, 0.19], [0.3, -0.42, 0.14], [0.05, 0.44, 0.22]]) line((p) => { for (let i = 0; i < 3; i += 1) { const a = (i / 3) * Math.PI + 0.5; p.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); p.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } }, "#e8fbff", 0.065);
      return;
    case "faces":
      for (const side of [-1, 1]) {
        line((p) => p.ellipse(side * 0.29, -0.12, 0.09, 0.15, 0, 0, TAU), "#ffffff", 0.1);
        line((p) => { p.moveTo(side * 0.6, 0.2); p.lineTo(side * 0.48, 0.2); }, "#ff6f9a", 0.09);
      }
      line((p) => p.arc(0, 0.1, 0.27, Math.PI * 0.1, Math.PI * 0.9), "#ffffff", 0.1);
      return;
    case "plush":
      for (let i = 0; i < 14; i += 1) line((p) => p.arc(0, 0, 0.7, (i / 14) * TAU, ((i + 0.5) / 14) * TAU), mix(base, "#ffffff", 0.6), 0.07);
      for (let i = 0; i < 5; i += 1) line((p) => { const [x, y] = [0.2 * Math.sin(i * 1.5), -0.4 + i * 0.2]; p.moveTo(x - 0.11, y - 0.05); p.lineTo(x + 0.11, y + 0.05); }, mix(base, "#ffffff", 0.6), 0.07);
      return;
    case "golden":
      for (const [x, w] of [[-0.28, 0.13], [0, 0.08], [0.24, 0.05]]) line((p) => { p.moveTo(x - 0.34, 0.44); p.lineTo(x + 0.34, -0.5); }, "#ffe9a0", w);
      return;
    case "cosmic":
      for (const turn of [0.4, 0.4 + Math.PI]) line((p) => { for (let i = 2; i <= 15; i += 1) p.lineTo(Math.cos(turn + i * 0.21) * i * 0.047, Math.sin(turn + i * 0.21) * i * 0.047); }, mix(kind.skin, "#c9a6ff", 0.4), 0.1);
      for (let i = 0; i < 6; i += 1) line((p) => { const [a, r] = [i * 1.05 + 0.9, 0.42 + (i % 2) * 0.26]; p.arc(Math.cos(a) * r, Math.sin(a) * r, 0.015, 0, TAU); }, "#ffffff", i % 2 ? 0.09 : 0.06);
      return;
    case "knitted":
      for (let row = -2; row <= 2; row += 1) for (let col = -1; col <= 1; col += 1) if (Math.abs(row) < 2 || !col) line((p) => { const [x, y] = [col * 0.44, row * 0.27]; p.moveTo(x - 0.17, y - 0.1); p.lineTo(x, y + 0.08); p.lineTo(x + 0.17, y - 0.1); }, mix(base, "#ffffff", 0.35), 0.075);
      return;
    case "stained-glass":
      // The panes glow by themselves; the lead between them stays dark.
      c.save();
      clipRound(c, 0.84);
      for (const mark of skinMarks(kind, skin)) {
        if (mark.fill) {
          c.globalAlpha = 0.85;
          c.fillStyle = gas(mark.fill);
          c.fill(mark.path);
        } else {
          c.globalAlpha = 1;
          c.strokeStyle = "#0d0a12";
          c.lineWidth = 0.1;
          c.stroke(mark.path);
        }
      }
      c.restore();
      return;
    case "disco":
      c.save();
      clipRound(c, 0.84);
      c.globalAlpha = 0.72;
      for (const mark of skinMarks(kind, skin)) {
        c.fillStyle = mark.fill!;
        c.fill(mark.path);
      }
      c.restore();
      line((p) => { p.moveTo(-0.34, -0.52); p.lineTo(-0.34, -0.14); p.moveTo(-0.53, -0.33); p.lineTo(-0.15, -0.33); }, "#ffffff", 0.07);
      return;
  }
  const sort = sortOf(kind);
  if (sort === "golden") {
    for (const [x, y, d] of [[0.22, 0.2, 0.34], [-0.36, 0.34, 0.16]])
      line((p) => { for (let i = 0; i < 8; i += 1) p.lineTo(x + Math.sin((i / 8) * TAU) * d * (i % 2 ? 0.3 : 1), y - Math.cos((i / 8) * TAU) * d * (i % 2 ? 0.3 : 1)); p.closePath(); }, "#fff6c8", 0.07);
  } else if (sort === "ice") {
    line((p) => { for (let i = 0; i < 7; i += 1) p.lineTo(Math.cos((i / 7) * TAU + 0.3) * 0.58, Math.sin((i / 7) * TAU + 0.3) * 0.58); p.closePath(); }, "#eafaff", 0.07);
    line((p) => { for (let i = 0; i < 7; i += 1) { const a = (i / 7) * TAU + 0.3; p.moveTo(Math.cos(a) * 0.58, Math.sin(a) * 0.58); p.lineTo(Math.cos(a) * 0.8, Math.sin(a) * 0.8); } }, "#bfeaff", 0.05);
    line((p) => p.arc(0, 0, 0.29, 0, TAU), "#ff9a3a", 0.1);
  } else if (sort === "pomegranate") {
    for (const x of [-0.5, 0, 0.5]) line((p) => { p.moveTo(x * 0.4, -0.72); p.bezierCurveTo(x * 1.35, -0.4, x * 1.35, 0.4, x * 0.4, 0.72); }, "#ff6a8a", 0.045);
  } else if (sort === "melon") for (const x of [-0.42, 0, 0.42]) line((p) => { p.moveTo(x * 0.6, -0.64); p.bezierCurveTo(x * 1.5 - 0.1, -0.3, x * 1.5 + 0.1, 0.3, x * 0.6, 0.64); }, mix(base, "#c6ff8a", 0.45), 0.1);
  else if (sort === "plum" || sort === "peach") line((p) => { p.moveTo(0.02, -0.66); p.bezierCurveTo(0.36, -0.4, 0.36, 0.1, 0.1, 0.42); }, mix(base, "#ffffff", 0.25), 0.09);
  else for (let i = 0; i < 3; i += 1) line((p) => { const a = i * 2.1 + 0.6; p.arc(0, 0, 0.42, a, a + 0.5); }, mix(base, "#ffffff", 0.3), 0.08);
  line((p) => p.arc(0, 0, 0.66, Math.PI * 1.1, Math.PI * 1.36), "#ffffff", 0.08);
}

/** Soft light on the wall behind a sign. */
function pool(c: Ctx, color: string, r: number, strength: number) {
  // Built at its size on screen and set down unturned: copying is far cheaper than scaling a light this big.
  const m = c.getTransform();
  const half = Math.max(4, Math.round((r * Math.hypot(m.a, m.b)) / 4) * 4);
  const glow = picture(`pool|${color}|${half}`, () => {
    const [canvas, g] = blank(half * 2, half * 2);
    const lit = g.createRadialGradient(half, half, 2, half, half, half);
    const shine = gas(color);
    for (const [at, a] of [[0, 1], [0.3, 0.62], [0.6, 0.2], [1, 0]]) lit.addColorStop(at, withAlpha(shine, a));
    g.fillStyle = lit;
    g.fillRect(0, 0, half * 2, half * 2);
    return canvas;
  });
  c.save();
  c.globalAlpha = strength;
  c.globalCompositeOperation = "lighter";
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(glow, Math.round(m.e) - half, Math.round(m.f) - half);
  c.restore();
}

function fruit(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const half = r * 1.6;
  const base = gasOf(kind, theme.skin);
  pool(c, base, r * 3.1, 0.55);
  put(
    c,
    sign(`f|${kind.skin}|${theme.skin}`, half, scale, (g, k) => {
      g.scale(r, r);
      const u = k * r;
      const disc = arc(0.97, 0, TAU);
      plate(g, 1, base, disc);
      skinTubes(g, u, kind, theme.skin);
      // The round tube starts and ends at the top, where both ends bend back to their caps.
      const ring = new Path2D();
      const gap = 0.2;
      ring.arc(0, 0, 0.92, -Math.PI / 2 + gap, -Math.PI / 2 - gap + TAU);
      const w = 0.175;
      if (kind.leaf) {
        const { leaf, vein } = forms();
        g.fillStyle = "rgba(11,7,20,.8)";
        g.fill(leaf);
        g.fillStyle = withAlpha(leafColor(theme.skin), 0.35);
        g.fill(leaf);
        tube(g, u, leaf, leafColor(theme.skin), 0.095, 0.8);
        tube(g, u, vein, leafColor(theme.skin), 0.05, 0);
      }
      for (const mark of outerMarks(kind)) {
        g.fillStyle = "rgba(11,7,20,.8)";
        g.fill(mark.path);
        tube(g, u, mark.path, mark.fill!, 0.05, 0.8);
      }
      tube(g, u, ring, base, w);
      for (const side of [-1, 1]) cap(g, side * Math.sin(gap) * 0.92, -Math.cos(gap) * 0.92, side > 0 ? Math.PI + gap : -gap, w * 0.82);
      for (const a of [0.5, Math.PI - 0.5, Math.PI / 2 + 0.1]) clip(g, Math.cos(a) * 0.92, Math.sin(a) * 0.92, a, w * 0.75);
    }),
    half,
  );
}

function half(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const size = r * 1.35;
  const base = gasOf(kind, theme.skin);
  const flesh = fleshColor(kind, theme.skin);
  pool(c, flesh, r * 2.6, 0.26);
  put(
    c,
    sign(`h|${kind.skin}|${theme.skin}`, size, scale, (g, k) => {
      g.scale(r, r);
      const u = k * r;
      const bowl = (d: number, top = 0) => {
        const p = new Path2D();
        p.moveTo(d, top);
        p.arc(0, top, d, 0, Math.PI);
        p.closePath();
        return p;
      };
      plate(g, 1, flesh, bowl(0.98));
      const sort = sortOf(kind);
      const marks = fleshMarks(kind, theme.skin);
      if (sort === "orange" || sort === "lime" || sort === "lemon") for (const mark of marks.slice(1, 6)) tube(g, u, mark.path, mix(kind.skin, flesh, 0.35), 0.07, 0.6);
      else for (const mark of marks.slice(2)) {
        if (mark.faint) continue;
        g.fillStyle = "#0d0a12";
        if (mark.fill) g.fill(mark.path);
        tube(g, u, mark.path, mark.fill && sort === "melon" ? mix(flesh, "#ffffff", 0.4) : sort === "ice" ? "#ff9a3a" : sort === "pomegranate" ? "#ff4d68" : mix(flesh, "#ff9a5a", 0.4), 0.045, 0.6);
      }
      tube(g, u, bowl(0.78, 0.055), flesh, 0.085, 0.8);
      // The rind is an open tube with a cap at each end of the cut.
      tube(g, u, arc(0.94, 0.06, Math.PI - 0.06), base, 0.13);
      cap(g, 0.94, 0.05, -Math.PI / 2, 0.1);
      cap(g, -0.94, 0.05, -Math.PI / 2, 0.1);
      for (const a of [0.9, Math.PI - 0.9]) clip(g, Math.cos(a) * 0.94, Math.sin(a) * 0.94, a, 0.1);
    }),
    size,
  );
}

function bomb(c: Ctx, _theme: FruitTheme, now: number, animate: boolean, scale: number) {
  const r = BOMB_RADIUS;
  const size = r * 1.95;
  pool(c, "#ff2a2a", r * 3.3, 0.5 + (animate ? Math.sin(now / 120) * 0.14 : 0));
  put(
    c,
    sign("bomb", size, scale, (g, k) => {
      const { cap: neck, fuse, cross } = forms();
      g.scale(r, r);
      const u = k * r;
      // Solid black enamel, nothing like the see-through fruit.
      const steel = g.createRadialGradient(-0.35, -0.4, 0.05, 0, 0, 1.12);
      steel.addColorStop(0, "#4a4359");
      steel.addColorStop(0.5, "#17131f");
      steel.addColorStop(1, "#050308");
      g.fillStyle = steel;
      g.beginPath();
      g.arc(0, 0, 1.12, 0, TAU);
      g.fill();
      g.fillStyle = "#6f6782";
      g.fill(neck);
      g.fillStyle = "#c9c3d8";
      g.fillRect(-0.24, -1.24, 0.12, 0.3);
      tube(g, u, fuse, "#ffcf5a", 0.09);
      tube(g, u, arc(1.02, 0, TAU), "#ff2222", 0.16, 1.1);
      tube(g, u, arc(0.77, 0, TAU), "#ff2222", 0.06, 0.5);
      tube(g, u, cross, "#ff2a22", 0.28, 1.1);
      for (const a of [0.75, 2.4, 3.9, 5.5]) clip(g, Math.cos(a) * 1.02, Math.sin(a) * 1.02, a, 0.1);
    }),
    size,
  );
  const beat = animate ? Math.floor(now / 90) % 2 : 0;
  c.save();
  c.translate(SPARK[0] * r, SPARK[1] * r);
  c.rotate(beat * 0.6);
  put(c, sign("spark", 16, scale, (g, k) => { const p = new Path2D(); for (let i = 0; i < 6; i += 1) { const a = (i / 6) * TAU; p.moveTo(Math.cos(a) * 2.5, Math.sin(a) * 2.5); p.lineTo(Math.cos(a) * 7.5, Math.sin(a) * 7.5); } tube(g, k, p, "#ffd84a", 1.9); }), beat ? 18 : 14);
  c.restore();
}

// ---------------------------------------------------------------------------------------------
// The wall
// ---------------------------------------------------------------------------------------------

const [BRICK_W, BRICK_H] = [62, 25];

/** Bricks as light and dark on grey, to be laid over the painting. */
function bricks(w: number, h: number, scale: number) {
  const [canvas, c] = blank(w * scale, h * scale);
  c.scale(scale, scale);
  c.fillStyle = "#3b3844";
  c.fillRect(0, 0, w, h);
  for (let row = 0; row * BRICK_H < h; row += 1)
    for (let col = -1; col * BRICK_W < w; col += 1) {
      const n = row * 41 + col;
      const [x, y] = [col * BRICK_W + (row % 2) * (BRICK_W / 2) + 1.6 + rnd(n, 1) * 0.8, row * BRICK_H + 1.5 + rnd(n, 2) * 0.7];
      const [bw, bh] = [BRICK_W - 3.4 - rnd(n, 3), BRICK_H - 3.2];
      const tone = 158 + rnd(n, 4) * 74;
      c.fillStyle = css([tone, tone * 0.97, tone * 0.98]);
      c.beginPath();
      c.roundRect(x, y, bw, bh, 2.2);
      c.fill();
      c.fillStyle = "rgba(255,255,255,.55)";
      c.fillRect(x + 2, y + 0.4, bw - 4, 1.2);
      c.fillStyle = "rgba(0,0,0,.42)";
      c.fillRect(x + 2, y + bh - 1.6, bw - 4, 1.6);
      for (let i = 0; i < 7; i += 1) {
        c.fillStyle = i % 2 ? "rgba(0,0,0,.2)" : "rgba(255,255,255,.2)";
        c.fillRect(x + 3 + rnd(n * 7 + i, 5) * (bw - 8), y + 3 + rnd(n * 7 + i, 6) * (bh - 7), 1 + rnd(n + i, 7) * 2.6, 1 + rnd(n + i, 8) * 1.4);
      }
    }
  return canvas;
}

function planks(c: Ctx, w: number, h: number) {
  c.fillStyle = "#9a6237";
  c.fillRect(0, 0, w, h);
  const { lines, knots } = boardGrain(w, h);
  for (const { path, at } of lines) {
    c.strokeStyle = at % 3 ? withAlpha("#5a3216", 0.35 + rnd(at, 1) * 0.35) : withAlpha("#dca36a", 0.35);
    c.lineWidth = 1 + rnd(at, 2) * 3.4;
    c.stroke(path);
  }
  for (const { x, y, r } of knots)
    for (const [d, a] of [[1, 0.35], [0.62, 0.45], [0.3, 0.7]] as const) {
      c.fillStyle = withAlpha("#4a2610", a);
      c.beginPath();
      c.ellipse(x, y, r * d * 1.2, r * d * 0.7, 0.08, 0, TAU);
      c.fill();
    }
}

/** Boards that are a wall of their own already; everything else is painted on brick. */
const WALLS = new Set(["default", "bamboo", "marble", "greenhouse"]);

function backdrop(theme: FruitTheme, w: number, h: number, scale: number) {
  const [canvas, c] = blank(Math.round(w * scale), Math.round(h * scale));
  c.scale(canvas.width / w, canvas.height / h);
  if (theme.background === "default") planks(c, w, h);
  else paintBackdrop(c, plain(theme), w, h);
  const [tiny, t] = blank(8, 8, true);
  t.drawImage(canvas, 0, 0, 8, 8);
  const data = t.getImageData(0, 0, tiny.width, 8).data;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += light([data[i], data[i + 1], data[i + 2]]);
  const mean = sum / 64;
  if (mean < 0.22) {
    // Night scenes are painted in lighter paint, or the wall would be black on black.
    c.globalCompositeOperation = "screen";
    c.drawImage(canvas, 0, 0, w, h);
    c.globalCompositeOperation = "source-over";
  }
  // Sign painters use strong paint, so its colors survive the dark.
  const paintwork = c.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0, d = paintwork.data; i < d.length; i += 4) {
    const grey = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    for (let n = 0; n < 3; n += 1) d[i + n] = grey + (d[i + n] - grey) * (theme.background === "default" ? 1.15 : 1.6);
  }
  c.putImageData(paintwork, 0, 0);
  if (!WALLS.has(theme.background)) {
    c.globalCompositeOperation = "multiply";
    c.drawImage(bricks(w, h, scale), 0, 0, w, h);
  }
  // Lights out: one cold lamp above, darkness toward the floor and corners.
  c.globalCompositeOperation = "multiply";
  const dark = Math.min(0.8, 0.36 / Math.max(0.17, mean));
  const lamp = c.createRadialGradient(w * 0.5, h * 0.22, 30, w * 0.5, h * 0.42, Math.max(w, h) * 0.72);
  const tone = (d: number) => css([188 * d + 16, 172 * d + 12, 212 * d + 22]);
  lamp.addColorStop(0, tone(dark * 1.35));
  lamp.addColorStop(0.55, tone(dark * 0.86));
  lamp.addColorStop(1, tone(dark * 0.48));
  c.fillStyle = lamp;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "source-over";
  return canvas;
}

// ---------------------------------------------------------------------------------------------
// Light in motion
// ---------------------------------------------------------------------------------------------

/** Glowing versions of moving shapes: a wide faint line, a narrower one, the color, and a pale middle. */
function glowPen(c: Ctx, reach: number, strength = 1) {
  const lift = (color: Ink): Rgb => (light(color.rgb) < 0.2 ? [150, 96, 255] : color.rgb);
  return livePen(c, {
    fill(g, color) {
      const [rgb, a] = [lift(color), Math.min(1, color.alpha * strength)];
      const dark = light(color.rgb) < 0.2;
      g.lineJoin = "round";
      for (const [w, o] of [[2, 0.13], [1, 0.26]]) {
        g.strokeStyle = css(rgb, a * o);
        g.lineWidth = reach * w;
        g.stroke();
      }
      g.fillStyle = css(dark ? blend(color.rgb, [0, 0, 0], 0.5) : color.rgb, a);
      g.fill();
      // Dark blades and ink show as black glass with a violet edge.
      g.strokeStyle = css(blend(rgb, [255, 255, 255], dark ? 0.25 : 0.55), a * 0.9);
      g.lineWidth = dark ? 1.6 : 0.9;
      g.stroke();
    },
    stroke(g, color) {
      const [rgb, a, width] = [lift(color), Math.min(1, color.alpha * strength), g.lineWidth];
      for (const [w, o] of [[2, 0.12], [1, 0.24]]) {
        g.strokeStyle = css(rgb, a * o);
        g.lineWidth = width + reach * w;
        g.stroke();
      }
      g.strokeStyle = css(rgb, a);
      g.lineWidth = width;
      g.stroke();
      if (width < 1.2) return;
      g.strokeStyle = css(blend(rgb, [255, 255, 255], 0.7), a * 0.85);
      g.lineWidth = width * 0.4;
      g.stroke();
    },
  });
}

export const neon: Technique = {
  backdrop,
  fruit,
  half,
  bomb,
  motion(c, theme, w, h, now) {
    c.save();
    c.globalAlpha = 0.55;
    drawBackdropMotion(c, plain(theme), w, h, now);
    c.restore();
  },
  blade: (c, points, now, ms, theme) => drawBlade(glowPen(c, 6, 1.3), points, now, ms, plain(theme)),
  juice(c, particles, theme) {
    if (theme.juice !== "default") return drawJuice(glowPen(c, 3, 1.4), particles.map((p) => ({ ...p, size: p.size * 1.15 })));
    // Drops are short bits of lit tube flying along their way.
    c.lineCap = "round";
    for (const p of particles) {
      const speed = Math.hypot(p.vx, p.vy) || 1;
      const long = p.size * (0.8 + Math.min(1.6, speed / 150));
      const rgb = rgbOf(p.color);
      const a = Math.min(1, p.life * 1.8);
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x - (p.vx / speed) * long, p.y - (p.vy / speed) * long);
      for (const [w, o, white] of [[4.4, 0.14, 0], [2.6, 0.26, 0], [1.25, 1, 0], [0.5, 0.95, 0.75]]) {
        c.strokeStyle = css(blend(rgb, [255, 255, 255], white), a * o);
        c.lineWidth = p.size * w;
        c.stroke();
      }
    }
  },
  splats(c, splats, theme) {
    if (theme.juice !== "default" && theme.juice !== "ink") return drawSplats(glowPen(c, 3, 2), splats);
    for (const splat of splats) {
      const color = theme.juice === "ink" ? "#8a5cff" : splat.color;
      const n = blotOf(splat);
      c.save();
      c.globalAlpha = Math.min(1, splat.life * 1.4) * 0.6;
      c.translate(splat.x, splat.y);
      c.rotate(splat.blobs[0].rot);
      put(
        c,
        sign(`s|${color}|${n}`, 62, 1.25, (g, k) => {
          const blot = forms().blots[n];
          g.scale(32, 32);
          g.fillStyle = theme.juice === "ink" ? "rgba(5,3,10,.85)" : withAlpha(color, 0.2);
          g.fill(blot);
          tube(g, k * 32, blot, color, 0.09);
        }),
        62,
      );
      c.restore();
    }
  },
};
