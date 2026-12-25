import { toRgb } from "./engine";

/**
 * The base of Flutter's drawing pens. A pen stands in for the canvas context, so the normal drawing code runs through
 * it unchanged and every equipped cosmetic keeps its shapes and colors. This file notes down what is drawn; each art
 * style (flutter-glass.ts, flutter-woodblock.ts, flutter-pop.ts, flutter-pixel.ts) decides how a shape or line looks.
 */

export type Ctx = CanvasRenderingContext2D;
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Rgb = [number, number, number];

/** What is being drawn: it decides how strong the outlines are, so pillars and flyer always stand out from the sky. */
export type Part = "sky" | "pillar" | "ground" | "air" | "flyer";

export type PenState = {
  /** What lies behind see-through colors of the scenery, which are mixed with it. */
  behind: string;
  part: Part;
  /** Lines that belong together are drawn in two goes: first only their dark edge, then only their color. */
  pass: "all" | "edge" | "color";
};

export type Shape = { path: Path2D; box: Box; numbers: number[]; closed: boolean };
/** A canvas color taken apart; a gradient counts as its middle color. */
export type Color = { rgb: Rgb; alpha: number; css: string; gradient: string; radial: boolean };

export type Panorama = (name: string, shift: number, top: number, bottom: number, height: (x: number) => number) => void;
export type FlutterPen = Ctx & PenState & { cut: boolean; panorama: Panorama; fork?: (g: Ctx) => Ctx };

/** The canvas behind a pen that would turn soft light into a solid piece (clay). */
export const canvasBehind = new WeakMap<Ctx, Ctx>();
export const bare = (c: Ctx) => canvasBehind.get(c) ?? c;

