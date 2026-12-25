import { mix } from "./engine";
import { aroundCircles, box, mod, ring, rnd, type Ctx, type Points } from "./stacker-pens";

/**
 * Tower Stacker's sceneries taken apart for the art styles: a sky and a list of things in it, each with its place at
 * this moment. A style paints every thing once, in its own technique, and the frame only puts the pictures down.
 * Subjects, places, sizes and colors are those of the normal scenery in stacker-look.ts.
 */

/** What a style offers for painting a thing. */
export type Kit = {
  g: Ctx;
  /** A solid thing with the technique's own light, shade and edge; `soft` ones get a quieter edge. */
  piece: (color: string, outlines: Points[], soft?: boolean) => void;
  /** Plain color on top of a thing. */
  flat: (color: string, outlines: Points[]) => void;
  line: (color: string, width: number, pts: Points) => void;
};

export type Kind = "cloud" | "disc" | "crescent" | "ridge" | "sea" | "dash" | "skyline" | "ribbon" | "planet" | "savanna" | "bird" | "lolly" | "star" | "drop";
export type Part = {
  kind: Kind;
  /** Where its origin goes on the screen. */
  x: number;
  y: number;
  /** The area it covers around the origin. */
  area: [number, number, number, number];
  color: string;
  /** Size, width of the field, seed or phase, as the kind needs them. */
  s: number;
  w: number;
  seed: number;
  alpha: number;
};

export type SkyView = { cw: number; ch: number; camera: number; now: number; animate: boolean; scenery: string };
export type Stops = [number, string][];

/** Sky colors from top to bottom, at the ground and high up. */
export const SKIES: Record<string, { low: Stops; high?: Stops }> = {
  default: { low: [[0, mix("#1b2647", "#ff5e7e", 0.08)], [0.6, "#1b2647"], [1, "#293759"]], high: [[0, mix("#1b2647", "#ff5e7e", 0.22)], [0.6, "#1b2647"], [1, "#293759"]] },
  day: { low: [[0, "#3e8ff0"], [1, "#bfe6ff"]], high: [[0, "#1d4fa8"], [1, "#bfe6ff"]] },
  sunset: { low: [[0, "#2b1846"], [0.55, "#c4506a"], [1, "#feb47b"]] },
  "ocean-view": { low: [[0, "#c9e4ff"], [0.7, "#ffd6e0"], [1, "#ffe9d6"]], high: [[0, "#6a8fd8"], [0.7, "#ffd6e0"], [1, "#ffe9d6"]] },
  night: { low: [[0, "#070b24"], [1, "#1f2a5a"]] },
  city: { low: [[0, "#1a1240"], [0.6, "#3a2a6a"], [1, "#ff8a65"]] },
  aurora: { low: [[0, "#03121e"], [1, "#0b3a4a"]] },
  space: { low: [[0, "#02010a"], [0.4, "#060614"], [1, "#2b5fa9"]], high: [[0, "#02010a"], [1, "#0b0b24"]] },
  savanna: { low: [[0, "#f6a04a"], [0.7, "#ffcf7a"], [1, "#ffe6b0"]], high: [[0, "#6a2a4a"], [0.7, "#ffcf7a"], [1, "#ffe6b0"]] },
  "candy-clouds": { low: [[0, "#ffb3d9"], [1, "#ffe8f2"]], high: [[0, "#b48cff"], [1, "#ffe8f2"]] },
  storm: { low: [[0, "#1e232c"], [0.6, "#3c4450"], [1, "#6a7480"]] },
};
export const skyOf = (scenery: string) => SKIES[scenery] ?? SKIES.default;

/** Skies bright enough for dark writing. */
export const BRIGHT = new Set(["day", "ocean-view", "candy-clouds", "savanna"]);

const place = (i: number, salt: number) => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** Length after which a ribbon of northern light repeats. */
export const RIBBON = 754;

