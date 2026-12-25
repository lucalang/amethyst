import { GROUND, HEIGHT, PIPE_W, WIDTH, type FlutterTheme } from "./flutter-base";
import { toRgb } from "./engine";
import { blank, blend, css, pictureStore, readColor, recordingPen, rnd, sampled, shapeKey, tune, type Ctx, type FlutterPen, type Panorama, type PenState, type Rgb, type Shape } from "./flutter-pen";

/**
 * Flutter's 8-Bit: the whole flight is drawn on a 192 by 256 screen like an old console's and then enlarged. Every shape
 * is set in whole pixels without soft edges, pillars are pixel art of their own, and a fixed set of colors is enforced
 * at the end, so night and storm change the picture the way a palette swap did.
 */

/** World units per pixel: a pillar is exactly 28 wide and its point climbs two pixels across per pixel up. */
export const PX = 2.5;
const [W, H] = [WIDTH / PX, HEIGHT / PX];
const OUTLINE: Rgb = [22, 16, 34];

/** Ordered dithering, in steps of a sixteenth. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

// ---------------------------------------------------------------------------------------------
// The colors
// ---------------------------------------------------------------------------------------------

let nearest: Uint32Array | null = null;

/** Lightness and two color axes that match how different colors look. */
function perceived(r: number, g: number, b: number): Rgb {
  const lin = (v: number) => (v / 255) ** 2.2;
  const [lr, lg, lb] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122 * lr + 0.5363 * lg + 0.0515 * lb);
  const m = Math.cbrt(0.2119 * lr + 0.6807 * lg + 0.1074 * lb);
  const s = Math.cbrt(0.0883 * lr + 0.2817 * lg + 0.63 * lb);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}

function seen(l: number, a: number, b: number): Rgb | null {
  const [x, y, z] = [(l + 0.3963 * a + 0.2158 * b) ** 3, (l - 0.1056 * a - 0.0639 * b) ** 3, (l - 0.0895 * a - 1.2915 * b) ** 3];
  const rgb = [4.0767 * x - 3.3077 * y + 0.231 * z, -1.2684 * x + 2.6098 * y - 0.3413 * z, -0.0042 * x - 0.7034 * y + 1.7076 * z];
  if (rgb.some((v) => v < -0.03 || v > 1.03)) return null;
  return rgb.map((v) => Math.min(1, Math.max(0, v)) ** (1 / 2.2) * 255) as Rgb;
}

/** How strong a color can be on this console. */
const STRENGTHS = [0, 0.03, 0.065, 0.105, 0.15, 0.2, 0.26];

/**
 * For every color (5 bits a channel) the closest of the console's own, ready to write into picture data: 22 hues in
 * 12 steps of light and a few strengths. A picture uses some thirty of them.
 */
function palette() {
  if (nearest) return nearest;
  nearest = new Uint32Array(32768);
  for (let i = 0; i < 32768; i += 1) {
    const [l, a, b0] = perceived(((i >> 10) & 31) * 8.226, ((i >> 5) & 31) * 8.226, (i & 31) * 8.226);
    const step = Math.round(l * 13) / 13;
    const turn = ((Math.round((Math.atan2(b0, a) / (Math.PI * 2)) * 22 - 0.4) + 0.4) / 22) * Math.PI * 2;
    const far = Math.hypot(a, b0);
    let strength = STRENGTHS.reduce((best, s, n) => (Math.abs(s - far) < Math.abs(STRENGTHS[best] - far) ? n : best), 0);
    // The strongest this light allows.
    let color = seen(step, Math.cos(turn) * STRENGTHS[strength], Math.sin(turn) * STRENGTHS[strength]);
    while (!color && strength > 0) {
      strength -= 1;
      color = seen(step, Math.cos(turn) * STRENGTHS[strength], Math.sin(turn) * STRENGTHS[strength]);
    }
    const [r, g, b] = color ?? [255, 255, 255];
    nearest[i] = (255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
  }
  return nearest;
}

function snap(g: Ctx, w: number, h: number) {
  const image = g.getImageData(0, 0, w, h);
  const data = new Uint32Array(image.data.buffer);
  const table = palette();
  for (let i = 0; i < data.length; i += 1) {
    const v = data[i];
    data[i] = table[((v & 0xf8) << 7) | ((v >> 6) & 0x3e0) | ((v >> 19) & 31)];
  }
  g.putImageData(image, 0, 0);
}

// ---------------------------------------------------------------------------------------------
// The pen
// ---------------------------------------------------------------------------------------------

const sprites = pictureStore(3e6);
const screenOf = (w: number, h: number): [HTMLCanvasElement, Ctx] => {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [w, h];
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })!];
};

