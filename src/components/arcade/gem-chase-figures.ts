import { mix } from "./engine";

/**
 * What Gem Chase's art styles have in common: the shapes of every equipped gem, shade, glimmer, spark and wall
 * material as plain parts, and the store of finished pictures. A style decides only how those parts are made.
 * Coordinates are world units (24 per tile).
 */

export type Ctx = CanvasRenderingContext2D;
export type Point = { x: number; y: number };
export type Dir = "up" | "down" | "left" | "right";
export type SparkShape = "square" | "star" | "ring" | "petal" | "heart" | "flake" | "confetti" | "coin" | "note" | "leaf";
export type ShadeKind = "" | "slime" | "lantern" | "sheet";
export type GemPattern = "" | "molten" | "galaxy" | "sugar";
export type MazeTexture = "" | "hedge" | "icing" | "sandstone";
export type GemColors = { light: string; mid: string; edge: string; glow: string; shimmer: boolean; pattern?: GemPattern };
export type MazeColors = { background: string; surface: string; wall: string; floor: string; glimmer: string; foreground: string; texture?: MazeTexture };
export type WorldShade = Point & { id: number; r: number; color: string; dir: Dir | null; frightened: boolean; flashing: boolean; eyesOnly?: boolean };
export type WorldGem = Point & { r: number; dir: Dir; open: number; moving: boolean; colors: GemColors };
export type WorldLight = { grid: string[][]; tile: number; gem: WorldGem | null; shades: WorldShade[]; accent: string | null };

/** Everything the game needs to draw itself in another way: an art style or a whole world. */
export type GemScene = {
  background: string;
  foreground: string;
  muted: string;
  font: string;
  /** Floor and walls, painted once into a cached layer. `accent` is the equipped maze's color, null for the default maze. */
  paint: (g: Ctx, grid: string[][], tile: number, accent: string | null) => void;
  /** Draws the finished maze itself, lit by whoever is in it; without it the game puts the layer down as it is. */
  under?: (ctx: Ctx, scene: WorldLight, layer: HTMLCanvasElement, now: number, animate: boolean) => void;
  glimmer: (ctx: Ctx, x: number, y: number, now: number, animate: boolean) => void;
  prism: (ctx: Ctx, x: number, y: number, now: number, animate: boolean) => void;
  gem: (ctx: Ctx, gem: WorldGem, now: number, animate: boolean) => void;
  /** The whole shade, eyes included. */
  shade: (ctx: Ctx, shade: WorldShade, now: number, animate: boolean) => void;
  /** Light and atmosphere over the finished maze. */
  over?: (ctx: Ctx, scene: WorldLight, now: number, animate: boolean) => void;
  /** Art styles draw the pickup effect, the lives and the shades' door too; a world leaves them to the game. */
  spark?: (ctx: Ctx, shape: SparkShape, x: number, y: number, size: number, color: string, t: number, spin: number) => void;
  /** Text made in the style; without it the game writes in `font`. */
  label?: (ctx: Ctx, text: string, x: number, y: number, size: number, color: string, align: "left" | "center") => void;
  /** Pictures worth making before play starts, one per call. */
  warm?: (k: number, gem: GemColors, shades: string[]) => (() => void)[];
};

export const VEC: Record<Dir, Point> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
export const ANGLE: Record<Dir, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
export const TAU = Math.PI * 2;
export const FEAR = "#3d5cff";
export const FEAR_FLASH = "#f6f0ff";

/** A fixed pseudo-random number in [0, 1) for a seed, so a maze always looks the same. */
export const rnd = (seed: number) => {
  const v = Math.sin(seed * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
};
export const wall = (grid: string[][], x: number, y: number) => grid[y]?.[x] === "#";
export const open = (grid: string[][], x: number, y: number) => {
  const c = grid[y]?.[x];
  return c !== undefined && c !== "#" && c !== " ";
};


/** The corners of every wall block, clockwise, in tile units. */
export function wallLoops(grid: string[][]) {
  const next = new Map<string, Point[]>();
  const add = (x: number, y: number, dx: number, dy: number) => {
    const key = `${x},${y}`;
    next.set(key, [...(next.get(key) ?? []), { x: dx, y: dy }]);
  };
  grid.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c !== "#") return;
      if (!wall(grid, x, y - 1)) add(x, y, 1, 0);
      if (!wall(grid, x + 1, y)) add(x + 1, y, 0, 1);
      if (!wall(grid, x, y + 1)) add(x + 1, y + 1, -1, 0);
      if (!wall(grid, x - 1, y)) add(x, y + 1, 0, -1);
    }),
  );
  const loops: Point[][] = [];
  for (const [key, dirs] of next) {
    while (dirs.length) {
      const [sx, sy] = key.split(",").map(Number);
      const loop: Point[] = [];
      let at = { x: sx, y: sy };
      let dir = dirs.shift() as Point;
      const first = dir;
      for (let guard = 0; guard < 4000; guard += 1) {
        at = { x: at.x + dir.x, y: at.y + dir.y };
        if (at.x === sx && at.y === sy) {
          if (dir.x !== first.x || dir.y !== first.y) loop.push(at);
          break;
        }
        const out = next.get(`${at.x},${at.y}`) ?? [];
        // Turning right first keeps blocks that only touch at a corner apart.
        const right = out.findIndex((d) => d.x === -dir.y && d.y === dir.x);
        const turn = out.splice(Math.max(0, right), 1)[0];
        if (!turn) break;
        if (turn.x !== dir.x || turn.y !== dir.y) loop.push(at);
        dir = turn;
      }
      loops.push(loop);
    }
  }
  return loops;
}

