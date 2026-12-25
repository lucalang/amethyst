"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type PointerEvent } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dailyDate, dailyVariant, seedFrom, seededRandom } from "@/lib/arcade-daily";
import type { MotionLevel } from "@/lib/preferences";
import { fitWorld, observeCanvas, startLoop, withAlpha, type CanvasSize } from "./engine";
import { GAP, GROUND, HEIGHT, PIPE_W, TIP, WIDTH, flutterTheme, type FlutterTheme } from "./flutter-base";
import { drawCharacter, flyerBits, type FlyerMood } from "./flutter-birds";
import { drawFront, drawGround, drawSky, warmPlace } from "./flutter-scape";
import { drawObstacle, warmPillars } from "./flutter-skins";
import { flutterScene, holdAir, prepareFlutterScene } from "./flutter-styles";
import { drawTrail } from "./flutter-trails";
import { bare } from "./flutter-pen";
import { GAME_PALETTES } from "./palettes";
import { useArcadeRun } from "./coin-reward";
import { EndScreen } from "./end-screen";
import { PICKUP_RADIUS, STAGES, drawParticles, drawPickup, drawPowers, drawGate, feathers, gapFor, isNarrow, moveParticles, puffs, shards, stageAt, type Particle, type PickupKind } from "./flutter-stages";
import { useCompetitionBoard } from "./competition";
import { DailyCountdown, formatDailyDate, useDailyDate } from "./daily";
import { GameOverlay, GameShell, Stat, sendAchievementEvent, useArcade, useAway, useGameAchievementTracking, useGameKeys, useRecords } from "./game-shell";
import type { SoundName } from "./sound";

const BIRD_X = 130;
const RADIUS = 15;
/** The bird's hitbox: a circle a little inside the drawn body, so grazes are forgiven. Every character shares it. */
const HIT_RADIUS = 12.5;
/** Fall speed gained per 60 Hz step; everything below advances in fixed steps, whatever the display rate. */
const GRAVITY = 0.42;
const FLAP = -7.6;
const MAX_FALL = 11;
const SPACING = 210;
const SPEED = 2.6;
const GAP_MIN = GAP / 2 + 60;
const GAP_MAX = GROUND - GAP / 2 - 50;
/** Steps per countdown number after resuming (3, 2, 1). */
const COUNT_STEPS = 36;
/** Bird positions remembered for the cosmetic flight trail. */
const TRAIL_LENGTH = 52;
/** Flyers are drawn this much larger than their paper size; the hitbox stays the same. */
const FLYER_SIZE = 1.18;

/**
 * The world speeds up a little with every pillar (to 3.2), and the pillars spread out to match, so the time
 * between two of them stays the same: the server accepts at most 0.8 points a second.
 */
const speedAt = (pillar: number) => SPEED + Math.min(pillar, 120) * 0.005;
const spacingAt = (pillar: number) => (SPACING * speedAt(pillar)) / SPEED;
/** A pass this close to a pillar counts as a close call. */
const GRAZE = 6;
/** Slow time: how long it lasts (in steps) and how fast the world runs meanwhile. */
const SLOW_STEPS = 260;
const SLOW_RATE = 0.7;
/** After the bubble breaks, the flyer passes through pillars for this many steps. */
const GRACE_STEPS = 55;
/** Breathing gates: the gap opens and closes by up to this much, never below GATE_MIN, at this pace per step. */
const GATE_REACH = 34;
const GATE_MIN = 118;
const GATE_PACE = 0.045;
/** Tiny: the flyer (and its hitbox) shrinks to this size for this many steps. */
const TINY_SCALE = 0.62;
const TINY_STEPS = 320;
const MIX_STEPS = 110;
const BANNER_STEPS = 150;
/** The crash plays out before the end screen covers it. */
const END_DELAY = 750;
/** One height is kept every this many world units for the Daily ghost. */
const GHOST_STEP = 8;
const GHOST_KEY = "amethyst:flutter-ghost";

type Mode = "classic" | "daily";
type Phase = "ready" | "playing" | "paused" | "countdown" | "over";
type Pipe = {
  x: number;
  prevX: number;
  /** Where the gap is now; drifting pillars swing around `baseY`. */
  gapY: number;
  prevGapY: number;
  baseY: number;
  gap: number;
  reach: number;
  swing: number;
  /** A breathing gate: how far its gap closes (0 for a plain pillar) and where it is in its rhythm. */
  breath: number;
  breathAt: number;
  /** The gap fully open; `gap` is the current one. */
  fullGap: number;
  prevGap: number;
  scored: boolean;
  grazed: boolean;
  /** When it was passed: its points light up for a moment. */
  passedAt: number;
};
type Pickup = { kind: PickupKind; x: number; prevX: number; y: number };
type Ghost = { date: string; score: number; path: number[] };
export type FlutterTally = { closeCalls: number; stage: string; powerUps: number };

type Hooks = {
  onPhase: (phase: Phase) => void;
  onScore: (score: number) => void;
  /** A run started; `date` is the daily course it counts for (kept even if midnight passes). */
  onStart: (date: string | null) => void;
  onOver: (score: number, date: string | null, tally: FlutterTally) => void;
  live: () => { play: (name: SoundName, pitch?: number) => void; effects: MotionLevel; theme: FlutterTheme };
};

