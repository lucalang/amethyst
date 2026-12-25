import { PIPE_W } from "./flutter-base";
import { blank, blend, css, dice, light, neonTubes, rnd, tune, TAU, type Ctx, type Rgb, type Technique } from "./flutter-pen";

/**
 * Flutter's Ink Scroll: painted with a soft brush on old silk. Shapes are thinned ink that dissolves into mist, their
 * outlines swell, thin out and split into single hairs. Colors are only a breath of tint; warm reds become vermilion.
 */

const INK: Rgb = [34, 31, 30];
const SILK: Rgb = [246, 236, 212];
const VERMILION: Rgb = [196, 58, 34];
const TILE = 256;
let silkTile: HTMLCanvasElement | null = null;

/** The threads and fibers of the silk. */
function silk() {
  if (silkTile) return silkTile;
  const [canvas, g] = blank(TILE, TILE);
  const r = dice(11);
  for (let i = 0; i < 150; i += 1) {
    const [x, y, a, len] = [r(10, TILE - 10), r(10, TILE - 10), r(0, TAU), r(2, 9)];
    g.strokeStyle = i % 3 ? `rgba(110, 82, 52, ${r(0.04, 0.12)})` : `rgba(255, 251, 236, ${r(0.1, 0.3)})`;
    g.lineWidth = r(0.3, 0.8);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + 1, y + Math.sin(a) * len * 0.5 - 1, x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  for (let i = 0; i < TILE; i += 2) {
    g.fillStyle = `rgba(80, 60, 40, ${r(0.01, 0.05)})`;
    g.fillRect(0, i, TILE, 0.8);
    g.fillStyle = `rgba(255, 250, 230, ${r(0.01, 0.07)})`;
    g.fillRect(i, 0, 0.8, TILE);
  }
  return (silkTile = canvas);
}

function woven(g: Ctx, x: number, y: number, w: number, h: number, seed: number) {
  const pattern = g.createPattern(silk(), "repeat");
  if (!pattern) return;
  pattern.setTransform(new DOMMatrix().translate((seed * 7) % TILE, (seed * 13) % TILE));
  g.fillStyle = pattern;
  g.fillRect(x, y, w, h);
}

/** Red enough to be painted in vermilion, from 0 to 1. */
const redness = ([r, g, b]: Rgb) => Math.max(0, Math.min(1, (r - Math.max(g * 1.25, b * 1.1) - 24) / 70));
/** Something small and bright, like a flower or a lantern, keeps more of its color than land does. */
const vivid = (color: Rgb) => Math.min(1, (Math.max(...color) - Math.min(...color)) / 190);
/** A color as thinned ink with a breath of tint; things that matter keep more of their own color. */
function sumi(color: Rgb, near: boolean): Rgb {
  const l = light(color);
  if (near) return blend(blend(blend(tune(color, 0.86), SILK, 0.12), INK, l < 0.35 ? 0.24 : 0.03), l > 0.6 ? blend(VERMILION, SILK, 0.35) : VERMILION, redness(color) * 0.62);
  // Land: how dark it is becomes how thick the ink is.
  const wash = blend(INK, SILK, Math.min(1, 0.1 + l * 1.12));
  const tinted = blend(wash, blend(tune(color, 0.8, 1.05), SILK, 0.14), 0.22 + vivid(color) * 0.36);
  return blend(tinted, VERMILION, redness(color) * Math.max(0, vivid(color) - 0.35) * 1.1);
}

/** Mountains the way a loaded brush lays them: dark along the ridge, thinning into mist, dry strokes down the slopes. */
function mountains(g: Ctx, path: Path2D, box: { x0: number; y0: number; x1: number; y1: number }, tint: Rgb, paper: Rgb, strength: number, seed: number) {
  const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
  const top = (x: number) => {
    // The outline is only known as a path, so feel for its upper edge.
    let y = box.y0;
    while (y < box.y1 && !inside(path, x, y)) y += 8;
    for (let part = 4; part >= 0.5; part /= 2) y += inside(path, x, y - part) ? -part : 0;
    return y;
  };
  const step = 3;
  const line = Array.from({ length: Math.ceil(w / step) + 1 }, (_, i) => top(Math.min(box.x1 - 0.5, box.x0 + 0.5 + i * step)));
  const at = (x: number) => {
    const i = Math.max(0, Math.min(line.length - 1.001, (x - box.x0) / step));
    return line[Math.floor(i)] + (line[Math.ceil(i)] - line[Math.floor(i)]) * (i % 1);
  };
  g.fillStyle = css(paper);
  g.fillRect(box.x0, box.y0, w, h);
  const deep = blend(tint, INK, 0.5);
  for (let x = 0; x < w; x += 1) {
    const y = at(box.x0 + x);
    // The strength wanders and meets itself again at the seam.
    const a = (x / w) * TAU;
    const load = strength * (0.72 + 0.2 * Math.sin(a * 5 + seed) * Math.sin(a * 11) + 0.08 * Math.sin(a * 37 + seed));
    const fall = 104 + 32 * Math.sin(a * 7 + seed);
    const wash = g.createLinearGradient(0, y, 0, y + fall);
    wash.addColorStop(0, css(deep, load));
    wash.addColorStop(0.05, css(deep, load * 0.7));
    wash.addColorStop(0.42, css(tint, load * 0.42));
    wash.addColorStop(1, css(tint, 0));
    g.fillStyle = wash;
    g.fillRect(box.x0 + x, y - 1, 1.05, fall);
  }
  const r = dice(seed + 5);
  g.lineCap = "round";
  for (let i = 0; i < w * 0.36; i += 1) {
    const x = box.x0 + r(0, w);
    const y = at(x) + r(3, 78);
    const slope = at(x + 9) - at(x - 9);
    const side = Math.abs(slope) < 1.5 ? (i % 2 ? 1 : -1) * 0.3 : Math.sign(slope);
    const long = r(9, 30);
    g.strokeStyle = css(deep, r(0.08, 0.4) * strength);
    g.lineWidth = r(0.5, 2.1);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + side * 2, y + long * 0.5, x + side * long * 0.45, y + long);
    g.stroke();
  }
  // Dots of moss and far trees sit on the ridge in clusters.
  for (let i = 0; i < w / 15; i += 1) {
    const cx = box.x0 + r(0, w);
    for (let k = 0; k < 8; k += 1) {
      const x = cx + r(-11, 11);
      g.fillStyle = css(deep, r(0.35, 0.8) * strength);
      g.beginPath();
      g.ellipse(x, at(x) + r(-1, 5), r(1.2, 3.2), r(0.9, 1.9), 0, 0, TAU);
      g.fill();
    }
  }
  // Mist: bare silk left between this ridge and the next.
  for (let i = 0; i < w / 26; i += 1) {
    const [x, size] = [box.x0 + r(0, w), r(16, 34)];
    const y = at(x) + r(74, 130);
    const fog = g.createRadialGradient(x, y, 0, x, y, size);
    fog.addColorStop(0, css(paper, 0.5));
    fog.addColorStop(1, css(paper, 0));
    g.save();
    g.translate(x * -1.6, 0);
    g.scale(2.6, 1);
    g.fillStyle = fog;
    g.fillRect(x - size, y - size, size * 2, size * 2);
    g.restore();
  }
}

