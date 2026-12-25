import { blit } from "./canvas-blit";
import { cartoon } from "./fruit-cartoon";
import { isSpecial, pictures, rnd, type Technique } from "./fruit-kit";
import { linocut } from "./fruit-linocut";
import * as look from "./fruit-look";
import { neon } from "./fruit-neon";
import { paper } from "./fruit-paper";
import { pixel } from "./fruit-pixel";
import { studio } from "./fruit-studio";
import { watercolor } from "./fruit-watercolor";

/**
 * The Fruit Slice drawing functions with the art style applied. Drawing only, like everything in fruit-look.
 */

type Ctx = CanvasRenderingContext2D;
type Theme = look.FruitTheme;

const TECHNIQUES: Record<look.FruitStyle, Technique> = { smooth: studio, cartoon, pixel, watercolor, linocut, neon, paper };

const boards = pictures(4);

export function drawBackdrop(c: Ctx, theme: Theme, w: number, h: number, scale: number) {
  const technique = TECHNIQUES[theme.style];
  const board = boards(`${theme.style}|${theme.background}|${Math.round(w * scale)}x${Math.round(h * scale)}|${w}`, () => technique.backdrop(theme, w, h, scale));
  if (theme.style === "pixel") c.drawImage(board, 0, 0, board.width / scale, board.height / scale);
  else blit(c, board, 0, 0, w, h);
}

export function drawBackdropMotion(c: Ctx, theme: Theme, w: number, h: number, now: number) {
  if (theme.style !== "smooth" && STILL.has(theme.background)) return;
  const technique = TECHNIQUES[theme.style];
  technique.motion(c, theme, w, h, now);
}
/** Boards without anything that moves. */
const STILL = new Set(["default", "picnic", "bamboo", "marble"]);

/** Special fruit look the same under every fruit skin. */
const skinFor = (kind: look.FruitKind, theme: Theme): Theme => (isSpecial(kind) && theme.skin !== "default" ? { ...theme, skin: "default" } : theme);

export function drawFruit(c: Ctx, kind: look.FruitKind, equipped: Theme, scale: number) {
  const theme = skinFor(kind, equipped);
  const technique = TECHNIQUES[theme.style];
  technique.fruit(c, kind, theme, scale);
}

export function drawHalf(c: Ctx, kind: look.FruitKind, side: 1 | -1, equipped: Theme, scale: number, tilt?: number) {
  const theme = skinFor(kind, equipped);
  const technique = TECHNIQUES[theme.style];
  if (side === -1) c.rotate(Math.PI);
  technique.half(c, kind, theme, scale, tilt, side === -1);
}

/** Open cuts in a fruit that takes more than one: lens-shaped, wet inside. In the fruit's own turn, in fruit radii. */
export function drawGashes(c: Ctx, kind: look.FruitKind, gashes: { angle: number; off: number }[], theme: Theme) {
  c.save();
  c.scale(kind.radius, kind.radius);
  for (const { angle, off } of gashes) {
    const long = Math.sqrt(1 - off * off) * 0.9;
    c.save();
    c.rotate(angle);
    c.translate(0, off);
    for (const [wide, color] of theme.style === "neon" ? ([[0.1, "#ff4d68"], [0.045, "#fff1f3"]] as const) : ([[0.105, "#6e0d28"], [0.06, "#ffb08f"]] as const)) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(-long, 0);
      c.quadraticCurveTo(0, -wide * 2, long, 0);
      c.quadraticCurveTo(0, wide * 2, -long, 0);
      c.fill();
    }
    c.restore();
  }
  c.restore();
}

/** A long thin lens of light. */
export function drawSplinter(c: Ctx, x: number, y: number, angle: number, long: number, wide: number) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.moveTo(-long, 0);
  c.quadraticCurveTo(0, -wide, long, 0);
  c.quadraticCurveTo(0, wide, -long, 0);
  c.fill();
  c.restore();
}

/** A bomb going off, `t` from 0 to 1: a ragged star, hollowed out from the middle, and the ring it pushes ahead. */
export function drawBlast(c: Ctx, x: number, y: number, t: number) {
  const out = 1 - (1 - t) ** 3;
  const burst = (r: number, color: string, turn: number) => {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 26; i += 1) {
      const d = r * (i % 2 ? 0.62 : 0.88 + rnd(i, turn) * 0.32);
      c.lineTo(x + Math.cos((i / 26) * Math.PI * 2 + turn) * d, y + Math.sin((i / 26) * Math.PI * 2 + turn) * d);
    }
    c.closePath();
    const hole = Math.max(0, t - 0.3) * 1.36 * r;
    if (hole) c.arc(x, y, hole * 0.9, 0, Math.PI * 2, true);
    c.fill();
  };
  c.save();
  c.globalAlpha = Math.min(1, (1 - t) * 2.4);
  burst(40 + out * 92, "#3a1a2c", 1);
  burst(34 + out * 74, "#e8431f", 2);
  burst(26 + out * 54, "#ffb12e", 3);
  if (t < 0.45) burst(16 + out * 32, "#fff6cf", 4);
  c.strokeStyle = "#ffe2b8";
  c.lineWidth = 7 * (1 - t);
  c.beginPath();
  c.arc(x, y, 40 + out * 130, 0, Math.PI * 2);
  c.stroke();
  c.restore();
}