/** Wall blocks pulled in by `inset`, with rounded corners. `rough` breaks the edges up like rock. */
export function wallPath(grid: string[][], tile: number, inset: number, radius: number, rough = 0) {
  const path = new Path2D();
  wallLoops(grid).forEach((loop, l) => {
    const n = loop.length;
    const corners = loop.map((p, i) => {
      const a = loop[(i + n - 1) % n];
      const b = loop[(i + 1) % n];
      const u = { x: Math.sign(p.x - a.x), y: Math.sign(p.y - a.y) };
      const v = { x: Math.sign(b.x - p.x), y: Math.sign(b.y - p.y) };
      return { x: p.x * tile + inset * (-u.y - v.y), y: p.y * tile + inset * (u.x + v.x) };
    });
    let points = corners;
    if (rough) {
      points = corners.flatMap((p, i) => {
        const q = corners[(i + 1) % n];
        const length = Math.hypot(q.x - p.x, q.y - p.y);
        const steps = Math.max(1, Math.round(length / 7));
        return Array.from({ length: steps }, (_, k) => {
          const seed = l * 991 + i * 53 + k * 7;
          const t = k / steps;
          return { x: p.x + (q.x - p.x) * t + (rnd(seed) - 0.5) * rough, y: p.y + (q.y - p.y) * t + (rnd(seed + 3) - 0.5) * rough };
        });
      });
    }
    const m = points.length;
    const last = points[m - 1];
    path.moveTo((last.x + points[0].x) / 2, (last.y + points[0].y) / 2);
    points.forEach((p, i) => {
      const q = points[(i + 1) % m];
      path.arcTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2, radius);
      path.lineTo((p.x + q.x) / 2, (p.y + q.y) / 2);
    });
    path.closePath();
  });
  return path;
}

// ---------------------------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------------------------

/** One piece of a figure. With `line` the path is a stroke of that width; `mark` parts stay inside the body, `trim` sits on its edge. */
export type Part = { path: Path2D; color: string; line?: number; role: "tone" | "mark" | "trim" | "eye" | "pupil" | "mouth" };
export type Figure = { kind: "gem" | "shade" | "glimmer" | "prism" | "spark"; body: Path2D | null; bodyLine?: number; color: string; parts: Part[]; pose: Pose };
/** The numbers behind a figure, for a style that builds its pictures dot by dot. */
export type Pose = { r: number; dir: Dir | null; step: number; mouth: number; shade: ShadeKind; frightened: boolean; flashing: boolean; colors?: GemColors; shape?: SparkShape };

const path = (draw: (p: Path2D) => void) => {
  const p = new Path2D();
  draw(p);
  return p;
};
const turned = (p: Path2D, angle: number) => path((q) => q.addPath(p, new DOMMatrix().rotate((angle * 180) / Math.PI)));
const dots = (list: [number, number, number][]) => path((p) => list.forEach(([x, y, s]) => (p.moveTo(x + s, y), p.arc(x, y, s, 0, TAU))));

/** The mouth is drawn in four openings, patterns move in a few steps, so every picture can be kept. */
export const MOUTHS = [0.14, 0.3, 0.46, 0.62];
const PATTERN_STEPS: Record<GemPattern, number> = { "": 1, molten: 4, galaxy: 8, sugar: 4 };

