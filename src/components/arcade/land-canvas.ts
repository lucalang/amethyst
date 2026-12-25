"use client";

/**
 * Hand-drawn maps at full screen sharpness. Front Wars shows land on a grid that changes hands
 * all the time, and its art styles redraw it as wood, wool, paint or ink. A style is a small painter that gets,
 * for every screen pixel, whose land it is and how far the (rounded) border is away, and decides the pixel.
 *
 * The picture is kept at the exact size it has on screen, in a canvas that wraps round as the camera moves. Only
 * blocks around tiles that changed, or that just came into view, are painted again, a few milliseconds per frame.
 */

type Ctx = CanvasRenderingContext2D;

/** Pixels per block (the smallest piece that is painted again). */
const BLOCK = 16;
/** Largest piece painted in one go, in blocks. */
const RUN_X = 8;
const RUN_Y = 4;
/** Blocks kept ready outside the visible part. */
const RING = 3;
const MAX_MARGIN = 56;

/** The grid being drawn. The game keeps these arrays up to date and calls `touch` for every tile it changes. */
export type LandSource = {
  w: number;
  h: number;
  /** Whose tile it is; negative numbers are nobody's (sea, blank paper). */
  keys: Int16Array;
  /** Colors under the land, three bytes per tile. */
  ground?: Uint8ClampedArray;
  /** Height steps, 0 is sea. */
  level?: Uint8Array;
  /** Tiles to the nearest coast. */
  dist?: Uint8Array;
  /** Changes a tile's ground color on the way (Front Wars' fallout). */
  tint?(t: number, out: Float32Array, i: number): void;
};

/** One piece to paint. K, E, V and H cover the piece plus `m` pixels around it; index them with (y + m) * stride + x + m. */
export type LandJob = {
  /** Map position of the piece's first pixel, in device pixels. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  m: number;
  stride: number;
  /** Whose land each pixel is. */
  K: Int16Array;
  /** Tiles to the border of that land. */
  E: Float32Array;
  /** Smoothed height steps (only for styles that ask). */
  V: Float32Array;
  /** Smoothed distance to the coast in tiles (only for styles that ask). */
  C: Float32Array;
  /** Device pixels per tile, and per CSS pixel. */
  s: number;
  px: number;
  out: Uint8ClampedArray;
  /** Pixels per row in `out`. */
  row: number;
  source: LandSource;
  /** The tiles around the piece: first tile, tiles per row, and their ground colors. */
  tx: number;
  ty: number;
  tw: number;
  G: Float32Array;
};

export type LandPainter = {
  id: string;
  /** Pixels around a piece the painter looks at (shadows, raised edges), for this tile size. */
  margin(s: number, px: number): number;
  /** How many pixels inward the border distance is needed; more than a tile costs a little. */
  depth(s: number, px: number): number;
  /** Extra tiles around a change that must be painted again. */
  reach?(s: number): number;
  /** Works tile by tile (stitches): no smoothed borders needed, so K, E and G stay empty. */
  flat?: boolean;
  heights?: boolean;
  coast?: boolean;
  paint(job: LandJob): void;
};

export type LandView = { scale: number; x: number; y: number };

const side = 1 + (RUN_X * BLOCK + MAX_MARGIN * 2);
const tall = 1 + (RUN_Y * BLOCK + MAX_MARGIN * 2);
const K = new Int16Array(side * tall);
const E = new Float32Array(side * tall);
const V = new Float32Array(side * tall);
const C = new Float32Array(side * tall);
let TK = new Int16Array(0);
let TD = new Float32Array(0);
let TU = new Uint8Array(0);
let TL = new Float32Array(0);
let TC = new Float32Array(0);
let TG = new Float32Array(0);
/** Per column of a piece: tile, and its three smoothing weights; then the same between tile centres. */
const colTile = new Int32Array(side);
const colA = new Float32Array(side);
const colB = new Float32Array(side);
const colC = new Float32Array(side);
const colMid = new Int32Array(side);
const colPart = new Float32Array(side);

let scratch: ImageData | null = null;

