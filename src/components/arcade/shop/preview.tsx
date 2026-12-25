"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { GameLook, ShopGame } from "@/lib/game-cosmetics";
import type { MotionLevel } from "@/lib/preferences";
import type { SnakeFruit } from "@/lib/snake";
import { cn } from "@/lib/utils";
import { fitWorld, observeCanvas, withAlpha, type CanvasSize } from "../engine";
import { boardPad, drawEatEffect, eatLife, paintGround, paintRim, paintSnakeBody, paintSnakeHead, snakeColors, snakeTheme, type Point, type SnakePath, type SnakeTheme } from "../snake-look";
import { FRUIT_COLORS, drawFruit as drawSnakeFruit, isPainted, setSnakeArtStyle } from "../snake-art";
import { dotScreen, pixelShade } from "../snake-pixel";
import { DOTS } from "../snake-pixel-art";
import { GAP as FLUTTER_GAP, HEIGHT as FLUTTER_H, PIPE_W, WIDTH as FLUTTER_W, flutterTheme, type FlutterTheme } from "../flutter-base";
import { drawCharacter } from "../flutter-birds";
import { drawFront, drawGround, drawSky } from "../flutter-scape";
import { drawObstacle } from "../flutter-skins";
import { flutterScene, holdAir } from "../flutter-styles";
import { drawTrail } from "../flutter-trails";
import { PIXEL_UNIT, fruitTheme, juiceBurst, makeSplat, type FruitKind, type FruitTheme, type JuiceParticle, type JuiceSplat } from "../fruit-look";
import { drawBackdrop, drawBackdropMotion, drawBlade, drawBomb, drawFruit, drawHalf, drawJuice, drawSplats } from "../fruit-styles";
import { drawBlock, drawPedestal, drawPerfect, drawScenery, drawTower, perfectDuration, snapToPixels, stackerTheme, type StackerTheme } from "../stacker-look";
import { blit } from "../canvas-blit";
import { drawGemBody, drawGlimmer, drawShadeBody, drawSpark, gemChaseTheme, paintMaze, type GemChaseTheme } from "../gem-chase-look";
import type { GemScene } from "../gem-chase-figures";
import { blasterTheme, drawBossBody, drawLaser, drawShipBody, flameColor, glow, paintNebula, type BlasterTheme } from "../space-blaster-look";
import { botSkins, drawArena, drawCaptureFlash, drawLabel, drawLands, drawPiece, drawScraps, drawTrail as drawPaperTrail, maskPath, paperTrailsTheme, scrapBurst, stepScraps, territoryPath, type PaperTrailsTheme, type Scrap } from "../paper-trails/look";
import { frontWarsTheme } from "../front-wars/look";
import { createFrontWarsShowcase } from "../front-wars/showcase";
import { DescentPreview } from "../blank-atlas/preview";
import { AscentPreview } from "../the-ascent/preview";
import { SumbreakPreview } from "../sumbreak/preview";
import { WhoAmIPreview } from "../who-am-i/preview";
import { GuessThePreview } from "../guess-the/preview";
import { CELEBRATIONS, PuzzleCelebration, QueensCrown, QueensDefs, TangoSymbol, ZipMarker, lookAttributes, patchColors, queensRegionColors, zipTrail, type Celebration } from "../puzzle-looks";
import { ZipArtGround, ZipArtSeat, ZipArtTrail, zipHasArt } from "../puzzle-styles/zip-art";
import "../minigames.css";
import "../puzzle-styles/zip.css";
import "../puzzle-styles/patches.css";
import "../puzzle-styles/tango.css";
import { TangoDefs } from "../puzzle-styles/tango-defs";
import "../puzzle-styles/queens.css";
import { QueensScene } from "../puzzle-styles/queens-scene";
// The 2048 board (.g2048) and the shared stage are styled here; previews also show outside game pages
// (shop, Inventory, Index), where the game shell that normally loads this file isn't on the page.
import "../arcade-games.css";
import { SudokuFinish, finishedUnits } from "../sudoku-finish";
import { SudokuPencil } from "../sudoku-pencil";
import "../sudoku-board.css";
import { Feel2048, powerOf } from "../feel-2048";
import { TileFace, tileProps } from "../tile-face-2048";

/**
 * Shop previews: a small, looping scene of each game drawn with the real renderers, so what you
 * try on is exactly what you get. Previews never touch game state. With motion off they show a
 * single still frame that still includes the effect being previewed.
 */

type Painter = (ctx: CanvasRenderingContext2D, size: CanvasSize, now: number) => void;

const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

function CanvasPreview({ create, still, label }: { create: () => Painter; still: boolean; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // The parent remounts this (by key) whenever the look changes, so the first factory is the one to use.
  const factory = useRef(create);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const paint = factory.current();
    let size: CanvasSize = { width: 1, height: 1, dpr: 1 };
    let raf = 0;
    let visible = false;
    let sceneTime = performance.now();
    let lastFrame = sceneTime;
    const frame = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      sceneTime += Math.max(0, now - lastFrame);
      lastFrame = now;
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);
      paint(ctx, size, sceneTime);
      if (!still) raf = requestAnimationFrame(frame);
    };
    const sync = () => {
      if (!visible || document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        lastFrame = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const stop = observeCanvas(canvas, (next) => {
      size = next;
      if (still) sync();
    });
    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      sync();
    });
    observer.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      stop();
    };
  }, [still]);

  return <canvas ref={ref} role="img" aria-label={label} className="absolute inset-0 size-full" />;
}

// ---------------------------------------------------------------------------------------------
// Snake: a short snake looping round a small board, eating fruit as it goes.
// ---------------------------------------------------------------------------------------------

type Dir = "up" | "down" | "left" | "right";
const VECTORS: Record<Dir, Point> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const ANGLES: Record<Dir, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
const SNAKE_COLS = 7;
const SNAKE_ROWS = 5;
const SNAKE_LEN = 6;
const SNAKE_STEP = 300;
const SNAKE_FRUITS: SnakeFruit[] = ["apple", "orange", "grapes", "strawberry", "cherry"];
const LOOP: (Point & { d: Dir })[] = (() => {
  const pts = [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [5, 3], [4, 3], [3, 3], [2, 3], [1, 3], [1, 2]];
  return pts.map(([x, y], i) => {
    const [px, py] = pts[(i + pts.length - 1) % pts.length];
    const d: Dir = x > px ? "right" : x < px ? "left" : y > py ? "down" : "up";
    return { x, y, d };
  });
})();
const loopAt = (i: number) => LOOP[((i % LOOP.length) + LOOP.length) % LOOP.length];

