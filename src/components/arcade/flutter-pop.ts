import { PIPE_W } from "./flutter-base";
import { blend, css, light, neonTubes, rnd, tune, TAU, type Box, type Ctx, type Rgb, type Technique } from "./flutter-pen";

/**
 * Flutter's Pop Art: a cheap color print blown up large. Flat loud inks on white, tone made only of Ben-Day dots that
 * grow and shrink, bold black lines that swell on the shadow side, and colors a little off their lines.
 */

const INK: Rgb = [15, 13, 20];
const PAPER: Rgb = [255, 253, 246];

/** Ink from the tube: full strength, with pale and dark colors left pale and dark. */
function punch(color: Rgb): Rgb {
  const l = light(color);
  const loud = tune(color, 1.75);
  return l > 0.88 ? blend(color, PAPER, 0.5) : l < 0.16 ? tune(color, 1.7, 1.15) : loud;
}

/** The second ink of a shape, for its dots: a deeper one, or a brighter one on dark colors. */
const dotInk = (color: Rgb): Rgb => (light(color) < 0.24 ? blend(tune(color, 1.6, 2.1), [120, 110, 255], 0.25) : tune(color, 1.5, light(color) > 0.8 ? 0.8 : 0.62));

/** Rows of dots set crosswise; `size` gives each radius as a share of the spacing (0.5: neighbours touch). */
function dots(g: Ctx, b: Box, gap: number, color: string, size: (x: number, y: number) => number) {
  g.fillStyle = color;
  g.beginPath();
  for (let row = Math.floor((b.y0 * 2) / gap) - 1; row * gap * 0.5 < b.y1 + gap; row += 1)
    for (let i = Math.floor(b.x0 / gap) - 1; i * gap < b.x1 + gap; i += 1) {
      const x = (i + (row % 2 ? 0.5 : 0)) * gap;
      const y = row * gap * 0.5;
      const r = Math.min(0.62, size(x, y)) * gap;
      if (r < gap * 0.07) continue;
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, TAU);
    }
  g.fill();
}

/** A brush line that grows heavy below and to the right. */
function inked(g: Ctx, path: Path2D, width: number, color = css(INK)) {
  g.strokeStyle = color;
  for (const [move, share] of [[0, 1], [0.32, 0.9], [0.6, 0.72]]) {
    g.save();
    g.translate(move * width * 0.5, move * width * 0.55);
    g.lineWidth = width * share;
    g.stroke(path);
    g.restore();
  }
}

