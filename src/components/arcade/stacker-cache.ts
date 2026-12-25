/**
 * Pictures for Tower Stacker, painted once and then only copied. Copying pixel for pixel is many times cheaper than
 * scaling, so everything is painted at the exact size it has on screen and put down on whole pixels.
 */

type Ctx = CanvasRenderingContext2D;

export type Box = { x0: number; y0: number; x1: number; y1: number };
/** A picture of the area `box`, `res` pixels to the unit. */
export type Sprite = { canvas: HTMLCanvasElement; res: number; box: Box };

export function paintSprite(res: number, box: Box, paint: (g: Ctx) => void): Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((box.x1 - box.x0) * res));
  canvas.height = Math.max(1, Math.round((box.y1 - box.y0) * res));
  const g = canvas.getContext("2d");
  if (g) {
    g.setTransform(res, 0, 0, res, -box.x0 * res, -box.y0 * res);
    g.lineJoin = "round";
    paint(g);
  }
  return { canvas, res, box };
}

/** Puts a picture down with its origin at (x, y). While the camera zooms it is scaled, otherwise copied. */
export function stamp(c: Ctx, s: Sprite, x = 0, y = 0) {
  const { canvas, res, box } = s;
  const m = c.getTransform();
  if (m.b || m.c || Math.abs(m.a / res - 1) > 0.002) return c.drawImage(canvas, x + box.x0, y + box.y0, canvas.width / res, canvas.height / res);
  const left = Math.round(m.e + (x + box.x0) * m.a);
  const top = Math.round(m.f + (y + box.y0) * m.a);
  const cut = Math.max(0, -left);
  const drop = Math.max(0, -top);
  const wide = Math.min(canvas.width - cut, c.canvas.width - left - cut);
  const tall = Math.min(canvas.height - drop, c.canvas.height - top - drop);
  if (wide <= 0 || tall <= 0) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(canvas, cut, drop, wide, tall, left + cut, top + drop, wide, tall);
  c.setTransform(m);
}

/** A bounded store: when its pictures hold more than `limit` pixels, those not used for longest go. */
export function pictureStore(limit: number) {
  const all = new Map<string, Sprite>();
  let pixels = 0;
  const size = (s: Sprite) => s.canvas.width * s.canvas.height;
  return {
    has: (key: string) => all.has(key),
    get(key: string, make: () => Sprite) {
      let sprite = all.get(key);
      if (sprite) all.delete(key);
      else {
        sprite = make();
        pixels += size(sprite);
      }
      all.set(key, sprite);
      while (pixels > limit && all.size > 1) {
        const [oldest, old] = all.entries().next().value as [string, Sprite];
        all.delete(oldest);
        pixels -= size(old);
      }
      return sprite;
    },
  };
}

const views = new WeakMap<HTMLCanvasElement, { res: number; w: number; h: number }>();

/**
 * The size tower pictures are painted at on this canvas. It stays when the camera zooms out over a finished tower, so
 * nothing is painted anew for every step of the zoom.
 */
export function towerRes(c: Ctx) {
  const { width: w, height: h } = c.canvas;
  const now = Math.round(c.getTransform().a * 1000) / 1000;
  const view = views.get(c.canvas);
  if (view && view.w === w && view.h === h && now <= view.res * 1.002) return view.res;
  views.set(c.canvas, { res: now, w, h });
  return now;
}

/** Moves the origin onto a whole pixel, so that everything in the tower's space rounds the same way and nothing jitters. */
export function snapToPixels(c: Ctx) {
  const m = c.getTransform();
  c.setTransform(m.a, m.b, m.c, m.d, Math.round(m.e), Math.round(m.f));
}

// ---------------------------------------------------------------------------------------------
// The tower: finished slabs are merged, eight to a picture
// ---------------------------------------------------------------------------------------------

type Slab = { cx: number; cz: number; w: number; d: number; y0: number; y1: number; level: number; flash: number; top: boolean };

const CHUNK = 8;
const ISO = Math.cos(Math.PI / 6);
/** The first level of the picture that holds `level`. */
export const chunkStart = (level: number) => Math.floor(level / CHUNK) * CHUNK;

const chunks = new Map<string, { sprite: Sprite; done: string[] }>();

const around = (list: Slab[]): Box => {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const b of list) {
    const [x, y, hw, hh] = [(b.cx - b.cz) * ISO, (b.cx + b.cz) / 2, ((b.w + b.d) / 2) * ISO + 3, (b.w + b.d) / 4 + 3];
    box.x0 = Math.min(box.x0, x - hw);
    box.x1 = Math.max(box.x1, x + hw);
    box.y0 = Math.min(box.y0, y - hh - b.y1);
    box.y1 = Math.max(box.y1, y + hh - b.y0);
  }
  return box;
};

/** Draws the tower bottom-up. `blocks` has to start at a `chunkStart`; `draw` paints one slab. */
export function drawMerged<T extends Slab>(c: Ctx, key: string, blocks: T[], draw: (g: Ctx, b: T) => void) {
  const res = towerRes(c);
  for (let i = 0; i < blocks.length; ) {
    const start = chunkStart(blocks[i].level);
    const group: T[] = [];
    for (; i < blocks.length && chunkStart(blocks[i].level) === start; i += 1) group.push(blocks[i]);
    const moving = group.findIndex((b) => b.top || b.flash > 0);
    const still = moving < 0 ? group : group.slice(0, moving);
    if (still.length) {
      const names = still.map((b) => `${b.level},${b.cx.toFixed(2)},${b.cz.toFixed(2)},${b.w.toFixed(2)},${b.d.toFixed(2)}`);
      const id = `${key}|${start}|${res}`;
      let chunk = chunks.get(id);
      const known = chunk && chunk.done.length <= names.length && chunk.done.every((name, n) => name === names[n]);
      const room = around(still);
      const fits = chunk && room.x0 >= chunk.sprite.box.x0 && room.x1 <= chunk.sprite.box.x1 && room.y0 >= chunk.sprite.box.y0 && room.y1 <= chunk.sprite.box.y1;
      if (!chunk || !known || !fits) {
        // Room for the slabs still to come; they rarely reach further than the first one.
        const box = { ...room, y0: Math.min(room.y0, room.y0 - (CHUNK - still.length) * 14) };
        chunk = { sprite: paintSprite(res, box, () => {}), done: [] };
      }
      if (chunk.done.length < names.length) {
        const g = chunk.sprite.canvas.getContext("2d");
        if (g) for (const b of still.slice(chunk.done.length)) draw(g, b);
        chunk.done = names;
      }
      chunks.delete(id);
      chunks.set(id, chunk);
      if (chunks.size > 24) chunks.delete(chunks.keys().next().value!);
      stamp(c, chunk.sprite);
    }
    if (moving >= 0) for (const b of group.slice(moving)) draw(c, b);
  }
}
