import { mix, toRgb } from "./engine";
import { GROUT } from "./snake-art";
import { HALF, SECOND, markAt, markFinder, poseFinder } from "./snake-marks";
import type { BodySpec, HeadSpec, SnakeTheme } from "./snake-look";

/**
 * Roman mosaic for Snake: every surface is laid from single stones. On the snake and on the pieces the stones run along
 * the outline in courses, each with its own tone; the floor is laid in uneven rows whose stones take the map's colors.
 */

type Ctx = CanvasRenderingContext2D;
const rnd = (n: number) => (Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0) / 4294967296;

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/** The middle of the current path and its average radius, in the drawing's own units. */
function measure(ctx: Ctx, shape: () => void) {
  shape();
  const m = ctx.getTransform();
  let [n, sx, sy] = [0, 0, 0];
  for (let y = -58; y <= 58; y += 4)
    for (let x = -58; x <= 58; x += 4) {
      if (!ctx.isPointInPath(m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f)) continue;
      n += 1;
      sx += x;
      sy += y;
    }
  return n ? { x: sx / n, y: sy / n, r: Math.sqrt((n * 16) / Math.PI) } : { x: 0, y: 0, r: 8 };
}

/** Fills a shape with courses of stones that follow its outline, from the lit side to the shaded one. */
export function stoneShape(ctx: Ctx, shape: () => void, base: string, shade: string, stone = 8.5) {
  const { x, y, r } = measure(ctx, shape);
  const t = Math.min(stone, Math.max(4.2, r * 0.52));
  const gap = t * 0.17;
  ctx.save();
  shape();
  ctx.fillStyle = mix(shade, GROUT, 0.72);
  ctx.fill();
  shape();
  ctx.clip();
  // Three tones take turns along each course, and all of them turn darker toward the lower right.
  const lights = [0.1, 0.32, -0.08].map((k) => {
    const g = ctx.createLinearGradient(x - r * 0.75, y - r * 0.85, x + r * 0.75, y + r * 0.85);
    const at = (color: string, more: number) => (k + more > 0 ? mix(color, "#fff6dc", k + more) : mix(color, "#2a1a14", -(k + more)));
    g.addColorStop(0, at(base, 0.16));
    g.addColorStop(0.48, at(base, 0));
    g.addColorStop(0.78, at(mix(base, shade, 0.7), 0));
    g.addColorStop(1, at(shade, -0.04));
    return g;
  });
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  ctx.lineWidth = t - gap;
  const long = t * 1.12;
  const beat = long + gap;
  for (let ring = 0; ring < 14; ring += 1) {
    const s = 1 - ((ring + 0.5) * t) / r;
    if (s * r < t * 0.42) {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(t * 0.36, s * r + t * 0.3), 0, Math.PI * 2);
      ctx.fillStyle = lights[1];
      ctx.fill();
      break;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.translate(-x, -y);
    shape();
    ctx.restore();
    lights.forEach((light, i) => {
      ctx.setLineDash([long, gap + beat * 2]);
      ctx.lineDashOffset = -(i * beat + ring * beat * 1.4);
      ctx.strokeStyle = light;
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Floor
// ---------------------------------------------------------------------------

const UNDER = [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]] as const;

/** Lays stones over a painted floor. Each takes one color from the picture below it, so small scenery becomes stones too. */
export function layFloor(b: Ctx, x: number, y: number, w: number, h: number, cell: number, plain: string[]) {
  const m = b.getTransform();
  const [left, top] = [Math.round(m.e + x * m.a), Math.round(m.f + y * m.a)];
  const [wide, tall] = [Math.round(w * m.a), Math.round(h * m.a)];
  const { data } = b.getImageData(left, top, wide, tall);
  const floor = plain.map(toRgb);
  const size = Math.max(4.5, (cell * m.a) / 6);
  const gap = Math.max(0.8, size * 0.13);
  const sample = (px: number, py: number) => {
    const i = (Math.min(tall - 1, Math.max(0, Math.round(py))) * wide + Math.min(wide - 1, Math.max(0, Math.round(px)))) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  /** How far a color is from the bare floor. */
  const odd = (c: number[]) => Math.min(...floor.map((f) => Math.abs(c[0] - f[0]) + Math.abs(c[1] - f[1]) + Math.abs(c[2] - f[2])));
  b.save();
  b.setTransform(1, 0, 0, 1, left, top);
  const bed = b.createLinearGradient(0, 0, 0, tall);
  bed.addColorStop(0, mix(plain[1], GROUT, 0.26));
  bed.addColorStop(1, mix(plain[1], GROUT, 0.32));
  b.fillStyle = bed;
  b.fillRect(0, 0, wide, tall);
  let n = 0;
  const rows = Math.ceil(tall / size);
  for (let row = 0; row < rows; row += 1) {
    const y0 = row * size;
    // Rows wander a little, as if set by hand.
    const sway = (px: number) => Math.sin(px / (size * 9) + row * 0.7) * size * 0.12;
    for (let px = -rnd(row * 31) * size; px < wide; ) {
      n += 1;
      const len = size * (0.78 + rnd(n) * 0.55);
      const [cx, cy] = [px + len / 2, y0 + size / 2];
      let color = [0, 0, 0];
      const inside = Math.min(cx, wide - cx, y0, tall - y0) > cell * m.a;
      if (!inside) color = sample(cx, cy);
      else for (const [dx, dy] of UNDER) sample(cx + dx * len, cy + dy * size).forEach((v, i) => (color[i] += v / UNDER.length));
      let far = odd(color);
      // Scenery thinner than a stone still claims it when it crosses it near the middle.
      if (far < 60)
        for (const [dx, dy] of [[-0.28, -0.2], [0.28, -0.2], [-0.28, 0.2], [0.28, 0.2], [0, 0.3], [0, -0.3]]) {
          const other = sample(cx + dx * len, cy + dy * size);
          const d = odd(other);
          if (d > far + 40) [color, far] = [other, d];
        }
      const v = (rnd(n * 7 + 3) - 0.5) * 2;
      const k = 1 + v * 0.045;
      const warm = (rnd(n * 13) - 0.5) * 6;
      b.fillStyle = `rgb(${Math.round(color[0] * k + warm)} ${Math.round(color[1] * k)} ${Math.round(color[2] * k - warm)})`;
      const j = (q: number) => (rnd(n * 17 + q) - 0.5) * size * 0.16;
      const [x0, x1] = [px + gap / 2, px + len - gap / 2];
      const [a, c] = [y0 + gap / 2, y0 + size - gap / 2];
      b.beginPath();
      b.moveTo(x0 + j(1), a + sway(x0) + j(2));
      b.lineTo(x1 + j(3), a + sway(x1) + j(4));
      b.lineTo(x1 + j(5), c + sway(x1) + j(6));
      b.lineTo(x0 + j(7), c + sway(x0) + j(8));
      b.fill();
      // A chipped, light upper edge on every other stone.
      if (rnd(n * 19) > 0.5) {
        b.fillStyle = "rgb(255 250 235 / 0.2)";
        b.fillRect(x0 + size * 0.08, a + sway(cx) + size * 0.06, x1 - x0 - size * 0.16, size * 0.16);
      }
      px += len;
    }
  }
  b.restore();
}

/** The border every Roman floor has: two strands plaited between straight lines, in the map's own colors. Laid in stone afterwards. */
export function braid(b: Ctx, x: number, y: number, w: number, h: number, u: number, theme: SnakeTheme) {
  const { board, decor, rim, wrapRim, check } = theme.ground;
  const pale = mix(board, "#fff6dc", 0.72);
  const strands = [mix(wrapRim, "#ffffff", 0.08), theme.ground.kind === "tufts" ? "#c9543a" : mix(decor, rim, decor === "#ffffff" ? 0.45 : 0.12)];
  b.save();
  b.beginPath();
  b.rect(x - u, y - u, w + 2 * u, h + 2 * u);
  b.rect(x, y, w, h);
  b.fillStyle = mix(rim, "#241a1c", 0.35);
  b.fill("evenodd");
  b.lineJoin = "miter";
  for (const [off, wide, color] of [[0.09, 0.17, pale], [0.91, 0.17, pale]] as const) {
    b.strokeStyle = color;
    b.lineWidth = u * wide;
    b.strokeRect(x - off * u, y - off * u, w + 2 * off * u, h + 2 * off * u);
  }
  // One round of the board, with the phase running through every side.
  const sides = [[x - u / 2, y - u / 2, 1, 0, w + u], [x + w + u / 2, y - u / 2, 0, 1, h + u], [x + w + u / 2, y + h + u / 2, -1, 0, w + u], [x - u / 2, y + h + u / 2, 0, -1, h + u]];
  for (const [sx, sy, dx, dy, long] of sides) {
    const turns = Math.round(long / (u * 1.5));
    for (const [s, color] of strands.entries()) {
      for (const [wide, tone] of [[0.36, mix(rim, "#241a1c", 0.35)], [0.24, color]] as const) {
        b.beginPath();
        for (let t = 0; t <= 1.0001; t += 1 / (turns * 14)) {
          const side = Math.sin(t * turns * Math.PI * 2 + s * Math.PI) * u * 0.21;
          b.lineTo(sx + dx * t * long - dy * side, sy + dy * t * long + dx * side);
        }
        b.strokeStyle = tone;
        b.lineWidth = u * wide;
        b.stroke();
      }
    }
    for (let k = 0; k < turns * 2; k += 1) {
      const at = ((k + 0.5) / (turns * 2)) * long;
      b.beginPath();
      b.arc(sx + dx * at, sy + dy * at, u * 0.1, 0, Math.PI * 2);
      b.fillStyle = mix(check, "#fff6dc", 0.6);
      b.fill();
    }
  }
  b.restore();
}

/** The frame: a course of stones between two lines of grout. */
export function stoneRim(ctx: Ctx, color: string) {
  ctx.strokeStyle = mix(color, GROUT, 0.75);
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.lineWidth = 3;
  for (const [i, tone] of [mix(color, "#fff0d0", 0.34), mix(color, "#fff0d0", 0.14), color].entries()) {
    ctx.setLineDash([5.4, 0.9 + 12.6]);
    ctx.lineDashOffset = -i * 6.3;
    ctx.strokeStyle = tone;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
}

// ---------------------------------------------------------------------------
// Snake
// ---------------------------------------------------------------------------

/** Stones in one cell's length, and how they shift from the lit to the shaded side. */
const PER_CELL = 5;
const TONES = 6;
const toneOf = (color: string, k: number) => {
  const step = [-0.3, -0.16, -0.04, 0.08, 0.2, 0.36][k];
  return step < 0 ? mix(color, "#2a1610", -step) : mix(color, "#fff4d6", step);
};

/** Pushes a marking away from the body color, so it still reads between stones of uneven tone. */
const apart = (mark: string, body: string) => {
  const sum = (c: string) => toRgb(c).reduce((s, v) => s + v, 0);
  const d = sum(mark) - sum(body);
  return Math.abs(d) > 190 ? mark : mix(mark, d < 0 ? "#1c1008" : "#fff6dc", 0.24);
};

/** Courses of stones along the body. They keep their place on the floor while the snake moves on, like its markings. */
export function mosaicBody(ctx: Ctx, spec: BodySpec) {
  const { path, px, cell, sections, neck, colors, ghost, theme, now, moving } = spec;
  const origin = px({ x: 0, y: 0 });
  const pose = poseFinder(path);
  const find = markFinder(spec.marks);
  const phase = spec.marks.length ? spec.marks[0].d % 1 : 0;
  const gap = Math.max(0.55, cell * 0.018) / cell;
  const second = SECOND[theme.skin.pattern];
  const batches: number[][] = Array.from({ length: 6 * TONES }, () => []);
  const radius = (d: number) => {
    let r = d > neck ? HALF * (1 - 0.5 * ((d - neck) / (path.total - neck || 1))) : HALF;
    for (const s of spec.swallows) if (Math.abs(d - s) < 0.43) r = Math.max(r, Math.sqrt(0.187 - (d - s) ** 2));
    return r;
  };
  for (const sec of sections) {
    const first = Math.ceil((sec.from - phase) * PER_CELL - 0.3);
    const last = Math.floor((sec.to - phase) * PER_CELL + 0.3);
    for (let i = first; i < last; i += 1) {
      const [d0, d1] = [Math.max(sec.from, phase + i / PER_CELL), Math.min(sec.to, phase + (i + 1) / PER_CELL)];
      if (d1 - d0 < 0.05) continue;
      const mid = (d0 + d1) / 2;
      const [a, b] = [pose(d0 + gap), pose(d1 - gap)];
      const [ra, rb] = [radius(d0), radius(d1)];
      const lanes = ra > 0.25 ? 4 : 3;
      const mark = find(mid);
      const [nx, ny] = [-(a.ty + b.ty) / 2, (a.tx + b.tx) / 2];
      const id = (mark?.id ?? 0) * PER_CELL + (i % PER_CELL) + 9;
      for (let lane = 0; lane < lanes; lane += 1) {
        const [u, v] = [(lane / lanes) * 2 - 1, ((lane + 1) / lanes) * 2 - 1];
        const mark01 = mark && mid > 0.4 ? markAt(theme.skin.pattern, mark.u, (-(u + v) / 2) * HALF, mark.id, 1 / PER_CELL, now, moving) : 0;
        // Light from the upper left, with every stone a little off its neighbours.
        const face = -(nx * 0.5 + ny * 0.86) * (u + v) * 0.5;
        const tone = Math.min(TONES - 1, Math.max(0, Math.round(2.4 + face * 2 + (rnd(id * 7 + lane * 131) - 0.5) * 2)));
        const [g0, g1] = [u * ra + gap, v * ra - gap];
        const [h0, h1] = [u * rb + gap, v * rb - gap];
        batches[((sec.ghost ? 3 : 0) + mark01) * TONES + tone].push(
          a.x - a.ty * g0, a.y + a.tx * g0, a.x - a.ty * g1, a.y + a.tx * g1,
          b.x - b.ty * h1, b.y + b.tx * h1, b.x - b.ty * h0, b.y + b.tx * h0,
        );
      }
    }
  }
  batches.forEach((points, i) => {
    if (!points.length) return;
    const kind = Math.floor(i / TONES);
    const c = kind > 2 ? ghost : colors;
    const color = kind % 3 === 0 ? c.body : kind % 3 === 1 || !second ? apart(c.mark, c.body) : second;
    ctx.fillStyle = toneOf(color, i % TONES);
    ctx.beginPath();
    for (let p = 0; p < points.length; p += 8) {
      ctx.moveTo(origin.x + points[p] * cell, origin.y + points[p + 1] * cell);
      for (let q = 2; q < 8; q += 2) ctx.lineTo(origin.x + points[p + q] * cell, origin.y + points[p + q + 1] * cell);
      ctx.closePath();
    }
    ctx.fill();
  });
}

/** The head: two courses round the outline and a fan of stones inside. `head` traces the outline grown by some pixels. */
export function mosaicHead(ctx: Ctx, h: HeadSpec, r: number, head: (grow: number) => void) {
  const { cell } = h;
  const gap = Math.max(0.6, cell * 0.022);
  const t = r * 0.36;
  // The light stays up left whichever way the snake looks.
  const [lx, ly] = [-Math.cos(-h.angle - 1.05) * r, Math.sin(-h.angle - 1.05) * r];
  ctx.save();
  head(0);
  ctx.fillStyle = mix(h.colors.edge, h.colors.body, 0.2);
  ctx.fill();
  ctx.clip();
  const lights = [2, 3, 1].map((k) => {
    const g = ctx.createLinearGradient(-lx, -ly, lx, ly);
    g.addColorStop(0, toneOf(h.colors.body, Math.max(0, k - 2)));
    g.addColorStop(0.45, toneOf(h.colors.body, k));
    g.addColorStop(1, toneOf(h.colors.body, k + 2));
    return g;
  });
  ctx.lineCap = "butt";
  ctx.lineWidth = t - gap;
  for (let ring = 0; ring < 3; ring += 1) {
    head(-(ring + 0.5) * t);
    lights.forEach((light, i) => {
      const beat = t * 1.12 + gap;
      ctx.setLineDash([t * 1.12, gap + beat * 2]);
      ctx.lineDashOffset = -(i + ring * 1.5) * beat;
      ctx.strokeStyle = light;
      ctx.stroke();
    });
  }
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.restore();
}

/** Colors of the bare floor, for telling scenery from ground. */
export const bareFloor = (theme: SnakeTheme, tint: (c: string) => string) => [tint(theme.ground.board), tint(theme.ground.check)];
