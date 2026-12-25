/**
 * Flutter's journey: every 25 pillars the sky moves on (day, sunset, night, storm, space) and the course gets one
 * new twist. This file holds what each stage does to the pillars, plus the pickups and the small particles. How each
 * place looks is in flutter-scape.ts.
 */

import { withAlpha } from "./engine";
import { GAP } from "./flutter-base";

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

export type Particle = { kind: "puff" | "feather" | "shard"; x: number; y: number; vx: number; vy: number; turn: number; spin: number; age: number; life: number; size: number; color?: string };

const spread = (amount: number) => (Math.random() * 2 - 1) * amount;

/** Purely cosmetic, so these use Math.random and never the course's generator. */
export function puffs(x: number, y: number, count: number): Particle[] {
  return Array.from({ length: count }, () => ({ kind: "puff", x: x - 4 + spread(7), y: y + 11 + spread(3), vx: -0.9 + spread(0.8), vy: 1.5 + Math.random() * 1.1, turn: 0, spin: 0, age: 0, life: 20 + Math.random() * 10, size: 4 + Math.random() * 4 }));
}
export function feathers(x: number, y: number, count: number, colors = ["#fffaf0"]): Particle[] {
  return Array.from({ length: count }, (_, i) => ({ kind: "feather", color: colors[i % colors.length], x, y, vx: -1 + spread(3.6), vy: -2.2 + spread(2.6), turn: Math.random() * 6.3, spin: spread(0.14), age: 0, life: 60 + Math.random() * 45, size: 6 + Math.random() * 5 }));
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
      ctx.fillStyle = p.color ?? "#fffaf0";
      ctx.strokeStyle = withAlpha("#3a2030", 0.35);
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