type Pixel = (x: number, y: number) => Rgb | null;
/** Sets a picture pixel by pixel. */
function plot(w: number, h: number, color: Pixel) {
  const [canvas, g] = blank(w, h);
  const image = g.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y += 1)
    for (let x = 0; x < canvas.width; x += 1) {
      const c = color(x, y);
      if (c) image.data.set([c[0], c[1], c[2], 255], (y * canvas.width + x) * 4);
    }
  g.putImageData(image, 0, 0);
  return canvas;
}

function pixelPen(c: Ctx): FlutterPen {
  const state: PenState = { behind: "#ffffff", part: "sky", pass: "all" };

  function fill(shape: Shape, rule?: CanvasFillRule) {
    if (state.pass === "edge") return;
    const color = readColor(c.fillStyle);
    const { box, path } = shape;
    // Broad faint light would only turn into noise here.
    if (color.alpha < 0.1) return;
    const m = c.getTransform();
    if (color.radial && color.alpha < 0.6 && state.part === "air" && box.x1 - box.x0 < 40) {
      // Pickups are solid buttons here, so the white sign on them reads on any sky.
      color.rgb = tune(color.rgb, 2.4, 0.62);
      color.css = css(color.rgb);
      color.alpha = 1;
    } else if (color.gradient && color.alpha < 0.6) {
      if (!color.radial || box.x1 - box.x0 < 90) return void c.fill(path, rule);
      return glow(box, color.gradient);
    }
    const xs: number[] = [];
    const ys: number[] = [];
    for (const [x, y] of [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]]) {
      xs.push(m.a * x + m.c * y);
      ys.push(m.b * x + m.d * y);
    }
    const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
    const w = Math.max(1, Math.ceil(Math.max(...xs) - x0 + 0.4));
    const h = Math.max(1, Math.ceil(Math.max(...ys) - y0 + 0.4));
    // Faint scenery needs some strength, or it falls onto the same color as the sky.
    const alpha = state.part === "sky" ? Math.max(0.42, color.alpha ** 0.6) : color.alpha;
    const turned = Math.abs(m.b) + Math.abs(m.c) > 1e-3;
    const key = `${shapeKey(shape)}${color.css}|${state.part}|${turned || Math.abs(m.a - 1 / PX) > 1e-3 ? [m.a, m.b, m.c, m.d].map((v) => Math.round(v * 60)) : ""}`;
    const sprite = sprites.get(key, () => {
      const [canvas, g] = screenOf(w, h);
      g.setTransform(m.a, m.b, m.c, m.d, -x0, -y0);
      g.fillStyle = "#000";
      g.fill(path, rule);
      const image = g.getImageData(0, 0, w, h);
      const { data } = image;
      const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] >= 110;
      const solid = Uint8Array.from({ length: w * h }, (_, i) => Number(inside(i % w, Math.floor(i / w))));
      const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && solid[y * w + x] === 1;
      // Crumbs under a pixel still show as one.
      if (!solid.includes(1)) solid[(h >> 1) * w + (w >> 1)] = 1;
      const [bright, dark] = [blend(color.rgb, [255, 250, 226], 0.32), blend(color.rgb, [30, 16, 74], 0.26)];
      const shaded = Math.min(w, h) >= 6 && state.part !== "ground" && !(state.part === "air" && box.x1 - box.x0 < 24);
      const deep = Math.max(2, Math.min(w, h) * 0.3);
      for (let i = 0; i < solid.length; i += 1) {
        const [x, y] = [i % w, Math.floor(i / w)];
        let tone = color.rgb;
        if (shaded) {
          // Light from the upper left; the shadow breaks up into a checker before it ends.
          const [right, below] = [!at(x + 1, y) || !at(x + 2, y + 1), !at(x, y + 1) || !at(x + 1, y + 2)];
          if (right || below) tone = dark;
          else if (!at(x, y - 1) || (!at(x - 1, y) && !at(x, y - 2))) tone = bright;
          else if (Math.min(w, h) > 12 && (!at(x + Math.round(deep), y) || !at(x, y + Math.round(deep))) && (x + y) % 2) tone = dark;
        }
        data.set([tone[0], tone[1], tone[2], solid[i] * 255], i * 4);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.putImageData(image, 0, 0);
      return canvas;
    });
    const was = c.globalAlpha;
    c.globalAlpha = was * alpha;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(sprite, Math.round(m.e + x0), Math.round(m.f + y0));
    c.setTransform(m);
    c.globalAlpha = was;
  }

  /** Halos and nebulae: three rings of light with dithered seams. */
  function glow(box: Shape["box"], name: string) {
    const [w, h] = [Math.ceil((box.x1 - box.x0) / PX), Math.ceil((box.y1 - box.y0) / PX)];
    const sprite = sprites.get(`glow|${name}|${w}x${h}`, () => {
      const [, g] = screenOf(w, h);
      g.setTransform(1 / PX, 0, 0, 1 / PX, -box.x0 / PX, -box.y0 / PX);
      g.fillStyle = c.fillStyle;
      g.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
      const image = g.getImageData(0, 0, w, h);
      const { data } = image;
      const steps = 3;
      let peak = 1;
      for (let i = 3; i < data.length; i += 4) peak = Math.max(peak, data[i]);
      for (let i = 3; i < data.length; i += 4) {
        const n = (i - 3) / 4;
        data[i] = (Math.floor((data[i] / peak) * steps + bayer(n % w, Math.floor(n / w)) * 0.98) / steps) * peak;
      }
      const [canvas, made] = blank(w, h);
      made.putImageData(image, 0, 0);
      return canvas;
    });
    const m = c.getTransform();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(sprite, Math.round(m.e + box.x0 * m.a), Math.round(m.f + box.y0 * m.d));
    c.setTransform(m);
  }

  function field(x: number, y: number, w: number, h: number) {
    const color = readColor(c.fillStyle);
    if (c.globalCompositeOperation === "source-over" && color.radial && color.alpha < 0.6) return glow({ x0: x, y0: y, x1: x + w, y1: y + h }, color.gradient);
    if (c.globalCompositeOperation !== "source-over" || color.alpha < 0.6 || !color.gradient) return c.fillRect(x, y, w, h);
    const sky = sprites.get(`sky|${color.gradient}|${h}`, () => {
      const tone = sampled(c, h);
      const bands = 9;
      return plot(W, h / PX, (px, py) => {
        // Even bands of one color, with a dithered seam between them.
        const at = Math.min(0.999, py / (GROUND / PX)) * (bands - 1);
        const part = Math.min(1, Math.max(0, (at % 1) * 2.2 - 0.6));
        return tone(((Math.floor(at) + (part > bayer(px, py) ? 1 : 0)) / (bands - 1)) * GROUND);
      });
    });
    const m = c.getTransform();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(sky, Math.round(m.e), Math.round(m.f));
    c.setTransform(m);
  }

  const panorama: Panorama = (name, shift, top, bottom, height) => {
    const color = readColor(c.fillStyle);
    const body = blend(toRgb(state.behind), color.rgb, color.alpha);
    const span = 384;
    const ridge = sprites.get(`ridge|${name}|${css(body)}`, () => {
      const [bright, dark] = [blend(body, [255, 246, 214], 0.3), blend(body, [30, 16, 74], 0.24)];
      return plot(span, (bottom - top) / PX, (x, y) => {
        const edge = Math.round((height((Math.floor(x / 2) * 2 + 0.5) * PX) - top) / PX);
        if (y < edge) return null;
        if (y === edge) return bright;
        const deep = (y - edge - 6) / 22;
        return deep > bayer(x, y) ? dark : body;
      });
    });
    const m = c.getTransform();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const x = -Math.round(shift / PX) % span;
    for (const at of [x, x + span]) if (at < W && at > -span) c.drawImage(ridge, at, Math.round(m.f + top * m.d));
    c.setTransform(m);
  };

  return recordingPen(
    c,
    state,
    {
      fill,
      field,
      panorama,
      stroke(shape) {
        const color = readColor(c.strokeStyle);
        const width = c.lineWidth;
        // At this size an outline would swallow the shape; the flyer gets one round the whole of it instead.
        if (state.pass === "edge" || color.alpha < 0.12 || (shape.closed && width < 3 && color.alpha > 0.5 && state.part === "flyer")) return;
        // Pickups: their signs stay clean white.
        if (shape.closed && width < 1.5 && state.part === "air") return;
        c.lineWidth = Math.max(state.part === "flyer" ? 1.8 : PX, width);
        c.lineCap = "butt";
        c.stroke(shape.path);
        c.lineWidth = width;
      },
    },
    true,
  );
}

