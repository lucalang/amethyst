"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type PointerEvent } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/arcade";
import { dailyDate, dailyVariant, seedFrom, seededRandom } from "@/lib/arcade-daily";
import type { MotionLevel } from "@/lib/preferences";
import { useArcadeRun } from "./coin-reward";
import { EndScreen } from "./end-screen";
import { useCompetitionBoard } from "./competition";
import { DailyCountdown, formatDailyDate, useDailyDate } from "./daily";
import { fitWorld, observeCanvas, random, startLoop, withAlpha, type CanvasSize } from "./engine";
import {
  PIXEL_UNIT,
  fruitTheme,
  juiceBurst,
  makeSplat,
  plainParticle,
  type FruitKind,
  type FruitTheme,
  type JuiceParticle,
  type JuiceSplat,
} from "./fruit-look";
import { SPECIAL } from "./fruit-kit";
import { drawBackdrop, drawBackdropMotion, drawBlade, drawBlast, drawBomb, drawFrost, drawFruit, drawGashes, drawHalf, drawJuice, drawSplats, drawSplinter, onPaper, warmFruit } from "./fruit-styles";
import { GameOverlay, GameShell, Stat, sendAchievementEvent, useArcade, useAway, useGameAchievementTracking, useGameKeys, useRecords } from "./game-shell";
import { GAME_PALETTES } from "./palettes";
import type { SoundName } from "./sound";

const HEIGHT = 600;
/** Fall acceleration in world px/s². */
const GRAVITY = 900;
const MAX_MISSES = 3;
const BOMB_PENALTY = 10;
/** A stroke ends when the pointer lifts or the blade rests this long. */
const STROKE_REST_MS = 300;
const TRAIL_MS = 190;
const BOMB_RADIUS = 28;
/** Extra reach for the blade's own width (the leaf and stem don't count). */
const HIT_SLOP = 4;
const MAX_PARTICLES = 150;
const MAX_SPLATS = 14;
/** How close a blade may pass a bomb before the game lets you know. */
const NEAR_MISS = 20;
const SHAKE_MS = 420;
/** No new waves this close to the end of a timed round, so nothing launches that can't be reached. */
const LAST_WAVE_MS = 1500;
const RESTART_LOCK_MS = 500;
const GOLDEN_POINTS = 10;
/** Sliced ice slows the whole round, its clock included, so nobody's round gets shorter or longer in fruit. */
const ICE_MS = 3000;
const ICE_RATE = 0.35;
/** The pomegranate at the end of Arcade and Daily: how long it rises, hangs in the air and falls apart, in real time. */
const POM_RISE_MS = 650;
const POM_MS = 4400;
const POM_REST_MS = 1100;
/** One slash is one crossing; a blade that stays inside earns another after this much way. */
const POM_SLASH_WAY = 130;
const POM_SLASH_MS = 65;
const POM_MOST = 40;

type Mode = "classic" | "arcade" | "zen" | "daily";
type Reason = "bomb" | "misses" | "time";
type Phase = "ready" | "playing" | "paused" | "over";

const RULES: Record<Mode, { label: string; duration: number | null; bombs: "end" | "penalty" | "none"; misses: boolean; /** Slow-motion ice fruit and the pomegranate at the end. */ extras: boolean; title: string }> = {
  classic: { label: "Classic", duration: null, bombs: "end", misses: true, extras: false, title: "Miss 3 fruit and the round ends; a bomb ends it at once" },
  arcade: { label: "Arcade", duration: 60_000, bombs: "penalty", misses: false, extras: true, title: `60 seconds to score and a pomegranate to finish; a bomb costs ${BOMB_PENALTY} points` },
  zen: { label: "Zen", duration: 90_000, bombs: "none", misses: false, extras: false, title: "90 calm seconds: no bombs, no misses" },
  daily: { label: "Daily", duration: 60_000, bombs: "penalty", misses: false, extras: true, title: "Today's Arcade run: the same fruit and bombs for everyone, new at 00:00 UTC" },
};

const variantOf = (mode: Mode, runDate: string | null) =>
  mode === "daily" && runDate ? dailyVariant(runDate) : mode === "arcade" || mode === "zen" ? mode : "";

type Kind = FruitKind;

/** Original fruit designs: skin, cut-face color and size. */
const KINDS: Kind[] = [
  { skin: "#7b3fa0", flesh: "#f3c76b", radius: 30, leaf: true },
  { skin: "#ff8a1f", flesh: "#ffd08a", radius: 32, leaf: true },
  { skin: "#5fb83b", flesh: "#d8f79a", radius: 28, leaf: false },
  { skin: "#ff6f7d", flesh: "#ffd5b8", radius: 30, leaf: true },
  { skin: "#2f9e57", flesh: "#ff5d6c", radius: 38, leaf: false },
  { skin: "#f5c51e", flesh: "#fff1a8", radius: 28, leaf: false },
];

/**
 * A whole fruit or bomb. Horizontal position is a fraction of the playfield width (`u`), so the
 * same launch plays out the same on any screen; `p*` fields are the previous step, for smooth drawing.
 */
type Flyer = { kind: Kind | null; special?: "golden" | "ice"; u: number; vu: number; y: number; vy: number; angle: number; spin: number; pu: number; py: number; pangle: number };
type Launch = { special?: "golden" | "ice"; y?: number; at: number; kind: number; bomb: boolean; u: number; vu: number; vy: number; spin: number };
type Half = { kind: Kind; side: 1 | -1; x: number; y: number; vx: number; vy: number; angle: number; spin: number; tilt: number; roll: number; px: number; py: number; pangle: number; ptilt: number };
type Particle = JuiceParticle;
type Splat = JuiceSplat;
type Popup = { x: number; y: number; text: string; life: number; color: string; size: number };
type Point = { x: number; y: number; t: number };
type Pomegranate = { age: number; hits: number; y: number; py: number; angle: number; pangle: number; gashes: { angle: number; off: number }[]; inside: boolean; way: number; hitAt: number; burst: boolean };
type Bonus = { golden: number; pomegranate: number };

type Hooks = {
  onPhase: (phase: Phase) => void;
  onScore: (score: number, misses: number, fruitsSliced: number, maxCombo: number) => void;
  onTime: (secondsLeft: number | null) => void;
  onStart: (runDate: string | null) => void;
  onOver: (score: number, reason: Reason, fruitsSliced: number, maxCombo: number, variant: string, run: { mode: Mode; bombsHit: number } & Bonus) => void;
  live: () => { play: (name: SoundName, pitch?: number) => void; effects: MotionLevel; theme: FruitTheme };
};

