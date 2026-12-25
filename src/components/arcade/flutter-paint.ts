import { blit } from "./canvas-blit";
import { mix, withAlpha } from "./engine";
import { HEIGHT, PIPE_W, TIP, WIDTH } from "./flutter-base";
import { pictureStore } from "./flutter-pen";

/**
 * Tools for Flutter's painted sceneries and pillars: soft light, mist, textures and layers that are painted once, in
 * great detail, and then only moved. Art styles do not use these; they redraw the simpler shapes in flutter-scenes.ts.
 */

export type Ctx = CanvasRenderingContext2D;
export type Paint = (g: Ctx) => void;
/** A painted scenery. `place` is the stage: day, sunset, night, storm or space. */
export type Painted = {
  sky: (c: Ctx, offset: number, now: number, animate: boolean, place: number) => void;
  ground: (c: Ctx, offset: number, now: number, animate: boolean, place: number) => void;
  /** Air, weather and the light of the place, over everything but the score. */
  front: (c: Ctx, now: number, animate: boolean, full: boolean, place: number) => void;
};

export const TAU = Math.PI * 2;
export const rnd = (seed: number) => {
  const v = Math.sin(seed * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
};
/** A repeatable row of random numbers, so a tile painted twice comes out the same. */
export const dice = (seed: number) => {
  let n = seed * 97;
  return (a = 0, b = 1) => a + rnd((n += 1)) * (b - a);
};
export const wrap = (v: number, span: number) => ((v % span) + span) % span;

// ---------------------------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------------------------

const pictures = pictureStore(52e6);
const steps = { left: Infinity, short: false };
let empty: HTMLCanvasElement | null = null;
const nothing = () => (empty ??= blank(1, 1)[0]);

export function blank(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return [canvas, canvas.getContext("2d")!];
}

/** Paints once, `w` by `h` world units. `blur` paints small and enlarges in steps: soft everywhere, unlike ctx.filter. */
export function picture(key: string, w: number, h: number, paint: Paint, scale = 2, blur = 1, finish?: (canvas: HTMLCanvasElement) => void) {
  if (pictures.has(key)) return pictures.get(key, nothing);
  if (steps.left <= 0) {
    steps.short = true;
    return nothing();
  }
  const before = steps.short;
  steps.short = false;
  const make = () => {
    let s = scale / blur;
    let [canvas, g] = blank(w * s, h * s);
    g.scale(s, s);
    paint(g);
    while (s < Math.min(scale, 1)) {
      s *= 2;
      const [bigger, b] = blank(w * s, h * s);
      b.imageSmoothingQuality = "high";
      b.drawImage(canvas, 0, 0, bigger.width, bigger.height);
      [canvas, g] = [bigger, b];
    }
    finish?.(canvas);
    return canvas;
  };
  const canvas = make();
  // A picture that had to do without one of its parts is made again next time.
  const whole = !steps.short;
  steps.short ||= before;
  if (!whole) return canvas;
  if (canvas.width * canvas.height > 40000) steps.left -= 1;
  return pictures.get(key, () => canvas);
}

/** Runs `draw` but lets it paint only one large new picture. Returns true once everything it needs is there. */
export function oneStep(draw: () => void) {
  steps.left = 1;
  steps.short = false;
  draw();
  const done = !steps.short;
  steps.left = Infinity;
  steps.short = false;
  return done;
}

/** The still part of a sky, one finished picture per place. */
export function backdrop(c: Ctx, key: string, place: number, paint: (g: Ctx) => void) {
  blit(c, picture(`${key}|back|${place}`, WIDTH, HEIGHT, paint), 0, 0, WIDTH, HEIGHT);
}

/** The light of a place over the whole scene, as [top, bottom, strength]. */
export function wash(c: Ctx, place: number, lights: Record<number, [string, string, number]>) {
  const light = lights[place];
  if (light) veil(c, [[0, mix("#ffffff", light[0], light[2])], [1, mix("#ffffff", light[1], light[2])]], 1, "multiply");
}

/** Copies side by side, a whole number of screen pixels apart, so no seam shows between them. */
function tiled(c: Ctx, canvas: HTMLCanvasElement, shift: number, y: number, w: number, h: number) {
  const k = c.getTransform().a || 1;
  const step = Math.max(1, Math.round(w * k)) / k;
  for (let x = -wrap(shift, w); x < WIDTH; x += step) blit(c, canvas, x, y, w, h);
}

/** A layer that repeats sideways every `w`. It is painted three times over so shapes crossing the seam line up; `base` goes under them once. */
export function strip(c: Ctx, key: string, w: number, y: number, h: number, shift: number, paint: Paint, scale = 2, blur = 1, finish?: (canvas: HTMLCanvasElement) => void, base?: Paint) {
  const canvas = picture(key, w, h, (g) => {
    base?.(g);
    for (const ox of [-w, 0, w]) {
      g.save();
      g.translate(ox, 0);
      paint(g);
      g.restore();
    }
  }, scale, blur, finish);
  tiled(c, canvas, shift, y, w, h);
}

/** Light along the edges that face (dx, dy): the shape's own outline minus the shape moved away from the light. */
export function rim(canvas: HTMLCanvasElement, dx: number, dy: number, color: string, alpha: number) {
  const [edge, g] = blank(canvas.width, canvas.height);
  g.drawImage(canvas, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color;
  g.fillRect(0, 0, edge.width, edge.height);
  g.globalCompositeOperation = "destination-out";
  g.drawImage(canvas, -dx, -dy);
  const c = canvas.getContext("2d")!;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-atop";
  c.globalAlpha = alpha;
  c.drawImage(edge, 0, 0);
  c.restore();
}

export function glow(c: Ctx, x: number, y: number, r: number, color: string, alpha: number, stretch = 1) {
  const canvas = picture(`glow|${color}`, 64, 64, (g) => {
    const light = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, color);
    light.addColorStop(0.35, withAlpha(color, 0.42));
    light.addColorStop(0.7, withAlpha(color, 0.1));
    light.addColorStop(1, withAlpha(color, 0));
    g.fillStyle = light;
    g.fillRect(0, 0, 64, 64);
  }, 1);
  const before = c.globalAlpha;
  c.globalAlpha = before * alpha;
  c.drawImage(canvas, x - r * stretch, y - r, r * 2 * stretch, r * 2);
  c.globalAlpha = before;
}

/** Fills the field with a vertical gradient. */
export function veil(c: Ctx, stops: [number, string][], alpha: number, op: GlobalCompositeOperation = "source-over", y = 0, h = HEIGHT) {
  if (alpha <= 0) return;
  const g = c.createLinearGradient(0, y, 0, y + h);
  for (const [at, color] of stops) g.addColorStop(at, color);
  c.save();
  c.globalCompositeOperation = op;
  c.globalAlpha *= alpha;
  c.fillStyle = g;
  c.fillRect(-12, y, WIDTH + 24, h);
  c.restore();
}

/** Lays mist over a finished layer, from nothing at `from` to `alpha` at the bottom: one picture to draw instead of two. */
export const misted = (canvas: HTMLCanvasElement, from: number, h: number, color: string, alpha: number) => {
  const g = canvas.getContext("2d")!;
  const k = canvas.height / h;
  g.setTransform(1, 0, 0, 1, 0, 0);
  const fog = g.createLinearGradient(0, from * k, 0, canvas.height);
  fog.addColorStop(0, withAlpha(color, 0));
  fog.addColorStop(1, withAlpha(color, alpha));
  g.fillStyle = fog;
  g.fillRect(0, from * k, canvas.width, canvas.height);
};

/** Winding ridges and grooves that tile: many waves of one length in all directions. `line` keeps only thin veins. */
export function maze(key: string, turns: number, low: string, high: string, line = false) {
  const size = 160;
  return picture(`maze|${key}|${low}|${high}`, size, size, (g) => {
    const r = dice(key.length * 31 + turns);
    const waves = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI + r(0, 0.2);
      return [Math.round(Math.cos(a) * turns), Math.round(Math.sin(a) * turns), r(0, TAU)];
    });
    const height = new Float32Array(size * size);
    for (let y = 0; y < size; y += 1)
      for (let x = 0; x < size; x += 1) {
        let v = 0;
        for (const [a, b, p] of waves) v += Math.cos(((a * x + b * y) / size) * TAU + p);
        height[y * size + x] = line ? Math.max(0, 1 - Math.abs(v) / 0.9) : 1 / (1 + Math.exp(-v * 1.1));
      }
    const [dark, bright] = [low, high].map((color) => {
      g.fillStyle = color;
      g.fillRect(0, 0, 1, 1);
      return g.getImageData(0, 0, 1, 1).data;
    });
    const image = g.createImageData(size, size);
    for (let y = 0; y < size; y += 1)
      for (let x = 0; x < size; x += 1) {
        const i = y * size + x;
        const v = height[i];
        // Light from the top right gives the ridges their relief.
        const slope = line ? 0 : (v - height[wrap(y - 1, size) * size + wrap(x + 1, size)]) * 150;
        for (let k = 0; k < 3; k += 1) image.data[i * 4 + k] = dark[k] + (bright[k] - dark[k]) * v + slope;
        image.data[i * 4 + 3] = line ? v * v * 255 : 255;
      }
    g.putImageData(image, 0, 0);
  }, 1);
}