function surround(source: LandSource, x0: number, y0: number, w: number, h: number, s: number, depth: number, painter: LandPainter) {
  const pad = depth > 1 ? Math.ceil(depth) + 2 : 2;
  const tx = Math.floor(x0 / s) - pad;
  const ty = Math.floor(y0 / s) - pad;
  const tw = Math.floor((x0 + w) / s) + pad - tx + 1;
  const th = Math.floor((y0 + h) / s) + pad - ty + 1;
  const n = tw * th;
  if (TK.length < n) {
    TK = new Int16Array(n * 2);
    TD = new Float32Array(n * 2);
    TU = new Uint8Array(n * 2);
    TL = new Float32Array(n * 2);
    TC = new Float32Array(n * 2);
    TG = new Float32Array(n * 6);
  }
  const { keys, ground, level, dist } = source;
  const heights = painter.heights && level;
  const coast = painter.coast && dist;
  let same = true;
  for (let j = 0; j < th; j += 1) {
    const sy = Math.min(source.h - 1, Math.max(0, ty + j)) * source.w;
    for (let i = 0; i < tw; i += 1) {
      const t = sy + Math.min(source.w - 1, Math.max(0, tx + i));
      const k = j * tw + i;
      TK[k] = keys[t];
      if (keys[t] !== TK[0]) same = false;
      if (heights) TL[k] = level[t];
      if (coast) TC[k] = dist[t];
      if (ground) {
        TG[k * 3] = ground[t * 3];
        TG[k * 3 + 1] = ground[t * 3 + 1];
        TG[k * 3 + 2] = ground[t * 3 + 2];
        source.tint?.(t, TG, k * 3);
      }
    }
  }
  // Tiles whose eight neighbours are the same need no smoothing at all.
  for (let j = 1; j < th - 1; j += 1) {
    for (let i = 1; i < tw - 1; i += 1) {
      const k = j * tw + i;
      const a = TK[k];
      TU[k] = a === TK[k - 1] && a === TK[k + 1] && a === TK[k - tw] && a === TK[k + tw] && a === TK[k - tw - 1] && a === TK[k - tw + 1] && a === TK[k + tw - 1] && a === TK[k + tw + 1] ? 1 : 0;
    }
  }
  if (depth > 1) {
    // Tiles to the nearest tile of someone else, swept down and back up.
    const far = depth + 0.5;
    if (same) {
      TD.fill(far, 0, n);
      return { tx, ty, tw };
    }
    // Slanted steps only matter once a tile is a few pixels wide.
    const diagonal = s > 3;
    for (let j = 0; j < th; j += 1) {
      for (let i = 0; i < tw; i += 1) {
        const k = j * tw + i;
        const a = TK[k];
        let d = far;
        let v;
        if (i > 0 && (v = a === TK[k - 1] ? TD[k - 1] + 1 : 1) < d) d = v;
        if (j > 0) {
          if ((v = a === TK[k - tw] ? TD[k - tw] + 1 : 1) < d) d = v;
          if (diagonal) {
            if (i > 0 && (v = a === TK[k - tw - 1] ? TD[k - tw - 1] + 1.4 : 1.4) < d) d = v;
            if (i < tw - 1 && (v = a === TK[k - tw + 1] ? TD[k - tw + 1] + 1.4 : 1.4) < d) d = v;
          }
        }
        TD[k] = d;
      }
    }
    for (let j = th - 1; j >= 0; j -= 1) {
      for (let i = tw - 1; i >= 0; i -= 1) {
        const k = j * tw + i;
        const a = TK[k];
        let d = TD[k];
        let v;
        if (i < tw - 1 && (v = a === TK[k + 1] ? TD[k + 1] + 1 : 1) < d) d = v;
        if (j < th - 1) {
          if ((v = a === TK[k + tw] ? TD[k + tw] + 1 : 1) < d) d = v;
          if (diagonal) {
            if (i > 0 && (v = a === TK[k + tw - 1] ? TD[k + tw - 1] + 1.4 : 1.4) < d) d = v;
            if (i < tw - 1 && (v = a === TK[k + tw + 1] ? TD[k + tw + 1] + 1.4 : 1.4) < d) d = v;
          }
        }
        TD[k] = d;
      }
    }
  }
  return { tx, ty, tw };
}

