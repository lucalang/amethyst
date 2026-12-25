import { blit } from "./canvas-blit";
import { clayPen, type ClayPen } from "./clay-pen";
import { mix, toRgb } from "./engine";
import { GROUND, HEIGHT, PIPE_W, WIDTH, type FlutterTheme } from "./flutter-base";
import { drawCharacter, type FlyerMood } from "./flutter-birds";
import { cartoon } from "./flutter-cartoon";
import { glass } from "./flutter-glass";
import { ink } from "./flutter-ink";
import { blank, canvasBehind, pictureStore, readColor, techniquePen, type Ctx, type FlutterPen, type Part, type Technique } from "./flutter-pen";
import { PX, pixelFlyer, pixelGround, pixelPillars, pixelScreen, showPixels, warmPixels } from "./flutter-pixel";
import { pop } from "./flutter-pop";
import { poster } from "./flutter-poster";
import { drawFront, drawSky, sceneryOf } from "./flutter-scape";
import { MOVES, drawGlint, drawPillar, pillarPath, shadePillars } from "./flutter-skins";
import { drawGate, drawParticles, drawPickup, drawPowers, feathers, puffs, shards, type Particle } from "./flutter-stages";
import { drawTrail, type TrailPoint } from "./flutter-trails";
import { woodblock } from "./flutter-woodblock";

/**
 * Flutter's art styles. A style only changes how things are drawn: it hands out a pen, and the normal drawing of the
 * equipped sky, pillars, trail and flyer runs through it. Pillars and flyer are finished pictures, so they cost nearly
 * nothing while flying; everything a flight needs is made beforehand (see `prepareFlutterScene`).
 */

/** Draws the parts of the flight in an art style; without a style the game draws them plain. `place` is the stage. */
export type FlutterScene = {
  sky: (c: Ctx, theme: FlutterTheme, offset: number, now: number, animate: boolean, place?: number) => void;
  /** Pillar pair in local coordinates, x from 0 to PIPE_W. */
  pillars: (c: Ctx, theme: FlutterTheme, gapY: number, seed: number, gap: number, now: number, animate: boolean, place: number) => void;
  ground: (c: Ctx, theme: FlutterTheme, offset: number, now: number, animate: boolean, place: number) => void;
  /** A breathing gate: its edges light up the more it has closed (0 to 1). */
  gate: (c: Ctx, gapY: number, gap: number, closed: number) => void;
  trail: (c: Ctx, theme: FlutterTheme, points: TrailPoint[], now: number, subtle: boolean) => void;
  particles: (c: Ctx, list: Particle[]) => void;
  flyer: (c: Ctx, theme: FlutterTheme, wing: number, dead: boolean, now: number, animate: boolean, feel?: FlyerMood) => void;
  /** Air, weather and light in front of everything, under the score. */
  front: (c: Ctx, theme: FlutterTheme, now: number, animate: boolean, full: boolean, place?: number, offset?: number) => void;
  /** The pen for this frame; without it the parts are drawn on the canvas itself. */
  begin?: (c: Ctx) => Ctx;
  /** Puts the finished picture on the canvas, under the score. */
  end?: (c: Ctx) => void;
};

/** Clay shapes for the approved pen: how exact the edges are and what see-through colors are mixed with. */
const clayPens = new WeakMap<Ctx, ClayPen>();
const penFor = (c: Ctx, t: Technique | null) => {
  if (t) return techniquePen(c, t);
  let pen = clayPens.get(c);
  if (!pen) {
    clayPens.set(c, (pen = clayPen(c)));
    canvasBehind.set(pen, c);
  }
  return pen;
};

function hold(c: Ctx, part: Part, behind: string) {
  const pen = c as FlutterPen & ClayPen;
  pen.behind = behind;
  if (pen.exact !== undefined) pen.exact = part === "pillar";
  if (pen.cut) pen.part = part;
}

