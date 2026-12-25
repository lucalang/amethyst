import { mix, toRgb } from "./engine";
import { depthOf } from "./gem-chase-clay";
import { gates, rnd, sheet, wallDecor, wallPath, type Ctx, type Figure, type MazeColors, type Technique } from "./gem-chase-figures";

/**
 * Roman Mosaic for Gem Chase, laid the way the Romans laid their finest floors (opus vermiculatum): rows of small cut
 * stones follow every outline, and each stone is trimmed until it fits its neighbours.
 */

type Rgb = [number, number, number];
type Stone = { x: number; y: number; tx: number; ty: number; region: number; row: number; long: number; wide: number; seed: number };
/** How the stones of one region are cut: row height, stone length and grout, in units. */
type Cut = { row: number; long: number };

/** Lays rows of stones along the outlines of the regions. Region 0 stays bare. */
function layStones(region: Uint8Array, w: number, h: number, cuts: Record<number, Cut>, k: number) {
  const depth = depthOf((i) => {
    const x = i % w;
    const own = region[i];
    return own > 0 && (x === 0 || region[i - 1] === own) && (x === w - 1 || region[i + 1] === own) && (i < w || region[i - w] === own) && (i >= w * (h - 1) || region[i + w] === own);
  }, w, h);
  const stones: Stone[] = [];
  const cell = Math.max(2, Math.min(...Object.values(cuts).map((c) => c.row)) * k);
  const across = Math.ceil(w / cell) + 1;
  const near = new Map<number, Stone[]>();
  const crowded = (x: number, y: number, own: number, limit: number) => {
    const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)];
    for (let j = -2; j <= 2; j += 1)
      for (let i = -2; i <= 2; i += 1)
        for (const s of near.get((cy + j) * across + cx + i) ?? []) if (s.region === own && (s.x - x) ** 2 + (s.y - y) ** 2 < limit * limit) return true;
    return false;
  };
  const slope = (x: number, y: number): [number, number] => {
    const i = y * w + x;
    const d = 2;
    const gx = depth[i + Math.min(d, w - 1 - x)] - depth[i - Math.min(d, x)];
    const gy = depth[i + Math.min(d, h - 1 - y) * w] - depth[i - Math.min(d, y) * w];
    const long = Math.hypot(gx, gy);
    return long < 0.2 ? [0, 0] : [gx / long, gy / long];
  };
  const put = (x: number, y: number, own: number, row: number, cut: Cut) => {
    const [gx, gy] = slope(Math.floor(x), Math.floor(y));
    const seed = stones.length + 1;
    const turn = (rnd(seed * 3.1) - 0.5) * 0.16;
    const [nx, ny] = gx || gy ? [gx, gy] : [0, 1];
    const s: Stone = { x, y, tx: -ny + nx * turn, ty: nx + ny * turn, region: own, row, long: cut.long * k * (0.9 + rnd(seed * 1.7) * 0.25), wide: cut.row * k, seed };
    stones.push(s);
    const at = Math.floor(y / cell) * across + Math.floor(x / cell);
    const list = near.get(at);
    if (list) list.push(s);
    else near.set(at, [s]);
  };
  const walk = (sx: number, sy: number, own: number, row: number, cut: Cut, side: number) => {
    const goal = (row + 0.5) * cut.row * k;
    let [x, y, px, py] = [sx, sy, 0, 0];
    for (let guard = 0; guard < 3000; guard += 1) {
      const [gx, gy] = slope(Math.floor(x), Math.floor(y));
      let [tx, ty] = [-gy * side, gx * side];
      if (!tx && !ty) [tx, ty] = [px, py];
      if (tx * px + ty * py < -0.2) [tx, ty] = [-tx, -ty];
      const step = cut.long * k * (0.94 + rnd(stones.length * 2.3) * 0.2);
      x += tx * step;
      y += ty * step;
      for (let i = 0; i < 2; i += 1) {
        const [fx, fy] = [Math.floor(x), Math.floor(y)];
        if (fx < 0 || fy < 0 || fx >= w || fy >= h) return;
        const [ax, ay] = slope(fx, fy);
        const off = goal - depth[fy * w + fx];
        x += ax * off;
        y += ay * off;
      }
      const [fx, fy] = [Math.floor(x), Math.floor(y)];
      if (fx < 0 || fy < 0 || fx >= w || fy >= h || region[fy * w + fx] !== own) return;
      if (Math.abs(depth[fy * w + fx] - goal) > cut.row * k * 0.6 || crowded(x, y, own, cut.long * k * 0.74)) return;
      put(x, y, own, row, cut);
      [px, py] = [tx, ty];
    }
  };
  const last = Math.ceil(Math.max(w, h) / cell);
  for (let row = 0; row < last; row += 1) {
    let any = false;
    for (let i = 0; i < depth.length; i += 1) {
      const cut = cuts[region[i]];
      if (!cut || depth[i] < row * cut.row * k) continue;
      any = true;
      if (Math.abs(depth[i] - (row + 0.5) * cut.row * k) > 0.71) continue;
      const [x, y] = [(i % w) + 0.5, Math.floor(i / w) + 0.5];
      if (crowded(x, y, region[i], cut.long * k * 0.8)) continue;
      put(x, y, region[i], row, cut);
      walk(x, y, region[i], row, cut, 1);
      walk(x, y, region[i], row, cut, -1);
    }
    if (!any) break;
  }
  return { stones, depth };
}