/** Whose land every pixel of a piece is and how far its border lies, with corners rounded off. */
function survey(source: LandSource, painter: LandPainter, x0: number, y0: number, w: number, h: number, m: number, s: number, depth: number) {
  const X0 = x0 - m;
  const Y0 = y0 - m;
  const W = w + m * 2;
  const H = h + m * 2;
  const { tx, ty, tw } = surround(source, X0, Y0, W, H, s, depth, painter);
  const heights = Boolean(painter.heights && source.level);
  const coast = Boolean(painter.coast && source.dist);
  for (let x = 0; x < W; x += 1) {
    const u = (X0 + x + 0.5) / s;
    const i = Math.floor(u);
    const f = u - i - 0.5;
    colTile[x] = i - tx;
    colA[x] = 0.5 * (0.5 - f) * (0.5 - f);
    colB[x] = 0.75 - f * f;
    colC[x] = 0.5 * (0.5 + f) * (0.5 + f);
    const c = u - 0.5;
    colMid[x] = Math.floor(c) - tx;
    colPart[x] = c - Math.floor(c);
  }
  for (let y = 0; y < H; y += 1) {
    const v = (Y0 + y + 0.5) / s;
    const j = Math.floor(v);
    const f = v - j - 0.5;
    const ra = 0.5 * (0.5 - f) * (0.5 - f);
    const rb = 0.75 - f * f;
    const rc = 0.5 * (0.5 + f) * (0.5 + f);
    const base = (j - ty) * tw;
    const c = v - 0.5;
    const midRow = (Math.floor(c) - ty) * tw;
    const midPart = c - Math.floor(c);
    const o = y * W;
    for (let x = 0; x < W; x += 1) {
      const t = base + colTile[x];
      let key = TK[t];
      let e = 1;
      if (!TU[t]) {
        const wa = colA[x];
        const wb = colB[x];
        const wc = colC[x];
        // Weigh the nine tiles around the pixel by whose they are; the heaviest wins it.
        let k0 = key;
        let n0 = rb * wb;
        let k1 = -99;
        let n1 = 0;
        let k2 = -99;
        let n2 = 0;
        let n3 = 0;
        for (let q = 0; q < 8; q += 1) {
          const at = q < 3 ? t - tw - 1 + q : q === 3 ? t - 1 : q === 4 ? t + 1 : t + tw - 6 + q;
          const col = q === 0 || q === 3 || q === 5 ? wa : q === 1 || q === 6 ? wb : wc;
          const weight = col * (q < 3 ? ra : q < 5 ? rb : rc);
          const k = TK[at];
          if (k === k0) n0 += weight;
          else if (k === k1) n1 += weight;
          else if (k === k2) n2 += weight;
          else if (k1 === -99) {
            k1 = k;
            n1 = weight;
          } else if (k2 === -99) {
            k2 = k;
            n2 = weight;
          } else n3 += weight;
        }
        if (n2 > n1) {
          const [kk, nn] = [k1, n1];
          k1 = k2;
          n1 = n2;
          k2 = kk;
          n2 = nn;
        }
        if (n1 > n0) {
          const nn = n0;
          k0 = k1;
          n0 = n1;
          n1 = nn;
        }
        key = k0;
        const lead = n0 - n1 - (n2 + n3) * 0.5;
        e = lead <= 0 ? 0 : lead >= 1 ? 1 : 1 - Math.sqrt(1 - lead);
      }
      if (depth > 1 && e > 0.96) {
        const p = midRow + colMid[x];
        const a = colPart[x];
        const top = TD[p] + (TD[p + 1] - TD[p]) * a;
        const bottom = TD[p + tw] + (TD[p + tw + 1] - TD[p + tw]) * a;
        const d = top + (bottom - top) * midPart - 0.5;
        if (d > e) e = d;
      }
      K[o + x] = key;
      E[o + x] = e;
      if (heights) {
        V[o + x] =
          ra * (colA[x] * TL[t - tw - 1] + colB[x] * TL[t - tw] + colC[x] * TL[t - tw + 1]) +
          rb * (colA[x] * TL[t - 1] + colB[x] * TL[t] + colC[x] * TL[t + 1]) +
          rc * (colA[x] * TL[t + tw - 1] + colB[x] * TL[t + tw] + colC[x] * TL[t + tw + 1]);
      }
      if (coast) {
        const p = midRow + colMid[x];
        const a = colPart[x];
        const top = TC[p] + (TC[p + 1] - TC[p]) * a;
        C[o + x] = top + (TC[p + tw] + (TC[p + tw + 1] - TC[p + tw]) * a - top) * midPart;
      }
    }
  }
  return { tx, ty, tw };
}