// ---------------------------------------------------------------------------------------------
// Pillars, one pixel at a time
// ---------------------------------------------------------------------------------------------

const hex = (...colors: string[]) => colors.map((color) => toRgb(color));
const [PW, TIP_H] = [PIPE_W / PX, 7];
const jumble = (x: number, y: number) => rnd(x * 7.13 + y * 57.7);

/**
 * Each skin: colors from dark to light, and which one a pixel gets. `x` runs over the 28 columns, `y` counts from the
 * point of the pillar, `s` is the plain round shading and `t` runs from 0 to 1 while the skin moves.
 */
type Skin = { ramp: Rgb[]; frames?: number; pixel: (x: number, y: number, s: number, t: number, up: boolean) => number };
/** Round shading of a column in four tones, with dithered seams. */
const round = (x: number, y: number) => {
  const l = x < 3 ? 1.4 : x < 5 ? 2.2 : x < 10 ? 3 : x < 13 ? 2.5 : x < 18 ? 2 : x < 22 ? 1.5 : x < 25 ? 1 : 0.4;
  return Math.floor(l + (x > 4 && x < 26 ? ((x + y) % 2) * 0.5 : 0.5));
};
const SKINS: Record<string, Skin> = {
  "": {
    ramp: hex("#1f6b3a", "#2f9440", "#55b83f", "#8fdc5c", "#d6f7a4"),
    // Long facets, folded over each other like cut crystal.
    pixel: (x, y) => {
      const fold = (y + (x < 14 ? x : 27 - x)) % 30;
      const face = x < 9 ? 2 : x < 18 ? 3 : 1;
      if (x === 9 || x === 18) return x === 9 ? 4 : 0;
      if (fold === 0) return Math.min(4, face + 1);
      return fold > 22 && (x + y) % 2 ? Math.max(0, face - 1) : face;
    },
  },
  bamboo: {
    ramp: hex("#2f5a18", "#4c8a2a", "#74b53f", "#a8dc6c", "#dff5a6"),
    pixel: (x, y, s) => {
      const node = (y + 8) % 24;
      if (node === 0) return 0;
      if (node === 1) return 4;
      if (node === 23 || node === 22) return Math.max(0, s - 1);
      return x === 6 ? 4 : s;
    },
  },
  "ink-bamboo": {
    ramp: hex("#24211f", "#5c6252", "#93a07a", "#c8c8a4", "#f6ecd2"),
    pixel: (x, y, s) => {
      const node = (y + 8) % 24;
      if (node === 0) return 0;
      if (node === 1) return 4;
      if (node === 23 || node === 22) return Math.max(0, s - 1);
      return x === 6 ? 4 : s;
    },
  },
  brick: {
    ramp: hex("#6a2a1a", "#9c4230", "#bf5b3f", "#d9805a", "#e8c9b0"),
    pixel: (x, y) => {
      const row = Math.floor(y / 6);
      const at = (x + (row % 2 ? 7 : 0)) % 14;
      if (y % 6 === 5 || at === 13) return 4;
      if (y % 6 === 0 && at < 12) return 3;
      if (y % 6 === 4 || at === 12) return 1;
      return jumble(Math.floor((x + (row % 2 ? 7 : 0)) / 14), row) > 0.62 ? 1 + (x % 2 ^ y % 2) : 2;
    },
  },
  "candy-cane": {
    ramp: hex("#8f1026", "#d5203a", "#ff5a64", "#d9cfe0", "#ffffff"),
    pixel: (x, y, s) => {
      const stripe = (((y + x) % 24) + 24) % 24 < 11;
      return stripe ? (s < 1 ? 0 : s > 2 ? 2 : 1) : s < 2 ? 3 : 4;
    },
  },
  temple: {
    ramp: hex("#6e5428", "#9c7e44", "#c8a868", "#ead6a0", "#fff2c8"),
    pixel: (x, y) => {
      if (y >= 8 && y < 13) return y === 8 ? 4 : y === 12 ? 0 : 3;
      if (y === 13) return 1;
      const flute = (x + 1) % 6;
      return flute === 0 ? 0 : flute === 1 ? 1 : flute === 3 ? (x < 16 ? 4 : 3) : x < 18 ? 3 : 2;
    },
  },
  ice: {
    ramp: hex("#3f86c4", "#78bdea", "#a9ddf8", "#d6f3ff", "#ffffff"),
    frames: 16,
    pixel: (x, y, s, t) => {
      const crack = (y * 1 + (x < 12 ? x : 24 - x)) % 41;
      if (crack === 0 && x > 2 && x < 24) return 4;
      if (crack === 1 && x > 2 && x < 24) return 0;
      const glint = (((y + (x >> 1)) - t * 96) % 96 + 96) % 96;
      return glint < 5 ? 4 : Math.min(3, s + 1 - (x > 23 ? 1 : 0));
    },
  },
  magma: {
    ramp: hex("#1d1318", "#38262a", "#573a38", "#ff6a1a", "#ffd25a"),
    frames: 6,
    pixel: (x, y, s, t) => {
      const seam = (y + [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0, -1, -2, -3, -2, -1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 1, 0, 0][x]) % 23;
      const hot = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
      if (seam === 4) return x > 1 && x < 26 ? 4 : 3;
      if (seam === 5 || (seam === 3 && (x + (hot > 0.5 ? 0 : 1)) % 2)) return 3;
      if (hot > 0.7 && (seam === 6 || seam === 2) && x % 2) return 3;
      return jumble(x >> 1, y >> 1) > 0.8 ? Math.min(2, s) : Math.min(1, s >> 1);
    },
  },
  neon: {
    ramp: hex("#130e28", "#2a1650", "#c22aa4", "#ff8ae6", "#58f0ff"),
    frames: 4,
    pixel: (x, y, _, t) => {
      const edge = Math.min(x, 27 - x, y - (x < 14 ? 6 - (x >> 1) : (x - 14) >> 1));
      if (edge === 1) return 3;
      if (edge === 2) return 2;
      if (edge === 3 || (edge === 4 && t < 0.5)) return (x + y) % 2 ? 2 : 1;
      if ((x === 13 || x === 14) && y > 9) return 4;
      return (x === 12 || x === 15) && y > 9 && y % 2 ? 1 : 0;
    },
  },
  birch: {
    ramp: hex("#2f2c27", "#8d8678", "#c9c2b2", "#ece7da", "#ffffff"),
    pixel: (x, y, s) => {
      const row = Math.floor(y / 8);
      const start = 2 + Math.floor(jumble(row, 3) * 15);
      const wide = 4 + Math.floor(jumble(row, 9) * 7);
      if (y % 8 === 3 && x >= start && x < start + wide) return 0;
      if (y % 8 === 4 && x > start && x < start + wide - 2) return jumble(row, 1) > 0.55 ? 0 : 1;
      return s < 1 ? 1 : s === 1 ? 2 : s === 3 ? 4 : 3;
    },
  },
  coral: {
    ramp: hex("#9a2a44", "#d84a68", "#f47a8c", "#ffb0a4", "#fff0e6"),
    frames: 8,
    pixel: (x, y, s, t) => {
      const row = Math.floor(y / 6);
      const [px, py] = [(x + (row % 2 ? 0 : 3)) % 6, y % 6];
      const open = Math.sin(t * Math.PI * 2 + row * 0.9 + Math.floor((x + 3) / 6)) > -0.2;
      if (px === 2 && py === 2) return 0;
      if ((px === 2 && (py === 1 || py === 3)) || (py === 2 && (px === 1 || px === 3))) return open ? 4 : 1;
      if (open && Math.abs(px - 2) === 1 && Math.abs(py - 2) === 1) return 1;
      return s < 1 ? 1 : s > 2 ? 3 : 2;
    },
  },
  clockwork: {
    ramp: hex("#4a360e", "#86662a", "#b98f3e", "#e2be64", "#fff0b0"),
    frames: 8,
    pixel: (x, y, s, t) => {
      const band = (y + 4) % 26;
      if (band < 3) return band === 1 && x % 5 === 2 ? 4 : band === 2 ? 0 : 2;
      const row = Math.floor((y + 4) / 26);
      const [gx, gy] = [x - (row % 2 ? 9 : 18), band - 14];
      const far = Math.hypot(gx, gy);
      const turn = ((Math.atan2(gy, gx) / (Math.PI * 2)) * 8 + t * (row % 2 ? 1 : -1) + 16) % 1;
      if (far < 2) return 0;
      if (far < 6.3 || (far < 8.2 && turn < 0.5)) return far > 3 && far < 5 && turn > 0.5 ? 1 : gy + gx < -2 ? 4 : 3;
      return far < 9.4 ? 0 : Math.max(0, s - 1);
    },
  },
  "lantern-flower": {
    ramp: hex("#14503f", "#2f8a62", "#f0793c", "#ffb95e", "#fff0b0"),
    // A lit bud with ribs, held by five sepals, on a stem with a vine round it.
    pixel: (x, y, s) => {
      const off = Math.abs(x - 13.5);
      const cup = 40 + Math.round(Math.abs(((x + 1.5) % 7) - 3.5) * 2.4);
      if (y < cup) return Math.abs(off - 4.5) < 0.6 || Math.abs(off - 9.5) < 0.6 ? 2 : off < 1 ? 4 : off < 4 && y > 22 && (x + y) % 2 ? 4 : off < 9 ? 3 : 2;
      if (y < cup + 2) return 0;
      const vine = (y + x) % 34;
      if (vine < 2) return 0;
      if (vine < 5) return 1;
      return s > 2 && x % 5 ? 1 : x % 5 === 0 ? 0 : s > 0 ? 1 : 0;
    },
  },
  "iron-gate": {
    ramp: hex("#1d1730", "#4a4268", "#8b82ad", "#ff9438", "#ffe9a6"),
    // Pointed niches with a candle each, between courses of dark stone.
    pixel: (x, y, s) => {
      const row = (y + 14) % 46;
      const off = Math.abs(x - 13.5);
      const arch = row > 6 + off * off * 0.12 && row < 34 && off < 9;
      if (arch) {
        if (row < 8.4 + off * off * 0.12 || off > 7.6 || row === 33) return 0;
        if (off < 2 && row > 22) return 4;
        if (off < 1 && row > 15) return 4;
        return Math.hypot(x - 13.5, row - 18) < 8 || (x + y) % 2 ? 3 : 0;
      }
      if (row === 0 || row === 39) return 0;
      if (row === 1 || row === 40) return 2;
      return x < 5 ? 2 : s > 0 || (x + y) % 2 ? 1 : 0;
    },
  },
  shrine: {
    ramp: hex("#2a1822", "#a8231f", "#e5402d", "#ff8a5e", "#fff0cf"),
    // Red lacquer with a black cap, gold bands, and a rope with folded paper.
    pixel: (x, y, s) => {
      const row = (y + 4) % 62;
      if (y < 24) return y > 20 ? 4 : 0;
      if (row < 5) return row === 0 || row === 4 ? 0 : (x + row * 2) % 6 < 3 ? 4 : 3;
      if (row < 21 && (x % 13) - 4 >= 0 && (x % 13) - 4 < 5 && Math.abs((x % 13) - 6 + (row % 8 < 4 ? 1 : -1)) < 2) return 4;
      return x === 6 ? 3 : s > 1 ? 2 : s > 0 ? ((x + y) % 2 ? 2 : 1) : 1;
    },
  },
};

