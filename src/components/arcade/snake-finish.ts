import { mix, withAlpha } from "./engine";

/**
 * Art styles that redraw a finished painting instead of drawing every map again: ink and wash (storybook), stones
 * (mosaic) and dots (pixel). All of them start from the standard picture, so each map keeps all it shows. The flat
 * pieces of the bold style are here too; its boards are in snake-bold.ts.
 */

type Ctx = CanvasRenderingContext2D;
export const BOOK_INK = "#2f2347";
export const BOLD_DUSK = "#1b0b3a";

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Melts a picture into flat patches with firm borders: every dot takes the mean of its calmest neighbour square. */
function patches(data: Uint8ClampedArray, w: number, h: number, r: number) {
  const W = w + 1;
  const sums = [0, 1, 2].map(() => new Float64Array(W * (h + 1)));
  const squares = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y += 1) {
    const row = [0, 0, 0, 0];
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const at = (y + 1) * W + x + 1;
      const light = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
      for (let c = 0; c < 3; c += 1) sums[c][at] = sums[c][at - W] + (row[c] += data[i + c]);
      squares[at] = squares[at - W] + (row[3] += light * light);
    }
  }
  const [sr, sg, sb] = sums;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      let best = Infinity;
      let [R, G, B] = [0, 0, 0];
      for (let q = 0; q < 4; q += 1) {
        const x0 = q & 1 ? x : Math.max(0, x - r);
        const x1 = q & 1 ? Math.min(w, x + r + 1) : x + 1;
        const y0 = q & 2 ? y : Math.max(0, y - r);
        const y1 = q & 2 ? Math.min(h, y + r + 1) : y + 1;
        const [a, b, c, d] = [y0 * W + x0, y0 * W + x1, y1 * W + x0, y1 * W + x1];
        const n = (x1 - x0) * (y1 - y0);
        const [r0, g0, b0] = [(sr[d] - sr[b] - sr[c] + sr[a]) / n, (sg[d] - sg[b] - sg[c] + sg[a]) / n, (sb[d] - sb[b] - sb[c] + sb[a]) / n];
        const mean = r0 * 0.3 + g0 * 0.59 + b0 * 0.11;
        const spread = (squares[d] - squares[b] - squares[c] + squares[a]) / n - mean * mean;
        if (spread >= best) continue;
        best = spread;
        [R, G, B] = [r0, g0, b0];
      }
      const i = (y * w + x) * 4;
      [data[i], data[i + 1], data[i + 2]] = [R, G, B];
    }
}

/** Redraws a rectangle of the canvas, given in its own units, in the style. `cell` sets the size of the patches. */
export function redraw(b: Ctx, style: "storybook" | "stone", x: number, y: number, w: number, h: number, cell: number) {
  const m = b.getTransform();
  const [left, top] = [Math.max(0, Math.round(m.e + x * m.a)), Math.max(0, Math.round(m.f + y * m.a))];
  const [wide, tall] = [Math.min(b.canvas.width - left, Math.round(w * m.a)), Math.min(b.canvas.height - top, Math.round(h * m.a))];
  if (wide < 4 || tall < 4) return;
  const image = b.getImageData(left, top, wide, tall);
  const { data } = image;
  const u = cell * m.a;
  patches(data, wide, tall, Math.max(1, Math.round(u * 0.045)));
  if (style === "stone") {
    // Clear, strong color for every stone to pick from.
    for (let i = 0; i < data.length; i += 4) {
      const light = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
      for (let c = 0; c < 3; c += 1) data[i + c] = (light - 128) * 1.14 + 122 + (data[i + c] - light) * 1.3;
    }
  } else {
    const light = new Float32Array(wide * tall);
    const hue = new Float32Array(wide * tall);
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      light[p] = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
      hue[p] = data[i] - data[i + 2];
    }
    const s = Math.max(1, Math.round(u * 0.022));
    for (let j = 0; j < tall; j += 1)
      for (let i = 0; i < wide; i += 1) {
        const p = j * wide + i;
        const [l, r, o, n] = [p - Math.min(i, s), p + Math.min(wide - 1 - i, s), p - Math.min(j, s) * wide, p + Math.min(tall - 1 - j, s) * wide];
        const edge = Math.hypot(light[r] - light[l], light[n] - light[o]) + 0.45 * Math.hypot(hue[r] - hue[l], hue[n] - hue[o]);
        // Ink where two colors meet; paint elsewhere, in washes that let a little paper through.
        const ink = smooth(34, 92, edge) * 0.86;
        const step = Math.round(light[p] / 26) * 26;
        const grain = ((Math.imul(p ^ 0x5bd1e995, 0x85ebca6b) >>> 24) / 255 - 0.5) * 7;
        const at = p * 4;
        const wash = (v: number) => (step * 0.55 + light[p] * 0.45 + (v - light[p]) * 1.12) * 0.94 + 15 + grain;
        data[at] = wash(data[at]) * (1 - ink) + 47 * ink;
        data[at + 1] = wash(data[at + 1]) * (1 - ink) + 35 * ink;
        data[at + 2] = (wash(data[at + 2]) - 6) * (1 - ink) + 71 * ink;
      }
  }
  b.putImageData(image, left, top);
}