/** The ground color at a pixel, blended between tile centres, into `ink`. */
export const ink = { r: 0, g: 0, b: 0 };
export function groundAt(job: LandJob, X: number, Y: number) {
  const cx = (X + 0.5) / job.s - 0.5;
  const cy = (Y + 0.5) / job.s - 0.5;
  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  // Up close each tile keeps its own color with a soft edge, or fine map details would melt into a blur.
  const firm = job.s < 6 ? 1 : job.s > 18 ? 3 : job.s / 6;
  const a = clamp01((cx - ix - 0.5) * firm + 0.5);
  const b = clamp01((cy - iy - 0.5) * firm + 0.5);
  const p = ((iy - job.ty) * job.tw + ix - job.tx) * 3;
  const q = p + job.tw * 3;
  const G = job.G;
  const wa = (1 - a) * (1 - b);
  const wb = a * (1 - b);
  const wc = (1 - a) * b;
  const wd = a * b;
  ink.r = G[p] * wa + G[p + 3] * wb + G[q] * wc + G[q + 3] * wd;
  ink.g = G[p + 1] * wa + G[p + 4] * wb + G[q + 1] * wc + G[q + 4] * wd;
  ink.b = G[p + 2] * wa + G[p + 5] * wb + G[q + 2] * wc + G[q + 5] * wd;
}

/** One picture of the map at one zoom level. */
class Sheet {
  readonly canvas = document.createElement("canvas");
  private readonly g = this.canvas.getContext("2d")!;
  s = 0;
  px = 1;
  cols = 0;
  rows = 0;
  /** Per slot: which block it holds, and 0 done, 1 out of date, 2 empty. */
  private tagX = new Int32Array(0);
  private tagY = new Int32Array(0);
  private state = new Uint8Array(0);
  private open = 0;
  empty = 0;
  private bx = 0;
  private by = 0;
  private limitX = 0;
  private limitY = 0;

  constructor(
    private readonly source: LandSource,
    private readonly painter: LandPainter,
  ) {}

