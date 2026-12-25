import type { SnakeFruit } from "@/lib/snake";
import { mix, toRgb } from "./engine";

/**
 * Pixel sprites for Snake on a grid of 16 dots to a cell. Shapes are written out dot by dot; outline and light follow
 * one set of rules (dark line round the outside, light from the top left, three flat tones and a shine), so everything
 * on the board reads as one set.
 */

export const DOTS = 16;
type Ctx = CanvasRenderingContext2D;

export const rnd = (n: number) => (Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0) / 4294967296;

const packed = new Map<string, number>();
/** A color as one number in the byte order of image data. */
export function pack(color: string) {
  let value = packed.get(color);
  if (value === undefined) {
    const [r, g, b] = toRgb(color);
    value = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    if (packed.size > 800) packed.clear();
    packed.set(color, value);
  }
  return value;
}

/** Tones of one color: shadows lean to violet, lights to yellow. A dark color is lit in its own hue, or it would go grey. */
export const tones = (color: string) => {
  const [r, g, b] = toRgb(color);
  const top = Math.max(r, g, b, 1);
  const deep = top < 130;
  const own = `rgb(${Math.round((r / top) * 235)} ${Math.round((g / top) * 235)} ${Math.round((b / top) * 235)})`;
  return {
    line: mix(color, "#1c0d2b", 0.78),
    dark: mix(color, deep ? "#08040f" : "#4a1552", 0.34),
    base: color,
    light: deep ? mix(color, own, 0.36) : mix(color, "#fff2a8", 0.4),
    shine: deep ? mix(own, "#ffffff", 0.45) : mix(color, "#ffffff", 0.86),
  };
};

/** A small picture made of single dots. */
export class Sheet {
  readonly dots: Uint32Array;
  constructor(
    readonly w: number,
    readonly h = w,
  ) {
    this.dots = new Uint32Array(w * h);
  }
  set(x: number, y: number, color: string) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.dots[y * this.w + x] = pack(color);
  }
  has(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.dots[y * this.w + x] !== 0;
  }
  box(x: number, y: number, w: number, h: number, color: string) {
    for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) this.set(i, j, color);
  }
  points(list: readonly (readonly [number, number])[], color: string) {
    for (const [x, y] of list) this.set(x, y, color);
  }
  /** Puts another sheet on top. */
  add(other: Sheet, dx = 0, dy = 0) {
    for (let y = 0; y < other.h; y += 1)
      for (let x = 0; x < other.w; x += 1) {
        const dot = other.dots[y * other.w + x];
        const [i, j] = [x + dx, y + dy];
        if (dot && i >= 0 && j >= 0 && i < this.w && j < this.h) this.dots[j * this.w + i] = dot;
      }
  }
  /** A dark line round everything drawn so far. */
  outline(color: string) {
    const rim: [number, number][] = [];
    for (let y = 0; y < this.h; y += 1)
      for (let x = 0; x < this.w; x += 1) if (!this.has(x, y) && (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1))) rim.push([x, y]);
    this.points(rim, color);
  }
  canvas() {
    const made = document.createElement("canvas");
    made.width = this.w;
    made.height = this.h;
    made.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(this.dots.buffer as ArrayBuffer), this.w, this.h), 0, 0);
    return made;
  }
}

