import { blit } from "./canvas-blit";
import { mix, toRgb, withAlpha } from "./engine";
import { ANGLE, open, rnd, scaleOf, sheet, sprite, stamp, TAU, VEC, wall, wallPath, type Ctx, type GemScene, type Point, type WorldGem, type WorldLight, type WorldShade } from "./gem-chase-figures";

/**
 * Gem Chase worlds, each a whole new place: Torchlit Tomb and Crystal Mine.
 * A world paints its own walls, floor, pieces and light. The maze, its paths and every hitbox stay the same.
 * Coordinates are world units (24 per tile), measured from the top left of the maze.
 */

export function fillAt(g: Ctx, path: Path2D, dy: number, fill: string | CanvasGradient) {
  g.save();
  g.translate(0, dy);
  g.fillStyle = fill;
  g.fill(path);
  g.restore();
}

/** A soft shadow that the walls cast onto the floor, away from the light. */
function groundShadow(g: Ctx, path: Path2D, dx: number, dy: number, blur: number, color: string) {
  const scale = Math.hypot(g.getTransform().a, g.getTransform().b);
  g.save();
  g.shadowColor = color;
  g.shadowBlur = blur * scale;
  g.shadowOffsetX = dx * scale;
  g.shadowOffsetY = dy * scale;
  g.fillStyle = color;
  g.fill(path);
  g.restore();
}

// ---------------------------------------------------------------------------------------------
// Light
// ---------------------------------------------------------------------------------------------

type Lamp = Point & { radius: number; color: string; power: number };
/** Multiplies a finished maze by a small light map: dim everywhere, bright around each lamp. */
function applyLight(ctx: Ctx, width: number, height: number, ambient: string, lamps: Lamp[]) {
  const { canvas, g } = sheet(Math.ceil(width / 2), Math.ceil(height / 2));
  g.fillStyle = ambient;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.globalCompositeOperation = "lighter";
  for (const lamp of lamps) {
    const r = lamp.radius / 2;
    const glow = g.createRadialGradient(lamp.x / 2, lamp.y / 2, 0, lamp.x / 2, lamp.y / 2, r);
    glow.addColorStop(0, withAlpha(lamp.color, lamp.power));
    glow.addColorStop(0.45, withAlpha(lamp.color, lamp.power * 0.45));
    glow.addColorStop(1, withAlpha(lamp.color, 0));
    g.fillStyle = glow;
    g.fillRect(lamp.x / 2 - r, lamp.y / 2 - r, r * 2, r * 2);
  }
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, width, height);
  ctx.restore();
}

/** How strong a lamp is at a share of its reach. */
const falloff = (t: number) => (t >= 1 ? 0 : t < 0.45 ? 1 - (t / 0.45) * 0.55 : 0.45 * (1 - (t - 0.45) / 0.55));

type Patch = { canvas: HTMLCanvasElement; left: number; top: number };

/**
 * The maze as one lamp shows it, fading out towards its reach. Laid over the dim maze it gives the same picture as
 * lighting everything anew, but only touches the few dots the lamp can reach.
 */
function litPatch(layer: HTMLCanvasElement, k: number, lamp: Lamp, ambient: string, into?: HTMLCanvasElement): Patch {
  const half = Math.ceil(lamp.radius * k);
  const [left, top] = [Math.round(lamp.x * k) - half, Math.round(lamp.y * k) - half];
  const canvas = into ?? document.createElement("canvas");
  if (canvas.width !== half * 2 || canvas.height !== half * 2) [canvas.width, canvas.height] = [half * 2, half * 2];
  const g = canvas.getContext("2d")!;
  g.globalCompositeOperation = "copy";
  g.drawImage(layer, -left, -top);
  const [base, tint] = [toRgb(ambient), toRgb(lamp.color)];
  const tone = base.map((v, i) => Math.min(255, Math.round(v + tint[i] * lamp.power)));
  if (tone.some((v) => v < 240)) {
    g.globalCompositeOperation = "multiply";
    g.fillStyle = `rgb(${tone.join(", ")})`;
    g.fillRect(0, 0, half * 2, half * 2);
  }
  const dark = 1 - (base[0] + base[1] + base[2]) / 765;
  const mask = sprite(`lamp|${lamp.radius}|${lamp.power.toFixed(2)}|${ambient}`, lamp.radius, k, (m) => {
    const fade = m.createRadialGradient(0, 0, 0, 0, 0, lamp.radius);
    for (let i = 0; i <= 16; i += 1) fade.addColorStop(i / 16, `rgba(0, 0, 0, ${Math.min(1, (lamp.power * falloff(i / 16)) / dark)})`);
    m.fillStyle = fade;
    m.fillRect(-lamp.radius - 1, -lamp.radius - 1, lamp.radius * 2 + 2, lamp.radius * 2 + 2);
  });
  g.globalCompositeOperation = "destination-in";
  g.drawImage(mask.canvas, 0, 0);
  return { canvas, left, top };
}

type Lit = { maze: HTMLCanvasElement; flicker: Patch[]; prisms: Map<string, Patch> };
type Lighting = { ambient: string; still: Lamp[]; flicker: Lamp[]; prism: Omit<Lamp, "x" | "y"> };
const litMazes = new WeakMap<HTMLCanvasElement, Lit>();
/** One worktop per lamp size, used again in every frame. */
const worktops = new Map<number, HTMLCanvasElement>();

/**
 * Draws the maze by lamplight. The light that never changes is baked in once; flames only change how strongly their
 * own patch shows near them, and lamps that move bring their patch along.
 */
