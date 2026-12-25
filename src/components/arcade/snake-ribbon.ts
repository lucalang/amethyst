import { mix, withAlpha } from "./engine";
import { DUSK } from "./snake-court";
import { BOLD_DUSK, BOOK_INK } from "./snake-finish";
import type { BodySpec, HeadSpec, Point, Seg, SnakeColors } from "./snake-look";

/**
 * The standard snake: one smooth ribbon that tapers to the tail and swells where fruit is
 * swallowed, and a head whose jaws open and whose eyes follow the nearest fruit.
 */

type Ctx = CanvasRenderingContext2D;
/** A point of the body: place, distance from the head, half width and the direction across. */
type Rib = { x: number; y: number; d: number; r: number; nx: number; ny: number };
type Mark = { x: number; y: number; angle: number; r: number };

const TAU = Math.PI * 2;
const WIDTH = 0.76;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Along a No Borders board the snake is cut off at the edge instead of running over the border. */
function clipTo(c: Ctx, clip: BodySpec["clip"]) {
  if (!clip) return;
  c.beginPath();
  c.rect(clip.x, clip.y, clip.w, clip.h);
  c.clip();
}

/** The path as close points with round bends, in pixels. */
function smooth(seg: Seg, px: (p: Point) => Point, cell: number) {
  const p = seg.pts.map(px);
  const n = p.length;
  const out = [{ ...p[0], d: seg.d[0] }];
  const lineTo = (x: number, y: number, d: number) => {
    const q = out[out.length - 1];
    const steps = Math.ceil((d - q.d) / 0.18);
    for (let i = 1; i <= steps; i += 1) out.push({ x: q.x + ((x - q.x) * i) / steps, y: q.y + ((y - q.y) * i) / steps, d: q.d + ((d - q.d) * i) / steps });
  };
  for (let i = 1; i < n - 1; i += 1) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const before = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const after = Math.hypot(c.x - b.x, c.y - b.y) || 1;
    const [ux, uy, vx, vy] = [(b.x - a.x) / before, (b.y - a.y) / before, (c.x - b.x) / after, (c.y - b.y) / after];
    if (Math.abs(ux * vy - uy * vx) < 0.01) {
      lineTo(b.x, b.y, seg.d[i]);
      continue;
    }
    const r = Math.min(cell * 0.5, before * (i === 1 ? 1 : 0.5), after * (i === n - 2 ? 1 : 0.5));
    const k = r / cell;
    lineTo(b.x - ux * r, b.y - uy * r, seg.d[i] - k);
    const [mx, my] = [b.x - ux * r + vx * r, b.y - uy * r + vy * r];
    for (let j = 1; j <= 7; j += 1) {
      const t = (j / 7) * (Math.PI / 2);
      out.push({ x: mx - vx * r * Math.cos(t) + ux * r * Math.sin(t), y: my - vy * r * Math.cos(t) + uy * r * Math.sin(t), d: seg.d[i] - k + (2 * k * j) / 7 });
    }
  }
  if (n > 1) lineTo(p[n - 1].x, p[n - 1].y, seg.d[n - 1]);
  return out;
}

/** Adds one body part to the path; shifts shrink with the width so highlights stay inside the tail. */
function addRibbon(c: Ctx, ribs: Rib[], scale: number, dx: number, dy: number, grow: number, full: number) {
  const at = ribs.map((q) => {
    const k = Math.min(1, q.r / full);
    return { x: q.x + dx * k, y: q.y + dy * k, nx: q.nx, ny: q.ny, r: Math.max(0.4, q.r * scale + grow) };
  });
  const n = at.length;
  const [first, last] = [at[0], at[n - 1]];
  c.moveTo(first.x + first.nx * first.r, first.y + first.ny * first.r);
  for (let i = 1; i < n; i += 1) c.lineTo(at[i].x + at[i].nx * at[i].r, at[i].y + at[i].ny * at[i].r);
  const end = Math.atan2(last.ny, last.nx);
  c.arc(last.x, last.y, last.r, end, end + Math.PI);
  for (let i = n - 2; i >= 0; i -= 1) c.lineTo(at[i].x - at[i].nx * at[i].r, at[i].y - at[i].ny * at[i].r);
  const start = Math.atan2(-first.ny, -first.nx);
  c.arc(first.x, first.y, first.r, start, start + Math.PI);
  c.closePath();
}