export function textured(g: Ctx, canvas: HTMLCanvasElement, scale: number, x = 0, y = 0) {
  const p = g.createPattern(canvas, "repeat")!;
  p.setTransform(new DOMMatrix().translate(x, y).scale(scale));
  return p;
}

/** How long a painted pillar is; nothing on screen is ever longer. */
export const PILLAR = 460;

/** The hitbox outline of a lower pillar whose point sits at 0. */
export function outline(g: Ctx, length = PILLAR) {
  g.beginPath();
  g.moveTo(0, length);
  g.lineTo(0, TIP);
  g.lineTo(PIPE_W / 2, 0);
  g.lineTo(PIPE_W, TIP);
  g.lineTo(PIPE_W, length);
}

export function rain(c: Ctx, color: string, width: number, weight: number, now: number, full: boolean) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = "round";
  c.globalAlpha = weight * 0.42;
  c.beginPath();
  for (let i = 0; i < (full ? 64 : 30); i += 1) {
    const fall = 0.75 + rnd(i + 7) * 0.5;
    const y = ((rnd(i) * 800 + now * fall) % 720) - 50;
    const x = wrap(rnd(i + 41) * 620 - now * fall * 0.22, 620) - 40;
    c.moveTo(x, y);
    c.lineTo(x - 5, y + 14 + rnd(i + 3) * 10);
  }
  c.stroke();
  c.restore();
}

