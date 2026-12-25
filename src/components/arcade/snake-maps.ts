import { mix, withAlpha } from "./engine";
import { GRAPHITE, PAPER } from "./snake-art";
import type { SnakeTheme } from "./snake-look";

/**
 * The grounds of Snake's map themes: soil, plants, stones, water and frosting, painted once and then kept. Everything
 * goes through one pen that draws it in the art style's technique. Scenery is thickest along the frame; inside the board
 * it stays small and close to the ground's own colors, so the snake, the fruit and the walls stand out.
 */

type Ctx = CanvasRenderingContext2D;
type P = { x: number; y: number };
const TAU = Math.PI * 2;
/** Neighbouring numbers must give unrelated values, or strewn things line up in slanted rows. */
const rnd = (n: number) => {
  let h = Math.imul((n * 16) | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const clamp = (v: number) => Math.min(1, Math.max(0, v));

function noise(x: number, y: number, seed: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const at = (i: number, j: number) => rnd(i * 374761 + j * 668265 + seed * 911);
  const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
  const low = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
  return top + (low - top) * sy;
}

/** A pen over one board: positions in cells, colors and strokes turned into the art style. */
function makePen(b: Ctx, theme: SnakeTheme, ox: number, oy: number, cell: number, cols: number, rows: number) {
  const { style, ground: g } = theme;
  const scale = b.getTransform().a || 1;
  const cartoon = style === "cartoon";
  const [hand, clay, neon, mosaic] = [style === "hand-drawn", style === "clay", style === "neon", style === "mosaic"];
  const tone = (c: string) => (hand ? mix(c, PAPER, 0.3) : neon ? mix(c, g.neon, 0.35) : c);

  /** Runs a drawing in a box of its own: `size` cells become one unit. */
  const at = (x: number, y: number, size: number, turn: number, draw: () => void) => {
    b.save();
    b.translate(ox + x * cell, oy + y * cell);
    b.rotate(turn);
    b.scale(size * cell, size * cell);
    unit = size * cell;
    draw();
    b.restore();
  };
  let unit = 1;

  /** Fills a shape about one unit big: lit from the upper left, with a soft shadow on the ground. */
  const solid = (shape: () => void, color: string, { shadow = 0.1, line = 1, light = 0.3 } = {}) => {
    const c = tone(color);
    if (neon) {
      shape();
      b.fillStyle = withAlpha(c, 0.14);
      b.fill();
      b.lineWidth = Math.max(1, cell * 0.032) / unit;
      b.strokeStyle = withAlpha(c, 0.85);
      b.stroke();
      return;
    }
    if (shadow && !mosaic) {
      b.save();
      b.translate(shadow * 0.6, shadow);
      shape();
      b.fillStyle = `rgb(30 14 24 / ${hand ? 0.12 : 0.2})`;
      b.fill();
      b.restore();
    }
    shape();
    if (mosaic || hand) b.fillStyle = c;
    else {
      const fill = b.createRadialGradient(-0.35, -0.45, 0.05, 0, 0, 1.15);
      fill.addColorStop(0, mix(c, "#fffbe6", light + (clay ? 0.1 : 0)));
      fill.addColorStop(0.5, c);
      fill.addColorStop(1, mix(c, "#3a1430", 0.26));
      b.fillStyle = fill;
    }
    b.fill();
    if (mosaic || !line) return;
    b.lineWidth = Math.max(0.7, cell * (hand ? 0.024 : 0.018)) / unit;
    b.strokeStyle = hand ? withAlpha(GRAPHITE, 0.6) : mix(c, "#2b1b26", 0.55, clay ? 0.18 : 0.5);
    b.stroke();
  };
  /** Lines in the ground's own grain, `width` in cells. */
  const lines = (draw: () => void, color: string, width: number, alpha = 1) => {
    b.beginPath();
    draw();
    b.lineCap = "round";
    b.lineJoin = "round";
    b.strokeStyle = withAlpha(tone(color), alpha);
    b.lineWidth = Math.max(neon ? 1 : 0.7, width * cell);
    b.stroke();
  };
  const to = (x: number, y: number) => [ox + x * cell, oy + y * cell] as const;
  const move = (x: number, y: number) => b.moveTo(...to(x, y));
  const line = (x: number, y: number) => b.lineTo(...to(x, y));
  const curve = (cx: number, cy: number, x: number, y: number) => b.quadraticCurveTo(...to(cx, cy), ...to(x, y));

  /** Soft patches of one color, painted small and stretched. */
  const mist = (color: string, alpha: number, size: number, seed: number, shape = (n: number) => clamp((n - 0.42) * 3)) => {
    if (neon) return;
    field(color, alpha * (hand ? 0.7 : 1), 6, (x, y) => shape(noise(x / size, y / size, seed) * 0.65 + noise((x * 2.3) / size, (y * 2.3) / size, seed + 3) * 0.35));
  };
  /** A color laid over the board as strongly as `strength` says, worked out at `fine` points to a cell. */
  const field = (color: string, alpha: number, fine: number, strength: (x: number, y: number) => number) => {
    const small = document.createElement("canvas");
    const [w, h] = [(small.width = cols * fine + 2), (small.height = rows * fine + 2)];
    const s = small.getContext("2d")!;
    const image = s.createImageData(w, h);
    const [r, gr, bl] = rgbOf(tone(color));
    for (let y = 0, i = 0; y < h; y += 1) for (let x = 0; x < w; x += 1, i += 4) image.data.set([r, gr, bl, clamp(strength((x - 0.5) / fine, (y - 0.5) / fine)) * alpha * 255], i);
    s.putImageData(image, 0, 0);
    b.imageSmoothingQuality = "high";
    b.drawImage(small, 1, 1, w - 2, h - 2, ox, oy, cols * cell, rows * cell);
  };
  /** Fine speckles a real pixel or two big, for sand, snow and gravel. */
  const grain = (dark: string, light: string, alpha: number, dot = 1) => {
    if (!cartoon) return;
    const n = 192;
    const tile = document.createElement("canvas");
    tile.width = tile.height = n;
    const s = tile.getContext("2d")!;
    const size = Math.max(1, Math.round(dot * scale));
    for (let i = 0; i < (n * n) / (size * size * 5); i += 1) {
      s.fillStyle = withAlpha(rnd(i * 3) > 0.5 ? dark : light, alpha * (0.4 + rnd(i * 7) * 0.6));
      s.fillRect(Math.floor(rnd(i * 11) * n), Math.floor(rnd(i * 13) * n), size, size);
    }
    const pattern = b.createPattern(tile, "repeat")!;
    pattern.setTransform(new DOMMatrix().scale(1 / scale));
    b.fillStyle = pattern;
    b.fillRect(ox, oy, cols * cell, rows * cell);
  };
  /** Places strewn over the board, about `per` to a cell. */
  const strew = (per: number, salt: number, put: (x: number, y: number, id: number) => void, edge = 0.3) => {
    const n = Math.round(cols * rows * per);
    for (let i = 0; i < n; i += 1) put(edge + rnd(i * 5 + salt * 7919) * (cols - edge * 2), edge + rnd(i * 5 + salt * 7919 + 2) * (rows - edge * 2), i * 3 + salt * 101);
  };
  /** Places along the frame, one every `gap` cells, up to `deep` cells inside; `turn` looks into the board. */
  const border = (gap: number, deep: number, salt: number, put: (x: number, y: number, turn: number, id: number) => void) => {
    // In the standard look the map's frame does this, outside the field (snake-frames.ts).
    if (cartoon) return;
    let id = salt * 1009;
    for (const [long, side] of [[cols, 0], [rows, 1], [cols, 2], [rows, 3]] as const) {
      const n = Math.round(long / gap);
      for (let i = 0; i < n; i += 1) {
        id += 1;
        const along = ((i + 0.2 + rnd(id) * 0.6) / n) * long;
        const off = rnd(id * 3 + 1) * deep;
        if (side === 0) put(along, off, Math.PI / 2, id);
        else if (side === 1) put(cols - off, along, Math.PI, id);
        else if (side === 2) put(along, rows - off, -Math.PI / 2, id);
        else put(off, along, 0, id);
      }
    }
  };
  /** Blades of grass, all of one color in one go; they lean one way on light squares and the other on dark ones. */
  const grass = (per: number, colors: string[], long: number, salt: number, alpha = 0.7) => {
    if (neon || mosaic) return;
    const n = Math.round(cols * rows * per * (cartoon ? 1 : hand ? 0.35 : 0.16));
    colors.forEach((color, k) =>
      lines(() => {
        for (let i = k; i < n; i += colors.length) {
          const [x, y] = [rnd(i * 7 + salt) * cols, rnd(i * 7 + salt + 3) * rows];
          const lean = ((Math.floor(x) + Math.floor(y)) % 2 ? 1 : -1) * 0.5 + (rnd(i * 7 + 5) - 0.5) * 0.7;
          const l = long * (0.6 + rnd(i * 7 + 1) * 0.7);
          move(x, y);
          curve(x + lean * l * 0.2, y - l * 0.6, x + lean * l, y - l);
        }
      }, color, cartoon ? 0.022 : clay ? 0.05 : 0.028, alpha),
    );
  };
  /** The board's own squares as soft light and shade, for grounds whose texture would hide a flat checker. */
  const squares = (dark: string, alpha: number, soft = 0.1) => {
    if (!cartoon) return;
    field(dark, alpha, 16, (x, y) => {
      const wave = (v: number) => clamp((Math.abs(((v % 2) + 2) % 2 - 1) - 0.5) / soft + 0.5);
      const [p, q] = [wave(x + 0.5), wave(y + 0.5)];
      return p * (1 - q) + q * (1 - p);
    });
  };
  return { b, theme, cell, cols, rows, ox, oy, cartoon, hand, clay, neon, mosaic, tone, at, solid, lines, move, line, curve, to, mist, field, grain, strew, border, grass, squares, unit: () => unit };
}
type Pen = ReturnType<typeof makePen>;

const rgbOf = (c: string) => {
  const hex = /^#(..)(..)(..)$/.exec(c);
  return hex ? hex.slice(1).map((v) => parseInt(v, 16)) : c.match(/\d+/g)!.slice(0, 3).map(Number);
};

// ---------------------------------------------------------------------------
// Things that grow and lie about
// ---------------------------------------------------------------------------

/** A flower with `n` petals, seen from above. */
function flower(p: Pen, x: number, y: number, size: number, petals: string, heart: string, n: number, turn: number, thin = 0.3) {
  const { b } = p;
  p.at(x, y, size, turn, () => {
    p.solid(() => {
      b.beginPath();
      for (let k = 0; k < n; k += 1) {
        const a = (k / n) * TAU;
        b.moveTo(Math.cos(a) * 0.15, Math.sin(a) * 0.15);
        b.ellipse(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.42, thin, a, Math.PI, Math.PI * 3);
      }
    }, petals, { shadow: 0.2, light: 0.1 });
    p.solid(() => {
      b.beginPath();
      b.arc(0, 0, 0.3, 0, TAU);
    }, heart, { shadow: 0 });
  });
}

/** A tuft of long leaves that grows out of one point. `turn` is the way it points. */
function tuft(p: Pen, x: number, y: number, size: number, turn: number, color: string, id: number, leaves = 5, spread = 0.9) {
  const { b } = p;
  p.at(x, y, size, turn, () => {
    for (let k = 0; k < leaves; k += 1) {
      const a = (k / (leaves - 1) - 0.5) * 2 * spread + (rnd(id + k) - 0.5) * 0.25;
      const l = 0.75 + rnd(id * 3 + k) * 0.35 - Math.abs(a) * 0.2;
      const [ex, ey] = [Math.cos(a) * l, Math.sin(a) * l];
      p.solid(() => {
        b.beginPath();
        b.moveTo(0, -0.07);
        b.quadraticCurveTo(ex * 0.5 - ey * 0.16, ey * 0.5 + ex * 0.02 - 0.06, ex, ey);
        b.quadraticCurveTo(ex * 0.5 + ey * 0.05, ey * 0.5 + 0.1, 0, 0.07);
        b.closePath();
      }, mix(color, k % 2 ? "#fff6c0" : "#1c3a1a", k % 2 ? 0.14 : 0.12), { shadow: 0.05, light: 0.15 });
    }
  });
}

function fern(p: Pen, x: number, y: number, size: number, turn: number, color: string) {
  const { b } = p;
  p.at(x, y, size, turn, () => {
    p.solid(() => {
      b.beginPath();
      for (let k = 0; k < 8; k += 1) {
        const [s, l] = [k / 8, 0.36 * (1 - k / 9)];
        for (const side of [-1, 1]) {
          b.moveTo(s, 0);
          b.quadraticCurveTo(s + 0.06, side * l * 0.75, s + 0.2, side * l);
          b.quadraticCurveTo(s + 0.2, side * l * 0.4, s + 0.11, 0);
        }
      }
    }, color, { shadow: 0.05 });
  });
}

function pebble(p: Pen, x: number, y: number, size: number, turn: number, color: string, flat = 0.76) {
  const { b } = p;
  p.at(x, y, size, turn, () => {
    p.solid(() => {
      b.beginPath();
      b.ellipse(0, 0, 1, flat, 0, 0, TAU);
    }, color, { shadow: 0.22, light: 0.42 });
    if (p.cartoon || p.clay) {
      b.beginPath();
      b.ellipse(-0.35, -flat * 0.42, 0.3, 0.13, -0.3, 0, TAU);
      b.fillStyle = "rgb(255 255 255 / 0.3)";
      b.fill();
    }
  });
}

const MAPLE = [[0, -1], [0.17, -0.52], [0.5, -0.68], [0.42, -0.3], [0.98, -0.34], [0.72, -0.06], [0.9, 0.12], [0.36, 0.3], [0.42, 0.52], [0.06, 0.42]];
/** A fallen leaf: maple, oval or oak. */
function leaf(p: Pen, x: number, y: number, size: number, turn: number, color: string, kind: number) {
  const { b } = p;
  p.at(x, y, size, turn, () => {
    p.solid(() => {
      b.beginPath();
      if (kind === 0) {
        for (const [lx, ly] of MAPLE) b.lineTo(lx, ly);
        for (const [lx, ly] of [...MAPLE].reverse()) b.lineTo(-lx, ly);
      } else if (kind === 1) {
        b.moveTo(0, -1);
        b.quadraticCurveTo(0.75, -0.2, 0, 0.75);
        b.quadraticCurveTo(-0.75, -0.2, 0, -1);
      } else {
        b.moveTo(0, -1);
        for (const [cx, cy, ex, ey] of [[0.4, -0.95, 0.28, -0.6], [0.72, -0.5, 0.34, -0.2], [0.76, 0, 0.3, 0.2], [0.5, 0.55, 0, 0.75], [-0.5, 0.55, -0.3, 0.2], [-0.76, 0, -0.34, -0.2], [-0.72, -0.5, -0.28, -0.6], [-0.4, -0.95, 0, -1]]) b.quadraticCurveTo(cx, cy, ex, ey);
      }
      b.closePath();
    }, color, { shadow: 0.13, light: 0.22 });
    if (p.mosaic) return;
    // Veins and stalk.
    b.beginPath();
    b.moveTo(0, 1.05);
    b.quadraticCurveTo(0.06, 0.6, 0, -0.75);
    for (const side of [-1, 1]) {
      b.moveTo(0, 0.3);
      b.lineTo(side * (kind === 1 ? 0.26 : 0.55), kind === 1 ? -0.02 : 0.02);
      b.moveTo(0, -0.1);
      b.lineTo(side * (kind === 1 ? 0.22 : 0.5), -0.42);
    }
    b.lineWidth = 0.055;
    b.strokeStyle = p.hand ? withAlpha(GRAPHITE, 0.55) : mix(p.tone(color), p.neon ? "#ffffff" : "#40180c", 0.5, 0.7);
    b.stroke();
  });
}

function twig(p: Pen, x: number, y: number, size: number, turn: number, color: string) {
  const [c, s] = [Math.cos(turn) * size, Math.sin(turn) * size];
  const put = (u: number, v: number) => [x + u * c - v * s, y + u * s + v * c] as const;
  const draw = (dx: number, dy: number) => () => {
    const m = (u: number, v: number) => {
      const [px, py] = put(u, v);
      return [px + dx, py + dy] as const;
    };
    p.move(...m(-0.5, 0.05));
    p.line(...m(0, -0.03));
    p.line(...m(0.5, 0.04));
    p.move(...m(-0.1, -0.02));
    p.line(...m(0.16, -0.24));
    p.move(...m(0.2, 0));
    p.line(...m(0.4, 0.2));
  };
  if (!p.neon) p.lines(draw(0.015, 0.03), "#1c0e14", 0.045, 0.18);
  p.lines(draw(0, 0), color, 0.045);
  if (p.cartoon) p.lines(draw(-0.006, -0.012), mix(color, "#fff0cc", 0.45), 0.014, 0.8);
}

function toadstool(p: Pen, x: number, y: number, s: number, cap: string) {
  const { b } = p;
  p.at(x, y, s, 0, () => {
    p.solid(() => {
      b.beginPath();
      b.moveTo(-0.26, 0);
      b.quadraticCurveTo(-0.2, 0.5, -0.34, 0.92);
      b.quadraticCurveTo(0, 1.08, 0.34, 0.92);
      b.quadraticCurveTo(0.2, 0.5, 0.26, 0);
      b.closePath();
    }, "#f1e4c6", { shadow: 0.12 });
    p.solid(() => {
      b.beginPath();
      b.moveTo(-1, 0.12);
      b.bezierCurveTo(-0.95, -1.05, 0.95, -1.05, 1, 0.12);
      b.quadraticCurveTo(0, 0.42, -1, 0.12);
      b.closePath();
    }, cap, { shadow: 0 });
    b.fillStyle = p.neon ? withAlpha("#ffffff", 0.8) : withAlpha("#fff6e2", 0.92);
    for (const [dx, dy, r] of [[-0.55, -0.22, 0.13], [-0.08, -0.5, 0.17], [0.42, -0.26, 0.15], [0.05, -0.02, 0.1], [0.74, 0.02, 0.07]]) {
      b.beginPath();
      b.ellipse(dx, dy, r, r * 0.8, 0, 0, TAU);
      b.fill();
    }
  });
}

// ---------------------------------------------------------------------------
// The ten grounds
// ---------------------------------------------------------------------------

const MAPS: Record<string, (p: Pen) => void> = {
  daisies(p) {
    p.mist("#4f9a35", 0.3, 2.6, 1);
    p.mist("#e6f58a", 0.32, 3.4, 2);
    p.grass(46, ["#6aa93b", "#c2ea84", "#548f30", "#a9dc68"], 0.17, 1, 0.6);
    // Clover between the blades.
    p.strew(p.neon ? 0.05 : 0.22, 2, (x, y, id) => {
      const { b } = p;
      p.at(x, y, 0.085, rnd(id) * TAU, () =>
        p.solid(() => {
          b.beginPath();
          for (let k = 0; k < 3; k += 1) {
            const a = (k / 3) * TAU;
            b.moveTo(0, 0);
            b.arc(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.48, 0, TAU);
          }
        }, "#5fa838", { shadow: 0.15, line: 0.5 }),
      );
    });
    p.border(p.neon ? 1.5 : 0.42, 0.12, 3, (x, y, turn, id) => tuft(p, x, y, 0.36 + rnd(id * 5) * 0.2, turn, rnd(id) > 0.5 ? "#5da637" : "#79bf48", id));
    p.strew(p.neon ? 0.05 : 0.11, 4, (x, y, id) => {
      const n = 1 + Math.floor(rnd(id) * 2.4);
      for (let k = 0; k < n; k += 1) flower(p, x + (rnd(id + k * 7) - 0.5) * 0.5, y + (rnd(id + k * 9) - 0.5) * 0.45, 0.09 + rnd(id + k) * 0.035, "#ffffff", "#ffc52e", 9, rnd(id * 3 + k) * 3, 0.2);
    });
    p.strew(p.neon ? 0.02 : 0.07, 5, (x, y, id) => flower(p, x, y, 0.065, rnd(id) > 0.45 ? "#ffe066" : "#b9a4f4", "#f29a1f", 5, rnd(id) * 3));
    p.border(1.15, 0.3, 6, (x, y, _turn, id) => flower(p, x, y, 0.11 + rnd(id) * 0.05, rnd(id * 7) > 0.35 ? "#ffffff" : "#ffd9ec", "#ffc52e", 9, rnd(id) * 3, 0.2));
  },

  gingham(p) {
    const { b, cell, cols, rows, ox, oy } = p;
    const [w, h] = [cols * cell, rows * cell];
    if (p.cartoon) {
      // Woven threads: over and under, finer than a cell can show.
      const t = Math.max(2, Math.round(cell / 14));
      const weave = document.createElement("canvas");
      weave.width = weave.height = t * 2;
      const s = weave.getContext("2d")!;
      s.fillStyle = "rgb(40 70 130 / 0.13)";
      s.fillRect(0, 0, t, t);
      s.fillRect(t, t, t, t);
      s.fillStyle = "rgb(255 255 255 / 0.34)";
      s.fillRect(t, 0, t, Math.max(1, t / 2));
      s.fillRect(0, t, t, Math.max(1, t / 2));
      const k = b.getTransform().a || 1;
      const pattern = b.createPattern(weave, "repeat")!;
      pattern.setTransform(new DOMMatrix().scale(1 / k));
      b.fillStyle = pattern;
      b.fillRect(ox, oy, w, h);
    }
    // Soft creases where the cloth was folded.
    if (!p.neon)
      for (const [x, y] of [[cols / 3, 0], [(cols * 2) / 3, 0], [0, rows / 2]]) {
        const g = x ? b.createLinearGradient(ox + (x - 0.45) * cell, 0, ox + (x + 0.45) * cell, 0) : b.createLinearGradient(0, oy + (y - 0.45) * cell, 0, oy + (y + 0.45) * cell);
        g.addColorStop(0, "rgb(30 50 110 / 0)");
        g.addColorStop(0.47, "rgb(30 50 110 / 0.13)");
        g.addColorStop(0.52, "rgb(255 255 255 / 0.4)");
        g.addColorStop(1, "rgb(255 255 255 / 0)");
        b.fillStyle = g;
        b.fillRect(ox, oy, w, h);
      }
    // Running stitches along every blue stripe.
    b.setLineDash([cell * 0.13, cell * 0.12]);
    p.lines(() => {
      for (let y = 0; y < rows; y += 2) for (const e of [0.1, 0.9]) {
        p.move(0, y + e);
        p.line(cols, y + e);
      }
      for (let x = 0; x < cols; x += 2) for (const e of [0.1, 0.9]) {
        p.move(x + e, 0);
        p.line(x + e, rows);
      }
    }, "#ffffff", 0.028, p.neon ? 0.28 : 0.75);
    b.setLineDash([]);
    // Embroidered flowers on some of the white squares, in cross-stitch blue.
    for (let y = 1; y < rows; y += 2)
      for (let x = 1; x < cols; x += 2) {
        const id = y * 31 + x;
        if (rnd(id) > 0.36) continue;
        const [cx, cy] = [x + 0.5, y + 0.5];
        for (let k = 0; k < 4; k += 1) leaf(p, cx + Math.cos((k + 0.5) * (TAU / 4)) * 0.2, cy + Math.sin((k + 0.5) * (TAU / 4)) * 0.2, 0.09, (k + 0.5) * (TAU / 4) + Math.PI / 2, "#a8cf9a", 1);
        flower(p, cx, cy, 0.15, rnd(id * 3) > 0.5 ? "#7fa8e6" : "#f2b9c4", "#ffe08a", 5, 0.3);
      }
    // The hem: a white lace edge with holes.
    const lace = 0.3;
    p.border(lace, 0, 7, () => {});
    const edge: P[] = [];
    for (let i = 0; i < Math.round(cols / lace); i += 1) for (const y of [0, rows]) edge.push({ x: ((i + 0.5) * cols) / Math.round(cols / lace), y });
    for (let i = 0; i < Math.round(rows / lace); i += 1) for (const x of [0, cols]) edge.push({ x, y: ((i + 0.5) * rows) / Math.round(rows / lace) });
    for (const e of edge)
      p.at(e.x, e.y, 0.19, 0, () =>
        p.solid(() => {
          b.beginPath();
          b.arc(0, 0, 1, 0, TAU);
        }, "#fdfdff", { shadow: 0.16, line: 0.4, light: 0 }),
      );
    if (!p.neon)
      for (const e of edge) {
        const [dx, dy] = [e.x === 0 ? 0.095 : e.x === cols ? -0.095 : 0, e.y === 0 ? 0.095 : e.y === rows ? -0.095 : 0];
        b.beginPath();
        b.arc(...p.to(e.x + dx, e.y + dy), cell * 0.03, 0, TAU);
        b.fillStyle = p.tone("#7ea3d8");
        b.fill();
      }
  },

  flakes(p) {
    const { b, cell, cols, rows } = p;
    p.squares("#a9c4e4", 0.18, 0.2);
    p.mist("#9dbce0", 0.42, 2.8, 3);
    p.mist("#ffffff", 0.85, 2.2, 4);
    // Wind drifts: a bright crest that throws a blue shadow.
    if (!p.neon)
      p.field("#7fa3d0", 0.34, 14, (x, y) => {
        const v = y * 0.62 + Math.sin(x * 0.55 + 1) * 0.5 + noise(x * 0.6, y * 0.6, 5) * 1.5;
        const f = v - Math.floor(v);
        return f < 0.06 ? f / 0.06 : (1 - (f - 0.06) / 0.4) * 0.8 * clamp(noise(x * 0.35, y * 0.35, 9) * 2.6 - 0.7);
      });
    p.grain("#8fb0d8", "#ffffff", 0.5);
    // Flakes pressed into the snow.
    p.strew(p.neon ? 0.1 : 0.12, 5, (x, y, id) => {
      const r = 0.12 + rnd(id) * 0.09;
      const turn = rnd(id * 3) * 1.05;
      const star = (dx: number, dy: number) => () => {
        for (let k = 0; k < 6; k += 1) {
          const a = turn + (k / 6) * TAU;
          const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
          p.move(x + dx, y + dy);
          p.line(x + c + dx, y + s + dy);
          for (const [f, l] of [[0.5, 0.34], [0.78, 0.22]])
            for (const side of [-1, 1]) {
              const q = a + side * 0.95;
              p.move(x + c * f + dx, y + s * f + dy);
              p.line(x + c * f + Math.cos(q) * r * l + dx, y + s * f + Math.sin(q) * r * l + dy);
            }
        }
      };
      if (!p.neon && !p.mosaic) p.lines(star(0.012, 0.016), "#ffffff", 0.03, 0.95);
      p.lines(star(0, 0), p.neon ? "#cdeeff" : "#7da2cf", 0.026, 0.85);
    });
    // A small bird hopped across.
    if (!p.neon && !p.mosaic)
      p.lines(() => {
        for (let k = 0; k < cols * 1.7; k += 1) {
          const x = k * 0.6 + 0.3;
          const y = rows * 0.72 - x * 0.32 + Math.sin(x * 0.8) * 0.5 + (k % 2 ? 0.09 : -0.09);
          for (const a of [-0.65, 0, 0.65, Math.PI]) {
            p.move(x, y);
            p.line(x + Math.cos(a - 0.3) * 0.085, y + Math.sin(a - 0.3) * 0.085);
          }
        }
      }, "#86a6cd", 0.024, 0.75);
    if (p.cartoon)
      p.strew(1, 6, (x, y, id) => {
        const r = cell * (0.012 + rnd(id) * 0.018);
        b.fillStyle = "#ffffff";
        b.beginPath();
        b.arc(...p.to(x, y), r, 0, TAU);
        b.fill();
      });
    // Pine sprigs half buried by the mounds along the frame.
    p.border(p.neon ? 2.4 : 1.7, 0.15, 8, (x, y, turn, id) => fern(p, x, y, 0.62 + rnd(id) * 0.2, turn + (rnd(id * 3) - 0.5) * 1.1, "#5c8c7c"));
    if (p.neon) return;
    p.border(0.34, 0, 9, (x, y, _t, id) =>
      p.at(x, y, 0.2 + rnd(id) * 0.12, 0, () =>
        p.solid(() => {
          b.beginPath();
          b.arc(0, 0, 1, 0, TAU);
        }, "#fbfdff", { shadow: 0.2, line: 0, light: 0 }),
      ),
    );
  },

  ripples(p) {
    const { b } = p;
    p.mist("#2f9fae", 0.5, 3, 1);
    p.mist("#f2e2b0", 0.42, 2.7, 2);
    p.squares("#2a8f9c", 0.13, 0.12);
    // Pebbles and shells on the bottom, under the light.
    if (!p.mosaic) p.strew(p.neon ? 0.05 : 0.42, 3, (x, y, id) => pebble(p, x, y, 0.035 + rnd(id) ** 2 * 0.07, rnd(id * 3) * 3, ["#7fb8b4", "#d9d3b0", "#6aa3a8", "#b9c9b8"][id % 4]));
    p.strew(0.045, 4, (x, y, id) => {
      // A scallop shell.
      p.at(x, y, 0.16, rnd(id) * TAU, () => {
        p.solid(() => {
          b.beginPath();
          b.moveTo(-0.25, 0.8);
          b.bezierCurveTo(-1.3, 0, -0.8, -0.9, 0, -0.9);
          b.bezierCurveTo(0.8, -0.9, 1.3, 0, 0.25, 0.8);
          b.closePath();
        }, rnd(id * 3) > 0.5 ? "#ffd9c0" : "#f6ecd8", { shadow: 0.2 });
        b.beginPath();
        for (const e of [-0.72, -0.38, 0, 0.38, 0.72]) {
          b.moveTo(0, 0.7);
          b.lineTo(e, -0.7 + Math.abs(e) * 0.35);
        }
        b.lineWidth = 0.09;
        b.strokeStyle = p.hand ? withAlpha(GRAPHITE, 0.4) : "rgb(190 120 100 / 0.55)";
        b.stroke();
      });
    });
    p.strew(0.028, 5, (x, y, id) => star5(p, x, y, 0.21, rnd(id) * TAU, "#efa978"));
    p.border(p.neon ? 2 : 0.8, 0.1, 6, (x, y, turn, id) => tuft(p, x, y, 0.5 + rnd(id) * 0.25, turn, rnd(id * 3) > 0.5 ? "#3f9a72" : "#5bb184", id, 4, 0.55));
    // The net of light that waves throw on the bottom.
    if (!p.neon)
      p.field("#ffffff", p.hand ? 0.5 : p.mosaic ? 0.75 : 0.62, 22, (x, y) => {
        const [wx, wy] = [x + noise(x * 0.9, y * 0.9, 11) * 1.4, y + noise(x * 0.9 + 9, y * 0.9, 12) * 1.4];
        const e = Math.min(Math.abs(noise(wx * 1.05, wy * 1.05, 13) - 0.5), Math.abs(noise(wx * 1.05 + 40, wy * 1.05, 14) - 0.5));
        return clamp(1 - e / 0.03) ** 1.4 * (0.35 + noise(x * 0.4, y * 0.4, 15) * 0.9) + clamp(1 - e / 0.12) * 0.16;
      });
    p.strew(p.neon ? 0.1 : 0.05, 7, (x, y, id) => {
      for (const [r, a] of [[0.14, 0.8], [0.25, 0.5], [0.36, 0.28]])
        p.lines(() => {
          const s = rnd(id) * 3;
          const [cx, cy] = p.to(x, y);
          b.ellipse(cx, cy, r * p.cell, r * p.cell * 0.72, 0, s, s + 4.6);
        }, "#ffffff", 0.026, a);
    });
    if (p.neon) return;
    // The beach round the pool, with a line of foam.
    shore(p, 0.34, "#ffffff", 0.85);
    shore(p, 0.25, "#ecd9a4", 1);
    p.border(0.8, 0.1, 9, (x, y, _t, id) => pebble(p, x, y, 0.05 + rnd(id) * 0.05, rnd(id) * 3, id % 2 ? "#cdb98c" : "#a9b8ae"));
  },

  sprinkles(p) {
    const { b, cell, cols, rows } = p;
    p.mist("#ff93bd", 0.3, 2.6, 1);
    p.mist("#fff4f8", 0.55, 2.2, 2);
    if (p.cartoon) {
      // Squares of frosting smoothed with a palette knife: a raised, shiny lip on two sides of each.
      for (const [dx, dy, color, a] of [[0.012, 0.012, "#e8729f", 0.3], [-0.012, -0.012, "#ffffff", 0.75]] as const)
        p.lines(() => {
          for (let y = 1; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
            p.move(x + 0.12, y + dy);
            p.curve(x + 0.5, y + dy + (rnd(y * 31 + x) - 0.5) * 0.07, x + 0.88, y + dy);
          }
          for (let x = 1; x < cols; x += 1) for (let y = 0; y < rows; y += 1) {
            p.move(x + dx, y + 0.12);
            p.curve(x + dx + (rnd(x * 37 + y) - 0.5) * 0.07, y + 0.5, x + dx, y + 0.88);
          }
        }, color, 0.03, a);
      p.lines(() => p.strew(0.55, 3, (x, y, id) => {
        const t = rnd(id) > 0.5 ? 1 : -1;
        p.move(x - 0.22, y);
        p.curve(x, y - 0.16 * t, x + 0.24, y - 0.03 * t);
      }), "#ffffff", 0.05, 0.28);
    }
    const hues = ["#ff7fb4", "#ffd76a", "#7fd2f5", "#97e39a", "#ffffff", "#c0a2fb"];
    p.strew(p.neon ? 0.5 : 1.35, 4, (x, y, id) => {
      const [c, s] = [Math.cos(rnd(id) * 3.14) * 0.055, Math.sin(rnd(id) * 3.14) * 0.055];
      const put = (dx: number, dy: number) => () => {
        p.move(x - c + dx, y - s + dy);
        p.line(x + c + dx, y + s + dy);
      };
      if (!p.neon && !p.mosaic) p.lines(put(0.012, 0.024), "#b03a70", 0.058, 0.3);
      p.lines(put(0, 0), hues[id % 6], p.mosaic ? 0.11 : 0.058);
      if (p.cartoon) p.lines(put(-0.006, -0.014), "#ffffff", 0.014, 0.7);
    });
    // Sugar pearls and little stars.
    p.strew(p.neon ? 0.05 : 0.16, 5, (x, y, id) => (rnd(id) > 0.4 ? pebble(p, x, y, 0.05, 0, ["#fff3f8", "#ffe7a6", "#d5f2ff"][id % 3], 1) : star5(p, x, y, 0.09, rnd(id) * 3, ["#ffe07a", "#ffffff"][id % 2])));
    // Whipped cream piped round the edge, a drop at a time, with gumdrops in it.
    const step = 0.44;
    const dollop = (x: number, y: number, id: number) => {
      const gum = id % 7 === 3;
      p.at(x, y, gum ? 0.17 : 0.24, 0, () => {
        p.solid(() => {
          b.beginPath();
          if (gum) b.arc(0, 0, 1, 0, TAU);
          else for (let k = 0; k < 6; k += 1) {
            const a = (k / 6) * TAU;
            b.moveTo(0, 0);
            b.arc(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.52, 0, TAU);
          }
        }, gum ? ["#ff8fbb", "#8ed8f2", "#ffd873", "#b9e58f"][(id >> 3) % 4] : "#fffafc", { shadow: 0.2, light: gum ? 0.45 : 0, line: gum ? 1 : 0 });
        if (gum || p.mosaic) return;
        b.beginPath();
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * TAU + 0.5;
          b.moveTo(Math.cos(a) * 0.9, Math.sin(a) * 0.9);
          b.quadraticCurveTo(Math.cos(a + 0.5) * 0.6, Math.sin(a + 0.5) * 0.6, 0, 0);
        }
        b.lineWidth = 0.1;
        b.strokeStyle = p.hand ? withAlpha(GRAPHITE, 0.35) : p.neon ? withAlpha("#ff9fd0", 0.7) : "rgb(224 130 170 / 0.4)";
        b.stroke();
      });
    };
    const [nx, ny] = [Math.round(cols / step), Math.round(rows / step)];
    if (cell > 0) for (let i = 0; i <= nx; i += 1) for (const y of [0, rows]) if (!p.neon || i % 3 === 1) dollop((i / nx) * cols, y, i * 5 + y);
    for (let i = 1; i < ny; i += 1) for (const x of [0, cols]) if (!p.neon || i % 3 === 1) dollop(x, (i / ny) * rows, i * 5 + x + 3);
  },

  stars(p) {
    const { b, cell, cols, rows } = p;
    p.mist("#3e2f74", 0.55, 3.6, 1);
    p.mist("#a48fd8", 0.4, 3, 2);
    // Wind ripples: each has a moonlit front and a dark back.
    if (!p.neon) {
      const wave = (x: number, y: number) => y * 3.1 + Math.sin(x * 0.42 + y * 0.16) * 1.6 + noise(x * 0.5, y * 0.7, 3) * 2.2;
      const calm = (x: number, y: number) => 0.45 + 0.55 * noise(x * 0.4, y * 0.4, 6);
      const f = (x: number, y: number) => wave(x, y) - Math.floor(wave(x, y));
      p.field("#c9b8f2", p.mosaic ? 0.5 : 0.42, 22, (x, y) => clamp(1 - Math.abs(f(x, y) - 0.2) / 0.16) * calm(x, y));
      p.field("#2a1d58", 0.42, 22, (x, y) => clamp(1 - Math.abs(f(x, y) - 0.52) / 0.24) * calm(x, y));
      const moon = b.createRadialGradient(...p.to(cols * 0.18, rows * 0.1), 0, ...p.to(cols * 0.18, rows * 0.1), Math.hypot(cols, rows) * cell * 0.75);
      moon.addColorStop(0, "rgb(196 214 255 / 0.3)");
      moon.addColorStop(1, "rgb(196 214 255 / 0)");
      b.fillStyle = moon;
      b.fillRect(p.ox, p.oy, cols * cell, rows * cell);
    }
    p.squares("#1d1246", 0.17, 0.16);
    p.grain("#2c1f5c", "#d9ccff", 0.3);
    // Starlight glints on the sand.
    p.strew(0.34, 4, (x, y, id) => {
      const [cx, cy] = p.to(x, y);
      const big = rnd(id * 5);
      const r = cell * (0.02 + (big > 0.72 ? 0.085 : big * 0.022));
      if (big > 0.72 && !p.neon) {
        const glow = b.createRadialGradient(cx, cy, 0, cx, cy, r * 1.9);
        glow.addColorStop(0, "rgb(255 236 176 / 0.35)");
        glow.addColorStop(1, "rgb(255 236 176 / 0)");
        b.fillStyle = glow;
        b.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
      }
      b.fillStyle = withAlpha(id % 3 ? "#ffe9a8" : "#dfe8ff", 0.55 + rnd(id) * 0.4);
      b.beginPath();
      if (big > 0.72) for (let k = 0; k < 8; k += 1) b.lineTo(cx + Math.sin((k * TAU) / 8) * r * (k % 2 ? 0.24 : 1), cy - Math.cos((k * TAU) / 8) * r * (k % 2 ? 0.24 : 1));
      else b.arc(cx, cy, r, 0, TAU);
      b.fill();
    });
    p.strew(p.neon ? 0.03 : 0.12, 5, (x, y, id) => pebble(p, x, y, 0.045 + rnd(id) * 0.05, rnd(id * 3) * 3, id % 2 ? "#8573b4" : "#57478a"));
    p.border(p.neon ? 2.6 : 1.5, 0.12, 6, (x, y, turn, id) => tuft(p, x, y, 0.34 + rnd(id) * 0.14, turn, "#8f86b0", id, 6, 1.1));
    p.border(2.7, 0.22, 7, (x, y, _t, id) => cactus(p, x, Math.max(0.5, Math.min(rows - 0.08, y)), 0.3 + rnd(id) * 0.1, id));
    if (!p.neon) p.border(0.75, 0.04, 8, (x, y, _t, id) => pebble(p, x, y, 0.13 + rnd(id) * 0.12, rnd(id * 3) * 3, id % 2 ? "#6a589e" : "#4f3f80", 0.8));
  },

  cracks(p) {
    const { b, cell, cols, rows } = p;
    // One uneven slab of basalt on every cell; the squares stay where they are, only their corners wander.
    const corner = (x: number, y: number): P => {
      const still = x === 0 || y === 0 || x === cols || y === rows;
      return still ? { x, y } : { x: x + (rnd(x * 71 + y * 113) - 0.5) * 0.24, y: y + (rnd(x * 131 + y * 37) - 0.5) * 0.24 };
    };
    const seam = (a: P, c: P, id: number) => {
      const [mx, my] = [(a.x + c.x) / 2 + (rnd(id) - 0.5) * 0.12, (a.y + c.y) / 2 + (rnd(id * 3) - 0.5) * 0.12];
      p.move(a.x, a.y);
      p.line(mx, my);
      p.line(c.x, c.y);
    };
    if (!p.neon)
      for (let y = 0; y < rows; y += 1)
        for (let x = 0; x < cols; x += 1) {
          const q = [corner(x, y), corner(x + 1, y), corner(x + 1, y + 1), corner(x, y + 1)].map((c) => p.to(c.x, c.y));
          const v = rnd(x * 17 + y * 291);
          const base = p.tone(mix((x + y) % 2 ? "#3a2f33" : "#4b3f42", v > 0.5 ? "#6a5a5a" : "#231a1e", Math.abs(v - 0.5) * 0.5));
          b.beginPath();
          q.forEach(([px, py]) => b.lineTo(px, py));
          b.closePath();
          if (p.cartoon || p.clay) {
            const g = b.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
            g.addColorStop(0, mix(base, "#a08c88", 0.26));
            g.addColorStop(0.35, base);
            g.addColorStop(1, mix(base, "#0d080b", 0.32));
            b.fillStyle = g;
          } else b.fillStyle = base;
          b.fill();
        }
    p.mist("#8a7470", 0.24, 1.6, 2);
    p.grain("#120b0e", "#9a8580", 0.45);
    if (p.cartoon)
      // Pores in the stone.
      p.strew(3.4, 3, (x, y, id) => {
        b.fillStyle = "rgb(16 9 12 / 0.4)";
        b.beginPath();
        b.ellipse(...p.to(x, y), cell * (0.012 + rnd(id) * 0.022), cell * (0.01 + rnd(id) * 0.014), rnd(id) * 3, 0, TAU);
        b.fill();
      });
    const all: [P, P, number, boolean][] = [];
    const hot = (x: number, y: number) => noise(x * 0.42, y * 0.42, 21) > 0.57;
    for (let y = 0; y <= rows; y += 1)
      for (let x = 0; x <= cols; x += 1) {
        if (x < cols && y > 0 && y < rows) all.push([corner(x, y), corner(x + 1, y), x * 7 + y * 191, hot(x, y) && hot(x + 1, y)]);
        if (y < rows && x > 0 && x < cols) all.push([corner(x, y), corner(x, y + 1), x * 9 + y * 197 + 5, hot(x, y) && hot(x, y + 1)]);
      }
    const draw = (lit: boolean) => () => all.forEach(([a, c, id, on]) => on === lit && seam(a, c, id));
    if (!p.neon) p.lines(draw(false), "#150d10", 0.045, 0.85);
    // Where the seams run deep the glow comes through.
    if (!p.neon && !p.mosaic) for (const [w, a] of [[0.46, 0.07], [0.3, 0.12], [0.18, 0.24]]) p.lines(draw(true), "#ff5a1e", w, a);
    if (!p.neon) p.lines(draw(true), "#3a0d06", 0.12, 0.8);
    p.lines(draw(true), "#ff6a24", p.mosaic ? 0.15 : 0.07);
    p.lines(draw(true), "#ffc45e", 0.028);
    if (p.neon) return;
    p.strew(0.3, 5, (x, y, id) => {
      if (!hot(x, y)) return;
      b.fillStyle = withAlpha(id % 2 ? "#ffb04a" : "#ff7a2e", 0.7);
      b.beginPath();
      b.arc(...p.to(x, y), cell * (0.012 + rnd(id) * 0.016), 0, TAU);
      b.fill();
    });
    p.border(0.5, 0.02, 6, (x, y, _t, id) =>
      p.at(x, y, 0.2 + rnd(id) * 0.12, rnd(id * 3) * 3, () =>
        p.solid(() => {
          b.beginPath();
          for (let k = 0; k < 6; k += 1) b.lineTo(Math.cos((k / 6) * TAU) * (0.8 + rnd(id + k) * 0.3), Math.sin((k / 6) * TAU) * (0.7 + rnd(id * 5 + k) * 0.3));
          b.closePath();
        }, id % 3 ? "#352a2e" : "#53464a", { shadow: 0.16, light: 0.18 }),
      ),
    );
  },

  raked(p) {
    const { b, cols, rows } = p;
    const stones: (P & { r: number; id: number })[] = [];
    for (let c = 0; c < cols * rows && stones.length < Math.max(3, (cols * rows) / 26); c += 1) {
      const s = { x: 0.9 + rnd(c * 3 + 5) * (cols - 1.8), y: 0.9 + rnd(c * 3 + 6) * (rows - 1.8), r: 0.17 + rnd(c * 7) * 0.09, id: c };
      if (stones.every((o) => Math.hypot(o.x - s.x, o.y - s.y) > 2.3)) stones.push(s);
    }
    p.mist("#cfc4ab", 0.4, 3, 1);
    p.mist("#ffffff", 0.6, 2.4, 2);
    p.squares("#b3a585", 0.17, 0.12);
    // The rake's teeth: rings round the stones that run out into long, slow waves.
    const teeth = (x: number, y: number) => {
      let v = y * 5 + Math.sin(x * 0.5) * 0.9 + Math.sin(x * 0.23 + 2) * 1.4;
      for (const s of stones) {
        const d = Math.hypot(x - s.x, (y - s.y) * 1.1);
        if (d < 0.96) v = d * 5.2;
      }
      return v - Math.floor(v);
    };
    if (!p.neon) {
      const [groove, crest] = p.hand ? ["#9c927c", "#ffffff"] : ["#a1957a", "#ffffff"];
      p.field(groove, p.mosaic ? 0.75 : 0.62, 30, (x, y) => clamp(1 - Math.abs(teeth(x, y) - 0.5) / 0.2) ** 0.8);
      p.field(crest, 0.8, 30, (x, y) => clamp(1 - Math.abs(teeth(x, y) - 0.84) / 0.2));
    } else
      p.lines(() => {
        for (let y = 0.5; y < rows; y += 0.5) for (let x = 0; x <= cols; x += 0.25) (x ? p.line : p.move)(x, y + Math.sin(x * 0.7 + y) * 0.08);
      }, "#e8e2ff", 0.018, 0.22);
    p.grain("#a89c82", "#ffffff", 0.55);
    for (const s of stones) {
      const turn = rnd(s.id) * 3;
      if (!p.neon)
        // A cushion of moss under the stone.
        for (let k = 0; k < 9; k += 1) {
          const a = rnd(s.id + k) * TAU;
          p.at(s.x + Math.cos(a) * s.r * 0.95, s.y + s.r * 0.2 + Math.sin(a) * s.r * 0.75, 0.07 + rnd(s.id * 3 + k) * 0.05, 0, () =>
            p.solid(() => {
              b.beginPath();
              b.arc(0, 0, 1, 0, TAU);
            }, k % 2 ? "#87a95a" : "#6c9147", { shadow: 0.15, line: 0.4 }),
          );
        }
      else p.lines(() => { for (const r of [0.42, 0.6]) { const [x, y] = p.to(s.x, s.y); b.moveTo(x + r * p.cell, y); b.arc(x, y, r * p.cell, 0, TAU); } }, "#e8e2ff", 0.024, 0.5);
      pebble(p, s.x, s.y, s.r, turn, "#8b8884", 0.74);
      pebble(p, s.x + s.r * 0.95, s.y + s.r * 0.55, s.r * 0.42, turn + 1, "#a7a39c", 0.8);
    }
    p.strew(0.035, 6, (x, y, id) => leaf(p, x, y, 0.11, rnd(id) * TAU, id % 2 ? "#d98a5c" : "#c9694a", 0));
    bamboo(p);
  },

  toadstools(p) {
    const { b, cell } = p;
    p.mist("#2f5a22", 0.55, 2.6, 1);
    p.mist("#a3b84e", 0.4, 2.1, 2);
    p.mist("#4a3a22", 0.35, 1.8, 7, (n) => clamp((n - 0.58) * 4));
    // Cushions of moss: every bump has a lit crown.
    if (p.cartoon || p.hand) {
      const n = Math.round(p.cols * p.rows * (p.cartoon ? 26 : 7));
      for (const [color, dx, dy, k, a] of [["#2c4f1c", 0.012, 0.02, 1, 0.34], ["#6f9f43", 0, 0, 1, 0.5], ["#b9d670", -0.012, -0.016, 0.5, 0.5]] as const) {
        b.fillStyle = withAlpha(p.tone(color), a);
        b.beginPath();
        for (let i = 0; i < n; i += 1) {
          const [x, y] = [rnd(i * 5) * p.cols, rnd(i * 5 + 1) * p.rows];
          if (noise(x * 0.9, y * 0.9, 4) < 0.42) continue;
          const [cx, cy] = p.to(x + dx, y + dy);
          const r = cell * (0.022 + rnd(i * 5 + 2) * 0.03) * k;
          b.moveTo(cx + r, cy);
          b.arc(cx, cy, r, 0, TAU);
        }
        b.fill();
      }
    }
    p.squares("#22401a", 0.2, 0.16);
    p.grass(12, ["#8fb653", "#47702c"], 0.14, 3, 0.6);
    // Sun through the leaves.
    if (!p.neon) p.field("#f2f0a0", 0.26, 8, (x, y) => clamp((noise(x * 0.75 + 3, y * 0.75, 31) - 0.62) * 7));
    p.strew(p.neon ? 0.03 : 0.1, 4, (x, y, id) => twig(p, x, y, 0.5, rnd(id) * 3, "#7a5a3a"));
    p.strew(p.neon ? 0.03 : 0.14, 5, (x, y, id) => leaf(p, x, y, 0.1, rnd(id) * TAU, id % 2 ? "#8d8a3f" : "#a5793f", 1));
    p.border(p.neon ? 1.8 : 0.62, 0.06, 6, (x, y, turn, id) => fern(p, x, y, 0.62 + rnd(id) * 0.3, turn + (rnd(id * 3) - 0.5) * 1.2, id % 2 ? "#4f8a38" : "#6fa246"));
    // Toadstools stand in twos and threes; muted, so none is taken for a fruit.
    const group = (x: number, y: number, id: number, k: number) => {
      toadstool(p, x, y, k * (0.13 + rnd(id) * 0.04), "#c4503e");
      if (rnd(id * 3) > 0.3) toadstool(p, x + 0.2 * k * 1.3, y + 0.08, k * 0.085, "#d0685a");
      if (rnd(id * 7) > 0.6) toadstool(p, x - 0.19 * k * 1.3, y + 0.1, k * 0.07, "#c4503e");
    };
    p.strew(0.05, 7, (x, y, id) => group(x, y, id, 1), 0.5);
    p.border(1.9, 0.25, 8, (x, y, _t, id) => group(Math.max(0.3, Math.min(p.cols - 0.3, x)), Math.max(0.25, Math.min(p.rows - 0.3, y)), id, 1.35));
  },

  leaves(p) {
    p.mist("#8a5a24", 0.5, 2.6, 1);
    p.mist("#e8c468", 0.42, 2.2, 2);
    p.squares("#7a4a1a", 0.13, 0.14);
    p.grass(42, ["#a87830", "#e2bd6a", "#8c5e26", "#cf9f48"], 0.17, 3, 0.55);
    if (!p.neon) p.field("#fff0b0", 0.24, 8, (x, y) => clamp((noise(x * 0.7 + 3, y * 0.7, 31) - 0.62) * 7));
    p.strew(p.neon ? 0.02 : 0.07, 4, (x, y, id) => twig(p, x, y, 0.5, rnd(id) * 3, "#6e4826"));
    const hues = ["#c4572a", "#d98534", "#dcae48", "#a8482a", "#b98a3c"];
    p.strew(p.neon ? 0.1 : 0.36, 5, (x, y, id) => leaf(p, x, y, 0.11 + rnd(id) * 0.075, rnd(id * 3) * TAU, mix(hues[id % 5], "#c79a4e", 0.24), [0, 0, 1, 2][Math.floor(rnd(id * 7) * 4)]));
    p.strew(0.04, 6, (x, y, id) => acorn(p, x, y, 0.1, rnd(id) * TAU));
    p.border(p.neon ? 1.3 : 0.26, 0.2, 7, (x, y, _t, id) => leaf(p, x, y, 0.15 + rnd(id) * 0.1, rnd(id * 3) * TAU, hues[id % 5], [0, 0, 1, 2][Math.floor(rnd(id * 7) * 4)]));
  },
};

function star5(p: Pen, x: number, y: number, size: number, turn: number, color: string) {
  const { b } = p;
  p.at(x, y, size, turn, () => {
    p.solid(() => {
      b.beginPath();
      for (let k = 0; k < 5; k += 1) {
        const a = (k / 5) * TAU;
        const [m, n] = [a + TAU / 10, a + TAU / 5];
        if (!k) b.moveTo(Math.cos(a), Math.sin(a));
        b.quadraticCurveTo(Math.cos(m) * 0.28, Math.sin(m) * 0.28, Math.cos(n), Math.sin(n));
      }
      b.closePath();
    }, color, { shadow: 0.16 });
    if (p.mosaic || size < 0.12) return;
    b.fillStyle = p.neon ? withAlpha("#ffffff", 0.6) : "rgb(255 244 220 / 0.7)";
    b.beginPath();
    for (let k = 0; k < 5; k += 1)
      for (const r of [0.25, 0.48, 0.7]) {
        const a = (k / 5) * TAU;
        b.moveTo(Math.cos(a) * r + 0.05, Math.sin(a) * r);
        b.arc(Math.cos(a) * r, Math.sin(a) * r, 0.055, 0, TAU);
      }
    b.fill();
  });
}

function cactus(p: Pen, x: number, y: number, size: number, id: number) {
  const { b } = p;
  const arm = (list: number[][], w: number) => {
    b.beginPath();
    for (const [ax, ay, bx, by] of list) b.roundRect(Math.min(ax, bx) - w, Math.min(ay, by) - w, Math.abs(bx - ax) + w * 2, Math.abs(by - ay) + w * 2, w);
  };
  p.at(x, y, size, 0, () => {
    p.solid(() => arm(rnd(id) > 0.5 ? [[-0.55, -0.55, -0.55, -0.25], [-0.55, -0.25, 0, -0.25]] : [[0.55, -0.75, 0.55, -0.45], [0, -0.45, 0.55, -0.45]], 0.15), "#5d8a86", { shadow: 0.08 });
    p.solid(() => arm([[0, -1.1, 0, 0.1]], 0.22), "#6b9b92", { shadow: 0.1 });
    if (p.mosaic) return;
    b.beginPath();
    for (const e of [-0.09, 0.09]) {
      b.moveTo(e, -1.12);
      b.lineTo(e, 0.12);
    }
    b.lineWidth = 0.04;
    b.strokeStyle = "rgb(20 40 50 / 0.35)";
    b.stroke();
  });
  flower(p, x, y - size * 1.3, size * 0.24, "#ffb3d2", "#ffe9a8", 5, 0.3);
}

function acorn(p: Pen, x: number, y: number, size: number, turn: number) {
  const { b } = p;
  p.at(x, y, size, turn, () => {
    p.solid(() => {
      b.beginPath();
      b.moveTo(-0.62, -0.1);
      b.bezierCurveTo(-0.62, 0.7, -0.2, 0.9, 0, 1.1);
      b.bezierCurveTo(0.2, 0.9, 0.62, 0.7, 0.62, -0.1);
      b.closePath();
    }, "#b5793a", { shadow: 0.2, light: 0.4 });
    p.solid(() => {
      b.beginPath();
      b.moveTo(-0.78, -0.02);
      b.bezierCurveTo(-0.8, -0.8, 0.8, -0.8, 0.78, -0.02);
      b.quadraticCurveTo(0, 0.2, -0.78, -0.02);
      b.closePath();
      b.rect(-0.08, -0.95, 0.16, 0.4);
    }, "#6e4826", { shadow: 0 });
  });
}

/** A wandering band along the frame, `deep` cells wide. */
function shore(p: Pen, deep: number, color: string, alpha: number) {
  if (p.cartoon) return;
  const { b, cols, rows } = p;
  const off = (v: number, side: number) => deep * (0.72 + 0.6 * noise(v * 1.1, side * 9, 41));
  b.beginPath();
  b.rect(...p.to(-0.1, -0.1), (cols + 0.2) * p.cell, (rows + 0.2) * p.cell);
  const step = 0.12;
  let first = true;
  const put = (x: number, y: number) => {
    if (first) p.move(x, y);
    else p.line(x, y);
    first = false;
  };
  // Seen from the board the band's inner edge runs the other way round, which leaves the middle open.
  for (let y = 0.4; y < rows - 0.4; y += step) put(off(y, 1), y);
  for (let x = 0.4; x < cols - 0.4; x += step) put(x, rows - off(x, 2));
  for (let y = rows - 0.4; y > 0.4; y -= step) put(cols - off(y, 3), y);
  for (let x = cols - 0.4; x > 0.4; x -= step) put(x, off(x, 4));
  b.closePath();
  b.fillStyle = withAlpha(p.tone(color), alpha);
  b.fill("evenodd");
}

/** Bamboo canes laid round the garden. */
function bamboo(p: Pen) {
  if (p.cartoon) return;
  const { b, cell, cols, rows } = p;
  const w = 0.17;
  for (const [long, side] of [[rows, 1], [rows, 3], [cols, 0], [cols, 2]] as const) {
    const n = Math.max(3, Math.round(long / 1.4));
    for (let i = 0; i < n; i += 1) {
      const [from, l] = [(i / n) * long, long / n];
      const flat = side === 0 || side === 2;
      const [x, y] = flat ? [from, side ? rows - w : 0] : [side === 1 ? cols - w : 0, from];
      const [px, py] = p.to(x, y);
      const [pw, ph] = flat ? [l * cell, w * cell] : [w * cell, l * cell];
      b.beginPath();
      b.roundRect(px, py, pw, ph, w * cell * 0.25);
      if (p.neon) {
        b.strokeStyle = withAlpha("#c9f0a8", 0.4);
        b.lineWidth = 1;
        b.stroke();
        continue;
      }
      const base = p.tone(i % 2 ? "#b7b06a" : "#a9a45c");
      if (p.mosaic || p.hand) b.fillStyle = base;
      else {
        const g = flat ? b.createLinearGradient(0, py, 0, py + ph) : b.createLinearGradient(px, 0, px + pw, 0);
        g.addColorStop(0, mix(base, "#5a5228", 0.25));
        g.addColorStop(0.35, mix(base, "#fffbd8", 0.45));
        g.addColorStop(1, mix(base, "#4a4220", 0.5));
        b.fillStyle = g;
      }
      b.fill();
      b.strokeStyle = p.hand ? withAlpha(GRAPHITE, 0.6) : "rgb(70 60 26 / 0.6)";
      b.lineWidth = Math.max(0.8, cell * 0.022);
      b.stroke();
    }
  }
}

/** Paints a map's scenery over the squares of its board. */
export function paintScenery(b: Ctx, theme: SnakeTheme, ox: number, oy: number, cell: number, cols: number, rows: number) {
  b.save();
  MAPS[theme.ground.kind]?.(makePen(b, theme, ox, oy, cell, cols, rows));
  b.restore();
}