let probe: Ctx | null = null;
/** Asks a plain canvas, so the drawing's own scale and shift do not matter. */
const inside = (path: Path2D, x: number, y: number) => (probe ??= blank(1, 1)[1]).isPointInPath(path, x, y);

/** A brush line: it swells with its direction, runs dry in places and leaves single hairs beside it. */
function brush(g: Ctx, path: Path2D, width: number, color: Rgb, alpha: number, seed: number) {
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = css(color, alpha);
  g.lineWidth = width * 0.5;
  for (const at of [-0.5, 0, 0.5]) {
    g.save();
    g.translate(at * width * 0.8, at * width * 0.62);
    g.stroke(path);
    g.restore();
  }
  // Where the brush was pressed.
  g.lineWidth = width * 1.15;
  g.setLineDash([24 + rnd(seed) * 30, 46 + rnd(seed + 1) * 40, 9, 70]);
  g.lineDashOffset = rnd(seed + 2) * 90;
  g.stroke(path);
  // Loose hairs.
  g.strokeStyle = css(color, alpha * 0.55);
  g.lineWidth = Math.max(0.35, width * 0.16);
  g.setLineDash([15, 9, 34, 16]);
  for (const at of [-1, 1.1]) {
    g.save();
    g.translate(at * width * 0.8, at * width * 0.7);
    g.stroke(path);
    g.restore();
  }
  g.restore();
}