/** The best Daily run on this device, kept for that day only. */
function loadGhost(date: string): Ghost | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(GHOST_KEY) ?? "null") as Ghost | null;
    return saved?.date === date && Array.isArray(saved.path) && saved.path.every(Number.isFinite) ? saved : null;
  } catch {
    return null;
  }
}

function saveGhost(ghost: Ghost) {
  try {
    window.localStorage.setItem(GHOST_KEY, JSON.stringify(ghost));
  } catch {
    // Storage full or blocked: there is just no ghost next time.
  }
}

/**
 * The next pillar's gap. Neighbouring gaps never differ by more than a reachable climb or drop, and
 * the first pillars ease in, so there are no sudden spikes. `random` is the course's own generator.
 */
function nextGap(random: () => number, previous: number | null, index: number) {
  if (previous === null) return (GAP_MIN + GAP_MAX) / 2;
  const reach = isNarrow(index) ? 48 : Math.min(130, 70 + index * 15);
  let gap = previous + (random() * 2 - 1) * reach;
  if (gap < GAP_MIN) gap = GAP_MIN + (GAP_MIN - gap);
  if (gap > GAP_MAX) gap = GAP_MAX - (gap - GAP_MAX);
  return Math.min(GAP_MAX, Math.max(GAP_MIN, gap));
}

function distanceToSegmentSq(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  const x = ax + t * dx - px;
  const y = ay + t * dy - py;
  return x * x + y * y;
}

/** Whether a circle touches a convex polygon (points in order). */
function circleHitsPolygon(cx: number, cy: number, r: number, points: [number, number][]) {
  let inside = true;
  for (let i = 0; i < points.length; i += 1) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    if (distanceToSegmentSq(cx, cy, ax, ay, bx, by) <= r * r) return true;
    if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0) inside = false;
  }
  return inside;
}

/** The pillars' outlines exactly as drawn (prisms with a pointed end toward the gap). */
function pillarShapes(pipe: Pipe): [number, number][][] {
  const left = pipe.x - PIPE_W / 2;
  const right = pipe.x + PIPE_W / 2;
  const top = pipe.gapY - pipe.gap / 2;
  const bottom = pipe.gapY + pipe.gap / 2;
  return [
    [
      [left, -HEIGHT],
      [right, -HEIGHT],
      [right, top - TIP],
      [pipe.x, top],
      [left, top - TIP],
    ],
    [
      [left, bottom + TIP],
      [pipe.x, bottom],
      [right, bottom + TIP],
      [right, HEIGHT * 2],
      [left, HEIGHT * 2],
    ],
  ];
}