function lampLight(ctx: Ctx, layer: HTMLCanvasElement, { grid, tile }: WorldLight, plan: () => Lighting, moving: Lamp[], flick: (i: number) => number) {
  const width = grid[0].length * tile;
  const k = layer.width / width;
  const { ambient, still, flicker, prism } = plan();
  let lit = litMazes.get(layer);
  if (!lit) {
    const maze = sheet(layer.width, layer.height);
    maze.g.drawImage(layer, 0, 0);
    maze.g.scale(k, k);
    applyLight(maze.g, width, grid.length * tile, ambient, [...still, ...flicker]);
    lit = { maze: maze.canvas, flicker: flicker.map((lamp) => litPatch(layer, k, { ...lamp, radius: lamp.radius / 2, power: 0.3 }, ambient)), prisms: new Map() };
    litMazes.set(layer, lit);
  }
  const { prisms } = lit;
  const m = ctx.getTransform();
  const exact = Math.abs(m.a - k) < 0.01;
  blit(ctx, lit.maze, 0, 0, width, grid.length * tile);
  ctx.save();
  // Light stays inside the maze.
  ctx.beginPath();
  ctx.rect(0, 0, width, grid.length * tile);
  ctx.clip();
  if (exact) ctx.setTransform(1, 0, 0, 1, Math.round(m.e), Math.round(m.f));
  else ctx.scale(1 / k, 1 / k);
  lit.flicker.forEach((p, i) => {
    ctx.globalAlpha = Math.max(0, Math.min(1, flick(i)));
    ctx.drawImage(p.canvas, p.left, p.top);
  });
  ctx.globalAlpha = 1;
  eachPrism(grid, tile, (x, y) => {
    const key = `${x},${y}`;
    let p = prisms.get(key);
    if (!p) prisms.set(key, (p = litPatch(layer, k, { ...prism, x, y }, ambient)));
    ctx.drawImage(p.canvas, p.left, p.top);
  });
  for (const lamp of moving) {
    let top = worktops.get(lamp.radius);
    if (!top) worktops.set(lamp.radius, (top = document.createElement("canvas")));
    const p = litPatch(layer, k, lamp, ambient, top);
    ctx.drawImage(p.canvas, p.left, p.top);
  }
  ctx.restore();
}

/** Finds something in a maze once and keeps it as long as the painted maze. */
function onceFor<T>(kept: WeakMap<HTMLCanvasElement, T>, layer: HTMLCanvasElement, find: () => T) {
  let found = kept.get(layer);
  if (!found) kept.set(layer, (found = find()));
  return found;
}

/** Where light falls on the glimmers, in five steps from dim to bright. */
let glow: { lamps: Lamp[]; gem: Point | null; levels: Map<number, number> } = { lamps: [], gem: null, levels: new Map() };
const LEVELS = 5;
function brightness(x: number, y: number, reach: number) {
  const place = x * 1000 + y;
  let level = glow.levels.get(place);
  if (level === undefined) {
    level = glow.lamps.reduce((sum, l) => sum + l.power * falloff(Math.hypot(l.x - x, l.y - y) / l.radius), 0);
    glow.levels.set(place, level);
  }
  const gem = glow.gem ? 0.75 * falloff(Math.hypot(glow.gem.x - x, glow.gem.y - y) / reach) : 0;
  return Math.min(LEVELS - 1, Math.floor(((level + gem) / 0.42) * LEVELS));
}
const glowMaps = new WeakMap<HTMLCanvasElement, Map<number, number>>();
function lightGlimmers(layer: HTMLCanvasElement, lamps: Lamp[], gem: Point | null) {
  let levels = glowMaps.get(layer);
  if (!levels) glowMaps.set(layer, (levels = new Map()));
  glow = { lamps, gem, levels };
}
/** Dims a finished picture to a light level. */
function dim(g: Ctx, level: number, ambient: string) {
  if (level >= LEVELS - 1) return;
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = withAlpha(mix(ambient, "#000000", 0.75), 0.4 * (1 - level / (LEVELS - 1)));
  g.fillRect(-50, -50, 100, 100);
}

export function bloom(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, withAlpha(color, alpha));
  glow.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function eachPrism(grid: string[][], tile: number, visit: (x: number, y: number) => void) {
  grid.forEach((row, y) => row.forEach((c, x) => c === "o" && visit((x + 0.5) * tile, (y + 0.5) * tile)));
}

// ---------------------------------------------------------------------------------------------
// Pieces shared by the tomb and the mine
// ---------------------------------------------------------------------------------------------

export const mouthPath = (ctx: Ctx, r: number, mouth: number) => {
  ctx.beginPath();
  ctx.moveTo(-r * 0.12, 0);
  ctx.arc(0, 0, r, mouth, TAU - mouth);
  ctx.closePath();
};

/** A brilliant-cut stone, lit from the top left however it is turned. */
function cutStone(ctx: Ctx, gem: WorldGem, now: number, animate: boolean, bezel: string | null) {
  const { r, colors } = gem;
  const angle = ANGLE[gem.dir];
  ctx.save();
  ctx.translate(gem.x, gem.y);
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.ellipse(1.5, r * 0.75, r * 0.95, r * 0.5, 0, 0, TAU);
  ctx.fill();
  ctx.rotate(angle);
  if (bezel) {
    mouthPath(ctx, r + 1.4, gem.open);
    const ring = ctx.createLinearGradient(-r * Math.cos(angle) - r * Math.sin(angle), 0, r, 0);
    ring.addColorStop(0, mix(bezel, "#ffffff", 0.55));
    ring.addColorStop(0.5, bezel);
    ring.addColorStop(1, mix(bezel, "#2a1200", 0.45));
    ctx.fillStyle = ring;
    ctx.fill();
  }
  const body = bezel ? r - 0.8 : r;
  ctx.save();
  mouthPath(ctx, body, gem.open);
  ctx.clip();
  const sides = 12;
  const lit = -Math.PI * 0.75 - angle;
  const dark = mix(colors.edge, colors.mid, 0.5);
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * TAU;
    const b = ((i + 1) / sides) * TAU;
    const face = (Math.cos((a + b) / 2 - lit) + 1) / 2;
    const shade = face > 0.5 ? mix(colors.mid, colors.light, (face - 0.5) * 1.5) : mix(dark, colors.mid, face * 2);
    ctx.fillStyle = i % 2 ? shade : mix(shade, dark, 0.4);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * body * 0.5, Math.sin(a) * body * 0.5);
    ctx.lineTo(Math.cos(a) * body * 1.1, Math.sin(a) * body * 1.1);
    ctx.lineTo(Math.cos(b) * body * 1.1, Math.sin(b) * body * 1.1);
    ctx.lineTo(Math.cos(b) * body * 0.5, Math.sin(b) * body * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = mix(colors.mid, colors.light, 0.45);
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) ctx.lineTo(Math.cos((i / sides) * TAU) * body * 0.54, Math.sin((i / sides) * TAU) * body * 0.54);
  ctx.closePath();
  ctx.fill();
  // One reflection wanders over the table of the stone.
  ctx.rotate(-angle);
  const slide = animate ? Math.sin(now / 700) * r * 0.12 : 0;
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.beginPath();
  ctx.moveTo(-r * 0.5 + slide, -r * 0.2);
  ctx.lineTo(-r * 0.12 + slide, -r * 0.55);
  ctx.lineTo(r * 0.06 + slide, -r * 0.45);
  ctx.lineTo(-r * 0.36 + slide, -r * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

export function ghostPath(ctx: Ctx, r: number, feet: number, wave: number) {
  ctx.beginPath();
  ctx.moveTo(-r * 0.92, r * 0.8);
  ctx.bezierCurveTo(-r * 1.02, -r * 0.2, -r * 0.85, -r * 1.12, 0, -r * 1.12);
  ctx.bezierCurveTo(r * 0.85, -r * 1.12, r * 1.02, -r * 0.2, r * 0.92, r * 0.8);
  for (let i = feet; i > 0; i -= 1) {
    const x1 = -r * 0.92 + (r * 1.84 * (i - 1)) / feet;
    const mid = x1 + (r * 0.92) / feet;
    ctx.quadraticCurveTo(mid, r * (0.8 + 0.38 * (i % 2 ? 1 : 0.55)) + wave * (i % 2 ? 1 : -1), x1, r * 0.8);
  }
  ctx.closePath();
}

/** A wavy, worried mouth: a caught-out shade, readable in every world. */
export function worriedMouth(ctx: Ctx, r: number, color: string, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let i = 0; i <= 6; i += 1) ctx.lineTo(-r * 0.5 + (r * i) / 6, r * 0.28 + (i % 2 ? -r * 0.12 : r * 0.08));
  ctx.stroke();
}

