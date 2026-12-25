import { clamp, cloudy, css, grain, handLine, hatch, hex, lum, mix, resample, ribbon, rnd, sat, sheet, tone, trace, wave, type Ctx, type Pen, type Rgb, type Shape } from "../ink-plate";

/**
 * The Descent's art styles as pens (see ink-plate.tsx): how an engraver, a glazier, a puppet cutter, a blueprint of
 * light and a woodblock printer would each draw the same scenery, lanterns and markers. The deep's own art is dark
 * and nearly grey, so the coloured techniques give each zone a small set of inks or glasses; a cosmetic (`prop`)
 * always keeps its own hue.
 */

/** The same source colour always lands on the same ink of the zone's set. */
const pick = (set: Rgb[], c: Rgb) => set[Math.floor(rnd((c[0] | 0) * 65536 + (c[1] | 0) * 256 + (c[2] | 0)) * set.length)];
const inks = (sets: string[]) => sets.map((set) => set.split(" ").map(hex));
/** How dark a shape should read. The scenery lives in the lowest fifth of the scale, so that part is spread out. */
const depthOf = (c: Rgb) => clamp(1.02 - 2.7 * lum(c), 0.03, 0.92);
/** The side of a shape that faces away from the light (top left). */
function shade(c: Ctx, s: Shape, amount: number) {
  const [x0, y0, x1, y1] = s.box;
  const d = s.size * amount;
  const path = new Path2D();
  path.rect(x0 - d - 9, y0 - d - 9, x1 - x0 + d * 2 + 18, y1 - y0 + d * 2 + 18);
  path.addPath(trace(s.polys, -d, -d * 0.8));
  c.clip(path, "evenodd");
}
const pattern = (c: Ctx, image: HTMLCanvasElement) => c.createPattern(image, "repeat")!;

/* ----------------------------------------------------------------------------------------- Copperplate Etching */

const PAPER = hex("#e6d3aa");
const SEPIA = hex("#2a1709");
const etching: Pen = {
  id: "etching",
  body: 3.4,
  pad: 4,
  fill(c, s, e) {
    const { u } = e;
    const path = trace(s.polys);
    if (s.soft) {
      // Mist and smoke: a few loose, broken lines.
      c.clip(path);
      hatch(c, s.box, 0.12, 3.4 * u, 0.7 * u, css(SEPIA, clamp(s.fillAlpha * 1.4, 0.15, 0.5)), s.seed, 16 * u);
      return;
    }
    const src = s.fill2 ? mix(s.fill!, s.fill2, 0.5) : s.fill!;
    const dark = depthOf(src);
    // Coloured by hand after printing: lightly on the scenery, properly on the player's own things.
    const vivid = tone(src, (v) => Math.min(e.prop ? 0.85 : 0.62, v * (e.prop ? 1.1 : 0.9)), (l) => clamp(0.42 + l * 0.42, 0.42, 0.84));
    c.fillStyle = css(mix(PAPER, vivid, (e.prop ? 0.88 : 0.34) * clamp(sat(src) * 2)), clamp(s.fillAlpha * 1.5));
    c.fill(path);
    if (s.size < 3.5 * u) {
      if (dark > 0.35) {
        c.fillStyle = css(SEPIA, dark * s.fillAlpha);
        c.fill(path);
      }
      return;
    }
    c.save();
    c.clip(path);
    const wide = s.box[2] - s.box[0] > (s.box[3] - s.box[1]) * 1.3;
    const a = wide ? 1.2 : 0.32;
    const gap = (s.size > 40 * u ? 3 : 2.2) * u;
    const ink = css(SEPIA, 0.85 * clamp(s.fillAlpha * 1.5));
    if (dark > 0.12) hatch(c, s.box, a, gap, (0.28 + dark * 0.85) * u, ink, s.seed, s.size > 30 * u ? 34 * u : 0);
    if (dark > 0.5) hatch(c, s.box, a + 0.9, gap * 1.15, (0.2 + dark * 0.5) * u, ink, s.seed + 1);
    if (dark > 0.72) hatch(c, s.box, a - 0.8, gap * 1.3, 0.5 * u, ink, s.seed + 2);
    if (s.size > 8 * u) {
      shade(c, s, 0.24);
      hatch(c, s.box, a + 1.3, gap * 0.85, (0.5 + dark * 0.4) * u, ink, s.seed + 3);
    }
    c.restore();
    if (s.seams) {
      c.clip(path);
      c.strokeStyle = css(SEPIA, 0.55);
      c.lineWidth = 0.7 * u;
      c.stroke(trace(s.seams));
      c.restore();
      c.save();
    }
    if (!s.stroke) handLine(c, s.polys, 0.8 * u, css(SEPIA, 0.9), s.seed);
  },
  line(c, s, e) {
    const own = e.prop && sat(s.stroke!) > 0.25 && lum(s.stroke!) > 0.2;
    if (own) {
      handLine(c, s.polys, Math.max(s.width, 1.1 * e.u) + 1.7 * e.u, css(SEPIA, 0.95 * s.strokeAlpha), s.seed, 0.15, 0.2);
      handLine(c, s.polys, Math.max(s.width, 1.1 * e.u), css(tone(s.stroke!, (v) => v, (l) => clamp(l, 0.35, 0.62)), clamp(s.strokeAlpha * 1.3)), s.seed, 0.15, 0.2);
      return;
    }
    const light = lum(s.stroke!) > 0.5 && !s.fill;
    // A light line on dark work is left as bare paper between two cuts.
    if (light && s.width > 1.2 * e.u) handLine(c, s.polys, s.width + 1.6 * e.u, css(SEPIA, 0.8 * s.strokeAlpha), s.seed, 0.2, 0.2);
    handLine(c, s.polys, Math.max(0.85 * e.u, light ? s.width : s.width * 0.75), css(light ? mix(PAPER, s.stroke!, e.prop ? 0.55 : 0.25) : SEPIA, clamp(s.strokeAlpha * 1.4)), s.seed, 0.35);
  },
  text: () => SEPIA,
};