export function sceneryParts(v: SkyView): Part[] {
  const { cw, ch, camera } = v;
  const t = v.animate ? v.now : 0;
  const parts: Part[] = [];
  const add = (kind: Kind, x: number, y: number, area: Part["area"], color: string, rest: Partial<Pick<Part, "s" | "w" | "seed" | "alpha">> = {}) => {
    if (x + area[2] < 0 || y + area[3] < 0 || x + area[0] > cw || y + area[1] > ch) return;
    parts.push({ kind, x, y, area, color, s: 1, w: 0, seed: 0, alpha: 1, ...rest });
  };
  const cloud = (x: number, y: number, s: number, color: string, seed: number) => add("cloud", x, y, [-52 * s - 8, -34 * s - 8, 54 * s + 10, 36 * s + 12], color, { s, seed });
  const stars = (count: number, drift: number) => {
    for (let i = 0; i < count; i += 1) {
      const twinkle = t ? 0.5 + 0.5 * Math.sin(t / 500 + i * 1.3) : 0.8;
      const big = i % 11 === 0;
      add("star", place(i, 1) * cw, mod(place(i, 2) * ch + camera * drift, ch), [-8, -8, 8, 8], "#ffffff", { s: big ? 2 : 1, seed: big ? 0 : i % 3, alpha: 0.3 + twinkle * 0.7 * place(i, 9) });
    }
  };
  switch (v.scenery) {
    case "day":
      for (let i = 0; i < 6; i += 1) cloud(((place(i, 1) * (cw + 220) + t * 0.01 * (0.5 + place(i, 2))) % (cw + 220)) - 110, ((place(i, 3) * ch + camera * 0.25) % (ch + 120)) - 60, 0.7 + place(i, 4) * 0.6, "#fbfdff", i);
      break;
    case "sunset":
      add("disc", cw * 0.7, ch * 0.72 + camera * 0.08, [-62, -62, 66, 66], "#ffe3a3", { s: 46 });
      add("ridge", 0, ch - 90 + camera * 0.2, [-4, -130, cw + 4, 100], "#7a3558", { s: 120, w: cw, seed: 1 });
      add("ridge", 0, ch - 30 + camera * 0.35, [-4, -100, cw + 4, 40], "#3a1c3a", { s: 90, w: cw, seed: 2 });
      break;
    case "ocean-view": {
      const horizon = ch * 0.78 + camera * 0.25;
      add("sea", 0, horizon, [-4, -12, cw + 4, ch * 0.22 + 4], "#3f8bb8", { s: ch * 0.22, w: cw });
      if (horizon < ch) for (let i = 0; i < 10; i += 1) add("dash", mod(place(i, 1) * cw + Math.sin(t / 900 + i) * 16, cw), horizon + 8 + place(i, 2) * (ch - horizon), [-6, -8, 28, 10], "#ffffff", { alpha: 0.8, seed: i % 3 });
      break;
    }
    case "night":
      stars(90, 0.05);
      add("crescent", cw * 0.78, ch * 0.18, [-44, -44, 46, 46], "#fff4d0", { s: 28 });
      break;
    case "city":
      stars(30, 0.05);
      add("skyline", 0, ch + camera * 0.3, [-6, -256, cw + 6, 4], "#251f45", { w: cw });
      break;
    case "aurora":
      stars(60, 0.05);
      ["#3dffb0", "#3dd6ff", "#b46bff"].forEach((color, i) => {
        const shift = mod(-(t * (0.03 + i * 0.012)) - i * 190, RIBBON);
        for (let x = shift - RIBBON; x < cw; x += RIBBON) add("ribbon", x, ch * (0.22 + i * 0.09), [0, -70, RIBBON, 60], color, { seed: i });
      });
      break;
    case "space":
      stars(120, 0.04);
      add("planet", cw * 0.2, ch * 0.28, [-82, -56, 84, 58], "#e0a070", { s: 40 });
      break;
    case "savanna":
      add("disc", cw * 0.5, ch * 0.78 + camera * 0.15, [-116, -116, 120, 120], "#fff0c0", { s: 90 });
      add("savanna", 0, ch - 40 + camera * 0.3, [-4, -112, cw + 4, 48], "#3a2414", { w: cw });
      for (let i = 0; i < 5; i += 1) add("bird", ((place(i, 6) * cw + t * 0.03 * (0.8 + place(i, 7))) % (cw + 60)) - 30, ch * (0.18 + place(i, 8) * 0.25) + Math.sin(t / 400 + i) * 3, [-14, -12, 14, 12], "#3a2414", { seed: Math.round(Math.sin(t / 120 + i) * 2) });
      break;
    case "candy-clouds":
      for (let i = 0; i < 7; i += 1) cloud(((place(i, 1) * (cw + 200) + t * 0.008 * (0.5 + place(i, 2))) % (cw + 200)) - 100, ((place(i, 3) * ch + camera * 0.25) % (ch + 120)) - 60, (0.6 + place(i, 4) * 0.6) * 1.08, i % 2 ? "#ffd1ea" : "#d8e6ff", i);
      for (let i = 0; i < 3; i += 1) add("lolly", cw * (0.15 + i * 0.35), ch + camera * 0.3 - 110 - place(i, 5) * 40, [-36, -36, 38, 160], "#fff6ee", { seed: i });
      break;
    case "storm":
      for (let i = 0; i < 9; i += 1) cloud(((place(i, 1) * (cw + 240) + t * 0.006 * (0.5 + place(i, 2))) % (cw + 240)) - 120, ch * (0.08 + place(i, 3) * 0.4) + camera * 0.05, (0.9 + place(i, 4) * 0.9) * 1.35, i % 2 ? "#4a525e" : "#2a3038", i);
      for (let i = 0; i < 70; i += 1) add("drop", mod(place(i, 5) * (cw + 60) - (t * 0.25 + i * 13) * 0.3, cw + 60), mod(place(i, 6) * ch + t * (0.5 + place(i, 7) * 0.3), ch), [-10, -4, 5, 20], "#b8c4d4", { alpha: 0.55 });
      break;
  }
  return parts;
}