function createFruit(canvas: HTMLCanvasElement, hooks: Hooks) {
  const screen = canvas.getContext("2d");
  // Pixel art renders the playfield into a small buffer and scales it up without smoothing.
  const pixelCanvas = document.createElement("canvas");
  const colors = GAME_PALETTES["fruit-slice"];
  /** Pictures the art style still has to paint, a few per frame, and what they are for. */
  let unpainted: (() => void)[] = [];
  let paintedFor = "";

  let size: CanvasSize = { width: 1, height: 1, dpr: 1 };
  let width = 800;
  let phase: Phase = "ready";
  let mode: Mode = "classic";
  let runDate: string | null = null;
  // Launches come from their own generator (seeded for the daily run); nothing cosmetic draws from it,
  // and it depends only on the round's clock, so the sequence is the same at any frame rate or size.
  let course: () => number = Math.random;
  /** Golden and ice fruit have a generator of their own, so they never shift the ordinary fruit. */
  let extras: () => number = Math.random;
  let flyers: Flyer[] = [];
  let queue: Launch[] = [];
  let halves: Half[] = [];
  let particles: Particle[] = [];
  let splats: Splat[] = [];
  let popups: Popup[] = [];
  let trail: Point[] = [];
  let score = 0;
  let misses = 0;
  let scheduledFruit = 0;
  let fruitsSliced = 0;
  let maxCombo = 0;
  /** Bombs sliced this run (Arcade and Daily go on after one; Classic ends). */
  let bombsHit = 0;
  let bonus: Bonus = { golden: 0, pomegranate: 0 };
  let nextGolden = Infinity;
  let iceAt: number[] = [];
  /** Real milliseconds of slow motion left, and how fast the world runs right now. */
  let chill = 0;
  let rate = 1;
  let finale: Pomegranate | null = null;
  let time = 0;
  let nextWave = 600;
  let lastSecond: number | null = null;
  let stroke = { count: 0, lastMove: 0, x: 0, y: 0 };
  let lastSample = { t: 0, x: 0, y: 0 };
  let lastSwoosh = 0;
  let overAt = 0;
  let drawAlpha = 1;
  let flashAt = -1000;
  let flashColor = "#ffffff";
  let flashStrength = 0;
  /** Only looks: the screen's kick, the bright line of a fresh cut, a bomb going off and one that was only just missed. */
  let shake = { at: -1000, size: 0 };
  let cutsMade: { x: number; y: number; angle: number; long: number; at: number }[] = [];
  let blast: { x: number; y: number; at: number } | null = null;
  let grazed: { flyer: Flyer; at: number } | null = null;

  const rules = () => RULES[mode];
  const setPhase = (next: Phase) => {
    phase = next;
    hooks.onPhase(next);
  };
  const report = () => hooks.onScore(score, misses, fruitsSliced, maxCombo);
  const secondsLeft = () => {
    const duration = rules().duration;
    return duration === null ? null : Math.max(0, Math.ceil((duration - time) / 1000));
  };

  function reset() {
    flyers = [];
    queue = [];
    halves = [];
    particles = [];
    splats = [];
    popups = [];
    trail = [];
    score = 0;
    misses = 0;
    scheduledFruit = 0;
    fruitsSliced = 0;
    maxCombo = 0;
    bombsHit = 0;
    bonus = { golden: 0, pomegranate: 0 };
    nextGolden = Infinity;
    iceAt = [];
    chill = 0;
    rate = 1;
    finale = null;
    cutsMade = [];
    blast = null;
    grazed = null;
    time = 0;
    nextWave = 600;
    runDate = null;
    stroke = { count: 0, lastMove: 0, x: 0, y: 0 };
    lastSecond = secondsLeft();
    report();
    hooks.onTime(lastSecond);
  }

  /** Every round starts the same way; a daily run fixes its date (and launch sequence) now. */
  function start() {
    runDate = mode === "daily" ? dailyDate() : null;
    course = seededRandom(runDate ? seedFrom(`fruit-slice:${runDate}`) : Math.floor(Math.random() * 2 ** 32));
    extras = seededRandom(runDate ? seedFrom(`fruit-slice:${runDate}:extras`) : Math.floor(Math.random() * 2 ** 32));
    if (mode !== "zen") nextGolden = 8000 + extras() * 7000;
    if (rules().extras) iceAt = [13_000 + extras() * 7000, 35_000 + extras() * 9000];
    hooks.onStart(runDate);
    setPhase("playing");
  }

  /** Plans the next wave from the round clock alone (never from the score or the player). */
  function scheduleWave() {
    const r = rules();
    // Counted from the planned moment, not the step that noticed it: slow motion changes the steps.
    const from = nextWave;
    const ramp = Math.min(1, from / (r.duration ?? 120_000));
    const most = mode === "zen" ? 3 + Math.round(ramp * 2) : 1 + Math.round(ramp * 3);
    const count = 1 + Math.floor(course() * most);
    const wave: Launch[] = [];
    for (let i = 0; i < count; i += 1) {
      // Always draw the same numbers per launch, so one choice never shifts the rest of the sequence.
      const roll = course();
      const pick = course();
      const u = 0.14 + course() * 0.72;
      const drift = course();
      const lift = course();
      const spin = course();
      const chance = r.bombs === "none" || scheduledFruit < 5 ? 0 : r.bombs === "end" ? 0.1 + 0.08 * ramp : 0.16 + 0.1 * ramp;
      const bomb = roll < chance && (i < count - 1 || wave.some((item) => !item.bomb));
      if (!bomb) scheduledFruit += 1;
      const radius = bomb ? BOMB_RADIUS : KINDS[Math.floor(pick * KINDS.length)].radius;
      // Peak between 12% and 45% from the top: about a second up and a second down.
      const rise = HEIGHT + radius + 10 - HEIGHT * (0.12 + lift * 0.33);
      wave.push({
        at: from + i * 150,
        kind: Math.floor(pick * KINDS.length),
        bomb,
        u,
        vu: (0.5 - u) * (bomb ? 0.15 + drift * 0.25 : 0.25 + drift * 0.5),
        vy: -Math.sqrt(2 * GRAVITY * rise),
        spin: (spin - 0.5) * 5,
      });
    }
    // Bombs launch well apart from the fruit beside them.
    for (const item of wave) {
      if (!item.bomb) continue;
      for (let tries = 0; tries < 3 && wave.some((other) => !other.bomb && Math.abs(other.u - item.u) < 0.2); tries += 1) {
        item.u = 0.14 + ((item.u - 0.14 + 0.36) % 0.72);
        item.vu = (0.5 - item.u) * 0.25;
      }
    }
    queue.push(...wave);
    const interval = mode === "classic" ? 1700 - 700 * ramp : mode === "zen" ? 1500 - 400 * ramp : 1400 - 550 * ramp;
    nextWave = from + interval + count * 150;
  }

  /** A golden fruit crosses the board from one side, low and fast. */
  function scheduleGolden() {
    const from = nextGolden;
    const [side, lift, pace, gap] = [extras(), extras(), extras(), extras()];
    const y = HEIGHT * 0.72;
    const left = side < 0.5;
    queue.push({
      special: "golden",
      at: from,
      kind: 0,
      bomb: false,
      u: left ? -0.05 : 1.05,
      vu: (left ? 1 : -1) * (0.74 + pace * 0.18),
      y,
      vy: -Math.sqrt(2 * GRAVITY * (y - HEIGHT * (0.16 + lift * 0.2))),
      spin: left ? 5 : -5,
    });
    nextGolden = from + 15_000 + gap * 9000;
  }

  /** Ice comes with a fan of fruit right behind it, to be lined up while everything is slow. */
  function scheduleIce() {
    const from = iceAt.shift()!;
    const throwUp = (peak: number, radius: number) => -Math.sqrt(2 * GRAVITY * (HEIGHT + radius + 10 - HEIGHT * peak));
    queue.push({ special: "ice", at: from, kind: 0, bomb: false, u: 0.4 + extras() * 0.2, vu: 0, vy: throwUp(0.24, SPECIAL.ice.radius), spin: (extras() - 0.5) * 2 });
    for (let i = 0; i < 5; i += 1) {
      const [pick, lift, spin] = [extras(), extras(), extras()];
      const kind = Math.floor(pick * KINDS.length);
      const u = 0.18 + i * 0.16;
      queue.push({ at: from + 420 + i * 70, kind, bomb: false, u, vu: (0.5 - u) * 0.2, vy: throwUp(0.2 + lift * 0.14, KINDS[kind].radius), spin: (spin - 0.5) * 5 });
    }
  }

  function launch(item: Launch) {
    const kind = item.bomb ? null : item.special ? SPECIAL[item.special] : KINDS[item.kind];
    const radius = kind?.radius ?? BOMB_RADIUS;
    const y = item.y ?? HEIGHT + radius + 10;
    flyers.push({ kind, special: item.special, u: item.u, vu: item.vu, y, vy: item.vy, angle: 0, spin: item.spin, pu: item.u, py: y, pangle: 0 });
    hooks.live().play("tap", item.bomb ? 0.55 : item.special ? 1.5 : 0.8);
  }

  /** Where a flyer is on screen right now (as last drawn), in world px. */
  const drawn = (flyer: Flyer) => ({
    x: (flyer.pu + (flyer.u - flyer.pu) * drawAlpha) * width,
    y: flyer.py + (flyer.y - flyer.py) * drawAlpha,
  });

  function burst(x: number, y: number, color: string, count: number, speed: number) {
    const room = MAX_PARTICLES - particles.length;
    for (let i = 0; i < Math.min(count, room); i += 1) particles.push(plainParticle(x, y, color, speed));
  }

  function flash(color: string, strength: number) {
    flashAt = performance.now();
    flashColor = color;
    flashStrength = strength;
  }

  function over(reason: Reason) {
    if (phase !== "playing") return;
    overAt = performance.now();
    setPhase("over");
    trail = [];
    hooks.onOver(score, reason, fruitsSliced, maxCombo, variantOf(mode, runDate), { mode, bombsHit, ...bonus });
    if (reason !== "bomb") window.setTimeout(() => hooks.live().play("over"), 200);
  }

  /** Ends the current stroke; three or more fruit in it pay a one-time combo bonus. */
  function endStroke() {
    const count = stroke.count;
    stroke = { ...stroke, count: 0 };
    if (count < 3 || phase !== "playing") return;
    score += count;
    popups.push({
      x: Math.min(width - 90, Math.max(90, stroke.x)),
      y: Math.max(70, stroke.y - 34),
      text: `${count} fruit combo +${count}`,
      life: 1,
      color: colors.accent,
      size: 20,
    });
    hooks.live().play("combo", 1 + Math.min(count, 8) * 0.05);
    report();
  }

  /** Juice leaves mostly the way the blade went. */
  function splash(x: number, y: number, kind: Kind, count: number, speed: number, angle: number, drive: number) {
    const drops = juiceBurst(hooks.live().theme, x, y, kind, Math.min(count, MAX_PARTICLES - particles.length), speed);
    for (const p of drops) {
      const push = drive * random(0.2, 1);
      p.vx += Math.cos(angle) * push;
      p.vy += Math.sin(angle) * push;
    }
    particles.push(...drops);
  }

  function cut(flyer: Flyer, angle: number, pace = 1) {
    const effects = hooks.live().effects;
    const { x, y } = drawn(flyer);
    flyers = flyers.filter((item) => item !== flyer);
    const kind = flyer.kind;
    if (!kind) {
      bombsHit += 1;
      if (effects !== "off") {
        burst(x, y, "#ffb347", effects === "full" ? 22 : 8, 420);
        burst(x, y, "#4a4254", effects === "full" ? 10 : 4, 260);
        blast = { x, y, at: performance.now() };
        shake = { at: performance.now(), size: rules().bombs === "end" ? 15 : 10 };
      }
      if (rules().bombs === "end") {
        flash("#ffffff", effects === "full" ? 0.55 : 0.2);
        hooks.live().play("bomb");
        over("bomb");
        return;
      }
      // Arcade rules: a clear penalty, and the stroke's combo is lost.
      score = Math.max(0, score - BOMB_PENALTY);
      stroke = { ...stroke, count: 0 };
      flash("#ff3b3b", effects === "full" ? 0.22 : 0.1);
      popups.push({ x: Math.min(width - 50, Math.max(50, x)), y: Math.max(60, y - 30), text: `Bomb −${BOMB_PENALTY}`, life: 1, color: "#ff6b6b", size: 24 });
      hooks.live().play("penalty");
      report();
      return;
    }
    // Two halves split along the blade, pushed apart and carried on by the swipe.
    const normal = { x: -Math.sin(angle), y: Math.cos(angle) };
    const along = { x: Math.cos(angle), y: Math.sin(angle) };
    const vx = flyer.vu * width;
    for (const side of [1, -1] as const) {
      const push = random(105, 150) + pace * 26;
      halves.push({
        kind,
        side,
        x: x + normal.x * side * 3,
        y: y + normal.y * side * 3,
        vx: vx + normal.x * side * push + along.x * (50 + pace * 34),
        vy: flyer.vy * 0.6 - 40 + normal.y * side * push + along.y * (50 + pace * 34),
        angle,
        spin: side * random(1.2, 3.2),
        tilt: random(0.35, 0.6),
        roll: random(1.5, 3.4),
        ptilt: 0.4,
        px: x,
        py: y,
        pangle: angle,
      });
    }
    if (effects !== "off") {
      const theme = hooks.live().theme;
      splash(x, y, kind, effects === "full" ? 14 : 5, 280, angle, 90 + pace * 70);
      cutsMade.push({ x, y, angle, long: kind.radius * 2.1, at: performance.now() });
      splats.push(makeSplat(theme, x, y, kind));
      if (splats.length > MAX_SPLATS) splats.shift();
    }
    score += flyer.special === "golden" ? GOLDEN_POINTS : 1;
    fruitsSliced += 1;
    if (flyer.special === "golden") {
      bonus.golden += 1;
      popups.push({ x: Math.min(width - 90, Math.max(90, x)), y: Math.max(60, y - 34), text: `Golden fruit +${GOLDEN_POINTS}`, life: 1.3, color: "#ffd84a", size: 24 });
      hooks.live().play("coin");
    } else if (flyer.special === "ice") {
      chill = ICE_MS;
      popups.push({ x: Math.min(width - 90, Math.max(90, x)), y: Math.max(60, y - 84), text: "Slow motion!", life: 1.3, color: "#a9e4ff", size: 24 });
      hooks.live().play("crack");
    }
    stroke = { ...stroke, count: stroke.count + 1, x, y };
    maxCombo = Math.max(maxCombo, stroke.count);
    hooks.live().play("squish", 0.92 + Math.min(stroke.count, 6) * 0.06);
    report();
  }

  /** The round clock has run out: what flies goes on slowly, bombs go out, and one big fruit comes up. */
  function startFinale() {
    for (const f of flyers) {
      if (f.kind) continue;
      const { x, y } = drawn(f);
      if (hooks.live().effects !== "off") burst(x, y, "#8f8799", 8, 120);
    }
    flyers = flyers.filter((f) => f.kind);
    queue = [];
    chill = 0;
    finale = { age: 0, hits: 0, y: HEIGHT + 100, py: HEIGHT + 100, angle: 0, pangle: 0, gashes: [], inside: false, way: 0, hitAt: -1000, burst: false };
    hooks.live().play("swoosh", 0.7);
  }

  function stepFinale(p: Pomegranate, ms: number) {
    p.age += ms;
    p.py = p.y;
    p.pangle = p.angle;
    const rise = Math.min(1, p.age / POM_RISE_MS);
    const hang = Math.max(0, p.age - POM_RISE_MS);
    // Untouched, it drops back down at the end.
    const fall = p.hits ? 0 : Math.max(0, p.age - POM_MS);
    p.y = HEIGHT + 100 - (HEIGHT + 100 - 290) * (1 - (1 - rise) ** 3) + Math.sin(hang / 520) * 9 + fall * fall * 0.0011;
    p.angle += ((p.hits ? 0.25 : 0.5) * ms) / 1000;
    if (p.age >= POM_MS && p.hits && !p.burst) burstPomegranate(p);
    if (p.age < POM_MS + POM_REST_MS) return;
    endStroke();
    over("time");
  }

  function burstPomegranate(p: Pomegranate) {
    p.burst = true;
    const { effects, theme } = hooks.live();
    const kind = SPECIAL.pomegranate;
    const x = width / 2;
    const angle = p.gashes.at(-1)!.angle + p.angle;
    for (const side of [1, -1] as const) {
      const [nx, ny] = [-Math.sin(angle) * side, Math.cos(angle) * side];
      halves.push({ kind, side, x, y: p.y, vx: nx * 210, vy: ny * 210 - 190, angle, spin: side * 1.1, tilt: 0.5, roll: 1.2, ptilt: 0.5, px: x, py: p.y, pangle: angle });
    }
    if (effects !== "off") {
      // The more cuts it took, the more seeds it throws.
      const count = Math.min(effects === "full" ? 30 + p.hits * 2 : 12, MAX_PARTICLES - particles.length);
      if (count > 0) particles.push(...juiceBurst(theme, x, p.y, kind, count, 620));
      for (const [dx, dy] of [[0, 0], [-150, 40], [140, -50]]) splats.push(makeSplat(theme, x + dx, p.y + dy, kind));
      splats = splats.slice(-MAX_SPLATS);
    }
    if (effects === "full") shake = { at: performance.now(), size: 8 };
    popups.push({ x, y: 112, text: `Pomegranate +${p.hits}`, life: 1.5, color: "#ff8fa0", size: 32 });
    hooks.live().play("combo", 1.2);
    hooks.live().play("squish", 0.6);
  }

  function slashPomegranate(p: Pomegranate, from: { x: number; y: number }, to: { x: number; y: number }, now: number) {
    if (p.burst || p.age >= POM_MS) return;
    const c = { x: width / 2, y: p.py + (p.y - p.py) * drawAlpha };
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const reach = SPECIAL.pomegranate.radius + HIT_SLOP;
    const t = Math.max(0, Math.min(1, ((c.x - from.x) * dx + (c.y - from.y) * dy) / (dx * dx + dy * dy)));
    const near = Math.hypot(from.x + dx * t - c.x, from.y + dy * t - c.y) <= reach;
    const length = Math.hypot(dx, dy);
    p.way += length;
    const fresh = near && (!p.inside || p.way >= POM_SLASH_WAY);
    p.inside = near && Math.hypot(to.x - c.x, to.y - c.y) <= reach;
    if (!fresh || now - p.hitAt < POM_SLASH_MS || p.hits >= POM_MOST) return;
    p.way = 0;
    p.hitAt = now;
    p.hits += 1;
    score += 1;
    bonus.pomegranate += 1;
    const angle = Math.atan2(dy, dx);
    // How far from the middle the blade went through, in radii.
    const off = Math.max(-0.7, Math.min(0.7, ((from.x - c.x) * -dy + (from.y - c.y) * dx) / length / reach));
    p.gashes.push({ angle: angle - p.angle, off });
    if (p.gashes.length > 7) p.gashes.shift();
    const { effects, theme, play } = hooks.live();
    if (effects !== "off") {
      const count = Math.min(effects === "full" ? 5 : 2, MAX_PARTICLES - particles.length);
      if (count > 0) particles.push(...juiceBurst(theme, c.x - Math.sin(angle) * off * reach, c.y + Math.cos(angle) * off * reach, SPECIAL.pomegranate, count, 340));
    }
    play("squish", 0.75 + Math.min(p.hits, 25) * 0.03);
    report();
  }

  function step(real: number) {
    if (phase === "paused" || phase === "ready") return;
    chill = Math.max(0, chill - real);
    const pace = phase !== "playing" ? 1 : finale ? (finale.burst ? 0.7 : 0.3) : chill > 0 ? ICE_RATE : 1;
    rate += (pace - rate) * Math.min(1, real / (pace < rate ? 60 : 220));
    if (Math.abs(rate - pace) < 0.005) rate = pace;
    const ms = real * rate;
    const dt = ms / 1000;
    for (const f of flyers) {
      f.pu = f.u;
      f.py = f.y;
      f.pangle = f.angle;
      f.vy += GRAVITY * dt;
      f.y += f.vy * dt;
      f.u += f.vu * dt;
      f.angle += f.spin * dt;
    }
    for (const h of halves) {
      h.px = h.x;
      h.py = h.y;
      h.pangle = h.angle;
      h.ptilt = h.tilt;
      h.vy += GRAVITY * dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.angle += h.spin * dt;
      h.tilt += h.roll * dt;
    }
    halves = halves.filter((h) => h.y < HEIGHT + 120);
    for (const p of particles) {
      p.vy += GRAVITY * p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.life -= dt / p.span;
    }
    particles = particles.filter((p) => p.life > 0);
    for (const s of splats) s.life -= dt / 2.6;
    splats = splats.filter((s) => s.life > 0);
    for (const popup of popups) popup.life -= real / 900;
    popups = popups.filter((popup) => popup.life > 0);
    if (phase !== "playing") {
      flyers = flyers.filter((f) => f.y < HEIGHT + 140);
      return;
    }

    if (stroke.count > 0 && performance.now() - stroke.lastMove > STROKE_REST_MS) endStroke();
    if (finale) {
      flyers = flyers.filter((f) => f.vy <= 0 || f.y < HEIGHT + 80);
      return stepFinale(finale, real);
    }

    time += ms;
    const left = secondsLeft();
    if (left !== lastSecond) {
      lastSecond = left;
      hooks.onTime(left);
      if (left !== null && left > 0 && left <= 5) hooks.live().play("tick", left === 1 ? 1.3 : 1);
    }
    if (left === 0) {
      if (rules().extras) return startFinale();
      endStroke();
      return over("time");
    }

    for (const f of [...flyers]) {
      const radius = f.kind?.radius ?? BOMB_RADIUS;
      if (f.vy <= 0 || f.y < HEIGHT + radius + 20) continue;
      flyers = flyers.filter((item) => item !== f);
      if (!f.kind || f.special || !rules().misses) continue;
      misses += 1;
      hooks.live().play("miss");
      popups.push({ x: Math.min(width - 50, Math.max(50, f.u * width)), y: HEIGHT - 40, text: "Missed!", life: 1, color: "#ff6b6b", size: 22 });
      report();
      if (misses >= MAX_MISSES) {
        endStroke();
        return over("misses");
      }
    }

    const duration = rules().duration;
    if (time >= nextWave && (duration === null || nextWave < duration - LAST_WAVE_MS)) scheduleWave();
    if (time >= nextGolden && (duration === null || nextGolden < duration - LAST_WAVE_MS)) scheduleGolden();
    if (hooks.live().effects === "full")
      for (const f of flyers) {
        // Golden fruit sheds its light as it goes.
        if (f.special !== "golden" || Math.random() > rate * 0.4 || particles.length >= MAX_PARTICLES) continue;
        particles.push(plainParticle(f.u * width, f.y, SPECIAL.golden.flesh, 60));
      }
    if (iceAt.length && time >= iceAt[0]) scheduleIce();
    if (queue.length) {
      const due = queue.filter((item) => item.at <= time);
      queue = queue.filter((item) => item.at > time);
      for (const item of due) launch(item);
    }
  }

  function draw(alpha: number) {
    if (!screen) return;
    drawAlpha = phase === "playing" || phase === "over" ? alpha : 1;
    const a = drawAlpha;
    const { effects, theme } = hooks.live();
    const animate = effects !== "off";
    const now = performance.now();
    const { width: cw, height: ch, dpr } = size;
    const view = fitWorld(size, width, HEIGHT);
    screen.setTransform(dpr, 0, 0, dpr, 0, 0);
    screen.fillStyle = colors.background;
    screen.fillRect(0, 0, cw, ch);
    screen.save();
    const quake = effects === "full" ? Math.max(0, 1 - (now - shake.at) / SHAKE_MS) ** 2 * shake.size : 0;
    screen.translate(view.x + Math.sin(now / 13) * quake, view.y + Math.cos(now / 17) * quake * 0.8);
    screen.scale(view.scale, view.scale);
    screen.beginPath();
    screen.rect(0, 0, width, HEIGHT);
    screen.clip();

    // The playfield goes to the screen, or (pixel art) to a small buffer drawn back up crisply.
    const pixel = theme.style === "pixel";
    const bw = Math.ceil(width / PIXEL_UNIT);
    const bh = Math.ceil(HEIGHT / PIXEL_UNIT);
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

    if (paintedFor !== `${theme.key}@${scale}`) {
      paintedFor = `${theme.key}@${scale}`;
      unpainted = warmFruit(theme, [...KINDS, ...Object.values(SPECIAL)], scale);
    }
    for (const until = now + 4; unpainted.length && performance.now() < until; ) unpainted.shift()?.();

    drawBackdrop(ctx, theme, width, HEIGHT, scale);
    if (animate) drawBackdropMotion(ctx, theme, width, HEIGHT, now);

    // Juice on the board, faint and short-lived so it never hides what's flying.
    drawSplats(ctx, splats, theme, scale);
    if (!finale) drawFrost(ctx, theme, width, HEIGHT, scale, Math.min(1, (1 - rate) / (1 - ICE_RATE)));

    for (const half of halves) {
      ctx.save();
      ctx.translate(half.px + (half.x - half.px) * a, half.py + (half.y - half.py) * a);
      ctx.rotate(half.pangle + (half.angle - half.pangle) * a);
      drawHalf(ctx, half.kind, half.side, theme, scale, half.ptilt + (half.tilt - half.ptilt) * a);
      ctx.restore();
    }

    drawJuice(ctx, particles, theme, scale);

    // The moment of the cut: a splinter of light right through the fruit.
    cutsMade = cutsMade.filter((item) => now - item.at < 130);
    for (const item of cutsMade) {
      const t = (now - item.at) / 130;
      drawSplinter(ctx, item.x, item.y, item.angle, item.long * (0.7 + t * 0.9), 5.5 * (1 - t));
    }
    if (blast) {
      const t = (now - blast.at) / 460;
      if (t < 1) drawBlast(ctx, blast.x, blast.y, t);
      else blast = null;
    }

    // Whole fruit and bombs above every effect, so hazards stay readable.
    for (const flyer of flyers) {
      const { x, y } = drawn(flyer);
      ctx.save();
      ctx.translate(x, y);
      if (flyer.kind) {
        ctx.rotate(flyer.pangle + (flyer.angle - flyer.pangle) * a);
        drawFruit(ctx, flyer.kind, theme, scale);
      } else {
        if (grazed?.flyer === flyer && now - grazed.at < 420 && animate) {
          const t = (now - grazed.at) / 420;
          ctx.strokeStyle = `rgba(255,90,70,${(1 - t).toFixed(3)})`;
          ctx.lineWidth = 5 * (1 - t) + 1;
          ctx.beginPath();
          ctx.arc(0, 0, BOMB_RADIUS + 8 + t * 34, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawBomb(ctx, theme, now, animate, scale);
      }
      ctx.restore();
    }

    if (finale && !finale.burst) {
      const kick = Math.max(0, 1 - (now - finale.hitAt) / 130);
      ctx.save();
      ctx.translate(width / 2 + (animate ? Math.sin(now / 11) * kick * 5 : 0), finale.py + (finale.y - finale.py) * a);
      ctx.rotate(finale.pangle + (finale.angle - finale.pangle) * a);
      drawFruit(ctx, SPECIAL.pomegranate, theme, scale);
      drawGashes(ctx, SPECIAL.pomegranate, finale.gashes, theme);
      ctx.restore();
    }

    // The blade: a trail that tapers toward its tail and fades within a fraction of a second.
    trail = trail.filter((point) => now - point.t < TRAIL_MS);
    drawBlade(ctx, trail, now, TRAIL_MS, theme);

    if (buffer) {
      screen.imageSmoothingEnabled = false;
      screen.drawImage(pixelCanvas, 0, 0, bw * PIXEL_UNIT, bh * PIXEL_UNIT);
      screen.imageSmoothingEnabled = true;
    }

    screen.textAlign = "center";
    if (finale && !finale.burst && finale.age < POM_MS) {
      const text = finale.hits ? `×${finale.hits}` : "Slash it!";
      screen.font = `800 ${finale.hits ? 44 + Math.max(0, 1 - (now - finale.hitAt) / 160) * 10 : 30}px ui-sans-serif, system-ui, sans-serif`;
      screen.lineWidth = 6;
      screen.lineJoin = "round";
      screen.strokeStyle = "rgba(29,20,38,.75)";
      screen.fillStyle = "#ffffff";
      screen.strokeText(text, width / 2, 112);
      screen.fillText(text, width / 2, 112);
    }
    for (const popup of popups) {
      screen.font = `700 ${popup.size}px ui-sans-serif, system-ui, sans-serif`;
      screen.fillStyle = withAlpha(popup.color, Math.min(1, popup.life * 1.6));
      if (onPaper(theme)) {
        screen.strokeStyle = withAlpha("#2b2233", Math.min(1, popup.life * 1.6));
        screen.lineWidth = 4;
        screen.lineJoin = "round";
        screen.strokeText(popup.text, popup.x, popup.y - (effects === "off" ? 0 : (1 - popup.life) * 26));
      }
      screen.fillText(popup.text, popup.x, popup.y - (effects === "off" ? 0 : (1 - popup.life) * 26));
    }

    const r = rules();
    const quiet = onPaper(theme) ? withAlpha("#2b2233", 0.5) : null;
    if (r.misses) {
      for (let i = 0; i < MAX_MISSES; i += 1) {
        const x = width - 28 - (MAX_MISSES - 1 - i) * 30;
        screen.strokeStyle = i < misses ? (quiet ? "#c81e2c" : "#ff5a5a") : (quiet ?? withAlpha(colors.foreground, 0.22));
        screen.lineWidth = 5;
        screen.lineCap = "round";
        screen.beginPath();
        screen.moveTo(x - 9, 20);
        screen.lineTo(x + 9, 38);
        screen.moveTo(x + 9, 20);
        screen.lineTo(x - 9, 38);
        screen.stroke();
      }
    } else if (r.duration !== null) {
      // Time left as a slim bar along the top edge; it warms up in the last ten seconds.
      const left = Math.max(0, finale ? 1 - finale.age / POM_MS : 1 - time / r.duration);
      screen.fillStyle = quiet ?? withAlpha(colors.foreground, 0.12);
      screen.fillRect(16, 12, width - 32, 5);
      screen.fillStyle = finale ? SPECIAL.pomegranate.flesh : chill > 0 ? (quiet ? "#3f8fc4" : SPECIAL.ice.skin) : r.duration - time < 10_000 ? colors.accent2 : colors.accent;
      screen.fillRect(16, 12, (width - 32) * left, 5);
    }

    const fade = Math.max(0, 1 - (now - flashAt) / 380);
    if (fade > 0 && effects !== "off") {
      screen.fillStyle = withAlpha(flashColor, fade * flashStrength);
      screen.fillRect(0, 0, width, HEIGHT);
    }
    screen.restore();
  }

  const stopResize = observeCanvas(canvas, (next) => {
    size = next;
    width = Math.min(1000, Math.max(400, (next.width / next.height) * HEIGHT));
    draw(drawAlpha);
  });
  reset();
  const stopLoop = startLoop(step, draw);

  return {
    get score() {
      return score;
    },
    get phase() {
      return phase;
    },
    get variant() {
      return variantOf(mode, runDate);
    },
    get metrics() {
      return { fruitsSliced, maxCombo, ...bonus };
    },
    /** Client coordinates → world coordinates. */
    toWorld(clientX: number, clientY: number) {
      const rect = canvas.getBoundingClientRect();
      const view = fitWorld(size, width, HEIGHT);
      return { x: (clientX - rect.left - view.x) / view.scale, y: (clientY - rect.top - view.y) / view.scale };
    },
    /** The blade touches down: a new stroke starts (and a waiting round begins). */
    press(point: { x: number; y: number }) {
      if (phase === "ready") start();
      endStroke();
      const now = performance.now();
      stroke = { count: 0, lastMove: now, x: point.x, y: point.y };
      lastSample = { t: now, ...point };
      trail = [{ ...point, t: now }];
      if (finale) finale.inside = false;
    },
    /**
     * One swipe segment between two pointer samples. Everything the segment crosses is cut, in the
     * order the blade reaches it, against the positions on screen; a cut item is gone, so it can't
     * be hit twice.
     */
    swipe(from: { x: number; y: number }, to: { x: number; y: number }) {
      const now = performance.now();
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length2 = dx * dx + dy * dy;
      if (length2 < 1) return;
      trail.push({ ...to, t: now });
      if (trail.length > 48) trail.shift();
      if (phase !== "playing") return;
      if (now - stroke.lastMove > STROKE_REST_MS) endStroke();
      stroke.lastMove = now;
      const speed = Math.hypot(to.x - lastSample.x, to.y - lastSample.y) / Math.max(1, now - lastSample.t);
      lastSample = { t: now, ...to };
      if (speed > 1.8 && now - lastSwoosh > 420 && hooks.live().effects !== "off") {
        lastSwoosh = now;
        hooks.live().play("swoosh", random(0.92, 1.06));
      }
      if (finale) slashPomegranate(finale, from, to, now);
      const angle = Math.atan2(dy, dx);
      const pace = Math.min(3, speed);
      const hits: { flyer: Flyer; t: number }[] = [];
      for (const flyer of flyers) {
        const c = drawn(flyer);
        const reach = flyer.kind ? flyer.kind.radius + HIT_SLOP : BOMB_RADIUS;
        const t = Math.max(0, Math.min(1, ((c.x - from.x) * dx + (c.y - from.y) * dy) / length2));
        const ex = from.x + dx * t - c.x;
        const ey = from.y + dy * t - c.y;
        const near = Math.hypot(ex, ey);
        if (near <= reach) hits.push({ flyer, t });
        else if (!flyer.kind && near < reach + NEAR_MISS && speed > 0.5 && grazed?.flyer !== flyer) grazed = { flyer, at: now };
      }
      hits.sort((p, q) => p.t - q.t);
      for (const { flyer } of hits) {
        if (phase !== "playing") break;
        cut(flyer, angle, pace);
      }
      // A blade that slipped past a bomb gets a breath of air and a red ring, once per bomb.
      if (grazed?.at === now && phase === "playing" && flyers.includes(grazed.flyer)) hooks.live().play("graze");
    },
    /** The blade lifts: the stroke is over. */
    release() {
      endStroke();
    },
    pause() {
      if (phase !== "playing") return;
      endStroke();
      trail = [];
      setPhase("paused");
    },
    resume() {
      if (phase !== "paused") return;
      // A combo can't straddle a pause.
      stroke = { ...stroke, count: 0, lastMove: performance.now() };
      setPhase("playing");
    },
    begin() {
      if (phase === "ready") start();
    },
    /** A fresh round, never straight from the input that ended the last one. */
    restart() {
      if (phase === "over" && performance.now() - overAt < RESTART_LOCK_MS) return;
      if (phase !== "over" && phase !== "ready") return;
      reset();
      start();
    },
    /** Classic, Arcade, Zen or the daily run; only between rounds. */
    setMode(next: Mode) {
      if (phase !== "ready" && phase !== "over") return;
      mode = next;
      reset();
      setPhase("ready");
    },
    destroy() {
      stopLoop();
      stopResize();
    },
  };
}

type FruitGame = ReturnType<typeof createFruit>;

const isActive = (phase: Phase) => phase === "playing" || phase === "paused";

export default function GameFruit({ records: initialRecords }: { records: Record<string, number> }) {
  const { play, effects, look } = useArcade();
  const theme = useMemo(() => fruitTheme(look), [look]);
  const { records, before, submit } = useRecords("fruit-slice", initialRecords);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<FruitGame | null>(null);
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const live = useRef({ play, effects, theme });
  const lockedBoard = useCompetitionBoard("fruit-slice");
  const lockedMode: Mode | null = lockedBoard === null ? null : lockedBoard === "arcade" || lockedBoard === "zen" ? lockedBoard : "classic";
  const [phase, setPhase] = useState<Phase>("ready");
  const [mode, setMode] = useState<Mode>(lockedMode ?? "classic");
  const [runDate, setRunDate] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [reason, setReason] = useState<Reason>("misses");
  const [tally, setTally] = useState({ sliced: 0, combo: 0, golden: 0, pomegranate: 0 });
  const today = useDailyDate();
  const { begin: beginRun, finish: finishRun, coins } = useArcadeRun("fruit-slice");

  useGameAchievementTracking("fruit-slice", phase);

  useEffect(() => {
    if (phase === "playing") beginRun(gameRef.current?.variant ?? "");
  }, [phase, beginRun]);

  useEffect(() => {
    live.current = { play, effects, theme };
  });

  const finish = useEffectEvent((final: number, why: Reason, sliced: number, combo: number, variant: string, run: { mode: Mode; bombsHit: number } & Bonus) => {
    setReason(why);
    setTally({ sliced, combo, golden: run.golden, pomegranate: run.pomegranate });
    submit(final, { variant });
    finishRun(final, { fruitsSliced: sliced, maxCombo: combo, golden: run.golden, pomegranate: run.pomegranate });
    sendAchievementEvent({ type: "run_finished", game: "fruit-slice", fruitsSliced: sliced, maxCombo: Math.min(100, combo), reason: why, mode: run.mode, bombsHit: Math.min(10_000, run.bombsHit) });
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = createFruit(canvas, {
      onPhase: setPhase,
      onScore: (next, missed) => {
        setScore(next);
        setMisses(missed);
      },
      onTime: setTimeLeft,
      onStart: setRunDate,
      onOver: (final, why, sliced, combo, variant, run) => finish(final, why, sliced, combo, variant, run),
      live: () => live.current,
    });
    gameRef.current = game;
    if (lockedMode) game.setMode(lockedMode);
    return () => {
      const metrics = game.metrics;
      submit(game.score, { keepalive: true, variant: game.variant });
      finishRun(game.score, { ...metrics }, { keepalive: true });
      if (game.phase !== "over" && metrics.fruitsSliced > 0) {
        sendAchievementEvent({ type: "run_progress", game: "fruit-slice", fruitsSliced: metrics.fruitsSliced, maxCombo: Math.min(100, metrics.maxCombo) });
      }
      game.destroy();
      gameRef.current = null;
    };
  }, [submit, finishRun, lockedMode]);

  useAway(() => gameRef.current?.pause());

  function togglePause() {
    const game = gameRef.current;
    if (game?.phase === "playing") game.pause();
    else if (game?.phase === "paused") game.resume();
    canvasRef.current?.focus({ preventScroll: true });
  }

  function restart() {
    gameRef.current?.restart();
    canvasRef.current?.focus({ preventScroll: true });
  }

  function chooseMode(next: Mode) {
    const game = gameRef.current;
    if (!game || isActive(game.phase)) return;
    game.setMode(next);
    setMode(next);
    setRunDate(null);
    canvasRef.current?.focus({ preventScroll: true });
  }

  useGameKeys((event) => {
    const game = gameRef.current;
    if (!game || event.ctrlKey || event.metaKey || event.altKey) return false;
    if (event.key === " " || event.key === "Enter") {
      if (event.repeat) return true;
      if (game.phase === "over" || game.phase === "ready") restart();
      else togglePause();
      return true;
    }
    if ((event.key === "p" || event.key === "P" || event.key === "Escape") && isActive(game.phase)) {
      if (!event.repeat) togglePause();
      return true;
    }
    return false;
  });

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const game = gameRef.current;
    if (!game || event.button !== 0 || game.phase === "paused" || game.phase === "over") return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    canvasRef.current?.focus({ preventScroll: true });
    const point = game.toWorld(event.clientX, event.clientY);
    pointer.current = { id: event.pointerId, ...point };
    game.press(point);
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const game = gameRef.current;
    const last = pointer.current;
    if (!game || !last || last.id !== event.pointerId) return;
    event.preventDefault();
    // Every sample since the last event, so a fast swipe is one continuous path.
    const samples = typeof event.nativeEvent.getCoalescedEvents === "function" ? event.nativeEvent.getCoalescedEvents() : [];
    let from = { x: last.x, y: last.y };
    for (const sample of samples.length ? samples : [event.nativeEvent]) {
      const to = game.toWorld(sample.clientX, sample.clientY);
      game.swipe(from, to);
      from = to;
    }
    pointer.current = { id: event.pointerId, ...from };
  }

  function onPointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current?.id !== event.pointerId) return;
    pointer.current = null;
    gameRef.current?.release();
  }

  const rules = RULES[mode];
  const shownDate = phase !== "ready" && runDate ? runDate : today;
  const daily = mode === "daily";
  const variant = daily ? dailyVariant(shownDate) : variantOf(mode, null);
  const best = records[variant] ?? 0;
  const shownBest = Math.max(best, score);
  const active = isActive(phase);
  const overTitle = reason === "bomb" ? "Boom! You hit a bomb" : reason === "misses" ? `${MAX_MISSES} fruit missed` : "Time's up!";

  return (
    <GameShell
      game="fruit-slice"
      title="Fruit Slice"
      leaderboard={variant}
      active={active}
      stats={
        <>
          <Stat label="Score" value={score} />
          <Stat label={daily ? (shownDate === today ? "Today's best" : "Daily best") : `${rules.label} best`} value={shownBest} highlight={score > 0 && score >= best} />
          {rules.misses ? (
            <Stat label="Missed" value={`${misses} / ${MAX_MISSES}`} className={misses === MAX_MISSES - 1 ? "border-destructive/50" : undefined} />
          ) : (
            <Stat label="Time" value={formatDuration(timeLeft ?? 0)} className={timeLeft !== null && timeLeft <= 10 && active ? "border-destructive/50" : undefined} />
          )}
          <div role="group" aria-label="Mode" hidden={lockedMode !== null} className="ml-auto flex flex-wrap items-center gap-1 self-center">
            {(Object.keys(RULES) as Mode[]).map((id) => (
              <Button
                key={id}
                size="sm"
                variant={mode === id ? "default" : "outline"}
                className="h-8 px-2.5"
                aria-pressed={mode === id}
                title={active ? "Finish or end this round to switch" : RULES[id].title}
                disabled={active}
                onClick={() => chooseMode(id)}
              >
                {RULES[id].label}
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
          <span className="font-semibold text-foreground">Daily run · {formatDailyDate(shownDate)}</span>
          <span>Arcade rules, the same fruit and bombs for everyone; retry as often as you like.</span>
          {shownDate === today ? <DailyCountdown /> : <span>This run still counts for {formatDailyDate(shownDate)}.</span>}
        </p>
      ) : null}
      <div className="arcade-stage overscroll-contain [--stage-ratio:0.8] md:[--stage-ratio:1.6]">
        <canvas
          ref={canvasRef}
          tabIndex={-1}
          aria-label={`Fruit Slice playfield (${rules.label}), score ${score}${rules.misses ? `, ${misses} of ${MAX_MISSES} fruit missed` : `, ${timeLeft ?? 0} seconds left`}.`}
          className="absolute inset-0 size-full cursor-crosshair touch-none rounded-xl outline-none select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onContextMenu={(event) => event.preventDefault()}
        />
        {phase === "ready" ? (
          <GameOverlay tone="quiet" title={daily ? "Today's run" : "Swipe to start"} actions={<Button size="sm" onClick={() => gameRef.current?.begin()}>Start</Button>}>
            {mode === "classic"
              ? `Slice fruit before it falls. Missing ${MAX_MISSES} fruit ends the round; slicing a bomb ends it at once. Golden fruit is worth ${GOLDEN_POINTS}.`
              : mode === "zen"
                ? "90 seconds of fruit and nothing else. No bombs, no misses."
                : `60 seconds to score. Golden fruit is worth ${GOLDEN_POINTS}, ice slows time, a bomb costs ${BOMB_PENALTY}. When time is up, slash the pomegranate as often as you can.`}
          </GameOverlay>
        ) : phase === "paused" ? (
          <GameOverlay title="Paused" actions={<Button size="sm" onClick={togglePause} autoFocus>Resume</Button>}>
            Score {score}
          </GameOverlay>
        ) : phase === "over" ? (
          <EndScreen
            title={overTitle}
            score={score}
            before={before[variant] ?? null}
            facts={[
              { label: "Fruit sliced", value: tally.sliced.toLocaleString("en") },
              { label: "Best combo", value: tally.combo > 1 ? `×${tally.combo}` : "—" },
              ...(tally.golden ? [{ label: "Golden fruit", value: tally.golden.toLocaleString("en") }] : []),
              ...(rules.extras ? [{ label: "Pomegranate", value: `+${tally.pomegranate}` }] : []),
            ]}
            coins={coins}
            actions={<Button onClick={restart}>{daily ? "Retry run" : "Play again"}</Button>}
          />
        ) : null}
      </div>
    </GameShell>
  );
}