/* --------------------------------------------------------------------------------------------- Cathedral Glass */

const GLASS = inks([
  "#2c5cae #c2762a #6a3f9c #2b8a86 #a83a3a #d2a03a",
  "#5b3fb0 #9a4cc4 #2f74bc #c4589a #2f98a4 #3a3f9e",
  "#0f8a92 #1f9f76 #2a68b8 #46b0a4 #1f5a86 #cfa53a",
  "#a8782a #b5533a #5f8436 #74508a #d0a040 #3f6f7a",
  "#b01f30 #d0502a #6a205a #e09a2a #8a1838 #3a2a6a",
]);
const LEAD = hex("#14121a");
const streaks = () =>
  grain("glass-streaks", 192, [255, 255, 255], (x, y) => {
    const n = cloudy(x / 48 + cloudy(x / 32, y / 32, 6, 5) * 0.7, y / 6, 4, 3, 32);
    const bubble = rnd(((x >> 1) * 97 + (y >> 1)) * 13) > 0.9985 ? 0.5 : 0;
    return clamp((n - 0.45) * 0.75) + bubble;
  });
const ripple = () => grain("glass-ripple", 192, [8, 6, 24], (x, y) => clamp((cloudy(x / 24, y / 24, 8, 11) - 0.42) * 0.7));
const glass: Pen = {
  id: "stained-glass",
  body: 3,
  pad: 5,
  fill(c, s, e) {
    const { u } = e;
    const path = trace(s.polys);
    const src = s.fill2 ? mix(s.fill!, s.fill2, 0.45) : s.fill!;
    const own = sat(src) > 0.3 && lum(src) > 0.16;
    const base = own || e.prop ? tone(src, (v) => clamp(v * 1.35 + (sat(src) > 0.12 ? 0.12 : 0)), (l) => clamp(l * 0.75 + 0.16, 0.24, 0.74)) : lum(src) > 0.62 ? mix(src, [255, 236, 190], 0.4) : pick(GLASS[e.zone], src);
    const [x0, y0, x1, y1] = s.box;
    const r = Math.max(x1 - x0, y1 - y0) * 0.7;
    const alpha = s.soft ? clamp(s.fillAlpha * 1.6, 0.25, 0.6) : clamp(s.fillAlpha * 1.7, 0.4, 1);
    // Daylight behind the pane: brightest off centre, deepest along the lead.
    const light = c.createRadialGradient(x0 + (x1 - x0) * 0.4, y0 + (y1 - y0) * 0.35, 0, (x0 + x1) / 2, (y0 + y1) / 2, r);
    light.addColorStop(0, css(mix(base, [255, 250, 220], 0.34), alpha));
    light.addColorStop(0.5, css(base, alpha));
    light.addColorStop(1, css(mix(base, [10, 4, 30], 0.42), alpha));
    c.fillStyle = light;
    c.fill(path);
    if (s.size > 6 * u) {
      c.save();
      c.clip(path);
      const turn = new DOMMatrix().rotateSelf(rnd(s.seed) * 180);
      for (const image of [streaks(), ripple()]) {
        const p = pattern(c, image);
        p.setTransform(turn);
        c.fillStyle = p;
        c.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
      if (s.seams) {
        c.strokeStyle = css(LEAD, 0.75);
        c.lineWidth = 1.1 * u;
        c.stroke(trace(s.seams));
      }
      c.restore();
    }
    if (!s.soft) lead(c, s, clamp(s.size * 0.055, 0.8 * u, 3.4 * u), u);
  },
  line(c, s, e) {
    const { u } = e;
    if (s.fill) return;
    const bright = lum(s.stroke!) > 0.42 || (e.prop && lum(s.stroke!) > 0.25);
    if (bright) {
      // Silver stain between two thin leads.
      c.strokeStyle = css(LEAD, 0.9 * clamp(s.strokeAlpha * 2));
      c.lineWidth = s.width + 2 * u;
      const path = trace(s.polys);
      c.stroke(path);
      c.strokeStyle = css(tone(s.stroke!, (v) => clamp(v * 1.3), (l) => clamp(l, 0.5, 0.8)), clamp(s.strokeAlpha * 1.6));
      c.lineWidth = Math.max(s.width, 1.1 * u);
      c.stroke(path);
    } else lead(c, s, clamp(s.width * 0.8, 0.9 * u, 3.2 * u), u, clamp(s.strokeAlpha * 1.5));
  },
  text: () => LEAD,
};
/** A lead came: dark, round, with a thin shine along its upper side. */
function lead(c: Ctx, s: Shape, w: number, u: number, alpha = 1) {
  const path = trace(s.polys);
  c.strokeStyle = css(LEAD, alpha);
  c.lineWidth = w;
  c.stroke(path);
  if (w < 1.7 * u) return;
  c.translate(-w * 0.14, -w * 0.18);
  c.strokeStyle = css([150, 150, 170], 0.5 * alpha);
  c.lineWidth = w * 0.2;
  c.stroke(path);
}

/* --------------------------------------------------------------------------------------- Shadow Puppet Theatre */

const HIDE = hex("#260c06");
const LAMP = hex("#ffdf9a");
const shadow: Pen = {
  id: "shadow-theatre",
  body: 3,
  pad: 4,
  fill(c, s, e) {
    const { u } = e;
    const path = trace(s.polys);
    const src = s.fill2 ? mix(s.fill!, s.fill2, 0.5) : s.fill!;
    const L = lum(src);
    if (s.soft) {
      c.fillStyle = css(HIDE, s.fillAlpha * 0.45);
      c.fill(path);
      return;
    }
    if (L > 0.58 && sat(src) < 0.62 && !(e.prop && sat(src) > 0.35)) {
      // Cut right through: the lamp shines in.
      c.fillStyle = css(mix(LAMP, src, e.prop ? 0.55 : 0.25), clamp(s.fillAlpha * 1.5));
      c.fill(path);
      c.strokeStyle = css(HIDE, 0.92);
      c.lineWidth = (s.size > 9 * u || e.prop ? 1.7 : 0.8) * u;
      c.stroke(path);
      return;
    } else if (sat(src) > (e.prop ? 0.2 : 0.42) && L > (e.prop ? 0.14 : 0.2)) {
      // Dyed hide, scraped thin enough to glow.
      const dye = tone(src, (v) => clamp(v * 1.3 + 0.1), (l) => clamp(l * 0.8, 0.22, 0.52));
      const [x0, y0, x1, y1] = s.box;
      const g = c.createRadialGradient((x0 + x1) / 2, (y0 + y1) / 2, 0, (x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) * 0.62);
      g.addColorStop(0, css(mix(dye, LAMP, 0.28)));
      g.addColorStop(1, css(mix(dye, HIDE, 0.35)));
      c.globalAlpha = clamp(s.fillAlpha * 1.4);
      c.fillStyle = css(HIDE, 0.4);
      c.fill(path);
      c.fillStyle = g;
      c.fill(path);
      if (e.prop) {
        c.globalAlpha = 1;
        c.strokeStyle = css(HIDE);
        c.lineWidth = 1.6 * u;
        c.stroke(path);
        return;
      }
    } else {
      c.fillStyle = css(HIDE, clamp(s.fillAlpha * 1.4) * (e.prop ? 0.95 : 0.93));
      c.fill(path);
    }
    c.globalAlpha = 1;
    if (s.size > 13 * u) {
      // The cutter's knife: a row of pin holes just inside the edge.
      c.save();
      c.clip(path);
      c.strokeStyle = css(LAMP, 0.72);
      c.lineCap = "round";
      c.lineWidth = 1.25 * u;
      c.setLineDash([0.1, 4.6 * u]);
      const d = 3.2 * u;
      c.lineJoin = "round";
      // Twice the inset, clipped: only the inner half of a wide band edge shows.
      for (const poly of s.polys) c.stroke(trace([inset(poly.p, poly.closed, d)]));
      c.restore();
      if (s.seams) {
        c.save();
        c.clip(path);
        c.strokeStyle = css(LAMP, 0.2);
        c.lineWidth = 0.8 * u;
        c.stroke(trace(s.seams));
        c.restore();
      }
    } else if (L <= 0.58 && s.size > 5 * u) {
      c.strokeStyle = css(LAMP, 0.35);
      c.lineWidth = 0.7 * u;
      c.stroke(path);
    }
  },
  line(c, s, e) {
    const { u } = e;
    const L = lum(s.stroke!);
    if (s.fill) {
      if (s.size > 13 * u) return;
      c.strokeStyle = css(LAMP, 0.4 * s.strokeAlpha);
      c.lineWidth = 0.7 * u;
      c.stroke(trace(s.polys));
      return;
    }
    const vivid = sat(s.stroke!) > 0.4 && L > 0.2;
    c.strokeStyle = css(HIDE, clamp(s.strokeAlpha * 1.6));
    c.lineWidth = Math.max(s.width, 1.3 * u) + (L > 0.3 ? 1.8 * u : 0);
    const path = trace(s.polys);
    c.stroke(path);
    if (L > 0.3 || vivid) {
      c.strokeStyle = css(vivid ? mix(tone(s.stroke!, (v) => clamp(v * 1.3), (l) => clamp(l, 0.42, 0.62)), LAMP, 0.25) : LAMP, clamp(s.strokeAlpha * 1.5));
      c.lineWidth = Math.max(0.8 * u, s.width * 0.75);
      c.stroke(path);
    } else {
      c.strokeStyle = css(LAMP, 0.28);
      c.lineWidth = 0.6 * u;
      c.stroke(path);
    }
  },
  text: () => LAMP,
};
/** A line pulled inside its shape by `d`. */
function inset(p: number[], closed: boolean, d: number) {
  let turn = 0;
  const n = p.length;
  for (let i = 0; i < n; i += 2) turn += p[i] * p[(i + 3) % n] - p[(i + 2) % n] * p[i + 1];
  const pts = resample({ p, closed }, 4);
  const side = turn > 0 ? d : -d;
  return { p: pts.flatMap((v, i) => {
    if (i % 2) return [];
    const a = Math.max(0, i - 2);
    const b = Math.min(pts.length - 2, i + 2);
    const dx = pts[b] - pts[a];
    const dy = pts[b + 1] - pts[a + 1];
    const l = Math.hypot(dx, dy) || 1;
    return [v - (dy / l) * side, pts[i + 1] + (dx / l) * side];
  }), closed: false };
}

/* -------------------------------------------------------------------------------------------- Cyanotype Plate */

const BLUE = hex("#0a3563");
const PALE = hex("#eef6f7");
const wash = () => grain("cyan-wash", 256, [255, 255, 255], (x, y) => clamp((cloudy(x / 32, y / 32, 8, 21) * 0.6 + cloudy(x / 8, y / 8, 32, 22) * 0.4 - 0.45) * 0.9) + rnd(x * 311 + y * 17) * 0.13);
const cyanotype: Pen = {
  id: "cyanotype",
  body: 3,
  pad: 7,
  fill(c, s, e) {
    const { u } = e;
    const path = trace(s.polys);
    const src = s.fill2 ? mix(s.fill!, s.fill2, 0.5) : s.fill!;
    const L = Math.max(e.prop ? 0.3 : 0, clamp(lum(src) ** 0.75));
    const tint = e.prop ? 0.55 : sat(src) > 0.6 && lum(src) > 0.25 ? 0.22 : 0;
    const light = tint ? mix(PALE, tone(src, (v) => clamp(v * 1.1), (l) => clamp(l + 0.18, 0.55, 0.8)), tint) : PALE;
    if (!s.soft && s.size > 4 * u) {
      // What stands in front kept the light off what is behind it.
      c.fillStyle = css(BLUE, 0.62 * clamp(s.fillAlpha * 1.4));
      c.fill(path);
    }
    const body = (0.13 + 0.8 * L) * clamp(s.fillAlpha * 1.3) * (s.soft ? 0.7 : 1);
    const [x0, y0, x1, y1] = s.box;
    // Thin in the middle, denser along the rim: like a leaf pressed on the plate.
    const g = c.createRadialGradient((x0 + x1) / 2, (y0 + y1) / 2, 0, (x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) * 0.6);
    g.addColorStop(0, css(light, body * 0.75));
    g.addColorStop(1, css(light, Math.min(1, body * 1.35)));
    c.fillStyle = g;
    c.fill(path);
    if (s.soft || s.size < 3 * u) return;
    c.save();
    c.clip(path);
    for (const [w, a] of [[9, 0.07], [5, 0.1], [2.4, 0.16]]) {
      c.strokeStyle = css(light, a);
      c.lineWidth = Math.min(w * u, s.size * 0.5);
      c.stroke(path);
    }
    if (s.seams) {
      c.strokeStyle = css(PALE, 0.3);
      c.lineWidth = 0.8 * u;
      c.stroke(trace(s.seams));
    }
    c.restore();
    if (!s.stroke) {
      c.strokeStyle = css(light, 0.75);
      c.lineWidth = 0.8 * u;
      c.stroke(path);
    }
  },
  line(c, s, e) {
    const L = lum(s.stroke!);
    // Fine dark detail on something pale is where light did reach the paper.
    const dark = !s.fill && L < 0.16 && e.prop;
    const light = e.prop || (sat(s.stroke!) > 0.6 && L > 0.25) ? mix(PALE, tone(s.stroke!, (v) => v, (l) => clamp(l + 0.2, 0.55, 0.8)), e.prop ? 0.5 : 0.25) : PALE;
    c.strokeStyle = dark ? css(BLUE, 0.9) : css(light, clamp((s.fill ? 0.85 : 0.35 + L) * s.strokeAlpha));
    c.lineWidth = Math.max(0.85 * e.u, s.width * 0.8);
    c.stroke(trace(s.polys));
  },
  text: () => BLUE,
  finish(c, e) {
    if (e.prop) return;
    c.globalCompositeOperation = "destination-out";
    c.globalAlpha = 0.5;
    c.fillStyle = pattern(c, wash());
    c.fillRect(0, 0, e.w, e.h);
  },
};

/* ------------------------------------------------------------------------------------------ Ukiyo-e Woodblock */

const BLOCKS = inks([
  "#2f4468 #56708e #9a7550 #c4a578 #45425a #7d4a3e",
  "#4a4f86 #8a7ba4 #b994a0 #3d6288 #c9a9a4 #635480",
  "#1d4f78 #3f7f96 #78a8a2 #96b08c #c9a868 #2f6a70",
  "#80694c #a88a62 #66805c #b89a76 #5e4c52 #8f5a44",
  "#93302a #bf5440 #4e2a3c #cd8650 #372a3c #7a3038",
]);
const KEY = hex("#1b2036");
const wood = () =>
  grain("wood-grain", 256, [250, 240, 214], (x, y) => {
    const bend = cloudy(x / 64, y / 64, 4, 31) * 9;
    return clamp(Math.sin(((y + bend) / 256) * Math.PI * 2 * 26) * 0.5 + cloudy(x / 32, y / 2, 8, 32, 128) - 0.62) * 0.55 + (rnd(x * 71 + y * 913) > 0.93 ? 0.16 : 0);
  });
const ukiyo: Pen = {
  id: "ukiyo-e",
  body: 3,
  pad: 5,
  fill(c, s, e) {
    const { u } = e;
    // The colour blocks sit a hair off the key block.
    const path = trace(s.polys, 0.7 * u, 0.5 * u);
    const src = s.fill2 ? mix(s.fill!, s.fill2, 0.45) : s.fill!;
    const own = e.prop || (sat(src) > 0.4 && lum(src) > 0.16);
    const ink = own ? mix(tone(src, (v) => Math.min(0.72, v * 0.95), (l) => clamp(l * 0.75 + 0.14, 0.2, 0.82)), [214, 190, 140], 0.12) : lum(src) > 0.6 ? hex("#efe3c4") : pick(BLOCKS[e.zone], src);
    if (s.soft) {
      c.fillStyle = css(mix(ink, hex("#efe3c4"), 0.45), clamp(s.fillAlpha * 1.4, 0.25, 0.6));
      c.fill(path);
      return;
    }
    c.globalAlpha = clamp(s.fillAlpha * 1.7);
    c.fillStyle = css(ink);
    c.fill(path);
    if (s.size > 9 * u) {
      c.save();
      c.clip(path);
      const [x0, y0, x1, y1] = s.box;
      // Bokashi: the block is wiped, so the ink fades from one side.
      const up = !own || rnd(s.seed) > 0.4;
      const g = c.createLinearGradient(0, up ? y0 : y1, 0, up ? y1 : y0);
      g.addColorStop(0, css(mix(ink, KEY, 0.62), 0.9));
      g.addColorStop(0.42, css(ink, 0));
      g.addColorStop(1, css(mix(ink, hex("#f3e7c8"), 0.6), 0.55));
      c.fillStyle = g;
      c.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
      c.fillStyle = pattern(c, wood());
      c.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
      if (s.seams) handSeams(c, s, 0.8 * u, css(KEY, 0.5));
      c.restore();
    }
    c.globalAlpha = 1;
    if (!s.stroke && s.size > 3 * u) handLine(c, s.polys, clamp(s.size * 0.03, 0.8 * u, 1.9 * u), css(KEY), s.seed, 0.25, 0.6);
  },
  line(c, s, e) {
    const { u } = e;
    if (s.fill) {
      handLine(c, s.polys, clamp(s.width * 0.9, 0.9 * u, 2.4 * u), css(KEY, clamp(s.strokeAlpha * 1.6)), s.seed, 0.25, 0.6);
      return;
    }
    const L = lum(s.stroke!);
    if (L > 0.36) {
      const ink = tone(s.stroke!, (v) => Math.min(0.75, v), (l) => clamp(l * 0.85 + 0.08, 0.3, 0.82));
      handLine(c, s.polys, Math.max(s.width, 1.2 * u) + 1.5 * u, css(KEY, clamp(s.strokeAlpha * 1.6)), s.seed, 0.2, 0.35);
      handLine(c, s.polys, Math.max(s.width, 1.2 * u), css(ink, clamp(s.strokeAlpha * 1.8)), s.seed, 0.2, 0.35);
    } else handLine(c, s.polys, clamp(s.width, 0.9 * u, 3 * u), css(KEY, clamp(s.strokeAlpha * 1.5)), s.seed, 0.3, 0.6);
  },
  text: () => KEY,
};
function handSeams(c: Ctx, s: Shape, w: number, color: string) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke(trace(s.seams!));
}