// ---------------------------------------------------------------------------------------------
// Torchlit Tomb
// ---------------------------------------------------------------------------------------------

const LAPIS = "#1f7fd0";

/** Torches hang on the south face of walls, mirrored left and right. */
function torches(grid: string[][], tile: number) {
  const cols = grid[0].length;
  const found: Point[] = [];
  for (let y = 0; y < grid.length - 1; y += 1) {
    for (let x = 0; x <= cols / 2; x += 1) {
      if (!wall(grid, x, y) || !open(grid, x, y + 1) || !wall(grid, x - 1, y) || !wall(grid, x + 1, y)) continue;
      if (found.some((t) => Math.hypot(t.x / tile - x - 0.5, t.y / tile - y - 0.8) < 4.4)) continue;
      found.push({ x: (x + 0.5) * tile, y: (y + 0.8) * tile });
      if (cols - 1 - x !== x) found.push({ x: (cols - x - 0.5) * tile, y: (y + 0.8) * tile });
    }
  }
  return found;
}

/** Small carved signs: an eye, an ankh, water, a sun disc and a reed. */
function carving(g: Ctx, kind: number, x: number, y: number, s: number) {
  g.beginPath();
  if (kind === 0) {
    g.moveTo(x - s, y);
    g.quadraticCurveTo(x, y - s * 0.9, x + s, y);
    g.quadraticCurveTo(x, y + s * 0.7, x - s, y);
    g.moveTo(x + s * 0.28, y);
    g.arc(x, y - s * 0.05, s * 0.28, 0, TAU);
    g.moveTo(x - s * 0.1, y + s * 0.4);
    g.lineTo(x - s * 0.1, y + s);
  } else if (kind === 1) {
    g.ellipse(x, y - s * 0.55, s * 0.35, s * 0.45, 0, 0, TAU);
    g.moveTo(x, y - s * 0.1);
    g.lineTo(x, y + s);
    g.moveTo(x - s * 0.6, y + s * 0.15);
    g.lineTo(x + s * 0.6, y + s * 0.15);
  } else if (kind === 2) {
    for (const k of [-0.5, 0, 0.5]) {
      g.moveTo(x - s, y + k * s);
      for (let i = 1; i <= 6; i += 1) g.lineTo(x - s + (i * s) / 3, y + k * s + (i % 2 ? -s * 0.22 : 0));
    }
  } else if (kind === 3) {
    g.arc(x, y, s * 0.5, 0, TAU);
    g.moveTo(x - s, y + s * 0.8);
    g.quadraticCurveTo(x, y + s * 0.35, x + s, y + s * 0.8);
  } else {
    g.moveTo(x, y + s);
    g.lineTo(x, y - s * 0.4);
    g.quadraticCurveTo(x + s * 0.8, y - s * 0.7, x, y - s);
    g.quadraticCurveTo(x - s * 0.3, y - s * 0.7, x, y - s * 0.4);
  }
  g.stroke();
}

function mummy(ctx: Ctx, s: WorldShade, sway: number) {
  // A mummy: linen strips in the shade's color, one loose end trailing behind.
  const { r } = s;
  const look = s.dir ? VEC[s.dir] : { x: 0, y: 0 };
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = "rgba(10, 4, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(1, r * 1.02, r * 0.9, r * 0.28, 0, 0, TAU);
  ctx.fill();
  ctx.lineCap = "round";
  ctx.strokeStyle = mix(s.color, "#f4e3c2", 0.35);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-look.x * r * 0.6 || r * 0.6, r * 0.2);
  ctx.quadraticCurveTo((-look.x || 1) * r * 1.3, r * 0.2 + sway * 2, (-look.x || 1) * r * 1.45, r * 0.75 + sway * 2.5);
  ctx.stroke();
  ghostPath(ctx, r, 3, sway);
  ctx.fillStyle = mix(s.color, "#2a1206", 0.45);
  ctx.fill();
  ctx.save();
  ghostPath(ctx, r, 3, sway);
  ctx.clip();
  for (let i = 0; i < 7; i += 1) {
    const y = -r * 1.1 + i * r * 0.34;
    const tilt = (i % 2 ? 1 : -1) * r * 0.16;
    ctx.strokeStyle = "rgba(40, 14, 4, 0.55)";
    ctx.lineWidth = r * 0.34;
    ctx.beginPath();
    ctx.moveTo(-r * 1.2, y + tilt + 0.8);
    ctx.quadraticCurveTo(0, y + r * 0.2 + 0.8, r * 1.2, y - tilt + 0.8);
    ctx.stroke();
    ctx.strokeStyle = mix(s.color, "#fff3dc", 0.18 + rnd(i + s.id * 9) * 0.3);
    ctx.lineWidth = r * 0.27;
    ctx.beginPath();
    ctx.moveTo(-r * 1.2, y + tilt);
    ctx.quadraticCurveTo(0, y + r * 0.2, r * 1.2, y - tilt);
    ctx.stroke();
  }
  const side = ctx.createLinearGradient(-r, 0, r, 0);
  side.addColorStop(0, "rgba(255, 240, 210, 0.25)");
  side.addColorStop(0.45, "rgba(0, 0, 0, 0)");
  side.addColorStop(1, "rgba(30, 8, 0, 0.5)");
  ctx.fillStyle = side;
  ctx.fillRect(-r * 1.2, -r * 1.3, r * 2.4, r * 2.6);
  ctx.restore();
  // The gap in the wrappings, with two lit eyes.
  ctx.fillStyle = "#1c0b05";
  ctx.beginPath();
  ctx.ellipse(look.x * r * 0.12, -r * 0.28 + look.y * r * 0.1, r * 0.76, r * 0.33, 0, 0, TAU);
  ctx.fill();
  for (const k of [-1, 1]) {
    ctx.fillStyle = s.frightened ? "#ffffff" : "#fff0b0";
    ctx.beginPath();
    ctx.arc(k * r * 0.34 + look.x * r * 0.24, -r * 0.28 + look.y * r * 0.16, r * (s.frightened ? 0.13 : 0.2), 0, TAU);
    ctx.fill();
  }
  if (s.frightened) worriedMouth(ctx, r, s.flashing ? "#c22a4a" : "#ffffff", 1.4);
  ctx.restore();
}