/** A shape written as rows of letters. Small letters are lit as round forms, capitals stay flat. */
function shape(rows: string[], colors: Record<string, string>, size = DOTS) {
  const s = new Sheet(size);
  const w = Math.max(...rows.map((row) => row.length));
  const [ox, oy] = [Math.floor((size - w) / 2), Math.floor((size - rows.length) / 2)];
  const at = (x: number, y: number) => rows[y]?.[x] ?? ".";
  const seen = new Set<number>();
  const ramps = Object.fromEntries(Object.entries(colors).map(([key, color]) => [key, tones(color)]));
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const key = row[x];
      if (key === "." || seen.has(y * 32 + x)) continue;
      // Each connected patch of one letter is its own round form.
      const patch: [number, number][] = [[x, y]];
      seen.add(y * 32 + x);
      for (let i = 0; i < patch.length; i += 1)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [nx, ny] = [patch[i][0] + dx, patch[i][1] + dy];
          if (at(nx, ny) !== key || seen.has(ny * 32 + nx)) continue;
          seen.add(ny * 32 + nx);
          patch.push([nx, ny]);
        }
      const [x0, x1] = [Math.min(...patch.map((p) => p[0])), Math.max(...patch.map((p) => p[0])) + 1];
      const [y0, y1] = [Math.min(...patch.map((p) => p[1])), Math.max(...patch.map((p) => p[1])) + 1];
      const c = ramps[key];
      const flat = key !== key.toLowerCase();
      for (const [px, py] of patch) {
        const light = ((px + 0.5 - (x0 + x1) / 2) / (x1 - x0)) * 1.15 + ((py + 0.5 - (y0 + y1) / 2) / (y1 - y0)) * 1.6;
        s.set(px + ox, py + oy, flat ? c.base : light > 0.5 ? c.dark : light < -0.5 ? c.light : c.base);
      }
      if (flat || x1 - x0 < 4 || y1 - y0 < 4) continue;
      const [gx, gy] = [Math.round(x0 + (x1 - x0) * 0.24) + ox, Math.round(y0 + (y1 - y0) * 0.2) + oy];
      s.set(gx, gy, c.shine);
      if (x1 - x0 > 7) s.points([[gx + 1, gy], [gx, gy + 1]], c.shine);
    }
  });
  const rim: [number, number, string][] = [];
  for (let y = -1; y <= rows.length; y += 1)
    for (let x = -1; x <= w; x += 1) {
      if (at(x, y) !== ".") continue;
      const next = [at(x, y + 1), at(x - 1, y), at(x + 1, y), at(x, y - 1)].find((key) => key !== ".");
      if (next) rim.push([x + ox, y + oy, ramps[next].line]);
    }
  for (const [x, y, color] of rim) s.set(x, y, color);
  return s;
}

const [LEAF, STEM, INK, CREAM] = ["#4fb84a", "#8a5530", "#2b1b26", "#fff6dc"];

/** A disc of `n` dots across in rows of one letter. */
const disc = (n: number, key: string, rim = 0) =>
  Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) < n / 2 + rim ? key : ".")).join(""));