function createFlutter(canvas: HTMLCanvasElement, hooks: Hooks) {
  const ctx = canvas.getContext("2d");
  const colors = GAME_PALETTES.flutter;
  // The site's own typeface; a canvas cannot inherit it.
  const family = getComputedStyle(canvas).fontFamily || "system-ui, sans-serif";

  let size: CanvasSize = { width: 1, height: 1, dpr: 1 };
  let phase: Phase = "ready";
  let mode: Mode = "classic";
  let runDate: string | null = null;
  // Obstacles use their own generator (seeded for the daily course); nothing cosmetic draws from it.
  let course: () => number = Math.random;
  let pipesMade = 0;
  let pipes: Pipe[] = [];
  let score = 0;
  let frame = 0;
  let birdY = HEIGHT / 2;
  let velocity = 0;
  let prevY = birdY;
  let flapQueued = false;
  let countdown = 0;
  let scroll = 0;
  let prevScroll = 0;
  let diedAt = 0;
  // Cosmetic only: recent bird heights and the scroll at which each was recorded.
  let trail: { y: number; s: number }[] = [];
  let particles: Particle[] = [];
  let stage = 0;
  let stageFrom = 0;
  let stageMix = 1;
  let banner = 0;
  let scoredAt = -1000;
  let closeCalls = 0;
  let powerUps = 0;
  let closeAt: { y: number; at: number } | null = null;
  // Crash: a few frozen steps, then the flyer tumbles; `shake` fades out over the same moment.
  let freeze = 0;
  let shake = 0;
  let spin = 0;
  let bounced = false;
  // How the flyer moves and feels, never what it does: its wing, how it stretches, and its nerves near a pillar.
  let wing = 0;
  let squash = 0;
  let squashSpeed = 0;
  let panic = 0;
  let pickups: Pickup[] = [];
  let shield = false;
  let slow = 0;
  let grace = 0;
  let tiny = 0;
  /** The flyer's drawn and hit size: eases to TINY_SCALE and back. */
  let scale = 1;
  // The Daily ghost: this run's heights by distance flown, and the best run's.
  let origin = 0;
  let path: number[] = [];
  let ghost: Ghost | null = null;

  const setPhase = (next: Phase) => {
    phase = next;
    hooks.onPhase(next);
  };

  /** Makes the pictures of the later places while nothing is going on. */
  let warmed = "";
  function warm(theme: FlutterTheme, k: number) {
    const key = `${theme.key}|${k}`;
    if (warmed === key || size.width < 2) return;
    warmed = key;
    const idle = (run: () => void) => (window.requestIdleCallback ? window.requestIdleCallback(run) : window.setTimeout(run, 60));
    const next = (place: number): unknown =>
      idle(() => {
        if (warmed !== key) return;
        // Painted landscapes are made one picture at a time, so a flight that has begun does not stutter.
        if (!warmPlace(theme, k, place)) return next(place);
        idle(() => {
          if (warmed !== key) return;
          warmPillars(theme, k, place);
          if (place < STAGES.length - 1) next(place + 1);
        });
      });
    next(1);
  }

  /** Every pillar draws the same number of values from the course, whatever its stage, so a seeded course never shifts. */
  function makePipe(x: number, previousGap: number | null): Pipe {
    const index = pipesMade;
    const rules = STAGES[stageAt(index)];
    const aimed = nextGap(course, previousGap, index);
    const [drifts, swing, wind, kind, height] = [course(), course(), course(), course(), course()];
    pipesMade += 1;
    const reach = drifts < rules.drift && !isNarrow(index) ? rules.driftReach : 0;
    const baseY = Math.min(GAP_MAX - reach, Math.max(GAP_MIN + reach, aimed));
    // A pickup floats halfway to the next pillar, first after ten pillars and then every fourteenth.
    if (index >= 10 && (index - 10) % 14 === 0) {
      const at = x + spacingAt(index) / 2;
      pickups.push({ kind: kind < 1 / 3 ? "shield" : kind < 2 / 3 ? "slow" : "tiny", x: at, prevX: at, y: Math.min(GROUND - 70, Math.max(70, baseY + (height * 2 - 1) * 85)) });
    }
    const gap = gapFor(index);
    // Every third pillar of a gate stage breathes; `wind` (kept so the course draws the same values) sets its rhythm.
    const breath = rules.gates && index % 3 === 1 ? Math.max(0, Math.min(GATE_REACH, gap - GATE_MIN)) : 0;
    return { x, prevX: x, gapY: baseY, prevGapY: baseY, baseY, gap, fullGap: gap, prevGap: gap, breath, breathAt: wind * Math.PI * 2, reach, swing: swing * Math.PI * 2, scored: false, grazed: false, passedAt: -1000 };
  }

  const tally = (): FlutterTally => ({ closeCalls, stage: STAGES[stage].name, powerUps });

  function reset() {
    pipes = [];
    pipesMade = 0;
    particles = [];
    pickups = [];
    stage = 0;
    stageFrom = 0;
    stageMix = 1;
    banner = 0;
    closeCalls = 0;
    powerUps = 0;
    closeAt = null;
    freeze = 0;
    shake = 0;
    spin = 0;
    bounced = false;
    wing = 0;
    squash = 0;
    squashSpeed = 0;
    panic = 0;
    shield = false;
    slow = 0;
    grace = 0;
    tiny = 0;
    scale = 1;
    path = [];
    ghost = null;
    score = 0;
    frame = 0;
    birdY = HEIGHT / 2;
    velocity = 0;
    prevY = birdY;
    flapQueued = false;
    runDate = null;
    trail = [];
    hooks.onScore(0);
    setPhase("ready");
  }

  /** Every run starts from the same spot; a daily run fixes its date and course now. */
  function start() {
    runDate = mode === "daily" ? dailyDate() : null;
    course = runDate ? seededRandom(seedFrom(`flutter:${runDate}`)) : Math.random;
    ghost = runDate ? loadGhost(runDate) : null;
    origin = scroll;
    birdY = HEIGHT / 2;
    velocity = 0;
    flapQueued = true;
    hooks.onStart(runDate);
    setPhase("playing");
  }

  function die() {
    const effects = hooks.live().effects;
    diedAt = performance.now();
    flapQueued = false;
    slow = 0;
    tiny = 0;
    scale = 1;
    if (effects !== "off") {
      freeze = 7;
      velocity = -5.5;
      particles.push(...feathers(BIRD_X, birdY, effects === "full" ? 16 : 7, flyerBits(hooks.live().theme)));
      if (effects === "full") shake = 1;
    }
    if (runDate && score > 0 && score > (ghost?.score ?? 0)) saveGhost({ date: runDate, score, path });
    setPhase("over");
    hooks.live().play("hit");
    window.setTimeout(() => hooks.live().play("over"), 260);
    hooks.onOver(score, runDate, tally());
  }

  /** The bubble takes the hit: it breaks, and the flyer passes through for a moment. */
  function breakShield() {
    shield = false;
    grace = GRACE_STEPS;
    hooks.live().play("shield");
    if (hooks.live().effects !== "off") particles.push(...shards(BIRD_X, birdY, 12));
  }

  /** `rate` below 1 is slow time: gravity, flight and the world all slow down together. */
  function fall(rate = 1, lift = 0) {
    velocity = Math.min(MAX_FALL, velocity + (GRAVITY + lift) * rate);
    birdY += velocity * rate;
  }

  /** Looks only: eases the wing, lets a flap stretch the flyer like a spring, and widens its eyes near a pillar. */
  function feel() {
    const beat = phase === "over" ? 0.8 : velocity < 0 ? 0.9 : Math.sin(frame * 0.28) * -0.35 - 0.2;
    wing += (beat - wing) * 0.22;
    squash += squashSpeed;
    squashSpeed = (squashSpeed - squash * 0.28) * 0.72;
    let near = 0;
    if (phase === "playing")
      for (const pipe of pipes) {
        const ahead = pipe.x - BIRD_X;
        if (ahead < -PIPE_W / 2 - 14 || ahead > 95) continue;
        const room = Math.min(birdY - (pipe.gapY - pipe.gap / 2), pipe.gapY + pipe.gap / 2 - birdY);
        near = Math.max(near, Math.min(1, (34 - room) / 22));
      }
    panic += (near - panic) * 0.2;
  }

  function step() {
    prevScroll = scroll;
    prevY = birdY;
    if (phase !== "paused" && phase !== "countdown" && freeze <= 0) feel();
    for (const pipe of pipes) {
      pipe.prevX = pipe.x;
      pipe.prevGapY = pipe.gapY;
      pipe.prevGap = pipe.gap;
    }
    for (const pickup of pickups) pickup.prevX = pickup.x;
    if (phase === "ready" || phase === "playing") {
      trail.unshift({ y: birdY, s: scroll });
      if (trail.length > TRAIL_LENGTH) trail.pop();
    }
    if (phase === "ready") {
      frame += 1;
      scroll += SPEED;
      birdY = HEIGHT / 2 + Math.sin(frame / 14) * 8;
      if (frame % 34 === 0) {
        wing = -1;
        squashSpeed = 0.3;
      }
      return;
    }
    // Paused: physics, spawning and timers all stand still.
    if (phase === "paused") return;
    if (phase === "countdown") {
      countdown -= 1;
      if (countdown > 0 && countdown % COUNT_STEPS === 0) hooks.live().play("move");
      if (countdown <= 0) setPhase("playing");
      return;
    }
    if (phase === "over") {
      if (freeze > 0) {
        freeze -= 1;
        return;
      }
      shake *= 0.86;
      particles = moveParticles(particles, 0);
      if (birdY + RADIUS < GROUND) {
        fall();
        if (hooks.live().effects !== "off") spin += bounced ? 0.04 : 0.17;
      }
      if (birdY + RADIUS >= GROUND) {
        birdY = GROUND - RADIUS;
        velocity = 0;
        if (!bounced && hooks.live().effects !== "off") {
          // One small hop when it lands.
          bounced = true;
          velocity = -4.6;
          birdY -= 1;
          particles.push(...puffs(BIRD_X, GROUND - 12, 5));
          if (hooks.live().effects === "full") shake = 0.45;
        }
      }
      return;
    }

    frame += 1;
    const rate = slow > 0 ? SLOW_RATE : 1;
    const speed = speedAt(score) * rate;
    slow = Math.max(0, slow - 1);
    grace = Math.max(0, grace - 1);
    banner = Math.max(0, banner - 1);
    stageMix = Math.min(1, stageMix + 1 / MIX_STEPS);
    particles = moveParticles(particles, speed * 0.5);

    // Input is applied at the start of a step, so a flap behaves the same at any frame rate.
    if (flapQueued) {
      flapQueued = false;
      velocity = FLAP;
      wing = -1;
      squashSpeed = 0.55;
      hooks.live().play("flap");
      if (hooks.live().effects !== "off") particles.push(...puffs(BIRD_X, birdY, hooks.live().effects === "full" ? 4 : 2));
    }
    tiny = Math.max(0, tiny - 1);
    scale += ((tiny > 0 ? TINY_SCALE : 1) - scale) * 0.15;
    fall(rate);
    if (birdY - RADIUS < 0) {
      birdY = RADIUS;
      velocity = 0;
    }
    scroll += speed;
    if (runDate) {
      const at = Math.floor((scroll - origin) / GHOST_STEP);
      while (path.length <= at) path.push(Math.round(birdY));
    }

    for (const pipe of pipes) {
      pipe.x -= speed;
      if (pipe.reach) {
        pipe.swing += 0.04 * rate;
        pipe.gapY = pipe.baseY + Math.sin(pipe.swing) * pipe.reach;
      }
      if (pipe.breath) {
        pipe.breathAt += GATE_PACE * rate;
        pipe.gap = pipe.fullGap - pipe.breath * (0.5 - 0.5 * Math.cos(pipe.breathAt));
      }
      if (!pipe.scored && pipe.x + PIPE_W / 2 < BIRD_X - RADIUS) {
        pipe.scored = true;
        pipe.passedAt = performance.now();
        score += 1;
        scoredAt = performance.now();
        hooks.onScore(score);
        hooks.live().play("point");
        if (pipe.grazed) {
          closeCalls += 1;
          closeAt = { y: birdY, at: performance.now() };
          hooks.live().play("graze");
        }
        if (stageAt(score) !== stage) {
          stageFrom = stage;
          stage = stageAt(score);
          stageMix = 0;
          banner = BANNER_STEPS;
          hooks.live().play("stage");
        }
      }
    }
    pipes = pipes.filter((pipe) => pipe.x > -PIPE_W);
    for (const pickup of pickups) pickup.x -= speed;
    pickups = pickups.filter((pickup) => {
      const dx = pickup.x - BIRD_X;
      const dy = pickup.y - birdY;
      if (dx * dx + dy * dy > (PICKUP_RADIUS + RADIUS) ** 2) return pickup.x > -40;
      if (pickup.kind === "shield") shield = true;
      else if (pickup.kind === "tiny") tiny = TINY_STEPS;
      else slow = SLOW_STEPS;
      powerUps += 1;
      hooks.live().play("pickup");
      return false;
    });
    const last = pipes[pipes.length - 1];
    if (!last) pipes.push(makePipe(WIDTH + PIPE_W, null));
    else {
      const spacing = spacingAt(pipesMade);
      if (last.x <= WIDTH + PIPE_W - spacing) pipes.push(makePipe(last.x + spacing, last.baseY));
    }

    const hit = HIT_RADIUS * scale;
    if (birdY + hit >= GROUND) {
      birdY = Math.min(birdY, GROUND - RADIUS);
      if (!shield) return die();
      breakShield();
      velocity = FLAP * 1.15;
    }
    if (grace > 0) return;
    for (const pipe of pipes) {
      if (Math.abs(pipe.x - BIRD_X) > PIPE_W / 2 + hit + GRAZE) continue;
      const shapes = pillarShapes(pipe);
      if (shapes.some((shape) => circleHitsPolygon(BIRD_X, birdY, hit, shape))) {
        if (!shield) return die();
        pipe.grazed = false;
        return breakShield();
      }
      if (!pipe.grazed && shapes.some((shape) => circleHitsPolygon(BIRD_X, birdY, hit + GRAZE, shape))) pipe.grazed = true;
    }
  }

  function draw(alpha: number) {
    if (!ctx) return;
    const effects = hooks.live().effects;
    const { width, height, dpr } = size;
    const view = fitWorld(size, WIDTH, HEIGHT);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.scale, view.scale);
    ctx.beginPath();
    ctx.rect(0, 0, WIDTH, HEIGHT);
    ctx.clip();

    const theme = hooks.live().theme;
    const animate = effects !== "off";
    const now = performance.now();
    const offset = prevScroll + (scroll - prevScroll) * alpha;
    const full = effects === "full";
    if (shake > 0.04) ctx.translate(Math.sin(now / 17) * 9 * shake, Math.cos(now / 13) * 7 * shake);
    // An art style draws every part below in its own way. `c` is its pen.
    const scene = flutterScene(theme);
    if (scene) prepareFlutterScene(theme, ctx.getTransform().a);
    else warm(theme, ctx.getTransform().a);
    const c = scene?.begin?.(ctx) ?? ctx;
    // A new place slides in behind a slanted edge.
    const wipe = animate ? Math.min(1, stageMix * 2) : 1;
    const edge = WIDTH + 130 - wipe * (WIDTH + 260);
    const everyPlace = (paint: (place: number) => void) => {
      if (wipe >= 1) return paint(stage);
      for (const [place, side] of [[stageFrom, -30], [stage, WIDTH + 30]]) {
        c.save();
        c.beginPath();
        c.moveTo(edge + 60, -20);
        c.lineTo(side, -20);
        c.lineTo(side, HEIGHT + 20);
        c.lineTo(edge - 60, HEIGHT + 20);
        c.closePath();
        c.clip();
        paint(place);
        c.restore();
      }
    };
    everyPlace((place) => {
      if (scene) scene.sky(c, theme, offset, now, animate, place);
      else drawSky(ctx, theme, offset, now, animate, place);
    });

    const y = prevY + (birdY - prevY) * alpha;
    const flown = offset - origin;
    const best = phase !== "ready" && ghost && ghost.path.length > 1 ? ghost.path : null;

    everyPlace((place) => {
      for (const pipe of pipes) {
        c.save();
        c.translate(pipe.prevX + (pipe.x - pipe.prevX) * alpha - PIPE_W / 2, 0);
        const gapY = pipe.prevGapY + (pipe.gapY - pipe.prevGapY) * alpha;
        const gap = pipe.prevGap + (pipe.gap - pipe.prevGap) * alpha;
        if (scene) scene.pillars(c, theme, gapY, Math.round(pipe.baseY), gap, now, animate, place);
        else drawObstacle(ctx, theme, gapY, Math.round(pipe.baseY), now, animate, gap, place);
        c.restore();
      }
    });
    for (const pipe of pipes) {
      const lit = animate ? 1 - (now - pipe.passedAt) / 320 : 0;
      if (!pipe.breath && lit <= 0) continue;
      const gapY = pipe.prevGapY + (pipe.gapY - pipe.prevGapY) * alpha;
      const gap = pipe.prevGap + (pipe.gap - pipe.prevGap) * alpha;
      c.save();
      c.translate(pipe.prevX + (pipe.x - pipe.prevX) * alpha - PIPE_W / 2, 0);
      if (lit > 0) {
        // The points flash as they are passed.
        const flash = new Path2D();
        for (const side of [-1, 1]) {
          const tip = gapY + (side * gap) / 2;
          const deep = side * (TIP + 6 + 26 * (1 - lit));
          flash.moveTo(0, tip + side * TIP);
          flash.lineTo(PIPE_W / 2, tip);
          flash.lineTo(PIPE_W, tip + side * TIP);
          flash.lineTo(PIPE_W, tip + deep);
          flash.lineTo(0, tip + deep);
          flash.closePath();
        }
        c.fillStyle = `rgba(255, 255, 255, ${(lit * 0.6).toFixed(2)})`;
        bare(c).fill(flash);
      }
      if (pipe.breath) {
        const closed = (pipe.fullGap - gap) / pipe.breath;
        if (scene) scene.gate(c, gapY, gap, closed);
        else drawGate(ctx, PIPE_W / 2, gapY, gap, PIPE_W, TIP, closed, effects !== "off");
      }
      c.restore();
    }
    holdAir(c);
    for (const pickup of pickups) drawPickup(c, pickup.kind, pickup.prevX + (pickup.x - pickup.prevX) * alpha, pickup.y, now, animate);

    everyPlace((place) => {
      if (scene) scene.ground(c, theme, offset, now, animate, place);
      else drawGround(ctx, theme, offset, now, animate, place);
    });
    const drawFlyer = scene?.flyer ?? drawCharacter;
    holdAir(c);

    // Today's best run, flying the same course: its ghost, and the spot where it ended.
    if (best) {
      const at = flown / GHOST_STEP;
      const end = BIRD_X + best.length * GHOST_STEP - flown;
      if (end > -20 && end < WIDTH + 20) {
        c.save();
        c.setLineDash([7, 8]);
        c.strokeStyle = withAlpha("#ffffff", 0.75);
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(end, 0);
        c.lineTo(end, GROUND);
        c.stroke();
        c.restore();
      }
      if (at < best.length - 1) {
        const i = Math.max(0, Math.floor(at));
        c.save();
        c.globalAlpha = 0.34;
        c.translate(BIRD_X, best[i] + (best[i + 1] - best[i]) * Math.max(0, at - i));
        c.scale(FLYER_SIZE, FLYER_SIZE);
        drawFlyer(c, theme, animate ? Math.sin(now / 110) * 0.7 : 0, false, now, animate);
        c.restore();
      }
    }

    // Flight trail: purely decorative, recorded from past bird positions.
    if (animate && phase !== "over") {
      const points = trail.map((p) => ({ x: BIRD_X - 6 - (offset - p.s), y: p.y, s: p.s }));
      (scene?.trail ?? drawTrail)(c, theme, points, now, effects === "subtle");
    }
    (scene?.particles ?? drawParticles)(c, particles);

    // The character: drawn around the same point and inside the same circle as the hitbox. Each flap stretches it
    // a little; after a crash it tumbles to the ground.
    const angle = phase === "ready" ? 0 : Math.max(-0.5, Math.min(1.2, velocity * 0.08)) + spin;
    const stretch = full ? Math.max(-0.7, Math.min(0.9, squash)) * 0.16 : 0;
    const face: FlyerMood = { vy: velocity, panic: animate ? panic : 0, blink: animate && frame % 170 > 162 };
    c.save();
    if (grace > 0 && animate) c.globalAlpha = 0.5 + 0.3 * Math.sin(now / 45);
    c.translate(BIRD_X, y);
    c.rotate(angle);
    c.scale((1 - stretch) * scale * FLYER_SIZE, (1 + stretch) * scale * FLYER_SIZE);
    drawFlyer(c, theme, animate ? Math.max(-1, Math.min(1, wing)) : 0, phase === "over", now, animate, face);
    c.restore();
    holdAir(c);
    drawPowers(c, BIRD_X, y, shield, slow / SLOW_STEPS, tiny / TINY_STEPS, now);
    everyPlace((place) => {
      if (scene) scene.front(c, theme, now, animate, full, place, offset);
      else drawFront(ctx, theme, offset, now, animate, full, place);
    });
    // The score and countdown are drawn after this on the canvas itself, so they stay crisp in every style.
    scene?.end?.(ctx);

    if (phase !== "ready") {
      const bump = full ? Math.max(0, 1 - (now - scoredAt) / 200) * 10 : 0;
      ctx.lineJoin = "round";
      ctx.textAlign = "center";
      const write = (text: string, x: number, ty: number, font: string, line: number, opacity: number) => {
        ctx.globalAlpha = opacity;
        ctx.font = `${font} ${family}`;
        ctx.lineWidth = line;
        // White with a soft dark edge, readable on every sky.
        ctx.strokeStyle = "rgb(20 12 40 / 0.42)";
        ctx.strokeText(text, x, ty);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(text, x, ty);
        ctx.globalAlpha = 1;
      };
      // The end screen shows the score once the crash has played out.
      if (phase !== "over") {
        write(String(score), WIDTH / 2, 78 + bump * 0.3, `800 ${56 + bump}px`, 5, 1);
        if (banner > 0) {
          const t = 1 - banner / BANNER_STEPS;
          const opacity = Math.min(1, t * 8, (1 - t) * 6);
          const slide = animate ? (1 - Math.min(1, t * 8)) ** 2 * 70 : 0;
          write(STAGES[stage].name, WIDTH / 2 + slide, 140, "800 40px", 5, opacity);
          write(STAGES[stage].twist, WIDTH / 2 + slide * 1.6, 168, "600 17px", 5, opacity);
        }
        if (closeAt && now - closeAt.at < 750) {
          const t = (now - closeAt.at) / 750;
          write("Close!", BIRD_X + 12, closeAt.y - 34 - (animate ? t * 26 : 0), "800 22px", 5, Math.min(1, (1 - t) * 2.5));
        }
      }
    }

    if (phase === "countdown") {
      const count = String(Math.ceil(countdown / COUNT_STEPS));
      ctx.fillStyle = withAlpha(colors.background, 0.35);
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.font = `800 120px ${family}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 10;
      ctx.strokeStyle = withAlpha(colors.foreground, 0.5);
      ctx.strokeText(count, WIDTH / 2, HEIGHT / 2 - 40);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(count, WIDTH / 2, HEIGHT / 2 - 40);
      ctx.textBaseline = "alphabetic";
    }

    if (phase === "over" && effects !== "off") {
      const flash = Math.max(0, 1 - (now - diedAt) / 260);
      if (flash > 0) {
        ctx.fillStyle = withAlpha("#ffffff", flash * (effects === "full" ? 0.45 : 0.2));
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }
    }
    ctx.restore();
  }

  const stopResize = observeCanvas(canvas, (next) => {
    size = next;
    draw(1);
  });
  reset();
  const stopLoop = startLoop(step, draw);

  return {
    get score() {
      return score;
    },
    get powerUps() {
      return powerUps;
    },
    get phase() {
      return phase;
    },
    get runDate() {
      return runDate;
    },
    /**
     * Tap / click / Space: start, flap or restart. Presses while paused or counting down do
     * nothing, so resuming never flaps; several presses within one step make a single flap.
     */
    press() {
      if (phase === "ready") start();
      else if (phase === "playing") flapQueued = true;
      else if (phase === "over" && performance.now() - diedAt > END_DELAY) {
        reset();
        start();
      }
    },
    /** Freezes the run (also during the resume countdown). */
    pause() {
      if (phase !== "playing" && phase !== "countdown") return;
      flapQueued = false;
      setPhase("paused");
    },
    /** Resumes after a short countdown. */
    resume() {
      if (phase !== "paused") return;
      flapQueued = false;
      countdown = COUNT_STEPS * 3;
      setPhase("countdown");
    },
    /** Classic or the daily course; only between runs. */
    setMode(next: Mode) {
      if (phase !== "ready" && phase !== "over") return;
      mode = next;
      reset();
    },
    destroy() {
      stopLoop();
      stopResize();
    },
  };
}

type FlutterGame = ReturnType<typeof createFlutter>;

const isActive = (phase: Phase) => phase === "playing" || phase === "paused" || phase === "countdown";

export default function GameFlutter({ records: initialRecords }: { records: Record<string, number> }) {
  const { play, effects, rootRef, look } = useArcade();
  const theme = useMemo(() => flutterTheme(look), [look]);
  const { records, before, submit } = useRecords("flutter", initialRecords);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<FlutterGame | null>(null);
  const live = useRef({ play, effects, theme });
  const [phase, setPhase] = useState<Phase>("ready");
  const [score, setScore] = useState(0);
  const [mode, setMode] = useState<Mode>("classic");
  const [runDate, setRunDate] = useState<string | null>(null);
  const [tally, setTally] = useState<FlutterTally>({ closeCalls: 0, stage: STAGES[0].name, powerUps: 0 });
  /** The end screen waits until the crash has played out. */
  const [ended, setEnded] = useState(false);
  const endTimer = useRef(0);
  const today = useDailyDate();
  const { begin: beginRun, finish: finishRun, coins } = useArcadeRun("flutter");
  // Competitive play is always the Classic course.
  const competing = useCompetitionBoard("flutter") !== null;

  useGameAchievementTracking("flutter", phase);

  useEffect(() => {
    if (phase === "playing") beginRun(gameRef.current?.runDate ? dailyVariant(gameRef.current.runDate) : "");
  }, [phase, beginRun]);

  useEffect(() => {
    live.current = { play, effects, theme };
  });

  const finish = useEffectEvent((final: number, date: string | null, run: FlutterTally) => {
    setTally(run);
    setEnded(false);
    endTimer.current = window.setTimeout(() => setEnded(true), END_DELAY);
    submit(final, { variant: date ? dailyVariant(date) : "" });
    finishRun(final, { obstacles: final, powerups: run.powerUps });
    sendAchievementEvent({ type: "run_finished", game: "flutter", obstacles: final });
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = createFlutter(canvas, {
      onPhase: setPhase,
      onScore: setScore,
      onStart: setRunDate,
      onOver: (final, date, run) => finish(final, date, run),
      live: () => live.current,
    });
    gameRef.current = game;
    return () => {
      window.clearTimeout(endTimer.current);
      submit(game.score, { keepalive: true, variant: game.runDate ? dailyVariant(game.runDate) : "" });
      finishRun(game.score, { obstacles: game.score, powerups: game.powerUps }, { keepalive: true });
      if (game.score > 0) sendAchievementEvent({ type: "run_progress", game: "flutter", obstacles: game.score });
      game.destroy();
      gameRef.current = null;
    };
  }, [submit, finishRun]);

  // Pause at once when the tab is hidden or the window loses focus, or when a menu or dialog takes focus.
  useAway(() => gameRef.current?.pause());
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const root = rootRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) gameRef.current?.pause();
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [rootRef]);

  function togglePause() {
    const game = gameRef.current;
    if (!game) return;
    if (game.phase === "paused") game.resume();
    else game.pause();
    canvasRef.current?.focus({ preventScroll: true });
  }

  function chooseMode(next: Mode) {
    const game = gameRef.current;
    if (!game || isActive(game.phase)) return;
    game.setMode(next);
    setMode(next);
    canvasRef.current?.focus({ preventScroll: true });
  }

  useGameKeys((event) => {
    const game = gameRef.current;
    if (!game || event.ctrlKey || event.metaKey || event.altKey) return false;
    if (event.key === " " || event.key === "ArrowUp" || event.key === "w" || event.key === "W" || event.key === "Enter") {
      if (!event.repeat) game.press();
      return true;
    }
    if (event.key === "p" || event.key === "P" || event.key === "Escape") {
      if (isActive(game.phase)) {
        if (!event.repeat) togglePause();
        return true;
      }
    }
    return false;
  });

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    canvasRef.current?.focus({ preventScroll: true });
    gameRef.current?.press();
  }

  const shownDate = phase !== "ready" && runDate ? runDate : today;
  const daily = phase === "ready" ? mode === "daily" : runDate !== null;
  const best = records[daily ? dailyVariant(shownDate) : ""] ?? 0;
  const shownBest = Math.max(best, score);
  const active = isActive(phase);

  return (
    <GameShell
      game="flutter"
      title="Flutter"
      leaderboard={daily ? dailyVariant(shownDate) : ""}
      active={active}
      stats={
        <>
          <Stat label="Score" value={score} />
          <Stat label={daily ? (shownDate === today ? "Today's best" : "Daily best") : "Best"} value={shownBest} highlight={score > 0 && score >= best} />
          <div role="group" aria-label="Course" hidden={competing} className="ml-auto flex items-center gap-1 self-center">
            {([
              ["classic", "Classic", "A new course every run"],
              ["daily", "Daily", "Daily course: the same pillars for everyone, new every day at 00:00 UTC"],
            ] as const).map(([id, label, title]) => (
              <Button
                key={id}
                size="sm"
                variant={mode === id ? "default" : "outline"}
                className="h-8 px-2.5"
                aria-pressed={mode === id}
                title={active ? "Finish or end this run to switch" : title}
                disabled={active}
                onClick={() => chooseMode(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        </>
      }
      actions={
        active ? (
          <Button variant="outline" size="sm" className="h-8" onClick={togglePause}>
            {phase === "paused" ? <Play aria-hidden /> : <Pause aria-hidden />}
            {phase === "paused" ? "Resume" : "Pause"}
          </Button>
        ) : null
      }
    >
      {daily ? (
        <p className="mb-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-center text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Daily course · {formatDailyDate(shownDate)}</span>
          <span>The same pillars for everyone; retry as often as you like.</span>
          {shownDate === today ? <DailyCountdown /> : <span>This run still counts for {formatDailyDate(shownDate)}.</span>}
        </p>
      ) : null}
      <div className="arcade-stage [--stage-ratio:0.75]">
        <canvas
          ref={canvasRef}
          tabIndex={-1}
          aria-label={`Flutter playfield, score ${score}. Tap or press Space to flap.`}
          className="absolute inset-0 size-full touch-none rounded-xl outline-none select-none"
          onPointerDown={onPointerDown}
        />
        {phase === "ready" ? (
          <GameOverlay tone="quiet" title={mode === "daily" ? "Today's course" : "Get ready"}>
            Tap, click or press Space to flap.
          </GameOverlay>
        ) : phase === "paused" ? (
          <GameOverlay title="Paused" actions={<Button size="sm" onClick={togglePause} autoFocus>Resume</Button>}>
            Score {score}
            <span className="mt-1 block text-xs">A short countdown runs before you fly again.</span>
          </GameOverlay>
        ) : phase === "over" && ended ? (
          <EndScreen
            title="Game over"
            score={score}
            label={score === 1 ? "Pillar" : "Pillars"}
            before={before[daily ? dailyVariant(shownDate) : ""] ?? null}
            facts={[
              { label: "Reached", value: tally.stage },
              { label: "Close calls", value: tally.closeCalls },
            ]}
            coins={coins}
            actions={<Button onClick={() => gameRef.current?.press()}>{daily ? "Retry course" : "Play again"}</Button>}
          />
        ) : null}
      </div>
    </GameShell>
  );
}