function createSnakeScene(theme: SnakeTheme, effects: MotionLevel): Painter {
  const moving = effects !== "off";
  const full = effects === "full";
  const start = performance.now();
  let ground: HTMLCanvasElement | null = null;
  let groundKey = "";
  let dots: ReturnType<typeof dotScreen> | null = null;
  const fitCell = ({ width, height }: CanvasSize) => Math.min(width / (SNAKE_COLS + 2 * boardPad(theme)), height / (SNAKE_ROWS + 2 * boardPad(theme))) * 0.94;
  let tick = -1;
  let fruitAt = 0;
  let fruitKind = 0;
  let ateAt = -Infinity;
  let bursts: { x: number; y: number; color: string; born: number }[] = [];
  let swallows: number[] = [];

  function advance(now: number, T: number) {
    if (tick < 0 || T - tick > LOOP.length) {
      tick = T;
      fruitAt = T + (moving ? 4 : 2);
      if (!moving) swallows = [T - 2];
      return;
    }
    while (tick < T) {
      tick += 1;
      if (tick === fruitAt) {
        const head = loopAt(tick);
        bursts.push({ x: head.x, y: head.y, color: FRUIT_COLORS[SNAKE_FRUITS[fruitKind % SNAKE_FRUITS.length]], born: now });
        swallows.push(tick);
        ateAt = now;
        fruitAt = tick + 5;
        fruitKind += 1;
      }
    }
  }

  function path(T: number, t: number): SnakePath {
    const cells = Array.from({ length: SNAKE_LEN }, (_, k) => loopAt(T - k));
    const last = loopAt(T - SNAKE_LEN);
    const pts: Point[] = [];
    const ds: number[] = [];
    let dist = 0;
    const add = (p: Point) => {
      const q = pts[pts.length - 1];
      if (q) {
        const step = Math.hypot(p.x - q.x, p.y - q.y);
        if (step < 1e-4) return;
        dist += step;
      }
      pts.push(p);
      ds.push(dist);
    };
    const hv = VECTORS[cells[0].d];
    add({ x: cells[1].x + hv.x * t, y: cells[1].y + hv.y * t });
    const cellDist = [0];
    for (let i = 1; i < cells.length; i += 1) {
      add({ x: cells[i].x, y: cells[i].y });
      cellDist.push(dist);
    }
    const tail = cells[cells.length - 1];
    add({ x: last.x + (tail.x - last.x) * t, y: last.y + (tail.y - last.y) * t });
    return { segs: [{ pts, d: ds }], cellDist, total: dist };
  }

  function render(ctx: CanvasRenderingContext2D, scale: number, size: CanvasSize, now: number) {
    const { width, height, dpr } = size;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const cell = theme.style === "pixel" ? DOTS : fitCell(size);
    const bw = cell * SNAKE_COLS;
    const bh = cell * SNAKE_ROWS;
    const ox = (width - bw) / 2;
    const oy = (height - bh) / 2;
    const corner = Math.min(16, cell * 0.7);
    const cx = (x: number) => ox + (x + 0.5) * cell;
    const cy = (y: number) => oy + (y + 0.5) * cell;

    // The board is painted once into a cache and reused every frame.
    const key = [width, height, dpr, theme.key].join();
    if (key !== groundKey || !ground) {
      ground ??= document.createElement("canvas");
      ground.width = Math.round(width * dpr);
      ground.height = Math.round(height * dpr);
      const b = ground.getContext("2d");
      if (b) {
        b.setTransform(dpr, 0, 0, dpr, 0, 0);
        b.clearRect(0, 0, width, height);
        paintGround(b, theme, ox, oy, cell, SNAKE_COLS, SNAKE_ROWS, corner);
      }
      groundKey = key;
    }
    ctx.drawImage(ground, 0, 0, width, height);

    const T = moving ? Math.floor((now - start) / SNAKE_STEP) + 24 : 24;
    const t = moving ? ((now - start) % SNAKE_STEP) / SNAKE_STEP : 1;
    advance(now, T);

    const fruit = loopAt(fruitAt);
    const kind = SNAKE_FRUITS[fruitKind % SNAKE_FRUITS.length];
    const fx = cx(fruit.x);
    const fy = cy(fruit.y);
    const bob = full ? Math.sin(now / 320) * 0.035 : 0;
    if (theme.style === "pixel") pixelShade(ctx, fx, fy);
    else if (!isPainted(theme.style)) {
      ctx.fillStyle = "rgb(60 40 10 / 0.18)";
      ctx.beginPath();
      ctx.ellipse(fx, fy + cell * 0.38, cell * 0.27, cell * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSnakeFruit(ctx, kind, fx, fy, cell * (isPainted(theme.style) ? 1.06 : 0.9) * (1 + bob));

    // The snake, built the same way as in the game.
    const px = (p: Point) => ({ x: ox + (p.x + 0.5) * cell, y: oy + (p.y + 0.5) * cell });
    const p = path(T, t);
    const { total, cellDist } = p;
    const colors = snakeColors(theme, 0);
    const width72 = cell * 0.72;
    const taper = Math.min(2.2, total * 0.45);
    const neck = total - taper;
    const blobs: { d: number; r: number }[] = [];
    const swallowAt: number[] = [];
    for (let d = neck; d <= total + 1e-6; d += 0.12) blobs.push({ d, r: (width72 / 2) * (1 - 0.5 * ((d - neck) / (taper || 1))) });
    swallows = swallows.filter((n) => T - n + t < total - 0.4);
    for (const n of swallows) {
      const d = T - n + t;
      if (d > 0.6) {
        blobs.push({ d, r: width72 * 0.6 });
        swallowAt.push(d);
      }
    }
    const marks: { d: number; id: number; angle: number }[] = [];
    for (let i = 1; i < SNAKE_LEN; i += 1) {
      if (cellDist[i] >= neck) continue;
      marks.push({ d: cellDist[i], id: T - i + 1000, angle: ANGLES[loopAt(T - i).d] });
    }
    paintSnakeBody(ctx, {
      path: p,
      px,
      cell,
      sections: [{ from: 0, to: total, ghost: false }],
      neck,
      blobs,
      swallows: swallowAt,
      gaps: [],
      marks,
      colors,
      ghost: colors,
      theme,
      now,
      moving,
    });

    const head = px(p.segs[0].pts[0]);
    const from = ANGLES[loopAt(T - 1).d];
    let turn = ANGLES[loopAt(T).d] - from;
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    const ahead = [1, 2].some((k) => (T + k) === fruitAt);
    paintSnakeHead(ctx, {
      x: head.x,
      y: head.y,
      angle: from + turn * (moving ? easeOut(t / 0.45) : 1),
      cell,
      eat: moving ? Math.max(0, 1 - (now - ateAt) / 200) : 0,
      colors,
      theme,
      dead: false,
      hungry: ahead,
      happy: now - ateAt < 320,
      blinking: full && now % 3400 < 120,
      tongue: !ahead && full && now % 2600 < 200,
      dizzy: false,
      worried: false,
      now,
      moving,
      prey: [{ x: fx, y: fy }],
    });

    if (moving) {
      const life = eatLife(theme.effect);
      bursts = bursts.filter((b) => now - b.born < life);
      for (const b of bursts) drawEatEffect(ctx, theme.effect, cx(b.x), cy(b.y), cell, (now - b.born) / life, b.color, full, b.x + b.y, 0.85);
    } else {
      // Still frame: the moment just after a bite, so the eating effect is visible.
      const spot = loopAt(T - 1);
      drawEatEffect(ctx, theme.effect, cx(spot.x), cy(spot.y), cell, 0.3, FRUIT_COLORS.apple, false, 3, 0.85);
    }

    paintRim(ctx, theme, ox, oy, bw, bh, corner, cell, false, null, full ? now : 0);
  }

  return (screen, size, now) => {
    setSnakeArtStyle(theme.style);
    if (theme.style !== "pixel") return render(screen, size.dpr, size, now);
    // Pixel art: drawn on a small screen of 16 dots to a cell, then enlarged with hard edges, as in the game.
    const [w, h] = [(SNAKE_COLS + 2) * DOTS, (SNAKE_ROWS + 2) * DOTS];
    dots ??= dotScreen();
    dots.resize(w, h);
    render(dots.ctx, 1, { width: w, height: h, dpr: 1 }, now);
    const k = (fitCell(size) * size.dpr) / DOTS;
    dots.show(screen, (size.width * size.dpr - w * k) / 2, (size.height * size.dpr - h * k) / 2, w * k, h * k);
  };
}

// ---------------------------------------------------------------------------------------------
// Flutter: the character gliding through a few obstacles.
// ---------------------------------------------------------------------------------------------

const FLUTTER_BIRD_X = 130;
const FLUTTER_TOP = 120;
const FLUTTER_SPEED = 0.156;
const FLUTTER_SPACING = 210;
const FLUTTER_GAPS = [0, -22, 18, -10];

function createFlutterScene(theme: FlutterTheme, effects: MotionLevel, focus: string): Painter {
  const animate = effects !== "off";
  const start = performance.now();
  const birdY = (ms: number) => 385 + Math.sin(ms / 430) * 26;
  const viewH = FLUTTER_H - FLUTTER_TOP;

  return (ctx, size, now) => {
    const ms = animate ? now - start : 900;
    const offset = ms * FLUTTER_SPEED;
    const scale = Math.min(size.width / FLUTTER_W, size.height / viewH);
    ctx.save();
    ctx.translate((size.width - FLUTTER_W * scale) / 2, (size.height - viewH * scale) / 2);
    ctx.scale(scale, scale);
    ctx.translate(0, -FLUTTER_TOP);
    ctx.beginPath();
    ctx.rect(0, FLUTTER_TOP, FLUTTER_W, viewH);
    ctx.clip();

    const scene = flutterScene(theme);
    // The art style's pen, drawing the same parts as in the game.
    const c = scene?.begin?.(ctx) ?? ctx;
    const drawFlyer = scene?.flyer ?? drawCharacter;
    (scene?.sky ?? drawSky)(c, theme, offset, now, animate);
    const first = Math.floor((offset - 330 - PIPE_W) / FLUTTER_SPACING);
    for (let k = first; k < first + 5; k += 1) {
      const x = 330 + k * FLUTTER_SPACING - offset;
      if (x < -PIPE_W || x > FLUTTER_W + PIPE_W) continue;
      const gapY = 385 + FLUTTER_GAPS[((k % 4) + 4) % 4];
      c.save();
      c.translate(x - PIPE_W / 2, 0);
      if (scene) scene.pillars(c, theme, gapY, Math.round(gapY), FLUTTER_GAP, now, animate, 0);
      else drawObstacle(ctx, theme, gapY, Math.round(gapY), now, animate);
      c.restore();
    }
    (scene?.ground ?? drawGround)(c, theme, offset, now, animate, 0);

    // Newest first, like the game's trail; shown subtly when motion is off so it can still be judged.
    const points = Array.from({ length: 52 }, (_, i) => ({ x: FLUTTER_BIRD_X - 6 - i * 2.6, y: birdY(ms - i * 16.7), s: offset - i * 2.6 }));
    (scene?.trail ?? drawTrail)(c, theme, points, now, effects !== "full");

    const y = birdY(ms);
    const beat = (ms % 640) / 640;
    const wing = animate ? Math.cos(Math.min(1, beat * 1.6) * Math.PI * 2) * -0.9 : -0.4;
    c.save();
    c.translate(FLUTTER_BIRD_X, y);
    c.rotate(Math.cos(ms / 430) * 0.28);
    c.scale(1.18, 1.18);
    drawFlyer(c, theme, wing, false, now, animate);
    c.restore();

    // A close-up of the character when that's what is being chosen.
    if (focus === "character") {
      const r = 58;
      const bx = FLUTTER_W - r - 18;
      const by = FLUTTER_TOP + r + 18;
      holdAir(c);
      c.beginPath();
      c.arc(bx, by, r, 0, Math.PI * 2);
      c.fillStyle = withAlpha("#ffffff", 0.82);
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = withAlpha("#1d2433", 0.35);
      c.stroke();
      c.save();
      c.translate(bx, by);
      c.scale(2.3, 2.3);
      drawFlyer(c, theme, wing, false, now, animate);
      c.restore();
    }
    if (scene) scene.front(c, theme, now, animate, effects === "full", undefined, offset);
    else drawFront(ctx, theme, offset, now, animate, effects === "full");
    scene?.end?.(ctx);
    ctx.restore();
  };
}

// ---------------------------------------------------------------------------------------------
// Fruit Slice: fruit thrown up and sliced by the blade, with a bomb now and then.
// ---------------------------------------------------------------------------------------------

const FRUIT_W = 800;
const FRUIT_H = 600;
const FRUIT_GRAVITY = 900;
const FRUIT_CYCLE = 2800;
const BLADE_MS = 190;
const SWIPE_MS = 150;
const PREVIEW_KINDS: FruitKind[] = [
  { skin: "#2f9e57", flesh: "#ff5d6c", radius: 38, leaf: false },
  { skin: "#ff8a1f", flesh: "#ffd08a", radius: 32, leaf: true },
  { skin: "#7b3fa0", flesh: "#f3c76b", radius: 30, leaf: true },
  { skin: "#ff6f7d", flesh: "#ffd5b8", radius: 30, leaf: true },
];

type Body = { kind: FruitKind | null; x: number; y: number; vx: number; vy: number; angle: number; spin: number };
type Piece = Body & { kind: FruitKind; side: 1 | -1; tilt: number };
type Swipe = { from: Point; to: Point; start: number; target: Body; cut: boolean };

function createFruitScene(theme: FruitTheme, effects: MotionLevel): Painter {
  const animate = effects !== "off";
  const full = effects === "full";
  const pixelCanvas = document.createElement("canvas");
  let flyers: Body[] = [];
  let halves: Piece[] = [];
  let particles: JuiceParticle[] = [];
  let splats: JuiceSplat[] = [];
  let trail: { x: number; y: number; t: number }[] = [];
  let swipe: Swipe | null = null;
  let cuts: { at: number; target: Body; mirror: boolean }[] = [];
  const start = performance.now();
  let last = start;
  let cycle = -1;

  function slice(f: Body) {
    if (!f.kind) return;
    const kind = f.kind;
    flyers = flyers.filter((other) => other !== f);
    for (const side of [1, -1] as const) {
      halves.push({ kind, side, x: f.x - side * 2, y: f.y + side * 4, vx: f.vx - side * 56, vy: f.vy * 0.6 - 60 + side * 112, angle: 0.46, spin: side * 1.6, tilt: 0.5 });
    }
    if (animate) particles.push(...juiceBurst(theme, f.x, f.y, kind, full ? 14 : 6, 290));
    splats.push(makeSplat(theme, f.x, f.y, kind));
    if (splats.length > 6) splats.shift();
  }

  if (!animate) {
    // One still moment: a fruit just cut, its juice in the air, the blade's stroke and a bomb.
    const cut: Body = { kind: PREVIEW_KINDS[0], x: 430, y: 330, vx: 0, vy: 0, angle: 0.3, spin: 0 };
    flyers = [
      { kind: PREVIEW_KINDS[1], x: 240, y: 250, vx: 0, vy: 0, angle: -0.4, spin: 0 },
      { kind: null, x: 620, y: 220, vx: 0, vy: 0, angle: 0, spin: 0 },
      cut,
    ];
    slice(cut);
    halves = halves.map((h) => ({ ...h, x: h.x + h.side * 34, y: h.y + 10, angle: h.angle + h.side * 0.5 }));
    particles = juiceBurst(theme, 430, 330, PREVIEW_KINDS[0], 8, 260).map((pt) => ({ ...pt, x: pt.x + pt.vx * 0.12, y: pt.y + pt.vy * 0.12, life: 0.7 }));
  }

  function step(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const c = Math.floor((now - start) / FRUIT_CYCLE);
    if (c !== cycle) {
      cycle = c;
      const at = start + c * FRUIT_CYCLE;
      const a: Body = { kind: PREVIEW_KINDS[(c * 2) % PREVIEW_KINDS.length], x: 300, y: 650, vx: 60, vy: -860, angle: 0, spin: 1.4 };
      const b: Body = { kind: PREVIEW_KINDS[(c * 2 + 1) % PREVIEW_KINDS.length], x: 540, y: 660, vx: -50, vy: -800, angle: 0.5, spin: -1.8 };
      flyers.push(a, b);
      if (c % 2 === 1) flyers.push({ kind: null, x: 690, y: 670, vx: -70, vy: -780, angle: 0, spin: 0.6 });
      cuts = [
        { at: at + 820, target: a, mirror: false },
        { at: at + 1260, target: b, mirror: true },
      ];
    }
    if (!swipe && cuts.length && now >= cuts[0].at) {
      const next = cuts.shift();
      if (next && flyers.includes(next.target)) {
        const t = SWIPE_MS / 2000;
        const mid = { x: next.target.x + next.target.vx * t, y: next.target.y + next.target.vy * t };
        const dx = next.mirror ? -1 : 1;
        swipe = { from: { x: mid.x - 160 * dx, y: mid.y - 80 }, to: { x: mid.x + 160 * dx, y: mid.y + 80 }, start: now, target: next.target, cut: false };
      }
    }
    if (swipe) {
      const u = Math.min(1, (now - swipe.start) / SWIPE_MS);
      trail.push({ x: swipe.from.x + (swipe.to.x - swipe.from.x) * u, y: swipe.from.y + (swipe.to.y - swipe.from.y) * u, t: now });
      if (u >= 0.5 && !swipe.cut) {
        swipe.cut = true;
        slice(swipe.target);
      }
      if (u >= 1) swipe = null;
    }
    for (const f of flyers) {
      f.vy += FRUIT_GRAVITY * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.angle += f.spin * dt;
    }
    flyers = flyers.filter((f) => f.vy < 0 || f.y < FRUIT_H + 80);
    for (const h of halves) {
      h.tilt += dt * 2;
      h.vy += FRUIT_GRAVITY * dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.angle += h.spin * dt;
    }
    halves = halves.filter((h) => h.y < FRUIT_H + 100);
    for (const pt of particles) {
      pt.vy += FRUIT_GRAVITY * pt.g * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.spin * dt;
      pt.life -= dt / pt.span;
    }
    particles = particles.filter((pt) => pt.life > 0);
    for (const s of splats) s.life -= dt / 2.6;
    splats = splats.filter((s) => s.life > 0);
    trail = trail.filter((pt) => now - pt.t < BLADE_MS);
  }

  return (screen, size, now) => {
    if (animate) step(now);
    const { dpr } = size;
    const view = fitWorld(size, FRUIT_W, FRUIT_H);
    screen.save();
    screen.translate(view.x, view.y);
    screen.scale(view.scale, view.scale);
    screen.beginPath();
    screen.rect(0, 0, FRUIT_W, FRUIT_H);
    screen.clip();

    const pixel = theme.style === "pixel";
    const bw = Math.ceil(FRUIT_W / PIXEL_UNIT);
    const bh = Math.ceil(FRUIT_H / PIXEL_UNIT);
    if (pixel && (pixelCanvas.width !== bw || pixelCanvas.height !== bh)) {
      pixelCanvas.width = bw;
      pixelCanvas.height = bh;
    }
    const buffer = pixel ? pixelCanvas.getContext("2d") : null;
    const ctx = buffer ?? screen;
    const scale = buffer ? 1 / PIXEL_UNIT : view.scale * dpr;
    if (buffer) {
      buffer.setTransform(1 / PIXEL_UNIT, 0, 0, 1 / PIXEL_UNIT, 0, 0);
      buffer.imageSmoothingEnabled = false;
    }

    drawBackdrop(ctx, theme, FRUIT_W, FRUIT_H, scale);
    if (animate) drawBackdropMotion(ctx, theme, FRUIT_W, FRUIT_H, now);
    drawSplats(ctx, splats, theme, scale);
    for (const h of halves) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.angle);
      drawHalf(ctx, h.kind, h.side, theme, scale, h.tilt);
      ctx.restore();
    }
    drawJuice(ctx, particles, theme, scale);
    for (const f of flyers) {
      ctx.save();
      ctx.translate(f.x, f.y);
      if (f.kind) {
        ctx.rotate(f.angle);
        drawFruit(ctx, f.kind, theme, scale);
      } else drawBomb(ctx, theme, now, animate, scale);
      ctx.restore();
    }
    const blade = animate ? trail : Array.from({ length: 9 }, (_, i) => ({ x: 300 + i * 32, y: 270 + i * 15, t: now - (8 - i) * 12 }));
    drawBlade(ctx, blade, now, BLADE_MS, theme);

    if (buffer) {
      screen.imageSmoothingEnabled = false;
      screen.drawImage(pixelCanvas, 0, 0, bw * PIXEL_UNIT, bh * PIXEL_UNIT);
      screen.imageSmoothingEnabled = true;
    }
    screen.restore();
  };
}