/** Ferns of frost that grow in from the edges of the board; `amount` from 0 to 1. */
export function drawFrost(c: Ctx, theme: Theme, w: number, h: number, scale: number, amount: number) {
  if (amount <= 0.01) return;
  const light = onPaper(theme);
  const k = Math.min(1.5, scale);
  const sheet = boards(`frost|${light}|${theme.style === "pixel"}|${Math.round(w)}@${k}`, () => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * k);
    canvas.height = Math.ceil(h * k);
    const g = canvas.getContext("2d")!;
    g.scale(k, k);
    g.lineCap = "round";
    g.strokeStyle = light ? "#3f8fc4" : "#dff5ff";
    const least = theme.style === "pixel" ? 2.6 : 0.7;
    const fern = (x: number, y: number, angle: number, long: number, depth: number, seed: number) => {
      const bits = 7;
      let [px, py, a] = [x, y, angle];
      for (let i = 0; i < bits; i += 1) {
        a += (rnd(seed, i) - 0.5) * 0.16;
        const [nx, ny] = [px + Math.cos(a) * (long / bits), py + Math.sin(a) * (long / bits)];
        g.lineWidth = Math.max(least, (depth === 2 ? 2.6 : 1.5) * (1 - i / bits));
        g.globalAlpha = 0.95 - (i / bits) * 0.6;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(nx, ny);
        g.stroke();
        if (depth && i) for (const side of [-1, 1]) fern(nx, ny, a + side * 1.02, long * 0.42 * (1 - i / bits), depth - 1, seed * 3 + i + side);
        [px, py] = [nx, ny];
      }
    };
    const around = 2 * (w + h);
    const count = Math.round(around / 62);
    for (let i = 0; i < count; i += 1) {
      const at = ((i + rnd(i, 1) * 0.8) / count) * around;
      const [x, y] = at < w ? [at, 0] : at < w + h ? [w, at - w] : at < w * 2 + h ? [at - w - h, h] : [0, at - w * 2 - h];
      // Longest in the corners, always leaning toward the middle.
      const corner = Math.abs(x / w - 0.5) + Math.abs(y / h - 0.5);
      fern(x, y, Math.atan2(h / 2 - y, w / 2 - x) + (rnd(i, 2) - 0.5) * 1.1, (26 + 96 * Math.max(0, corner - 0.5) * 2) * (0.7 + rnd(i, 3) * 0.6), theme.style === "pixel" ? 1 : 2, i + 7);
    }
    return canvas;
  });
  c.save();
  c.globalAlpha = amount * 0.8;
  c.drawImage(sheet, 0, 0, w, h);
  c.restore();
}

export function drawBomb(c: Ctx, theme: Theme, now: number, animate: boolean, scale: number) {
  const technique = TECHNIQUES[theme.style];
  technique.bomb(c, theme, now, animate, scale);
}

export function drawBlade(c: Ctx, points: look.TrailPoint[], now: number, ms: number, theme: Theme) {
  if (points.length < 2) return;
  const technique = TECHNIQUES[theme.style];
  c.save();
  technique.blade(c, points, now, ms, theme);
  c.restore();
}

export function drawJuice(c: Ctx, particles: look.JuiceParticle[], theme: Theme, scale: number) {
  const technique = TECHNIQUES[theme.style];
  c.save();
  technique.juice(c, particles, theme, scale);
  c.restore();
}

export function drawSplats(c: Ctx, splats: look.JuiceSplat[], theme: Theme, scale: number) {
  const technique = TECHNIQUES[theme.style];
  c.save();
  technique.splats(c, splats, theme, scale);
  c.restore();
}

/** Work that builds every picture a theme needs, in small steps, so nothing is painted for the first time in play. */
export function warmFruit(theme: Theme, kinds: look.FruitKind[], scale: number): (() => void)[] {
  const technique = TECHNIQUES[theme.style];
  const c = document.createElement("canvas").getContext("2d")!;
  const jobs: (() => void)[] = [() => technique.bomb(c, theme, 0, true, scale), () => technique.bomb(c, theme, 100, true, scale)];
  const turns = theme.style === "pixel" ? 24 : 1;
  for (const kind of kinds)
    for (let i = 0; i < turns; i += 1)
      for (const part of ["fruit", "half"] as const)
        jobs.push(() => {
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.rotate((i / turns) * Math.PI * 2);
          technique[part](c, kind, theme, scale);
        });
  if (theme.juice === "default" || theme.juice === "ink")
    for (const kind of kinds)
      for (let n = 0; n < 3; n += 1)
        jobs.push(() => {
          c.setTransform(1, 0, 0, 1, 0, 0);
          const [particle, slow] = look.juiceBurst(theme, 0, 0, kind, 2, 200);
          const splat = look.makeSplat(theme, 0, 0, kind);
          splat.blobs[0].rot = (n + 0.5) / 7;
          technique.juice(c, [slow, { ...particle, vx: 400 }], theme, scale);
          technique.splats(c, [splat], theme, scale);
        });
  return jobs;
}

/** Marks on top of the board (misses, time) turn dark where a style leaves the paper light. */
export const onPaper = (theme: Theme) => theme.style === "watercolor";