  /** Sets the zoom and the canvas size; everything starts empty. */
  start(s: number, px: number, width: number, height: number) {
    this.s = s;
    this.px = px;
    const cols = Math.ceil(width / BLOCK) + 1 + RING * 2;
    const rows = Math.ceil(height / BLOCK) + 1 + RING * 2;
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols;
      this.rows = rows;
      this.canvas.width = cols * BLOCK;
      this.canvas.height = rows * BLOCK;
      this.tagX = new Int32Array(cols * rows);
      this.tagY = new Int32Array(cols * rows);
      this.state = new Uint8Array(cols * rows);
    } else this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.state.fill(0);
    this.tagX.fill(-1 << 30);
    this.tagY.fill(-1 << 30);
    this.limitX = Math.ceil((this.source.w * s) / BLOCK);
    this.limitY = Math.ceil((this.source.h * s) / BLOCK);
    this.open = 0;
    this.empty = 0;
  }

  /** Moves the window so it holds the given corner of the view (device pixels from the map's own corner). */
  aim(left: number, top: number) {
    const { cols, rows } = this;
    this.bx = Math.floor(left / BLOCK) - RING;
    this.by = Math.floor(top / BLOCK) - RING;
    for (let y = this.by; y < this.by + rows; y += 1) {
      const row = (((y % rows) + rows) % rows) * cols;
      for (let x = this.bx; x < this.bx + cols; x += 1) {
        const cx = ((x % cols) + cols) % cols;
        const slot = row + cx;
        if (this.tagX[slot] === x && this.tagY[slot] === y) continue;
        if (this.state[slot]) this.open -= 1;
        if (this.state[slot] === 2) this.empty -= 1;
        this.tagX[slot] = x;
        this.tagY[slot] = y;
        this.g.clearRect(cx * BLOCK, (row / cols) * BLOCK, BLOCK, BLOCK);
        const inside = x >= 0 && y >= 0 && x < this.limitX && y < this.limitY;
        this.state[slot] = inside ? 2 : 0;
        if (inside) {
          this.open += 1;
          this.empty += 1;
        }
      }
    }
  }

  touch(t: number) {
    const { s, source, painter } = this;
    if (!s) return;
    const depth = painter.depth(s, this.px) / s;
    // Effects fade out well before their full depth, so the last third isn't worth a repaint.
    const far = (1.5 + (depth > 1 ? depth * 0.66 : 0) + (painter.reach?.(s) ?? 0)) * s + painter.margin(s, this.px);
    const x = (t % source.w) * s;
    const y = Math.floor(t / source.w) * s;
    const x0 = Math.max(this.bx, Math.floor((x - far) / BLOCK));
    const x1 = Math.min(this.bx + this.cols - 1, Math.floor((x + s + far) / BLOCK));
    const y0 = Math.max(this.by, Math.floor((y - far) / BLOCK));
    const y1 = Math.min(this.by + this.rows - 1, Math.floor((y + s + far) / BLOCK));
    for (let by = y0; by <= y1; by += 1) {
      const row = (((by % this.rows) + this.rows) % this.rows) * this.cols;
      for (let bx = x0; bx <= x1; bx += 1) {
        const slot = row + (((bx % this.cols) + this.cols) % this.cols);
        if (this.state[slot] || this.tagX[slot] !== bx || this.tagY[slot] !== by || bx < 0 || by < 0 || bx >= this.limitX || by >= this.limitY) continue;
        this.state[slot] = 1;
        this.open += 1;
      }
    }
  }

  touchAll() {
    for (let i = 0; i < this.state.length; i += 1) {
      if (this.state[i] || this.tagX[i] < 0 || this.tagY[i] < 0 || this.tagX[i] >= this.limitX || this.tagY[i] >= this.limitY) continue;
      this.state[i] = 1;
      this.open += 1;
    }
  }

  get done() {
    return this.open === 0;
  }

  /** Paints open pieces until the time is up: what is empty first, then what changed. */
  work(until: number) {
    for (let pass = 2; pass >= 1 && this.open; pass -= 1) {
      if (pass === 2 && !this.empty) continue;
      for (let y = this.by; y < this.by + this.rows; y += 1) {
        const ry = ((y % this.rows) + this.rows) % this.rows;
        for (let x = this.bx; x < this.bx + this.cols; x += 1) {
          const rx = ((x % this.cols) + this.cols) % this.cols;
          if (this.state[ry * this.cols + rx] < pass) continue;
          // Grow a rectangle of open blocks, as long as the canvas doesn't wrap inside it.
          let w = 1;
          while (w < RUN_X && rx + w < this.cols && x + w < this.bx + this.cols && this.state[ry * this.cols + rx + w]) w += 1;
          let h = 1;
          grow: while (h < RUN_Y && ry + h < this.rows && y + h < this.by + this.rows) {
            for (let i = 0; i < w; i += 1) if (!this.state[(ry + h) * this.cols + rx + i]) break grow;
            h += 1;
          }
          this.piece(x, y, rx, ry, w, h);
          if (performance.now() > until) return;
        }
      }
    }
  }

  private piece(bx: number, by: number, rx: number, ry: number, bw: number, bh: number) {
    const { source, painter, s, px } = this;
    const m = Math.min(MAX_MARGIN, Math.ceil(painter.margin(s, px)));
    const [x0, y0, w, h] = [bx * BLOCK, by * BLOCK, bw * BLOCK, bh * BLOCK];
    const { tx, ty, tw } = painter.flat ? { tx: 0, ty: 0, tw: 0 } : survey(source, painter, x0, y0, w, h, m, s, painter.depth(s, px) / s);
    scratch ??= new ImageData(RUN_X * BLOCK, RUN_Y * BLOCK);
    painter.paint({ x0, y0, w, h, m, stride: w + m * 2, K, E, V, C, s, px, out: scratch.data, row: scratch.width, source, tx, ty, tw, G: TG });
    // Nothing past the end of the map.
    const endX = Math.round(source.w * s) - x0;
    const endY = Math.round(source.h * s) - y0;
    this.g.putImageData(scratch, rx * BLOCK, ry * BLOCK, 0, 0, Math.min(w, endX), Math.min(h, endY));
    for (let j = 0; j < bh; j += 1) {
      for (let i = 0; i < bw; i += 1) {
        const slot = (ry + j) * this.cols + rx + i;
        if (this.state[slot] === 2) this.empty -= 1;
        if (this.state[slot]) this.open -= 1;
        this.state[slot] = 0;
      }
    }
  }

  /** Puts the held part on screen; `k` is 1 when it fits pixel for pixel. */
  show(ctx: Ctx, x: number, y: number, k: number, width: number, height: number) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const left = this.bx * BLOCK;
    const top = this.by * BLOCK;
    for (let gy = top; gy < top + H; ) {
      const cy = ((gy % H) + H) % H;
      const h = Math.min(H - cy, top + H - gy);
      for (let gx = left; gx < left + W; ) {
        const cx = ((gx % W) + W) % W;
        const w = Math.min(W - cx, left + W - gx);
        let [sx, sy, sw, sh] = [cx, cy, w, h];
        let [dx, dy] = [x + gx * k, y + gy * k];
        if (k === 1) {
          // Only what the screen shows.
          const cutX = Math.max(0, -dx);
          const cutY = Math.max(0, -dy);
          [sx, sy, dx, dy] = [sx + cutX, sy + cutY, dx + cutX, dy + cutY];
          sw = Math.min(sw - cutX, width - dx);
          sh = Math.min(sh - cutY, height - dy);
        }
        if (sw > 0 && sh > 0) ctx.drawImage(this.canvas, sx, sy, sw, sh, dx, dy, sw * k, sh * k);
        gx += w;
      }
      gy += h;
    }
  }
}