export const DESCENT_PENS: Record<string, Pen> = { etching, "stained-glass": glass, "shadow-theatre": shadow, cyanotype, "ukiyo-e": ukiyo };

/* ------------------------------------------------------------------------------------------- The deep behind it */

/** The water's colours by depth in each technique, light enough for its inks to stand on. */
export const DESCENT_SHADES: Record<string, [number, string][]> = {
  etching: [[0, "#dcc79c"], [800, "#cbb286"], [2100, "#b4976c"], [4200, "#987a53"], [6200, "#7b5d3e"], [7000, "#5f442c"]],
  "stained-glass": [[0, "#24406f"], [600, "#4a3350"], [1000, "#33246a"], [2000, "#242a6a"], [2500, "#0b4658"], [4000, "#0a3040"], [4600, "#4a2f1a"], [6000, "#40191a"], [6500, "#4c0b18"], [7000, "#26050d"]],
  "shadow-theatre": [[0, "#f8d794"], [900, "#f1ba6c"], [2100, "#e79c52"], [4200, "#d67a3c"], [6200, "#bf5228"], [7000, "#9a341c"]],
  cyanotype: [[0, "#2a6296"], [800, "#1c4f82"], [2100, "#123f70"], [4200, "#0c315c"], [6200, "#082548"], [7000, "#051a36"]],
  "ukiyo-e": [[-500, "#1f3a66"], [0, "#dcd3b6"], [500, "#d3c5a4"], [900, "#8f8fae"], [1500, "#c9bcb4"], [2100, "#a9bdb2"], [3000, "#4f8a9e"], [4100, "#28567c"], [4400, "#c9ac7c"], [5600, "#a98560"], [6200, "#9c4438"], [7000, "#43202c"]],
};