const backdrop = (theme: FlutterTheme, place: number) => {
  const scenery = sceneryOf(theme, place);
  return mix(scenery.top, scenery.bottom, 0.6);
};

const groundColors = (theme: FlutterTheme, place: number) => {
  const { ground, groundTop, stripe } = sceneryOf(theme, place);
  return { body: toRgb(ground), top: toRgb(groundTop), stripe: readColor(stripe).rgb };
};

/** Runs its jobs one by one while the browser has nothing else to do. */
const jobs: (() => void)[] = [];
let working = false;
function whenIdle(job: () => void) {
  jobs.push(job);
  if (working) return;
  working = true;
  const idle = (run: (deadline?: IdleDeadline) => void) => (window.requestIdleCallback ? window.requestIdleCallback(run) : window.setTimeout(run, 30));
  const work = (deadline?: IdleDeadline) => {
    do jobs.shift()?.();
    while (jobs.length && (deadline?.timeRemaining() ?? 0) > 6);
    if (jobs.length) idle(work);
    else working = false;
  };
  idle(work);
}

// ---------------------------------------------------------------------------------------------
// Pillars and flyer as finished pictures
// ---------------------------------------------------------------------------------------------

/** Longer than any half that can appear, so moving gates and drifting pillars only slide the same picture. */
const LENGTH = 460;
const PAD = 12;
const finished = pictureStore(60e6);

const waiting = new Set<string>();

function pillarPicture(t: Technique | null, theme: FlutterTheme, up: boolean, kind: number, frame: number, k: number, place: number) {
  return finished.get(pillarName(t, theme, up, kind, frame, k, place), () => {
    const [canvas, g] = blank((PIPE_W + PAD * 2) * k, (LENGTH + PAD) * k);
    // The open end runs out of the picture; the pointed one has room for its outline.
    g.setTransform(k, 0, 0, k, PAD * k, up ? PAD * k : 0);
    const c = penFor(g, t);
    hold(c, "pillar", "#ffffff");
    const moves = MOVES[theme.obstacle];
    // Ice: a moment at which its glint is out of sight.
    const now = moves && frame >= 0 ? (frame / moves[1]) * moves[0] : 0;
    drawPillar(c, theme, up, 0, LENGTH, 4 + kind * 3, now, Boolean(moves) && frame >= 0, place);
    t?.pillar(g, up, LENGTH, () => pillarPath(g, up, 0, LENGTH), theme.obstacle);
    return canvas;
  });
}
const pillarName = (t: Technique | null, theme: FlutterTheme, up: boolean, kind: number, frame: number, k: number, place: number) => `${t?.name ?? "clay"}|${theme.obstacle || place}|${up}|${kind}|${frame}|${k}`;

function pillars(t: Technique | null, c: Ctx, theme: FlutterTheme, gapY: number, seed: number, gap: number, now: number, animate: boolean, place: number) {
  const k = c.getTransform().a;
  const kind = Math.abs(Math.round(seed)) % 2;
  const moves = animate ? MOVES[theme.obstacle] : undefined;
  const frame = moves ? Math.floor((now / moves[0]) * moves[1]) % moves[1] : -1;
  for (const up of [false, true]) {
    const name = pillarName(t, theme, up, kind, frame, k, place);
    const ready = frame < 0 || finished.has(name);
    if (!ready && !waiting.has(name)) {
      waiting.add(name);
      whenIdle(() => {
        waiting.delete(name);
        pillarPicture(t, theme, up, kind, frame, k, place);
      });
    }
    const picture = pillarPicture(t, theme, up, kind, ready ? frame : -1, k, place);
    const y = up ? gapY + gap / 2 - PAD : gapY - gap / 2 - LENGTH;
    blit(c, picture, -PAD, y, picture.width / k, picture.height / k);
  }
  if (animate && theme.obstacle === "ice") {
    hold(c, t ? "air" : "pillar", "#ffffff");
    drawGlint(c, gapY, gap, seed, now);
  }
  if (theme.obstacle) shadePillars(c, gapY, gap, place);
}

