"use client";

import { clamp01, textures } from "../land-canvas";

/**
 * Buildings and boats in each art style. A piece is drawn once by its own skin, then its picture is worked over in
 * the style's material (extruded and lit, cut in ink, washed, traced by a beam, embroidered) and kept, so any skin
 * takes on any technique and a frame only copies small pictures.
 */

type Ctx = CanvasRenderingContext2D;
type Pixels = { data: Uint8ClampedArray; w: number; h: number; px: number; dark?: boolean };

const KEEP = 600;
const made = new Map<string, HTMLCanvasElement>();
/** Room around a piece for its outline, glow or shadow, in CSS pixels. */
const PAD = 7;

const light = (d: Uint8ClampedArray, i: number) => (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;

/** How opaque the picture is around a pixel: the highest and lowest of eight points `r` away. */
function around({ data, w, h }: Pixels, x: number, y: number, r: number) {
  let high = 0;
  let low = 255;
  for (let q = 0; q < 8; q += 1) {
    const cx = x + Math.round(Math.cos((q * Math.PI) / 4) * r);
    const cy = y + Math.round(Math.sin((q * Math.PI) / 4) * r);
    const a = cx < 0 || cy < 0 || cx >= w || cy >= h ? 0 : data[(cy * w + cx) * 4 + 3];
    if (a > high) high = a;
    if (a < low) low = a;
  }
  return [high, low];
}

/** How sharply brightness changes at a pixel, 0 to 1. */
function change({ data, w, h }: Pixels, x: number, y: number) {
  if (x < 1 || y < 1 || x > w - 2 || y > h - 2) return 0;
  const at = (dx: number, dy: number) => {
    const i = ((y + dy) * w + x + dx) * 4;
    return light(data, i) * (data[i + 3] / 255);
  };
  return Math.min(1, Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)));
}

/** Changes each pixel from the untouched picture: `work` returns r, g, b and opacity (0 to 255). */
function rework(p: Pixels, work: (x: number, y: number, i: number) => readonly [number, number, number, number]) {
  const next = new Uint8ClampedArray(p.data.length);
  for (let y = 0; y < p.h; y += 1) {
    for (let x = 0; x < p.w; x += 1) {
      const i = (y * p.w + x) * 4;
      const [r, g, b, a] = work(x, y, i);
      next[i] = r;
      next[i + 1] = g;
      next[i + 2] = b;
      next[i + 3] = a;
    }
  }
  p.data.set(next);
}