/** Seamless page textures for the stylesheet: `--ink-ground` behind everything, `--ink-panel` on panels, `--ink-weave` as a mask over fog. */
const across = (size: number, paint: (c: Ctx) => void) => () => {
  const c = sheet(size, size);
  paint(c);
  return c.canvas;
};
const lines = (c: Ctx, n: number, gap: number, w: number, color: string, lift: number, seed: number) => {
  c.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    c.lineWidth = w * (0.6 + rnd(seed + i) * 0.7);
    c.beginPath();
    for (let x = 0; x <= n * gap; x += 8) c.lineTo(x, i * gap + gap / 2 + Math.sin((x / (n * gap)) * Math.PI * 4 + i * 0.5) * lift);
    c.stroke();
  }
};
const speckle = (color: Rgb, amount: number, seed: number) => (c: Ctx) => {
  const n = c.canvas.width;
  c.drawImage(grain(`speckle-${seed}-${n}`, n, color, (x, y) => (cloudy(x / (n / 8), y / (n / 8), 8, seed) - 0.35) * amount * 0.6 + rnd(x * 7 + y * 1301 + seed) * amount * 0.6), 0, 0);
};

/** The leading of the window itself: irregular quarries, each its own thickness of glass. */
function quarries(c: Ctx) {
  const n = 4;
  const size = c.canvas.width;
  const cell = size / n;
  const at = (i: number, j: number): [number, number] => {
    const k = ((i + n) % n) * 17 + ((j + n) % n) * 131;
    return [(i + (j % 2 ? 0.5 : 0) + (rnd(k) - 0.5) * 0.42) * cell, (j + (rnd(k + 5) - 0.5) * 0.42) * cell];
  };
  for (let j = -1; j <= n; j++)
    for (let i = -1; i <= n; i++)
      for (const [k, tri] of [
        [0, j % 2 ? [at(i, j), at(i + 1, j), at(i + 1, j + 1)] : [at(i, j), at(i + 1, j), at(i, j + 1)]],
        [1, j % 2 ? [at(i, j), at(i + 1, j + 1), at(i, j + 1)] : [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]],
      ] as [number, [number, number][]][]) {
        const seed = ((i + n) % n) * 31 + ((j + n) % n) * 977 + k * 7;
        const path = trace([{ p: tri.flat(), closed: true }]);
        const t = rnd(seed);
        c.fillStyle = t > 0.5 ? css([255, 244, 214], (t - 0.5) * 0.36) : css([4, 2, 26], (0.5 - t) * 0.6);
        c.fill(path);
        c.strokeStyle = css(LEAD, 0.75);
        c.lineWidth = 2.6;
        c.stroke(path);
        c.strokeStyle = css([160, 160, 190], 0.22);
        c.lineWidth = 0.7;
        c.stroke(path);
      }
  c.fillStyle = c.createPattern(streaks(), "repeat")!;
  c.globalAlpha = 0.5;
  c.fillRect(0, 0, size, size);
}
/** Swells in rows of thin printed arcs. */
function swell(c: Ctx) {
  const size = c.canvas.width;
  const r = size / 4;
  c.strokeStyle = css([242, 232, 204], 0.2);
  c.lineWidth = 1.1;
  for (let j = 0; j <= 9; j++)
    for (let i = -1; i <= 4; i++)
      for (const k of [0.94, 0.7, 0.46]) {
        c.save();
        const x = (i + (j % 2 ? 0.5 : 0)) * r;
        const y = j * (r / 2) - 0;
        c.beginPath();
        c.arc(x, y + r / 2, (r / 2) * k, Math.PI * 1.14, Math.PI * 1.86);
        c.stroke();
        c.restore();
      }
  c.fillStyle = c.createPattern(wood(), "repeat")!;
  c.globalAlpha = 0.45;
  c.fillRect(0, 0, size, size);
}