const BOX = 140;
const flyers = pictureStore(14e6);

/** The flyer in one pose, upright; the game turns and stretches the picture. */
function flyer(t: Technique | null, c: Ctx, theme: FlutterTheme, wing: number, dead: boolean, now: number, animate: boolean, feel?: FlyerMood) {
  const m = c.getTransform();
  // Few sizes, or every stretch of a flap would mean new pictures.
  const size = Math.hypot(m.a, m.b) * 0.92;
  const k = [1, 1.5, 2, 3, 4].find((step) => step >= size) ?? 5;
  const [moment, beats] = pose(theme, now, animate, 6);
  const mood = still(feel);
  const beat = Math.round(wing * beats) / beats;
  const picture = flyers.get(`${t?.name ?? "clay"}|${theme.character}|${beat}|${dead}|${moment}|${mood.panic}${mood.blink}|${k}`, () => {
    const side = Math.ceil(BOX * k);
    bench ??= [blank(1, 1), blank(1, 1)];
    // Setting the size also wipes the canvas.
    for (const [canvas] of bench) canvas.width = canvas.height = side;
    const [[canvas, g], [shadow, s]] = bench;
    g.setTransform(k, 0, 0, k, side / 2, side / 2);
    const pen = penFor(g, t);
    hold(pen, "flyer", "#ffffff");
    drawCharacter(pen, theme, beat, dead, moment, animate, mood);
    const [out, o] = blank(side, side);
    if (t) {
      s.drawImage(canvas, 0, 0);
      s.globalCompositeOperation = "source-in";
      s.fillStyle = t.contour.color;
      s.fillRect(0, 0, side, side);
      for (const [x, y] of t.contour.steps) o.drawImage(shadow, x * k, y * k);
    }
    o.drawImage(canvas, 0, 0);
    return out;
  });
  c.drawImage(picture, -BOX / 2, -BOX / 2, BOX, BOX);
}

/** Two canvases to put a flyer together on, used again and again. */
let bench: [HTMLCanvasElement, Ctx][] | null = null;

/** Flyers that move by themselves, not only with the wing, as [time of one round, poses in it]. */
const LOOPS: Record<string, [number, number]> = { jellyfish: [2262, 32], "maple-seed": [440, 10], ghost: [942, 14], rocket: [251, 5], firebird: [1068, 12], dragon: [1194, 10], fish: [1005, 8], moth: [1319, 10], "clockwork-bird": [1885, 12] };

/** Few faces, so each pose is painted once: calm, startled or blinking. */
const still = (feel?: FlyerMood): FlyerMood => ({ vy: 0, panic: feel && feel.panic > 0.5 ? 1 : 0, blink: Boolean(feel?.blink) });

/** The time to draw a flyer at, out of a round of a few, and in how many steps its wing moves. */
function pose(theme: FlutterTheme, now: number, animate: boolean, beats: number): [number, number] {
  const loop = animate ? LOOPS[theme.character] : undefined;
  if (!loop) return [0, beats];
  return [(Math.floor((now / loop[0]) * loop[1]) % loop[1]) * (loop[0] / loop[1]), Math.min(beats, 3)];
}

// ---------------------------------------------------------------------------------------------
// The scenes
// ---------------------------------------------------------------------------------------------

/** The scenery in the light of one place, drawn by whatever pen `c` is. */
function sky(c: Ctx, theme: FlutterTheme, offset: number, now: number, animate: boolean, place = 0) {
  hold(c, "sky", backdrop(theme, place));
  drawSky(c, theme, offset, now, animate, place);
}

function front(c: Ctx, theme: FlutterTheme, now: number, animate: boolean, full: boolean, place = 0, offset = 0) {
  hold(c, "sky", "#ffffff");
  drawFront(c, theme, offset, now, animate, full, place);
}