/** How wide the ribbon is along the body, for skins that are laid over it. */
export type RibbonShape = { width: (d: number) => number; even: (from: number, to: number) => boolean };
/** Skins are painted for a body this wide. */
const SKIN_WIDTH = 0.72;

export function paintRibbonBody(c: Ctx, spec: BodySpec, skin?: (shape: RibbonShape) => void) {
  const { path, px, cell, sections, gaps } = spec;
  const { total } = path;
  const full = (cell * (skin ? SKIN_WIDTH : WIDTH)) / 2;
  const tail = Math.min(3.4, total * 0.6);
  const halfWidth = (d: number) => {
    const t = clamp((total - d) / tail);
    let r = full * (0.2 + 0.8 * Math.sin((t * Math.PI) / 2)) * (skin ? 1 : 1 - 0.1 * Math.exp(-(((d - 0.75) / 0.4) ** 2)));
    for (const s of spec.swallows) r += full * 0.28 * Math.exp(-(((d - s) / 0.58) ** 2)) * clamp((total - d) / 1.5);
    return r;
  };
  const solid: Rib[][] = [];
  const pale: Rib[][] = [];
  const cut = gaps.length ? 0.06 : 0;
  for (const seg of path.segs) {
    const points = smooth(seg, px, cell);
    for (const sec of sections) {
      const from = sec.from + (sec.from > 0 ? cut : 0) - 0.02;
      const to = sec.to - (sec.to < total ? cut : 0) + 0.02;
      const part = points.filter((q) => q.d >= from && q.d <= to);
      if (part.length < 2) continue;
      const ribs = part.map((q, i) => {
        const [a, b] = [part[Math.max(0, i - 1)], part[Math.min(part.length - 1, i + 1)]];
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return { ...q, r: halfWidth(q.d), nx: (b.y - a.y) / length, ny: -(b.x - a.x) / length };
      });
      (sec.ghost ? pale : solid).push(ribs);
    }
  }
  c.save();
  clipTo(c, spec.clip);
  const base = c.globalAlpha;
  for (const [parts, colors, ghost] of [[pale, spec.ghost, true], [solid, spec.colors, false]] as const) {
    if (!parts.length) continue;
    // Ghost segments are see-through; a dead snake only loses its color.
    c.globalAlpha = base * (ghost && !spec.solidGhost ? 0.62 : 1);
    coat(c, spec.theme.style, parts, colors, cell, full, skin ? null : marksOn(parts, spec.marks), ghost);
  }
  c.globalAlpha = base;
  if (skin) {
    const all = [...solid, ...pale];
    c.save();
    c.beginPath();
    for (const ribs of all) addRibbon(c, ribs, 1, 0, 0, 0, full);
    c.clip();
    skin({
      width: (d) => halfWidth(Math.min(d, total)) / full,
      even: (from, to) => to <= total - tail && !spec.swallows.some((s) => s > from - 1.3 && s < to + 1.3),
    });
    c.restore();
    c.globalAlpha = base;
  }
  // Cheese holes: a dashed ring marks each safe gap.
  for (const d of gaps) {
    const seg = path.segs.find((s) => d >= s.d[0] - 1e-6 && d <= s.d[s.d.length - 1] + 1e-6);
    if (!seg) continue;
    const p = px(seg.pts[Math.max(0, seg.d.findIndex((v) => v >= d - 1e-6))]);
    c.beginPath();
    c.arc(p.x, p.y, cell * 0.26, 0, TAU);
    c.setLineDash([cell * 0.1, cell * 0.08]);
    c.strokeStyle = withAlpha(spec.colors.edge, 0.8);
    c.lineWidth = Math.max(1, cell * 0.06);
    c.stroke();
    c.setLineDash([]);
  }
  c.restore();
}

/** Where the back markings sit on these parts of the body. */
function marksOn(parts: readonly Rib[][], marks: BodySpec["marks"]): Mark[] {
  const out: Mark[] = [];
  for (const ribs of parts) {
    let k = 0;
    for (const m of marks) {
      if (m.d < ribs[0].d || m.d > ribs[ribs.length - 1].d) continue;
      while (k < ribs.length - 1 && ribs[k].d < m.d) k += 1;
      const q = ribs[k];
      out.push({ x: q.x, y: q.y, angle: Math.atan2(q.nx, -q.ny), r: q.r });
    }
  }
  return out;
}