export function gemFigure(r: number, dir: Dir, mouth: number, colors: GemColors, step: number): Figure {
  const angle = ANGLE[dir];
  const gap = MOUTHS[mouth];
  const slice = (s: number, back: number, widen: number) =>
    path((p) => {
      p.moveTo(-r * back, 0);
      p.arc(0, 0, r * s, gap + widen, TAU - gap - widen);
      p.closePath();
    });
  const hue = step * 30;
  const [mid, edge] = colors.shimmer && step ? [`hsl(${hue} 90% 82%)`, `hsl(${(hue + 140) % 360} 80% 66%)`] : [colors.mid, colors.edge];
  const parts: Part[] = [{ path: turned(slice(0.76, 0.2, 0.08), angle), color: mid, role: "tone" }];
  const mark = (p: Path2D, color: string, line?: number) => parts.push({ path: turned(p, angle), color, line, role: "mark" });
  if (colors.pattern === "molten") {
    const crack = path((p) => {
      p.moveTo(-r * 0.95, -r * 0.2);
      p.lineTo(-r * 0.4, -r * 0.05);
      p.lineTo(-r * 0.1, -r * 0.5);
      p.lineTo(r * 0.3, -r * 0.92);
      p.moveTo(-r * 0.4, -r * 0.05);
      p.lineTo(-r * 0.15, r * 0.42);
      p.lineTo(-r * 0.35, r * 0.95);
      p.moveTo(-r * 0.15, r * 0.42);
      p.lineTo(r * 0.45, r * 0.75);
    });
    const heat = [0, 0.5, 1, 0.5][step % 4];
    mark(crack, mix("#d8430f", "#ff6a1e", heat), r * 0.3);
    mark(crack, mix("#ffb02e", "#ffe08a", heat), r * 0.12);
  } else if (colors.pattern === "galaxy") {
    const spin = (step / 8) * Math.PI;
    const arm = path((p) => {
      for (const side of [0, Math.PI])
        for (let i = 0; i <= 9; i += 1) {
          const a = side + spin + i * 0.42;
          const d = r * (0.12 + i * 0.085);
          p[i ? "lineTo" : "moveTo"](Math.cos(a) * d, Math.sin(a) * d);
        }
    });
    mark(arm, "#d58cf2", r * 0.2);
    mark(dots(Array.from({ length: 9 }, (_, i) => [Math.cos(spin + i * 2.4) * r * (0.2 + i * 0.075), Math.sin(spin + i * 2.4) * r * (0.2 + i * 0.075), r * (i % 3 ? 0.065 : 0.1)])), "#ffffff");
  } else if (colors.pattern === "sugar") {
    const grains = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos(i * 2.39) * r * Math.sqrt((i + 0.5) / 16) * 0.92, y: Math.sin(i * 2.39) * r * Math.sqrt((i + 0.5) / 16) * 0.92, on: (i + step) % 4 }));
    mark(dots(grains.map((g) => [g.x, g.y, r * (g.on ? 0.06 : 0.1)])), "#fff6fb");
  }
  if (!colors.pattern || colors.pattern === "sugar") {
    // The cut table catches the light at the top left, whichever way the gem is turned.
    parts.push({ role: "tone", color: colors.light, path: path((p) => [[-0.52, -0.2], [-0.2, -0.56], [0.12, -0.5], [-0.3, -0.08]].forEach(([x, y], i) => p[i ? "lineTo" : "moveTo"](x * r, y * r))) });
  }
  return { kind: "gem", body: turned(slice(1, 0, 0), angle), color: edge, parts, pose: { r, dir, step, mouth, shade: "", frightened: false, flashing: false, colors: { ...colors, mid, edge } } };
}

export function shadeBody(r: number, kind: ShadeKind, wave: number) {
  return path((p) => {
    if (kind === "lantern") {
      p.moveTo(-r * 0.5, -r * 1.02);
      p.bezierCurveTo(-r * 1.32, -r * 0.6, -r * 1.32, r * 0.5, -r * 0.55, r * 0.82);
      p.lineTo(r * 0.55, r * 0.82);
      p.bezierCurveTo(r * 1.32, r * 0.5, r * 1.32, -r * 0.6, r * 0.5, -r * 1.02);
    } else if (kind === "slime") {
      p.moveTo(-r, r * 0.55);
      p.bezierCurveTo(-r * 1.06, -r * 0.5, -r * 0.7, -r * 1.12, 0, -r * 1.12);
      p.bezierCurveTo(r * 0.7, -r * 1.12, r * 1.06, -r * 0.5, r, r * 0.55);
      const drips = [1.28 + wave * 0.1, 0.92, 1.42 - wave * 0.12, 1];
      drips.forEach((drip, i) => {
        const x = r - (i * r) / 2;
        p.bezierCurveTo(x, r * drip, x - r * 0.38, r * drip, x - r * 0.38, r * 0.72);
        p.quadraticCurveTo(x - r * 0.44, r * 0.56, x - r * 0.5, r * 0.72);
      });
    } else if (kind === "sheet") {
      p.moveTo(-r * 1.06, r * 0.92);
      p.bezierCurveTo(-r * 0.86, r * 0.2, -r * 1.02, -r * 1.14, 0, -r * 1.14);
      p.bezierCurveTo(r * 1.02, -r * 1.14, r * 0.86, r * 0.2, r * 1.06, r * 0.92);
      for (let i = 0; i < 4; i += 1) {
        const x = r * 1.06 - (i * r * 2.12) / 4;
        p.quadraticCurveTo(x - r * 0.26, r * (i % 2 ? 0.72 - wave * 0.08 : 1.2 + wave * 0.08), x - r * 0.53, r * 0.92);
      }
    } else {
      p.arc(0, -r * 0.13, r, Math.PI, 0);
      p.lineTo(r, r);
      for (let i = 3; i >= 0; i -= 1) p.lineTo(-r + (r * i) / 2, r * (i % 2 ? 0.62 - wave * 0.14 : 1));
    }
    p.closePath();
  });
}