/** Torches per maze, and those of the maze being drawn right now (`over` always follows `under`). */
const burning = new WeakMap<HTMLCanvasElement, Point[]>();
let nowBurning: Point[] = [];

/** Tomb air away from any flame. */
const TOMB_DARK = "#94868c";
/** How high each torch burns right now. */
const flame = (i: number, now: number, animate: boolean) => (animate ? 0.86 + 0.09 * Math.sin(now / 95 + i * 2.1) + 0.05 * Math.sin(now / 41 + i * 5) : 0.92);

const tomb: GemScene = {
  background: "#0d0805",
  foreground: "#f3dcae",
  muted: "#b08f5e",
  font: "Georgia, 'Times New Roman', serif",
  paint(g, grid, tile, accent) {
    const width = grid[0].length * tile;
    const height = grid.length * tile;
    g.fillStyle = "#130c07";
    g.fillRect(0, 0, width, height);
    // Worn flagstones with sand in the joints.
    grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c === " ") return;
        const seed = x * 31 + y * 87;
        g.fillStyle = "#2f2620";
        g.fillRect(x * tile, y * tile, tile, tile);
        const split = rnd(seed) > 0.62;
        for (const half of split ? [0, 1] : [0]) {
          const w = split ? tile / 2 : tile;
          g.fillStyle = mix("#574a40", "#6e5d4c", rnd(seed + half + 4));
          g.beginPath();
          g.roundRect(x * tile + half * w + 0.7, y * tile + 0.7, w - 1.4, tile - 1.4, 1.8);
          g.fill();
          g.fillStyle = "rgba(255, 226, 170, 0.12)";
          g.fillRect(x * tile + half * w + 1.5, y * tile + 1, w - 3, 0.9);
        }
        for (let i = 0; i < 7; i += 1) {
          g.fillStyle = i % 2 ? "rgba(40, 22, 8, 0.3)" : "rgba(255, 222, 160, 0.2)";
          g.fillRect((x + rnd(seed + i * 3)) * tile, (y + rnd(seed + i * 5 + 1)) * tile, 0.9, 0.9);
        }
        if (rnd(seed + 40) > 0.84) {
          g.strokeStyle = "rgba(38, 20, 8, 0.55)";
          g.lineWidth = 0.7;
          g.beginPath();
          const cx = (x + rnd(seed + 41)) * tile;
          g.moveTo(cx, y * tile + 1);
          g.lineTo(cx + 3, (y + 0.4) * tile);
          g.lineTo(cx - 1, (y + 0.7) * tile);
          g.stroke();
        }
      }),
    );
    const path = wallPath(grid, tile, 2.5, 2.5);
    groundShadow(g, path, 3, 7, 5, "rgba(14, 6, 0, 0.75)");
    for (let k = 5; k >= -2; k -= 1) fillAt(g, path, k, mix("#4a2c14", "#8a5b2c", (5 - k) / 7));
    // Joints in the front face.
    g.strokeStyle = "rgba(34, 16, 4, 0.6)";
    g.lineWidth = 0.8;
    g.beginPath();
    grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c !== "#" || wall(grid, x, y + 1)) return;
        for (const k of [0.25, 0.75]) {
          g.moveTo((x + k) * tile, (y + 1) * tile - 5);
          g.lineTo((x + k) * tile, (y + 1) * tile + 2);
        }
      }),
    );
    g.stroke();
    // The lit top of each wall, set from sandstone blocks.
    g.save();
    g.translate(0, -3);
    g.fillStyle = "#c4935a";
    g.fill(path);
    g.save();
    g.clip(path);
    for (let row = 0; row < grid.length * 2; row += 1) {
      const off = row % 2 ? tile / 2 : 0;
      for (let col = -1; col < grid[0].length; col += 1) {
        const seed = row * 61 + col * 17;
        const bx = col * tile + off;
        const by = (row * tile) / 2;
        g.fillStyle = mix("#d2a263", "#f3cf92", rnd(seed));
        g.fillRect(bx, by, tile, tile / 2);
        g.fillStyle = "rgba(255, 236, 190, 0.35)";
        g.fillRect(bx, by, tile, 0.8);
        g.fillStyle = "rgba(70, 36, 10, 0.5)";
        g.fillRect(bx, by + tile / 2 - 0.9, tile, 0.9);
        g.fillRect(bx, by, 0.9, tile / 2);
        for (let i = 0; i < 5; i += 1) {
          g.fillStyle = i % 2 ? "rgba(92, 52, 18, 0.28)" : "rgba(255, 238, 200, 0.25)";
          g.fillRect(bx + rnd(seed + i * 9) * tile, by + (rnd(seed + i * 4 + 2) * tile) / 2, 1.1, 0.8);
        }
      }
    }
    g.restore();
    g.strokeStyle = "rgba(255, 233, 184, 0.75)";
    g.lineWidth = 0.9;
    g.stroke(path);
    // A painted band runs around every block, in the maze's color.
    const band = wallPath(grid, tile, 6.2, 1.5);
    g.strokeStyle = "rgba(72, 36, 10, 0.55)";
    g.lineWidth = 2.6;
    g.stroke(band);
    g.strokeStyle = accent ? mix(accent, "#5a3a1a", 0.15) : LAPIS;
    g.lineWidth = 1.5;
    g.stroke(band);
    // Carvings on blocks that are wide enough: a dark cut with a lit lower edge.
    grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c !== "#" || !wall(grid, x, y + 1) || !wall(grid, x + 1, y) || !wall(grid, x + 1, y + 1)) return;
        const kind = Math.floor(rnd(x * 7 + y * 13) * 5);
        g.lineWidth = 1.3;
        g.strokeStyle = "rgba(255, 236, 190, 0.6)";
        carving(g, kind, (x + 1) * tile + 0.5, (y + 1) * tile + 0.7, 6);
        g.strokeStyle = "rgba(74, 36, 8, 0.85)";
        carving(g, kind, (x + 1) * tile, (y + 1) * tile, 6);
      }),
    );
    g.restore();
  },
  glimmer(ctx, x, y, now, animate) {
    // A small gold coin, tilting now and then.
    const tilt = animate ? Math.round(5 + 5 * Math.sin(now / 420 + x * 0.7 + y)) : 10;
    const level = brightness(x, y, 96);
    stamp(ctx, sprite(`tomb|coin|${tilt}|${level}`, 5, scaleOf(ctx), (g) => {
      const turn = 0.44 + 0.056 * tilt;
      g.fillStyle = "rgba(20, 8, 0, 0.5)";
      g.beginPath();
      g.ellipse(0.8, 1.6, 3 * turn, 2.6, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#b8791a";
      g.beginPath();
      g.ellipse(0, 0, 3.2 * turn, 3.2, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#ffd766";
      g.beginPath();
      g.ellipse(-0.3, -0.4, 2.5 * turn, 2.5, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#fff6cf";
      g.fillRect(-1.3 * turn, -1.8, 1.3 * turn, 1.2);
      dim(g, level, TOMB_DARK);
    }), x, y);
  },
  prism(ctx, x, y, now, animate) {
    // A turquoise scarab in gold.
    const lift = animate ? Math.sin(now / 380) * 0.8 : 0;
    ctx.save();
    ctx.translate(x, y + lift);
    ctx.strokeStyle = "#e9b44a";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      for (const k of [-3, 1, 5]) {
        ctx.moveTo(side * 4, k);
        ctx.lineTo(side * 8, k - 1.5);
        ctx.lineTo(side * 9, k + 1.5);
      }
    }
    ctx.stroke();
    ctx.fillStyle = "#c98a22";
    ctx.beginPath();
    ctx.ellipse(0, 1, 6.6, 8.2, 0, 0, TAU);
    ctx.fill();
    const shell = ctx.createRadialGradient(-2, -2, 0.5, 0, 1, 8);
    shell.addColorStop(0, "#d6fff6");
    shell.addColorStop(0.4, "#35d6c4");
    shell.addColorStop(1, "#0b6e78");
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.ellipse(0, 2, 5.2, 6.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#f3c65c";
    ctx.beginPath();
    ctx.arc(0, -5.2, 2.7, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#f3c65c";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-5, -1.6);
    ctx.quadraticCurveTo(0, 0.2, 5, -1.6);
    ctx.moveTo(0, -0.6);
    ctx.lineTo(0, 8);
    ctx.stroke();
    ctx.restore();
  },
  gem: (ctx, gem, now, animate) => cutStone(ctx, gem, now, animate, "#e2a63a"),
  shade(ctx, s, now, animate) {
    const beat = animate ? Math.floor(((now / 170 + s.id * 2) / TAU) * 14) % 14 : 0;
    stamp(ctx, sprite(`tomb|mummy|${s.id}|${s.color}|${s.dir}|${s.frightened}${s.flashing}|${beat}`, 20, scaleOf(ctx), (g) => mummy(g, { ...s, x: 0, y: 0 }, Math.sin((beat / 14) * TAU))), s.x, s.y);
  },
  under(ctx, scene, layer, now, animate) {
    const { grid, tile, gem, shades } = scene;
    const fires = (nowBurning = onceFor(burning, layer, () => torches(grid, tile)));
    const lamps: Lamp[] = fires.map((f) => ({ x: f.x, y: f.y + 5, radius: 100, color: "#ffa24a", power: 0.56 }));
    lightGlimmers(layer, lamps, gem);
    const moving: Lamp[] = shades.map((s) => ({ x: s.x, y: s.y, radius: 46, color: mix(s.color, "#ffffff", 0.45), power: 0.6 }));
    if (gem) moving.push({ x: gem.x, y: gem.y, radius: 96, color: "#ffe9c4", power: 0.75 });
    lampLight(ctx, layer, scene, () => ({ ambient: TOMB_DARK, still: [], flicker: lamps, prism: { radius: 58, color: "#8ff5ea", power: 0.75 } }), moving, (i) => (flame(i, now, animate) - 0.72) * 2.4);
  },
  over(ctx, { grid, tile }, now, animate) {
    const width = grid[0].length * tile;
    const height = grid.length * tile;
    const fires = nowBurning;
    const k = scaleOf(ctx);
    ctx.save();
    fires.forEach((f, i) => {
      const heat = flame(i, now, animate);
      ctx.strokeStyle = "#3a1d0c";
      ctx.lineCap = "round";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y + 5);
      ctx.lineTo(f.x, f.y - 1);
      ctx.stroke();
      ctx.fillStyle = "#c98a2c";
      ctx.fillRect(f.x - 2.4, f.y - 2.4, 4.8, 2);
      ctx.globalCompositeOperation = "lighter";
      stamp(ctx, sprite(`tomb|bloom|${Math.round(heat * 12)}`, 25, k, (g) => bloom(g, 0, 0, 24 * heat, "#ff8a2a", 0.5)), f.x, f.y - 5);
      ctx.globalCompositeOperation = "source-over";
      const lean = animate ? Math.sin(now / 130 + i * 1.9) * 1.6 : 0;
      for (const [size, color] of [[1, "#ff7a1c"], [0.68, "#ffc040"], [0.36, "#fff6cc"]] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(f.x - 3.4 * size, f.y - 3.6);
        ctx.quadraticCurveTo(f.x - 4 * size, f.y - 8 * size, f.x + lean * size, f.y - 3 - 12 * size * heat);
        ctx.quadraticCurveTo(f.x + 4 * size, f.y - 8 * size, f.x + 3.4 * size, f.y - 3.6);
        ctx.quadraticCurveTo(f.x, f.y - 1.6, f.x - 3.4 * size, f.y - 3.6);
        ctx.fill();
      }
    });
    // Dust drifting through the light.
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 34; i += 1) {
      const t = animate ? now / 1000 : 0;
      const x = (rnd(i) * width + t * (3 + rnd(i + 60) * 5)) % width;
      const y = (rnd(i + 20) * height + Math.sin(t * 0.5 + i) * 8 + height) % height;
      ctx.fillStyle = `rgba(255, 214, 150, ${0.14 + 0.2 * rnd(i + 9) * (animate ? 0.5 + 0.5 * Math.sin(t + i * 2) : 1)})`;
      ctx.fillRect(x, y, 1.1, 1.1);
    }
    ctx.restore();
  },
};

// ---------------------------------------------------------------------------------------------
// Crystal Mine
// ---------------------------------------------------------------------------------------------

const VEINS = ["#a463ff", "#5a7dff", "#e062c8"];

type Cluster = Point & { color: string; seed: number; size: number };
function clusters(grid: string[][], tile: number, accent: string | null) {
  const found: Cluster[] = [];
  const cols = grid[0].length;
  grid.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c !== "#") return;
      const seed = Math.min(x, cols - 1 - x) * 37 + y * 101;
      if (rnd(seed) < 0.82) return;
      const vein = VEINS[Math.floor(rnd(seed + 8) * VEINS.length)];
      found.push({ x: (x + 0.5) * tile, y: (y + 0.62) * tile, color: accent ? mix(accent, "#ffffff", rnd(seed + 8) * 0.25) : vein, seed, size: 0.8 + rnd(seed + 5) * 0.45 });
    }),
  );
  return found;
}

