import { PIPE_W } from "./flutter-base";
import { blank, blend, css, dice, light, neonTubes, rnd, tune, TAU, type Box, type Ctx, type Rgb, type Technique } from "./flutter-pen";

/**
 * Flutter's Ukiyo-e Woodblock: flat water-based inks on washi. The color blocks sit a hair off the carved outlines,
 * wood grain shows in the ink, and colors fade by hand from one edge (bokashi).
 */

const INK: Rgb = [36, 32, 44];
const WASHI: Rgb = [243, 231, 205];
const TILE = 240;
let grainTile: HTMLCanvasElement | null = null;

/** The plank the color was printed from: long lines that swing round a few knots, and flecks where ink missed. */
function plank() {
  if (grainTile) return grainTile;
  const [canvas, g] = blank(TILE * 2, TILE * 2);
  g.scale(2, 2);
  const r = dice(5);
  const knots = [[60, 74, 20], [186, 176, 26]];
  for (let line = 0; line < 62; line += 1) {
    const y0 = (line / 62) * TILE;
    const dark = line % 3 !== 0;
    g.strokeStyle = dark ? `rgba(70, 40, 40, ${r(0.03, 0.1)})` : `rgba(255, 248, 226, ${r(0.05, 0.13)})`;
    g.lineWidth = r(0.5, 1.5);
    for (const oy of [-TILE, 0, TILE]) {
      g.beginPath();
      for (let x = 0; x <= TILE; x += 4) {
        let y = y0 + Math.sin((x / TILE) * TAU + line * 0.12) * 3.2;
        for (const [kx, ky, size] of knots) {
          const away = y0 - ky;
          y += Math.sign(away || 1) * size * 0.5 * Math.exp(-((x - kx) ** 2) / 900) * Math.exp(-Math.abs(away) / 22);
        }
        if (x) g.lineTo(x, y + oy);
        else g.moveTo(x, y + oy);
      }
      g.stroke();
    }
  }
  // Fibers of the paper and spots the ink did not reach.
  for (let i = 0; i < 170; i += 1) {
    const [x, y, a, len] = [r(8, TILE - 8), r(8, TILE - 8), r(0, TAU), r(1, 5)];
    g.strokeStyle = i % 2 ? `rgba(255, 250, 232, ${r(0.08, 0.26)})` : `rgba(96, 66, 50, ${r(0.05, 0.14)})`;
    g.lineWidth = r(0.3, 0.7);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  return (grainTile = canvas);
}

function printed(g: Ctx, b: Box, seed: number, upright = false) {
  const pattern = g.createPattern(plank(), "repeat");
  if (!pattern) return;
  pattern.setTransform(new DOMMatrix().translate((seed * 3) % TILE, (seed * 11) % TILE).rotate(upright ? 90 : 0).scale(0.5));
  g.fillStyle = pattern;
  g.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
}

/** Paint as plant and mineral inks: strong, and warmed by the paper under them. */
const pigment = (color: Rgb): Rgb => blend(tune(color, 1.34, 1.08), WASHI, light(color) > 0.8 ? 0.26 : 0.07);

/** A line cut with a knife: it swells and thins with its direction. */
function carved(g: Ctx, path: Path2D, width: number, color: string) {
  g.strokeStyle = color;
  g.lineWidth = width * 0.62;
  for (const at of [-1, -0.33, 0.33, 1]) {
    g.save();
    g.translate(at * width * 0.42, at * width * 0.3);
    g.stroke(path);
    g.restore();
  }
}

const softInk = (behind: Rgb) => css(blend(INK, behind, light(behind) < 0.3 ? 0.1 : 0.3));

export const woodblock: Technique = {
  name: "wood",
  pad: 4,
  small: 9,
  flat: true,
  contour: { color: css(INK), steps: Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * TAU) * 1.05 + 0.3, Math.sin((i / 10) * TAU) * 1.05 + 0.25]) },

  piece(g, { path, box, size, span, color, part, behind, rule, seed }) {
    const tint = pigment(color);
    const ridge = span > 400;
    const far = part === "sky";
    const w = box.x1 - box.x0;
    const h = box.y1 - box.y0;
    if (part !== "pillar") carved(g, path, part === "flyer" ? 1 : far ? Math.min(3, 1.5 + size * 0.012) : 1.9, far ? softInk(behind) : css(INK));
    // Paper shows where the color block misses its outline.
    g.fillStyle = css(WASHI);
    g.fill(path, rule);
    g.globalCompositeOperation = "source-atop";
    g.save();
    g.clip(path, rule);
    if (part !== "pillar" && !ridge && size > 9) g.translate(part === "flyer" ? 0.5 : 0.9, part === "flyer" ? 0.4 : 0.7);
    g.fillStyle = css(tint);
    g.fill(path, rule);
    g.restore();
    g.save();
    g.clip(path, rule);
    if (size > 16) {
      const fade = g.createLinearGradient(0, box.y0, 0, box.y1);
      const deep = tune(tint, 1.15, light(tint) > 0.75 ? 0.8 : 0.66);
      fade.addColorStop(0, css(deep, 0.75));
      fade.addColorStop(ridge ? 0.3 : 0.5, css(deep, 0));
      // Far shapes stand in mist at their foot.
      if (far && h > 60) {
        fade.addColorStop(0.6, css(blend(behind, WASHI, 0.35), 0));
        fade.addColorStop(1, css(blend(behind, WASHI, 0.35), 0.62));
      }
      g.fillStyle = fade;
      g.fillRect(box.x0, box.y0, w, h);
      printed(g, box, ridge ? 0 : seed);
    }
    g.restore();
    g.globalCompositeOperation = "source-over";
    if (part === "pillar") carved(g, path, 1.3, css(INK, 0.85));
  },

  tiny(c, path, color, span, part) {
    if (span > 4 && part !== "sky") {
      c.strokeStyle = css(INK, 0.9);
      c.lineWidth = 1.5;
      c.stroke(path);
    }
    c.fillStyle = css(pigment(color));
    c.fill(path);
  },

  line(c, { path, width, color, alpha, part, behind }, pass) {
    c.lineCap = "round";
    c.lineJoin = "round";
    if (width >= 2.5 && alpha > 0.3 && pass !== "color") {
      c.save();
      c.translate(0.35, 0.3);
      c.strokeStyle = part === "sky" ? softInk(behind) : css(INK, Math.min(1, alpha + 0.1));
      c.lineWidth = width + 2.1;
      c.stroke(path);
      c.restore();
    }
    if (pass === "edge") return;
    c.strokeStyle = css(pigment(color), alpha);
    c.lineWidth = width;
    c.stroke(path);
  },

  sky(g, tone, w, h) {
    const box = { x0: 0, y0: 0, x1: w, y1: h };
    const fade = g.createLinearGradient(0, 0, 0, h);
    for (let i = 0; i <= 12; i += 1) fade.addColorStop(i / 12, css(pigment(tone((i / 12) * h))));
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    const dark = light(tone(0)) < 0.3;
    // The deep band wiped across the top of the block, and a pale one where the land begins.
    const deep = dark ? blend(tone(0), [6, 10, 34], 0.6) : blend(tune(tone(0), 1.35, 0.62), [28, 52, 108], 0.42);
    const band = g.createLinearGradient(0, 0, 0, h * 0.34);
    band.addColorStop(0, css(deep, 0.95));
    band.addColorStop(0.16, css(deep, 0.72));
    band.addColorStop(0.55, css(deep, 0.2));
    band.addColorStop(1, css(deep, 0));
    g.fillStyle = band;
    g.fillRect(0, 0, w, h * 0.34);
    const haze = g.createLinearGradient(0, h * 0.52, 0, h * 0.9);
    haze.addColorStop(0, css(WASHI, 0));
    haze.addColorStop(1, css(WASHI, dark ? 0.12 : 0.5));
    g.fillStyle = haze;
    g.fillRect(0, h * 0.52, w, h * 0.48);
    printed(g, box, 0);
    printed(g, box, 31);
  },

  pillar(g, up, h, path, skin) {
    const box = { x0: 0, y0: 0, x1: PIPE_W, y1: h };
    g.save();
    path();
    g.clip();
    // Color is wiped darker toward the point and along the far side.
    const dark = skin === "magma" || skin === "neon";
    const deep = dark ? "255, 236, 200" : "34, 26, 58";
    const tip = up ? g.createLinearGradient(0, 0, 0, 130) : g.createLinearGradient(0, h, 0, h - 130);
    tip.addColorStop(0, `rgba(${deep}, ${dark ? 0.24 : 0.46})`);
    tip.addColorStop(1, `rgba(${deep}, 0)`);
    g.fillStyle = tip;
    g.fillRect(0, 0, PIPE_W, h);
    const side = g.createLinearGradient(PIPE_W * 0.45, 0, PIPE_W, 0);
    side.addColorStop(0, "rgba(34, 26, 58, 0)");
    side.addColorStop(1, "rgba(34, 26, 58, 0.34)");
    g.fillStyle = side;
    g.fillRect(0, 0, PIPE_W, h);
    if (skin === "") {
      // One long edge of the crystal, and its shaded face in tapering cuts of the knife.
      const [y0, dir] = up ? [0, 1] : [h, -1];
      const fold = new Path2D();
      fold.moveTo(PIPE_W * 0.5, y0);
      fold.lineTo(PIPE_W * 0.64, y0 + dir * 30);
      fold.lineTo(PIPE_W * 0.64, y0 + dir * h);
      carved(g, fold, 1.7, css(INK, 0.8));
      g.fillStyle = css(INK, 0.62);
      for (let i = 0; i * 6.5 < h; i += 1) {
        const y = y0 + dir * (26 + i * 6.5);
        const reach = PIPE_W * (0.3 - 0.13 * Math.abs(Math.sin(i * 0.19)));
        g.beginPath();
        g.moveTo(PIPE_W, y);
        g.lineTo(PIPE_W - reach, y - 5);
        g.lineTo(PIPE_W, y + 2.2);
        g.fill();
      }
    }
    if (skin === "neon") neonTubes(g, path, "#e0509f");
    printed(g, box, up ? 3 : 12, true);
    printed(g, box, up ? 50 : 70, true);
    g.restore();
    const rim = new Path2D();
    const [y, dir] = up ? [0, 1] : [h, -1];
    rim.moveTo(0, y + dir * (h + 9));
    rim.lineTo(0, y + dir * 18);
    rim.lineTo(PIPE_W / 2, y);
    rim.lineTo(PIPE_W, y + dir * 18);
    rim.lineTo(PIPE_W, y + dir * (h + 9));
    g.strokeStyle = css(WASHI, 0.55);
    g.lineWidth = 5;
    g.stroke(rim);
    carved(g, rim, 3.2, css(INK));
    // The far side carries the heavier line.
    const heavy = new Path2D();
    heavy.moveTo(PIPE_W - 0.8, y + dir * 18);
    heavy.lineTo(PIPE_W - 0.8, y + dir * h);
    g.strokeStyle = css(INK);
    g.lineWidth = 2.6;
    g.stroke(heavy);
  },

  ground(g, w, h, { body, top, stripe }) {
    const fade = g.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, css(pigment(body)));
    fade.addColorStop(1, css(tune(pigment(body), 1.1, 0.78)));
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    // Furrows and tufts, cut with single strokes.
    const mark = css(blend(blend(INK, body, 0.25), stripe, 0.1), 0.62);
    const n = 20;
    for (const ox of [-w, 0, w])
      for (let i = 0; i < n; i += 1) {
        const x = ox + (i + rnd(i) * 0.6) * (w / n);
        const y = 18 + rnd(i + 50) * (h - 30);
        const len = 16 + rnd(i + 90) * 34;
        g.fillStyle = mark;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + len * 0.5, y - 2.2, x + len, y + 1);
        g.quadraticCurveTo(x + len * 0.5, y + 1.2, x, y);
        g.fill();
      }
    const pattern = g.createPattern(plank(), "repeat");
    pattern?.setTransform(new DOMMatrix().scale((0.5 * w) / (TILE * 2)));
    if (pattern) g.fillStyle = pattern;
    g.fillRect(0, 0, w, h);
    g.fillRect(0, 0, w, h);
    g.fillStyle = css(pigment(top));
    g.fillRect(0, 0, w, 7);
    g.fillStyle = css(INK);
    g.fillRect(0, -1, w, 2.4);
    g.fillRect(0, 7, w, 1.2);
  },
};
