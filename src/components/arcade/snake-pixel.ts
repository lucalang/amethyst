import { mix, toRgb, withAlpha } from "./engine";
import { DOTS, Sheet, cached, pack, rnd, stampDots, tones } from "./snake-pixel-art";
import { SECOND, markAt, markFinder } from "./snake-marks";
import { ACROSS, dotSkin, headDot } from "./snake-skins";
import type { BodySpec, HeadSpec, SnakeTheme } from "./snake-look";

/**
 * Pixel art for Snake. The whole game is drawn on a small screen of 16 dots to a cell and enlarged with hard edges;
 * floor, body and head decide the color of every single dot, so nothing is ever a smooth picture made coarse.
 */

type Ctx = CanvasRenderingContext2D;

/** A small screen for the picture in dots, and the way it gets onto the real one. */
export function dotScreen() {
  const low = document.createElement("canvas");
  const ctx = low.getContext("2d")!;
  let middle: HTMLCanvasElement | null = null;
  return {
    ctx,
    resize(w: number, h: number) {
      if (low.width === w && low.height === h) return;
      low.width = w;
      low.height = h;
    },
    /** Enlarges onto `screen`, given in its real pixels. */
    show(screen: Ctx, x: number, y: number, w: number, h: number) {
      screen.setTransform(1, 0, 0, 1, 0, 0);
      const k = w / low.width;
      let source: HTMLCanvasElement = low;
      // Two or three real pixels per dot would come out visibly uneven: go to a whole number first, then blend down.
      // Bigger pictures mean a dense screen, where that shows no more and would only cost time.
      const whole = Math.ceil(k - 0.01);
      if (k < 3.2 && w < 900 && whole > 1 && whole - k > 0.02) {
        middle ??= document.createElement("canvas");
        if (middle.width !== low.width * whole || middle.height !== low.height * whole) {
          middle.width = low.width * whole;
          middle.height = low.height * whole;
        }
        const m = middle.getContext("2d")!;
        m.imageSmoothingEnabled = false;
        m.globalCompositeOperation = "copy";
        m.drawImage(low, 0, 0, middle.width, middle.height);
        source = middle;
      }
      screen.imageSmoothingEnabled = source !== low;
      screen.drawImage(source, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      screen.imageSmoothingEnabled = true;
    },
  };
}

// ---------------------------------------------------------------------------
// Smooth drawings (effects, rings) turned into dots
// ---------------------------------------------------------------------------

let scratch: Ctx | null = null;
let area = 0;

/** Starts a drawing that `endCrisp` puts down in hard dots; it may cover `half` dots to each side of (x, y). */
export function beginCrisp(x: number, y: number, half: number) {
  if (!scratch) {
    const canvas = document.createElement("canvas");
    scratch = canvas.getContext("2d", { willReadFrequently: true })!;
  }
  const n = Math.ceil(half) * 2;
  area = n;
  if (scratch.canvas.width < n) scratch.canvas.width = scratch.canvas.height = n;
  scratch.setTransform(1, 0, 0, 1, 0, 0);
  scratch.clearRect(0, 0, n, n);
  scratch.globalAlpha = 1;
  scratch.setTransform(1, 0, 0, 1, n / 2 - Math.round(x), n / 2 - Math.round(y));
  return scratch;
}

/** Every dot is either on or off; things fading out dissolve in a checker of dots. */
export function endCrisp(ctx: Ctx, x: number, y: number) {
  const n = area;
  const image = scratch!.getImageData(0, 0, n, n);
  const { data } = image;
  for (let i = 3, p = 0; i < data.length; i += 4, p += 1) {
    const a = data[i];
    if (a) data[i] = a > 150 || (a > 80 && ((p % n) + Math.floor(p / n)) % 2 === 0) || (a > 35 && p % 2 === 0 && Math.floor(p / n) % 2 === 0) ? 255 : 0;
  }
  scratch!.putImageData(image, 0, 0);
  ctx.drawImage(scratch!.canvas, 0, 0, n, n, Math.round(x) - n / 2, Math.round(y) - n / 2, n, n);
}

/** A landmine's danger zone, three cells wide: dashed border and hazard stripes of loose dots. */
export function pixelDanger(ctx: Ctx, x: number, y: number, hot: boolean) {
  const sprite = cached(`danger|${hot}`, () => {
    const s = new Sheet(DOTS * 3);
    const n = s.w;
    for (let j = 1; j < n - 1; j += 1)
      for (let i = 1; i < n - 1; i += 1) {
        const [ex, ey] = [Math.min(i, n - 1 - i), Math.min(j, n - 1 - j)];
        if (ex + ey < 5) continue;
        const rim = Math.min(ex, ey);
        if (rim < 3 || ex + ey < 7) {
          if ((ey < ex ? i : j) % 9 < 6) s.set(i, j, rim === 1 ? "#7a1f14" : hot ? "#ff6a4a" : "#e03a1e");
        } else if ((i + j) % 10 < 4 && (i + j) % 2 === 0 && (hot || i % 2 === 0)) s.set(i, j, hot ? "#ff5a34" : "#f08a2a");
      }
    return s;
  });
  ctx.drawImage(sprite, Math.round(x), Math.round(y));
}

// ---------------------------------------------------------------------------
// Lettering
// ---------------------------------------------------------------------------

/** Capitals five dots wide and seven high, one column per pair of digits. */
const GLYPHS: Record<string, string> = Object.fromEntries(
  "A7E1111117E B7F49494936 C3E41414122 D7F4141221C E7F49494941 F7F09090901 G3E4149497A H7F0808087F I00417F4100 J2040413F01 K7F08142241 L7F40404040 M7F020C027F N7F0408107F O3E4141413E P7F09090906 Q3E4151215E R7F09192946 S4649494931 T01017F0101 U3F4040403F V1F2040201F W3F4038403F X6314081463 Y0708700807 Z6151494543 03E5149453E 100427F4000 24261514946 32141454B31 41814127F10 52745454539 63C4A494930 70171090503 83649494936 9064949291E !00005F0000 .0060600000 +08083E0808"
    .split(" ")
    .map((entry) => [entry[0], entry.slice(1)]),
);

function lettering(text: string, color: string) {
  const s = new Sheet(text.length * 6 + 1, 9);
  const low = mix(color, "#5a1a4a", 0.28);
  [...text.toUpperCase()].forEach((letter, i) => {
    const columns = GLYPHS[letter];
    if (!columns) return;
    for (let x = 0; x < 5; x += 1) {
      const bits = parseInt(columns.slice(x * 2, x * 2 + 2), 16);
      for (let y = 0; y < 7; y += 1) if ((bits >> y) & 1) s.set(1 + i * 6 + x, 1 + y, y > 4 ? low : color);
    }
  });
  s.outline("#1d1026");
  return s;
}

/** Words and numbers in the game's own pixel letters, kept inside the picture. */
export function pixelText(ctx: Ctx, text: string, x: number, y: number, px: number, color: string) {
  const sprite = cached(`text|${text}|${color}`, () => lettering(text, color));
  const k = Math.max(1, Math.round(px / 11));
  const half = (sprite.width * k) / 2;
  const at = ctx.canvas.width > half * 2 ? Math.min(ctx.canvas.width - half - 2, Math.max(half + 2, x)) : x;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, Math.round(at - half), Math.round(y - (sprite.height * k) / 2), sprite.width * k, sprite.height * k);
}