/** One upright crystal: a lit side, a dark side and a cut tip. */
function crystal(g: Ctx, x: number, y: number, h: number, w: number, lean: number, color: string) {
  const tip = { x: x + Math.sin(lean) * h, y: y - Math.cos(lean) * h };
  const neck = { x: x + Math.sin(lean) * h * 0.68, y: y - Math.cos(lean) * h * 0.68 };
  const side = (points: Point[], fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    for (const p of points) g.lineTo(p.x, p.y);
    g.closePath();
    g.fill();
  };
  const base = { x, y: y + w * 0.3 };
  side([{ x: x - w, y }, { x: neck.x - w, y: neck.y }, tip, { x: neck.x + w * 0.1, y: neck.y + w * 0.4 }, base], mix(color, "#ffffff", 0.5));
  side([{ x: x + w, y }, { x: neck.x + w, y: neck.y }, tip, { x: neck.x + w * 0.1, y: neck.y + w * 0.4 }, base], mix(color, "#0c0a2a", 0.32));
  side([{ x: neck.x - w, y: neck.y }, tip, { x: neck.x + w * 0.1, y: neck.y + w * 0.4 }], mix(color, "#ffffff", 0.8));
}

function rails(g: Ctx, grid: string[][], tile: number) {
  const segments: { from: Point; to: Point; bend: Point | null }[] = [];
  grid.forEach((row, y) =>
    row.forEach((_, x) => {
      if (!open(grid, x, y)) return;
      const c = { x: (x + 0.5) * tile, y: (y + 0.5) * tile };
      const sides = (["left", "right", "up", "down"] as const).filter((d) => open(grid, x + VEC[d].x, y + VEC[d].y)).map((d) => ({ x: c.x + (VEC[d].x * tile) / 2, y: c.y + (VEC[d].y * tile) / 2 }));
      if (sides.length === 2 && sides[0].x !== sides[1].x && sides[0].y !== sides[1].y) segments.push({ from: sides[0], to: sides[1], bend: c });
      else for (const p of sides) segments.push({ from: c, to: p, bend: null });
    }),
  );
  const along = (s: (typeof segments)[number], t: number) => {
    const p = s.bend ?? { x: (s.from.x + s.to.x) / 2, y: (s.from.y + s.to.y) / 2 };
    const u = 1 - t;
    const at = { x: u * u * s.from.x + 2 * u * t * p.x + t * t * s.to.x, y: u * u * s.from.y + 2 * u * t * p.y + t * t * s.to.y };
    const d = { x: 2 * u * (p.x - s.from.x) + 2 * t * (s.to.x - p.x), y: 2 * u * (p.y - s.from.y) + 2 * t * (s.to.y - p.y) };
    const len = Math.hypot(d.x, d.y) || 1;
    return { at, normal: { x: -d.y / len, y: d.x / len } };
  };
  g.lineCap = "butt";
  segments.forEach((s, i) => {
    const count = s.bend ? 3 : 2;
    for (let k = 0; k < count; k += 1) {
      const { at, normal } = along(s, (k + 0.5) / count);
      g.strokeStyle = "rgba(4, 4, 12, 0.5)";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(at.x - normal.x * 7, at.y - normal.y * 7 + 0.8);
      g.lineTo(at.x + normal.x * 7, at.y + normal.y * 7 + 0.8);
      g.stroke();
      g.strokeStyle = mix("#4a3428", "#65483a", rnd(i * 5 + k));
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(at.x - normal.x * 6.8, at.y - normal.y * 6.8);
      g.lineTo(at.x + normal.x * 6.8, at.y + normal.y * 6.8);
      g.stroke();
    }
  });
  for (const [dy, width, color] of [[1, 1.8, "rgba(4, 4, 12, 0.6)"], [0, 1.5, "#6f7890"], [-0.4, 0.5, "#c3cce0"]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (const s of segments)
      for (const rail of [-4.2, 4.2])
        for (let k = 0; k <= 5; k += 1) {
          const { at, normal } = along(s, k / 5);
          if (k === 0) g.moveTo(at.x + normal.x * rail, at.y + normal.y * rail + dy);
          else g.lineTo(at.x + normal.x * rail, at.y + normal.y * rail + dy);
        }
    g.stroke();
  }
}

function wisp(ctx: Ctx, s: WorldShade, t: number) {
  // Pit gas: a burning wisp with a pale heart and hollow eyes.
  const { r } = s;
  const look = s.dir ? VEC[s.dir] : { x: 0, y: 0 };
  ctx.save();
  ctx.translate(s.x, s.y);
  const flame = (k: number) => {
    ctx.beginPath();
    ctx.moveTo(0, r * 1.05 * k);
    ctx.bezierCurveTo(-r * 1.25 * k, r * 1.05 * k, -r * 1.15 * k, -r * 0.25 * k, -r * 0.72 * k, -r * 0.62 * k);
    ctx.quadraticCurveTo(-r * 0.62 * k, -r * 1.02 * k, (-0.52 + 0.1 * Math.sin(t)) * r * k, -r * 1.28 * k);
    ctx.quadraticCurveTo(-r * 0.2 * k, -r * 0.98 * k, -r * 0.14 * k, -r * 0.92 * k);
    ctx.quadraticCurveTo(-r * 0.02 * k, -r * 1.3 * k, (0.16 + 0.16 * Math.sin(t + 1)) * r * k, -r * 1.62 * k);
    ctx.quadraticCurveTo(r * 0.4 * k, -r * 1.05 * k, r * 0.46 * k, -r * 0.84 * k);
    ctx.quadraticCurveTo(r * 0.6 * k, -r * 1 * k, (0.7 + 0.08 * Math.sin(t + 2)) * r * k, -r * 1.12 * k);
    ctx.bezierCurveTo(r * 1.12 * k, -r * 0.3 * k, r * 1.25 * k, r * 1.05 * k, 0, r * 1.05 * k);
    ctx.closePath();
  };
  const body = ctx.createLinearGradient(0, -r * 1.5, 0, r);
  body.addColorStop(0, mix(s.color, "#ffffff", 0.1, 0.55));
  body.addColorStop(0.45, s.color);
  body.addColorStop(1, mix(s.color, "#10102c", 0.35));
  ctx.fillStyle = body;
  flame(1);
  ctx.fill();
  ctx.save();
  ctx.translate(0, r * 0.22);
  const core = ctx.createRadialGradient(0, r * 0.1, 0, 0, 0, r * 0.95);
  core.addColorStop(0, mix(s.color, "#ffffff", 0.7, 0.95));
  core.addColorStop(1, mix(s.color, "#ffffff", 0.35, 0.1));
  ctx.fillStyle = core;
  flame(0.68);
  ctx.fill();
  ctx.restore();
  for (const k of [-1, 1]) {
    const ex = k * r * 0.36 + look.x * r * 0.16;
    const ey = -r * 0.1 + look.y * r * 0.14;
    ctx.fillStyle = s.frightened ? "#ffffff" : "#150a26";
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * (s.frightened ? 0.14 : 0.23), r * (s.frightened ? 0.14 : 0.32), k * -0.2, 0, TAU);
    ctx.fill();
    if (s.frightened) continue;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex + look.x * r * 0.09, ey + look.y * r * 0.14, r * 0.1, 0, TAU);
    ctx.fill();
  }
  if (s.frightened) {
    ctx.translate(0, r * 0.12);
    worriedMouth(ctx, r, s.flashing ? "#e0346a" : "#ffffff", 1.4);
  }
  ctx.restore();
}