export class LandCanvas {
  private front: Sheet;
  private back: Sheet;
  private ready = false;
  private seen = 0;
  private view = "";
  /** More to paint: ask for another frame. */
  pending = false;

  constructor(
    readonly source: LandSource,
    readonly painter: LandPainter,
  ) {
    this.front = new Sheet(source, painter);
    this.back = new Sheet(source, painter);
  }

  /** A tile changed hands (or its ground changed). */
  touch(t: number) {
    this.front.touch(t);
    this.back.touch(t);
  }

  /** Everything looks different (other colors); shapes stay until painted again. */
  touchAll() {
    this.front.touchAll();
    this.back.touchAll();
  }

  /**
   * Draws the land for a view in CSS pixels. `goal` is where the camera is heading, so a new zoom can be painted
   * while the old picture is still shown stretched. `under` draws a stand-in wherever nothing is painted yet.
   */
  draw(ctx: Ctx, view: LandView, size: { width: number; height: number; dpr: number }, options: { goal?: LandView; budget?: number; under?: () => void } = {}) {
    const { dpr } = size;
    const width = Math.round(size.width * dpr);
    const height = Math.round(size.height * dpr);
    const goal = options.goal ?? view;
    const s = goal.scale * dpr;
    const box = `${width}x${height}`;
    const first = !this.ready;
    const until = performance.now() + (options.budget ?? 3);
    if (first || this.view !== box) {
      this.view = box;
      this.front.start(s, dpr, width, height);
      this.back.s = 0;
      this.front.aim(-goal.x * dpr, -goal.y * dpr);
      this.front.work(Infinity);
      this.ready = true;
    } else if (this.front.s === s) {
      this.back.s = 0;
      this.front.aim(-goal.x * dpr, -goal.y * dpr);
      this.front.work(this.front.empty ? until + 3 : until);
    } else if (this.seen !== s) {
      // Still zooming: wait until the zoom holds for a frame before painting it.
      this.back.s = 0;
    } else {
      if (this.back.s !== s) this.back.start(s, dpr, width, height);
      this.back.aim(-goal.x * dpr, -goal.y * dpr);
      this.back.work(until + 3);
      if (this.back.done) [this.front, this.back] = [this.back, this.front];
    }
    this.seen = s;
    const { front } = this;
    const shown = view.scale * dpr;
    const exact = Math.abs(front.s - shown) < 1e-6;
    this.pending = front.s !== s || !front.done;
    ctx.save();
    if (!exact || front.empty) options.under?.();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = !exact;
    front.show(ctx, exact ? Math.round(view.x * dpr) : view.x * dpr, exact ? Math.round(view.y * dpr) : view.y * dpr, exact ? 1 : shown / front.s, width, height);
    ctx.restore();
  }
}

