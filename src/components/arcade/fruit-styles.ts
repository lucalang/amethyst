import { blit } from "./canvas-blit";
import { cartoon } from "./fruit-cartoon";
import { pictures, type Technique } from "./fruit-kit";
import * as look from "./fruit-look";
import { neon } from "./fruit-neon";
import { pixel } from "./fruit-pixel";
import { watercolor } from "./fruit-watercolor";

/**
 * The Fruit Slice drawing functions with the art style applied: a style with its own technique draws everything itself,
 * the others use the plain look. Drawing only, like everything in fruit-look.
 */

type Ctx = CanvasRenderingContext2D;
type Theme = look.FruitTheme;

const TECHNIQUES: Partial<Record<look.FruitStyle, Technique>> = { cartoon, pixel, watercolor, neon };

const boards = pictures(3);

export function drawBackdrop(c: Ctx, theme: Theme, w: number, h: number, scale: number) {
  const technique = TECHNIQUES[theme.style];
  if (!technique) return look.drawBackdrop(c, theme, w, h, scale);
  const board = boards(`${theme.style}|${theme.background}|${Math.round(w * scale)}x${Math.round(h * scale)}|${w}`, () => technique.backdrop(theme, w, h, scale));
  if (theme.style === "pixel") c.drawImage(board, 0, 0, board.width / scale, board.height / scale);
  else blit(c, board, 0, 0, w, h);
}

export function drawBackdropMotion(c: Ctx, theme: Theme, w: number, h: number, now: number) {
  if (STILL.has(theme.background)) return;
  const technique = TECHNIQUES[theme.style];
  if (technique) technique.motion(c, theme, w, h, now);
  else look.drawBackdropMotion(c, theme, w, h, now);
}
/** Boards without anything that moves. */
const STILL = new Set(["default", "picnic", "bamboo", "marble"]);

export function drawFruit(c: Ctx, kind: look.FruitKind, theme: Theme, scale: number) {
  const technique = TECHNIQUES[theme.style];
  if (technique) technique.fruit(c, kind, theme, scale);
  else look.drawFruit(c, kind, theme, scale);
}

export function drawHalf(c: Ctx, kind: look.FruitKind, side: 1 | -1, theme: Theme, scale: number) {
  const technique = TECHNIQUES[theme.style];
  if (!technique) return look.drawHalf(c, kind, side, theme, scale);
  if (side === -1) c.rotate(Math.PI);
  technique.half(c, kind, theme, scale);
}

export function drawBomb(c: Ctx, theme: Theme, now: number, animate: boolean, scale: number) {
  const technique = TECHNIQUES[theme.style];
  if (technique) technique.bomb(c, theme, now, animate, scale);
  else look.drawBomb(c, theme, now, animate);
}

export function drawBlade(c: Ctx, points: look.TrailPoint[], now: number, ms: number, theme: Theme) {
  if (points.length < 2) return;
  const technique = TECHNIQUES[theme.style];
  if (!technique) return look.drawBlade(c, points, now, ms, theme);
  c.save();
  technique.blade(c, points, now, ms, theme);
  c.restore();
}

export function drawJuice(c: Ctx, particles: look.JuiceParticle[], theme: Theme, scale: number) {
  const technique = TECHNIQUES[theme.style];
  if (!technique) return look.drawJuice(c, particles);
  c.save();
  technique.juice(c, particles, theme, scale);
  c.restore();
}

export function drawSplats(c: Ctx, splats: look.JuiceSplat[], theme: Theme, scale: number) {
  const technique = TECHNIQUES[theme.style];
  if (!technique) return look.drawSplats(c, splats);
  c.save();
  technique.splats(c, splats, theme, scale);
  c.restore();
}

/** Work that builds every picture a theme needs, in small steps, so nothing is painted for the first time in play. */
export function warmFruit(theme: Theme, kinds: look.FruitKind[], scale: number): (() => void)[] {
  const technique = TECHNIQUES[theme.style];
  if (!technique) return [];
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
