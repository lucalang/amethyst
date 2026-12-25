import { PIPE_W } from "./flutter-base";
import { blank, blend, css, dice, light, neonTubes, rnd, tune, TAU, type Box, type Ctx, type Rgb, type Technique } from "./flutter-pen";

/**
 * Flutter's Stained Glass: every shape is a pane of streaky colored glass held in dark lead, with daylight behind it.
 * Leads are thin and soft in the sky and heavy round the pillars, so the way through is always clear.
 */

const LEAD: Rgb = [24, 21, 32];
const TILE = 240;
let streaks: HTMLCanvasElement | null = null;

/** Swirls and seeds as in hand-made glass: light and dark on nothing, repeating without a seam. */
function glassGrain() {
  if (streaks) return streaks;
  const [canvas, g] = blank(TILE * 2, TILE * 2);
  g.scale(2, 2);
  g.lineCap = "round";
  const r = dice(11);
  const wrapped = (paint: () => void) => {
    for (const ox of [-TILE, 0, TILE])
      for (const oy of [-TILE, 0, TILE]) {
        g.save();
        g.translate(ox, oy);
        paint();
        g.restore();
      }
  };
  for (let i = 0; i < 90; i += 1) {
    const [x, y, len, bend, wide] = [r(0, TILE), r(0, TILE), r(60, 170), r(-14, 14), r(1.2, 7)];
    const color = i % 3 ? `rgba(255, 255, 255, ${r(0.03, 0.09)})` : `rgba(20, 10, 50, ${r(0.02, 0.05)})`;
    wrapped(() => {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + bend, y + len * 0.3, x - bend, y + len * 0.7, x + bend * 0.5, y + len);
      g.stroke();
    });
  }
  // Seeds: tiny air bubbles, each with a spark of light.
  for (let i = 0; i < 46; i += 1) {
    const [x, y, s] = [r(0, TILE), r(0, TILE), r(0.5, 1.5)];
    wrapped(() => {
      g.fillStyle = "rgba(20, 10, 50, 0.06)";
      g.beginPath();
      g.ellipse(x, y, s, s * 1.7, 0.1, 0, TAU);
      g.fill();
      g.fillStyle = "rgba(255, 255, 255, 0.5)";
      g.fillRect(x - s * 0.4, y - s * 0.9, s * 0.6, s * 0.8);
    });
  }
  return (streaks = canvas);
}

/** Lays the glass structure over what is there. */
function grain(g: Ctx, b: Box, seed: number, scale = 1) {
  const pattern = g.createPattern(glassGrain(), "repeat");
  if (!pattern) return;
  pattern.setTransform(new DOMMatrix().translate(seed % TILE, (seed * 7) % TILE).scale(0.5 * scale));
  g.fillStyle = pattern;
  g.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
}

/** Glass is deeper in color than paint, and the light behind it keeps even dark panes from going flat. */
function glassy(color: Rgb): Rgb {
  const l = light(color);
  return tune(color, 1.38, l < 0.25 ? 1.35 : l > 0.85 ? 0.96 : 1.03);
}

/** A lead came: dark, with a dull shine along its upper side. */
function came(g: Ctx, path: Path2D, width: number, color = css(LEAD), shine = 0.4) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(path);
  if (width < 1.6) return;
  g.save();
  g.translate(-width * 0.12, -width * 0.16);
  g.strokeStyle = `rgba(214, 218, 236, ${shine})`;
  g.lineWidth = width * 0.22;
  g.stroke(path);
  g.restore();
}

const softLead = (behind: Rgb) => css(blend(LEAD, behind, light(behind) < 0.3 ? 0.12 : 0.34));