function coat(c: Ctx, style: string, parts: readonly Rib[][], colors: SnakeColors, cell: number, full: number, marks: Mark[] | null, ghost: boolean) {
  const { body, edge, mark } = colors;
  const fill = (scale: number, dx: number, dy: number, color: string, grow = 0) => {
    c.beginPath();
    for (const ribs of parts) addRibbon(c, ribs, scale, dx * cell, dy * cell, grow * cell, full);
    c.fillStyle = color;
    c.fill();
  };
  if (style === "bold") {
    // Cut paper: one hard shadow, a dark lower side, a flat face.
    fill(1, 0.05, 0.17, withAlpha(BOLD_DUSK, 0.42));
    if (!marks) return fill(1, 0, 0, body);
    fill(1, 0, 0, mix(body, edge, 0.62));
    fill(0.82, -0.04, -0.06, mix(body, "#ffffff", 0.08));
    for (const m of marks) {
      c.save();
      c.translate(m.x - cell * 0.03, m.y - cell * 0.045);
      c.rotate(m.angle);
      c.beginPath();
      c.roundRect(-cell * 0.11, -m.r * 0.5, cell * 0.22, m.r, cell * 0.11);
      c.fillStyle = mark;
      c.fill();
      c.restore();
    }
    if (!ghost) fill(0.12, -0.13, -0.17, "rgb(255 255 255 / 0.8)");
    return;
  }
  if (style === "storybook") {
    fill(1, 0.08, 0.15, withAlpha(BOOK_INK, 0.26), 0.05);
    fill(1, 0, 0, ghost ? edge : BOOK_INK, 0.07);
    if (!marks) return fill(1, 0, 0, body);
    fill(1, 0, 0, mix(body, "#5a1f6c", 0.34));
    fill(0.84, -0.035, -0.05, body);
    for (const m of marks) {
      // Belly bands that bend round the body.
      c.save();
      c.translate(m.x, m.y);
      c.rotate(m.angle);
      c.beginPath();
      c.moveTo(-cell * 0.12, -m.r * 0.93);
      c.quadraticCurveTo(cell * 0.05, 0, -cell * 0.12, m.r * 0.93);
      c.lineTo(cell * 0.09, m.r * 0.93);
      c.quadraticCurveTo(cell * 0.26, 0, cell * 0.09, -m.r * 0.93);
      c.closePath();
      c.fillStyle = mix(mark, "#fff3b0", 0.55);
      c.fill();
      c.restore();
    }
    fill(0.14, -0.11, -0.15, "rgb(255 255 240 / 0.85)");
    return;
  }
  fill(1, 0.13, 0.17, withAlpha(DUSK, 0.3));
  fill(1, 0, 0, edge, 0.035);
  // A skin brings its own light and shade.
  if (!marks) return fill(1, 0, 0, body);
  fill(1, 0, 0, mix(body, edge, 0.42));
  fill(0.86, -0.03, -0.04, body);
  const [saddle, spot] = [withAlpha(mark, 0.85), mix(body, "#fff3a0", 0.6, 0.9)];
  for (const m of marks) {
    c.save();
    c.translate(m.x, m.y);
    c.rotate(m.angle);
    c.beginPath();
    c.moveTo(-cell * 0.27, 0);
    c.quadraticCurveTo(0, -m.r * 1.15, cell * 0.27, 0);
    c.quadraticCurveTo(0, m.r * 1.15, -cell * 0.27, 0);
    c.fillStyle = saddle;
    c.fill();
    c.beginPath();
    c.ellipse(0, 0, cell * 0.09, m.r * 0.24, 0, 0, TAU);
    c.fillStyle = spot;
    c.fill();
    c.restore();
  }
  if (!ghost) paintScales(c, parts, cell, withAlpha(edge, 0.17));
  fill(0.52, -0.075, -0.1, mix(body, "#ffef9a", 0.55, 0.34));
  fill(0.13, -0.115, -0.155, "rgb(255 250 220 / 0.6)");
}