export function shadeFigure(r: number, color: string, kind: ShadeKind, dir: Dir | null, wave: number, frightened: boolean, flashing: boolean, eyesOnly = false): Figure {
  const parts: Part[] = [];
  const add = (role: Part["role"], tint: string, draw: (p: Path2D) => void, line?: number) => parts.push({ role, color: tint, path: path(draw), line });
  const light = mix(color, "#ffffff", 0.5);
  const dark = mix(color, "#1c0b2a", 0.45);
  if (!eyesOnly && kind === "slime") {
    add("tone", mix(color, "#ffffff", 0.8), (p) => p.ellipse(-r * 0.5, -r * 0.68, r * 0.22, r * 0.12, -0.7, 0, TAU));
    add("mark", mix(color, "#0b2a1a", 0.25), (p) => p.addPath(dots([[-r * 0.55, r * 0.42, r * 0.12], [r * 0.2, r * 0.5, r * 0.09], [r * 0.66, r * 0.28, r * 0.13]])));
  } else if (!eyesOnly && kind === "lantern") {
    add("tone", mix(color, "#fff2b0", 0.6), (p) => p.ellipse(0, r * 0.1, r * 0.72, r * 0.62, 0, 0, TAU));
    add("mark", dark, (p) => {
      for (const y of [-0.62, 0.36, 0.62]) {
        p.moveTo(-r * 1.1, r * y);
        p.quadraticCurveTo(0, r * (y + 0.16), r * 1.1, r * y);
      }
    }, r * 0.09);
    add("trim", "#7a3a18", (p) => (p.rect(-r * 0.5, -r * 1.18, r, r * 0.24), p.rect(-r * 0.52, r * 0.76, r * 1.04, r * 0.2)));
    add("trim", "#e8b33f", (p) => p.rect(-r * 0.09 + wave * r * 0.06, r * 0.96, r * 0.18, r * 0.34));
  } else if (!eyesOnly && kind === "sheet") {
    add("mark", dark, (p) => {
      p.moveTo(-r * 0.5, r * 0.2);
      p.quadraticCurveTo(-r * 0.46, r * 0.6, -r * 0.62, r * 0.98);
      p.moveTo(r * 0.52, r * 0.1);
      p.quadraticCurveTo(r * 0.46, r * 0.6, r * 0.64, r * 0.98);
      p.moveTo(0, r * 0.42);
      p.lineTo(0, r * 0.8);
    }, r * 0.1);
    add("mark", "#ffffff", (p) => p.addPath(dots([-0.82, -0.3, 0.27, 0.8].map((x, i) => [x * r, r * (i % 2 ? 0.68 : 0.88), r * 0.11]))));
  } else if (!eyesOnly) add("tone", light, (p) => (p.arc(0, -r * 0.16, r * 0.8, Math.PI * 1.08, Math.PI * 1.75), p.quadraticCurveTo(-r * 0.1, -r * 0.72, -r * 0.76, -r * 0.3), p.closePath()));

  const look = dir ? VEC[dir] : { x: 0, y: 0 };
  const y = -r * 0.2;
  if (frightened) {
    const ink = flashing ? "#e0346a" : FEAR_FLASH;
    add("pupil", ink, (p) => p.addPath(dots([[-r * 0.34, y, r * 0.15], [r * 0.34, y, r * 0.15]])));
    add("mouth", ink, (p) => {
      for (let i = 0; i <= 6; i += 1) p[i ? "lineTo" : "moveTo"](-r * 0.55 + (r * 1.1 * i) / 6, r * 0.34 + (i % 2 ? -r * 0.13 : r * 0.08));
    }, r * 0.16);
  } else {
    for (const side of [-1, 1]) add("eye", "#ffffff", (p) => p.ellipse(side * r * 0.4, y, r * 0.29, r * 0.34, 0, 0, TAU));
    for (const side of [-1, 1]) add("pupil", "#1a1040", (p) => p.arc(side * r * 0.4 + look.x * r * 0.13, y + look.y * r * 0.16, r * 0.15, 0, TAU));
  }
  return { kind: "shade", body: eyesOnly ? null : shadeBody(r, kind, wave), color, parts, pose: { r, dir, step: wave > 0 ? 1 : 0, mouth: 0, shade: kind, frightened, flashing } };
}