export const glass: Technique = {
  name: "glass",
  pad: 3,
  small: 10,
  flat: false,
  contour: { color: css(LEAD), steps: Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * TAU) * 1.5, Math.sin((i / 10) * TAU) * 1.5]) },

  piece(g, { path, box, size, span, color, part, behind, rule, seed }) {
    const tint = glassy(color);
    const ridge = span > 400;
    const far = part === "sky";
    const lead = part === "flyer" ? 0.9 : part === "pillar" ? 1.8 : Math.min(2.6, 1 + size * 0.02);
    const edge = far ? softLead(behind) : css(LEAD);
    // The lead goes under the glass, so a cloud of several circles gets one outline.
    if (part !== "pillar") came(g, path, lead * 2, edge);
    g.save();
    g.clip(path, rule);
    g.fillStyle = css(tint);
    g.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    if (far && size > 44) {
      // Large shapes are put together from several panes of slightly different glass.
      const upright = ridge || box.x1 - box.x0 > box.y1 - box.y0;
      const [from, to] = upright ? [box.x0, box.x1] : [box.y0, box.y1];
      const count = ridge ? 14 : Math.max(2, Math.round((to - from) / 52));
      const step = (to - from) / count;
      const cut = (i: number) => {
        const n = ridge ? ((i % count) + count) % count : i;
        const at = from + (i + (rnd(seed + n) - 0.5) * 0.5) * step;
        const lean = (rnd(seed + n + 40) - 0.5) * step * 0.9;
        return upright ? [at + lean, box.y0 - 4, at - lean, box.y1 + 4] : [box.x0 - 4, at + lean, box.x1 + 4, at - lean];
      };
      for (let i = ridge ? -1 : 0; i <= count; i += 1) {
        const [a, b] = [cut(i), cut(i + 1)];
        const pane = new Path2D();
        pane.moveTo(a[0], a[1]);
        pane.lineTo(b[0], b[1]);
        pane.lineTo(b[2], b[3]);
        pane.lineTo(a[2], a[3]);
        pane.closePath();
        const tone = rnd(seed + ((i + count) % count) + 80);
        g.fillStyle = tone > 0.5 ? `rgba(255, 255, 255, ${(tone - 0.5) * 0.36})` : css(tune(tint, 1.2, 0.55), (0.5 - tone) * 0.6);
        g.fill(pane);
        const line = new Path2D();
        line.moveTo(a[0], a[1]);
        line.lineTo(a[2], a[3]);
        if (i > 0 || ridge) came(g, line, lead * 0.8, edge, 0.25);
      }
    }
    if (size > 12) grain(g, box, ridge ? 0 : seed);
    // Light falls through the middle; at the leads the glass is darker.
    if (ridge) {
      const down = g.createLinearGradient(0, box.y0, 0, box.y1);
      down.addColorStop(0, "rgba(255, 255, 255, 0.22)");
      down.addColorStop(1, "rgba(20, 10, 50, 0.22)");
      g.fillStyle = down;
      g.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    } else if (part !== "pillar") {
      const [x, y] = [box.x0 + (box.x1 - box.x0) * 0.42, box.y0 + (box.y1 - box.y0) * 0.38];
      const through = g.createRadialGradient(x, y, 0, x, y, span * 0.72);
      through.addColorStop(0, "rgba(255, 255, 255, 0.38)");
      through.addColorStop(0.5, "rgba(255, 255, 255, 0.04)");
      through.addColorStop(1, "rgba(20, 8, 44, 0.3)");
      g.fillStyle = through;
      g.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    }
    g.restore();
    if (part === "pillar") came(g, path, lead, css(LEAD), 0.3);
  },

  tiny(c, path, color, span, part) {
    if (span > 4) {
      c.strokeStyle = css(LEAD, part === "sky" ? 0.45 : 0.85);
      c.lineWidth = part === "sky" ? 1.2 : 1.6;
      c.stroke(path);
    }
    c.fillStyle = css(tune(color, 1.3, 1.08));
    c.fill(path);
  },

  line(c, { path, width, color, alpha, part, behind }, pass) {
    c.lineCap = "round";
    c.lineJoin = "round";
    const far = part === "sky";
    const lead = width >= 5 ? 3.4 : width >= 2 ? 2 : 0;
    if (lead && pass !== "color" && alpha > 0.3) {
      c.strokeStyle = far ? softLead(behind) : css(LEAD, Math.min(1, alpha + 0.15));
      c.lineWidth = width + lead;
      c.stroke(path);
    }
    if (pass === "edge") return;
    c.strokeStyle = css(glassy(color), alpha);
    c.lineWidth = width;
    c.stroke(path);
    if (width < 3 || alpha < 0.3) return;
    c.strokeStyle = `rgba(255, 255, 255, ${0.34 * alpha})`;
    c.lineWidth = width * 0.3;
    c.stroke(path);
  },

  /** Long rays of glass sweeping out from a light up on the right, each cut across at its own places. */
  sky(g, tone, w, h) {
    const [cx, cy] = [w * 0.9, -h * 0.2];
    const rays = 13;
    const at = (i: number, r: number): [number, number] => {
      const a = Math.PI * (0.36 + (i / rays) * 0.78) + (rnd(i * 3 + 2) - 0.5) * 0.07 + Math.sin(r / 190 + i * 0.35) * 0.085;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    };
    const leads = new Path2D();
    const steps = 14;
    for (let i = 0; i < rays; i += 1) {
      const cuts = [40, 235 + rnd(i * 7) * 150, 520 + rnd(i * 11 + 5) * 170, 1150];
      for (let n = 0; n < 3; n += 1) {
        const pane = new Path2D();
        const along = (s: number) => cuts[n] + ((cuts[n + 1] - cuts[n]) * s) / steps;
        for (let s = 0; s <= steps; s += 1) pane.lineTo(...at(i, along(s)));
        for (let s = steps; s >= 0; s -= 1) pane.lineTo(...at(i + 1, along(s) + ((s === steps && n < 2) || (s === 0 && n) ? 26 : 0)));
        pane.closePath();
        const pick = rnd(i * 13 + n * 29);
        // The color of the sky at each height, a little lighter or deeper from sheet to sheet.
        const pull: Rgb = pick > 0.5 ? [255, 240, 200] : [70, 84, 225];
        const body = g.createLinearGradient(0, 0, 0, h);
        for (let s = 0; s <= 6; s += 1) body.addColorStop(s / 6, css(tune(blend(glassy(tone((s / 6) * h)), pull, 0.02 + rnd(i + n * 7) * 0.07), 1.1, 0.9 + pick * 0.19)));
        g.save();
        g.clip(pane);
        g.fillStyle = body;
        g.fillRect(0, 0, w, h);
        grain(g, { x0: 0, y0: 0, x1: w, y1: h }, Math.round(pick * 900), 1.6);
        g.restore();
        leads.addPath(pane);
      }
    }
    const shine = g.createRadialGradient(cx, cy, 60, cx, cy, h * 1.1);
    const bright = light(tone(0)) > 0.3;
    shine.addColorStop(0, `rgba(255, 250, 226, ${bright ? 0.7 : 0.34})`);
    shine.addColorStop(0.5, `rgba(255, 250, 226, ${bright ? 0.16 : 0.07})`);
    shine.addColorStop(1, "rgba(16, 6, 48, 0.16)");
    g.fillStyle = shine;
    g.fillRect(0, 0, w, h);
    came(g, leads, 1.7, softLead(tone(h * 0.5)), bright ? 0.35 : 0.2);
  },

  pillar(g, up, h, path, skin) {
    const box = { x0: 0, y0: 0, x1: PIPE_W, y1: h };
    g.save();
    path();
    g.clip();
    const own = new Path2D();
    // Plain skins are cut into facets; the others bring their own parts.
    const dark = skin === "magma" || skin === "neon";
    if (skin === "" || skin === "ice") {
      const step = 74;
      for (let i = 0; i * step < h; i += 1) {
        const y = up ? 40 + i * step : h - 40 - i * step;
        const dir = up ? 1 : -1;
        const side = i % 2 ? PIPE_W : 0;
        const pane = new Path2D();
        pane.moveTo(side, y);
        pane.lineTo(PIPE_W - side, y + dir * 34);
        pane.lineTo(side, y + dir * step);
        pane.closePath();
        g.fillStyle = i % 2 ? "rgba(255, 255, 255, 0.16)" : "rgba(14, 8, 50, 0.16)";
        g.fill(pane);
        own.moveTo(side, y);
        own.lineTo(PIPE_W - side, y + dir * 34);
        own.lineTo(side, y + dir * step);
      }
      came(g, own, 1.8);
    } else if (skin === "birch" || skin === "temple") {
      for (let y = up ? 66 : h - 66; y > 0 && y < h; y += up ? 88 : -88) {
        own.moveTo(0, y - 5);
        own.lineTo(PIPE_W, y + 5);
      }
      came(g, own, 1.8);
    }
    grain(g, box, up ? 40 : 90);
    const through = g.createLinearGradient(0, 0, PIPE_W, 0);
    through.addColorStop(0, "rgba(14, 6, 40, 0.34)");
    through.addColorStop(0.36, `rgba(255, 255, 255, ${dark ? 0.12 : 0.3})`);
    through.addColorStop(0.62, "rgba(255, 255, 255, 0.04)");
    through.addColorStop(1, "rgba(14, 6, 40, 0.38)");
    g.fillStyle = through;
    g.fillRect(0, 0, PIPE_W, h);
    if (skin === "neon") neonTubes(g, path, "#ff4fd8");
    g.restore();
    const rim = new Path2D();
    const [y, dir] = up ? [0, 1] : [h, -1];
    rim.moveTo(0, y + dir * (h + 9));
    rim.lineTo(0, y + dir * 18);
    rim.lineTo(PIPE_W / 2, y);
    rim.lineTo(PIPE_W, y + dir * 18);
    rim.lineTo(PIPE_W, y + dir * (h + 9));
    // A thin light line outside the heavy lead keeps the edge clear on dark skies too.
    g.strokeStyle = "rgba(236, 238, 250, 0.5)";
    g.lineWidth = 5.4;
    g.stroke(rim);
    came(g, rim, 4.4, css(LEAD), 0.5);
  },

  ground(g, w, h, { body, top, stripe }) {
    const n = Math.round(w / 56);
    for (let i = -1; i <= n; i += 1) {
      const j = ((i % n) + n) % n;
      const x = i * 56;
      // Leaning panes, each cut once at a slant of its own.
      const next = (j + 1) % n;
      const lean = (k: number) => 10 + rnd(k * 5 + 1) * 16;
      const cut = (k: number) => 24 + rnd(k * 9 + 4) * 26;
      const side = (k: number, x0: number, y: number) => x0 + rnd(k * 7) * 14 - (lean(k) * (y - 8)) / (h - 8);
      for (const row of [0, 1]) {
        const pane = new Path2D();
        const [a, b] = row ? [cut(j), cut(next)] : [8, 8];
        const [c, d] = row ? [h, h] : [cut(j), cut(next)];
        pane.moveTo(side(j, x, a), a);
        pane.lineTo(side(next, x + 56, b), b);
        pane.lineTo(side(next, x + 56, d), d);
        pane.lineTo(side(j, x, c), c);
        pane.closePath();
        const tone = rnd(j * 3 + row * 17);
        g.fillStyle = css(tune(glassy(blend(body, tone > 0.5 ? top : stripe, tone > 0.5 ? 0.25 : 0.13)), 1.05, 0.88 + tone * 0.2));
        g.fill(pane);
        came(g, pane, 2);
      }
    }
    const pattern = g.createPattern(glassGrain(), "repeat");
    pattern?.setTransform(new DOMMatrix().scale((0.5 * w) / (TILE * 2)));
    if (pattern) g.fillStyle = pattern;
    g.fillRect(0, 0, w, h);
    g.fillStyle = css(tune(glassy(top), 1, 1.06));
    g.fillRect(0, 0, w, 8);
    g.fillStyle = "rgba(255, 255, 255, 0.3)";
    g.fillRect(0, 2, w, 2.4);
    g.fillStyle = css(LEAD);
    g.fillRect(0, -1, w, 2.6);
    g.fillRect(0, 7, w, 2.4);
  },
};