/** Distant lightning: a soft sheet of light every few seconds, never a hard flash. */
export function sheet(c: Ctx, color: string, weight: number, now: number) {
  const beat = (now % 7400) / 7400;
  if (beat < 0.05) veil(c, [[0, color], [1, "#000000"]], weight * Math.sin((beat / 0.05) * Math.PI) * 0.3, "screen");
}

export function sparksOf(c: Ctx, count: number, offset: number, now: number, animate: boolean, weight: number, color: string, floor: number) {
  c.save();
  c.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    const twinkle = animate ? 0.65 + 0.35 * Math.sin(now / 600 + i * 2.1) : 0.85;
    c.globalAlpha = weight * twinkle * (0.3 + rnd(i + 33) * 0.7);
    c.beginPath();
    c.arc(wrap(rnd(i + 1) * WIDTH - offset * (0.02 + rnd(i + 5) * 0.03), WIDTH), rnd(i + 91) * floor, 0.6 + rnd(i + 17) * 1.2, 0, TAU);
    c.fill();
  }
  c.restore();
}

/** A long pointed leaf or blade: from the origin along `angle`, bending by `bend`. */
export function blade(g: Ctx, x: number, y: number, length: number, width: number, angle: number, bend: number) {
  const tx = x + Math.cos(angle) * length;
  const ty = y + Math.sin(angle) * length;
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const mx = (x + tx) / 2 + nx * bend;
  const my = (y + ty) / 2 + ny * bend;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(mx + nx * width, my + ny * width, tx, ty);
  g.quadraticCurveTo(mx - nx * width, my - ny * width, x, y);
}


// ---------------------------------------------------------------------------------------------
// Skies and land that take on the light of a place
// ---------------------------------------------------------------------------------------------