/**
 * A painting three times too large, brought down to dots: each dot takes the color of the one below it that lies
 * closest to their average, then all are drawn from one small palette.
 */
export function toDots(big: HTMLCanvasElement, w: number, h: number, colors = 56) {
  const source = big.getContext("2d")!.getImageData(0, 0, w * 3, h * 3).data;
  const out = document.createElement("canvas");
  [out.width, out.height] = [w, h];
  const ctx = out.getContext("2d")!;
  const image = ctx.createImageData(w, h);
  const { data } = image;
  const solid: number[] = [];
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const mean = [0, 0, 0, 0];
      for (let k = 0; k < 9; k += 1) {
        const i = ((y * 3 + Math.floor(k / 3)) * w * 3 + x * 3 + (k % 3)) * 4;
        for (let c = 0; c < 4; c += 1) mean[c] += source[i + c] / 9;
      }
      if (mean[3] < 128) continue;
      let near = Infinity;
      let pick = 0;
      for (let k = 0; k < 9; k += 1) {
        const i = ((y * 3 + Math.floor(k / 3)) * w * 3 + x * 3 + (k % 3)) * 4;
        const d = Math.abs(source[i] - mean[0]) + Math.abs(source[i + 1] - mean[1]) + Math.abs(source[i + 2] - mean[2]);
        if (d < near) [near, pick] = [d, i];
      }
      const at = (y * w + x) * 4;
      for (let c = 0; c < 3; c += 1) data[at + c] = source[pick + c];
      data[at + 3] = 255;
      solid.push(at);
    }
  // Median cut: the widest box of colors is split until there are enough.
  const boxes = [solid];
  const span = (box: number[]) => {
    let [best, channel] = [-1, 0];
    for (let c = 0; c < 3; c += 1) {
      let [low, high] = [255, 0];
      for (const at of box) {
        low = Math.min(low, data[at + c]);
        high = Math.max(high, data[at + c]);
      }
      if (high - low > best) [best, channel] = [high - low, c];
    }
    return { wide: best * Math.sqrt(box.length), channel };
  };
  const spans = [span(solid)];
  while (boxes.length < colors) {
    let k = 0;
    spans.forEach((s, i) => s.wide > spans[k].wide && (k = i));
    const box = boxes[k];
    if (box.length < 2 || spans[k].wide <= 0) break;
    const c = spans[k].channel;
    box.sort((a, b) => data[a + c] - data[b + c]);
    const half = box.splice(box.length >> 1);
    boxes.push(half);
    spans[k] = span(box);
    spans.push(span(half));
  }
  for (const box of boxes) {
    const mean = [0, 0, 0];
    for (const at of box) for (let c = 0; c < 3; c += 1) mean[c] += data[at + c] / box.length;
    for (const at of box) for (let c = 0; c < 3; c += 1) data[at + c] = mean[c];
  }
  ctx.putImageData(image, 0, 0);
  return out;
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/** Cut paper: a dark side, a flat face, one round highlight. No lines. */
export function boldShade(c: Ctx, shape: () => void, base: string, shade: string, shift: number, gloss: boolean) {
  shape();
  c.fillStyle = shade.startsWith("rgb") ? mix(base, BOLD_DUSK, 0.35) : mix(shade, base, 0.2);
  c.fill();
  c.save();
  shape();
  c.clip();
  c.translate(-shift * 0.9, -shift * 1.3);
  shape();
  c.fillStyle = mix(base, "#ffffff", 0.06);
  c.fill();
  c.restore();
  if (!gloss) return;
  c.save();
  shape();
  c.clip();
  c.beginPath();
  c.arc(0, 0, 27, Math.PI * 1.08, Math.PI * 1.36);
  c.lineWidth = 7;
  c.lineCap = "round";
  c.strokeStyle = "rgb(255 255 255 / 0.85)";
  c.stroke();
  c.restore();
}

/** Picture book: three washes and a thick ink line. */
export function bookShade(c: Ctx, shape: () => void, base: string, shade: string, line: number, shift: number, gloss: boolean) {
  shape();
  c.fillStyle = shade.startsWith("rgb") ? mix(base, BOOK_INK, 0.35) : mix(shade, "#7a2a8a", 0.12);
  c.fill();
  c.save();
  shape();
  c.clip();
  c.translate(-shift * 1.1, -shift * 1.2);
  shape();
  c.fillStyle = base;
  c.fill();
  c.translate(-shift * 1.6, -shift * 1.8);
  shape();
  c.fillStyle = withAlpha(mix(base, "#fff6c0", 0.6), 0.4);
  c.fill();
  c.restore();
  if (gloss) {
    c.save();
    shape();
    c.clip();
    c.beginPath();
    c.ellipse(-17, -14, 6, 11, 0.65, 0, Math.PI * 2);
    c.fillStyle = "#fffdf0";
    c.fill();
    c.restore();
  }
  if (line <= 0) return;
  shape();
  c.lineWidth = line * 1.3;
  c.strokeStyle = BOOK_INK;
  c.stroke();
}