/** Paints the stones: each dot belongs to the stone it is closest to, with grout where two are equally close. */
function setStones(g: Ctx, region: Uint8Array, w: number, h: number, k: number, cuts: Record<number, Cut>, color: (s: Stone) => Rgb, grout: Rgb, seam: number) {
  const { stones, depth } = layStones(region, w, h, cuts, k);
  const owner = new Int32Array(w * h).fill(-1);
  const best = new Float32Array(w * h).fill(9);
  const second = new Float32Array(w * h).fill(9);
  stones.forEach((s, n) => {
    const reach = Math.ceil(s.long * 0.95);
    const [cx, cy] = [Math.floor(s.x), Math.floor(s.y)];
    for (let y = Math.max(0, cy - reach); y <= Math.min(h - 1, cy + reach); y += 1)
      for (let x = Math.max(0, cx - reach); x <= Math.min(w - 1, cx + reach); x += 1) {
        const i = y * w + x;
        if (region[i] !== s.region) continue;
        const [dx, dy] = [x + 0.5 - s.x, y + 0.5 - s.y];
        const m = Math.max(Math.abs(dx * s.tx + dy * s.ty) / s.long, Math.abs(dy * s.tx - dx * s.ty) / s.wide) * 2;
        if (m < best[i]) {
          second[i] = best[i];
          best[i] = m;
          owner[i] = n;
        } else if (m < second[i]) second[i] = m;
      }
  });
  const image = g.createImageData(w, h);
  const px = image.data;
  const tones = stones.map(color);
  const half = (seam * k) / 2;
  const bevel = Math.max(1, 0.62 * k);
  for (let i = 0; i < owner.length; i += 1) {
    if (!region[i]) continue;
    const o = i * 4;
    px[o + 3] = 255;
    const n = owner[i];
    const grit = rnd(i * 0.37) * 10 - 5;
    if (n < 0 || best[i] > 1.75) {
      for (let c = 0; c < 3; c += 1) px[o + c] = grout[c] + grit;
      continue;
    }
    const s = stones[n];
    const edge = Math.min(((second[i] - best[i]) * s.wide) / 4, depth[i] - 0.5);
    const on = Math.max(0, Math.min(1, edge - half + 0.5));
    const [dx, dy] = [(i % w) + 0.5 - s.x, Math.floor(i / w) + 0.5 - s.y];
    // Cut edges face the light or turn away from it; the top is slightly uneven and veined.
    const rim = Math.max(0, 1 - (edge - half) / bevel);
    const facing = (-dx * 0.6 - dy * 0.8) / (s.wide * 0.5);
    const tilt = (dx * (rnd(s.seed) - 0.5) + dy * (rnd(s.seed + 5) - 0.5)) / s.wide;
    const vein = Math.sin((dx + dy * 0.6) * (2.2 / k) + s.seed) * 0.03;
    const light = Math.max(-0.5, Math.min(0.5, facing * 0.34)) * rim + tilt * 0.2 + vein;
    for (let c = 0; c < 3; c += 1) {
      const tone = tones[n][c];
      const lit = light > 0 ? tone + (255 - tone) * light : tone * (1 + light);
      px[o + c] = (lit + grit * 0.5) * on + (grout[c] + grit) * (1 - on);
    }
  }
  g.putImageData(image, 0, 0);
}

