import { mix } from "./engine";

/**
 * What the Tower Stacker art styles share: outlines as lists of points, repeating textures, and a pen. The pen stands in
 * for the canvas context, so the game's normal drawing code runs unchanged and every shape and line of the equipped
 * cosmetics comes out in the style's technique.
 */

export type Ctx = CanvasRenderingContext2D;
/** A run of points, x and y in turn. */
export type Points = number[];
export type Shape = { lines: { pts: Points; closed: boolean }[]; x0: number; y0: number; x1: number; y1: number };

export type Technique = {
  fill: (c: Ctx, shape: Shape, color: string, alpha: number) => void;
  stroke: (c: Ctx, shape: Shape, color: string, alpha: number, width: number) => void;
};

const TAU = Math.PI * 2;
export const ISO = Math.cos(Math.PI / 6);

export const rnd = (i: number, salt = 0) => {
  const v = Math.sin(i * 12.9898 + salt * 78.233 + 0.37) * 43758.5453;
  return v - Math.floor(v);
};
export const mod = (a: number, n: number) => ((a % n) + n) % n;

// ---------------------------------------------------------------------------------------------
// Outlines
// ---------------------------------------------------------------------------------------------

export function shapeOf(...outlines: Points[]): Shape {
  const s: Shape = { lines: outlines.map((pts) => ({ pts, closed: true })), x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  measure(s);
  return s;
}

function measure(s: Shape) {
  for (const { pts } of s.lines) {
    for (let i = 0; i < pts.length; i += 2) {
      s.x0 = Math.min(s.x0, pts[i]);
      s.x1 = Math.max(s.x1, pts[i]);
      s.y0 = Math.min(s.y0, pts[i + 1]);
      s.y1 = Math.max(s.y1, pts[i + 1]);
    }
  }
}

export const moved = (pts: Points, dx: number, dy: number) => pts.map((v, i) => v + (i % 2 ? dy : dx));

export function trace(c: Ctx, shape: Shape, dx = 0, dy = 0) {
  c.beginPath();
  for (const { pts, closed } of shape.lines) {
    for (let i = 0; i < pts.length; i += 2) c[i ? "lineTo" : "moveTo"](pts[i] + dx, pts[i + 1] + dy);
    if (closed) c.closePath();
  }
}

export function ring(x: number, y: number, rx: number, ry = rx, turn = 0, from = 0, to = TAU): Points {
  const n = Math.max(6, Math.ceil((Math.abs(to - from) * Math.sqrt(Math.max(rx, ry))) * 1.5));
  const pts: Points = [];
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  for (let i = 0; i <= n; i += 1) {
    const a = from + ((to - from) * i) / n;
    const [px, py] = [Math.cos(a) * rx, Math.sin(a) * ry];
    pts.push(x + px * cos - py * sin, y + px * sin + py * cos);
  }
  return pts;
}

export const box = (x: number, y: number, w: number, h: number): Points => [x, y, x + w, y, x + w, y + h, x, y + h];

/** The outer line around a few overlapping circles. */
export function aroundCircles(circles: [number, number, number][], steps = 72): Points {
  const cx = circles.reduce((sum, [x]) => sum + x, 0) / circles.length;
  const cy = circles.reduce((sum, [, y]) => sum + y, 0) / circles.length;
  const pts: Points = [];
  for (let i = 0; i < steps; i += 1) {
    const [dx, dy] = [Math.cos((i / steps) * TAU), Math.sin((i / steps) * TAU)];
    let far = 0;
    for (const [x, y, r] of circles) {
      const along = (x - cx) * dx + (y - cy) * dy;
      const off = (x - cx) * dy - (y - cy) * dx;
      if (Math.abs(off) < r) far = Math.max(far, along + Math.sqrt(r * r - off * off));
    }
    pts.push(cx + dx * far, cy + dy * far);
  }
  return pts;
}

export function star(x: number, y: number, r: number, points: number, inner: number, turn = -Math.PI / 2): Points {
  const pts: Points = [];
  for (let i = 0; i < points * 2; i += 1) {
    const a = turn + (i * Math.PI) / points;
    const d = i % 2 ? r * inner : r;
    pts.push(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  return pts;
}

// ---------------------------------------------------------------------------------------------
// The pen
// ---------------------------------------------------------------------------------------------

/** Color and see-through amount of a canvas style, as the canvas hands it back. */
function readColor(style: string | CanvasGradient | CanvasPattern): [string, number] {
  if (typeof style !== "string") return ["#888888", 1];
  const parts = style.startsWith("rgba") ? style.match(/[\d.]+/g) : null;
  return parts ? [`rgb(${parts[0]} ${parts[1]} ${parts[2]})`, Number(parts[3])] : [style, 1];
}

export function pen(c: Ctx, technique: Technique): Ctx {
  let shape = shapeOf();
  const last = () => shape.lines[shape.lines.length - 1];
  const add = (pts: Points, join: boolean) => {
    if (join && last() && !last().closed) last().pts.push(...pts);
    else shape.lines.push({ pts, closed: false });
  };
  const from = (): [number, number] => {
    const pts = last()?.pts ?? [0, 0];
    return [pts[pts.length - 2], pts[pts.length - 1]];
  };
  /** The game sets a color once and fills many shapes with it, so a technique must not leave its own colors behind. */
  const using = (work: () => void) => {
    const { fillStyle, strokeStyle, lineWidth, lineCap } = c;
    work();
    c.fillStyle = fillStyle;
    c.strokeStyle = strokeStyle;
    c.lineWidth = lineWidth;
    c.lineCap = lineCap;
  };
  const calls: Record<string, unknown> = {
    beginPath: () => (shape = shapeOf()),
    moveTo: (x: number, y: number) => add([x, y], false),
    lineTo: (x: number, y: number) => add([x, y], true),
    rect: (x: number, y: number, w: number, h: number) => shape.lines.push({ pts: box(x, y, w, h), closed: true }),
    arc: (x: number, y: number, r: number, a: number, b: number) => add(ring(x, y, r, r, 0, a, b), true),
    ellipse: (x: number, y: number, rx: number, ry: number, turn: number, a: number, b: number) => add(ring(x, y, rx, ry, turn, a, b), true),
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => {
      const [px, py] = from();
      const pts: Points = [];
      for (let i = 1; i <= 6; i += 1) {
        const [t, s] = [i / 6, 1 - i / 6];
        pts.push(s * s * px + 2 * s * t * cx + t * t * x, s * s * py + 2 * s * t * cy + t * t * y);
      }
      add(pts, true);
    },
    bezierCurveTo: (ax: number, ay: number, bx: number, by: number, x: number, y: number) => {
      const [px, py] = from();
      const pts: Points = [];
      for (let i = 1; i <= 10; i += 1) {
        const [t, s] = [i / 10, 1 - i / 10];
        const [k0, k1, k2, k3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
        pts.push(k0 * px + k1 * ax + k2 * bx + k3 * x, k0 * py + k1 * ay + k2 * by + k3 * y);
      }
      add(pts, true);
    },
    closePath: () => {
      if (last()) last().closed = true;
    },
    fill: () => {
      measure(shape);
      if (shape.x1 >= shape.x0) using(() => technique.fill(c, shape, ...readColor(c.fillStyle)));
    },
    stroke: () => {
      measure(shape);
      if (shape.x1 >= shape.x0) using(() => technique.stroke(c, shape, ...readColor(c.strokeStyle), c.lineWidth));
    },
    fillRect: (x: number, y: number, w: number, h: number) => using(() => technique.fill(c, shapeOf(box(x, y, w, h)), ...readColor(c.fillStyle))),
    clip: () => {
      trace(c, shape);
      c.clip();
    },
  };
  const bound = new Map<string, unknown>();
  return new Proxy(c, {
    get(_, name: string) {
      if (name in calls) return calls[name];
      const value = c[name as keyof Ctx] as unknown;
      if (typeof value !== "function") return value;
      if (!bound.has(name)) bound.set(name, value.bind(c));
      return bound.get(name);
    },
    set(_, name: string, value) {
      (c as unknown as Record<string, unknown>)[name] = value;
      return true;
    },
  });
}

/** One pen for each canvas: the live effects ask for it in every frame. */
export function keptPen(technique: Technique) {
  const pens = new WeakMap<Ctx, Ctx>();
  return (c: Ctx) => {
    let kept = pens.get(c);
    if (!kept) pens.set(c, (kept = pen(c, technique)));
    return kept;
  };
}

// ---------------------------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------------------------

/** A square texture that repeats without a seam, `size` units wide and painted at twice that. */
export type Tile = { size: number; pattern: () => CanvasPattern | null };

type Wrapped = (x: number, y: number, reach: number, paint: (x: number, y: number) => void) => void;

export function tile(size: number, paint: (g: Ctx, wrapped: Wrapped) => void): Tile {
  let made: CanvasPattern | null = null;
  return {
    size,
    pattern: () => {
      if (made) return made;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size * 2;
      const g = canvas.getContext("2d");
      if (!g) return null;
      g.scale(2, 2);
      // Whatever sticks out on one side comes in again on the other.
      paint(g, (x, y, reach, draw) => {
        for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) if (x + ox > -reach && x + ox < size + reach && y + oy > -reach && y + oy < size + reach) draw(x + ox, y + oy);
      });
      return (made = g.createPattern(canvas, "repeat"));
    },
  };
}

/** Lays a texture over a rectangle. `scale` stretches it, `turn` lays it at an angle, `seed` picks the piece of it. */
export function lay(g: Ctx, t: Tile, x: number, y: number, w: number, h: number, scale = 1, seed = 0, turn = 0, alpha = 1, stretch = 1) {
  const pattern = t.pattern();
  if (!pattern) return;
  pattern.setTransform(new DOMMatrix().translate(x - rnd(seed, 5) * t.size, y - rnd(seed, 6) * t.size).rotate((turn * 180) / Math.PI).scale((scale * stretch) / 2, scale / 2));
  const kept = g.globalAlpha;
  g.globalAlpha = kept * alpha;
  g.fillStyle = pattern;
  g.fillRect(x, y, w, h);
  g.globalAlpha = kept;
}

/** The color a list of gradient stops has at `k`. */
export function toneAt(stops: [number, string][], k: number) {
  let [at, color] = stops[0];
  for (const [next, to] of stops) {
    if (k <= next) return next === at ? to : mix(color, to, (k - at) / (next - at));
    [at, color] = [next, to];
  }
  return color;
}
