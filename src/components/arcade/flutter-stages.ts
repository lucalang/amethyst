/**
 * Flutter's journey: every 25 pillars the sky moves on (day, sunset, night, storm, space) and the course gets one
 * new twist. This file holds what each stage does to the pillars, plus the drawing of its light and weather, the
 * pickups and the small particles. The light is laid over the player's own scenery, so equipped cosmetics still show.
 */

import { withAlpha } from "./engine";
import { GAP, GROUND, HEIGHT, WIDTH } from "./flutter-look";

type Ctx = CanvasRenderingContext2D;

export const STAGE_LENGTH = 25;

type Stage = {
  name: string;
  /** Shown under the name when the stage begins. */
  twist: string;
  gap: number;
  /** How likely a pillar is to drift up and down, and how far. */
  drift: number;
  driftReach: number;
  /** Runs of tight gaps close together in height. */
  narrows: boolean;
  /** Crystal gates whose gap slowly opens and closes. */
  gates: boolean;
};

export const STAGES: Stage[] = [
  { name: "Day", twist: "", gap: GAP, drift: 0, driftReach: 0, narrows: false, gates: false },
  { name: "Sunset", twist: "Some pillars start to move", gap: 162, drift: 0.45, driftReach: 34, narrows: false, gates: false },
  { name: "Night", twist: "Narrow stretches ahead", gap: 160, drift: 0.2, driftReach: 26, narrows: true, gates: false },
  { name: "Storm", twist: "Some gates open and close", gap: 158, drift: 0.25, driftReach: 28, narrows: false, gates: true },
  { name: "Space", twist: "Everything at once", gap: 154, drift: 0.5, driftReach: 38, narrows: true, gates: true },
];

export const stageAt = (pillar: number) => Math.min(STAGES.length - 1, Math.floor(pillar / STAGE_LENGTH));

/** The gap of one pillar. Beyond the last stage it keeps closing, slowly, down to a fair minimum. */
export function gapFor(pillar: number) {
  const stage = STAGES[stageAt(pillar)];
  if (stage.narrows && isNarrow(pillar)) return 142;
  return Math.max(144, stage.gap - Math.max(0, pillar - STAGE_LENGTH * STAGES.length) * 0.12);
}

/** Four pillars out of every twelve, in the stages that have narrow stretches. */
export const isNarrow = (pillar: number) => STAGES[stageAt(pillar)].narrows && pillar % 12 >= 5 && pillar % 12 < 9;

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

function wash(ctx: Ctx, op: GlobalCompositeOperation, stops: [number, string][], alpha: number, height = HEIGHT) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.globalCompositeOperation = "source-over";
}