function trail(c: Ctx, theme: FlutterTheme, points: TrailPoint[], now: number, subtle: boolean) {
  hold(c, "air", "#ffffff");
  const pen = c as FlutterPen;
  if (!pen.cut) return drawTrail(c, theme, points, now, subtle);
  // A band is made of many short lines: all their edges go down first, so none cuts across the color.
  for (const pass of ["edge", "color"] as const) {
    pen.pass = pass;
    drawTrail(c, theme, points, now, subtle);
  }
  pen.pass = "all";
}

function particles(c: Ctx, list: Particle[]) {
  hold(c, "air", "#ffffff");
  drawParticles(c, list);
}

function gate(c: Ctx, gapY: number, gap: number, closed: number) {
  hold(c, "air", "#ffffff");
  drawGate(c, PIPE_W / 2, gapY, gap, PIPE_W, 18, closed, false);
}

/** Clay has a floor of its own: a slab with a rolled edge and slanting marks. */
function clayGround(c: Ctx, colors: ReturnType<typeof sceneryOf>, offset: number) {
  c.fillStyle = colors.ground;
  c.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND);
  c.fillStyle = colors.groundTop;
  c.fillRect(0, GROUND, WIDTH, 6);
  c.fillStyle = mix(colors.ground, colors.groundTop, 0.25);
  for (let x = -28 - (offset % 28); x < WIDTH + 28; x += 28) {
    c.beginPath();
    c.moveTo(x, GROUND + 6);
    c.lineTo(x + 14, GROUND + 6);
    c.lineTo(x + 4, HEIGHT);
    c.lineTo(x - 10, HEIGHT);
    c.fill();
  }
}

const FLOOR = 560;
function ground(t: Technique | null, c: Ctx, theme: FlutterTheme, offset: number, place: number) {
  const colors = sceneryOf(theme, place);
  hold(c, "ground", colors.ground);
  if (!t) return clayGround(c, colors, offset);
  const k = c.getTransform().a;
  const h = HEIGHT - GROUND;
  const picture = finished.get(`${t.name}|ground|${theme.scenery}|${place}|${k}`, () => {
    // A little longer than it needs to be, so two in a row overlap instead of leaving a gap.
    const [canvas, g] = blank((FLOOR + 4) * k, (h + 3) * k);
    for (const x of [FLOOR, 0]) {
      g.setTransform(k, 0, 0, k, x * k, 3 * k);
      t.ground(g, FLOOR, h, groundColors(theme, place));
    }
    return canvas;
  });
  const x = -(((offset % FLOOR) + FLOOR) % FLOOR);
  for (const at of [x + FLOOR, x]) if (at < WIDTH) blit(c, picture, at, GROUND - 3, picture.width / k, picture.height / k);
}

const crafted = (t: Technique | null): FlutterScene => ({
  begin: (c) => penFor(c, t),
  sky,
  front,
  trail,
  particles,
  gate,
  pillars: (...a) => pillars(t, ...a),
  flyer: (...a) => flyer(t, ...a),
  ground: (c, theme, offset, _now, _animate, place) => ground(t, c, theme, offset, place),
});

const pixelScene: FlutterScene = {
  begin: () => pixelScreen(),
  end: showPixels,
  sky,
  front,
  trail,
  particles,
  gate,
  pillars(c, theme, gapY, _, gap, now, animate, place) {
    pixelPillars(c, theme, gapY, gap, now, animate, place);
    if (theme.obstacle) shadePillars(c, gapY, gap, place);
  },
  flyer(c, theme, wing, dead, now, animate, feel) {
    const [moment, beats] = pose(theme, now, animate, 3);
    const mood = still(feel);
    const beat = Math.round(wing * beats) / beats;
    pixelFlyer(c, `${theme.character}|${beat}|${dead}|${moment}|${mood.panic}${mood.blink}`, (pen) => drawCharacter(pen, theme, beat, dead, moment, animate, mood));
  },
  ground: (c, theme, offset, _now, _animate, place) => pixelGround(c, offset, groundColors(theme, place)),
};