export const pop: Technique = {
  name: "pop",
  pad: 6,
  small: 10,
  flat: true,
  contour: { color: css(INK), steps: [...Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos((i / 12) * TAU) * 1.7, Math.sin((i / 12) * TAU) * 1.7]), [2.4, 2.2], [1.6, 2.7], [2.8, 1.2]] },

  piece(g, { path, box, size, span, color, part, behind, rule }) {
    const tint = punch(color);
    const ridge = span > 400;
    const far = part === "sky";
    const w = box.x1 - box.x0;
    const h = box.y1 - box.y0;
    const line = part === "flyer" ? 1.1 : far ? Math.min(3.6, 1.8 + size * 0.02) : 2.4;
    if (part !== "pillar") inked(g, path, line * 1.6, css(far ? blend(INK, punch(behind), light(behind) < 0.3 ? 0 : 0.12) : INK));
    g.fillStyle = css(PAPER);
    g.fill(path, rule);
    g.save();
    g.clip(path, rule);
    // The color plate sits off to one side and leaves a sliver of paper.
    const off = part === "pillar" || ridge ? 0 : part === "flyer" ? 0.7 : Math.min(2.2, 0.8 + size * 0.02);
    g.translate(off, off * 0.8);
    g.fillStyle = css(tint);
    g.fill(path, rule);
    if (part !== "pillar" && size > 15) {
      const gap = far && size > 40 ? 7.5 : part === "flyer" ? 2.8 : 4;
      dots(g, box, gap, css(dotInk(tint)), ridge ? (_, y) => ((y - box.y0) / h) * 0.7 - 0.1 : (x, y) => ((x - box.x0) / w) * 0.34 + ((y - box.y0) / h) * 0.46 - 0.24);
    }
    g.restore();
    if (part === "pillar") inked(g, path, 1.8);
  },

  tiny(c, path, color, span) {
    if (span > 3.4) {
      c.strokeStyle = css(INK);
      c.lineWidth = Math.min(2.2, span * 0.3);
      c.stroke(path);
    }
    c.fillStyle = css(punch(color));
    c.fill(path);
  },

  line(c, { path, width, color, alpha, part }, pass) {
    c.lineCap = "round";
    c.lineJoin = "round";
    if (width >= 2.4 && alpha > 0.3 && pass !== "color") {
      c.save();
      c.translate(0.5, 0.6);
      c.strokeStyle = css(INK, part === "sky" ? 1 : Math.min(1, alpha + 0.2));
      c.lineWidth = width + (width > 4 ? 3.6 : 2.6);
      c.stroke(path);
      c.restore();
    }
    if (pass === "edge") return;
    c.strokeStyle = css(width < 2.4 && light(color) < 0.6 ? INK : punch(color), alpha);
    c.lineWidth = width;
    c.stroke(path);
  },

  /** Two inks only: the upper color flat, the lower one in dots that grow until they close. */
  sky(g, tone, w, h) {
    const [upper, lower] = [punch(tone(0)), punch(tone(h * 0.86))];
    g.fillStyle = css(upper);
    g.fillRect(0, 0, w, h);
    const near = Math.abs(light(upper) - light(lower)) < 0.14;
    const ink = near ? blend(lower, light(lower) > 0.45 ? PAPER : [150, 130, 255], 0.45) : lower;
    dots(g, { x0: 0, y0: 0, x1: w, y1: h }, 12, css(ink), (x, y) => 0.13 + (y / h) * 0.44 + Math.sin(x / 110 + y / 160) * 0.035);
  },

  glow(g, source, w, h) {
    const k = source.width / w;
    const data = source.getContext("2d")!.getImageData(0, 0, source.width, source.height).data;
    const pick = (x: number, y: number) => (Math.min(source.height - 1, Math.max(0, Math.round(y * k))) * source.width + Math.min(source.width - 1, Math.max(0, Math.round(x * k)))) * 4;
    const mid = pick(w / 2, h / 2);
    // The color where the glow is strongest, in dots that shrink as it fades.
    let best = mid;
    for (let i = 0; i < data.length; i += 4 * 97) if (data[i + 3] > data[best + 3]) best = i;
    const peak = Math.max(1, data[best + 3]);
    dots(g, { x0: 0, y0: 0, x1: w, y1: h }, 8, css(punch([data[best], data[best + 1], data[best + 2]])), (x, y) => (data[pick(x, y) + 3] / peak) * 0.5 - 0.03);
  },

  pillar(g, up, h, path, skin) {
    const box = { x0: 0, y0: 0, x1: PIPE_W, y1: h };
    g.save();
    path();
    g.clip();
    const dark = skin === "magma" || skin === "neon";
    if (skin === "") {
      // A comic crystal: one flat bright face, one face in shadow.
      g.fillStyle = css(INK);
      const y = up ? 0 : h;
      const dir = up ? 1 : -1;
      g.beginPath();
      g.moveTo(PIPE_W * 0.5 - 0.6, y);
      g.lineTo(PIPE_W * 0.66, y + dir * 30);
      g.lineTo(PIPE_W * 0.66 + 1.6, y + dir * h);
      g.lineTo(PIPE_W * 0.66 - 1.6, y + dir * h);
      g.lineTo(PIPE_W * 0.66 - 1.6, y + dir * 30);
      g.fill();
    }
    dots(g, box, 7, dark ? "rgba(255, 90, 160, 0.75)" : "rgba(20, 14, 60, 0.5)", (x) => (x / PIPE_W) * 0.86 - 0.42);
    if (skin === "neon") neonTubes(g, path, "#ff2fc8");
    // Gloss: hard white bars, as a comic draws anything shiny.
    g.fillStyle = css(PAPER, dark ? 0.55 : 0.92);
    for (let i = 0; i * 118 < h && skin !== "neon"; i += 1) {
      const y = up ? 34 + i * 118 : h - 34 - i * 118 - 58;
      g.beginPath();
      g.roundRect(9, y + rnd(i) * 8, 6, 44, 3);
      g.roundRect(9, y + rnd(i) * 8 + 49, 6, 8, 3);
      g.fill();
    }
    g.restore();
    const rim = new Path2D();
    const [y, dir] = up ? [0, 1] : [h, -1];
    rim.moveTo(0, y + dir * (h + 9));
    rim.lineTo(0, y + dir * 18);
    rim.lineTo(PIPE_W / 2, y);
    rim.lineTo(PIPE_W, y + dir * 18);
    rim.lineTo(PIPE_W, y + dir * (h + 9));
    g.strokeStyle = css(PAPER, 0.85);
    g.lineWidth = 7.5;
    g.stroke(rim);
    g.strokeStyle = css(INK);
    g.lineWidth = 4.6;
    g.stroke(rim);
    g.fillStyle = css(INK);
    g.fillRect(PIPE_W - 4.4, up ? 18 : 0, 4.4, h - 18);
  },

  ground(g, w, h, { body, top, stripe }) {
    const tint = punch(body);
    g.fillStyle = css(tint);
    g.fillRect(0, 0, w, h);
    dots(g, { x0: 0, y0: 8, x1: w, y1: h }, 7, css(dotInk(tint)), (_, y) => ((y - 8) / h) * 0.62 - 0.06);
    // Slanting speed marks with a point at each end.
    g.fillStyle = css(blend(INK, punch(stripe), 0.1));
    for (let x = 0; x < w; x += 70) {
      g.beginPath();
      g.moveTo(x + 40, 16);
      g.lineTo(x + 46, 17);
      g.lineTo(x + 20, h - 10);
      g.closePath();
      g.moveTo(x + 58, 24);
      g.lineTo(x + 62, 25);
      g.lineTo(x + 45, 52);
      g.closePath();
      g.fill();
    }
    g.fillStyle = css(punch(top));
    g.fillRect(0, 0, w, 9);
    g.fillStyle = css(PAPER);
    g.fillRect(0, 2, w, 2);
    g.fillStyle = css(INK);
    g.fillRect(0, -2, w, 4);
    g.fillRect(0, 8, w, 2.4);
  },
};