const FRUITS: Record<SnakeFruit, () => Sheet> = {
  apple: () => shape([".......ll....", ".....s.lll...", "......sll....", "..rrr.s.rrr..", ".rrrrrsrrrrr.", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", ".rrrrrrrrrrr.", ".rrrrrrrrrrr.", "..rrrrrrrrr..", "...rrr.rrr..."], { r: "#ea2f3a", l: LEAF, s: STEM }),
  cherry: () => shape([".......slll..", "......sslll..", ".....s.sl....", "....s...s....", "...s....s....", "..s.....s....", ".rrr....s....", "rrrrr..rrr...", "rrrrr.rrrrr..", "rrrrr.rrrrr..", ".rrr..rrrrr..", ".......rrr..."], { r: "#dc1c3e", l: LEAF, s: STEM }),
  orange: () => {
    const s = shape([".......s.ll..", "....oooslll..", "..oooooooooo.", ".ooooooooooo.", ".ooooooooooo.", "ooooooooooooo", "ooooooooooooo", "ooooooooooooo", "ooooooooooooo", ".ooooooooooo.", ".ooooooooooo.", "..ooooooooo..", "....ooooo...."], { o: "#ff931c", l: LEAF, s: STEM });
    s.points([[8, 8], [11, 7], [6, 11], [10, 11], [8, 13], [4, 9]], tones("#ff931c").dark);
    return s;
  },
  strawberry: () => {
    const s = shape(["......s......", "...ll.s.ll...", "..lllllllll..", ".rrllrlrllrr.", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", ".rrrrrrrrrrr.", ".rrrrrrrrrrr.", "..rrrrrrrrr..", "...rrrrrrr...", "....rrrrr....", ".....rrr....."], { r: "#ee2f4b", l: LEAF, s: LEAF });
    s.points([[5, 6], [8, 5], [11, 6], [3, 8], [7, 8], [10, 9], [13, 8], [5, 10], [8, 11], [11, 11], [7, 13]], "#ffe58a");
    return s;
  },
  grapes: () => shape([".......s.ll...", "......ssllll..", ".gg...gg...gg.", "gggg.gggg.gggg", "gggg.gggg.gggg", ".gg...gg...gg.", "....gg...gg...", "...gggg.gggg..", "...gggg.gggg..", "....gg...gg...", "......gg......", ".....gggg.....", ".....gggg.....", "......gg......"], { g: "#9a4fe0", l: LEAF, s: STEM }),
  banana: () => {
    const s = shape([".B...........", ".BB..........", ".yyy.........", ".yyy.........", ".yyyy........", ".yyyyy.......", ".yyyyyy......", "..yyyyyyy....", "..yyyyyyyyyyB", "...yyyyyyyyyB", "....yyyyyyyy.", "......yyyy..."], { y: "#ffd935", B: "#6b4a1a" });
    s.points([[4, 6], [5, 7], [5, 8], [6, 9], [7, 10], [8, 10], [9, 11], [10, 11], [11, 11]], tones("#ffd935").dark);
    return s;
  },
  watermelon: () => {
    const s = shape(["GRRRRRRRRRRRRG", "GWRRRRRRRRRRWG", "GWRRRRRRRRRRWG", "GWWRRRRRRRRWWG", ".GWWRRRRRRWWG.", ".GGWWWRRWWWGG.", "..GGGWWWWGGG..", "....GGGGGG...."], { R: "#ff5570", W: "#dff7bd", G: "#37a045" });
    s.box(3, 4, 9, 1, "#ff8795");
    s.points([[4, 6], [7, 7], [10, 6], [8, 5], [5, 7], [11, 7]], INK);
    s.points([[5, 10], [6, 11], [9, 11], [10, 10], [2, 8]], "#1f7030");
    return s;
  },
  lemon: () => shape(["..........lll.", ".........lll..", "....yyyyyyl...", "..yyyyyyyyy...", ".yyyyyyyyyyy..", ".yyyyyyyyyyyy.", "yyyyyyyyyyyyyy", "yyyyyyyyyyyyyy", ".yyyyyyyyyyyy.", "..yyyyyyyyyy..", "...yyyyyyyy...", ".....yyyy....."], { y: "#ffe03a", l: LEAF }),
  pineapple: () => {
    const s = shape(["..l...l...l..", "..ll..l..ll..", "...ll.l.ll...", ".l.lllllll.l.", "..lllllllll..", "...ppppppp...", "..ppppppppp..", "..ppppppppp..", "..ppppppppp..", "..ppppppppp..", "..ppppppppp..", "..ppppppppp..", "...ppppppp...", "....ppppp...."], { p: "#f8b52c", l: LEAF });
    for (let y = 6; y < 15; y += 1) for (let x = 3; x < 12; x += 1) if ((x + y) % 4 === 0 || (x - y + 32) % 4 === 0) if (y < 13 || (x > 4 && x < 10)) s.set(x, y, y > 11 || x > 9 ? "#a85a14" : "#cf7f18");
    return s;
  },
  pear: () => shape(["......s......", ".....s.ll....", ".....slll....", "....ppppp....", "....ppppp....", "...ppppppp...", "...ppppppp...", "..ppppppppp..", ".ppppppppppp.", ".ppppppppppp.", ".ppppppppppp.", ".ppppppppppp.", "..ppppppppp..", "....ppppp...."], { p: "#b9d93e", l: "#3f9a3e", s: STEM }),
  peach: () => {
    const s = shape([".......s.ll..", "......s.lll..", "..ppp.slpp...", ".ppppppppppp.", "ppppppppppppp", "ppppppppppppp", "ppppppppppppp", "ppppppppppppp", ".ppppppppppp.", ".ppppppppppp.", "..ppppppppp..", "....ppppp...."], { p: "#ffa678", l: LEAF, s: STEM });
    s.points([[7, 5], [6, 6], [6, 7], [6, 8], [6, 9], [7, 10]], "#d9584e");
    s.points([[10, 7], [11, 7], [9, 8], [10, 8], [11, 8], [12, 8], [10, 9], [11, 9]], "#ff7f6e");
    return s;
  },
  kiwi: () => {
    const s = shape(disc(13, "b"), { b: "#96683a" });
    const [skin, flesh, pale] = [tones("#96683a"), tones("#8fcb42"), "#f3f8d2"];
    for (let y = 1; y < 14; y += 1)
      for (let x = 1; x < 14; x += 1) {
        const r = Math.hypot(x + 0.5 - 7.5, y + 0.5 - 7.5);
        if (r < 5.4) s.set(x, y, r > 4.7 ? flesh.dark : r < 1.9 ? pale : x + y < 11 ? flesh.light : flesh.base);
        else if (r < 6 && x + y < 11) s.set(x, y, skin.light);
      }
    s.points([[7, 4], [10, 5], [11, 7], [10, 10], [7, 10], [4, 10], [3, 7], [4, 5]], INK);
    return s;
  },
  blueberry: () => {
    const s = shape([".........lll.", "....ccccccl..", "..ccccccccc..", ".ccccccccccc.", ".ccccccccccc.", "ccccccccccccc", "ccccccccccccc", "ccccccccccccc", ".ccccccccccc.", ".ccccccccccc.", "..ccccccccc..", "....ccccc...."], { c: "#4f6ae0", l: LEAF });
    s.points([[7, 4], [6, 5], [7, 5], [8, 5], [5, 6], [6, 6], [8, 6], [9, 6], [6, 7], [7, 7], [8, 7], [7, 8]], "#232c6c");
    s.set(7, 6, "#7f93f0");
    return s;
  },
  plum: () => {
    const s = shape(["......ss.....", "......s......", "...ppppppp...", "..ppppppppp..", ".ppppppppppp.", ".ppppppppppp.", ".ppppppppppp.", ".ppppppppppp.", ".ppppppppppp.", ".ppppppppppp.", "..ppppppppp..", "...ppppppp...", ".....ppp....."], { p: "#a5327a", s: STEM });
    s.points([[8, 4], [9, 5], [9, 6], [10, 7], [10, 8], [10, 9], [9, 10], [9, 11], [8, 12]], "#611548");
    return s;
  },
  mango: () => {
    const s = shape([".....ss.ll...", "......slll...", "...mmmmmm....", "..mmmmmmmmm..", ".mmmmmmmmmmm.", ".mmmmmmmmmmm.", "mmmmmmmmmmmmm", "mmmmmmmmmmmmm", "mmmmmmmmmmmmm", "mmmmmmmmmmmm.", ".mmmmmmmmmm..", "..mmmmmmm...."], { m: "#ffbf34", l: LEAF, s: STEM });
    s.points([[4, 5], [5, 4], [6, 4], [7, 4], [5, 5], [7, 5], [8, 5], [3, 6], [6, 6], [7, 6], [9, 6], [3, 7], [5, 7], [2, 8]], "#ff6f3c");
    return s;
  },
};

/** A square block: dark line, light top and left edge, shaded bottom and right edge. */
function block(color: string, inset = 0) {
  const s = new Sheet(DOTS);
  const c = tones(color);
  const [a, n] = [inset, DOTS - inset * 2];
  s.box(a + 1, a, n - 2, n, c.line);
  s.box(a, a + 1, n, n - 2, c.line);
  s.box(a + 1, a + 1, n - 2, n - 2, c.base);
  s.box(a + 1, a + 1, n - 2, 1, c.light);
  s.box(a + 1, a + 1, 1, n - 2, c.light);
  s.box(a + 2, a + n - 2, n - 3, 1, c.dark);
  s.box(a + n - 2, a + 2, 1, n - 3, c.dark);
  return s;
}

const skull = (s: Sheet) => {
  s.box(5, 7, 6, 4, CREAM);
  s.box(6, 6, 4, 1, CREAM);
  s.points([[6, 11], [8, 11], [9, 11]], CREAM);
  s.points([[6, 8], [6, 9], [9, 8], [9, 9]], INK);
};

/** The fruit's main colors, for the little picture on a crate. */
const LABELS: Partial<Record<SnakeFruit, string>> = { apple: "#ea2f3a", cherry: "#dc1c3e", orange: "#ff931c", strawberry: "#ee2f4b", grapes: "#9a4fe0", banana: "#ffd935", watermelon: "#ff5570", lemon: "#ffe03a", pineapple: "#f8b52c", pear: "#b9d93e", peach: "#ffa678", kiwi: "#8fcb42", blueberry: "#4f6ae0", plum: "#a5327a", mango: "#ffbf34" };

const PIECES = {
  poison: () => {
    const s = shape(["....s........", ".....s.......", "......s......", "..rrr.s.rrr..", ".rrrrrsrrrrr.", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", "rrrrrrrrrrrrr", ".rrrrrrrrrrr.", ".rrrrrrrrrrr.", "..rrrrrrrrr..", "...rrr.rrr..."], { r: "#8b8796", s: "#5d5449" });
    skull(s);
    return s;
  },
  key: (_: SnakeFruit, hue: string) => {
    const s = shape([".yyyy.........", "yyyyyy........", "yyHHyy........", "yHHHHyyyyyyyyy", "yHHHHyyyyyyyyy", "yyHHyy...yy.yy", "yyyyyy...yy.yy", ".yyyy.....y..y"], { y: "#ffcb3d", H: hue });
    s.points([[3, 7]], mix(hue, "#ffffff", 0.7));
    return s;
  },
  lock: (fruit: SnakeFruit, hue: string) => {
    const s = new Sheet(DOTS);
    const c = tones(hue);
    s.box(1, 1, 14, 14, "#3a2c40");
    s.add(FRUITS[fruit](), 0, -1);
    for (const x of [5, 10]) s.box(x, 2, 1, 12, "#e4deee");
    const frame = block(hue);
    for (let y = 0; y < DOTS; y += 1) for (let x = 0; x < DOTS; x += 1) if (Math.min(x, y, 15 - x, 15 - y) < 2 && frame.has(x, y)) s.dots[y * DOTS + x] = frame.dots[y * DOTS + x];
    // The padlock hangs over the lower edge.
    s.box(6, 9, 4, 2, INK);
    s.box(6, 9, 4, 1, "#f0ecf5");
    s.points([[6, 10], [9, 10]], "#f0ecf5");
    s.box(4, 11, 8, 5, INK);
    s.box(5, 12, 6, 3, c.base);
    s.box(5, 12, 6, 1, c.light);
    s.box(7, 13, 2, 1, INK);
    return s;
  },
  crate: (fruit: SnakeFruit, hue: string) => {
    const s = block("#cf9152");
    const c = tones("#cf9152");
    for (const y of [5, 10]) s.box(1, y, 14, 1, c.line);
    s.points([[3, 3], [4, 3], [8, 2], [9, 2], [12, 3], [3, 13], [7, 13], [8, 13], [12, 12]], c.dark);
    s.box(1, 6, 14, 4, hue);
    s.box(1, 6, 14, 1, mix(hue, "#ffffff", 0.4));
    s.points([[2, 2], [13, 2], [2, 13], [13, 13]], INK);
    s.box(4, 3, 8, 10, INK);
    s.box(3, 4, 10, 8, INK);
    s.box(4, 4, 8, 8, CREAM);
    const f = tones(LABELS[fruit] ?? "#ea2f3a");
    s.box(5, 7, 6, 3, f.base);
    s.box(6, 6, 4, 5, f.base);
    s.points([[6, 7], [7, 6]], f.shine);
    s.points([[10, 9], [9, 10], [8, 10]], f.dark);
    s.points([[8, 5], [9, 4]], "#2f8a3a");
    return s;
  },
  stone: (_: SnakeFruit, hue: string) => {
    const kind = Number(hue);
    const rows = [
      ["....aaaaaa....", "..aaaaaaaaaa..", ".aaaaaaaaaaaa.", ".aaaaaaaaaaaa.", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", ".aaaaaaaaaaaaa", ".aaaaaaaaaaaa.", "..aaaaaaaaaa..", "....aaaaaaa..."],
      ["......aaaa....", "...aaaaaaaaa..", "..aaaaaaaaaaa.", ".aaaaaaaaaaaa.", ".aaaaaaaaaaaaa", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", ".aaaaaaaaaaaa.", "..aaaaaaaaaa.."],
      ["...aaaaaaa....", ".aaaaaaaaaaa..", "aaaaaaaaaaaaa.", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", "aaaaaaaaaaaaaa", ".aaaaaaaaaaaaa", ".aaaaaaaaaaaaa", ".aaaaaaaaaaaa.", "..aaaaaaaaaaa.", "....aaaaaaa..."],
    ][kind];
    const s = shape(rows, { a: "#9a94a6" });
    const c = tones("#9a94a6");
    // Chipped facets and a little moss.
    s.points([[[8, 6], [9, 7], [9, 8], [10, 9], [5, 10], [6, 11]], [[6, 7], [7, 8], [8, 8], [11, 6], [11, 7], [5, 11]], [[9, 5], [9, 6], [8, 7], [4, 8], [5, 9], [11, 10]]][kind] as [number, number][], c.dark);
    s.points([[[10, 8], [6, 10]], [[8, 9], [12, 7]], [[10, 6], [6, 9]]][kind] as [number, number][], c.light);
    s.points([[[11, 11], [12, 10], [12, 11], [10, 12]], [[3, 10], [4, 11], [3, 11], [5, 12]], [[11, 11], [12, 11], [13, 9], [12, 10]]][kind] as [number, number][], "#6f9a4a");
    return s;
  },
  brick: () => {
    const s = new Sheet(DOTS);
    const c = tones("#cf5636");
    s.box(0, 0, DOTS, DOTS, "#5b2318");
    s.box(1, 1, 14, 14, "#e9c9ae");
    // Four courses, every second one shifted by half a brick.
    for (const [y, row] of [[1, [[1, 7], [9, 6]]], [5, [[1, 3], [5, 7], [13, 2]]], [9, [[1, 7], [9, 6]]], [13, [[1, 3], [5, 7], [13, 2]]]] as [number, number[][]][])
      for (const [x, w] of row) {
        const h = y === 13 ? 2 : 3;
        s.box(x, y, w, h, (x + y) % 3 ? c.base : mix(c.base, "#8a2c1c", 0.3));
        s.box(x, y, w, 1, c.light);
        if (h > 2) s.box(x, y + 2, w, 1, c.dark);
      }
    return s;
  },
  statue: () => {
    const s = block("#a3ad9d");
    const c = tones("#a3ad9d");
    // Snake scales cut into the block.
    for (let y = 3; y < 13; y += 3)
      for (let x = 2; x < 14; x += 1) {
        const at = (x + (y % 2) * 2) % 4;
        s.set(x, y + (at === 1 || at === 2 ? 1 : 0), c.dark);
        if (at === 1) s.set(x, y, c.light);
      }
    s.points([[12, 2], [13, 2], [13, 3], [2, 13], [2, 12]], "#6f9a4a");
    return s;
  },
  crystal: (_: SnakeFruit, hue: string) => {
    const c = tones(hue);
    const s = new Sheet(DOTS);
    const half = [1, 2, 3, 4, 5, 6, 6, 6, 5, 5, 5, 4, 4, 4];
    half.forEach((n, y) => {
      for (let x = -n; x < n; x += 1) {
        const left = x < 0;
        s.set(8 + x, y + 1, y < 6 ? (left ? c.shine : c.light) : x < -2 ? c.light : left ? c.base : x < 3 ? mix(c.base, c.dark, 0.5) : c.dark);
      }
      if (y > 5) s.set(7, y + 1, c.shine);
    });
    s.outline(c.line);
    return s;
  },
  ghost: (_: SnakeFruit, hue: string) => {
    const s = new Sheet(DOTS);
    const half = [1, 2, 3, 4, 5, 6, 6, 6, 5, 5, 5, 4, 4, 4];
    half.forEach((n, y) => {
      if (y % 4 > 2) return;
      s.points([[8 - n, y + 1], [7 + n, y + 1]], hue);
    });
    s.points([[6, 14], [7, 14], [10, 14]], hue);
    return s;
  },
  mine: (_: SnakeFruit, lit: string) => {
    const s = shape(disc(10, "m"), { m: "#565064" });
    const spikes = [[8, 1], [8, 2], [7, 1], [7, 2], [7, 13], [8, 13], [7, 14], [8, 14], [1, 7], [2, 7], [1, 8], [2, 8], [13, 7], [14, 7], [13, 8], [14, 8], [3, 3], [12, 3], [3, 12], [12, 12]] as [number, number][];
    s.points(spikes, "#2a2534");
    s.points([[7, 1], [1, 7], [3, 3]], "#8d86a0");
    s.box(6, 5, 4, 4, INK);
    s.box(7, 6, 2, 2, lit === "on" ? "#ff4a3d" : "#7c2020");
    if (lit === "on") s.set(7, 6, "#ffd0b0");
    return s;
  },
  target: (_: SnakeFruit, hue: string) => {
    const s = new Sheet(DOTS);
    const c = tones(hue);
    // Corner brackets of a loading bay with a cross in the middle.
    for (const [x, y, dx, dy] of [[1, 1, 1, 1], [14, 1, -1, 1], [1, 14, 1, -1], [14, 14, -1, -1]])
      for (let k = 0; k < 5; k += 1) {
        s.points([[x + dx * k, y], [x, y + dy * k]], c.line);
        if (k < 4) s.points([[x + dx * (k + 1), y + dy], [x + dx, y + dy * (k + 1)]], c.base);
      }
    for (let k = 0; k < 6; k += 1) s.points([[5 + k, 5 + k], [10 - k, 5 + k], [6 + k, 5 + k], [9 - k, 5 + k]], c.line);
    for (let k = 0; k < 6; k += 1) s.points([[5 + k, 5 + k], [10 - k, 5 + k]], c.base);
    return s;
  },
  portal: (_: SnakeFruit, key: string) => {
    const [hue, step] = key.split("@");
    const s = new Sheet(DOTS);
    const c = tones(hue);
    for (let y = 0; y < DOTS; y += 1)
      for (let x = 0; x < DOTS; x += 1) {
        const [dx, dy] = [x - 7.5, y - 7.5];
        const r = Math.hypot(dx, dy);
        if (r > 8) continue;
        if (r > 7.1) s.set(x, y, c.line);
        else if (r > 5.6) s.set(x, y, dx + dy < -4 ? c.light : dx + dy > 5 ? c.dark : c.base);
        else if (r > 4.8) s.set(x, y, "#140b22");
        else {
          // Three arms winding into the middle, one eighth of a turn per picture.
          const arm = Math.cos((Math.atan2(dy, dx) - r * 0.62 - (Number(step) / 8) * ((Math.PI * 2) / 3)) * 3);
          s.set(x, y, r < 1.2 ? c.shine : arm > 0.45 ? c.base : arm > -0.1 ? mix(c.dark, "#140b22", 0.45) : "#1d1230");
        }
      }
    return s;
  },
};
export type PieceName = keyof typeof PIECES;

const cache = new Map<string, HTMLCanvasElement>();
export function cached(key: string, make: () => Sheet) {
  let made = cache.get(key);
  if (!made) {
    if (cache.size > 500) cache.clear();
    cache.set(key, (made = make().canvas()));
  }
  return made;
}

/** Puts a sprite down on whole dots; anything but full size (popping in, menus) is resized with hard edges. */
export function stampDots(ctx: Ctx, sprite: HTMLCanvasElement, x: number, y: number, k = 1) {
  const m = ctx.getTransform();
  ctx.imageSmoothingEnabled = false;
  if (m.a === 1 && Math.abs(k - 1) < 0.08) ctx.drawImage(sprite, Math.round(x - sprite.width / 2), Math.round(y - sprite.height / 2 - (k > 1.012 ? 1 : 0)));
  else if (k > 0) ctx.drawImage(sprite, x - (sprite.width * k) / 2, y - (sprite.height * k) / 2, sprite.width * k, sprite.height * k);
}

/** A fruit; `size` is the size the other styles draw it at (0.9 of a cell). */
export function pixelFruit(ctx: Ctx, fruit: SnakeFruit, x: number, y: number, size: number) {
  stampDots(ctx, cached(fruit, FRUITS[fruit]), x, y, size / (DOTS * 0.9));
}

export function pixelPiece(ctx: Ctx, name: PieceName, x: number, y: number, k: number, hue = "", fruit: SnakeFruit = "apple") {
  stampDots(ctx, cached(`${name}|${hue}|${name === "lock" || name === "crate" ? fruit : ""}`, () => PIECES[name](fruit, hue)), x, y, k);
}