export const TAU = Math.PI * 2;
export const rnd = (seed: number) => {
  const v = Math.sin(seed * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
};
/** A repeatable row of random numbers. */
export const dice = (seed: number) => {
  let n = seed * 97;
  return (a = 0, b = 1) => a + rnd((n += 1)) * (b - a);
};
export const css = ([r, g, b]: Rgb, alpha = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const light = ([r, g, b]: Rgb) => (r * 0.3 + g * 0.59 + b * 0.11) / 255;

/** Changes saturation (1 keeps it) and then lightness, keeping the hue. */
export function tune(color: Rgb, saturation: number, brightness = 1): Rgb {
  const grey = (color[0] + color[1] + color[2]) / 3;
  return color.map((v) => Math.min(255, Math.max(0, (grey + (v - grey) * saturation) * brightness))) as Rgb;
}

export function blank(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return [canvas, canvas.getContext("2d")!];
}

/** Pictures by name, longest unused out first. `budget` counts pixels, since a ridge weighs as much as a thousand flakes. */
export function pictureStore(budget = 34e6) {
  const kept = new Map<string, HTMLCanvasElement>();
  let pixels = 0;
  return {
    has: (key: string) => kept.has(key),
    get(key: string, paint: () => HTMLCanvasElement) {
      let canvas = kept.get(key);
      if (canvas) kept.delete(key);
      else {
        canvas = paint();
        pixels += canvas.width * canvas.height;
        for (const [old, dropped] of kept) {
          if (pixels < budget && kept.size < 900) break;
          kept.delete(old);
          pixels -= dropped.width * dropped.height;
        }
      }
      kept.set(key, canvas);
      return canvas;
    },
  };
}

const gradients = new WeakMap<CanvasGradient, { radial: boolean; place: number[]; stops: [number, string][] }>();

function noted(gradient: CanvasGradient, radial: boolean, place: number[]) {
  const note = { radial, place, stops: [] as [number, string][] };
  gradients.set(gradient, note);
  const add = gradient.addColorStop.bind(gradient);
  gradient.addColorStop = (at, color) => {
    note.stops.push([at, color]);
    add(at, color);
  };
  return gradient;
}

function parse(color: string): [Rgb, number] {
  if (color[0] === "#") return [toRgb(color), 1];
  const [r = 128, g = 128, b = 128, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
  return [[r, g, b], a];
}

export function readColor(style: string | CanvasGradient | CanvasPattern): Color {
  if (typeof style === "string") {
    const [rgb, alpha] = parse(style);
    return { rgb, alpha, css: css(rgb), gradient: "", radial: false };
  }
  const note = style instanceof CanvasGradient ? gradients.get(style) : undefined;
  if (!note?.stops.length) return { rgb: [128, 128, 128], alpha: 1, css: "#808080", gradient: "", radial: false };
  const stops = note.stops.map((stop) => parse(stop[1]));
  const middle = stops[stops.length >> 1];
  // Halfway between the first color and the middle one: the middle alone is often just the shine.
  const rgb = blend(stops[0][0], middle[0], 0.5);
  const alpha = stops.length === 2 ? (stops[0][1] + middle[1]) / 2 : middle[1];
  return { rgb, alpha, css: css(rgb), gradient: `${note.place.map((v) => Math.round(v * 2))};${note.stops}`, radial: note.radial };
}

/** The name of a shape, measured from where it starts, so one that only scrolls is painted once. */
export function shapeKey({ numbers, box }: Shape) {
  const fine = Math.max(box.x1 - box.x0, box.y1 - box.y0) < 26 ? 2 : 4;
  let key = "";
  for (const v of numbers) key += `${Math.round(v * fine + 0.01)},`;
  return key;
}

/** Colors from top to bottom of an upright gradient. */
export function sampled(c: Ctx, h: number) {
  const [, g] = blank(1, h);
  g.fillStyle = c.fillStyle;
  g.fillRect(0, 0, 1, h);
  const { data } = g.getImageData(0, 0, 1, h);
  return (y: number): Rgb => {
    const i = Math.min(h - 1, Math.max(0, Math.round(y))) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
}

export type Handlers = {
  fill: (shape: Shape, rule?: CanvasFillRule) => void;
  stroke: (shape: Shape) => void;
  /** A fill over the whole field: the sky, or see-through light. */
  field: (x: number, y: number, w: number, h: number) => void;
  panorama: Panorama;
  fork?: (g: Ctx) => Ctx;
};

const PATH_CALLS = ["moveTo", "lineTo", "arc", "arcTo", "ellipse", "rect", "roundRect", "quadraticCurveTo", "bezierCurveTo", "closePath"] as const;

/** Notes every path and hands finished shapes and lines to `on`; everything else goes straight to the canvas. */
export function recordingPen(c: Ctx, state: PenState, on: Handlers, ignoresLight = false): FlutterPen {
  const fresh = (): Shape => ({ path: new Path2D(), box: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, numbers: [], closed: false });
  let shape = fresh();
  let startX = 0;
  let startY = 0;
  const reach = (x: number, y: number, rx = 0, ry = rx) => {
    const { box } = shape;
    box.x0 = Math.min(box.x0, x - rx);
    box.y0 = Math.min(box.y0, y - ry);
    box.x1 = Math.max(box.x1, x + rx);
    box.y1 = Math.max(box.y1, y + ry);
  };
  const calls: Record<string, unknown> = {
    cut: true,
    beginPath: () => (shape = fresh()),
    fill: (a?: Path2D | CanvasFillRule, b?: CanvasFillRule) => (a instanceof Path2D ? c.fill(a, b) : shape.numbers.length && on.fill(shape, a)),
    stroke: (a?: Path2D) => (a ? c.stroke(a) : shape.numbers.length && on.stroke(shape)),
    clip: (a?: Path2D | CanvasFillRule, b?: CanvasFillRule) => (a instanceof Path2D ? c.clip(a, b) : c.clip(shape.path, a)),
    fillRect(x: number, y: number, w: number, h: number) {
      if (w >= 400 && h >= 400) return on.field(x, y, w, h);
      const path = new Path2D();
      path.rect(x, y, w, h);
      on.fill({ path, box: { x0: Math.min(x, x + w), y0: Math.min(y, y + h), x1: Math.max(x, x + w), y1: Math.max(y, y + h) }, numbers: [w, h], closed: true });
    },
    panorama: on.panorama,
    fork: on.fork,
    createLinearGradient: (...a: [number, number, number, number]) => noted(c.createLinearGradient(...a), false, a),
    createRadialGradient: (...a: [number, number, number, number, number, number]) => noted(c.createRadialGradient(...a), true, a),
  };
  PATH_CALLS.forEach((name, id) => {
    calls[name] = (...a: number[]) => {
      (shape.path[name] as (...args: number[]) => void)(...a);
      const { numbers } = shape;
      if (!numbers.length) [startX, startY] = [a[0] ?? 0, a[1] ?? 0];
      numbers.push(id);
      const places = name === "arc" || name === "ellipse" || name === "rect" || name === "roundRect" ? 2 : a.length;
      for (let i = 0; i < a.length; i += 1) numbers.push(i < places ? a[i] - (i % 2 ? startY : startX) : Number(a[i]));
      if (name === "closePath") shape.closed = true;
      else if (name === "arc") {
        reach(a[0], a[1], a[2]);
        shape.closed ||= Math.abs(a[4] - a[3]) > 6.2;
      } else if (name === "ellipse") {
        reach(a[0], a[1], Math.max(a[2], a[3] * Math.abs(Math.sin(a[4]))), Math.max(a[3], a[2] * Math.abs(Math.sin(a[4]))));
        shape.closed ||= Math.abs(a[6] - a[5]) > 6.2;
      } else if (name === "rect" || name === "roundRect") {
        reach(a[0], a[1]);
        reach(a[0] + a[2], a[1] + a[3]);
        shape.closed = true;
      } else for (let i = 0; i + 1 < a.length; i += 2) reach(a[i], a[i + 1]);
    };
  });
  const bound = new Map<string, unknown>();
  return new Proxy(c, {
    get(_, name: string) {
      if (name in calls) return calls[name];
      if (name in state) return state[name as keyof PenState];
      const value = c[name as keyof Ctx] as unknown;
      if (typeof value !== "function") return value;
      if (!bound.has(name)) bound.set(name, value.bind(c));
      return bound.get(name);
    },
    set(_, name: string, value) {
      if (name in state) (state as Record<string, unknown>)[name] = value;
      // Ink and pixels cannot add light to each other.
      else if (!(ignoresLight && name === "globalCompositeOperation" && value === "lighter")) (c as unknown as Record<string, unknown>)[name] = value;
      return true;
    },
  }) as FlutterPen;
}

/** The tube round the neon pillars, so it still glows under a heavy outline. Call it inside the pillar's outline. */
export function neonTubes(g: Ctx, path: () => void, pink: string) {
  g.save();
  g.strokeStyle = pink;
  g.lineWidth = 15;
  path();
  g.stroke();
  g.strokeStyle = "rgba(255, 236, 252, 0.95)";
  g.lineWidth = 8.5;
  g.stroke();
  g.strokeStyle = pink;
  g.lineWidth = 6.5;
  g.stroke();
  g.restore();
}

/** One shape to paint on a canvas of its own. */
export type Piece = { path: Path2D; box: Box; size: number; span: number; color: Rgb; part: Part; behind: Rgb; rule?: CanvasFillRule; seed: number };
export type Line = { path: Path2D; width: number; color: Rgb; alpha: number; closed: boolean; part: Part; behind: Rgb };

/** How a technique paints. Everything but `line` and `tiny` is painted once and then only copied. */
export type Technique = {
  name: string;
  /** Room around a shape for its outline. */
  pad: number;
  /** Shapes up to this size are painted directly with `tiny`. */
  small: number;
  /** No smooth shading: see-through shine on the pillars is left out, and light is not added up. */
  flat: boolean;
  piece: (g: Ctx, piece: Piece) => void;
  tiny: (c: Ctx, path: Path2D, color: Rgb, span: number, part: Part) => void;
  line: (c: Ctx, line: Line, pass: PenState["pass"]) => void;
  sky: (g: Ctx, tone: (y: number) => Rgb, w: number, h: number) => void;
  /** A soft glow (`source` holds it, in picture pixels) in this technique; left out, it stays a soft glow. */
  glow?: (g: Ctx, source: HTMLCanvasElement, w: number, h: number) => void;
  /** Finishes one pillar half: glass cuts, wood grain, and the strong edge the player steers by. */
  pillar: (g: Ctx, up: boolean, h: number, path: () => void, skin: string) => void;
  /** One stretch of ground, `w` wide, that has to fit onto itself. */
  ground: (g: Ctx, w: number, h: number, colors: { body: Rgb; top: Rgb; stripe: Rgb }) => void;
  /** The outline round the whole flyer: `stamp` puts its silhouette down, moved a little. */
  contour: { color: string; steps: [number, number][] };
};

export const pictures = pictureStore();
const pens = new WeakMap<Ctx, Map<string, FlutterPen>>();

/** The pen for a technique on a canvas; the same one each time. */
export function techniquePen(c: Ctx, t: Technique): FlutterPen {
  let own = pens.get(c);
  if (!own) pens.set(c, (own = new Map()));
  let pen = own.get(t.name);
  if (!pen) own.set(t.name, (pen = makePen(c, t)));
  return pen;
}

function makePen(c: Ctx, t: Technique): FlutterPen {
  const state: PenState = { behind: "#ffffff", part: "sky", pass: "all" };
  let last = "";
  const scaleOf = () => {
    const m = c.getTransform();
    return Math.min(3, Math.round(Math.hypot(m.a, m.b) * 100) / 100);
  };
  const place = (canvas: HTMLCanvasElement, x: number, y: number, k: number) => {
    const m = c.getTransform();
    if (m.b || m.c || Math.abs(m.a - k) > 0.01 || Math.abs(m.d - k) > 0.01) return c.drawImage(canvas, x, y, canvas.width / k, canvas.height / k);
    // Whole screen pixels: a plain copy, sharp and quick.
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(canvas, Math.round(m.e + x * m.a), Math.round(m.f + y * m.d));
    c.setTransform(m);
  };

  function fill(shape: Shape, rule?: CanvasFillRule) {
    if (state.pass === "edge") return;
    const color = readColor(c.fillStyle);
    const { box, path } = shape;
    const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
    const [size, span] = [Math.min(w, h), Math.max(w, h)];
    last = "";
    if (color.gradient && color.alpha < 0.6) return shine(shape, color, rule);
    // Printed puffs and flakes are solid little shapes; in glass they stay a breath of light.
    const solid = t.flat && state.part === "air" && color.alpha >= 0.3;
    if (solid) color.alpha = Math.min(1, color.alpha * 1.7);
    else if (color.alpha < 0.6 && (state.part !== "sky" || color.alpha < 0.1 || size < 30)) {
      if (!t.flat || state.part !== "pillar") c.fill(path, rule);
      return;
    }
    if (span <= t.small) {
      c.save();
      c.globalAlpha *= color.alpha;
      t.tiny(c, path, color.rgb, span, state.part);
      c.restore();
      return;
    }
    const behind = toRgb(state.behind);
    const k = scaleOf();
    const own = shapeKey(shape);
    // Scenery is solid; what flies fades out as the game asks.
    const fades = state.part === "air" || state.part === "flyer";
    const rgb = fades ? color.rgb : blend(behind, color.rgb, color.alpha);
    const key = `${t.name}|${own}${css(rgb)}|${state.part}|${k}`;
    last = color.alpha > 0.7 ? own : "";
    const canvas = pictures.get(key, () => {
      const [made, g] = blank((w + t.pad * 2) * k, (h + t.pad * 2) * k);
      g.setTransform(k, 0, 0, k, (t.pad - box.x0) * k, (t.pad - box.y0) * k);
      g.lineJoin = "round";
      g.lineCap = "round";
      t.piece(g, { path, box, size, span, color: rgb, part: state.part, behind, rule, seed: Math.round(w * 3 + h * 7) });
      return made;
    });
    const alpha = c.globalAlpha;
    if (fades) c.globalAlpha = alpha * color.alpha;
    place(canvas, box.x0 - t.pad, box.y0 - t.pad, k);
    c.globalAlpha = alpha;
  }

  /** See-through gradients: halos, nebulae and bubbles. */
  function shine(shape: Shape, color: Color, rule?: CanvasFillRule) {
    const { box, path } = shape;
    const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
    if (state.part === "pillar" && t.flat) return;
    if (!t.glow || !color.radial || w < 90) return c.fill(path, rule);
    const k = scaleOf();
    const canvas = pictures.get(`${t.name}|glow|${color.gradient}|${Math.round(w)}|${k}`, () => {
      const [source, s] = blank(w * k, h * k);
      s.setTransform(k, 0, 0, k, -box.x0 * k, -box.y0 * k);
      s.fillStyle = c.fillStyle;
      s.fillRect(box.x0, box.y0, w, h);
      const [made, g] = blank(w * k, h * k);
      g.scale(k, k);
      t.glow?.(g, source, w, h);
      return made;
    });
    place(canvas, box.x0, box.y0, k);
  }

  function field(x: number, y: number, w: number, h: number) {
    const color = readColor(c.fillStyle);
    const path = new Path2D();
    path.rect(x, y, w, h);
    // Light and tint of a stage lie over everything as they are.
    if (c.globalCompositeOperation !== "source-over" || !color.gradient) return c.fillRect(x, y, w, h);
    if (color.alpha < 0.6) return shine({ path, box: { x0: x, y0: y, x1: x + w, y1: y + h }, numbers: [w, h], closed: true }, color);
    const k = scaleOf();
    const canvas = pictures.get(`${t.name}|sky|${color.gradient}|${w}x${h}|${k}`, () => {
      const [made, g] = blank(w * k, h * k);
      g.scale(k, k);
      g.lineJoin = "round";
      g.lineCap = "round";
      t.sky(g, sampled(c, h), w, h);
      return made;
    });
    place(canvas, x, y, k);
  }

  const panorama: Panorama = (name, shift, top, bottom, height) => {
    const color = readColor(c.fillStyle);
    const behind = toRgb(state.behind);
    const rgb = blend(behind, color.rgb, color.alpha);
    const k = scaleOf();
    const [span, pad, h] = [480, t.pad, bottom - top];
    const first = Math.floor(shift / span);
    // Two screens' worth in four parts; each is painted once and used again every 960 units.
    for (const n of [first, first + 1]) {
      const part = ((n % 2) + 2) % 2;
      const canvas = pictures.get(`${t.name}|ridge|${name}|${css(rgb)}|${part}|${k}`, () => {
        const [made, g] = blank(span * k, (h + pad) * k);
        g.setTransform(k, 0, 0, k, -part * span * k, (pad - top) * k);
        g.lineJoin = "round";
        const path = new Path2D();
        path.moveTo(-60, bottom + 60);
        for (let x = -60; x <= span * 2 + 60; x += 6) path.lineTo(x, height(x));
        path.lineTo(span * 2 + 60, bottom + 60);
        path.closePath();
        t.piece(g, { path, box: { x0: 0, y0: top, x1: span * 2, y1: bottom }, size: h, span: span * 2, color: rgb, part: "sky", behind, seed: Math.round(top) });
        return made;
      });
      place(canvas, n * span - shift, top - pad, k);
    }
  };

  function stroke(shape: Shape) {
    const color = readColor(c.strokeStyle);
    const width = c.lineWidth;
    // Shapes already have their outline.
    if (shape.closed && width <= 3.2 && (state.part === "pillar" || (last && last === shapeKey(shape)))) return;
    c.save();
    t.line(c, { path: shape.path, width, color: color.rgb, alpha: color.alpha, closed: shape.closed, part: state.part, behind: toRgb(state.behind) }, state.pass);
    c.restore();
  }

  const fork = (g: Ctx) => {
    const pen = techniquePen(g, t);
    pen.behind = state.behind;
    pen.part = state.part;
    return pen;
  };
  return recordingPen(c, state, { fill, stroke, field, panorama, fork }, t.flat);
}