type Sheets = Record<string, () => HTMLCanvasElement>;
export const DESCENT_SHEETS: Record<string, Sheets> = {
  etching: {
    "--ink-ground": across(320, (c) => {
      speckle([96, 60, 22], 0.2, 3)(c);
      lines(c, 64, 5, 0.75, css(SEPIA, 0.34), 1.6, 5);
    }),
    "--ink-weave": across(120, (c) => lines(c, 30, 4, 2.1, "#000", 1, 9)),
    "--ink-panel": across(256, speckle([110, 72, 30], 0.26, 7)),
  },
  "stained-glass": {
    "--ink-ground": across(576, quarries),
    "--ink-panel": across(192, (c) => {
      c.drawImage(ripple(), 0, 0);
      c.globalAlpha = 0.18;
      c.drawImage(streaks(), 0, 0);
    }),
  },
  "shadow-theatre": {
    "--ink-ground": across(192, (c) => {
      // Muslin: threads both ways.
      for (let i = 0; i < 192; i += 3) {
        c.fillStyle = css([90, 34, 8], 0.05 + rnd(i) * 0.09);
        c.fillRect(0, i, 192, 1);
        c.fillRect(i, 0, 1, 192);
      }
      speckle([120, 50, 10], 0.14, 13)(c);
    }),
    "--ink-panel": across(192, speckle([255, 170, 90], 0.1, 15)),
  },
  cyanotype: {
    "--ink-ground": across(384, (c) => {
      c.drawImage(grain("cyan-ground", 384, [200, 226, 240], (x, y) => (cloudy(x / 96, y / 24, 4, 41, 16) * 0.5 + cloudy(x / 48, y / 48, 8, 42) * 0.5 - 0.38) * 0.3 + rnd(x * 5 + y * 733) * 0.07), 0, 0);
    }),
    "--ink-panel": across(256, speckle([214, 234, 244], 0.16, 45)),
  },
  "ukiyo-e": {
    "--ink-ground": across(256, swell),
    "--ink-panel": across(256, (c) => {
      c.globalAlpha = 0.5;
      c.drawImage(grain("wood-dark", 256, [120, 82, 40], (x, y) => clamp(Math.sin(((y + cloudy(x / 64, y / 64, 4, 31) * 9) / 256) * Math.PI * 2 * 26) * 0.5 + cloudy(x / 32, y / 2, 8, 32, 128) - 0.6) * 0.5), 0, 0);
    }),
  },
};