const STYLES: Record<string, FlutterScene> = { pixel: pixelScene, "silent-film": crafted(null), blueprint: crafted(glass), watercolor: crafted(woodblock), "pop-art": crafted(pop), poster: crafted(poster), cartoon: crafted(cartoon), "ink-scroll": crafted(ink) };

/** What draws the flight: the equipped art style, or null for the plain drawing. */
export const flutterScene = (theme: FlutterTheme): FlutterScene | null => STYLES[theme.style] ?? null;

let prepared = "";

/**
 * Makes everything a flight will need while the game waits for the first tap: every piece of scenery that scrolls by,
 * the later stages, pillars in all their movements, pickups and particles.
 */
export function prepareFlutterScene(theme: FlutterTheme, scale: number) {
  const scene = STYLES[theme.style];
  const key = `${theme.key}|${scale}`;
  if (!scene || prepared === key) return;
  prepared = key;
  const [, g] = blank(1, 1);
  const pixel = scene === pixelScene;
  g.setTransform(pixel ? 1 / PX : scale, 0, 0, pixel ? 1 / PX : scale, 0, 0);
  // The 8-bit pen belongs to its own small screen, which every frame paints over anyway.
  const c = pixel ? pixelScreen() : scene.begin!(g);
  const job = (run: () => void) =>
    whenIdle(() => {
      if (prepared !== key) return;
      c.save();
      run();
      c.restore();
    });
  const technique = { blueprint: glass, watercolor: woodblock, "pop-art": pop, poster, cartoon, "ink-scroll": ink }[theme.style as string] ?? null;
  if (pixel) job(() => warmPixels(theme));
  else {
    const frames = MOVES[theme.obstacle]?.[1] ?? 0;
    for (const kind of [0, 1]) for (let frame = -1; frame < frames; frame += 1) for (const up of [false, true]) job(() => pillarPicture(technique, theme, up, kind, frame, scale, 0));
    // The standard crystals change with every place.
    if (!theme.obstacle) for (const place of [1, 2, 3, 4]) for (const kind of [0, 1]) for (const up of [false, true]) job(() => pillarPicture(technique, theme, up, kind, -1, scale, place));
  }
  const [round, poses] = LOOPS[theme.character] ?? [1, 1];
  for (let i = 0; i < poses; i += 1) for (const wing of [-1, -0.67, -0.33, 0, 0.33, 0.67, 1]) job(() => scene.flyer(c, theme, wing, false, ((i + 0.5) / poses) * round, true));
  // The last place first: if there is ever too much, the pictures needed latest are the ones dropped.
  for (const stage of [4, 3, 2, 1, 0])
    for (let offset = 0; offset < 9600; offset += 800)
      job(() => {
        sky(c, theme, offset, 0, true, stage);
        if (offset < 1600) front(c, theme, 0, true, false, stage, offset);
        if (!offset) scene.ground(c, theme, 0, 0, true, stage);
      });
  job(() => {
    hold(c, "air", "#ffffff");
    for (const kind of ["shield", "slow", "tiny"] as const) drawPickup(c, kind, 0, 0, 0, false);
    drawPowers(c, 0, 0, true, 0.5, 0.5, 0);
  });
  job(() => {
    const list = [...puffs(0, 0, 12), ...feathers(0, 0, 10), ...shards(0, 0, 12)];
    for (const share of [0.1, 0.4, 0.8]) particles(c, list.map((p) => ({ ...p, age: p.life * share })));
  });
}

/** Pickups and the powers round the flyer, held in the air like the trail. */
export function holdAir(c: Ctx) {
  if ((c as Partial<ClayPen>).panorama) hold(c, "air", "#ffffff");
}