const FINISH: Record<string, (p: Pixels) => void> = {
  /** Turned and painted wood: a rim of light at the upper left, shade at the lower right. */
  diorama(p) {
    const { data, w, px } = p;
    const r = Math.max(1, Math.round(px));
    rework(p, (x, y, i) => {
      const a = data[i + 3];
      if (!a) return [0, 0, 0, 0];
      const upper = x < r || y < r ? 0 : data[((y - r) * w + x - r) * 4 + 3];
      const lower = ((y + r) * w + x + r) * 4 + 3 >= data.length ? 0 : data[((y + r) * w + x + r) * 4 + 3];
      const k = 1 + (a - upper) / 420 - (a - lower) / 700;
      return [data[i] * k + (k > 1 ? 26 * (k - 1) : 0), data[i + 1] * k, data[i + 2] * k, a];
    });
  },
  /** Flat tones, black contour, a few cuts on the shaded side and a sliver of bare paper round it all. */
  woodcut(p) {
    const { data, w, h, px } = p;
    let [sum, count] = [0, 0];
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) [sum, count] = [sum + light(data, i), count + 1];
    p.dark = count > 0 && sum / count < 0.42;
    rework(p, (x, y, i) => {
      const a = data[i + 3];
      const [high, low] = around(p, x, y, Math.max(1, px));
      if (a < 128) {
        if (high > 128) return [28, 20, 15, 255];
        const [wide] = around(p, x, y, 2.4 * px);
        return wide > 128 ? [246, 236, 210, 255] : [0, 0, 0, 0];
      }
      if (low < 128) return [28, 20, 15, 255];
      const edge = change(p, x, y);
      const shade = (x / w + y / h) * 0.5;
      const cut = ((x + y) / px) % 3 < 1 && shade > 0.53 && light(data, i) > 0.2;
      const dark = p.dark ?? false;
      const ink = !dark && (edge > 0.34 || cut) ? 0.72 : 0;
      const tone = (v: number) => Math.round(v / 42) * 42 * 0.94 + 10;
      // A dark piece is the block itself: its lines are carved out and stay bare.
      if (dark && edge > 0.16) return [data[i] * 0.4 + 146, data[i + 1] * 0.4 + 138, data[i + 2] * 0.4 + 122, 255];
      return [tone(data[i]) * (1 - ink) + 28 * ink, tone(data[i + 1]) * (1 - ink) + 20 * ink, tone(data[i + 2]) * (1 - ink) + 15 * ink, 255];
    });
  },
  /** Transparent washes that dried darker at the rim, over a pencil line. */
  watercolour(p) {
    const { data, px } = p;
    const { tooth, cloud } = textures();
    rework(p, (x, y, i) => {
      const a = data[i + 3];
      if (a < 60) {
        const [wide] = around(p, x, y, 1.3 * px);
        return wide > 128 ? [250, 245, 234, 215] : [0, 0, 0, 0];
      }
      const t = ((y & 255) << 8) | (x & 255);
      const [, low] = around(p, x, y, 1.2 * px);
      const wet = 0.76 + (tooth[t] - 0.5) * 0.4 + (cloud[(t * 3) & 65535] - 0.5) * 0.3;
      const k = low < 128 ? 0.52 : 1;
      const wash = (v: number, paper: number) => (paper + (v - paper) * Math.min(1, wet)) * k;
      return [wash(data[i], 251), wash(data[i + 1], 246), wash(data[i + 2], 235), Math.max(a, 235)];
    });
  },
  /** Only the edges glow; what lies between is dark glass with a trace of its color. */
  console(p) {
    const { data, w, h, px } = p;
    const beam = new Float32Array(w * h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const [high, low] = around(p, x, y, 1);
        const a = data[(y * w + x) * 4 + 3];
        beam[y * w + x] = Math.max(a > 100 && low < 100 ? 1 : 0, a > 100 ? clamp01((change(p, x, y) - 0.12) * 2.6) : high > 220 ? 0.25 : 0);
      }
    }
    // The halo round every trace.
    let halo = beam;
    const r = Math.max(1, Math.round(1.6 * px));
    for (let pass = 0; pass < 2; pass += 1) {
      const next = new Float32Array(w * h);
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          let sum = 0;
          for (let k = -r; k <= r; k += 1) {
            const cx = pass ? x : Math.min(w - 1, Math.max(0, x + k));
            const cy = pass ? Math.min(h - 1, Math.max(0, y + k)) : y;
            sum += halo[cy * w + cx];
          }
          next[y * w + x] = sum / (r * 2 + 1);
        }
      }
      halo = next;
    }
    // Light takes the color of what it traces: outside the piece, of its nearest pixel.
    const tone = (i: number): readonly [number, number, number] => {
      const top = Math.max(data[i], data[i + 1], data[i + 2], 1);
      const k = 255 / Math.max(120, top);
      return [data[i] * k * 0.75 + 52, data[i + 1] * k * 0.75 + 64, data[i + 2] * k * 0.75 + 56];
    };
    let [ar, ag, ab, n] = [0, 0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const c = tone(i);
      [ar, ag, ab, n] = [ar + c[0], ag + c[1], ab + c[2], n + 1];
    }
    if (n) [ar, ag, ab] = [ar / n, ag / n, ab / n];
    rework(p, (x, y, i) => {
      const o = y * w + x;
      const core = beam[o];
      const glow = Math.min(1, halo[o] * 1.5);
      if (data[i + 3] > 100) {
        const c = tone(i);
        const k = Math.max(core, glow * 0.4);
        return [data[i] * 0.3 * (1 - k) + c[0] * k + 60 * core, data[i + 1] * 0.3 * (1 - k) + 8 + c[1] * k + 60 * core, data[i + 2] * 0.3 * (1 - k) + 6 + c[2] * k + 60 * core, 255];
      }
      return [ar, ag, ab, glow * 190];
    });
  },
  /** An embroidered badge: slanting satin stitch, back stitch round the rim, a hem of linen. */
  sampler(p) {
    const { data, px } = p;
    rework(p, (x, y, i) => {
      const a = data[i + 3];
      const slant = ((x + y * 0.55) / px) % 2.2;
      if (a < 128) {
        const [near] = around(p, x, y, 1.1 * px);
        const [wide] = around(p, x, y, 2.4 * px);
        if (near > 128) return ((x - y) / px + 600) % 4.4 < 3.2 ? [66, 34, 44, 255] : [214, 200, 172, 255];
        return wide > 128 ? [240, 231, 210, 255] : [0, 0, 0, 0];
      }
      const round = 1.13 - Math.abs(slant - 1.1) * 0.34;
      const edge = change(p, x, y) > 0.4 ? 0.82 : 1;
      return [data[i] * round * edge, data[i + 1] * round * edge, data[i + 2] * round * edge, 255];
    });
  },
};

/**
 * Draws a piece around (x, y) in an art style. `key` names everything that changes its look, `reach` is how far it
 * extends from its centre, and `paint` draws it plainly around (0, 0).
 */