/** A drift of mist, drawn the way each technique draws mist (stretched over a fog bank). */
function mistSheet(style: string): () => HTMLCanvasElement {
  return () => {
    const c = sheet(480, 150);
    // Long bands with round ends, slipped past each other.
    const bands = [[0.24, 90, 330, 15], [0.42, 20, 390, 21], [0.6, 130, 462, 19], [0.77, 60, 300, 14]];
    bands.forEach(([y, x0, x1, w], k) => {
      const p: number[] = [];
      for (let x = x0; x <= x1; x += 8) p.push(x, y * 150 + wave(x / 90, k * 50) * 4);
      const body = ribbon(p, (t) => w * (0.8 + 0.3 * wave(t * 3, k + 7)), undefined, true);
      const path = trace([body]);
      if (style === "ukiyo-e") {
        const g = c.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(k % 2 ? 1 : 0, css([246, 238, 216], 0.95));
        g.addColorStop(k % 2 ? 0 : 1, css([236, 222, 190], 0.62));
        c.fillStyle = g;
        c.fill(path);
        handLine(c, [body], 1.3, css(KEY, 0.55), k * 9, 0.15, 0.6);
      } else if (style === "stained-glass") {
        c.fillStyle = css([222, 230, 252], 0.36);
        c.fill(path);
        c.strokeStyle = css(LEAD, 0.85);
        c.lineWidth = 2;
        c.stroke(path);
      } else {
        c.fillStyle = css([96, 34, 12], 0.3);
        c.fill(path);
      }
    });
    return c.canvas;
  };
}
for (const style of ["ukiyo-e", "stained-glass", "shadow-theatre"]) DESCENT_SHEETS[style]["--ink-mist"] = mistSheet(style);