export const ink: Technique = {
  name: "ink",
  pad: 5,
  small: 8,
  flat: true,
  contour: { color: css(INK), steps: Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos((i / 12) * TAU) * 1.25 + 0.45, Math.sin((i / 12) * TAU) * 1.1 + 0.4]) },

  piece(g, { path, box, size, span, color, part, behind, rule, seed }) {
    const near = part !== "sky";
    const ridge = span > 400;
    const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
    if (!near && (light(color) > 0.72 || redness(color) > 0.95) && size > 40 && span < size * 1.04) {
      // The sun is a vermilion disc; the moon is bare silk with ink wiped round it.
      const sun = color[0] - color[2] > 24;
      g.fillStyle = css(sun ? blend(VERMILION, SILK, 0.12) : blend(SILK, [255, 255, 250], 0.5));
      g.fill(path, rule);
      g.save();
      g.clip(path, rule);
      woven(g, box.x0, box.y0, w, h, seed);
      g.restore();
      return;
    }
    const tint = sumi(color, near);
    const paper = blend(sumi(behind, false), SILK, 0.7);
    g.fillStyle = css(tint);
    g.fill(path, rule);
    g.save();
    g.clip(path, rule);
    if (ridge && !near) {
      mountains(g, path, box, tint, paper, 1 - light(tint) * 0.45, seed);
      woven(g, box.x0, box.y0, w, h, 0);
    } else if (size > 12) {
      const fade = g.createLinearGradient(0, box.y0, 0, box.y1);
      if (!near) {
        // Wet ink at the top; the foot dissolves into mist.
        const pale = light(tint) > 0.78;
        const deep = blend(tint, INK, pale ? 0.08 : 0.42);
        const reach = Math.min(1, (34) / Math.max(1, h));
        fade.addColorStop(0, css(deep, pale ? 0.5 : 1));
        fade.addColorStop(reach * 0.5, css(deep, pale ? 0.2 : 0.55));
        fade.addColorStop(Math.min(0.98, reach), css(paper, 0));
        fade.addColorStop(1, css(paper, h > 40 ? 0.62 : 0.2));
      } else {
        // The drop dries at its edges, so the middle is lighter.
        fade.addColorStop(0, css(SILK, 0.34));
        fade.addColorStop(0.45, css(SILK, 0.12));
        fade.addColorStop(1, css(INK, 0.26));
      }
      g.fillStyle = fade;
      g.fillRect(box.x0, box.y0, w, h);
      woven(g, box.x0, box.y0, w, h, seed);
    }
    if (!near && size > 26 && !ridge) {
      // Wet blots and dry hairs inside everything that stands on the land.
      const r = dice(seed + 9);
      for (let i = 0; i < Math.min(46, size / 3); i += 1) {
        const [x, y, blot] = [r(box.x0, box.x1), r(box.y0, box.y1), r(4, Math.min(20, size * 0.22))];
        const wet = g.createRadialGradient(x, y, 0, x, y, blot);
        const color = i % 3 ? blend(tint, INK, 0.5) : SILK;
        wet.addColorStop(0, css(color, r(0.12, 0.36)));
        wet.addColorStop(1, css(color, 0));
        g.fillStyle = wet;
        g.fillRect(x - blot, y - blot, blot * 2, blot * 2);
      }
    }
    g.restore();
    if (part === "pillar") brush(g, path, 1.2, INK, 0.72, seed);
    else if (part === "flyer") brush(g, path, 0.9, INK, 0.85, seed);
    // Only pale things need an outline to be seen on the silk.
    else if (!ridge && size > 14 && light(tint) > 0.62) brush(g, path, Math.min(1.7, 0.8 + size * 0.006), blend(tint, INK, 0.6), 0.75, seed);
  },

  tiny(c, path, color, _span, part) {
    c.fillStyle = css(sumi(color, part !== "sky"));
    c.fill(path);
  },

  line(c, { path, width, color, alpha, part }, pass) {
    c.lineCap = "round";
    c.lineJoin = "round";
    if (width >= 3 && alpha > 0.4 && part !== "sky" && pass !== "color") {
      c.strokeStyle = css(INK, alpha * 0.8);
      c.lineWidth = width + 1.7;
      c.stroke(path);
    }
    if (pass === "edge") return;
    c.strokeStyle = css(sumi(color, part !== "sky"), alpha);
    c.lineWidth = width;
    c.stroke(path);
  },

  sky(g, tone, w, h) {
    // Bare silk with one wide wash of the sky's color, strongest at the top.
    const dark = light(tone(h * 0.4)) < 0.36;
    const fade = g.createLinearGradient(0, 0, 0, h);
    for (let i = 0; i <= 10; i += 1) {
      const t = i / 10;
      fade.addColorStop(t, css(blend(sumi(tone(t * h), false), SILK, dark ? 0.46 + t * 0.4 : 0.52 + t * 0.4)));
    }
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    // Broad strokes of a wet brush that did not quite meet.
    const r = dice(23);
    for (let i = 0; i < 9; i += 1) {
      const y = r(0, h * 0.62);
      const thick = r(18, 58);
      g.fillStyle = css(i % 2 ? SILK : blend(tone(y), INK, 0.4), 0.1);
      g.beginPath();
      g.moveTo(-10, y);
      g.bezierCurveTo(w * 0.3, y - r(4, 26), w * 0.7, y + r(4, 26), w + 10, y - 6);
      g.lineTo(w + 10, y + thick);
      g.bezierCurveTo(w * 0.7, y + thick + r(4, 20), w * 0.3, y + thick - r(4, 20), -10, y + thick * 0.8);
      g.fill();
    }
    // Washes let run on wet silk.
    for (let i = 0; i < 64; i += 1) {
      const [x, y, size] = [r(-30, w + 30), r(0, h * 0.8) * r(0.3, 1), r(26, 84)];
      const color = i % 3 === 0 ? SILK : blend(sumi(tone(y), false), INK, 0.26);
      g.save();
      g.translate(x, y);
      g.scale(2.4, 1);
      const wet = g.createRadialGradient(0, 0, 0, 0, 0, size);
      wet.addColorStop(0, css(color, 0.13));
      wet.addColorStop(0.7, css(color, 0.05));
      wet.addColorStop(1, css(color, 0));
      g.fillStyle = wet;
      g.fillRect(-size, -size, size * 2, size * 2);
      g.restore();
    }
    woven(g, 0, 0, w, h, 3);
  },

  pillar(g, up, h, path, skin) {
    const [tip, dir] = up ? [0, 1] : [h, -1];
    g.save();
    path();
    g.clip();
    if (skin === "neon") neonTubes(g, path, "#d0447a");
    // Ink pools along both edges and at the point; light stays in the middle.
    const across = g.createLinearGradient(0, 0, PIPE_W, 0);
    across.addColorStop(0, css(INK, 0.5));
    across.addColorStop(0.2, css(INK, 0.06));
    across.addColorStop(0.36, css(SILK, 0.26));
    across.addColorStop(0.6, css(INK, 0));
    across.addColorStop(1, css(INK, 0.6));
    g.fillStyle = across;
    g.fillRect(0, 0, PIPE_W, h);
    const pool = g.createLinearGradient(0, tip, 0, tip + dir * 90);
    pool.addColorStop(0, css(INK, 0.4));
    pool.addColorStop(1, css(INK, 0));
    g.fillStyle = pool;
    g.fillRect(0, 0, PIPE_W, h);
    if (skin === "") {
      // The crystal's edge in one stroke, its dark face in long dry ones.
      const fold = new Path2D();
      fold.moveTo(PIPE_W * 0.5, tip);
      fold.lineTo(PIPE_W * 0.62, tip + dir * 32);
      fold.lineTo(PIPE_W * 0.6, tip + dir * h);
      brush(g, fold, 2.2, INK, 0.8, 4);
      for (let i = 0; i < 15; i += 1) {
        const x = PIPE_W * (0.64 + (i / 15) * 0.36);
        g.strokeStyle = css(INK, 0.16 + rnd(i) * 0.3);
        g.lineWidth = 0.6 + rnd(i + 20) * 1.8;
        g.setLineDash([30 + rnd(i + 5) * 90, 8 + rnd(i + 9) * 34]);
        g.lineDashOffset = rnd(i + 3) * 120;
        g.beginPath();
        g.moveTo(x, tip + dir * (20 + rnd(i) * 26));
        g.lineTo(x - 2, tip + dir * h);
        g.stroke();
      }
      g.setLineDash([]);
    }
    woven(g, 0, 0, PIPE_W, h, up ? 9 : 27);
    g.restore();
    const rim = new Path2D();
    rim.moveTo(0.6, tip + dir * (h + 9));
    rim.lineTo(0.6, tip + dir * 18);
    rim.lineTo(PIPE_W / 2, tip + dir);
    rim.lineTo(PIPE_W - 0.6, tip + dir * 18);
    rim.lineTo(PIPE_W - 0.6, tip + dir * (h + 9));
    g.strokeStyle = css(SILK, 0.7);
    g.lineWidth = 5.4;
    g.stroke(rim);
    brush(g, rim, 3, INK, 1, 6);
  },

  ground(g, w, h, { body, top }) {
    const soil = sumi(body, false);
    const fade = g.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, css(blend(soil, INK, 0.16)));
    fade.addColorStop(0.5, css(blend(soil, SILK, 0.22)));
    fade.addColorStop(1, css(blend(soil, SILK, 0.5)));
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    // Dry strokes along the earth.
    for (const ox of [-w, 0, w])
      for (let i = 0; i < 16; i += 1) {
        const [x, y, len] = [ox + (i + rnd(i) * 0.7) * (w / 16), 14 + rnd(i + 40) * (h - 22), 40 + rnd(i + 80) * 90];
        for (let k = 0; k < 5; k += 1) {
          g.strokeStyle = css(INK, 0.1 + rnd(i * 5 + k) * 0.28);
          g.lineWidth = 0.5 + rnd(i + k * 3) * 1.1;
          g.beginPath();
          g.moveTo(x + rnd(i + k) * 16, y + k * 1.5);
          g.quadraticCurveTo(x + len * 0.5, y + k * 1.5 - 5, x + len * (0.6 + rnd(i * 3 + k) * 0.4), y + k * 1.5 + 1);
          g.stroke();
        }
      }
    // The edge: one loaded stroke, and grass flicked up from it.
    g.fillStyle = css(blend(sumi(top, true), INK, 0.3));
    g.fillRect(0, 0, w, 4);
    g.fillStyle = css(INK, 0.86);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, 0);
    for (let i = 24; i >= 0; i -= 1) g.lineTo((i / 24) * w, 2 + rnd(i % 24) * 2.6);
    g.fill();
  },
};
