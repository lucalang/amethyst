import { PIPE_W, WIDTH } from "./flutter-base";
import { blend, css, light, neonTubes, rnd, tune, TAU, type Ctx, type Rgb, type Technique } from "./flutter-pen";

/**
 * Flutter's Poster: a screen print in a handful of strong inks. No outlines and no shading, only flat shapes with one
 * hard-edged darker side, and a sky of big rings of color.
 */

const NIGHT: Rgb = [32, 18, 62];
const PAPER: Rgb = [255, 246, 226];

/** A color as one of the print's inks: strong, and a step apart from its neighbors. */
function ink(color: Rgb): Rgb {
  const l = light(color);
  const strong = tune(color, l > 0.86 || l < 0.12 ? 1.25 : 1.6, 1.04);
  return strong.map((v) => Math.min(255, Math.round(v / 17) * 17)) as Rgb;
}
/** The same ink printed twice. */
const twice = (color: Rgb): Rgb => (light(color) > 0.8 ? blend(color, [236, 178, 172], 0.42) : blend(tune(color, 1.15, 0.8), NIGHT, light(color) > 0.6 ? 0.1 : 0.2));

export const poster: Technique = {
  name: "poster",
  pad: 3,
  small: 9,
  flat: true,
  contour: { color: css(PAPER), steps: Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos((i / 12) * TAU) * 1.9, Math.sin((i / 12) * TAU) * 1.9]) },

  piece(g, { path, box, size, span, color, part, rule, seed }) {
    const flat = ink(color);
    g.fillStyle = css(flat);
    g.fill(path, rule);
    // A sun or moon stays one clean disc.
    if (size < 9 || (part === "sky" && light(flat) > 0.72 && span < size * 1.04)) return;
    const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
    g.save();
    g.clip(path, rule);
    g.fillStyle = css(twice(flat));
    g.beginPath();
    if (span > 400) {
      // Land: broad diagonal cuts, as if from paper.
      for (let x = box.x0 - 60; x < box.x1 + 60; x += 160) {
        g.moveTo(x, box.y1 + 10);
        g.lineTo(x + 70, box.y0 + h * 0.34 + rnd(x + seed) * h * 0.2);
        g.lineTo(x + 104, box.y0 + h * 0.62);
        g.lineTo(x + 128, box.y1 + 10);
      }
      g.globalAlpha = 0.5;
    } else if (part === "flyer") {
      g.moveTo(box.x0 - 2, box.y0 + h * 0.62);
      g.quadraticCurveTo(box.x0 + w * 0.5, box.y0 + h * 0.86, box.x1 + 2, box.y0 + h * 0.56);
      g.lineTo(box.x1 + 2, box.y1 + 2);
      g.lineTo(box.x0 - 2, box.y1 + 2);
      g.globalAlpha = 0.75;
    } else {
      g.moveTo(box.x0 + w * 0.56, box.y0 - 2);
      g.lineTo(box.x1 + 2, box.y0 - 2);
      g.lineTo(box.x1 + 2, box.y1 + 2);
      g.lineTo(box.x0 + w * 0.4, box.y1 + 2);
    }
    g.fill();
    g.restore();
  },

  tiny(c, path, color) {
    c.fillStyle = css(ink(color));
    c.fill(path);
  },

  line(c, { path, width, color, alpha }, pass) {
    if (pass === "edge") return;
    c.lineCap = "butt";
    c.strokeStyle = css(ink(color), alpha > 0.45 ? 1 : alpha * 1.5);
    c.lineWidth = Math.max(1.4, width);
    c.stroke(path);
  },

  sky(g, tone, w, h) {
    // Brightest in the middle; neighboring rings always differ, even in a nearly even sky.
    const bands = [0.04, 0.3, 0.56, 0.84].map((at, i) => ink(blend(tone(h * at), light(tone(h * 0.84)) < 0.45 ? [96, 132, 240] : PAPER, i * 0.07))).sort((a, b) => light(a) - light(b));
    g.fillStyle = css(bands[0]);
    g.fillRect(0, 0, w, h);
    // Rings round the horizon, each its own ink.
    [[1, 520], [2, 380], [3, 240]].forEach(([i, r]) => {
      g.fillStyle = css(bands[i]);
      g.beginPath();
      g.arc(w * 0.66, h * 0.72, r, 0, TAU);
      g.fill();
    });
  },

  glow(g, source, w, h) {
    // Light is two flat rings. The sun's glow over the whole picture is already in the rings of the sky.
    if (w >= WIDTH) return;
    const k = source.width / w;
    const [r, gr, b] = source.getContext("2d")!.getImageData(Math.floor((w / 2) * k), Math.floor((h / 2) * k), 1, 1).data;
    for (const [size, alpha] of [[0.36, 0.2], [0.24, 0.32]]) {
      g.fillStyle = css([r, gr, b], alpha);
      g.beginPath();
      g.arc(w / 2, h / 2, Math.min(w, h) * size, 0, TAU);
      g.fill();
    }
  },

  pillar(g, up, h, path, skin) {
    g.save();
    path();
    g.clip();
    const [tip, dir] = up ? [0, 1] : [h, -1];
    if (skin === "neon") neonTubes(g, path, "#ff3fb4");
    // One side in shadow, its edge folded at the point.
    g.fillStyle = css(NIGHT, 0.3);
    g.beginPath();
    g.moveTo(PIPE_W * 0.5, tip);
    g.lineTo(PIPE_W * 0.68, tip + dir * 34);
    g.lineTo(PIPE_W * 0.68, tip + dir * h);
    g.lineTo(PIPE_W, tip + dir * h);
    g.lineTo(PIPE_W, tip);
    g.fill();
    if (skin === "") {
      g.fillStyle = css(PAPER, 0.9);
      for (let i = 0; i * 96 < h; i += 1) {
        const y = tip + dir * (44 + i * 96 + rnd(i) * 22);
        g.beginPath();
        g.moveTo(9, y);
        g.lineTo(17, y - 6);
        g.lineTo(17, y + dir * 34);
        g.lineTo(9, y + dir * 42);
        g.fill();
      }
    }
    g.fillStyle = css(PAPER);
    g.beginPath();
    g.moveTo(-1, tip + dir * 18);
    g.lineTo(PIPE_W / 2, tip - dir);
    g.lineTo(PIPE_W + 1, tip + dir * 18);
    g.lineTo(PIPE_W + 1, tip + dir * 23.5);
    g.lineTo(PIPE_W / 2, tip + dir * 5);
    g.lineTo(-1, tip + dir * 23.5);
    g.fill();
    g.restore();
  },

  ground(g: Ctx, w, h, { body, top }) {
    const [soil, turf] = [ink(body), ink(top)];
    g.fillStyle = css(soil);
    g.fillRect(0, 0, w, h);
    g.fillStyle = css(twice(soil));
    for (let i = 0; i * 56 < w; i += 1) {
      const x = i * 56;
      g.beginPath();
      if (i % 2) {
        g.moveTo(x, 15);
        g.lineTo(x + 28, 43);
        g.lineTo(x + 56, 15);
      } else {
        g.moveTo(x, 71);
        g.lineTo(x + 28, 43);
        g.lineTo(x + 56, 71);
      }
      g.fill();
    }
    g.fillStyle = css(turf);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, 0);
    for (let x = w; x > 0; x -= 28) {
      g.lineTo(x, 13);
      g.lineTo(x - 14, 25);
    }
    g.lineTo(0, 13);
    g.fill();
    g.fillStyle = css(blend(turf, PAPER, 0.55));
    g.fillRect(0, 0, w, 3);
  },
};
