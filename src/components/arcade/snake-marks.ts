import type { Point, SnakePath } from "./snake-look";

/**
 * The skins' back patterns as a lookup instead of a drawing, for art styles that build the body from small pieces: each
 * pixel or stone asks which part of the pattern it sits on, so the pattern is made of whole pieces.
 */

export type Pattern = "spots" | "bands" | "diagonal" | "stripe" | "chevrons" | "rings" | "rosettes" | "stars" | "diamonds" | "zigzag" | "aurora";
export type Mark = { d: number; id: number };

/** Half the body's width in cells. */
export const HALF = 0.36;
const hash = (n: number) => (Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0) / 4294967296;

/** The second color of the patterns that have one. */
export const SECOND: Partial<Record<Pattern, string>> = { rings: "#fff0cc", diamonds: "#f3e2b8", aurora: "#c98bff" };

const toSegment = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const [dx, dy] = [bx - ax, by - ay];
  const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - dx * k, y - ay - dy * k);
};

/**
 * What the pattern shows `u` cells ahead of a body cell's middle and `y` cells to its side: 0 nothing, 1 the mark, 2 its
 * second color. `grain` is the size of one pixel or stone, so thin lines are never lost between two of them.
 */
export function markAt(pattern: Pattern, u: number, y: number, id: number, grain: number, now: number, moving: boolean): 0 | 1 | 2 {
  const thin = (half: number) => Math.max(half, grain * 0.52);
  const odd = id % 2 !== 0;
  switch (pattern) {
    case "spots":
      return (odd ? Math.hypot(u, y) < Math.max(0.13, grain) : Math.hypot(u / 0.09, y / 0.16) < 1) ? 1 : 0;
    case "bands":
      return Math.abs(u) < 0.1 ? 1 : 0;
    case "rings":
      return odd ? 0 : Math.abs(u) < thin(0.055) ? 2 : Math.abs(u) < 0.18 ? 1 : 0;
    case "diagonal": {
      for (const o of [-0.25, 0.25]) if (Math.abs((u - o) * 0.8 + y * 0.6) < thin(0.065)) return 1;
      return 0;
    }
    case "stripe":
      return Math.abs(y) < 0.1 ? 1 : 0;
    case "chevrons": {
      const side = Math.abs(y);
      return side > 0.07 && Math.abs(u - (odd ? 0.14 : -0.06) + (side - 0.1) * 0.8) < thin(0.07) ? 1 : 0;
    }
    case "rosettes": {
      const [a, b] = [u, y - (odd ? 0.1 : -0.1)];
      const r = Math.hypot(a, b);
      if (r < 0.075) return 0;
      // A broken ring: three dark patches with gaps between them.
      return r < 0.075 + thin(0.05) * 2 && Math.cos(Math.atan2(b, a) * 3 + id) > -0.45 ? 1 : 0;
    }
    case "stars": {
      const [sx, sy] = [(hash(id * 3) - 0.5) * 0.3, (hash(id) - 0.5) * 0.36];
      const [a, b] = [Math.abs(u - sx), Math.abs(y - sy)];
      const reach = moving && Math.sin(now / 280 + id) < -0.5 ? 0.07 : 0.13;
      if (Math.min(a, b) < thin(0.02) && Math.max(a, b) < reach) return 1;
      return Math.hypot(u + 0.34 - sx * 0.4, y + sy) < thin(0.03) ? 1 : 0;
    }
    case "diamonds": {
      const k = Math.abs(u) / 0.46 + Math.abs(y) / 0.25;
      return k < 0.66 ? 1 : k < 1.05 ? 2 : 0;
    }
    case "zigzag": {
      const s = odd ? -1 : 1;
      const near = Math.min(toSegment(u, y, -0.4, 0.036 * s, -0.12, 0.23 * s), toSegment(u, y, -0.12, 0.23 * s, 0.02, -0.09 * s), toSegment(u, y, 0.02, -0.09 * s, 0.34, 0.16 * s));
      return near < thin(0.045) ? 1 : 0;
    }
    case "aurora": {
      const phase = moving ? now / 700 : 0;
      for (const [k, tone] of [[0, 1], [2.1, 2]] as const) {
        const off = Math.sin(id * 0.9 + phase + k) * 0.16;
        if (Math.abs(y - off * (0.3 - u * 1.55)) < 0.07) return tone;
      }
      return 0;
    }
  }
}

/** Which body cell a distance from the head belongs to, carried on past the first and last marked cell. */
export function markFinder(marks: Mark[]) {
  const step = marks.length > 1 && marks[1].id > marks[0].id ? 1 : -1;
  let at = 0;
  return (d: number): { id: number; u: number } | null => {
    if (!marks.length) return null;
    while (at < marks.length - 1 && Math.abs(marks[at + 1].d - d) < Math.abs(marks[at].d - d)) at += 1;
    while (at > 0 && Math.abs(marks[at - 1].d - d) < Math.abs(marks[at].d - d)) at -= 1;
    const cells = Math.round(d - marks[at].d);
    return { id: Math.abs(marks[at].id + cells * step), u: marks[at].d + cells - d };
  };
}

export type Pose = { x: number; y: number; tx: number; ty: number };

/** The body's middle line in grid units with its bends rounded like `trace` does, read by distance from the head. */
export function poseFinder(path: SnakePath) {
  let s = 0;
  let i = 1;
  return (d: number): Pose => {
    while (s < path.segs.length - 1 && d > path.segs[s].d[path.segs[s].d.length - 1]) [s, i] = [s + 1, 1];
    while (s > 0 && d < path.segs[s].d[0]) [s, i] = [s - 1, 1];
    const { pts, d: ds } = path.segs[s];
    const last = pts.length - 1;
    if (last < 1) return { x: pts[0].x, y: pts[0].y, tx: 1, ty: 0 };
    while (i < last && ds[i] < d) i += 1;
    while (i > 1 && ds[i - 1] > d) i -= 1;
    const dir = (k: number): Point => {
      const len = ds[k] - ds[k - 1] || 1;
      return { x: (pts[k].x - pts[k - 1].x) / len, y: (pts[k].y - pts[k - 1].y) / len };
    };
    const here = dir(i);
    // Near a bend the line runs along an arc.
    for (const b of [i - 1, i]) {
      if (b < 1 || b >= last) continue;
      const [a, c] = [dir(b), dir(b + 1)];
      const cross = a.x * c.y - a.y * c.x;
      if (Math.abs(cross) < 0.5) continue;
      const r = Math.min(0.5, (ds[b] - ds[b - 1]) * (b === 1 ? 1 : 0.5), (ds[b + 1] - ds[b]) * (b === last - 1 ? 1 : 0.5));
      if (r < 1e-3 || Math.abs(d - ds[b]) >= r) continue;
      const turn = ((d - ds[b] + r) / (2 * r)) * (Math.PI / 2);
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      return {
        x: pts[b].x - a.x * r + a.x * r * sin + c.x * r * (1 - cos),
        y: pts[b].y - a.y * r + a.y * r * sin + c.y * r * (1 - cos),
        tx: a.x * cos + c.x * sin,
        ty: a.y * cos + c.y * sin,
      };
    }
    return { x: pts[i - 1].x + here.x * (d - ds[i - 1]), y: pts[i - 1].y + here.y * (d - ds[i - 1]), tx: here.x, ty: here.y };
  };
}