export function glimmerFigure(s: number, color: string, glint: boolean): Figure {
  const parts: Part[] = [{ role: "tone", color: mix(color, "#ffffff", 0.6), path: path((p) => (p.moveTo(0, -s * 0.7), p.lineTo(-s * 0.56, 0), p.lineTo(0, 0), p.closePath())) }];
  if (glint) parts.push({ role: "mouth", color: "#ffffff", line: s * 0.26, path: path((p) => (p.moveTo(-s * 1.9, 0), p.lineTo(s * 1.9, 0), p.moveTo(0, -s * 1.9), p.lineTo(0, s * 1.9))) });
  return {
    kind: "glimmer",
    body: path((p) => (p.moveTo(0, -s), p.lineTo(s * 0.86, 0), p.lineTo(0, s), p.lineTo(-s * 0.86, 0), p.closePath())),
    color,
    parts,
    pose: { r: s, dir: null, step: glint ? 1 : 0, mouth: 0, shade: "", frightened: false, flashing: false },
  };
}

/** The power gem: a square stone in four colors that turns in `steps` steps. */
export const PRISM_STEPS = 20;
export function prismFigure(s: number, maze: MazeColors, step: number): Figure {
  const turn = (step / PRISM_STEPS) * TAU;
  const at = (i: number) => ({ x: Math.cos(turn + (i * Math.PI) / 2) * s, y: Math.sin(turn + (i * Math.PI) / 2) * s });
  const facets = ["#ffffff", maze.glimmer, maze.wall, maze.foreground];
  return {
    kind: "prism",
    body: path((p) => ([0, 1, 2, 3].forEach((i) => p[i ? "lineTo" : "moveTo"](at(i).x, at(i).y)), p.closePath())),
    color: maze.glimmer,
    parts: facets.map((color, i) => ({ role: "tone" as const, color, path: path((p) => (p.moveTo(0, 0), p.lineTo(at(i).x * 0.94, at(i).y * 0.94), p.lineTo(at(i + 1).x * 0.94, at(i + 1).y * 0.94), p.closePath())) })),
    pose: { r: s, dir: null, step, mouth: 0, shade: "", frightened: false, flashing: false },
  };
}

/** One pickup spark at a size where its shape can be told apart. */
export function sparkFigure(shape: SparkShape, s: number, color: string): Figure {
  const parts: Part[] = [];
  let bodyLine: number | undefined;
  const body = path((p) => {
    if (shape === "ring") {
      p.arc(0, 0, s * 0.85, 0, TAU);
      bodyLine = s * 0.34;
    } else if (shape === "petal") p.ellipse(0, 0, s * 1.1, s * 0.52, 0, 0, TAU);
    else if (shape === "heart") {
      p.moveTo(0, s * 0.95);
      p.bezierCurveTo(-s * 1.5, -s * 0.1, -s * 0.65, -s * 1.15, 0, -s * 0.4);
      p.bezierCurveTo(s * 0.65, -s * 1.15, s * 1.5, -s * 0.1, 0, s * 0.95);
    } else if (shape === "flake") {
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        p.moveTo(0, 0);
        p.lineTo(Math.cos(a) * s * 1.1, Math.sin(a) * s * 1.1);
      }
      bodyLine = s * 0.3;
    } else if (shape === "coin") {
      p.arc(0, 0, s, 0, TAU);
      parts.push({ role: "mark", color: mix(color, "#7a4a00", 0.45), line: s * 0.16, path: path((q) => q.arc(0, 0, s * 0.68, 0, TAU)) });
      parts.push({ role: "mark", color: "#fff8d0", path: path((q) => q.rect(-s * 0.14, -s * 0.42, s * 0.28, s * 0.84)) });
    } else if (shape === "note") {
      p.ellipse(-s * 0.25, s * 0.62, s * 0.5, s * 0.36, -0.4, 0, TAU);
      p.moveTo(s * 0.05, s * 0.6);
      p.lineTo(s * 0.05, -s * 1.1);
      p.lineTo(s * 0.85, -s * 0.6);
      p.lineTo(s * 0.85, -s * 0.2);
      p.lineTo(s * 0.3, -s * 0.55);
      p.lineTo(s * 0.3, s * 0.6);
      p.closePath();
    } else if (shape === "leaf") {
      p.moveTo(-s * 1.2, 0);
      p.quadraticCurveTo(0, -s, s * 1.2, 0);
      p.quadraticCurveTo(0, s, -s * 1.2, 0);
      parts.push({ role: "mark", color: mix(color, "#1a3a10", 0.6), line: s * 0.15, path: path((q) => (q.moveTo(-s * 1.1, 0), q.lineTo(s * 0.8, 0))) });
    } else if (shape === "confetti") p.rect(-s * 0.95, -s * 0.48, s * 1.9, s * 0.96);
    else if (shape === "star") {
      for (let i = 0; i < 10; i += 1) p[i ? "lineTo" : "moveTo"](Math.sin((i * Math.PI) / 5) * s * (i % 2 ? 0.5 : 1.15), -Math.cos((i * Math.PI) / 5) * s * (i % 2 ? 0.5 : 1.15));
      p.closePath();
    } else p.rect(-s * 0.6, -s * 0.6, s * 1.2, s * 1.2);
  });
  return { kind: "spark", body, bodyLine, color, parts, pose: { r: s, dir: null, step: 0, mouth: 0, shade: "", frightened: false, flashing: false, shape } };
}