/** Sky, light and air of one place. */
export type Air = {
  stops: [number, string][];
  /** Sun or moon: x, y, radius, its light and its edge. */
  disc?: [number, number, number, string, string];
  moon?: boolean;
  halo: string;
  stars?: number;
  nebula?: string[];
  /** Clouds: lit side, shaded side, how many. */
  cloud: [string, string, number];
  tint: string;
  mist: string;
  /** How brightly lamps and windows burn, 0 to 1. */
  lamp: number;
};

/** The finished sky of a place, with clouds that drift in front of it. */
export function heaven(c: Ctx, key: string, place: number, air: Air, shift: number, now: number) {
  backdrop(c, key, place, (g) => {
    veil(g, air.stops, 1);
    const r = dice(place * 7 + 5);
    if (air.nebula)
      for (let i = 0; i < 170; i += 1) {
        const t = r();
        glow(g, t * 600 - 60, 380 - t * 380 + r(-1, 1) * r(0, 84), r(16, 60), air.nebula[i % air.nebula.length], 0.17, 1.3);
      }
    if (air.stars) sparksOf(g, Math.round(air.stars * 150), 0, 0, false, Math.min(1, air.stars), "#fff8ea", 400);
    if (!air.disc) return;
    const [x, y, size, light, edge] = air.disc;
    for (const [k, a] of [[5.6, 0.34], [3, 0.4], [1.8, 0.42]]) glow(g, x, y, size * k, air.halo, a);
    const face = g.createRadialGradient(x + size * 0.3, y - size * 0.34, size * 0.1, x, y, size * 1.05);
    face.addColorStop(0, mix(light, "#ffffff", 0.6));
    face.addColorStop(0.65, light);
    face.addColorStop(1, edge);
    g.save();
    g.fillStyle = face;
    g.beginPath();
    g.arc(x, y, size, 0, TAU);
    g.fill();
    if (air.moon) {
      g.clip();
      for (const [dx, dy, s] of [[-0.38, -0.35, 0.32], [-0.1, -0.5, 0.24], [0.24, -0.24, 0.25], [-0.5, 0.06, 0.22], [-0.2, 0.18, 0.18], [0.15, 0.5, 0.14]])
        for (let i = 0; i < 7; i += 1) glow(g, x + (dx + r(-0.13, 0.13)) * size, y + (dy + r(-0.1, 0.1)) * size, s * size * r(0.7, 1.3), mix(edge, "#38405a", 0.45), 0.3, r(0.8, 1.5));
      for (let i = 0; i < 24; i += 1) glow(g, x + r(-0.85, 0.85) * size, y + r(-0.85, 0.85) * size, r(2, 4.6), i % 2 ? "#fffef4" : mix(edge, "#38405a", 0.3), 0.5);
    }
    g.restore();
  });
  const [lit, shade, amount] = air.cloud;
  if (amount)
    for (const [k, speed, y] of [[0, 0.03, 0], [1, 0.06, 74]])
      strip(c, `${key}|clouds|${place}|${k}`, 900, y - 20, 300, shift * speed + (now / 1000) * (2 + k * 2) + k * 370, (g) => {
        const r = dice(place * 11 + k * 5 + 3);
        for (let i = 0; i < Math.round(5 * amount); i += 1) {
          const x = r(0, 900);
          const cy = r(70, 210);
          const long = r(60, 130);
          for (let n = 0; n < 16; n += 1) glow(g, x + r(-1, 1) * long, cy + r(-6, 18), r(20, 42), shade, 0.36, 1.8);
          for (let n = 0; n < 13; n += 1) {
            const d = r(-0.8, 0.8);
            glow(g, x + d * long, cy - (1 - d * d) * 30 + r(-9, 9), r(11, 27), lit, 0.26, 1.5);
          }
        }
      }, 0.5);
}

type Lamp = { x: number; y: number; w: number; h: number; color: string; round: boolean };
const lampsOf = new Map<string, Lamp[]>();
/** Paints a light: glass, bars and frame. It stays bright when night dims the wall round it. */
export type AddLamp = (x: number, y: number, w: number, h: number, color?: string, round?: boolean) => void;