// ---------------------------------------------------------------------------
// Floor
// ---------------------------------------------------------------------------

const TUFT = ["a...b", "ba.ab", ".aba.", "..b.."];
const DAISY = [".w.", "wyw", ".w."];
const BIG_DAISY = [".ww..", "wwyww", ".yyy.", "wwyww", "..ww."];
const FLAKE = ["..w..", "w.w.w", ".www.", "w.w.w", "..w.."];
const RIPPLE = [".www....", "w...w..w", ".....ww."];
const STAR = ["..s..", "..s..", "sswss", "..s..", "..s.."];
const CRACK = [
  ["r...........r.", "or.........ro.", "royr......royr", ".royrr...royr.", "..rooyrrrooyr.", "...rrooyyoorr.", ".....rroyrr...", "......royr....", ".......ror....", ".......royr...", "........ror...", ".........r...."],
  [".....r........", "....ror.......", "....royr......", ".....royrr....", "rr..rooyoorr..", "roorroyrrooyrr", ".rooyyorr.rroo", "..rrorr.....rr", "...ror........", "..royr........", "...rr........."],
];
const STONE = ["...ggg...", "..glllg..", ".glllllm.", "gllllmmMg", "gllmmMMMg", ".ggMMMgg.", "...ggg..."];
const TOADSTOOL = ["..rrrr..", ".rwrrrr.", "rrrrrwrR", "rwrrrrRR", ".RcccRR.", "..cccd..", "..cccd..", "...cd..."];
const MOSS = [".mm.", "mmmm", ".nm."];
const LEAF = ["..a....", ".aa.a..", "aaaaa..", ".aabaaa", "..aabaa", "..a.bb.", "......b"];
const STITCH = ["w.w", ".w.", "w.w"];

/** Tiny pictures strewn over the floor, at the same rate per cell as in the other styles. */
function strew(s: Sheet, cols: number, rows: number, chance: number, salt: number, art: (cell: number) => [string[], Record<string, string>]) {
  for (let c = 0; c < cols * rows; c += 1) {
    if (rnd(c + cols * 31 + salt) > chance) continue;
    const [rowsOf, colors] = art(c);
    const [w, h] = [rowsOf[0].length, rowsOf.length];
    const x = (c % cols) * DOTS + 1 + Math.floor(rnd(c + 7) * (DOTS - w - 1));
    const y = Math.floor(c / cols) * DOTS + 1 + Math.floor(rnd(c * 7 + 3) * (DOTS - h - 1));
    const flip = rnd(c * 13 + 5) > 0.5;
    rowsOf.forEach((row, j) => [...row].forEach((key, i) => key !== "." && s.set(x + (flip ? w - 1 - i : i), y + j, colors[key])));
  }
}