/** The standard crystals in the later places. */
const CRYSTALS = [
  SKINS[""].ramp,
  hex("#6b2348", "#c4483f", "#f07a3e", "#ffab4a", "#fff3c4"),
  hex("#122f6e", "#2468b8", "#3a9be0", "#5fd6ff", "#e2fbff"),
  hex("#2b3e54", "#5f7a94", "#92abc0", "#c9d9e6", "#ffffff"),
  hex("#33156e", "#7336c4", "#a45fe6", "#d58aff", "#ffe8ff"),
];

const LENGTH = 184;
function pillarSprite(kind: string, up: boolean, frame: number, place = 0) {
  const skin = SKINS[kind] ?? SKINS[""];
  const ramp = kind || !place ? skin.ramp : CRYSTALS[place];
  return sprites.get(`pillar|${kind || place}|${up}|${frame}`, () =>
    plot(PW, LENGTH, (x, row) => {
      const y = up ? row : LENGTH - 1 - row;
      const start = TIP_H - 1 - (x < 14 ? x >> 1 : (27 - x) >> 1);
      if (y < start) return null;
      // One dark line all the way round, with light just inside it on the upper left.
      if (x === 0 || x === PW - 1 || y <= start) return OUTLINE;
      const n = skin.pixel(x, y, round(x, y), frame / (skin.frames ?? 1), up);
      return ramp[Math.min(4, Math.max(0, n + (x === 1 && kind !== "neon" && n < 4 ? 1 : 0)))];
    }),
  );
}