/** Small overlapping scales in staggered rows. */
function paintScales(c: Ctx, parts: readonly Rib[][], cell: number, color: string) {
  c.beginPath();
  let row = 0;
  for (const ribs of parts) {
    let last = -1;
    for (const q of ribs) {
      if (q.d < 0.45 || q.d - last < 0.21) continue;
      last = q.d;
      row += 1;
      const a = Math.atan2(-q.nx, q.ny) + Math.PI;
      const r = q.r * 0.3;
      for (const lane of row % 2 ? [-0.36, 0.36] : [-0.7, 0, 0.7]) {
        const [x, y] = [q.x + q.nx * q.r * lane, q.y + q.ny * q.r * lane];
        c.moveTo(x + Math.cos(a - 1.2) * r, y + Math.sin(a - 1.2) * r);
        c.arc(x, y, r, a - 1.2, a + 1.2);
      }
    }
  }
  c.strokeStyle = color;
  c.lineWidth = Math.max(0.7, cell * 0.03);
  c.stroke();
}

// ---------------------------------------------------------------------------
// Head
// ---------------------------------------------------------------------------

/** `skin` lays a patterned skin over the head; it is called with the head's shape as the clip. */
export function paintRibbonHead(c: Ctx, spec: HeadSpec, skin?: () => void) {
  const style = spec.theme.style;
  const h = style === "storybook" ? { ...spec, colors: { ...spec.colors, edge: BOOK_INK } } : spec;
  const u = h.cell;
  const [cos, sin] = [Math.cos(h.angle), Math.sin(h.angle)];
  let near = Infinity;
  let gaze: Point = { x: 1, y: 0 };
  let open = h.hungry && !h.prey ? 0.7 : 0;
  for (const p of h.prey ?? []) {
    const [dx, dy] = [p.x - h.x, p.y - h.y];
    const [x, y] = [(dx * cos + dy * sin) / u, (dy * cos - dx * sin) / u];
    const far = Math.hypot(x, y) || 1;
    if (far < near) {
      near = far;
      gaze = { x: x / far, y: y / far };
    }
    if (Math.abs(y) < 0.4 && x > 0.2) open = Math.max(open, clamp((2.7 - x) / 1.5));
  }
  if (h.dead) open = 0.5;
  const jaw = open * 0.7;
  c.save();
  clipTo(c, h.clip);
  c.translate(h.x, h.y);
  c.rotate(h.angle);
  // A bite squashes the head for a moment.
  c.scale((1 + h.eat * 0.16) * (1 - h.eat * 0.1), (1 + h.eat * 0.16) * (1 + h.eat * 0.06));
  c.lineJoin = c.lineCap = "round";

  const shape = (grow: number) => {
    const steps = 44;
    c.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * TAU;
      const [s, co] = [Math.sin(t), Math.cos(t)];
      const x = 0.08 + (co > 0 ? 0.53 : 0.46) * co;
      const y = 0.445 * Math.sign(s) * Math.abs(s) ** 0.82 * (co > 0 ? 1 - 0.16 * co : 1);
      // The front half turns round a hinge between the eyes, one jaw to each side.
      const a = (i <= steps / 2 ? 1 : -1) * jaw * clamp((x - 0.02) / 0.25);
      const [ax, ay] = [0.02 + (x - 0.02) * Math.cos(a) - y * Math.sin(a), (x - 0.02) * Math.sin(a) + y * Math.cos(a)];
      const far = Math.hypot(ax - 0.06, ay) || 1;
      c.lineTo((ax + ((ax - 0.06) / far) * grow) * u, (ay + (ay / far) * grow) * u);
    }
    if (jaw > 0.02) c.lineTo(0.16 * u, 0);
    c.closePath();
  };

  if (jaw > 0.02) {
    c.beginPath();
    c.moveTo(-0.02 * u, -0.3 * u);
    c.quadraticCurveTo(0.42 * u, -0.34 * u, (0.4 + 0.08 * open) * u, 0);
    c.quadraticCurveTo(0.42 * u, 0.34 * u, -0.02 * u, 0.3 * u);
    c.fillStyle = "#5a1428";
    c.fill();
    c.beginPath();
    c.ellipse(0.28 * u, 0, 0.16 * u, 0.1 * u, 0, 0, TAU);
    c.fillStyle = "#ff7d8e";
    c.fill();
  } else if (h.tongue) {
    c.strokeStyle = "#e8405e";
    c.lineWidth = Math.max(1.2, u * 0.06);
    c.beginPath();
    c.moveTo(0.55 * u, 0);
    c.lineTo(0.78 * u, 0);
    c.lineTo(0.9 * u, -0.08 * u);
    c.moveTo(0.78 * u, 0);
    c.lineTo(0.9 * u, 0.08 * u);
    c.stroke();
  }

  const { body, edge, mark } = h.colors;
  shape(style === "storybook" ? 0.075 : style === "bold" ? 0 : 0.04);
  c.fillStyle = edge;
  c.fill();
  shape(0);
  c.fillStyle = body;
  c.fill();
  if (!skin) {
    // No line between head and neck.
    c.beginPath();
    c.ellipse(-0.4 * u, 0, 0.17 * u, 0.3 * u, 0, 0, TAU);
    c.fill();
    shape(0);
  }
  c.save();
  c.clip();
  skin?.();
  // Light from the upper left, whichever way the head points.
  const [lx, ly] = [(-0.6 * cos - 0.8 * sin) * u * 0.25, (0.6 * sin - 0.8 * cos) * u * 0.25];
  if (style !== "cartoon" && !skin) {
    // Two flat tones: the shaded side, and the face shifted toward the light.
    shape(0.02);
    c.fillStyle = style === "bold" ? mix(body, edge, 0.62) : mix(body, "#5a1f6c", 0.34);
    c.fill();
    c.save();
    c.translate(lx * 0.3, ly * 0.3);
    shape(0);
    c.fillStyle = style === "bold" ? mix(body, "#ffffff", 0.08) : body;
    c.fill();
    c.restore();
  }
  const light = c.createRadialGradient(lx, ly, 0, 0.05 * u, 0, u * 0.68);
  light.addColorStop(0, skin ? "rgb(255 240 200 / 0.4)" : "rgb(255 240 160 / 0.6)");
  light.addColorStop(0.5, "rgb(255 240 160 / 0)");
  light.addColorStop(1, withAlpha(edge, 0.55));
  c.fillStyle = light;
  if (style === "cartoon" || skin) c.fillRect(-u, -u, 2 * u, 2 * u);
  if (!skin) {
    c.beginPath();
    c.moveTo(-0.42 * u, 0);
    c.quadraticCurveTo(-0.1 * u, -0.17 * u, 0.14 * u, 0);
    c.quadraticCurveTo(-0.1 * u, 0.17 * u, -0.42 * u, 0);
    c.fillStyle = withAlpha(mark, 0.7);
    c.fill();
  }
  c.restore();

  for (const side of [-1, 1]) {
    const a = side * jaw;
    c.beginPath();
    c.ellipse((0.02 + 0.44 * Math.cos(a) - side * 0.11 * Math.sin(a)) * u, (0.44 * Math.sin(a) + side * 0.11 * Math.cos(a)) * u, u * 0.022, u * 0.03, 0, 0, TAU);
    c.fillStyle = withAlpha(edge, 0.75);
    c.fill();
  }
  for (const side of [-1, 1]) paintEye(c, h, 0.1 * u, side * 0.26 * u, gaze, [(-0.6 * cos - 0.8 * sin) * u, (0.6 * sin - 0.8 * cos) * u]);
  c.restore();
  if (h.dead && h.moving) paintDaze(c, h);
}