function floor(theme: SnakeTheme, cols: number, rows: number, tint: (c: string) => string) {
  const g = theme.ground;
  const s = new Sheet(cols * DOTS, rows * DOTS);
  const decor = tint(g.decor);
  const pair = [tint(g.board), tint(g.check)].map((base) => ({
    base,
    light: mix(base, "#fff8dc", 0.34),
    pale: mix(base, "#ffffff", 0.08),
    dark: mix(base, "#4a2a5a", 0.13),
    deep: mix(base, "#3a1f4a", 0.26),
    groove: mix(decor, base, 0.35),
  }));
  const deep = mix(decor, "#3a1f3a", 0.35);
  const stones: [number, number][] = [];
  if (g.kind === "raked") for (let c = 0; c < cols * rows; c += 1) if (rnd(c + cols * 31) <= 0.05) stones.push([((c % cols) + 0.3 + rnd(c) * 0.4) * DOTS, (Math.floor(c / cols) + 0.3 + rnd(c * 7) * 0.4) * DOTS]);
  // The raked rings round each stone: which of the four strokes a dot lies on.
  const rings = new Map<number, number>();
  const gaps = new Map<number, number>();
  for (const [sx, sy] of stones)
    for (let y = Math.max(0, Math.floor(sy - 14)); y < Math.min(s.h, sy + 14); y += 1)
      for (let x = Math.max(0, Math.floor(sx - 14)); x < Math.min(s.w, sx + 14); x += 1) {
        const near = Math.hypot(x - sx, y - sy);
        const at = y * s.w + x;
        if (near >= 14 || near >= (gaps.get(at) ?? 99)) continue;
        gaps.set(at, near);
        rings.set(at, Math.floor(near) % 4);
      }

  for (let y = 0; y < s.h; y += 1)
    for (let x = 0; x < s.w; x += 1) {
      const [cx, cy, lx, ly] = [x >> 4, y >> 4, x & 15, y & 15];
      const c = pair[(cx + cy) % 2 ? 1 : 0];
      const other = pair[(cx + cy) % 2 ? 0 : 1];
      const v = rnd(x * 7919 + y * 104729);
      // Clumps two dots wide and three high carry the blades of grass and the grain of sand.
      const clump = rnd((x >> 1) * 3571 + Math.floor((y + ((x >> 1) % 3)) / 3) * 9173);
      let color = c.base;
      switch (g.kind) {
        case "tufts":
          if (lx === 0 || ly === 0) color = c.light;
          else if (lx === 15 || ly === 15) color = c.dark;
          else if (v < 0.018) color = c.dark;
          else if (v > 0.985) color = c.light;
          break;
        case "daisies":
        case "toadstools":
        case "leaves":
          // Turf: short upright blades, a light tip over a dark foot, with ragged seams between the squares.
          if ((lx === 0 && clump > 0.5) || (ly === 0 && clump < 0.5)) color = other.base;
          else if (clump < 0.09 && x % 2 === 0) color = (y + ((x >> 1) % 3)) % 3 === 0 ? c.light : c.dark;
          else if (g.kind === "toadstools" && v < 0.02) color = c.deep;
          break;
        case "gingham": {
          // Woven cloth: a full square where two stripes cross, every second thread where only one runs.
          const over = (cx % 2 ? 0 : 1) + (cy % 2 ? 0 : 1);
          const [white, blue] = pair;
          color = over === 2 ? blue.base : over === 1 && (x + y) % 2 ? blue.base : white.base;
          if (over === 2 && (x + y) % 4 === 0) color = blue.dark;
          if (over === 0 && x % 4 === 0 && y % 4 === 0) color = white.dark;
          break;
        }
        case "flakes": {
          // Soft drifts: a lit crest with a broken shadow under it.
          const wave = Math.round(Math.sin((x + cy * 23) / 17) * 2 + Math.sin(x / 7.3 + cy) + 8);
          if (ly === wave && (x + cy * 9) % 48 < 30) color = "#ffffff";
          else if (ly === wave + 1 && (x + cy * 9) % 48 < 30) color = c.dark;
          else if (ly === wave + 2 && (x + cy * 9) % 48 < 28 && x % 2) color = c.dark;
          break;
        }
        case "ripples": {
          const wave = (n: number) => Math.round(Math.sin((x + n * 13) / 5.2) * 1.5);
          const line = (y + wave(y >> 3)) & 7;
          if (line === 0 && (x + (y >> 3) * 11) % 29 < 11) color = c.light;
          else if (line === 1 && (x + (y >> 3) * 11) % 29 < 9) color = c.dark;
          break;
        }
        case "sprinkles":
          // Piped frosting: scalloped edges with a shine along the top of every square.
          if (ly === 0 || (ly === 1 && lx % 8 > 5)) color = c.light;
          else if (ly === 15 || (ly === 14 && lx % 8 < 2)) color = c.dark;
          break;
        case "stars": {
          const dune = Math.round(Math.sin((x + cy * 37) / 21) * 3 + 8);
          if (ly === dune) color = c.light;
          else if (ly > dune && ly < dune + 3 && (x + y) % 2) color = c.dark;
          break;
        }
        case "cracks": {
          // Hewn basalt: bevelled slabs with chipped corners.
          const chip = Math.min(lx, 15 - lx) + Math.min(ly, 15 - ly);
          if (lx === 15 || ly === 15 || chip < 1) color = c.deep;
          else if (lx === 0 || ly === 0) color = c.light;
          else if (clump < 0.08) color = c.dark;
          else if (clump > 0.96) color = c.pale;
          break;
        }
        case "raked": {
          const line = rings.get(y * s.w + x) ?? (y + Math.round(Math.sin(x / 9) * 1.2)) & 3;
          color = line === 0 ? c.groove : line === 1 ? c.light : c.base;
          break;
        }
      }
      s.dots[y * s.w + x] = pack(color);
    }

  switch (g.kind) {
    case "tufts":
      strew(s, cols, rows, 0.12, 0, () => [TUFT, { a: decor, b: deep }]);
      strew(s, cols, rows, 0.05, 5, () => [["pp", "qq"], { p: pair[0].light, q: deep }]);
      break;
    case "daisies":
      strew(s, cols, rows, 0.12, 0, (c) => [c % 3 ? BIG_DAISY : DAISY, { w: "#ffffff", y: "#ffc93a" }]);
      strew(s, cols, rows, 0.1, 9, () => [["p", "q"], { p: "#ffd94a", q: pair[0].deep }]);
      break;
    case "gingham":
      strew(s, cols, rows, 0.08, 0, () => [STITCH, { w: "#ffffff" }]);
      break;
    case "flakes":
      strew(s, cols, rows, 0.13, 0, () => [FLAKE, { w: decor }]);
      break;
    case "ripples":
      strew(s, cols, rows, 0.14, 0, () => [RIPPLE, { w: "#eafffb" }]);
      break;
    case "sprinkles":
      strew(s, cols, rows, 0.42, 0, (c) => {
        const hue = ["#ff4f98", "#ffcf2e", "#3fbff5", "#5fd267", "#ffffff", "#a878ff"][Math.floor(rnd(c * 13) * 6)];
        return [[["aaa", "bbb"], ["a.", "ab", "ab", ".b"], ["aa..", ".aab", "..bb"]][c % 3], { a: hue, b: mix(hue, "#7a1a5a", 0.3) }];
      });
      break;
    case "stars":
      strew(s, cols, rows, 0.09, 0, () => [STAR, { s: decor, w: "#ffffff" }]);
      strew(s, cols, rows, 0.2, 3, () => [["s"], { s: decor }]);
      break;
    case "cracks":
      strew(s, cols, rows, 0.12, 0, (c) => [CRACK[c % 2], { r: "#7a2a16", o: "#f0601e", y: "#ffcf5a" }]);
      break;
    case "raked":
      for (const [sx, sy] of stones) STONE.forEach((row, j) => [...row].forEach((key, i) => key !== "." && s.set(Math.round(sx) - 4 + i, Math.round(sy) - 3 + j, { g: "#4c4a4e", l: "#a19d98", m: "#7d7a78", M: "#6f9a4a" }[key]!)));
      break;
    case "toadstools":
      strew(s, cols, rows, 0.26, 4, () => [MOSS, { m: "#41702a", n: "#2f5520" }]);
      strew(s, cols, rows, 0.08, 0, () => [TOADSTOOL, { r: "#e23a2c", R: "#a8221f", w: "#ffffff", c: "#f7ecd0", d: "#cdb98e" }]);
      break;
    case "leaves":
      strew(s, cols, rows, 0.16, 0, (c) => {
        const hue = ["#cf4a1e", "#ea8a28", "#e6bd3c", "#a83a1c"][Math.floor(rnd(c * 5) * 4)];
        return [LEAF, { a: hue, b: mix(hue, "#4a1c0c", 0.5) }];
      });
      break;
  }

  // The frame's shadow along the top and left, and corners cut in steps.
  const shade = (x: number, y: number) => {
    const i = y * s.w + x;
    const dot = s.dots[i];
    s.dots[i] = pack(mix(`rgb(${dot & 255} ${(dot >> 8) & 255} ${(dot >> 16) & 255})`, "#2a1230", 0.24));
  };
  for (let y = 0; y < s.h; y += 1) for (let x = 0; x < s.w; x += 1) if (x < 4 || y < 5 || (x === 4 && y % 2) || (y === 5 && x % 2)) shade(x, y);
  for (let y = 0; y < 8; y += 1)
    for (let x = 0; x < 8; x += 1)
      if (Math.hypot(7.5 - x, 7.5 - y) > 8.3) for (const [i, j] of [[x, y], [s.w - 1 - x, y], [x, s.h - 1 - y], [s.w - 1 - x, s.h - 1 - y]]) s.dots[j * s.w + i] = 0;
  return s;
}