// ---------------------------------------------------------------------------------------------
// Tower Stacker: a short tower; a block slides in, lands perfectly and sets off the effect.
// ---------------------------------------------------------------------------------------------

const SLAB = 14;
const STACK_PERIOD = 2600;
const STACK_LAND = 700;
const TOWER = [
  { cx: 0, cz: 0, w: 100, d: 100 },
  { cx: 0, cz: 0, w: 100, d: 100 },
  { cx: -4, cz: 0, w: 92, d: 100 },
  { cx: -4, cz: 3, w: 92, d: 94 },
  { cx: -2, cz: 3, w: 88, d: 94 },
];

function createStackerScene(theme: StackerTheme, effects: MotionLevel): Painter {
  const animate = effects !== "off";
  const full = effects === "full";
  const start = performance.now();

  return (ctx, size, now) => {
    const { width: cw, height: ch } = size;
    const clock = animate ? now : 0;
    const top = TOWER[TOWER.length - 1];
    const level = TOWER.length + 1;
    const camera = TOWER.length * SLAB;
    const scale = Math.min(cw / 440, ch / 560) * 1.6;
    const phase = animate ? (now - start) % STACK_PERIOD : STACK_PERIOD - 1;
    const landedAt = now - (phase - STACK_LAND);
    const landed = phase >= STACK_LAND;

    drawScenery(ctx, theme, cw, ch, camera, now, animate);
    ctx.save();
    ctx.translate(cw / 2, ch * 0.5);
    ctx.scale(scale, scale);
    ctx.translate(0, camera);
    ctx.lineJoin = "round";
    if (theme.world || theme.style) snapToPixels(ctx);

    drawPedestal(ctx, theme, true, clock);

    const slabs = TOWER.map((block, i) => ({ ...block, y0: i * SLAB, y1: (i + 1) * SLAB, level: i + 1, flash: 0, alpha: 1, top: !landed && i === TOWER.length - 1 }));
    drawTower(ctx, theme, slabs, scale, clock);

    // The sliding block eases in from the side and lands exactly on top.
    const slide = landed ? 0 : -130 * (1 - easeOut(phase / STACK_LAND));
    const flash = landed && animate ? Math.max(0, 1 - (now - landedAt) / 260) * 0.75 : 0;
    drawBlock(ctx, theme, { cx: top.cx + slide, cz: top.cz, w: top.w, d: top.d, y0: (level - 1) * SLAB, y1: level * SLAB, level, flash, alpha: 1, top: true }, scale, clock);

    if (landed) {
      const duration = perfectDuration(theme);
      const count = full ? 3 : 1;
      for (let i = 0; i < count; i += 1) {
        const ring = { cx: top.cx, cz: top.cz, w: top.w, d: top.d, y: level * SLAB, at: landedAt, delay: i * 90, reach: 23 + i * 6 };
        const t = animate ? (now - landedAt - ring.delay) / duration : 0.35;
        if (t >= 0 && t < 1) drawPerfect(ctx, theme, ring, t, full, scale);
      }
    }
    ctx.restore();
  };
}