const PERIODS: Record<string, number> = { ice: 6400, magma: 1885, neon: 1382, coral: 3141, clockwork: 2800 };

export function pixelPillars(c: Ctx, theme: FlutterTheme, gapY: number, gap: number, now: number, animate: boolean, place = 0) {
  const kind = SKINS[theme.obstacle] ? theme.obstacle : "";
  const { frames = 1 } = SKINS[kind];
  const frame = animate && frames > 1 ? Math.floor((now / PERIODS[kind]) * frames) % frames : 0;
  const m = c.getTransform();
  c.setTransform(1, 0, 0, 1, 0, 0);
  const x = Math.round(m.e);
  c.drawImage(pillarSprite(kind, false, frame, place), x, Math.round(m.f + (gapY - gap / 2) / PX) - LENGTH);
  c.drawImage(pillarSprite(kind, true, frame, place), x, Math.round(m.f + (gapY + gap / 2) / PX));
  c.setTransform(m);
}

/** Draws every picture of the pillars once, so none is made during a flight. */
export function warmPixels(theme: FlutterTheme) {
  palette();
  const kind = SKINS[theme.obstacle] ? theme.obstacle : "";
  for (let i = 0; i < (SKINS[kind].frames ?? 1); i += 1) for (const up of [true, false]) pillarSprite(kind, up, i);
  if (!kind) for (const place of [1, 2, 3, 4]) for (const up of [true, false]) pillarSprite("", up, 0, place);
}