function glass(g: Ctx, { x, y, w, h, round }: Lamp) {
  g.beginPath();
  if (round) g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU);
  else {
    g.moveTo(x, y + h);
    g.lineTo(x, y + w * 0.5);
    g.quadraticCurveTo(x + w * 0.08, y + w * 0.1, x + w / 2, y);
    g.quadraticCurveTo(x + w * 0.92, y + w * 0.1, x + w, y + w * 0.5);
    g.lineTo(x + w, y + h);
    g.closePath();
  }
}

export type Land = {
  key: string;
  place: number;
  air: Air;
  w: number;
  y: number;
  h: number;
  shift: number;
  paint: (g: Ctx, lamp: AddLamp) => void;
  /** Goes under the painting once, over the full width. */
  base?: Paint;
  scale?: number;
  blur?: number;
  /** Light along the edges: how far, from where, color, strength. */
  edge?: [number, number, string, number];
  /** Mist from this height down, and how thick it gets. */
  mist?: [number, number];
  /** Distance: how far the whole layer fades into the air of the place. */
  haze?: number;
  /** Painted after the light of the place, so it keeps its own: lava, flames. */
  shine?: (g: Ctx, air: Air) => void;
};

/** One layer of land. It is painted once in neutral light; every place gets a copy in its own light and air. */
export function land(c: Ctx, { key, place, air, w, y, h, shift, paint, base, scale = 2, blur = 1, edge, mist, haze, shine }: Land) {
  const thrice = (g: Ctx, draw: Paint) => {
    for (const ox of [-w, 0, w]) {
      g.save();
      g.translate(ox, 0);
      draw(g);
      g.restore();
    }
  };
  const finished = picture(`${key}|${place}`, w, h, (g) => {
    const plain = picture(`${key}|plain`, w, h, (p) => {
      const lamps: Lamp[] = [];
      base?.(p);
      // Painted once with room on both sides; what hangs over one end is laid onto the other.
      const side = Math.min(320, w / 2);
      const k = scale / blur;
      const [wide, q] = blank((w + side * 2) * k, h * k);
      q.setTransform(k, 0, 0, k, side * k, 0);
      paint(q, (lx, ly, lw, lh, color = "#ffc862", round = false) => {
          const lamp = { x: lx, y: ly, w: lw, h: lh, color, round };
          lamps.push(lamp);
          q.save();
          glass(q, lamp);
          q.strokeStyle = "rgba(12, 6, 18, 0.7)";
          q.lineWidth = Math.max(1.6, lw * 0.24);
          q.lineJoin = "round";
          q.stroke();
          q.fillStyle = mix(color, "#2a1420", 0.55);
          q.fill();
          q.restore();
        });
      lampsOf.set(key, lamps);
      p.drawImage(wide, side * k, 0, w * k, h * k, 0, 0, w, h);
      p.drawImage(wide, 0, 0, side * k, h * k, w - side, 0, side, h);
      p.drawImage(wide, (w + side) * k, 0, side * k, h * k, 0, 0, side, h);
    }, scale, blur, edge && ((canvas) => rim(canvas, edge[0], edge[1], edge[2], edge[3])));
    g.drawImage(plain, 0, 0, w, h);
    g.save();
    g.globalCompositeOperation = "multiply";
    g.fillStyle = air.tint;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(plain, 0, 0, w, h);
    if (haze) {
      g.globalCompositeOperation = "source-atop";
      g.globalAlpha = haze;
      g.fillStyle = air.mist;
      g.fillRect(0, 0, w, h);
    }
    g.restore();
    if (mist) {
      // Mist lies on the land and between it, but never above the ridge.
      const fog = g.createLinearGradient(0, mist[0], 0, h);
      fog.addColorStop(0, withAlpha(air.mist, 0));
      fog.addColorStop(1, withAlpha(air.mist, mist[1]));
      g.fillStyle = fog;
      g.fillRect(0, mist[0], w, h);
    }
    thrice(g, (q) => {
      for (const lamp of lampsOf.get(key) ?? []) {
        const { x, y: ly, w: lw, h: lh, color, round } = lamp;
        q.save();
        q.globalAlpha = air.lamp;
        q.globalCompositeOperation = "lighter";
        glow(q, x + lw / 2, ly + lh / 2, Math.max(lw, lh) * 1.5, color, 0.42);
        q.globalCompositeOperation = "source-over";
        const light = q.createRadialGradient(x + lw / 2, ly + lh * 0.7, 0, x + lw / 2, ly + lh * 0.6, Math.max(lw, lh) * 0.75);
        light.addColorStop(0, mix(color, "#fffbe4", 0.75));
        light.addColorStop(0.55, color);
        light.addColorStop(1, mix(color, "#a03a1c", 0.55));
        q.fillStyle = light;
        glass(q, lamp);
        q.fill();
        if (!round && lw > 3) {
          q.strokeStyle = "rgba(40, 16, 20, 0.85)";
          q.lineWidth = Math.max(0.6, lw * 0.1);
          q.beginPath();
          q.moveTo(x + lw / 2, ly);
          q.lineTo(x + lw / 2, ly + lh);
          for (let k = 1; k < Math.max(2, Math.round((lh / lw) * 1.6)); k += 1) {
            const at = ly + lh * (k / Math.max(2, Math.round((lh / lw) * 1.6)));
            q.moveTo(x, at);
            q.lineTo(x + lw, at);
          }
          q.stroke();
        }
        q.restore();
      }
      shine?.(q, air);
    });
  }, scale);
  tiled(c, finished, shift, y, w, h);
}