// The floor only changes with the look and the board, while walls are added on top of it all the time.
const floors = new Map<string, HTMLCanvasElement>();
export function pixelGround(b: Ctx, theme: SnakeTheme, ox: number, oy: number, cols: number, rows: number, tint: (c: string) => string, painting: () => HTMLCanvasElement) {
  const key = [theme.key, cols, rows, tint(theme.ground.board)].join("|");
  let made = floors.get(key);
  if (!made) {
    if (floors.size > 3) floors.delete(floors.keys().next().value!);
    made = painting();
    // The courtyard stays as painted; other maps have a floor set dot by dot inside their frame.
    if (theme.ground.kind !== "tufts") made.getContext("2d")!.drawImage(floor(theme, cols, rows, tint).canvas(), DOTS, DOTS);
    floors.set(key, made);
  }
  b.drawImage(made, ox - DOTS, oy - DOTS);
}

/** The frame: two dots of color with a lit and a shaded side, in dashes where the edges wrap. */
export function pixelRim(ctx: Ctx, x: number, y: number, w: number, h: number, wrap: boolean, color: string) {
  const sprite = cached(`rim|${w}|${h}|${wrap}|${color}`, () => {
    const s = new Sheet(w, h);
    const c = tones(color);
    for (let j = 0; j < h; j += 1)
      for (let i = 0; i < w; i += 1) {
        const [ex, ey] = [Math.min(i, w - 1 - i), Math.min(j, h - 1 - j)];
        if (ex > 9 && ey > 9) continue;
        const d = ex < 8 && ey < 8 ? 8 - Math.hypot(7.5 - ex, 7.5 - ey) : Math.min(ex, ey) + 0.5;
        if (d < 0 || d > 2.95) continue;
        if (wrap && (ey < ex ? i : j) % 16 > 9) continue;
        const lit = (i < 8 || j < 8) && !(i > w - 8 || j > h - 8);
        s.set(i, j, d > 1.95 ? c.line : lit === d < 0.95 ? c.light : lit ? c.base : c.dark);
      }
    return s;
  });
  ctx.drawImage(sprite, x, y);
}

