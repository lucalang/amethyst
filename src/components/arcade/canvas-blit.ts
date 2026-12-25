type Ctx = CanvasRenderingContext2D;

/** Copies of a picture at the exact size it has on screen, for the last two screen sizes. */
const fits = new WeakMap<HTMLCanvasElement, Map<number, HTMLCanvasElement>>();

function fit(canvas: HTMLCanvasElement, w: number, h: number, k: number) {
  const width = Math.round(w * k);
  const height = Math.round(h * k);
  if (canvas.width === width && canvas.height === height) return canvas;
  let sizes = fits.get(canvas);
  if (!sizes) fits.set(canvas, (sizes = new Map()));
  let copy = sizes.get(k);
  if (!copy) {
    const made = document.createElement("canvas");
    made.width = Math.max(1, width);
    made.height = Math.max(1, height);
    const g = made.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(canvas, 0, 0, made.width, made.height);
    copy = made;
    if (sizes.size > 1) sizes.delete(sizes.keys().next().value!);
    sizes.set(k, copy);
  }
  return copy;
}

/**
 * Puts a picture down pixel for pixel. Copying is many times cheaper than scaling, and the big layers cover the whole
 * field several times over in every frame.
 */
export function blit(c: Ctx, canvas: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const m = c.getTransform();
  if (m.b || m.c) return c.drawImage(canvas, x, y, w, h);
  const copy = fit(canvas, w, h, m.a);
  const left = Math.round(m.e + x * m.a);
  const top = Math.round(m.f + y * m.a);
  const cut = Math.max(0, -left);
  const drop = Math.max(0, -top);
  const wide = Math.min(copy.width - cut, c.canvas.width - left - cut);
  const tall = Math.min(copy.height - drop, c.canvas.height - top - drop);
  if (wide <= 0 || tall <= 0) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(copy, cut, drop, wide, tall, left + cut, top + drop, wide, tall);
  c.setTransform(m);
}