/** The equipped maze's own material as parts on the walls: leaves, icing and candy, or carved blocks. */
export function wallDecor(grid: string[][], tile: number, texture: MazeTexture | undefined): Part[] {
  if (!texture) return [];
  const leaves = [new Path2D(), new Path2D(), new Path2D()];
  const [candy, drops, joints, signs] = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  grid.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c !== "#") return;
      const [px, py, seed] = [x * tile, y * tile, x * 97 + y * 57];
      if (texture === "hedge") {
        for (let i = 0; i < 14; i += 1) {
          const [lx, ly, a] = [px + rnd(seed + i) * tile, py + rnd(seed + i + 20) * tile, rnd(seed + i + 40) * Math.PI];
          const leaf = leaves[i % 3];
          leaf.moveTo(lx + Math.cos(a) * 3.4, ly + Math.sin(a) * 3.4);
          leaf.ellipse(lx, ly, 3.4, 1.9, a, 0, TAU);
        }
      } else if (texture === "icing") {
        const [cx, cy] = [px + tile / 2, py + tile / 2];
        const [dots, r] = (x + y) % 2 ? [candy, 2.8] : [drops, 2.2];
        dots.moveTo(cx + r, cy);
        dots.arc(cx, cy, r, 0, TAU);
      } else {
        const off = y % 2 ? tile / 2 : 0;
        joints.moveTo(px, py + tile / 2);
        joints.lineTo(px + tile, py + tile / 2);
        joints.moveTo(px + off, py);
        joints.lineTo(px + off, py + tile / 2);
        joints.moveTo(px + ((off + tile / 2) % tile), py + tile / 2);
        joints.lineTo(px + ((off + tile / 2) % tile), py + tile);
        if ((x * 5 + y * 3) % 5 === 0) {
          const [cx, cy] = [px + tile / 2, py + tile / 2];
          signs.moveTo(cx - 6, cy);
          signs.quadraticCurveTo(cx, cy - 6.5, cx + 6, cy);
          signs.quadraticCurveTo(cx, cy + 5, cx - 6, cy);
          signs.moveTo(cx + 1.8, cy - 0.4);
          signs.arc(cx, cy - 0.4, 1.8, 0, TAU);
        }
      }
    }),
  );
  if (texture === "hedge") return ["#24561f", "#3f8a32", "#6fb24a"].map((color, i) => ({ role: "mark", color, path: leaves[i] }));
  if (texture === "icing") return [{ role: "mark", color: "#ff6fa8", path: candy }, { role: "mark", color: "#fff6ee", path: drops }];
  return [{ role: "mark", color: "#7a4f24", path: joints, line: 1.1 }, { role: "mark", color: "#4a2a0c", path: signs, line: 1.3 }];
}

/** The doors of the shade house. */
export function gates(grid: string[][], tile: number) {
  const found: Point[] = [];
  grid.forEach((row, y) => row.forEach((c, x) => c === "-" && found.push({ x: (x + 0.5) * tile, y: (y + 0.5) * tile })));
  return found;
}

// ---------------------------------------------------------------------------------------------
// Finished pictures
// ---------------------------------------------------------------------------------------------

export type Sprite = { canvas: HTMLCanvasElement; k: number; half: number };
const sprites = new Map<string, Sprite>();
const MAX_SPRITES = 720;