export function drawPiece(ctx: Ctx, style: string, key: string, x: number, y: number, reach: number, dpr: number, paint: (g: Ctx) => void) {
  const half = Math.ceil((reach + PAD) * dpr);
  const name = `${style}|${key}|${half}|${dpr}`;
  let picture = made.get(name);
  if (picture) made.delete(name);
  else {
    picture = document.createElement("canvas");
    picture.width = picture.height = half * 2;
    const g = picture.getContext("2d", { willReadFrequently: true })!;
    g.setTransform(dpr, 0, 0, dpr, half, half);
    paint(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const image = g.getImageData(0, 0, half * 2, half * 2);
    // Holograms are see-through all over; as wood or wool they need a body.
    if (key.startsWith("hologram")) for (let i = 3; i < image.data.length; i += 4) image.data[i] = image.data[i] > 52 ? 255 : 0;
    FINISH[style]?.({ data: image.data, w: half * 2, h: half * 2, px: dpr });
    g.putImageData(image, 0, 0);
    if (style === "diorama") stand(picture, g, dpr);
    if (made.size >= KEEP) made.delete(made.keys().next().value!);
  }
  made.set(name, picture);
  ctx.drawImage(picture, Math.round(x * dpr) / dpr - half / dpr, Math.round(y * dpr) / dpr - half / dpr, (half * 2) / dpr, (half * 2) / dpr);
}

/** Gives a flat picture thickness: a darker body below it and a shadow on the board. */
function stand(picture: HTMLCanvasElement, g: Ctx, dpr: number) {
  const dye = (color: string) => {
    const copy = document.createElement("canvas");
    copy.width = picture.width;
    copy.height = picture.height;
    const c = copy.getContext("2d")!;
    c.drawImage(picture, 0, 0);
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = color;
    c.fillRect(0, 0, copy.width, copy.height);
    return copy;
  };
  const body = dye("rgb(20 12 8 / 0.56)");
  const shadow = dye("rgb(0 0 0)");
  g.save();
  g.globalCompositeOperation = "destination-over";
  const thick = Math.round(2.6 * dpr);
  for (let k = 1; k <= thick; k += 1) g.drawImage(body, 0, k);
  g.globalAlpha = 0.17;
  for (const k of [1.1, 1.7, 2.3]) g.drawImage(shadow, Math.round(thick * k * 0.8), Math.round(thick * k));
  g.restore();
}

/* ------------------------------------------------------------------------------------------------- Attacks */

/** Sets the canvas up so whatever an attack effect strokes or fills next comes out in the style. */
export function attackPen(ctx: Ctx, style: string, dpr: number, rgb: string) {
  switch (style) {
    case "diorama":
      ctx.shadowColor = "rgb(0 0 0 / 0.5)";
      ctx.shadowOffsetX = dpr;
      ctx.shadowOffsetY = 2.4 * dpr;
      break;
    case "woodcut":
      ctx.shadowColor = "rgb(26 20 14)";
      ctx.shadowOffsetX = 1.3 * dpr;
      ctx.shadowOffsetY = 1.3 * dpr;
      break;
    case "watercolour":
      ctx.shadowColor = "rgb(60 44 40 / 0.75)";
      ctx.shadowBlur = 2.5 * dpr;
      break;
    case "console":
      ctx.shadowColor = `rgb(${rgb} / 0.9)`;
      ctx.shadowBlur = 5 * dpr;
      break;
    case "sampler":
      ctx.shadowColor = "rgb(60 30 40 / 0.8)";
      ctx.shadowOffsetY = 1.2 * dpr;
      ctx.setLineDash([3.4, 1.7]);
      break;
  }
}

const strips = new Map<string, CanvasPattern | null>();
/** The texture of land about to fall: cuts, scan lines or stitches in the attacker's color. */
export function frontTexture(ctx: Ctx, style: string, rgb: string): CanvasPattern | null {
  if (style !== "woodcut" && style !== "console" && style !== "sampler") return null;
  const key = `${style}|${rgb}`;
  if (strips.has(key)) return strips.get(key) ?? null;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 6;
  const g = tile.getContext("2d")!;
  g.strokeStyle = g.fillStyle = `rgb(${rgb})`;
  g.lineWidth = 2;
  if (style === "console") g.fillRect(0, 0, 6, 2);
  else {
    g.beginPath();
    for (const k of [-6, 0, 6]) {
      g.moveTo(k - 1, 7);
      g.lineTo(k + 7, -1);
      if (style === "sampler") {
        g.moveTo(k - 1, -1);
        g.lineTo(k + 7, 7);
      }
    }
    if (style === "sampler") g.lineWidth = 1.3;
    g.stroke();
  }
  const pattern = ctx.createPattern(tile, "repeat");
  if (strips.size > 40) strips.clear();
  strips.set(key, pattern);
  return pattern;
}