// ---------------------------------------------------------------------------
// Snake
// ---------------------------------------------------------------------------

type Field = { w: number; h: number; image: ImageData; out: Uint32Array; near: Float32Array; along: Float32Array; side: Float32Array; light: Float32Array; ctx: Ctx };
let field: Field | null = null;
function fieldFor(w: number, h: number) {
  if (field?.w === w && field.h === h) return field;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const image = new ImageData(w, h);
  const n = w * h;
  field = { w, h, image, out: new Uint32Array(image.data.buffer), near: new Float32Array(n).fill(1e9), along: new Float32Array(n), side: new Float32Array(n), light: new Float32Array(n), ctx: canvas.getContext("2d")! };
  return field;
}

const SHADOW = (Math.round(255 * 0.24) << 24) >>> 0;
/** Half the body in dots, without its outline. */
const BODY = 6;

/** A skin's color in shade, plain or lit: shadows lean to violet, light to yellow. */
const litDot = (rgb: number[], level: number) => {
  const color = `rgb(${Math.round(rgb[0])} ${Math.round(rgb[1])} ${Math.round(rgb[2])})`;
  if (level === 1) return color;
  const deep = Math.max(...rgb) < 110;
  return level ? mix(color, deep ? "#b9a8ff" : "#fff6cf", deep ? 0.16 : 0.34) : mix(color, deep ? "#08040f" : "#4a1552", 0.32);
};

/**
 * The body, dot by dot: how far a dot is from the middle line makes it outline or fill, which way it faces makes it
 * light or dark, and how far along it lies picks the pattern. Dots stay put on the floor while the snake moves on.
 */