function stars(ctx: Ctx, count: number, offset: number, now: number, animate: boolean, weight: number) {
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < count; i += 1) {
    const depth = 0.03 + hash(i + 5) * 0.05;
    const x = (((hash(i) * WIDTH - offset * depth) % WIDTH) + WIDTH) % WIDTH;
    const y = hash(i + 91) * (GROUND - 60);
    const twinkle = animate ? 0.65 + 0.35 * Math.sin(now / 600 + i * 2.1) : 0.85;
    ctx.globalAlpha = weight * twinkle * (0.35 + hash(i + 33) * 0.6);
    const r = 0.7 + hash(i + 17) * 1.3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function disc(ctx: Ctx, x: number, y: number, r: number, inner: string, outer: string, glow: string, weight: number) {
  ctx.globalAlpha = weight;
  const halo = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 3.4);
  halo.addColorStop(0, withAlpha(glow, 0.5));
  halo.addColorStop(1, withAlpha(glow, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(x - r * 3.4, y - r * 3.4, r * 6.8, r * 6.8);
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  body.addColorStop(0, inner);
  body.addColorStop(1, outer);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A stage's light and sky, over the scenery and behind the pillars. `weight` fades it in and out. */
export function drawStageSky(ctx: Ctx, stage: number, weight: number, offset: number, now: number, animate: boolean) {
  if (stage === 0 || weight <= 0) return;
  ctx.save();
  if (stage === 1) {
    wash(ctx, "multiply", [[0, "#a86fb0"], [0.5, "#ff9c73"], [1, "#ffcf8a"]], weight * 0.72, GROUND);
    disc(ctx, 350, 400, 44, "#fff3c9", "#ffb45c", "#ff9a4d", weight * 0.95);
    wash(ctx, "soft-light", [[0, "#5a2a7a"], [0.65, "#ff7a3d"], [1, "#ffd27a"]], weight * 0.55, GROUND);
  } else if (stage === 2) {
    wash(ctx, "multiply", [[0, "#16204f"], [0.6, "#2d3b7d"], [1, "#4a5aa0"]], weight * 0.88, GROUND);
    stars(ctx, 60, offset, now, animate, weight);
    disc(ctx, 372, 118, 27, "#fffdf0", "#d5dcf5", "#b9c8ff", weight * 0.95);
  } else if (stage === 3) {
    wash(ctx, "multiply", [[0, "#3a4252"], [0.55, "#5d6879"], [1, "#8793a3"]], weight * 0.86, GROUND);
    // Slow banks of cloud along the top.
    for (let layer = 0; layer < 2; layer += 1) {
      const span = 190;
      const shift = (offset * (0.12 + layer * 0.1)) % span;
      ctx.fillStyle = layer ? "#39414f" : "#525c6c";
      ctx.globalAlpha = weight * 0.82;
      for (let i = -1; i < WIDTH / span + 2; i += 1) {
        const x = i * span - shift + layer * 80;
        ctx.beginPath();
        for (let puff = 0; puff < 5; puff += 1) {
          const px = x + puff * 42;
          const r = 40 + ((puff * 13 + layer * 7) % 17);
          ctx.moveTo(px + r, 4 - layer * 14);
          ctx.arc(px, 4 - layer * 14, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
  } else {
    wash(ctx, "multiply", [[0, "#0a0718"], [0.55, "#1d1240"], [1, "#4a2a6e"]], weight * 0.94, GROUND);
    for (const [x, y, r, color] of [[110, 210, 170, "#7b3fd0"], [380, 330, 190, "#1f7fc4"]] as const) {
      ctx.globalAlpha = weight * 0.32;
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, color);
      cloud.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = cloud;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    stars(ctx, 110, offset * 1.6, now, animate, weight);
    disc(ctx, 360, 150, 42, "#ffd9a8", "#b5563f", "#ff9a6b", weight);
    ctx.globalAlpha = weight * 0.85;
    ctx.strokeStyle = "#f6dcb8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(360, 150, 72, 15, -0.32, -0.25, Math.PI + 0.25);
    ctx.stroke();
  }
  ctx.restore();
}

/** The stage's light on everything in front (pillars, ground, the flyer), and the storm's rain. */
export function drawStageFront(ctx: Ctx, stage: number, weight: number, now: number, animate: boolean, full: boolean) {
  if (stage === 0 || weight <= 0) return;
  ctx.save();
  const tint = ["", "#ffb27a", "#5c6cc4", "#808c9e", "#7a62c4"][stage];
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = weight * [0, 0.3, 0.6, 0.5, 0.6][stage];
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.globalCompositeOperation = "source-over";
  if (stage === 3 && animate) {
    ctx.strokeStyle = "#dbe6f5";
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = weight * 0.34;
    ctx.beginPath();
    for (let i = 0; i < (full ? 70 : 32); i += 1) {
      const fall = 0.75 + hash(i + 7) * 0.5;
      const y = ((hash(i) * 800 + now * fall) % 720) - 50;
      const x = (((hash(i + 41) * 620 - now * fall * 0.22) % 620) + 620) % 620 - 40;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 19);
    }
    ctx.stroke();
    if (full) {
      // A soft sheet of distant lightning every few seconds, never a hard flash.
      const beat = (now % 7400) / 7400;
      const glow = beat < 0.05 ? Math.sin((beat / 0.05) * Math.PI) : 0;
      if (glow > 0) wash(ctx, "screen", [[0, "#cfe0ff"], [0.7, "#5c6a86"], [1, "#000000"]], weight * glow * 0.3);
    }
  }
  ctx.restore();
}

/**
 * A breathing gate: the pillars' pointed tips glow brighter the more the gate has closed, so its rhythm reads at a
 * glance. `closed` runs from 0 (fully open) to 1 (as narrow as it gets); `tip` is how far the point reaches.
 */
export function drawGate(ctx: Ctx, x: number, gapY: number, gap: number, width: number, tip: number, closed: number, glow: boolean) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = withAlpha("#ffe7a3", 0.45 + closed * 0.55);
  ctx.lineWidth = 2.5 + closed * 1.5;
  if (glow) {
    ctx.shadowColor = "#ffd36b";
    ctx.shadowBlur = 4 + closed * 12;
  }
  for (const side of [-1, 1]) {
    const edge = gapY + (side * gap) / 2;
    ctx.beginPath();
    ctx.moveTo(x - width / 2 + 2, edge + side * tip);
    ctx.lineTo(x, edge);
    ctx.lineTo(x + width / 2 - 2, edge + side * tip);
    ctx.stroke();
  }
  ctx.restore();
}

export type PickupKind = "shield" | "slow" | "tiny";
export const PICKUP_RADIUS = 17;
const PICKUP_COLORS: Record<PickupKind, string> = { shield: "#5fd0ff", slow: "#c9a2ff", tiny: "#7ff0b0" };

/** A bubble with its power inside: a shield, an hourglass that slows time, or a small gem that shrinks the flyer. */
export function drawPickup(ctx: Ctx, kind: PickupKind, x: number, y: number, now: number, animate: boolean) {
  const color = PICKUP_COLORS[kind];
  const bob = animate ? Math.sin(now / 320) * 3 : 0;
  ctx.save();
  ctx.translate(x, y + bob);
  bubble(ctx, PICKUP_RADIUS, color, 0.5);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = withAlpha("#10203a", 0.55);
  ctx.lineWidth = 1.4;
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (kind === "shield") {
    ctx.moveTo(0, -8.5);
    ctx.quadraticCurveTo(4, -5.8, 7, -5.8);
    ctx.quadraticCurveTo(7.4, 4, 0, 8.8);
    ctx.quadraticCurveTo(-7.4, 4, -7, -5.8);
    ctx.quadraticCurveTo(-4, -5.8, 0, -8.5);
  } else if (kind === "tiny") {
    // A small cut gem with arrows pointing in: it makes you smaller.
    ctx.moveTo(0, -5.5);
    ctx.lineTo(4.5, -1.5);
    ctx.lineTo(0, 5.5);
    ctx.lineTo(-4.5, -1.5);
    ctx.closePath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * 11, 0);
      ctx.lineTo(side * 7.5, -2.6);
      ctx.lineTo(side * 7.5, 2.6);
      ctx.closePath();
    }
  } else {
    ctx.moveTo(-6, -8);
    ctx.lineTo(6, -8);
    ctx.quadraticCurveTo(5.4, -2.6, 1.2, 0);
    ctx.quadraticCurveTo(5.4, 2.6, 6, 8);
    ctx.lineTo(-6, 8);
    ctx.quadraticCurveTo(-5.4, 2.6, -1.2, 0);
    ctx.quadraticCurveTo(-5.4, -2.6, -6, -8);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function bubble(ctx: Ctx, r: number, color: string, fill: number) {
  const body = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  body.addColorStop(0, withAlpha("#ffffff", fill * 0.5));
  body.addColorStop(0.65, withAlpha(color, fill * 0.55));
  body.addColorStop(1, withAlpha(color, Math.min(1, fill * 1.8)));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = withAlpha("#ffffff", 0.85);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
}

/**
 * What the flyer currently carries: the bubble around it, and a ring for each timed power that runs down as it
 * wears off (slow time outside, tiny inside). The tiny ring blinks in its last stretch, before the flyer grows back.
 */
export function drawPowers(ctx: Ctx, x: number, y: number, shield: boolean, slow: number, tiny: number, now: number) {
  ctx.save();
  ctx.translate(x, y);
  if (shield) bubble(ctx, 25, PICKUP_COLORS.shield, 0.3);
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  if (slow > 0) {
    ctx.strokeStyle = PICKUP_COLORS.slow;
    ctx.beginPath();
    ctx.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * slow);
    ctx.stroke();
  }
  if (tiny > 0) {
    ctx.strokeStyle = PICKUP_COLORS.tiny;
    if (tiny < 0.2) ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(now / 90));
    ctx.beginPath();
    ctx.arc(0, 0, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * tiny);
    ctx.stroke();
  }
  ctx.restore();
}

export type Particle = { kind: "puff" | "feather" | "shard"; x: number; y: number; vx: number; vy: number; turn: number; spin: number; age: number; life: number; size: number };

const spread = (amount: number) => (Math.random() * 2 - 1) * amount;

/** Purely cosmetic, so these use Math.random and never the course's generator. */
export function puffs(x: number, y: number, count: number): Particle[] {
  return Array.from({ length: count }, () => ({ kind: "puff", x: x - 4 + spread(7), y: y + 11 + spread(3), vx: -0.9 + spread(0.8), vy: 1.5 + Math.random() * 1.1, turn: 0, spin: 0, age: 0, life: 20 + Math.random() * 10, size: 4 + Math.random() * 4 }));
}
export function feathers(x: number, y: number, count: number): Particle[] {
  return Array.from({ length: count }, () => ({ kind: "feather", x, y, vx: -1 + spread(3.6), vy: -2.2 + spread(2.6), turn: Math.random() * 6.3, spin: spread(0.14), age: 0, life: 60 + Math.random() * 45, size: 6 + Math.random() * 5 }));
}
export function shards(x: number, y: number, count: number): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return { kind: "shard", x: x + Math.cos(angle) * 22, y: y + Math.sin(angle) * 22, vx: Math.cos(angle) * 3, vy: Math.sin(angle) * 3, turn: angle, spin: spread(0.2), age: 0, life: 22 + Math.random() * 10, size: 4 + Math.random() * 3 };
  });
}