/** The picture called `key`, made on first use for a square of `half` units around the origin. */
export function sprite(key: string, half: number, k: number, draw: (g: Ctx, k: number) => void): Sprite {
  const name = `${key}|${k}`;
  let found = sprites.get(name);
  if (found) {
    // Put back at the end, so the longest unused picture is first in line to go.
    sprites.delete(name);
  } else {
    const canvas = document.createElement("canvas");
    const middle = Math.ceil(half * k);
    canvas.width = canvas.height = middle * 2;
    const g = canvas.getContext("2d");
    if (g) {
      g.setTransform(k, 0, 0, k, middle, middle);
      g.lineJoin = g.lineCap = "round";
      draw(g, k);
    }
    found = { canvas, k, half: middle };
    if (sprites.size >= MAX_SPRITES) sprites.delete(sprites.keys().next().value!);
  }
  sprites.set(name, found);
  return found;
}

/** Device pixels per unit, the way finished pictures are made. */
export const scaleOf = (ctx: Ctx) => Math.min(3, Math.round(ctx.getTransform().a * 1000) / 1000);

/** Puts a picture down on whole device pixels: a plain copy, sharp and quick. */
export function stamp(ctx: Ctx, s: Sprite, x: number, y: number) {
  const m = ctx.getTransform();
  const ratio = m.a / s.k;
  if (Math.abs(ratio - 1) > 0.01) return ctx.drawImage(s.canvas, x - s.half / s.k, y - s.half / s.k, (s.half * 2) / s.k, (s.half * 2) / s.k);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(s.canvas, Math.round(m.e + x * m.a) - s.half, Math.round(m.f + y * m.a) - s.half);
  ctx.setTransform(m);
}

const widths = new Map<string, number>();

/** Writes with one kept picture per letter, so a score that changes all the time costs nothing. `draw` makes a letter centered on the origin. */
export function lettering(ctx: Ctx, id: string, font: string, text: string, x: number, y: number, size: number, color: string, align: "left" | "center", draw: (g: Ctx, letter: string) => void) {
  const k = scaleOf(ctx);
  const letters = [...text];
  const wide = letters.map((letter) => {
    const key = `${font}|${letter}`;
    let w = widths.get(key);
    if (w === undefined) {
      const before = ctx.font;
      ctx.font = font;
      widths.set(key, (w = ctx.measureText(letter).width));
      ctx.font = before;
    }
    return w;
  });
  let at = align === "left" ? x : x - wide.reduce((sum, w) => sum + w, 0) / 2;
  letters.forEach((letter, i) => {
    if (letter !== " ") stamp(ctx, sprite(`${id}|letter|${letter}|${size}|${color}`, size, k, (g) => draw(g, letter)), at + wide[i] / 2, y);
    at += wide[i];
  });
}

/** A canvas in device pixels of the target, for work on single pixels. */
export function sheet(width: number, height: number, readBack = false) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return { canvas, g: canvas.getContext("2d", { willReadFrequently: readBack })! };
}

// ---------------------------------------------------------------------------------------------
// From technique to scene
// ---------------------------------------------------------------------------------------------

/** One way of making things. Everything is asked for once and kept. */
export type Technique = {
  id: string;
  background: string;
  foreground: string;
  muted: string;
  font: string;
  paint: (g: Ctx, grid: string[][], tile: number) => void;
  /** Makes one figure around the origin. */
  figure: (g: Ctx, k: number, figure: Figure) => void;
  /** How many drawings a shade's hem moves through. */
  hems?: number;
  /** Pictures sit on a grid of this size, like dots on a screen. */
  grid?: number;
  label?: GemScene["label"];
  over?: GemScene["over"];
};

const HEMS = [0, 1, 0, -1];