/* ------------------------------------------------------------------------------------------ Shared textures */

/** Every texture repeats after this many pixels. */
export const TEX = 256;

function wrapNoise(cells: number, seed: number, cellsY = cells) {
  const grid = new Float32Array(cells * cellsY);
  for (let i = 0; i < grid.length; i += 1) {
    let h = Math.imul(i + 1, 374761393) ^ Math.imul(seed + 7, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    grid[i] = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const out = new Float32Array(TEX * TEX);
  for (let y = 0; y < TEX; y += 1) {
    const v = (y / TEX) * cellsY;
    const j = Math.floor(v);
    const b = (v - j) * (v - j) * (3 - 2 * (v - j));
    for (let x = 0; x < TEX; x += 1) {
      const u = (x / TEX) * cells;
      const i = Math.floor(u);
      const a = (u - i) * (u - i) * (3 - 2 * (u - i));
      const i1 = (i + 1) % cells;
      const j1 = (j + 1) % cellsY;
      const top = grid[j * cells + i] * (1 - a) + grid[j * cells + i1] * a;
      const bottom = grid[j1 * cells + i] * (1 - a) + grid[j1 * cells + i1] * a;
      out[y * TEX + x] = top * (1 - b) + bottom * b;
    }
  }
  return out;
}

function blend(parts: [Float32Array, number][]) {
  const out = new Float32Array(TEX * TEX);
  for (const [part, weight] of parts) for (let i = 0; i < out.length; i += 1) out[i] += part[i] * weight;
  return out;
}

export type Textures = {
  /** Slow clouds, 0 to 1. */
  cloud: Float32Array;
  /** Fine grain, 0 to 1. */
  grain: Float32Array;
  /** Lumps of a few pixels, like the tooth of rough paper, 0 to 1. */
  tooth: Float32Array;
  /** Long streaks running left to right, like wood, 0 to 1. */
  streak: Float32Array;
  /** The tooth lit from the upper left, around 0. */
  relief: Float32Array;
};

let made: Textures | null = null;
/** Built once, the first time any style needs them. */
export function textures(): Textures {
  if (made) return made;
  const grain = wrapNoise(TEX, 1);
  const cloud = blend([[wrapNoise(4, 2), 0.5], [wrapNoise(9, 3), 0.3], [wrapNoise(21, 4), 0.2]]);
  const tooth = blend([[wrapNoise(64, 5), 0.55], [wrapNoise(110, 6), 0.3], [grain, 0.15]]);
  const streak = blend([[wrapNoise(5, 7, 84), 0.55], [wrapNoise(12, 8, 170), 0.3], [wrapNoise(40, 9, TEX), 0.15]]);
  const relief = new Float32Array(TEX * TEX);
  for (let y = 0; y < TEX; y += 1) {
    for (let x = 0; x < TEX; x += 1) relief[y * TEX + x] = tooth[y * TEX + x] - tooth[((y + TEX - 1) % TEX) * TEX + ((x + TEX - 1) % TEX)];
  }
  made = { cloud, grain, tooth, streak, relief };
  return made;
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** 0 below `a`, 1 above `b`, smooth in between. */
export const ramp = (v: number, a: number, b: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
