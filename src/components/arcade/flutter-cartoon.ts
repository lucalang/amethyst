import { PIPE_W } from "./flutter-base";
import { blend, css, light, neonTubes, rnd, tune, TAU, type Ctx, type Rgb, type Technique } from "./flutter-pen";

/**
 * Flutter's Cartoon: hand-inked animation. Thick dark lines round everything near, thinner colored ones far away, and
 * two tones of paint with a hard edge between light and shadow.
 */

const INK: Rgb = [42, 22, 54];
const WHITE: Rgb = [255, 255, 255];

const paint = (color: Rgb): Rgb => {
  const l = light(color);
  return tune(color, l > 0.9 ? 1 : 1.42, l < 0.3 ? 1.22 : 1.05);
};
const shadow = (color: Rgb): Rgb => blend(tune(color, 1.1, 0.8), [70, 30, 120], 0.16);

export const cartoon: Technique = {
  name: "cartoon",
  pad: 5,
  small: 9,
  flat: true,
  contour: { color: css(INK), steps: Array.from({ length: 14 }, (_, i): [number, number] => [Math.cos((i / 14) * TAU) * 2.5, Math.sin((i / 14) * TAU) * 2.5]) },

  piece(g, { path, box, size, span, color, part, behind, rule, seed }) {
    const tone = paint(color);
    const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
    const far = part === "sky";
    const land = span > 400;
    // The farther away, the more its line takes on the color of the air.
    const near = far ? Math.min(1, Math.max(0, Math.abs(light(tone) - light(behind)) * 1.7)) : 1;
    const line = part === "flyer" ? (size > 14 ? 0.8 : 0.3) : far ? 1.4 + near * 2.4 : part === "pillar" ? 2.6 : 3;
    g.strokeStyle = css(far ? blend(shadow(tone), INK, near * 0.75) : part === "flyer" ? blend(shadow(tone), INK, 0.6) : INK);
    g.lineWidth = line * (part === "pillar" ? 1 : 2);
    g.stroke(path);
    g.fillStyle = css(tone);
    g.fill(path, rule);
    if (size < 11) return;
    g.save();
    g.clip(path, rule);
    if (land) {
      // Light along the ridge, tufts of brushwork below.
      g.strokeStyle = css(blend(tone, WHITE, 0.4));
      g.lineWidth = 9;
      g.stroke(path);
      g.fillStyle = css(shadow(tone), 0.45);
      for (let i = 0; i < 26; i += 1) {
        const x = box.x0 + rnd(i + seed) * w;
        const y = box.y0 + h * (0.42 + rnd(i * 3 + seed) * 0.5);
        g.beginPath();
        g.ellipse(x, y, 16 + rnd(i) * 22, 3.4, 0, 0, TAU);
        g.fill();
      }
    } else {
      g.fillStyle = css(shadow(tone));
      g.fill(path, rule);
      // The lit part is the same shape moved up and to the left.
      const lit = new Path2D();
      lit.addPath(path, new DOMMatrix().translate(-w * 0.13, -h * 0.15));
      g.fillStyle = css(tone);
      g.fill(lit, rule);
      if (part !== "pillar" && size > 20) {
        g.strokeStyle = css(blend(tone, WHITE, 0.62));
        g.lineWidth = Math.min(4, size * 0.07);
        g.lineCap = "round";
        g.beginPath();
        g.ellipse(box.x0 + w * 0.42, box.y0 + h * 0.42, w * 0.27, h * 0.27, 0, 3.5, 4.5);
        g.stroke();
      }
    }
    g.restore();
    if (part === "pillar") {
      g.strokeStyle = css(INK);
      g.lineWidth = 2;
      g.stroke(path);
    }
  },

  tiny(c, path, color, span, part) {
    if (span > 3.2 && part !== "flyer") {
      c.strokeStyle = css(INK, part === "sky" ? 0.5 : 1);
      c.lineWidth = Math.min(2.6, span * 0.34);
      c.stroke(path);
    }
    c.fillStyle = css(paint(color));
    c.fill(path);
  },

  line(c, { path, width, color, alpha, part }, pass) {
    c.lineCap = "round";
    c.lineJoin = "round";
    if (width >= 2 && alpha > 0.3 && pass !== "color") {
      c.strokeStyle = css(INK, part === "sky" ? 0.7 : Math.min(1, alpha + 0.25));
      c.lineWidth = width + (width > 5 ? 5 : 3.4);
      c.stroke(path);
    }
    if (pass === "edge") return;
    c.strokeStyle = css(width < 2 && light(color) < 0.6 ? INK : paint(color), alpha);
    c.lineWidth = Math.max(1.2, width);
    c.stroke(path);
  },

  sky(g, tone, w, h) {
    const fill = g.createLinearGradient(0, 0, 0, h);
    for (const at of [0, 0.35, 0.65, 0.9]) fill.addColorStop(at, css(paint(tone(h * at))));
    g.fillStyle = fill;
    g.fillRect(0, 0, w, h);
    // Broad strokes of a background painter.
    for (let i = 0; i < 24; i += 1) {
      const y = rnd(i) * h * 0.85;
      g.strokeStyle = css(blend(paint(tone(y)), WHITE, 0.5), 0.13);
      g.lineWidth = 10 + rnd(i * 3) * 22;
      g.lineCap = "round";
      g.beginPath();
      const x = rnd(i * 7) * w;
      g.moveTo(x - 70, y);
      g.quadraticCurveTo(x, y - 10, x + 80, y + 3);
      g.stroke();
    }
  },

  pillar(g, up, h, path, skin) {
    const [tip, dir] = up ? [0, 1] : [h, -1];
    g.save();
    path();
    g.clip();
    if (skin === "neon") neonTubes(g, path, "#ff4fd0");
    g.fillStyle = css([60, 20, 110], 0.26);
    g.fillRect(PIPE_W * 0.7, 0, PIPE_W * 0.3, h);
    if (skin === "") {
      g.strokeStyle = css(INK, 0.4);
      g.lineWidth = 2.6;
      g.beginPath();
      for (const x of [22, 50]) {
        g.moveTo(x, tip + dir * 20);
        g.lineTo(x, tip + dir * h);
      }
      g.stroke();
    }
    g.strokeStyle = css(WHITE, 0.92);
    g.lineCap = "round";
    g.lineWidth = 4.6;
    g.beginPath();
    for (let i = 0; i * 124 < h && skin !== "neon"; i += 1) {
      const y = tip + dir * (38 + i * 124 + rnd(i) * 30);
      g.moveTo(10.5, y);
      g.lineTo(10.5, y + dir * 30);
      g.moveTo(10.5, y + dir * 41);
      g.lineTo(10.5, y + dir * 44);
    }
    g.stroke();
    g.restore();
    const rim = new Path2D();
    rim.moveTo(0, tip + dir * (h + 9));
    rim.lineTo(0, tip + dir * 18);
    rim.lineTo(PIPE_W / 2, tip);
    rim.lineTo(PIPE_W, tip + dir * 18);
    rim.lineTo(PIPE_W, tip + dir * (h + 9));
    g.lineJoin = "round";
    g.strokeStyle = css(INK);
    g.lineWidth = 5;
    g.stroke(rim);
  },

  ground(g: Ctx, w, h, { body, top }) {
    const soil = blend(paint(body), [158, 88, 58], 0.45);
    g.fillStyle = css(soil);
    g.fillRect(0, 0, w, h);
    g.fillStyle = css(shadow(soil));
    for (let i = 0; i < 12; i += 1) {
      g.beginPath();
      g.ellipse(24 + rnd(i) * (w - 48), 38 + rnd(i * 3) * 26, 8 + rnd(i * 5) * 9, 5, 0, 0, TAU);
      g.fill();
    }
    const lip = (drop: number) => {
      g.beginPath();
      g.moveTo(-6, -4);
      g.lineTo(-6, drop + 8);
      for (let x = 0; x < w; x += 28) g.quadraticCurveTo(x + 14, drop + 16 + rnd(x) * 10, x + 28, drop + 8);
      g.lineTo(w + 6, -4);
      g.closePath();
    };
    const turf = blend(paint(top), WHITE, 0.08);
    lip(9);
    g.fillStyle = css(shadow(turf));
    g.fill();
    g.strokeStyle = css(INK);
    g.lineWidth = 4;
    g.lineJoin = "round";
    g.stroke();
    lip(1);
    g.fillStyle = css(turf);
    g.fill();
    g.fillStyle = css(INK);
    g.fillRect(0, -2.6, w, 5);
  },
};