// ---------------------------------------------------------------------------------------------
// 2048 and Sudoku: the real boards in miniature, styled by the same CSS as the games.
// ---------------------------------------------------------------------------------------------

const BOARD_2048 = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 0, 2, 0, 4];
const MERGE_SPOTS = [2, 6, 10];

/** `fixed` holds one merge spot (used by picture scripts). */
export function ShopPreview2048({ look, effects, fixed }: { look: GameLook; effects: MotionLevel; fixed?: number }) {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (effects === "off" || fixed !== undefined) return;
    const id = window.setInterval(() => setBeat((b) => b + 1), 1700);
    return () => window.clearInterval(id);
  }, [effects, fixed]);
  const spot = effects === "off" ? -1 : fixed !== undefined ? fixed : MERGE_SPOTS[beat % MERGE_SPOTS.length];
  const boardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Merges throw their pieces on a canvas, as in the game.
  useEffect(() => {
    if (effects !== "full" || spot < 0 || !boardRef.current || !canvasRef.current) return;
    const feel = new Feel2048(boardRef.current, canvasRef.current);
    const id = window.setTimeout(() => {
      const tile = feel.tile(spot);
      if (tile) feel.burst(tile, powerOf(BOARD_2048[spot]), 1, look.merge);
    }, 100);
    return () => {
      window.clearTimeout(id);
      feel.clear();
    };
  }, [beat, effects, look.merge, spot]);

  return (
    <div className="arcade-stage [--stage-h:min(20rem,50dvh)]">
      <div
        ref={boardRef}
        role="img"
        aria-label="2048 board preview"
        className="g2048"
        data-effects={effects}
        data-tiles={look.tiles}
        data-board={look.board}
        data-font={look.font}
        data-merge={look.merge}
        data-style={look.style}
        style={{ "--n": 4 } as CSSProperties}
      >
        {BOARD_2048.map((_, cell) => (
          <div key={cell} aria-hidden className="g2048-cell" style={{ "--r": Math.floor(cell / 4), "--c": cell % 4 } as CSSProperties} />
        ))}
        {BOARD_2048.map((value, i) =>
          value ? (
            <div
              key={i === spot ? `merge-${beat}` : i}
              aria-hidden
              data-id={i}
              {...tileProps(value)}
              className={cn("g2048-tile", i === spot && "is-merged", i === spot && value >= 128 && "is-big")}
              style={{ ...tileProps(value).style, "--r": Math.floor(i / 4), "--c": i % 4 } as CSSProperties}
            >
              <TileFace value={value} />
            </div>
          ) : null,
        )}
        <canvas ref={canvasRef} aria-hidden className="g2048-canvas" />
      </div>
    </div>
  );
}

const SDK_SOLUTION = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";
type SdkCell = { digit: number; given: boolean; notes: number[] };
const SDK_CELLS: SdkCell[] = Array.from({ length: 81 }, (_, i) => {
  const digit = Number(SDK_SOLUTION[i]);
  const m = (i * 37 + 11) % 10;
  if (i === 79) return { digit: 7, given: true, notes: [] };
  if (i === 80) return { digit: 7, given: false, notes: [] };
  if (m < 5) return { digit, given: true, notes: [] };
  if (m < 7) return { digit, given: false, notes: [] };
  if (m < 9) return { digit: 0, given: false, notes: [...new Set([digit, ((digit + 2) % 9) + 1, ...(m === 8 ? [((digit + 5) % 9) + 1] : [])])].sort() };
  return { digit: 0, given: false, notes: [] };
});
const SDK_BAD = new Set([79, 80]);
const SDK_DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Cells whose number finishes something, taken in turn: a box, a row, a column. */
const SDK_FINISH = [
  { cell: 40, kind: "box" },
  { cell: 31, kind: "row" },
  { cell: 39, kind: "col" },
] as const;
const SDK_FILLED = new Set([3, 4, 5].flatMap((i) => Array.from({ length: 9 }, (_, j) => (i < 5 ? [i * 9 + j, j * 9 + i] : [i * 9 + 3 + (j % 3)])).flat()));