export function pixelBody(ctx: Ctx, spec: BodySpec) {
  const { path, px, sections, neck, colors, ghost, theme, now, moving } = spec;
  const f = fieldFor(ctx.canvas.width, ctx.canvas.height);
  const { w, h, out, near, along, side, light } = f;
  const reach = BODY + 5;
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  const touched: number[] = [];
  for (const seg of path.segs)
    for (let i = 1; i < seg.pts.length; i += 1) {
      const [a, b] = [px(seg.pts[i - 1]), px(seg.pts[i])];
      const [ax, ay, bx, by] = [Math.round(a.x), Math.round(a.y), Math.round(b.x), Math.round(b.y)];
      const len = Math.hypot(bx - ax, by - ay);
      const [tx, ty] = len ? [(bx - ax) / len, (by - ay) / len] : [1, 0];
      const [from, span] = [seg.d[i - 1], seg.d[i] - seg.d[i - 1]];
      const [l, r] = [Math.max(0, Math.min(ax, bx) - reach), Math.min(w, Math.max(ax, bx) + reach)];
      const [t, u] = [Math.max(0, Math.min(ay, by) - reach), Math.min(h, Math.max(ay, by) + reach)];
      [x0, y0, x1, y1] = [Math.min(x0, l), Math.min(y0, t), Math.max(x1, r), Math.max(y1, u)];
      for (let y = t; y < u; y += 1)
        for (let x = l; x < r; x += 1) {
          const [dx, dy] = [x + 0.5 - ax, y + 0.5 - ay];
          const k = Math.min(len, Math.max(0, dx * tx + dy * ty));
          const [ox, oy] = [dx - tx * k, dy - ty * k];
          const d = ox * ox + oy * oy;
          const at = y * w + x;
          if (d >= near[at]) continue;
          if (near[at] === 1e9) touched.push(at);
          near[at] = d;
          along[at] = from + (len ? (k / len) * span : 0);
          // Seen in the direction of travel, like the drawn markings.
          side[at] = ox * ty - oy * tx;
          light[at] = -(ox * 0.5 + oy * 0.86);
        }
    }

  const { pattern } = theme.skin;
  const rich = pattern === "spots" || !colors.tones ? null : dotSkin(pattern, colors.tones, (rgb, level) => pack(litDot(rgb, level)));
  // What the body is like at each sixteenth of a cell: how thick, which part, which marking.
  const steps = Math.ceil(path.total * DOTS) + 2;
  const thick = new Float32Array(steps);
  const kind = new Uint8Array(steps);
  const find = markFinder(spec.marks);
  const ids = new Int32Array(steps);
  const ahead = new Float32Array(steps);
  let section = 0;
  for (let i = 0; i < steps; i += 1) {
    const d = i / DOTS;
    while (section < sections.length - 1 && d > sections[section].to) section += 1;
    const sec = sections[section];
    kind[i] = sec && d >= sec.from - 0.04 && d <= sec.to + 0.1 ? (sec.ghost ? 2 : 1) : 0;
    let r = d > neck ? BODY * (1 - 0.5 * ((d - neck) / (path.total - neck || 1))) : BODY;
    for (const s of spec.swallows) {
      const off = (d - s) * DOTS;
      if (Math.abs(off) < 9) r = Math.max(r, BODY + 1.9 * Math.cos((off / 18) * Math.PI));
    }
    thick[i] = r;
    const cell = find(d);
    if (cell && (rich || d > 0.45)) [ids[i], ahead[i]] = [cell.id, cell.u];
    else ids[i] = -1;
  }

  const rising = spec.marks.length > 1 && spec.marks[1].id > spec.marks[0].id;
  const wave = moving ? now / 620 : 0.6;
  const [veilA, veilB] = rich && pattern === "aurora" ? colors.tones!.slice(1, 3).map((c) => [0, 1, 2].map((level) => pack(litDot(toRgb(c), level)))) : [];
  const gone = colors.faded ?? 0;
  const second = SECOND[pattern];
  const palette = [colors, ghost].map((c, which) => {
    const pale = which === 1 && !spec.solidGhost;
    const body = tones(c.body);
    const mark = tones(c.mark);
    const extra = tones(second ? mix(second, c.body, which === 1 ? 0.6 : 0) : c.mark);
    const lit = (t: typeof body) => [t.dark, t.base, t.light].map(pack);
    return { pale, line: pack(mix(c.edge, "#1c0d2b", pale ? 0 : 0.3)), scale: pack(mix(c.body, c.edge, 0.16)), shine: pack(body.shine), tone: [lit(body), lit(mark), lit(extra)] };
  });

  const [clip0, clip1] = [Math.max(0, y0 - 1), Math.min(h, y1 + 3)];
  for (const at of touched) {
    const d = Math.sqrt(near[at]);
    const i = Math.min(steps - 1, Math.round(along[at] * DOTS));
    if (!kind[i]) continue;
    const r = thick[i];
    if (d > r + 1.05) continue;
    const c = palette[kind[i] - 1];
    const open = (i > 0 && !kind[i - 1]) || (i < steps - 1 && !kind[i + 1] && along[at] < path.total - 0.1);
    if (d > r || open) {
      if (!c.pale || i % 6 < 4) out[at] = c.line;
      continue;
    }
    const face = light[at] / r;
    const level = face > 0.4 ? 2 : face < -0.5 ? 0 : 1;
    const across = side[at];
    if (rich) {
      // The skin lies ready in dots; what fades (ghosts, a dead snake) lets the plain color through in a checker.
      const s = ids[i] + (rising ? -ahead[i] : ahead[i]) + 0.5;
      const col = ((Math.floor(s * DOTS) % rich.columns) + rich.columns) % rich.columns;
      const row = Math.max(0, Math.min(ACROSS - 1, Math.round((across / r) * BODY) + (ACROSS - 1) / 2));
      let color = rich.dots[(col * ACROSS + row) * 3 + level];
      if (veilA) {
        const q = across / r;
        const off = Math.sin(s * 0.85 + wave) * 0.45;
        const lift = Math.sin(s * 1.9 - wave * 0.7) * 0.16;
        if (Math.abs(q - off - lift - 0.12) < 0.15) color = veilA[level];
        else if (Math.abs(q + off * 0.8 - lift + 0.2) < 0.12) color = veilB[level];
      } else if (pattern === "stars" && level && (col * 7 + row * 13) % 97 === Math.floor(moving ? now / 240 : 3) % 97) color = c.shine;
      if ((kind[i] === 2 || gone > 0) && (at + Math.floor(at / w)) % 2) color = c.tone[0][level];
      out[at] = color;
      continue;
    }
    const mark = ids[i] < 0 ? 0 : markAt(theme.skin.pattern, ahead[i], across / DOTS, ids[i], 1 / DOTS, now, moving);
    let color = c.tone[mark][level];
    if (!mark && kind[i] === 1) {
      const step = Math.floor((ahead[i] + 0.5) * DOTS);
      // Rows of scales, and a glint on the lit side of every segment.
      if (level === 1 && ((step & 3) === 0 ? Math.round(across + 8) % 4 === 0 : (step & 3) === 2 && Math.round(across + 8) % 4 === 2)) color = c.scale;
      if (level === 2 && face < 0.78 && face > 0.55 && step > 3 && step < 8) color = c.shine;
    }
    out[at] = color;
  }
  // A flat shadow one dot right and two down, only where no snake lies.
  for (const at of touched) {
    if (!out[at] || out[at] === SHADOW) continue;
    const below = at + 1 + w * 2;
    if (below < out.length && (at % w) + 1 < w && !out[below]) out[below] = SHADOW;
  }
  const [wide, tall] = [Math.min(w, x1 + 2) - x0, clip1 - clip0];
  if (wide > 0 && tall > 0) {
    f.ctx.putImageData(f.image, 0, 0, x0, clip0, wide, tall);
    ctx.drawImage(f.ctx.canvas, x0, clip0, wide, tall, x0, clip0, wide, tall);
  }
  for (const at of touched) near[at] = 1e9;
  for (let y = clip0; y < clip1; y += 1) out.fill(0, y * w + x0, y * w + x0 + wide);

  // Cheese holes: a dotted ring marks each safe gap.
  for (const d of spec.gaps) {
    const seg = path.segs.find((s) => d <= s.d[s.d.length - 1] + 1e-6) ?? path.segs[path.segs.length - 1];
    let i = 1;
    while (i < seg.d.length - 1 && seg.d[i] < d) i += 1;
    const k = (d - seg.d[i - 1]) / (seg.d[i] - seg.d[i - 1] || 1);
    const [a, b] = [seg.pts[i - 1], seg.pts[i] ?? seg.pts[i - 1]];
    const p = px({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    stampDots(ctx, cached(`gap|${colors.edge}`, () => {
      const s = new Sheet(10);
      for (let y = 0; y < 10; y += 1) for (let x = 0; x < 10; x += 1) if (Math.abs(Math.hypot(x - 4.5, y - 4.5) - 4.2) < 0.6 && (x + y) % 3) s.set(x, y, colors.edge);
      return s;
    }), p.x, p.y);
  }
}

const TURNS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

function headSheet(turn: number, h: HeadSpec, spin: number, biting: boolean) {
  const s = new Sheet(32);
  const [fx, fy] = TURNS[turn];
  const c = tones(h.colors.body);
  const line = mix(h.colors.edge, "#1c0d2b", 0.3);
  const { pattern } = h.theme.skin;
  const skin = pattern === "spots" || (h.colors.faded ?? 0) > 0.45 ? undefined : h.colors.tones;
  // From "ahead, aside" to the picture; both run on half dots.
  const at = (f: number, a: number): [number, number] => [Math.floor(16 + fx * f - fy * a), Math.floor(16 + fy * f + fx * a)];
  const put = (list: [number, number][], color: string) => list.forEach(([f, a]) => s.set(...at(f, a), color));
  const inside = (f: number, a: number) => (Math.abs(f - 1) / 7.6) ** 2.6 + (Math.abs(a) / 6.6) ** 2.6 < 1;
  for (let f = -9.5; f < 12; f += 1)
    for (let a = -8.5; a < 9; a += 1) {
      if (!inside(f, a)) {
        if (inside(f - 1, a) || inside(f + 1, a) || inside(f, a - 1) || inside(f, a + 1)) put([[f, a]], line);
        continue;
      }
      const [x, y] = [fx * (f - 1) - fy * a, fy * (f - 1) + fx * a];
      const face = -(x * 0.5 + y * 0.86) / 7;
      const level = face > 0.45 ? 2 : face < -0.5 ? 0 : 1;
      if (skin) put([[f, a]], litDot(toRgb(headDot(pattern as never, skin, (f - 1) / 7.6, a / 6.6)), level));
      else put([[f, a]], [c.dark, c.base, c.light][level]);
    }
  // Mouth, then a forked tongue.
  if (h.hungry || h.dead) {
    for (let f = 5.5; f < 9; f += 1) for (let a = -2.5; a < 3; a += 1) if (Math.abs(a) < f - 4.5 + 0.6) put([[f, a]], f < 6 ? "#7a1c38" : "#3a1020");
    put([[8.5, -3.5], [8.5, 3.5], [9.5, -2.5], [9.5, 2.5]], line);
  } else put([[7.5, -1.5], [7.5, 1.5]], line);
  if (h.dead || h.tongue) {
    put([[8.5, -0.5], [9.5, -0.5], [10.5, -0.5], [8.5, 0.5], [9.5, 0.5], [10.5, 0.5]], "#ff5d7a");
    put([[11.5, -1.5], [11.5, 1.5], [12.5, -1.5], [12.5, 1.5]], "#ff5d7a");
  }
  for (const side of [-1, 1]) {
    const eye = (f: number, a: number): [number, number] => [f, side * a];
    put([eye(0.5, 5.5), eye(-0.5, 5.5)], mix(h.colors.body, "#ff6f95", 0.55));
    const ink = "#241626";
    if (h.dead) {
      put([eye(1.5, 1.5), eye(2.5, 2.5), eye(3.5, 3.5), eye(1.5, 3.5), eye(3.5, 1.5)], ink);
      continue;
    }
    if (h.happy || biting) {
      put([eye(1.5, 1.5), eye(2.5, 1.5), eye(3.5, 2.5), eye(3.5, 3.5), eye(2.5, 4.5), eye(1.5, 4.5)], ink);
      continue;
    }
    if (h.blinking) {
      put([eye(2.5, 1.5), eye(2.5, 2.5), eye(2.5, 3.5), eye(2.5, 4.5)], ink);
      continue;
    }
    for (let f = 0.5; f < 5; f += 1) for (let a = 0.5; a < 6; a += 1) {
      const rim = a === 0.5 || a === 5.5 || f === 0.5;
      if ((rim && (f === 4.5 || a === 0.5)) || (f === 0.5 && a === 5.5)) continue;
      put([eye(f, a)], rim ? line : "#ffffff");
    }
    if (h.dizzy) put(([[[1.5, 1.5], [1.5, 2.5], [2.5, 3.5], [3.5, 2.5]], [[1.5, 4.5], [2.5, 4.5], [3.5, 3.5], [2.5, 2.5]]][spin] as [number, number][]).map(([f, a]) => eye(f, a)), ink);
    else {
      put([eye(3.5, 2.5), eye(3.5, 3.5), eye(4.5, 2.5), eye(4.5, 3.5), eye(2.5, 2.5), eye(2.5, 3.5)], ink);
      put([[2.5, side > 0 ? 2.5 : -3.5]], "#ffffff");
    }
    if (h.worried) put([eye(0.5, 6.5), eye(1.5, 6.5), eye(2.5, 5.5), eye(3.5, 5.5), eye(4.5, 4.5)], ink);
  }
  return s;
}

/** The head turns in quarter steps, like a game sprite. */
export function pixelHead(ctx: Ctx, h: HeadSpec) {
  const turn = ((Math.round(h.angle / (Math.PI / 2)) % 4) + 4) % 4;
  const spin = h.dizzy && h.moving ? Math.floor(h.now / 160) % 2 : 0;
  const biting = h.eat > 0.3;
  const key = ["head", turn, h.colors.body, h.colors.edge, h.theme.skin.pattern, h.dead, h.hungry, h.happy, h.blinking, h.tongue, h.dizzy, h.worried, spin, biting].join("|");
  // While a dead snake greys out its colors change every frame; those pictures are not worth keeping.
  const sprite = h.dead ? headSheet(turn, h, spin, biting).canvas() : cached(key, () => headSheet(turn, h, spin, biting));
  ctx.drawImage(sprite, Math.round(h.x) - 16, Math.round(h.y) - 16);
}

/** Light mode's darkness in dots: rings of light that break up into the dark. */
export function pixelLight(lc: Ctx, heads: { x: number; y: number }[]) {
  const pool = cached("light", () => {
    const s = new Sheet(116);
    for (let y = 0; y < 116; y += 1)
      for (let x = 0; x < 116; x += 1) {
        const r = Math.hypot(x - 57.5, y - 57.5);
        if (r < 34 || (r < 46 && (x + y) % 2 === 0) || (r < 57 && x % 2 === 0 && y % 2 === 0)) s.set(x, y, "#000000");
      }
    return s;
  });
  for (const head of heads) lc.drawImage(pool, Math.round(head.x) - 58, Math.round(head.y) - 58);
}

/** A soft ground shadow in dots. */
export function pixelShade(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = withAlpha("#3a1a30", 0.24);
  const [sx, sy] = [Math.round(x), Math.round(y)];
  ctx.fillRect(sx - 5, sy + 5, 10, 1);
  ctx.fillRect(sx - 6, sy + 6, 13, 1);
  ctx.fillRect(sx - 4, sy + 7, 9, 1);
}