const spread = ([r, g, b]: Rgb, seed: number, much: number): Rgb => {
  const t = (rnd(seed * 5.3) - 0.5) * much;
  const warm = (rnd(seed * 7.9) - 0.5) * much * 0.3;
  const on = (v: number, by: number) => (by > 0 ? v + (255 - v) * by : v * (1 + by));
  return [on(r, t + warm), on(g, t), on(b, t - warm)];
};

/** Stone and glass: strong colors keep their hue but lose the glow. */
const stoneTone = (color: string): Rgb => toRgb(mix(color, "#8a7a66", 0.12));

export function mosaic(maze: MazeColors): Technique {
  const ground = mix(mix(maze.background, "#8d8272", 0.12), maze.floor, 0.06);
  const bed = mix(maze.background, "#4b4036", 0.25);
  const surface = mix(mix(maze.surface, "#a89a86", 0.08), maze.wall, 0.24);
  return {
    id: "mosaic",
    background: mix(maze.background, "#000000", 0.2),
    foreground: maze.foreground,
    muted: mix(maze.foreground, maze.background, 0.35),
    font: "'Trajan Pro', 'Cinzel', 'Palatino Linotype', Palatino, Georgia, serif",
    hems: 2,
    paint(g, grid, tile) {
      const [cols, rows] = [grid[0].length, grid.length];
      const k = Math.min(2, g.getTransform().a);
      const { canvas, g: s } = sheet(cols * tile * k, rows * tile * k, true);
      const [w, h] = [canvas.width, canvas.height];
      // A plan in flat colors: which dots are wall, and what is painted on them.
      s.setTransform(k, 0, 0, k, 0, 0);
      s.fillStyle = "#fff";
      s.fill(wallPath(grid, tile, 1.6, 3.5));
      const plan = s.getImageData(0, 0, w, h).data;
      const region = new Uint8Array(w * h);
      for (let i = 0; i < region.length; i += 1) {
        const c = grid[Math.min(rows - 1, Math.floor(i / w / k / tile))][Math.min(cols - 1, Math.floor((i % w) / k / tile))];
        region[i] = plan[i * 4 + 3] > 127 ? 1 : c === " " ? 3 : 2;
      }
      s.clearRect(0, 0, w, h);
      const all = wallDecor(grid, tile, maze.texture);
      // Carved blocks: the stones already are the joints, only the signs are laid on top.
      const decor = all.filter((part) => !part.line);
      const signs = all.filter((part) => part.line).at(-1);
      for (const part of decor) {
        s.fillStyle = part.color;
        s.fill(part.path);
      }
      const painted = decor.length ? s.getImageData(0, 0, w, h).data : null;
      const [edge, inner, middle, plain, shade, dark] = [maze.wall, surface, mix(surface, maze.wall, 0.42), ground, mix(ground, "#000000", 0.38), mix(maze.background, "#000000", 0.25)].map(stoneTone);
      const spark = stoneTone(mix(ground, maze.floor, 0.3));
      setStones(
        s,
        region,
        w,
        h,
        k,
        { 1: { row: 3.45, long: 3.9 }, 2: { row: 4.45, long: 4.9 }, 3: { row: 6, long: 6.4 } },
        (stone) => {
          const seed = stone.seed;
          if (stone.region === 3) return spread(dark, seed, 0.2);
          if (stone.region === 2) return spread(stone.row === 0 ? shade : rnd(seed * 1.3) > 0.93 ? spark : plain, seed, 0.17);
          // The first row draws the outline, the heart of the wall carries a quieter line.
          if (stone.row === 0) return spread(edge, seed, 0.2);
          const at = (Math.floor(stone.y) * w + Math.floor(stone.x)) * 4;
          if (painted && painted[at + 3] > 90) return spread([painted[at], painted[at + 1], painted[at + 2]], seed, 0.2);
          return spread(stone.row >= 2 && !painted && stone.seed % 2 ? middle : inner, seed, 0.3);
        },
        toRgb(bed),
        0.62,
      );
      g.drawImage(canvas, 0, 0, cols * tile, rows * tile);
      if (signs) {
        g.lineCap = "butt";
        for (const [width, color] of [[3, mix(surface, "#fff0c8", 0.35)], [1.9, signs.color]] as const) {
          g.strokeStyle = color;
          g.lineWidth = width;
          g.setLineDash(width > 2 ? [] : [2.4, 0.45]);
          g.stroke(signs.path);
        }
        g.setLineDash([]);
      }
      for (const p of gates(grid, tile)) for (let i = 0; i < 5; i += 1) cutStone(g, (q) => q.rect(p.x - tile / 2 + 1 + i * 4.5, p.y - 2.2, 4, 4.4), mix(maze.foreground, "#8a7a66", rnd(i + p.x) * 0.3), bed, 0.5);
    },
    figure: (g, k, figure) => mosaicFigure(g, k, figure, mix(maze.background, "#000000", 0.35)),
  };
}

