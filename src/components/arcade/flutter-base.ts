import type { GameLook } from "@/lib/game-cosmetics";

/** Sizes, the equipped look and small helpers every part of Flutter's drawing shares. */

type Ctx = CanvasRenderingContext2D;

export const WIDTH = 480;
export const HEIGHT = 640;
export const GROUND = HEIGHT - 70;
export const PIPE_W = 70;
/** Height of the faceted point at each pillar's end. */
export const TIP = 18;
export const GAP = 165;
/** Every layer of scenery starts over after this many units, so all its pictures can be made before the flight. */
export const RIDGE = 960;

export type FlutterStyle = "" | "pixel" | "silent-film" | "blueprint" | "watercolor" | "pop-art" | "poster" | "cartoon" | "ink-scroll";
const STYLES: FlutterStyle[] = ["pixel", "silent-film", "blueprint", "watercolor", "pop-art", "poster", "cartoon", "ink-scroll"];
export type FlutterTheme = { key: string; character: string; trail: string; obstacle: string; scenery: string; style: FlutterStyle };

/** What a style's pen offers beyond the canvas itself; missing on a plain canvas. */
type PenExtras = {
  /** Draws a scrolling ridge that repeats every RIDGE units; `height` gives its top edge. */
  panorama: (name: string, shift: number, top: number, bottom: number, height: (x: number) => number) => void;
  /** Patterns come as separate shapes, so each brick or stripe is drawn in the technique. */
  cut: boolean;
  /** The same pen for another canvas, so a whole layer can be drawn once and then only moved. */
  fork: (g: Ctx) => Ctx;
};
export const extras = (ctx: Ctx) => ctx as Partial<PenExtras>;

export function flutterTheme(look: GameLook): FlutterTheme {
  const character = look.character ?? "";
  const trail = look.trail ?? "";
  const obstacle = look.obstacle ?? "";
  const scenery = look.scenery ?? "";
  const style = STYLES.find((entry) => entry === look.style) ?? "";
  return { key: [character, trail, obstacle, scenery, style].join("|"), character, trail, obstacle, scenery, style };
}

/** A repeatable random number from 0 to 1. */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};