// ---------------------------------------------------------------------------------------------
// Building
// ---------------------------------------------------------------------------------------------

export type Dice = (a?: number, b?: number) => number;

/** Darkens the left of a shape and lights its right, laid over a finished surface. */
export function rounded(g: Ctx, x: number, y: number, w: number, h: number, depth = 0.6, light = 0.2) {
  const side = g.createLinearGradient(x, 0, x + w, 0);
  side.addColorStop(0, `rgba(8, 4, 20, ${depth})`);
  side.addColorStop(0.55, "rgba(8, 4, 20, 0.04)");
  side.addColorStop(0.86, `rgba(255, 246, 224, ${light})`);
  side.addColorStop(1, "rgba(8, 4, 20, 0.2)");
  g.fillStyle = side;
  g.fillRect(x, y, w, h);
}

/** A wall of single stones, each a little different, with a lit upper edge. */
export function stones(g: Ctx, x: number, y: number, w: number, h: number, tone: string, row: number, r: Dice) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = mix(tone, "#0a0616", 0.62);
  g.fillRect(x, y, w, h);
  for (let ry = y + h - row; ry > y - row; ry -= row)
    for (let rx = x - r(0, row * 1.6); rx < x + w; ) {
      const long = row * r(1.1, 2.3);
      g.fillStyle = mix(tone, r() > 0.5 ? "#fff0d8" : "#140c28", r(0.02, 0.26));
      g.fillRect(rx, ry, long - row * 0.14, row * 0.86);
      g.fillStyle = "rgba(255, 246, 226, 0.2)";
      g.fillRect(rx, ry, long - row * 0.14, row * 0.13);
      rx += long;
    }
  // Damp runs down from above.
  for (let i = 0; i < w / 5; i += 1) {
    const at = x + r(0, w);
    const run = g.createLinearGradient(0, y, 0, y + h * r(0.3, 1));
    run.addColorStop(0, "rgba(10, 6, 22, 0.34)");
    run.addColorStop(1, "rgba(10, 6, 22, 0)");
    g.fillStyle = run;
    g.fillRect(at, y, r(0.8, 3), h);
  }
  rounded(g, x, y, w, h);
  g.restore();
}

/** Rows of shingles inside the current path; lit from the right. */
export function shingles(g: Ctx, x: number, y: number, w: number, h: number, tone: string, size: number, r: Dice) {
  g.save();
  g.clip();
  g.fillStyle = mix(tone, "#07040f", 0.55);
  g.fillRect(x, y, w, h);
  let row = 0;
  for (let ry = y; ry < y + h + size; ry += size * 0.72, row += 1)
    for (let rx = x - (row % 2) * size * 0.5; rx < x + w + size; rx += size) {
      g.fillStyle = mix(tone, r() > 0.55 ? "#ffe9cf" : "#0c0718", r(0, 0.24));
      g.beginPath();
      g.moveTo(rx + 0.3, ry - size * 0.4);
      g.lineTo(rx + size - 0.3, ry - size * 0.4);
      g.lineTo(rx + size - 0.3, ry + size * 0.3);
      g.quadraticCurveTo(rx + size / 2, ry + size * 0.86, rx + 0.3, ry + size * 0.3);
      g.fill();
    }
  rounded(g, x, y, w, h, 0.62, 0.3);
  g.restore();
}