// ---------------------------------------------------------------------------------------------
// The things, painted with whatever kit a style brings
// ---------------------------------------------------------------------------------------------

export const cloudCircles = (s: number): [number, number, number][] => [[0, 0, 22 * s], [24 * s, 6 * s, 18 * s], [-24 * s, 8 * s, 15 * s]];

/** Peaks every 40 pixels, as in the normal scenery; y counts up from the ridge's foot. */
export const ridgeHeight = (n: number, amp: number, seed: number) => amp * (0.4 + place(n, seed) * 0.6);

export type House = { x: number; w: number; h: number; color: string; lit: [number, number][] };

export function houses(cw: number): House[] {
  const list: House[] = [];
  for (let i = 0, x = -10; x < cw; i += 1) {
    const w = 40 + place(i, 1) * 50;
    const h = 90 + place(i, 2) * 150;
    const lit: [number, number][] = [];
    for (let wy = 10; wy < h - 10; wy += 16) for (let wx = 6; wx < w - 12; wx += 11) if (place((x + wx) * 7 + wy, i) > 0.55) lit.push([wx, wy]);
    list.push({ x, w: w - 4, h, color: i % 2 ? "#2a2350" : "#352b60", lit });
    x += w;
  }
  return list;
}

export const acacias = (cw: number) => [0, 1, 2, 3].map((i) => ({ x: cw * (0.1 + i * 0.27) + place(i, 3) * 30, h: 50 + place(i, 4) * 30, crown: 36 + place(i, 5) * 12 }));

export const ribbonY = (x: number, seed: number) => Math.sin((x / RIBBON) * Math.PI * 2 + seed * 1.7) * 22 + Math.sin((x / RIBBON) * Math.PI * 6 + seed) * 6;

export const CANDY = ["#ff5e9a", "#ffd166", "#5ec9ff", "#7ae582"];