export function sceneOf(t: Technique, maze: MazeColors, kind: ShadeKind): GemScene {
  const snap = (v: number) => (t.grid ? Math.round(v / t.grid) * t.grid : v);
  const make = (key: string, half: number, k: number, figure: () => Figure) => sprite(`${t.id}|${key}`, half, k, (g) => t.figure(g, k, figure()));
  const gemSprite = (k: number, r: number, dir: Dir, mouth: number, c: GemColors, step: number) =>
    make(`gem|${r.toFixed(1)}|${dir}|${mouth}|${c.mid}${c.edge}${c.pattern ?? ""}${c.shimmer}|${step}`, r * 1.7, k, () => gemFigure(r, dir, mouth, c, step));
  const shadeSprite = (k: number, s: Pick<WorldShade, "r" | "color" | "dir" | "frightened" | "flashing" | "eyesOnly">, wave: number) =>
    make(`shade|${s.r.toFixed(1)}|${kind}|${s.eyesOnly ? "" : s.color}|${s.frightened ? "" : s.dir}|${wave}|${s.flashing}|${s.eyesOnly}`, s.r * 1.75, k, () => shadeFigure(s.r, s.color, kind, s.dir, wave, s.frightened, s.flashing, s.eyesOnly));
  const mazeKey = `${maze.background}${maze.wall}${maze.glimmer}${maze.foreground}`;
  const waveOf = (now: number, id: number) => (t.hems === 2 ? Math.floor(now / 240 + id * 0.5) % 2 : HEMS[Math.floor(now / 110 + id) % 4]);
  return {
    background: t.background,
    foreground: t.foreground,
    muted: t.muted,
    font: t.font,
    label: t.label,
    over: t.over,
    paint: (g, grid, tile) => t.paint(g, grid, tile),
    glimmer(ctx, x, y, now, animate) {
      const glint = animate && Math.sin(now / 260 + x * 0.13 + y * 0.055) > 0.93;
      stamp(ctx, make(`glimmer|${mazeKey}|${glint}`, 8, scaleOf(ctx), () => glimmerFigure(3.5, maze.glimmer, glint)), snap(x), snap(y));
    },
    prism(ctx, x, y, now, animate) {
      const step = animate ? Math.floor(now / (900 * TAU) * PRISM_STEPS) % PRISM_STEPS : 0;
      stamp(ctx, make(`prism|${mazeKey}|${step}`, 13, scaleOf(ctx), () => prismFigure(8, maze, step)), snap(x), snap(y));
    },
    gem(ctx, gem, now, animate) {
      const c = gem.colors;
      let mouth = 0;
      MOUTHS.forEach((m, i) => Math.abs(m - gem.open) < Math.abs(MOUTHS[mouth] - gem.open) && (mouth = i));
      const step = !animate ? 0 : c.shimmer ? 1 + (Math.floor(now / 360) % 12) : Math.floor(now / (c.pattern === "galaxy" ? 520 : 200)) % PATTERN_STEPS[c.pattern ?? ""];
      stamp(ctx, gemSprite(scaleOf(ctx), gem.r, gem.dir, mouth, c, step), snap(gem.x), snap(gem.y));
    },
    shade(ctx, s, now, animate) {
      const shiver = s.frightened && animate ? Math.sin(now / 28 + s.id) * 0.5 : 0;
      stamp(ctx, shadeSprite(scaleOf(ctx), s, animate && !s.eyesOnly ? waveOf(now, s.id) : 0), snap(s.x + shiver), snap(s.y));
    },
    spark(ctx, shape, x, y, size, color, life, spin) {
      const k = scaleOf(ctx);
      const pic = make(`spark|${shape}|${color}`, 8, k, () => sparkFigure(shape, shape === "square" ? 3.4 : 4.2, color));
      const upright = shape === "heart" || shape === "note" || shape === "coin" || t.grid;
      const w = (pic.half / k) * Math.min(1.15, 0.55 + size * 0.16);
      ctx.save();
      ctx.globalAlpha *= Math.min(1, (1 - life) * 1.8);
      ctx.translate(snap(x), snap(y));
      if (t.grid) ctx.imageSmoothingEnabled = false;
      else if (!upright) ctx.rotate(spin + life * 3);
      const flat = t.grid ? 1 : shape === "coin" ? Math.max(0.15, Math.abs(Math.cos(life * 14 + spin))) : shape === "confetti" ? Math.max(0.2, Math.abs(Math.cos(life * 12 + spin))) : 1;
      const s = t.grid ? pic.half / k : w;
      ctx.drawImage(pic.canvas, -s * (shape === "coin" ? flat : 1), -s * (shape === "confetti" ? flat : 1), s * 2 * (shape === "coin" ? flat : 1), s * 2 * (shape === "confetti" ? flat : 1));
      ctx.restore();
    },
    warm(k, colors, shades) {
      const jobs: (() => void)[] = [];
      const r = 24 * 0.42;
      const dirs: Dir[] = ["left", "right", "up", "down"];
      const waves = t.hems === 2 ? [0, 1] : [0, 1, -1];
      for (const dir of dirs) {
        for (const color of shades) for (const wave of waves) jobs.push(() => shadeSprite(k, { r, color, dir, frightened: false, flashing: false }, wave));
        for (let mouth = 0; mouth < MOUTHS.length; mouth += 1) {
          const steps = colors.shimmer ? 12 : PATTERN_STEPS[colors.pattern ?? ""];
          for (let step = 0; step < steps; step += 1) jobs.push(() => gemSprite(k, r, dir, mouth, colors, colors.shimmer ? step + 1 : step));
        }
        jobs.push(() => shadeSprite(k, { r, color: "", dir, frightened: false, flashing: false, eyesOnly: true }, 0));
      }
      for (const wave of waves) for (const flashing of [false, true]) jobs.push(() => shadeSprite(k, { r, color: flashing ? FEAR_FLASH : FEAR, dir: null, frightened: true, flashing }, wave));
      for (let step = 0; step < PRISM_STEPS; step += 1) jobs.push(() => make(`prism|${mazeKey}|${step}`, 13, k, () => prismFigure(8, maze, step)));
      return jobs;
    },
  };
}