/** A rough heap of rock: shaded faces and cracks inside the current path. */
export function rocky(g: Ctx, x: number, y: number, w: number, h: number, tone: string, r: Dice, dense = 1) {
  g.save();
  g.clip();
  g.fillStyle = tone;
  g.fillRect(x, y, w, h);
  for (let i = 0; i < ((w * h) / 420) * dense; i += 1) {
    const px = x + r(0, w);
    const py = y + r(0, h);
    const size = r(5, 17);
    g.fillStyle = r() > 0.5 ? `rgba(255, 238, 220, ${r(0.03, 0.15)})` : `rgba(8, 4, 18, ${r(0.08, 0.32)})`;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + size * r(0.2, 0.7), py + size * r(0.5, 1.4));
    g.lineTo(px - size * r(0.1, 0.5), py + size * r(0.9, 1.9));
    g.lineTo(px - size * r(0.3, 0.7), py + size * r(0.2, 0.8));
    g.fill();
  }
  g.lineWidth = 0.8;
  for (let i = 0; i < ((w * h) / 1500) * dense; i += 1) {
    let px = x + r(0, w);
    let py = y + r(0, h);
    g.strokeStyle = `rgba(6, 3, 14, ${r(0.3, 0.65)})`;
    g.beginPath();
    g.moveTo(px, py);
    for (let k = 0; k < 4; k += 1) g.lineTo((px += r(-6, 6)), (py += r(4, 11)));
    g.stroke();
  }
  g.restore();
}

/** An old bare tree: every branch bends, thins and forks. */
export function gnarl(g: Ctx, x: number, y: number, length: number, angle: number, width: number, depth: number, tone: string, r: Dice) {
  const bend = r(-0.34, 0.34);
  const mx = x + Math.cos(angle + bend) * length * 0.55;
  const my = y + Math.sin(angle + bend) * length * 0.55;
  const ex = x + Math.cos(angle) * length;
  const ey = y + Math.sin(angle) * length;
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const end = width * 0.66;
  const body = g.createLinearGradient(x - nx * width, y - ny * width, x + nx * width, y + ny * width);
  body.addColorStop(0, mix(tone, "#fff0dc", 0.16));
  body.addColorStop(0.5, tone);
  body.addColorStop(1, mix(tone, "#04020a", 0.5));
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(x + (nx * width) / 2, y + (ny * width) / 2);
  g.quadraticCurveTo(mx + (nx * width) / 2, my + (ny * width) / 2, ex + (nx * end) / 2, ey + (ny * end) / 2);
  g.lineTo(ex - (nx * end) / 2, ey - (ny * end) / 2);
  g.quadraticCurveTo(mx - (nx * width) / 2, my - (ny * width) / 2, x - (nx * width) / 2, y - (ny * width) / 2);
  g.fill();
  if (width > 7) {
    // Bark.
    g.lineWidth = 0.8;
    for (let i = 0; i < width; i += 1) {
      const o = r(-0.42, 0.42) * width;
      g.strokeStyle = i % 2 ? "rgba(4, 2, 10, 0.5)" : "rgba(255, 236, 214, 0.16)";
      g.beginPath();
      g.moveTo(x + nx * o, y + ny * o);
      g.quadraticCurveTo(mx + nx * o, my + ny * o, ex + nx * o * 0.6, ey + ny * o * 0.6);
      g.stroke();
    }
  }
  if (depth <= 0) return;
  gnarl(g, ex, ey, length * r(0.66, 0.86), angle + r(0.16, 0.6), end * r(0.72, 0.95), depth - 1, tone, r);
  gnarl(g, ex, ey, length * r(0.6, 0.84), angle - r(0.2, 0.68), end * r(0.6, 0.86), depth - 1, tone, r);
  if (r() > 0.55) gnarl(g, mx, my, length * r(0.36, 0.6), angle + (r() > 0.5 ? 1 : -1) * r(0.7, 1.2), end * 0.42, Math.min(2, depth - 1), tone, r);
}