// ---------------------------------------------------------------------------------------------
// Ground, flyer and the screen
// ---------------------------------------------------------------------------------------------

export function pixelGround(c: Ctx, offset: number, colors: { body: Rgb; top: Rgb; stripe: Rgb }) {
  const { body, top, stripe } = colors;
  const ground = sprites.get(`ground|${css(body)}${css(top)}`, () => {
    const mark = blend(body, stripe, 0.22);
    const deep = tune(body, 1.05, 0.76);
    return plot(16, (HEIGHT - GROUND) / PX, (x, y) => {
      if (y === 0) return OUTLINE;
      if (y < 3) return y === 1 ? blend(top, [255, 255, 255], 0.4) : top;
      // A ragged edge of turf, then slanting blocks, then dithered depth.
      if (y < 4 + [2, 1, 0, 1, 2, 2, 1, 0, 0, 1, 2, 1, 0, 1, 1, 2][x]) return top;
      if (y < 6 + [1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1][x]) return deep;
      if ((y - 14) / 16 > bayer(x, y)) return deep;
      return (x + (y >> 1)) % 16 < 7 ? mark : body;
    });
  });
  const m = c.getTransform();
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (let x = -(Math.round(offset / PX) % 16); x < W; x += 16) c.drawImage(ground, x, Math.round(m.f) + GROUND / PX);
  c.setTransform(m);
}