function paintEye(c: Ctx, h: HeadSpec, x: number, y: number, gaze: Point, light: [number, number]) {
  const u = h.cell;
  c.strokeStyle = h.colors.edge;
  if (h.dead) {
    const k = u * 0.09;
    c.beginPath();
    c.moveTo(x - k, y - k);
    c.lineTo(x + k, y + k);
    c.moveTo(x + k, y - k);
    c.lineTo(x - k, y + k);
    c.lineWidth = Math.max(1.2, u * 0.075);
    c.stroke();
    return;
  }
  if (h.happy || h.blinking) {
    c.beginPath();
    c.arc(x + u * 0.03, y, u * 0.12, Math.PI * 0.62, Math.PI * 1.38);
    c.lineWidth = Math.max(1.2, u * 0.075);
    c.stroke();
    return;
  }
  const r = u * (h.worried ? 0.2 : 0.178);
  c.beginPath();
  c.arc(x, y, r + Math.max(1, u * 0.055) * 0.55, 0, TAU);
  c.fillStyle = h.colors.edge;
  c.fill();
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = "#fffdf6";
  c.fill();
  if (h.dizzy) {
    // Spiral eyes while the controls are scrambled.
    c.beginPath();
    for (let k = 0; k <= 18; k += 1) {
      const a = k * 0.75 + (h.moving ? h.now / 160 : 0);
      c.lineTo(x + Math.cos(a) * k * u * 0.0085, y + Math.sin(a) * k * u * 0.0085);
    }
    c.lineWidth = Math.max(0.8, u * 0.035);
    c.stroke();
    return;
  }
  // Fear makes the eyes wide and the pupils small.
  const reach = (h.worried ? 0.05 : 0.062) * u;
  const [px, py] = [x + gaze.x * reach, y + gaze.y * reach];
  c.beginPath();
  c.arc(px, py, u * (h.worried ? 0.07 : 0.108), 0, TAU);
  c.fillStyle = "#23151f";
  c.fill();
  c.beginPath();
  c.arc(px + light[0] * 0.045, py + light[1] * 0.045, u * 0.034, 0, TAU);
  c.fillStyle = "#ffffff";
  c.fill();
}