const glowing = new WeakMap<HTMLCanvasElement, Cluster[]>();
let nowGlowing: Cluster[] = [];

/** The mine between two veins. */
const MINE_DARK = "#7f86a8";

const mine: GemScene = {
  background: "#080a14",
  foreground: "#e4ecff",
  muted: "#8d99bd",
  font: "ui-sans-serif, system-ui, sans-serif",
  paint(g, grid, tile, accent) {
    const width = grid[0].length * tile;
    const height = grid.length * tile;
    g.fillStyle = "#0b0e1a";
    g.fillRect(0, 0, width, height);
    grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c === " ") return;
        g.fillStyle = "#30364a";
        g.fillRect(x * tile, y * tile, tile, tile);
        for (let i = 0; i < 12; i += 1) {
          const seed = x * 41 + y * 77 + i * 13;
          const s = 0.8 + rnd(seed + 2) * 2;
          const px = (x + rnd(seed)) * tile;
          const py = (y + rnd(seed + 1)) * tile;
          g.fillStyle = "rgba(6, 8, 18, 0.45)";
          g.beginPath();
          g.ellipse(px + 0.5, py + 0.7, s, s * 0.75, 0, 0, TAU);
          g.fill();
          g.fillStyle = mix("#3b4259", "#5b6480", rnd(seed + 3));
          g.beginPath();
          g.ellipse(px, py, s, s * 0.7, rnd(seed + 4) * 3, 0, TAU);
          g.fill();
        }
      }),
    );
    rails(g, grid, tile);
    const path = wallPath(grid, tile, 2.2, 3, 2.6);
    groundShadow(g, path, 2, 7, 6, "rgba(2, 3, 10, 0.85)");
    for (let k = 5; k >= -2; k -= 1) fillAt(g, path, k, mix("#171b2c", "#343b55", (5 - k) / 7));
    g.save();
    g.translate(0, -3);
    g.fillStyle = "#57607f";
    g.fill(path);
    g.save();
    g.clip(path);
    // Broken rock: overlapping flat chips, brighter where they face the light.
    grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c !== "#") return;
        for (let i = 0; i < 7; i += 1) {
          const seed = x * 59 + y * 113 + i * 29;
          const cx = (x + rnd(seed)) * tile;
          const cy = (y + rnd(seed + 1)) * tile;
          const size = 4 + rnd(seed + 2) * 6;
          const turn = rnd(seed + 3) * TAU;
          const corner = (k: number) => ({ x: cx + Math.cos(turn + k * 1.45) * size * (0.7 + rnd(seed + k) * 0.5), y: cy + Math.sin(turn + k * 1.45) * size * (0.6 + rnd(seed + k + 9) * 0.5) });
          const tone = rnd(seed + 6);
          g.fillStyle = mix("#414a68", "#7d88ab", tone, 0.75);
          g.beginPath();
          for (let k = 0; k < 4; k += 1) g.lineTo(corner(k).x, corner(k).y);
          g.closePath();
          g.fill();
          g.strokeStyle = `rgba(214, 226, 255, ${0.1 + tone * 0.25})`;
          g.lineWidth = 0.6;
          g.beginPath();
          g.moveTo(corner(2).x, corner(2).y);
          g.lineTo(corner(3).x, corner(3).y);
          g.stroke();
        }
      }),
    );
    g.restore();
    g.strokeStyle = "rgba(196, 210, 246, 0.7)";
    g.lineWidth = 1;
    g.stroke(path);
    g.restore();
    for (const c of clusters(grid, tile, accent)) {
      g.save();
      g.globalCompositeOperation = "lighter";
      bloom(g, c.x, c.y - 5, 20, c.color, 0.45);
      g.restore();
      const n = 4;
      for (let i = 0; i < n; i += 1) {
        const k = [0, 3, 1, 2][i];
        const lean = (k - 1.5) * 0.42 + (rnd(c.seed + k) - 0.5) * 0.2;
        const h = (k === 1 || k === 2 ? 14 : 9) * c.size * (0.85 + rnd(c.seed + k + 4) * 0.3);
        crystal(g, c.x + (k - 1.5) * 3.6, c.y + (k === 1 || k === 2 ? 2 : 0.5), h, 2.3 * c.size, lean, c.color);
      }
    }
  },
  glimmer(ctx, x, y, now, animate) {
    // A raw gold nugget with one bright face.
    const glint = animate && Math.sin(now / 300 + x * 1.3 + y * 0.6) > 0.9;
    const level = brightness(x, y, 74);
    stamp(ctx, sprite(`mine|nugget|${glint}|${level}`, 6, scaleOf(ctx), (g) => {
      g.fillStyle = "rgba(2, 3, 10, 0.55)";
      g.beginPath();
      g.ellipse(0.6, 2, 3.3, 2.1, 0, 0, TAU);
      g.fill();
      const nugget = (points: [number, number][], fill: string) => {
        g.fillStyle = fill;
        g.beginPath();
        for (const [px, py] of points) g.lineTo(px, py);
        g.closePath();
        g.fill();
      };
      nugget([[-3.2, 0.6], [-1.6, -2.8], [1.6, -2.6], [3.2, 0.2], [1.8, 2.6], [-1.8, 2.6]], "#e09a1e");
      nugget([[-3.2, 0.6], [-1.6, -2.8], [0.6, -0.4], [-1.8, 2.6]], "#ffd34f");
      nugget([[-1.6, -2.8], [1.6, -2.6], [0.6, -0.4]], "#fff3b8");
      dim(g, level, MINE_DARK);
      if (!glint) return;
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "#ffffff";
      g.fillRect(-4, -1.6, 6, 0.8);
      g.fillRect(-1.4, -4.2, 0.8, 6);
    }), x, y);
  },
  prism(ctx, x, y, now, animate) {
    // A mine cart on the rails, heaped with burning crystals.
    const pulse = animate ? 1 + Math.sin(now / 260) * 0.07 : 1;
    ctx.save();
    ctx.translate(x, y + 2);
    bloom(ctx, 0, -4, 17 * pulse, "#fff0b0", 0.7);
    for (const [dx, h, w, lean] of [[-4.6, 8, 2.1, -0.42], [4.6, 8, 2.1, 0.42], [-1.7, 11.5, 2.6, -0.12], [2, 13, 2.7, 0.1]] as const) crystal(ctx, dx, 0, h * pulse, w, lean, "#ffe27a");
    ctx.fillStyle = "#6d4a35";
    ctx.beginPath();
    ctx.moveTo(-8.4, -1);
    ctx.lineTo(8.4, -1);
    ctx.lineTo(6.4, 6);
    ctx.lineTo(-6.4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#aab4cc";
    ctx.fillRect(-9, -1.8, 18, 1.8);
    ctx.fillRect(-3.8, 0, 1.4, 6);
    ctx.fillRect(2.4, 0, 1.4, 6);
    for (const k of [-4, 4]) {
      ctx.fillStyle = "#1a1e2e";
      ctx.beginPath();
      ctx.arc(k, 6.8, 2.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#aab4cc";
      ctx.beginPath();
      ctx.arc(k, 6.8, 1, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },
  gem(ctx, gem, now, animate) {
    cutStone(ctx, gem, now, animate, null);
    // The head lamp, on a strap above the mouth.
    ctx.save();
    ctx.translate(gem.x, gem.y);
    if (gem.dir === "left") ctx.scale(-1, 1);
    else ctx.rotate(ANGLE[gem.dir]);
    ctx.rotate(-0.95);
    ctx.fillStyle = "#2a2f42";
    ctx.beginPath();
    ctx.roundRect(gem.r - 2.2, -2.9, 4, 5.8, 1.3);
    ctx.fill();
    ctx.fillStyle = "#fff4c4";
    ctx.beginPath();
    ctx.arc(gem.r + 1.7, 0, 2, 0, TAU);
    ctx.fill();
    ctx.restore();
  },
  shade(ctx, s, now, animate) {
    const beat = animate ? Math.floor(((now / 150 + s.id * 1.7) / TAU) * 16) % 16 : 0;
    const k = scaleOf(ctx);
    ctx.globalCompositeOperation = "lighter";
    stamp(ctx, sprite(`mine|bloom|${s.color}`, s.r * 2.1, k, (g) => bloom(g, 0, 0, s.r * 2.1, s.color, 0.4)), s.x, s.y);
    ctx.globalCompositeOperation = "source-over";
    stamp(ctx, sprite(`mine|wisp|${s.color}|${s.dir}|${s.frightened}${s.flashing}|${beat}`, 18, k, (g) => wisp(g, { ...s, x: 0, y: 0 }, (beat / 16) * TAU)), s.x, s.y);
  },
  under(ctx, scene, layer, now, animate) {
    const { grid, tile, gem, shades, accent } = scene;
    const veins = (nowGlowing = onceFor(glowing, layer, () => clusters(grid, tile, accent)));
    const lamps: Lamp[] = veins.map((c) => ({ x: c.x, y: c.y - 4, radius: 62, color: c.color, power: 0.44 }));
    lightGlimmers(layer, lamps, gem);
    const moving: Lamp[] = shades.map((s) => ({ x: s.x, y: s.y, radius: 62, color: s.color, power: 0.75 }));
    if (gem) {
      moving.push({ x: gem.x, y: gem.y, radius: 74, color: "#fff3d6", power: 0.7 });
      // The head lamp reaches down the tunnel until it meets a wall.
      const v = VEC[gem.dir];
      for (let i = 1; i <= 5; i += 1) {
        const x = gem.x + v.x * tile * i;
        const y = gem.y + v.y * tile * i;
        if (!open(grid, Math.floor(x / tile), Math.floor(y / tile))) break;
        moving.push({ x, y, radius: 34 + i * 5, color: "#ffe7ab", power: 0.62 - i * 0.09 });
      }
    }
    lampLight(ctx, layer, scene, () => ({ ambient: MINE_DARK, still: [], flicker: lamps, prism: { radius: 70, color: "#ffe9a8", power: 0.95 } }), moving, (i) => (animate ? 0.2 + 0.2 * Math.sin(now / 900 + i * 1.7) : 0.2));
  },
  over(ctx, _scene, now, animate) {
    const veins = nowGlowing;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    veins.forEach((c, i) => {
      const twinkle = animate ? Math.sin(now / 520 + i * 2.4) : 0.4;
      if (twinkle < 0.55) return;
      const len = 5 * ((twinkle - 0.55) / 0.45);
      const x = c.x + (rnd(c.seed + 70) - 0.5) * 8;
      const y = c.y - 8 - rnd(c.seed + 71) * 5;
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.fillRect(x - len, y - 0.4, len * 2, 0.8);
      ctx.fillRect(x - 0.4, y - len, 0.8, len * 2);
    });
    ctx.restore();
  },
};

export const GEM_WORLDS = { tomb, mine } satisfies Record<string, GemScene>;