function PreviewSudoku({ look, effects, finish }: { look: GameLook; effects: MotionLevel; finish: boolean }) {
  const [selected, setSelected] = useState(40);
  const boardRef = useRef<HTMLDivElement>(null);
  const marksRef = useRef<SVGSVGElement>(null);
  const touchLook = look.finish;
  // Rows, columns and boxes finish over and over while finishing touches are being browsed.
  useEffect(() => {
    if (!finish || effects === "off") return;
    const touch = new SudokuFinish();
    let turn = 0;
    const next = () => {
      if (!boardRef.current || !marksRef.current) return;
      const { cell, kind } = SDK_FINISH[turn++ % SDK_FINISH.length];
      const digit = (at: number) => Number(SDK_SOLUTION[at]);
      touch.attach(boardRef.current, marksRef.current, 9, 3, digit);
      touch.unit(finishedUnits(cell, 9, 3, digit).filter((unit) => unit.kind === kind), cell, touchLook, effects);
    };
    const first = window.setTimeout(next, 350);
    const id = window.setInterval(next, 2100);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
      touch.clear();
    };
  }, [finish, effects, touchLook]);
  const cells = finish ? SDK_CELLS.map((cell, i) => (SDK_FILLED.has(i) ? { digit: Number(SDK_SOLUTION[i]), given: cell.given, notes: [] } : cell)) : SDK_CELLS;
  const row = (i: number) => Math.floor(i / 9);
  const col = (i: number) => i % 9;
  const box = (i: number) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3);
  const selectedDigit = cells[selected].digit;

  return (
    // The game always plays on its own light paper, whatever the site theme is.
    <div data-game-skin="sudoku" className="arcade-stage rounded-xl [--stage-h:min(20rem,50dvh)]" style={{ background: "var(--background)" }}>
      <SudokuPencil />
      <div
        ref={boardRef}
        role="group"
        aria-label="Sudoku board preview. Pick a cell to see the highlights."
        className="sdk absolute inset-0 grid grid-cols-9 grid-rows-9 overflow-hidden select-none"
        data-effects={effects}
        data-theme={look.theme}
        data-font={look.font}
        data-grid={look.grid}
        data-highlight={look.highlight}
        data-style={look.style}
      >
        {cells.map((cell, i) => {
          const r = row(i);
          const c = col(i);
          const isSelected = i === selected;
          const across = Math.abs(c - col(selected));
          const down = Math.abs(r - row(selected));
          const peer = isSelected ? undefined : down === 0 ? "row" : across === 0 ? "col" : box(i) === box(selected) ? "box" : undefined;
          const same = !isSelected && cell.digit !== 0 && cell.digit === selectedDigit;
          return (
            <button
              key={i}
              type="button"
              tabIndex={isSelected ? 0 : -1}
              aria-label={`Row ${r + 1}, column ${c + 1}`}
              aria-pressed={isSelected}
              onClick={() => setSelected(i)}
              className="sdk-cell relative grid place-items-center leading-none tabular-nums outline-none"
              data-r={c < 8 ? (c % 3 === 2 ? "box" : "cell") : undefined}
              data-b={r < 8 ? (r % 3 === 2 ? "box" : "cell") : undefined}
              data-l={c > 0 && c % 3 === 0 ? "box" : undefined}
              data-t={r > 0 && r % 3 === 0 ? "box" : undefined}
              data-bc={c % 3}
              data-br={r % 3}
              data-alt={(Math.floor(r / 3) + Math.floor(c / 3)) % 2 || undefined}
              data-given={cell.given || undefined}
              data-peer={peer}
              style={peer ? ({ "--d": Math.max(across, down) } as CSSProperties) : undefined}
              data-same={same || undefined}
              data-bad={SDK_BAD.has(i) || undefined}
              data-sel={isSelected || undefined}
            >
              {cell.digit ? (
                <span className="sdk-digit">{cell.digit}</span>
              ) : cell.notes.length ? (
                <span aria-hidden className="sdk-notes grid size-full grid-cols-3 grid-rows-3 p-[0.4cqi]">
                  {SDK_DIGITS.map((d) => (
                    <span key={d} className="grid place-items-center" data-hit={d === selectedDigit || undefined}>
                      {cell.notes.includes(d) ? d : ""}
                    </span>
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
        <svg ref={marksRef} aria-hidden className="sdk-marks" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Gem Chase: the gem sweeps a row of glimmers while the shades drift below.
// ---------------------------------------------------------------------------------------------

const GEM_MAZE = ["###########", "#.........#", "#.##.#.##.#", "#....#....#", "#.##.#.##.#", "#.........#", "###########"].map((row) => row.split(""));
const GEM_COLS = GEM_MAZE[0].length;
const GEM_ROWS = GEM_MAZE.length;
const GEM_LAP = 2600;
const gemSolid = (x: number, y: number) => (GEM_MAZE[y]?.[x] ?? "#") === "#";

/** World units per tile that the worlds are drawn in. */
const WORLD_TILE = 24;

/** The same lap for an art style or a world, which draw the whole scene themselves. */
function drawSceneLap(ctx: CanvasRenderingContext2D, theme: GemChaseTheme, scene: GemScene, maze: HTMLCanvasElement, t: number, now: number, animate: boolean) {
  const at = (x: number, y: number) => ({ x: (x + 0.5) * WORLD_TILE, y: (y + 0.5) * WORLD_TILE });
  const gemX = 1 + t * 8;
  const grid = GEM_MAZE.map((row, y) => row.map((c, x) => (c !== "." || (y === 1 && x <= gemX) ? c.replace(".", "_") : y === 1 && x === 9 ? "o" : c)));
  const shades = theme.shades.map((color, id) => ({ id, ...at(1 + ((((8 - t * 8 + id * 2) % 8) + 8) % 8), 5), r: WORLD_TILE * 0.42, color, dir: "left" as const, frightened: false, flashing: false }));
  const gem = { ...at(gemX, 1), r: WORLD_TILE * 0.42, dir: "right" as const, open: animate ? 0.12 + Math.abs(Math.sin(now / 90)) * 0.45 : 0.4, moving: animate, colors: theme.gem };
  const setting = { grid, tile: WORLD_TILE, gem, shades, accent: theme.accent };
  if (scene.under) scene.under(ctx, setting, maze, now, animate);
  else blit(ctx, maze, 0, 0, GEM_COLS * WORLD_TILE, GEM_ROWS * WORLD_TILE);
  grid.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c === "." || c === "o") scene[c === "." ? "glimmer" : "prism"](ctx, at(x, y).x, at(x, y).y, now, animate);
    }),
  );
  for (const shade of shades) scene.shade(ctx, shade, now, animate);
  scene.gem(ctx, gem, now, animate);
  scene.over?.(ctx, setting, now, animate);
  const colors = theme.collect.colors ?? [theme.maze.glimmer];
  const spark = scene.spark ?? drawSpark;
  for (let x = 1; x <= 9 && animate; x += 1) {
    const age = (gemX - x) / 1.6;
    if (age < 0 || age >= 1) continue;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + x;
      const d = WORLD_TILE * (0.15 + easeOut(age) * 0.7);
      spark(ctx, theme.collect.shape, at(x, 1).x + Math.cos(a) * d, at(x, 1).y + Math.sin(a) * d, WORLD_TILE * 0.09, colors[i % colors.length], age, a);
    }
  }
}

function createGemChaseScene(theme: GemChaseTheme, effects: MotionLevel): Painter {
  const animate = effects !== "off";
  const start = performance.now();
  let maze: HTMLCanvasElement | null = null;
  let mazeKey = "";

  return (ctx, size, now) => {
    const { width: cw, height: ch, dpr } = size;
    const tile = Math.min(cw / GEM_COLS, ch / GEM_ROWS);
    const ox = (cw - tile * GEM_COLS) / 2;
    const oy = (ch - tile * GEM_ROWS) / 2;
    const key = `${cw}x${ch}@${dpr}`;
    if (!maze || mazeKey !== key) {
      maze = document.createElement("canvas");
      // An art style or world gets just the maze, dot for dot; the default look is painted on the whole card.
      maze.width = theme.scene ? Math.round(tile * GEM_COLS * dpr) : Math.ceil(cw * dpr);
      maze.height = theme.scene ? Math.round(tile * GEM_ROWS * dpr) : Math.ceil(ch * dpr);
      const g = maze.getContext("2d");
      if (g) {
        g.scale(dpr, dpr);
        if (!theme.scene) g.translate(ox, oy);
        const unit = theme.scene ? WORLD_TILE : 20;
        g.scale(tile / unit, tile / unit);
        if (theme.scene) theme.scene.paint(g, GEM_MAZE, WORLD_TILE, theme.accent);
        else paintMaze(g, GEM_MAZE, 20, theme.maze, theme.maze.wall, gemSolid);
      }
      mazeKey = key;
    }
    ctx.fillStyle = theme.maze.background;
    ctx.fillRect(0, 0, cw, ch);
    if (!theme.scene) ctx.drawImage(maze, 0, 0, cw, ch);

    const t = animate ? ((now - start) % GEM_LAP) / GEM_LAP : 0.45;
    const gemX = 1 + t * 8;
    if (theme.scene) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(tile / WORLD_TILE, tile / WORLD_TILE);
      drawSceneLap(ctx, theme, theme.scene, maze, t, now, animate);
      ctx.restore();
      return;
    }
    const at = (x: number, y: number) => ({ x: ox + (x + 0.5) * tile, y: oy + (y + 0.5) * tile });
    GEM_MAZE.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c !== "." || (y === 1 && x <= gemX)) return;
        const p = at(x, y);
        drawGlimmer(ctx, p.x, p.y, tile * 0.12, theme.maze.glimmer);
      }),
    );

    // Collection bursts for the glimmers the gem just picked up.
    const colors = theme.collect.colors ?? [theme.maze.glimmer];
    ctx.globalCompositeOperation = "lighter";
    for (let x = 1; x <= 9; x += 1) {
      const age = (gemX - x) / 1.6;
      if (!animate || age < 0 || age >= 1) continue;
      const p = at(x, 1);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + x;
        const d = tile * (0.15 + easeOut(age) * 0.7);
        drawSpark(ctx, theme.collect.shape, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, tile * 0.09, colors[i % colors.length], age, a);
      }
    }
    ctx.globalCompositeOperation = "source-over";

    const gem = at(gemX, 1);
    ctx.save();
    ctx.translate(gem.x, gem.y);
    drawGemBody(ctx, theme, tile * 0.38, animate ? 0.12 + Math.abs(Math.sin(now / 90)) * 0.45 : 0.4, now, animate);
    ctx.restore();

    theme.shades.forEach((color, i) => {
      const x = 1 + ((((8 - t * 8 + i * 2) % 8) + 8) % 8);
      const p = at(x, 5);
      const r = tile * 0.36;
      drawShadeBody(ctx, p.x, p.y, r, color, animate ? Math.sin(now / 120 + i) * r * 0.12 : 0, animate, theme.shadeKind);
      for (const side of [-1, 1]) {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(p.x + side * r * 0.35, p.y - r * 0.2, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1b1530";
        ctx.beginPath();
        ctx.arc(p.x + side * r * 0.35 - r * 0.08, p.y - r * 0.2, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  };
}

// ---------------------------------------------------------------------------------------------
// Space Blaster: the ship strafes below a boss, firing through the sector backdrop.
// ---------------------------------------------------------------------------------------------

const BLAST_W = 400;
const BLAST_H = 300;
const BLAST_SHOT = 350;
const BLAST_FLIGHT = 1400;

function createBlasterScene(theme: BlasterTheme, effects: MotionLevel): Painter {
  const animate = effects !== "off";
  const start = performance.now();
  let nebula: HTMLCanvasElement | null = null;
  let nebulaKey = "";
  const shipX = (time: number) => BLAST_W / 2 + Math.sin(time / 700) * 70;

  return (screen, size, now) => {
    let ctx = screen;
    const { width: cw, height: ch } = size;
    const world = theme.world;
    if (world) {
      const s = Math.min(cw / BLAST_W, ch / BLAST_H);
      const [left, top] = [(cw / s - BLAST_W) / 2, (ch / s - BLAST_H) / 2];
      const time = animate ? now - start : 900;
      const tier = theme.weapon.tiers[Math.floor(time / 2400) % 3];
      const placed = (x: number, y: number, scale: number, paint: () => void) => {
        ctx.save();
        ctx.translate(left + x, top + y);
        ctx.scale(scale, scale);
        paint();
        ctx.restore();
      };
      ctx.save();
      ctx.scale(s, s);
      ctx = world.begin?.(screen) ?? screen;
      world.back(ctx, cw / s, ch / s, time * 0.08, theme.accent, now, animate);
      placed(BLAST_W / 2, 66, 0.62, () => world.boss(ctx, theme.sector.core, false, now));
      placed(BLAST_W * 0.14, 128, 0.62, () => world.rock(ctx, { r: 28, angle: time / 1400, molten: false, seed: 0.3 }, false, now));
      placed(BLAST_W * 0.86, 132, 0.8, () => world.raider(ctx, false, now));
      for (let k = 0; k < BLAST_FLIGHT / BLAST_SHOT; k += 1) {
        const fired = time - ((time % BLAST_SHOT) + k * BLAST_SHOT);
        placed(shipX(fired), 222 - ((time - fired) / BLAST_FLIGHT) * 150, 1, () => world.shot(ctx, tier, theme.weapon.core, theme.weapon.length, false));
      }
      placed(BLAST_W * 0.72, 176, 1, () => world.enemyShot(ctx, 4.5, "#ff6b6b", now));
      // Styles draw the exhaust their own way as well.
      const flame = flameColor(theme.trail, false, now);
      const { extra, sparks } = theme.trail;
      for (let i = 1; world.particle && i < 6; i += 1) {
        const x = left + shipX(time - i * 45);
        const base = { x, y: top + 256 + i * 9, vx: 0, vy: 160, max: 1, life: 1 - i / 7, angle: i };
        for (const side of [-6, 6]) world.particle(ctx, { ...base, x: x + side, kind: "glow", size: 5, color: flame }, false);
        if (sparks) world.particle(ctx, { ...base, x: x + Math.sin(i * 2) * 8, kind: "spark", size: 1.5, color: "#ffffff" }, false);
        if (extra && (extra.kind !== "ring" || i % 2)) world.particle(ctx, { ...base, x: extra.kind === "ring" ? x : x + Math.sin(i * 2.1) * 8, kind: extra.kind, size: extra.kind === "ring" ? 13 : extra.kind === "smoke" ? 5 : 1.8, color: extra.colors[i % extra.colors.length] }, extra.kind === "smoke");
      }
      placed(shipX(time), 236, 1, () => world.ship(ctx, theme.hull, flame, Math.cos(time / 700) * 0.6, now, animate));
      ctx = screen;
      world.over(ctx, cw / s, ch / s, now, animate);
      ctx.restore();
      return;
    }
    if (!nebula || nebulaKey !== `${cw}x${ch}`) {
      nebula = paintNebula(theme.sector, cw, ch);
      nebulaKey = `${cw}x${ch}`;
    }
    const elapsed = animate ? now - start : 900;
    const scroll = (elapsed * 0.03) % ch;
    ctx.drawImage(nebula, 0, scroll - ch, cw, ch);
    ctx.drawImage(nebula, 0, scroll, cw, ch);

    const s = Math.min(cw / BLAST_W, ch / BLAST_H);
    ctx.save();
    ctx.translate((cw - BLAST_W * s) / 2, (ch - BLAST_H * s) / 2);
    ctx.scale(s, s);

    ctx.save();
    ctx.translate(BLAST_W / 2, 66);
    ctx.scale(0.62, 0.62);
    drawBossBody(ctx, theme.sector, false, false, now);
    ctx.restore();

    // Shots cycle through the three upgrade tiers so every weapon color shows.
    const tier = Math.floor(elapsed / 2400) % 3;
    for (let k = 0; k < BLAST_FLIGHT / BLAST_SHOT; k += 1) {
      const fired = elapsed - ((elapsed % BLAST_SHOT) + k * BLAST_SHOT);
      const age = (elapsed - fired) / BLAST_FLIGHT;
      drawLaser(ctx, theme.weapon, shipX(fired), 222 - age * 150, theme.weapon.tiers[tier]);
    }

    const x = shipX(elapsed);
    const flame = flameColor(theme.trail, false, now);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 1; i < 6; i += 1) {
      const trailX = shipX(elapsed - i * 45);
      glow(ctx, trailX - 6, 254 + i * 8, 6 - i * 0.8, flame, 0.6 - i * 0.1);
      glow(ctx, trailX + 6, 254 + i * 8, 6 - i * 0.8, flame, 0.6 - i * 0.1);
      if (theme.trail.sparks && animate) {
        ctx.fillStyle = withAlpha("#ffffff", 0.7 - i * 0.12);
        ctx.fillRect(trailX + Math.sin(now / 50 + i * 2) * 8, 256 + i * 9, 1.5, 1.5);
      }
      const extra = theme.trail.extra;
      if (extra) {
        const color = extra.colors[i % extra.colors.length];
        const k = 1 - i / 6;
        if (extra.kind === "ring") {
          ctx.strokeStyle = withAlpha(color, k * 0.8);
          ctx.lineWidth = 1 + k * 2;
          ctx.beginPath();
          ctx.arc(trailX, 258 + i * 10, 4 + i * 2.2, 0, Math.PI * 2);
          ctx.stroke();
        } else if (extra.kind === "smoke") {
          ctx.globalCompositeOperation = "source-over";
          ctx.fillStyle = withAlpha(color, 0.4 * k);
          ctx.beginPath();
          ctx.arc(trailX + Math.sin(i * 2.3) * 4, 262 + i * 10, 3 + i * 1.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = "lighter";
        } else {
          ctx.fillStyle = withAlpha(color, k);
          ctx.fillRect(trailX + Math.sin((animate ? now / 60 : 0) + i * 2.1) * 9, 258 + i * 9, 2, 2);
        }
      }
    }
    ctx.globalCompositeOperation = "source-over";

    ctx.save();
    ctx.translate(x, 236);
    drawShipBody(ctx, theme, Math.cos(elapsed / 700) * 0.6, flame, now, animate);
    ctx.restore();
    ctx.restore();
  };
}

// ---------------------------------------------------------------------------------------------
// Logic puzzles: tiny solved-in-a-loop boards using the same classes as the games.
// ---------------------------------------------------------------------------------------------

function usePreviewBeat(effects: MotionLevel) {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (effects === "off") return;
    const id = window.setInterval(() => setBeat((b) => b + 1), 900);
    return () => window.clearInterval(id);
  }, [effects]);
  return beat;
}

function PuzzleStage({ game, look, effects, celebrate, children }: { game: ShopGame; look: GameLook; effects: MotionLevel; celebrate?: Celebration | false; children: ReactNode }) {
  return (
    <div data-game-skin={game} className="rounded-xl p-4">
      <div {...lookAttributes(look)} className="relative mx-auto w-full max-w-[16rem]">
        {children}
        {celebrate && effects !== "off" ? <PuzzleCelebration kind={celebrate} /> : null}
      </div>
    </div>
  );
}

const gridOf = (n: number): CSSProperties => ({ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${n}, minmax(0, 1fr))` });
/** Placed steps out of `total`: grows by one per beat, then holds the solved board for a few beats. */
const stepsAt = (beat: number, total: number, effects: MotionLevel, hold = 4) => (effects === "off" ? total : Math.min(total, (beat % (total + hold)) + 1));

const ZIP_N = 5;
const ZIP_PATH = Array.from({ length: ZIP_N * ZIP_N }, (_, i) => {
  const r = Math.floor(i / ZIP_N);
  const k = i % ZIP_N;
  return r * ZIP_N + (r % 2 ? ZIP_N - 1 - k : k);
});
const ZIP_NUMBERS = new Map([0, 8, 16, 24].map((step, i) => [ZIP_PATH[step], { step, number: i + 1 }]));

function PreviewZip({ look, effects }: { look: GameLook; effects: MotionLevel }) {
  const beat = usePreviewBeat(effects);
  const total = ZIP_PATH.length;
  const steps = stepsAt(Math.floor(beat * 2.5), total, effects, 10);
  const solved = steps === total;
  const trailColor = zipTrail(look);
  const point = (cell: number) => ({ x: (cell % ZIP_N) + 0.5, y: Math.floor(cell / ZIP_N) + 0.5 });
  const path = ZIP_PATH.slice(0, steps);
  const art = zipHasArt(look.style) ? look.style : null;
  return (
    <PuzzleStage game="zip" look={look} effects={effects} celebrate={solved && CELEBRATIONS[look.finish ?? ""]}>
      <div role="img" aria-label="Zip board preview" className={cn("puzzle-board zip-board relative aspect-square w-full", solved && "puzzle-board-solved zip-solved", effects !== "off" && "zip-fx")}>
        {art ? <ZipArtGround style={art} /> : null}
        <div aria-hidden className="grid size-full" style={gridOf(ZIP_N)}>
          {ZIP_PATH.map((_, cell) => {
            const index = path.indexOf(cell);
            return <div key={cell} className={cn("zip-cell", index >= 0 && "zip-cell-on")} style={index >= 0 ? ({ "--zip-tint": trailColor(index / (total - 1)), "--zip-i": index } as CSSProperties) : undefined} />;
          })}
        </div>
        <svg aria-hidden viewBox={`0 0 ${ZIP_N} ${ZIP_N}`} className="pointer-events-none absolute inset-0 size-full">
          {art ? (
            <>
              {[...ZIP_NUMBERS.keys()].map((cell) => <ZipArtSeat key={cell} style={art} {...point(cell)} />)}
              <ZipArtTrail style={art} points={path.map(point)} color={(index) => trailColor(index / (total - 1))} />
            </>
          ) : (
            <>
              <polyline points={path.map((cell) => `${point(cell).x},${point(cell).y}`).join(" ")} className="zip-path-glow" />
              {path.slice(1).map((cell, index) => {
                const a = point(path[index]);
                const b = point(cell);
                return <line key={cell} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={trailColor((index + 1) / (total - 1))} className="zip-path" />;
              })}
            </>
          )}
          {[...ZIP_NUMBERS].map(([cell, { step, number }]) => (
            <g key={cell} transform={`translate(${point(cell).x} ${point(cell).y})`}>
              <ZipMarker shape={look.marker} number={number} on={step < steps} />
            </g>
          ))}
        </svg>
      </div>
    </PuzzleStage>
  );
}

const PATCHES_N = 5;
const PATCHES = [
  { r: 0, c: 0, h: 2, w: 2, clue: [0, 0] },
  { r: 0, c: 2, h: 1, w: 3, clue: [0, 3] },
  { r: 1, c: 2, h: 2, w: 3, clue: [2, 4] },
  { r: 2, c: 0, h: 3, w: 2, clue: [3, 1] },
  { r: 3, c: 2, h: 2, w: 3, clue: [4, 2] },
];
const pct = (v: number) => `${(v / PATCHES_N) * 100}%`;

function PreviewPatches({ look, effects }: { look: GameLook; effects: MotionLevel }) {
  const beat = usePreviewBeat(effects);
  const placed = stepsAt(beat, PATCHES.length, effects);
  const solved = placed === PATCHES.length;
  const palette = patchColors(look);
  return (
    <PuzzleStage game="patches" look={look} effects={effects} celebrate={solved && CELEBRATIONS[look.effect ?? ""]}>
      <div role="img" aria-label="Patches board preview" className={cn("puzzle-board patches-board relative aspect-square w-full", solved && "puzzle-board-solved patches-solved", effects !== "off" && "patches-fx")}>
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {PATCHES.slice(0, placed).map((patch, index) => (
            <div key={index} className="patch" data-lot={index % 10} style={{ left: pct(patch.c), top: pct(patch.r), width: pct(patch.w), height: pct(patch.h), "--patch-i": index, "--patch": palette[index % palette.length] } as CSSProperties} />
          ))}
        </div>
        <div aria-hidden className="relative grid size-full" style={gridOf(PATCHES_N)}>
          {Array.from({ length: PATCHES_N * PATCHES_N }, (_, cell) => {
            const index = PATCHES.findIndex((patch) => patch.clue[0] * PATCHES_N + patch.clue[1] === cell);
            return (
              <div key={cell} className="patches-cell grid place-items-center">
                {index >= 0 ? (
                  <span className={cn("patches-clue flex flex-col items-center justify-center leading-none", index < placed && "patches-clue-done")}>
                    <span className="text-[clamp(0.9rem,4.5cqi,1.4rem)] font-bold tabular-nums">{PATCHES[index].h * PATCHES[index].w}</span>
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </PuzzleStage>
  );
}

const TANGO_N = 4;
const TANGO_BOARD = "SMMSMSSMSMSMMSMS";
const TANGO_GIVEN = new Set([0, 5, 10, 15]);
const TANGO_ORDER = [...TANGO_GIVEN, ...Array.from({ length: 16 }, (_, i) => i).filter((i) => !TANGO_GIVEN.has(i))];

function PreviewTango({ look, effects }: { look: GameLook; effects: MotionLevel }) {
  const beat = usePreviewBeat(effects);
  const filled = TANGO_GIVEN.size + stepsAt(beat, TANGO_ORDER.length - TANGO_GIVEN.size, effects);
  const solved = filled === TANGO_ORDER.length;
  const shown = new Set(TANGO_ORDER.slice(0, filled));
  return (
    <PuzzleStage game="tango" look={look} effects={effects} celebrate={solved && CELEBRATIONS[look.finish ?? ""]}>
      <div role="img" aria-label="Tango board preview" className={cn("puzzle-board tango-board relative aspect-square w-full", solved && "puzzle-board-solved tango-solved", effects !== "off" && "tango-fx")}>
        {look.style === "glass" ? <TangoDefs /> : null}
        <div aria-hidden className="grid size-full gap-1" style={gridOf(TANGO_N)}>
          {Array.from({ length: TANGO_N * TANGO_N }, (_, cell) => {
            const sun = TANGO_BOARD[cell] === "S";
            const on = shown.has(cell);
            return (
              <div
                key={cell}
                className={cn("puzzle-cell tango-cell relative grid place-items-center overflow-hidden rounded-md", on && (sun ? "tango-cell-sun" : "tango-cell-moon"), TANGO_GIVEN.has(cell) && "puzzle-cell-given")}
                style={{ "--tango-d": Math.floor(cell / TANGO_N) + (cell % TANGO_N) } as CSSProperties}
              >
                <span className="tango-scene" />
                {on ? (
                  <span className={cn("tango-mark col-start-1 row-start-1 grid size-full place-items-center", sun ? "tango-mark-sun" : "tango-mark-moon")}>
                    <TangoSymbol side={sun ? "sun" : "moon"} pair={look.icons} className={sun ? "size-[62%] text-[var(--tango-sun)]" : "size-[58%] text-[var(--tango-moon)]"} />
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </PuzzleStage>
  );
}

const QUEENS_N = 5;
const QUEENS_REGIONS = [0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 2, 3, 3, 4, 4, 2, 3, 3, 4, 4];
const QUEENS_CROWNS = [1, 8, 10, 17, 24];

function PreviewQueens({ look, effects }: { look: GameLook; effects: MotionLevel }) {
  const beat = usePreviewBeat(effects);
  const placed = stepsAt(beat, QUEENS_CROWNS.length, effects);
  const solved = placed === QUEENS_CROWNS.length;
  const crowns = new Set(QUEENS_CROWNS.slice(0, placed));
  const colors = queensRegionColors(look);
  const edge = (cell: number, other: number | null) => other === null || QUEENS_REGIONS[other] !== QUEENS_REGIONS[cell];
  return (
    <PuzzleStage game="queens" look={look} effects={effects} celebrate={solved && CELEBRATIONS[look.effect ?? ""]}>
      <QueensDefs />
      <div role="img" aria-label="Queens board preview" className={cn("puzzle-board queens-board grid aspect-square w-full overflow-hidden rounded-xl", solved && "puzzle-board-solved queens-solved", effects !== "off" && "queens-fx")} style={{ ...gridOf(QUEENS_N), "--queens-n": QUEENS_N } as CSSProperties}>
        <QueensScene design={look.style} size={QUEENS_N} regions={QUEENS_REGIONS} colors={colors} />
        {QUEENS_REGIONS.map((region, cell) => {
          const r = Math.floor(cell / QUEENS_N);
          const c = cell % QUEENS_N;
          return (
            <div
              key={cell}
              className={cn("queens-cell relative grid place-items-center", `queens-region-${region % 5}`)}
              style={
                {
                  backgroundColor: colors[region % colors.length],
                  borderTopWidth: edge(cell, r > 0 ? cell - QUEENS_N : null) ? 2 : 0.5,
                  borderLeftWidth: edge(cell, c > 0 ? cell - 1 : null) ? 2 : 0.5,
                  borderRightWidth: edge(cell, c < QUEENS_N - 1 ? cell + 1 : null) ? 2 : 0.5,
                  borderBottomWidth: edge(cell, r < QUEENS_N - 1 ? cell + QUEENS_N : null) ? 2 : 0.5,
                  "--queens-d": r + c,
                } as CSSProperties
              }
            >
              {crowns.has(cell) ? <QueensCrown design={look.crown} className="queens-crown size-[64%]" /> : null}
            </div>
          );
        })}
      </div>
    </PuzzleStage>
  );
}

// ---------------------------------------------------------------------------------------------
// Paper Trails: your piece leaves its land, loops out and closes the trail to claim the paper inside.
// ---------------------------------------------------------------------------------------------

const PT_COLS = 16;
const PT_ROWS = 10;
const PT_CYCLE = 4600;
const PT_TRAVEL = 0.62;
/** The loop, in cells: out of your land, around, and back in. */
const PT_LOOP = [
  { x: 4.5, y: 4.5 },
  { x: 6.5, y: 3.2 },
  { x: 9.6, y: 2.6 },
  { x: 11.2, y: 4.6 },
  { x: 10.4, y: 7.6 },
  { x: 7.4, y: 8.4 },
  { x: 4.6, y: 6.6 },
];

function insidePolygon(x: number, y: number, polygon: readonly { x: number; y: number }[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function createPaperTrailsScene(theme: PaperTrailsTheme, effects: MotionLevel): Painter {
  const animate = effects !== "off";
  const owners = new Int8Array(PT_COLS * PT_ROWS).fill(-1);
  for (let y = 0; y < PT_ROWS; y += 1) {
    for (let x = 0; x < PT_COLS; x += 1) {
      if (Math.hypot(x + 0.5 - 3.2, y + 0.5 - 5.2) < 2.7) owners[y * PT_COLS + x] = 0;
      else if (x >= 12 && y <= 4) owners[y * PT_COLS + x] = 1;
      else if (x >= 13 && y >= 6) owners[y * PT_COLS + x] = 2;
    }
  }
  const grown = Int8Array.from(owners);
  const gained = new Uint8Array(owners.length);
  for (let i = 0; i < owners.length; i += 1) {
    if (grown[i] === -1 && insidePolygon((i % PT_COLS) + 0.5, Math.floor(i / PT_COLS) + 0.5, PT_LOOP)) {
      grown[i] = 0;
      gained[i] = 1;
    }
  }
  const bots = botSkins(theme.skin);
  const before = territoryPath(owners, PT_COLS, PT_ROWS, 0)!;
  const after = territoryPath(grown, PT_COLS, PT_ROWS, 0)!;
  const flash = maskPath(gained, PT_COLS, PT_ROWS);
  const rivals = [1, 2].map((id) => ({ path: territoryPath(owners, PT_COLS, PT_ROWS, id)!, skin: bots[id - 1], pattern: "" as const }));
  const lengths = PT_LOOP.map((p, i) => (i === 0 ? 0 : Math.hypot(p.x - PT_LOOP[i - 1].x, p.y - PT_LOOP[i - 1].y)));
  const total = lengths.reduce((sum, len) => sum + len, 0);
  let scraps: Scrap[] = [];
  let burstCycle = -1;
  let last = 0;

  /** The loop drawn so far at progress t (0–1), plus the head and its heading. */
  function along(t: number) {
    let left = t * total;
    const points = [PT_LOOP[0]];
    for (let i = 1; i < PT_LOOP.length; i += 1) {
      const a = PT_LOOP[i - 1];
      const b = PT_LOOP[i];
      if (left >= lengths[i]) {
        points.push(b);
        left -= lengths[i];
        continue;
      }
      const k = left / lengths[i];
      const head = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      points.push(head);
      return { points, head, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    const end = PT_LOOP[PT_LOOP.length - 1];
    const prev = PT_LOOP[PT_LOOP.length - 2];
    return { points, head: end, angle: Math.atan2(end.y - prev.y, end.x - prev.x) };
  }

  return (ctx, size, now) => {
    const { width, height } = size;
    const view = fitWorld(size, PT_COLS + 0.6, PT_ROWS + 0.6);
    const cycle = animate ? Math.floor(now / PT_CYCLE) : 0;
    const phase = animate ? (now % PT_CYCLE) / PT_CYCLE : 0.45;
    const travel = Math.min(1, phase / PT_TRAVEL);
    const captured = phase >= PT_TRAVEL;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const style = theme.style;
    ctx.fillStyle = style.margin;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(view.x + 0.3 * view.scale, view.y + 0.3 * view.scale);
    ctx.scale(view.scale, view.scale);
    drawArena(ctx, style, PT_COLS, PT_ROWS, { x0: 0, y0: 0, x1: PT_COLS, y1: PT_ROWS });
    drawLands(ctx, style, [...rivals, { path: captured ? after : before, skin: theme.skin, pattern: theme.pattern }]);
    if (captured && animate) {
      const t = (phase - PT_TRAVEL) / 0.2;
      if (t < 1) drawCaptureFlash(ctx, style, flash, t);
      if (burstCycle !== cycle) {
        burstCycle = cycle;
        scraps.push(...scrapBurst(8, 5.6, [theme.skin.color, theme.skin.light, theme.skin.dark], effects === "full" ? 22 : 10, 6));
      }
    }
    scraps = stepScraps(scraps, dt);
    const { points, head, angle } = along(captured ? 1 : travel);
    if (!captured) drawPaperTrail(ctx, style, theme.skin, theme.trail, points, now, animate, 7);
    if (animate) drawScraps(ctx, style, scraps);
    drawPiece(ctx, style, bots[0], 13.6, 2.4, Math.PI * 0.8, now, animate);
    drawLabel(ctx, style, bots[0], 13.6, 2.4, "Doodle", true);
    drawPiece(ctx, style, theme.skin, head.x, head.y, angle, now, animate);
    ctx.restore();
  };
}

// ---------------------------------------------------------------------------------------------

const ASPECT: Record<ShopGame, string> = {
  snake: "aspect-[7/5]",
  "2048": "",
  flutter: "aspect-[12/13] max-w-[22rem]",
  sudoku: "",
  "fruit-slice": "aspect-[4/3]",
  stacker: "aspect-[4/3]",
  "gem-chase": "aspect-[11/7]",
  "space-blaster": "aspect-[4/3]",
  zip: "",
  patches: "",
  tango: "",
  queens: "",
  "paper-trails": "aspect-[8/5]",
  "front-wars": "aspect-[8/5]",
  "blank-atlas": "",
  "the-ascent": "",
  sumbreak: "",
  "who-am-i": "",
  "guess-the": "",
};

/** A live preview of a game with the given look; `focus` is the category being browsed. */
export function CosmeticPreview({ game, look, focus, effects }: { game: ShopGame; look: GameLook; focus: string; effects: MotionLevel }) {
  if (game === "2048") return <ShopPreview2048 look={look} effects={effects} />;
  if (game === "sudoku") return <PreviewSudoku look={look} effects={effects} finish={focus === "finish"} />;
  if (game === "zip") return <PreviewZip look={look} effects={effects} />;
  if (game === "patches") return <PreviewPatches look={look} effects={effects} />;
  if (game === "tango") return <PreviewTango look={look} effects={effects} />;
  if (game === "queens") return <PreviewQueens look={look} effects={effects} />;
  if (game === "blank-atlas") return <DescentPreview look={look} effects={effects} />;
  if (game === "the-ascent") return <AscentPreview look={look} effects={effects} />;
  if (game === "sumbreak") return <SumbreakPreview look={look} effects={effects} />;
  if (game === "who-am-i") return <WhoAmIPreview look={look} effects={effects} />;
  if (game === "guess-the") return <GuessThePreview look={look} effects={effects} />;
  const key = `${JSON.stringify(look)}|${effects}|${game === "flutter" ? focus : ""}`;
  const create = (): Painter => {
    if (game === "snake") return createSnakeScene(snakeTheme(look), effects);
    if (game === "flutter") return createFlutterScene(flutterTheme(look), effects, focus);
    if (game === "fruit-slice") return createFruitScene(fruitTheme(look), effects);
    if (game === "gem-chase") return createGemChaseScene(gemChaseTheme(look), effects);
    if (game === "space-blaster") return createBlasterScene(blasterTheme(look), effects);
    if (game === "paper-trails") return createPaperTrailsScene(paperTrailsTheme(look), effects);
    if (game === "front-wars") return createFrontWarsShowcase(frontWarsTheme(look), effects);
    return createStackerScene(stackerTheme(look), effects);
  };
  return (
    <div className={cn("relative mx-auto w-full max-w-[26rem] overflow-hidden rounded-xl", ASPECT[game])}>
      <CanvasPreview key={key} create={create} still={effects === "off"} label="Live preview of the selected look" />
    </div>
  );
}