let flyerPen: FlutterPen | null = null;
const flyerShots = pictureStore(4e5);
const FLYER = 64;

/** The flyer as one sprite in the pose it has right now, with a dark line round it. */
export function pixelFlyer(c: Ctx, name: string, draw: (c: Ctx) => void) {
  const m = c.getTransform();
  const size = Math.hypot(m.a, m.b);
  // Poses in steps of 11 degrees, as an animator would have drawn them.
  const step = Math.round(Math.atan2(m.b, m.a) / (Math.PI / 16));
  const scale = Math.max(0.6, Math.round(size * PX * 8) / 8);
  const shot = flyerShots.get(`${name}|${step}|${scale}`, () => {
    if (!flyerPen) flyerPen = pixelPen(screenOf(FLYER, FLYER)[1]);
    const pen = flyerPen;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, FLYER, FLYER);
    pen.translate(FLYER / 2, FLYER / 2);
    pen.rotate((step * Math.PI) / 16);
    pen.scale((scale * 1.08) / PX, (scale * 1.08) / PX);
    pen.part = "flyer";
    draw(pen);
    const image = pen.getImageData(0, 0, FLYER, FLYER);
    const from = image.data;
    const [canvas, g] = blank(FLYER, FLYER);
    const out = g.createImageData(FLYER, FLYER);
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < FLYER && y < FLYER && from[(y * FLYER + x) * 4 + 3] > 120;
    for (let y = 0; y < FLYER; y += 1)
      for (let x = 0; x < FLYER; x += 1) {
        const i = (y * FLYER + x) * 4;
        if (at(x, y)) out.data.set([from[i], from[i + 1], from[i + 2], 255], i);
        else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) out.data.set([...OUTLINE, 255], i);
      }
    g.putImageData(out, 0, 0);
    return canvas;
  });
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(shot, Math.round(m.e) - FLYER / 2, Math.round(m.f) - FLYER / 2);
  c.setTransform(m);
}

let screen: [HTMLCanvasElement, Ctx, FlutterPen] | null = null;

/** The small screen everything is drawn on. */
export function pixelScreen() {
  if (!screen) {
    const [canvas, g] = screenOf(W, H);
    screen = [canvas, g, pixelPen(g)];
  }
  const [, g, pen] = screen;
  g.setTransform(1 / PX, 0, 0, 1 / PX, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  return pen;
}

/** Enforces the palette and enlarges the small screen onto the real one, with hard edges. */
export function showPixels(c: Ctx) {
  if (!screen) return;
  snap(screen[1], W, H);
  c.save();
  c.imageSmoothingEnabled = false;
  c.drawImage(screen[0], 0, 0, WIDTH, HEIGHT);
  c.restore();
}