/** Stars that circle a crashed head for a moment. */
function paintDaze(c: Ctx, h: HeadSpec) {
  const u = h.cell;
  const since = h.since ?? 0;
  if (since < 60 || since > 2600) return;
  const spread = clamp(since / 260);
  c.save();
  c.globalAlpha *= clamp((2600 - since) / 400);
  c.lineJoin = "round";
  for (let i = 0; i < 4; i += 1) {
    const a = h.now / 420 + (i * TAU) / 4;
    const [x, y] = [h.x + Math.cos(a) * u * 0.8 * spread, h.y - u * 0.45 + Math.sin(a) * u * 0.34 * spread];
    c.beginPath();
    for (let k = 0; k < 10; k += 1) {
      const r = u * 0.15 * (k % 2 ? 0.48 : 1);
      c.lineTo(x + Math.cos((k / 10) * TAU - Math.PI / 2) * r, y + Math.sin((k / 10) * TAU - Math.PI / 2) * r);
    }
    c.closePath();
    c.strokeStyle = "#5a2f3a";
    c.lineWidth = u * 0.07;
    c.stroke();
    c.fillStyle = "#ffd84a";
    c.fill();
  }
  c.restore();
}

/** The standard bite: a quick ring and juice drops that fly out and land. */
export function paintSplash(c: Ctx, x: number, y: number, u: number, k: number, color: string, seed: number, reach: number) {
  if (k >= 1) return;
  const noise = (n: number) => (Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0) / 4294967296;
  const out = 1 - (1 - k) ** 3;
  if (k < 0.45) {
    const r = k / 0.45;
    c.beginPath();
    c.arc(x, y, u * (0.35 + r * 0.75) * reach, 0, TAU);
    c.lineWidth = u * 0.13 * (1 - r);
    c.strokeStyle = mix(color, "#ffffff", 0.55, 0.85);
    c.stroke();
  }
  const lift = Math.sin(Math.PI * Math.min(1, k * 1.25)) * u * 0.42;
  const shrink = k < 0.72 ? 1 : 1 - (k - 0.72) / 0.28;
  for (let i = 0; i < 11; i += 1) {
    const a = (i / 11) * TAU + noise(seed * 31 + i) * 0.5;
    const far = u * (0.55 + noise(seed * 7 + i * 13) * 1.05) * reach * out;
    const r = u * (0.07 + noise(seed + i * 5) * 0.085) * shrink;
    const [px, py] = [x + Math.cos(a) * far, y + Math.sin(a) * far];
    c.beginPath();
    c.ellipse(px, py + u * 0.04, r, r * 0.6, 0, 0, TAU);
    c.fillStyle = "rgb(30 10 30 / 0.18)";
    c.fill();
    c.beginPath();
    c.arc(px, py - lift, r, 0, TAU);
    c.fillStyle = i % 3 ? color : "#fff0c4";
    c.fill();
    c.beginPath();
    c.arc(px - r * 0.3, py - lift - r * 0.3, r * 0.35, 0, TAU);
    c.fillStyle = "rgb(255 255 255 / 0.7)";
    c.fill();
  }
}