export function paintPart(kit: Kit, p: Part) {
  const { piece, flat, line } = kit;
  switch (p.kind) {
    case "cloud":
      return piece(p.color, [aroundCircles(cloudCircles(p.s))]);
    case "disc":
      return piece(p.color, [ring(0, 0, p.s)]);
    case "crescent": {
      // The two circles meet at these angles.
      const cut = Math.atan2(-6, 12);
      return piece(p.color, [[...ring(0, 0, p.s, p.s, 0, cut + 1.32, cut + Math.PI * 2 - 1.32), ...ring(12, -6, 25, 25, 0, cut - 1.72, cut - Math.PI * 2 + 1.72)]]);
    }
    case "ridge": {
      const pts: Points = [-30, p.area[3] + 20];
      for (let x = -40, n = -1; x <= p.w + 80; x += 40, n += 1) pts.push(x, -ridgeHeight(Math.max(0, n), p.s, p.seed));
      pts.push(p.w + 90, p.area[3] + 20);
      return piece(p.color, [pts]);
    }
    case "sea": {
      const bands = [["#63acd4", 0], ["#4f98c4", 0.22], ["#3d83b1", 0.5], ["#2c6e9e", 0.78]] as const;
      for (const [i, [color, at]] of bands.entries()) {
        const pts: Points = [-30, p.s + 30];
        for (let x = -30; x <= p.w + 30; x += 6) pts.push(x, at * p.s + (i ? Math.sin(x / (13 + i * 5) + i * 2) * (1.5 + i * 1.3) : 0));
        pts.push(p.w + 30, p.s + 30);
        piece(color, [pts], true);
      }
      return;
    }
    case "dash":
      return line(p.color, 2.2, [0, 0, 5, -1.6, 11, 0, 16, 1.4, 21, 0]);
    case "skyline":
      for (const h of houses(p.w)) {
        piece(h.color, [box(h.x, -h.h, h.w, h.h + 20)]);
        for (const [x, y] of h.lit) flat("#ffd27a", [box(h.x + x, -h.h + y, 5.5, 8)]);
      }
      return;
    case "ribbon": {
      const top: Points = [];
      const low: Points = [];
      for (let x = -40; x <= RIBBON + 40; x += 12) {
        top.push(x, ribbonY(x, p.seed) - 22);
        low.unshift(x, ribbonY(x, p.seed) + 14);
      }
      return piece(p.color, [[...top, ...low]], true);
    }
    case "planet":
      line("#f4d9ff", 5, ring(0, 0, 70, 14, -0.35, Math.PI, Math.PI * 2));
      piece(p.color, [ring(0, 0, p.s)]);
      line("#f4d9ff", 5, ring(0, 0, 70, 14, -0.35, 0, Math.PI));
      return;
    case "savanna":
      for (const tree of acacias(p.w)) {
        piece(p.color, [[tree.x - 3, 4, tree.x - 1, -tree.h * 0.5, tree.x - 16, -tree.h + 2, tree.x - 12, -tree.h, tree.x + 2, -tree.h * 0.62, tree.x + 4, -tree.h, tree.x + 9, -tree.h, tree.x + 6, -tree.h * 0.4, tree.x + 5, 4]], true);
        piece(mix(p.color, "#5d6a2c", 0.45), [aroundCircles([[tree.x + 2, -tree.h - 6, 10], [tree.x - tree.crown * 0.55, -tree.h - 2, 7], [tree.x + tree.crown * 0.62, -tree.h - 2, 7], [tree.x - tree.crown * 0.25, -tree.h - 5, 9], [tree.x + tree.crown * 0.35, -tree.h - 5, 9]])]);
      }
      return piece(p.color, [[-30, 2, p.w * 0.3, -3, p.w * 0.7, 2, p.w + 30, -2, p.w + 30, 80, -30, 80]]);
    case "bird": {
      const flap = p.seed * 1.8;
      return line(p.color, 2, [-9, -flap - 1, -5, -4, 0, 0, 5, -4, 9, -flap - 1]);
    }
    case "lolly":
      line("#fff6ee", 6, [0, 4, 0, 170]);
      for (let k = 3; k >= 0; k -= 1) (k === 3 ? piece : flat)(CANDY[(p.seed + k) % 4], [ring(0, 0, 9 + k * 6.4)]);
      return;
    case "star":
      return piece(p.color, [ring(0, 0, p.s * 1.3)], true);
    case "drop":
      return line(p.color, 1.6, [0, 0, -5, 14]);
  }
}

export { rnd };