export function moveParticles(particles: Particle[], drag: number): Particle[] {
  for (const p of particles) {
    p.age += 1;
    p.x += p.vx - drag;
    p.y += p.vy;
    p.turn += p.spin;
    p.vx *= 0.95;
    // Feathers sink slowly and sway; puffs just spread out.
    p.vy = p.kind === "feather" ? Math.min(1.5, p.vy * 0.95 + 0.07) : p.vy * 0.92;
    if (p.kind === "feather") p.x += Math.sin(p.age / 9 + p.size) * 0.7;
  }
  return particles.filter((p) => p.age < p.life);
}

export function drawParticles(ctx: Ctx, particles: Particle[]) {
  if (!particles.length) return;
  ctx.save();
  for (const p of particles) {
    const t = p.age / p.life;
    if (p.kind === "puff") {
      ctx.globalAlpha = (1 - t) * 0.55;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.6 + t * 1.1), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.globalAlpha = Math.min(1, (1 - t) * 2);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.turn);
    if (p.kind === "feather") {
      ctx.fillStyle = "#fffaf0";
      ctx.strokeStyle = withAlpha("#5a4a3a", 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-p.size, 0);
      ctx.quadraticCurveTo(-p.size * 0.1, -p.size * 0.6, p.size, 0);
      ctx.quadraticCurveTo(-p.size * 0.1, p.size * 0.6, -p.size, 0);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-p.size * 1.4, 0);
      ctx.lineTo(p.size * 0.6, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#d4f3ff";
      ctx.beginPath();
      ctx.moveTo(-p.size, -p.size * 0.4);
      ctx.lineTo(p.size, 0);
      ctx.lineTo(-p.size * 0.4, p.size * 0.7);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}
