import { mix } from "./engine";
import { canvasBehind } from "./flutter-pen";

/**
 * A drawing pen that models everything in clay. It stands in for the canvas context, so the normal drawing code of a
 * game runs unchanged and every equipped cosmetic keeps its shapes and colors: each filled shape becomes a soft lump
 * with its own shadow, light and thumb marks, and each line becomes a rolled string of clay.
 */

type Ctx = CanvasRenderingContext2D;
type Box = { x0: number; y0: number; x1: number; y1: number };

export type ClayPen = Ctx & {
  /** What lies behind see-through colors: clay is solid, so they are mixed with this instead. */
  behind: string;
  /** Shapes keep their exact outline, for pieces whose edge the player steers by. */
  exact: boolean;
  /** Draws a scrolling ridge (see hills): `height` gives its top edge for a place in the world. */
  panorama: (name: string, shift: number, top: number, bottom: number, height: (x: number) => number) => void;
  /** The same pen for another canvas. */
  fork: (g: Ctx) => Ctx;
};

const TAU = Math.PI * 2;
const rnd = (seed: number) => {
  const v = Math.sin(seed * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
};

const TILE = 220;
let marks: HTMLCanvasElement | null = null;

/** Lumps, dents and a few fingerprints, as light and dark on nothing. It repeats without a seam. */
function thumbMarks() {
  if (marks) return marks;
  marks = document.createElement("canvas");
  marks.width = marks.height = TILE * 2;
  const g = marks.getContext("2d");
  if (!g) return marks;
  g.scale(2, 2);
  const wrapped = (x: number, y: number, r: number, paint: (x: number, y: number) => void) => {
    for (const ox of [-TILE, 0, TILE]) for (const oy of [-TILE, 0, TILE]) if (x + ox > -r && x + ox < TILE + r && y + oy > -r && y + oy < TILE + r) paint(x + ox, y + oy);
  };
  for (let i = 0; i < 70; i += 1) {
    const r = 6 + rnd(i) * 15;
    const light = i % 2 === 0;
    wrapped(rnd(i + 100) * TILE, rnd(i + 200) * TILE, r, (x, y) => {
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, light ? "rgba(255, 255, 255, 0.06)" : "rgba(60, 25, 20, 0.022)");
      f.addColorStop(1, light ? "rgba(255, 255, 255, 0)" : "rgba(40, 20, 10, 0)");
      g.fillStyle = f;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
  // Fingerprints: nested arcs pressed in, dark on one side and light on the other.
  for (let i = 0; i < 2; i += 1) {
    const turn = rnd(i + 20) * TAU;
    wrapped(rnd(i + 40) * TILE, rnd(i + 60) * TILE, 34, (x, y) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.lineWidth = 1.1;
      for (let k = 1; k < 10; k += 1) {
        for (const [dy, color] of [[0, "rgba(40, 20, 10, 0.07)"], [1.2, "rgba(255, 255, 255, 0.09)"]] as const) {
          g.strokeStyle = color;
          g.beginPath();
          g.ellipse(0, dy, k * 2.5, k * 3.4, 0, Math.PI * (0.75 + rnd(k) * 0.2), Math.PI * (2.05 + rnd(k + 9) * 0.2));
          g.stroke();
        }
      }
      g.restore();
    });
  }
  // Small nicks from the modelling tool.
  for (let i = 0; i < 46; i += 1) {
    const [x, y, a, l] = [rnd(i + 300) * TILE, rnd(i + 400) * TILE, rnd(i + 500) * TAU, 2 + rnd(i + 600) * 5];
    for (const [d, color] of [[0, "rgba(40, 20, 10, 0.13)"], [0.8, "rgba(255, 255, 255, 0.16)"]] as const) {
      g.strokeStyle = color;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(x, y + d);
      g.lineTo(x + Math.cos(a) * l, y + d + Math.sin(a) * l);
      g.stroke();
    }
  }
  return marks;
}

/** Color and see-through amount of a canvas style; null for gradients and patterns. */
function readColor(style: string | CanvasGradient | CanvasPattern): [string, number] | null {
  if (typeof style !== "string") return null;
  const parts = style.startsWith("rgba") ? style.match(/[\d.]+/g) : null;
  return parts ? [`rgb(${parts[0]}, ${parts[1]}, ${parts[2]})`, Number(parts[3])] : [style, 1];
}

type Paintable = string | CanvasGradient | CanvasPattern;

/** Finished lumps, longest unused first. */
const lumps = new Map<string, HTMLCanvasElement>();

/** What each gradient looks like, since a canvas gradient cannot be read back. */
const gradients = new WeakMap<CanvasGradient, string>();

/** The same for patterns: each one gets a number. */
const patterns = new WeakMap<CanvasPattern, number>();
let patternCount = 0;

function placed(style: CanvasGradient | CanvasPattern, b: Box) {
  if (style instanceof CanvasPattern && !patterns.has(style)) patterns.set(style, (patternCount += 1));
  const name = style instanceof CanvasPattern ? `p${patterns.get(style)}` : (gradients.get(style) ?? "");
  return `${name}@${Math.round(b.x0 * 2)},${Math.round(b.y0 * 2)}`;
}

function named(gradient: CanvasGradient, place: number[]) {
  gradients.set(gradient, place.map((v) => Math.round(v * 2)).join());
  const add = gradient.addColorStop.bind(gradient);
  gradient.addColorStop = (at, color) => {
    gradients.set(gradient, `${gradients.get(gradient)};${at} ${color}`);
    add(at, color);
  };
  return gradient;
}

const PATH_CALLS = ["moveTo", "lineTo", "arc", "arcTo", "ellipse", "rect", "roundRect", "quadraticCurveTo", "bezierCurveTo", "closePath"] as const;

export function clayPen(c: Ctx): ClayPen {
  let path = new Path2D();
  let box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  let closed = false;
  let startX = 0;
  let startY = 0;
  let shape = "";
  const own = { behind: "#ffffff", exact: false };

  const reach = (x: number, y: number, rx = 0, ry = rx) => {
    box.x0 = Math.min(box.x0, x - rx);
    box.y0 = Math.min(box.y0, y - ry);
    box.x1 = Math.max(box.x1, x + rx);
    box.y1 = Math.max(box.y1, y + ry);
  };
  const begin = () => {
    path = new Path2D();
    box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    closed = false;
    shape = "";
  };

  /** Paints one lump on a canvas of its own: rounded body, soft inner light and shade, thumb marks, cast shadow. */
  function model(p: Path2D, b: Box, k: number, deep: number, pad: number, paint: Paintable, rule?: CanvasFillRule) {
    const [w, h] = [b.x1 - b.x0 + pad * 2, b.y1 - b.y0 + pad * 2];
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(w * k));
    canvas.height = Math.max(1, Math.ceil(h * k));
    const g = canvas.getContext("2d");
    if (!g) return canvas;
    const size = Math.min(b.x1 - b.x0, b.y1 - b.y0);
    g.setTransform(k, 0, 0, k, (pad - b.x0) * k, (pad - b.y0) * k);
    g.lineJoin = "round";
    g.fillStyle = paint;
    g.fill(p, rule);
    if (!own.exact) {
      // Corners round off, as they do under a thumb.
      g.strokeStyle = paint;
      g.lineWidth = deep;
      g.stroke(p);
    }
    g.globalCompositeOperation = "source-atop";
    const body = g.createLinearGradient(b.x0, b.y0, b.x0 + size * 0.5, b.y1);
    body.addColorStop(0, "rgba(255, 250, 240, 0.16)");
    body.addColorStop(0.55, "rgba(255, 250, 240, 0)");
    body.addColorStop(1, "rgba(52, 20, 22, 0.13)");
    g.fillStyle = body;
    g.fillRect(b.x0 - pad, b.y0 - pad, w, h);
    // The surroundings cast their shadow inward from far off the canvas, so only the soft blur lands on the lump.
    const far = 5000;
    const around = new Path2D();
    around.rect(b.x0 - pad * 6, b.y0 - pad * 6, w + pad * 10, h + pad * 10);
    around.addPath(p);
    const inward = (dx: number, dy: number, blur: number, color: string) => {
      g.save();
      g.shadowColor = color;
      g.shadowBlur = blur * k;
      g.shadowOffsetX = (far + dx) * k;
      g.shadowOffsetY = dy * k;
      g.translate(-far, 0);
      g.fillStyle = "#000";
      g.fill(around, "evenodd");
      g.restore();
    };
    if (own.exact) {
      // Pieces to steer by: rolled round from side to side, with a crisp dark rim that marks the edge.
      const round = g.createLinearGradient(b.x0, 0, b.x1, 0);
      for (const [at, tone] of [[0, "rgba(58, 18, 28, 0.12)"], [0.14, "rgba(255, 252, 244, 0.06)"], [0.3, "rgba(255, 252, 244, 0.3)"], [0.52, "rgba(255, 252, 244, 0)"], [1, "rgba(58, 18, 28, 0.24)"]] as const) round.addColorStop(at, tone);
      g.fillStyle = round;
      g.fillRect(b.x0 - pad, b.y0 - pad, w, h);
      inward(-1, -2, 3.5, "rgba(58, 18, 28, 0.3)");
      inward(1, 2, 2.5, "rgba(255, 252, 244, 0.45)");
      g.strokeStyle = "rgba(52, 18, 22, 0.5)";
      g.lineWidth = 2.4;
      g.stroke(p);
    } else {
      inward(-deep * 0.7, -deep, deep * 1.7, "rgba(66, 22, 34, 0.32)");
      inward(deep * 0.55, deep * 0.75, deep * 1.3, "rgba(255, 252, 244, 0.5)");
    }
    if (size > 13) {
      const pattern = g.createPattern(thumbMarks(), "repeat");
      if (pattern) {
        const seed = Math.round(b.x1 - b.x0 + (b.y1 - b.y0) * 3);
        pattern.setTransform(new DOMMatrix().translate(b.x0 + rnd(seed) * TILE, b.y0 + rnd(seed + 1) * TILE).scale(0.5));
        g.fillStyle = pattern;
        g.fillRect(b.x0 - pad, b.y0 - pad, w, h);
      }
    }
    if (size > 6) {
      const [cast, d] = [document.createElement("canvas"), canvas.getContext("2d")!];
      cast.width = canvas.width;
      cast.height = canvas.height;
      cast.getContext("2d")?.drawImage(canvas, 0, 0);
      d.globalCompositeOperation = "destination-over";
      d.shadowColor = "rgba(48, 18, 24, 0.34)";
      d.shadowBlur = deep * 1.6 * k;
      d.shadowOffsetX = deep * 0.5 * k;
      d.shadowOffsetY = deep * 0.95 * k;
      d.setTransform(1, 0, 0, 1, 0, 0);
      d.drawImage(cast, 0, 0);
    }
    return canvas;
  }

  /** Fills `p` as a lump of clay in the current fill style. */
  function lump(p: Path2D, b: Box, shape: string, rule?: CanvasFillRule) {
    const [w, h] = [b.x1 - b.x0, b.y1 - b.y0];
    const size = Math.min(w, h);
    const color = readColor(c.fillStyle);
    // Faint light and shade the game lays over a shape stays a soft smear.
    if (color && color[1] < 0.6 && (own.exact || color[1] < 0.1 || size < 30)) return c.fill(p, rule);
    if (size < 4) {
      // Stars, flakes and crumbs: small pressed balls.
      c.beginPath();
      c.ellipse((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, w * 0.56, h * 0.56, 0, 0, TAU);
      return c.fill();
    }
    const m = c.getTransform();
    const k = Math.min(3, Math.round(Math.hypot(m.a, m.b) * 100) / 100);
    const deep = Math.min(6, Math.max(0.8, size * 0.1));
    const pad = Math.ceil(deep * 3 + 1);
    const paint = color ? (color[1] < 1 ? mix(own.behind, color[0], color[1]) : color[0]) : c.fillStyle;
    // A plain color looks the same anywhere; a gradient belongs to its place.
    const key = `${shape}|${color ? paint : placed(c.fillStyle as CanvasGradient | CanvasPattern, b)}|${own.exact}|${k}`;
    let canvas = lumps.get(key);
    if (canvas) lumps.delete(key);
    else {
      canvas = model(p, b, k, deep, pad, paint, rule);
      if (lumps.size > 260) lumps.delete(lumps.keys().next().value!);
    }
    lumps.set(key, canvas);
    c.drawImage(canvas, b.x0 - pad, b.y0 - pad, canvas.width / k, canvas.height / k);
  }

  /** The sky: the same colors from top to bottom, pressed on in wavy layers. */
  function wall(x: number, y: number, w: number, h: number, name: string) {
    const k = Math.min(2.5, Math.round(Math.abs(c.getTransform().a) * 100) / 100);
    const key = `wall|${name}|${w}x${h}|${k}`;
    let canvas = lumps.get(key);
    if (canvas) lumps.delete(key);
    else {
      canvas = document.createElement("canvas");
      canvas.width = Math.ceil(w * k);
      canvas.height = Math.ceil(h * k);
      const g = canvas.getContext("2d");
      const probe = document.createElement("canvas");
      probe.width = 1;
      probe.height = Math.ceil(h);
      const q = probe.getContext("2d", { willReadFrequently: true });
      if (!g || !q) return c.fillRect(x, y, w, h);
      q.fillStyle = c.fillStyle;
      q.translate(-x, -y);
      q.fillRect(x, y, 1, h);
      const tone = (at: number) => {
        const [r, gg, bb] = q.getImageData(0, Math.min(probe.height - 1, Math.max(0, Math.round(at))), 1, 1).data;
        return `rgb(${r}, ${gg}, ${bb})`;
      };
      g.setTransform(k, 0, 0, k, 0, 0);
      g.fillStyle = tone(0);
      g.fillRect(0, 0, w, h);
      const layers = 9;
      for (let i = 0; i < layers; i += 1) {
        const top = (i / layers) * h;
        const p = new Path2D();
        p.moveTo(-60, h + 60);
        for (let px = -60; px <= w + 60; px += 10) p.lineTo(px, i ? top + Math.sin(px / (70 + rnd(i) * 40) + i * 2.1) * 13 + Math.sin(px / 31 + i) * 3.5 : -60);
        p.lineTo(w + 60, h + 60);
        p.closePath();
        const layer = model(p, { x0: -60, y0: i ? top - 18 : -60, x1: w + 60, y1: h + 60 }, k, 3.4, 14, tone(top + h / layers / 2));
        g.drawImage(layer, -74, (i ? top - 18 : -60) - 14, layer.width / k, layer.height / k);
      }
    }
    lumps.set(key, canvas);
    c.drawImage(canvas, x, y, w, h);
  }

  /** A ridge as wide as the field that scrolls: painted two screens at a time and then only moved. */
  function panorama(name: string, shift: number, top: number, bottom: number, height: (x: number) => number) {
    const k = Math.min(2.5, Math.round(Math.abs(c.getTransform().a) * 100) / 100);
    const color = readColor(c.fillStyle);
    const paint = color ? mix(own.behind, color[0], color[1]) : "#888888";
    const span = 480;
    const n = Math.floor(shift / span);
    const key = `ridge|${name}|${paint}|${n}|${k}`;
    let canvas = lumps.get(key);
    if (canvas) lumps.delete(key);
    else {
      const p = new Path2D();
      p.moveTo(-30, bottom + 30);
      for (let x = -30; x <= span * 2 + 30; x += 8) p.lineTo(x, height(n * span + x));
      p.lineTo(span * 2 + 30, bottom + 30);
      p.closePath();
      canvas = model(p, { x0: -30, y0: top, x1: span * 2 + 30, y1: bottom + 30 }, k, 6, 19, paint);
    }
    lumps.set(key, canvas);
    c.drawImage(canvas, n * span - shift - 49, top - 19, canvas.width / k, canvas.height / k);
  }

  /** Lines are rolled out: a darker underside, the color, and light along the top. */
  function roll(p: Path2D) {
    const width = c.lineWidth;
    const paint = readColor(c.strokeStyle);
    // Outlines round a shape turn into a soft crease, since clay has no ink.
    if (closed && width <= 3.2) {
      if (own.exact) return;
      c.save();
      c.globalAlpha *= 0.3;
      c.stroke(p);
      c.restore();
      return;
    }
    if (width < 2 || (paint && paint[1] < 0.6)) return c.stroke(p);
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    const color = paint ? mix(own.behind, paint[0], Math.min(1, paint[1] + 0.2)) : null;
    c.save();
    c.translate(width * 0.12, width * 0.2);
    c.strokeStyle = color ? mix(color, "#26100c", 0.42) : "rgba(38, 16, 12, 0.4)";
    c.stroke(p);
    c.restore();
    if (color) c.strokeStyle = color;
    c.stroke(p);
    c.translate(-width * 0.12, -width * 0.18);
    c.strokeStyle = "rgba(255, 255, 255, 0.3)";
    c.lineWidth = width * 0.34;
    c.stroke(p);
    c.restore();
  }

  function slab(x: number, y: number, w: number, h: number) {
    const name = gradients.get(c.fillStyle as CanvasGradient);
    if (w >= 400 && h >= 400) return name && !/rgba|transparent|\/ 0/.test(name) && !own.exact ? wall(x, y, w, h, name) : c.fillRect(x, y, w, h);
    const p = new Path2D();
    const r = own.exact ? 1 : Math.min(7, Math.min(Math.abs(w), Math.abs(h)) * 0.3);
    p.roundRect(x, y, w, h, r);
    lump(p, { x0: Math.min(x, x + w), y0: Math.min(y, y + h), x1: Math.max(x, x + w), y1: Math.max(y, y + h) }, `r${Math.round(w * 4)},${Math.round(h * 4)}`);
  }

  const calls: Record<string, unknown> = {
    beginPath: begin,
    fill: (a?: Path2D | CanvasFillRule, b?: CanvasFillRule) => (a instanceof Path2D ? c.fill(a, b) : lump(path, box, shape, a)),
    stroke: (a?: Path2D) => (a ? c.stroke(a) : roll(path)),
    clip: (a?: Path2D | CanvasFillRule, b?: CanvasFillRule) => (a instanceof Path2D ? c.clip(a, b) : c.clip(path, a)),
    fillRect: slab,
    panorama,
    fork(g: Ctx) {
      const pen = clayPen(g);
      canvasBehind.set(pen, g);
      pen.behind = own.behind;
      return pen;
    },
    createLinearGradient: (...a: [number, number, number, number]) => named(c.createLinearGradient(...a), a),
    createRadialGradient: (...a: [number, number, number, number, number, number]) => named(c.createRadialGradient(...a), a),
  };
  for (const name of PATH_CALLS) {
    calls[name] = (...a: number[]) => {
      (path[name] as (...args: number[]) => void)(...a);
      // Shapes are remembered relative to where they start, so one that only scrolls is modelled once.
      if (!shape) [startX, startY] = [a[0], a[1]];
      shape += name[0] + name.length;
      const places = name === "arc" || name === "ellipse" || name === "rect" || name === "roundRect" ? 2 : a.length;
      for (let i = 0; i < a.length; i += 1) shape += `,${Math.round((i < places ? a[i] - (i % 2 ? startY : startX) : a[i]) * 4)}`;
      if (name === "closePath") closed = true;
      else if (name === "arc") {
        reach(a[0], a[1], a[2]);
        closed = closed || Math.abs(a[4] - a[3]) > 6.2;
      } else if (name === "ellipse") {
        reach(a[0], a[1], Math.max(a[2], a[3] * Math.abs(Math.sin(a[4]))), Math.max(a[3], a[2] * Math.abs(Math.sin(a[4]))));
        closed = closed || Math.abs(a[6] - a[5]) > 6.2;
      } else if (name === "rect" || name === "roundRect") {
        reach(a[0], a[1]);
        reach(a[0] + a[2], a[1] + a[3]);
        closed = true;
      } else for (let i = 0; i + 1 < a.length; i += 2) reach(a[i], a[i + 1]);
    };
  }
  const bound = new Map<string, unknown>();
  return new Proxy(c, {
    get(_, name: string) {
      if (name in calls) return calls[name];
      if (name in own) return own[name as keyof typeof own];
      const value = c[name as keyof Ctx] as unknown;
      if (typeof value !== "function") return value;
      if (!bound.has(name)) bound.set(name, value.bind(c));
      return bound.get(name);
    },
    set(_, name: string, value) {
      if (name in own) (own as Record<string, unknown>)[name] = value;
      else (c as unknown as Record<string, unknown>)[name] = value;
      return true;
    },
  }) as ClayPen;
}