/** One larger stone cut to a shape of its own, for eyes, pellets and sparks. */
function cutStone(g: Ctx, shape: (p: Path2D) => void, color: string, bed: string, rim: number) {
  const p = new Path2D();
  shape(p);
  g.save();
  g.lineJoin = "round";
  g.strokeStyle = bed;
  g.lineWidth = rim * 2;
  g.stroke(p);
  g.fillStyle = color;
  g.fill(p);
  g.clip(p);
  g.lineWidth = 1.1;
  g.strokeStyle = "rgba(255, 255, 255, 0.5)";
  g.translate(0.35, 0.4);
  g.stroke(p);
  g.strokeStyle = "rgba(0, 0, 0, 0.35)";
  g.translate(-0.7, -0.8);
  g.stroke(p);
  g.restore();
}

function mosaicFigure(g: Ctx, k: number, { kind, body, bodyLine, color, parts, pose }: Figure, bed: string) {
  const { width: w, height: h } = g.canvas;
  const m = g.getTransform();
  const { r } = pose;
  if (kind === "gem" || kind === "shade") {
    if (body) {
      const plan = sheet(w, h, true);
      plan.g.setTransform(m);
      plan.g.lineJoin = plan.g.lineCap = "round";
      plan.g.fillStyle = color;
      plan.g.fill(body);
      const mask = plan.g.getImageData(0, 0, w, h).data;
      const region = new Uint8Array(w * h);
      for (let i = 0; i < region.length; i += 1) region[i] = mask[i * 4 + 3] > 127 ? 1 : 0;
      for (const p of parts) {
        if (p.role !== "tone") continue;
        plan.g.fillStyle = p.color;
        plan.g.fill(p.path);
      }
      const base = plan.g.getImageData(0, 0, w, h).data;
      plan.g.clearRect(-50, -50, 100, 100);
      for (const p of parts) {
        if (p.role !== "mark") continue;
        plan.g.fillStyle = plan.g.strokeStyle = p.color;
        plan.g.lineWidth = Math.max(1.5, p.line ?? 0);
        if (p.line) plan.g.stroke(p.path);
        else plan.g.fill(p.path);
      }
      const marks = plan.g.getImageData(0, 0, w, h).data;
      // Where a mark crosses a good part of a stone, the whole stone takes its color.
      const read = (data: Uint8ClampedArray, s: Stone, need: number): Rgb | null => {
        const sum = [0, 0, 0, 0];
        const reach = Math.max(1, Math.round(s.wide * 0.3));
        for (let y = -reach; y <= reach; y += 1)
          for (let x = -reach; x <= reach; x += 1) {
            const at = ((Math.floor(s.y) + y) * w + Math.floor(s.x) + x) * 4;
            const a = (data[at + 3] ?? 0) / 255;
            for (let c = 0; c < 3; c += 1) sum[c] += (data[at + c] ?? 0) * a;
            sum[3] += a;
          }
        return sum[3] < need * (reach * 2 + 1) ** 2 ? null : [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]];
      };
      const stones = sheet(w, h, true);
      const own = toRgb(color);
      const shadeOf = toRgb(mix(color, "#160a1e", 0.26));
      setStones(stones.g, region, w, h, k, { 1: { row: r * 0.255, long: r * 0.285 } }, (s) => spread(read(marks, s, 0.3) ?? (kind === "shade" && s.row === 0 && (s.x + s.y * 1.4) / k > ((w + h * 1.4) / k) * 0.56 ? shadeOf : (read(base, s, 0.2) ?? own)), s.seed, 0.26), toRgb(mix(bed, color, 0.35)), 0.34);
      g.strokeStyle = bed;
      g.lineWidth = 2;
      g.stroke(body);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(stones.canvas, 0, 0);
      g.restore();
    }
  } else if (body && kind === "prism") {
    // Four triangles, each of small stones around the middle.
    parts.forEach((p, i) => {
      const turn = (pose.step / 20) * Math.PI * 2 + (i * Math.PI) / 2;
      const at = (u: number, v: number): [number, number] => [(Math.cos(turn) * u - Math.sin(turn) * v) * r, (Math.sin(turn) * u + Math.cos(turn) * v) * r];
      const piece = (points: [number, number][], tone: string) => cutStone(g, (q) => (points.forEach(([u, v], n) => q[n ? "lineTo" : "moveTo"](...at(u, v))), q.closePath()), tone, bed, 0.5);
      piece([[0.04, 0.04], [0.5, 0.04], [0.04, 0.5]], mix(p.color, "#8a7a66", 0.05));
      piece([[0.58, 0.04], [1, 0.03], [0.52, 0.5], [0.33, 0.29]], mix(p.color, "#ffffff", 0.12));
      piece([[0.04, 0.58], [0.29, 0.33], [0.48, 0.54], [0.03, 1]], mix(p.color, "#8a7a66", 0.16));
    });
  } else if (body) {
    if (bodyLine) {
      g.strokeStyle = bed;
      g.lineWidth = bodyLine + 1;
      g.stroke(body);
      g.setLineDash([bodyLine * 1.1, bodyLine * 0.3]);
      g.lineCap = "butt";
      g.strokeStyle = mix(color, "#8a7a66", 0.08);
      g.lineWidth = bodyLine;
      g.stroke(body);
      g.setLineDash([]);
    } else cutStone(g, (p) => p.addPath(body), mix(color, "#8a7a66", 0.08), bed, 0.6);
    for (const p of parts) {
      g.fillStyle = g.strokeStyle = p.color;
      if (p.role === "mouth") {
        g.globalAlpha = 0.85;
        g.lineWidth = 0.7;
        g.stroke(p.path);
        g.globalAlpha = 1;
      } else if (p.line) {
        g.lineWidth = p.line;
        g.stroke(p.path);
      } else g.fill(p.path);
    }
  }
  if (kind !== "shade") return;
  for (const p of parts) {
    if (p.role === "trim") cutStone(g, (q) => q.addPath(p.path), p.color, bed, 0.6);
    else if (p.role === "eye") cutStone(g, (q) => q.addPath(p.path), "#fbf4e4", bed, 0.7);
    else if (p.role === "pupil") cutStone(g, (q) => q.addPath(p.path), p.color, pose.frightened ? bed : "#fbf4e4", pose.frightened ? 0.6 : 0.1);
    else if (p.role === "mouth") {
      g.lineJoin = "miter";
      g.lineCap = "butt";
      g.strokeStyle = bed;
      g.lineWidth = (p.line ?? 1) + 1.3;
      g.stroke(p.path);
      g.strokeStyle = p.color;
      g.lineWidth = p.line ?? 1;
      g.setLineDash([2, 0.35]);
      g.stroke(p.path);
      g.setLineDash([]);
    }
  }
}
