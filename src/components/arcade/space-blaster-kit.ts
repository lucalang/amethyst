import { withAlpha } from "./engine";

/**
 * Shared drawing tools for Space Blaster's art styles and worlds. Pictures are painted once at the exact size they have
 * on screen and then only copied, which is many times cheaper than scaling or drawing gradients in every frame.
 */

export type Ctx = CanvasRenderingContext2D;
export type Paint = (g: Ctx, k: number) => void;

export const TAU = Math.PI * 2;
export const rnd = (seed: number) => {
  const v = Math.sin(seed * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
};

/** Finished pictures, longest unused first, up to a number of pixels. */
export function shelf(limit: number) {
  const kept = new Map<string, HTMLCanvasElement>();
  let pixels = 0;
  return (key: string, make: () => HTMLCanvasElement) => {
    let canvas = kept.get(key);
    if (canvas) kept.delete(key);
    else {
      canvas = make();
      pixels += canvas.width * canvas.height;
      for (const [old, picture] of kept) {
        if (pixels <= limit) break;
        kept.delete(old);
        pixels -= picture.width * picture.height;
      }
    }
    kept.set(key, canvas);
    return canvas;
  };
}

export function canvasOf(width: number, height: number, paint?: (g: Ctx) => void, alpha = true) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const g = canvas.getContext("2d", { alpha });
  if (g) paint?.(g);
  return canvas;
}

const sprites = shelf(18e6);

/**
 * A picture painted once around the origin, `w` by `h` world units. Upright ones land pixel for pixel; turned ones are
 * kept a little finer than the screen so they stay crisp.
 */
export function sprite(c: Ctx, key: string, w: number, h: number, paint: Paint) {
  const m = c.getTransform();
  const upright = !m.b && !m.c;
  const same = upright && Math.abs(m.a - m.d) < 1e-3;
  const k = Math.max(0.1, Math.round(Math.hypot(m.c, m.d) * (upright ? 1 : 1.3) * 50) / 50);
  const canvas = sprites(`${key}|${k}`, () =>
    canvasOf(w * k, h * k, (g) => {
      g.setTransform(k, 0, 0, k, (w * k) / 2, (h * k) / 2);
      paint(g, k);
    }),
  );
  if (!same) return c.drawImage(canvas, -w / 2, -h / 2, w, h);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(canvas, Math.round(m.e - (w * k) / 2), Math.round(m.f - (h * k) / 2));
  c.setTransform(m);
}

const blooms = shelf(3e6);

/** Soft light around a point. */
export function bloom(c: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  if (alpha <= 0) return;
  const m = c.getTransform();
  const size = Math.max(4, Math.round(r * Math.hypot(m.c, m.d)) * 2);
  // Very large ones are kept smaller: there is no detail in them to lose.
  const kept = size > 240 ? 240 : size;
  const canvas = blooms(`${color}|${kept}`, () =>
    canvasOf(kept, kept, (g) => {
      const light = g.createRadialGradient(kept / 2, kept / 2, 0, kept / 2, kept / 2, kept / 2);
      light.addColorStop(0, withAlpha(color, 1));
      light.addColorStop(0.4, withAlpha(color, 0.32));
      light.addColorStop(1, withAlpha(color, 0));
      g.fillStyle = light;
      g.fillRect(0, 0, kept, kept);
    }),
  );
  const before = c.globalAlpha;
  c.globalAlpha = before * Math.min(1, alpha);
  // Light has no direction, so a turned context is set upright: that copy is far cheaper.
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(canvas, Math.round(m.a * x + m.c * y + m.e - size / 2), Math.round(m.b * x + m.d * y + m.f - size / 2), size, size);
  c.setTransform(m);
  c.globalAlpha = before;
}

const layers = shelf(16e6);

/** A backdrop layer that repeats downwards. `paint` runs three times so shapes crossing the seam line up. */
export function tile(c: Ctx, key: string, width: number, height: number, offset: number, base: string | null, paint: Paint, once = false) {
  const m = c.getTransform();
  const k = m.a;
  const canvas = layers(`${key}|${width}x${height}|${k.toFixed(3)}`, () =>
    canvasOf(Math.round(width * k), Math.round(height * k), (g) => {
      g.setTransform(g.canvas.width / width, 0, 0, g.canvas.height / height, 0, 0);
      if (base) {
        g.fillStyle = base;
        g.fillRect(0, 0, width, height);
      }
      for (const oy of once ? [0] : [-height, 0, height]) {
        g.save();
        g.translate(0, oy);
        paint(g, k);
        g.restore();
      }
    }, base === null),
  );
  const y = Math.round((((offset % height) + height) % height) * k);
  const [left, top] = [Math.round(m.e), Math.round(m.f)];
  c.setTransform(1, 0, 0, 1, 0, 0);
  // Whole pictures on whole pixels: cutting out parts or landing in between is several times slower.
  if (y) c.drawImage(canvas, left, top + y - canvas.height);
  c.drawImage(canvas, left, top + y);
  c.setTransform(m);
}

/** Light or texture that never moves, laid over the whole field. */
export function overlay(c: Ctx, key: string, width: number, height: number, paint: Paint) {
  tile(c, key, width, height, 0, null, paint, true);
}
