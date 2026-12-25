import { mix, withAlpha } from "./engine";
import type { Technique } from "./space-blaster-art";
import { TAU, rnd, sprite, tile, type Ctx } from "./space-blaster-kit";
import { GALAXY, GIANT, SUNS, along, boxOf, clouds, giantParts, oval, pathOf, spiral, type Part, type Point, type SectorLook } from "./space-blaster-shapes";

/**
 * Comic Book: flat color, tones made of printed dots, black ink that swells on the shaded side, feathered shadows, black
 * crackle in the clouds, and bursts instead of glows.
 */

const INK = "#0b0716";

function star(points: number, r: number, inner: number, seed: number, wild = 0.35): Point[] {
  return Array.from({ length: points * 2 }, (_, i) => {
    const a = ((i + (rnd(seed + i) - 0.5) * 0.5) / (points * 2)) * TAU;
    const d = i % 2 ? r * inner * (0.9 + rnd(seed + i * 3) * 0.2) : r * (1 - rnd(seed + i * 7) * wild);
    return [Math.cos(a) * d, Math.sin(a) * d];
  });
}

/** Printed dots on a slanted grid; `tone` says how dark a place is, 0 to 1. */
function dots(g: Ctx, x0: number, y0: number, x1: number, y1: number, pitch: number, tone: (x: number, y: number) => number) {
  g.beginPath();
  const row = pitch / 2;
  for (let j = Math.floor(y0 / row); j * row <= y1; j += 1)
    for (let i = Math.floor(x0 / pitch); i * pitch <= x1; i += 1) {
      const [x, y] = [i * pitch + (j % 2 ? pitch / 2 : 0), j * row];
      const r = pitch * 0.56 * Math.sqrt(Math.max(0, Math.min(1, tone(x, y))));
      if (r < pitch * 0.09) continue;
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, TAU);
    }
  g.fill();
}

function body(g: Ctx, parts: Part[], k: number) {
  const whole = boxOf(parts.flatMap((p) => p.points)).size;
  const heavy = Math.min(2.2, 0.8 + whole / 60);
  g.lineJoin = g.lineCap = "round";
  for (const p of parts) {
    const b = boxOf(p.points);
    if (p.kind === "seam") {
      g.strokeStyle = p.color === "#ff9a3c" ? INK : INK;
      g.lineWidth = p.color === "#ff9a3c" ? 3.2 : 1.1;
      g.stroke(pathOf(p.points, false));
      if (p.color === "#ff9a3c") {
        g.strokeStyle = "#ffd23d";
        g.lineWidth = 1.5;
        g.stroke(pathOf(p.points, false));
      }
      continue;
    }
    const path = pathOf(p.points);
    const small = b.size < 9;
    if (p.kind !== "mark") {
      // The line is thin toward the light and swells on the other side.
      g.strokeStyle = g.fillStyle = INK;
      g.lineWidth = small ? 1.6 : heavy * 1.25;
      g.stroke(path);
      g.save();
      g.translate(heavy * (small ? 0.2 : 0.55), heavy * (small ? 0.3 : 0.8));
      g.stroke(path);
      g.restore();
    }
    g.fillStyle = p.color;
    g.fill(path);
    if (small && p.kind !== "lamp") continue;
    g.save();
    g.clip(path);
    if (p.kind === "plate") {
      const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
      const depth = (x: number, y: number) => ((x - cx) / (b.w || 1)) * 0.75 + ((y - cy) / (b.h || 1)) * 0.95;
      // Flat shadow on the far side, dots where it turns.
      g.fillStyle = p.shade;
      const shift = Math.min(b.w, b.h) * 0.24;
      const lit = new Path2D();
      lit.rect(b.x0 - 9, b.y0 - 9, b.w + 18, b.h + 18);
      lit.addPath(path, new DOMMatrix().translate(-shift, -shift * 1.15));
      g.fill(lit, "evenodd");
      dots(g, b.x0, b.y0, b.x1, b.y1, Math.max(2.1, 3.6 / k), (x, y) => (depth(x, y) + 0.16) * 1.35);
      // A flat light along the near edge.
      g.fillStyle = p.light;
      const near = new Path2D();
      near.rect(b.x0 - 9, b.y0 - 9, b.w + 18, b.h + 18);
      near.addPath(path, new DOMMatrix().translate(Math.min(1.8, b.size * 0.05), Math.min(2.2, b.size * 0.06)));
      g.fill(near, "evenodd");
      // Feathering: short strokes of the brush reaching in from the shaded edge.
      if (b.size > 20) {
        g.fillStyle = INK;
        g.beginPath();
        for (const e of along(p.points, b.size > 300 ? 9 : 2.9)) {
          const facing = e.nx * 0.55 + e.ny * 0.84;
          if (facing < 0.35) continue;
          const long = Math.min(b.size * 0.16, 14) * facing * (0.55 + rnd(e.at * 3 + b.w) * 0.6) * (b.size > 300 ? 3 : 1);
          const wide = b.size > 300 ? 2.6 : 0.75;
          // They all lean the same way, as one hand draws them.
          const [tx, ty] = [e.x - (e.nx * 0.6 + 0.4) * long, e.y - (e.ny * 0.6 + 0.35) * long];
          g.moveTo(e.x - e.ny * wide, e.y + e.nx * wide);
          g.lineTo(tx, ty);
          g.lineTo(e.x + e.ny * wide, e.y - e.nx * wide);
        }
        g.fill();
      }
    } else if (p.kind === "glass") {
      g.fillStyle = p.shade;
      g.fill(pathOf(p.points.map(([x, y]): Point => [x + b.w * 0.25, y + b.h * 0.42])));
      g.strokeStyle = "#ffffff";
      g.lineWidth = b.w * 0.2;
      g.beginPath();
      g.moveTo(b.x0 + b.w * 0.26, b.y0 + b.h * 0.42);
      g.lineTo(b.x0 + b.w * 0.42, b.y0 + b.h * 0.18);
      g.stroke();
    } else if (p.kind === "lamp") {
      g.fillStyle = "#ffffff";
      const r = b.w * 0.26;
      g.beginPath();
      g.arc(b.x0 + b.w * 0.4, b.y0 + b.h * 0.38, r, 0, TAU);
      g.fill();
    }
    g.restore();
    if (p.kind === "mark" && b.size > 5) {
      g.strokeStyle = INK;
      g.lineWidth = b.size > 100 ? 1.6 : 0.8;
      g.stroke(path);
    }
  }
}

/** Black crackle: beads of ink strewn along a curve, with the color of the cloud showing between them. */
function crackle(g: Ctx, x: number, y: number, seed: number, color: string, ground: string) {
  const beads = Array.from({ length: 34 }, (_, i) => {
    const t = i / 33;
    const a = seed + t * 2.6;
    const wide = Math.sin(t * Math.PI);
    return { x: x + Math.cos(a) * 62 + (rnd(seed + i) - 0.5) * 46 * wide, y: y + Math.sin(a) * 62 + (rnd(seed + i * 3) - 0.5) * 46 * wide, r: 1.2 + rnd(seed + i * 5) ** 2 * 8 * (0.3 + wide) };
  });
  for (const [grow, tone] of [[2.6, color], [0, ground]] as const) {
    g.fillStyle = tone;
    g.beginPath();
    for (const b of beads) {
      g.moveTo(b.x + b.r + grow, b.y);
      g.arc(b.x, b.y, b.r + grow, 0, TAU);
    }
    g.fill();
  }
}

function space(g: Ctx, s: SectorLook, width: number, height: number, k: number) {
  const at = clouds(s, width, height);
  for (const tint of s.tints) {
    const tone = (x: number, y: number) => {
      const c = at(x, y);
      return c.tint === tint ? c.thick * (0.35 + c.lead * 0.65) : 0;
    };
    // Two printed tones: a dark one that closes up in the middle of a cloud, and a bright one on top of it.
    g.fillStyle = mix(s.base, tint, 0.34);
    dots(g, 0, 0, width, height, 6.4, (x, y) => tone(x, y) * 1.9 - 0.45);
    g.fillStyle = mix(s.base, tint, 0.6);
    dots(g, 0, 0, width, height, 6.4, (x, y) => tone(x, y) * 1.25 - 0.62);
  }
  if (s.feature === "giant") {
    g.save();
    g.translate(width * GIANT.x, height * GIANT.y);
    body(g, giantParts(Math.min(width, height) * GIANT.r).map((p) => ({ ...p, color: mix(p.color, s.base, 0.3), light: mix(p.light, s.base, 0.4) })), k);
    g.restore();
  } else if (s.feature === "binary")
    for (const sun of SUNS) {
      g.save();
      g.translate(width * sun.x, height * sun.y);
      for (const [r, tone] of [[3.6, mix(s.base, sun.color, 0.3)], [2.5, mix(s.base, sun.color, 0.6)], [1.7, sun.color]] as const) {
        g.fillStyle = tone;
        g.fill(pathOf(star(22, sun.r * r, 0.62, sun.r, 0.25)));
      }
      body(g, [{ kind: "plate", points: oval(0, 0, sun.r), color: "#fff6dc", shade: sun.color, light: "#ffffff" }], k);
      g.restore();
    }
  else if (s.feature === "spiral") {
    const [x, y] = [width * GALAXY.x, height * GALAXY.y];
    for (const [grow, tone] of [[7, mix(s.base, "#7d95ea", 0.45)], [3.4, "#a8c4ff"], [0.4, "#fff4d0"]] as const) {
      g.fillStyle = tone;
      g.beginPath();
      for (const p of spiral(150)) {
        const r = Math.max(0.3, (1 - p.t) * 3.4 * p.seed + grow * (0.3 + (1 - p.t) * 0.7));
        g.moveTo(x + p.x + r, y + p.y);
        g.arc(x + p.x, y + p.y, r, 0, TAU);
      }
      g.fill();
    }
    g.fill(pathOf(oval(x, y, 15, 9)));
  }
  for (let i = 0; i < 4; i += 1) crackle(g, width * (0.14 + ((i * 0.37) % 0.8)), height * ((i + 0.3) / 4), i * 1.9 + s.tints[0].charCodeAt(3), mix(s.base, mix(s.tints[i % s.tints.length], "#ffffff", 0.2), 0.46), mix(s.base, "#000000", 0.55));
}

/** An explosion, from the outside in: ink, color, yellow, white. */
function burst(c: Ctx, r: number, color: string, kind: number, fade: number) {
  const step = Math.max(3, Math.round(r / 3) * 3);
  sprite(c, `comic|burst|${step}|${color}|${kind}|${fade}`, step * 2.3, step * 2.3, (g) => {
    g.lineJoin = "round";
    const points = step > 18 ? 13 : step > 8 ? 9 : 6;
    g.fillStyle = g.strokeStyle = INK;
    g.lineWidth = Math.min(3.4, step * 0.14);
    const outer = pathOf(star(points, step, 0.56, kind * 17));
    g.stroke(outer);
    g.save();
    g.translate(step * 0.035, step * 0.05);
    g.stroke(outer);
    g.restore();
    g.fillStyle = color;
    g.fill(outer);
    if (step > 18) {
      g.save();
      g.clip(outer);
      g.fillStyle = mix(color, INK, 0.45);
      dots(g, -step, -step, step, step, 3.4, (x, y) => (Math.hypot(x, y) / step) * 1.3 - 0.62);
      g.restore();
    }
    g.fillStyle = "#ffd23d";
    if (fade < 2) g.fill(pathOf(star(points, step * 0.7, 0.58, kind * 29)));
    g.fillStyle = fade < 2 ? "#ffffff" : INK;
    g.fill(pathOf(star(points, step * (fade ? 0.34 : 0.46), 0.62, kind * 41)));
  });
}

export const comic: Technique = {
  name: "comic",
  body,
  pad: 5,
  turns: 16,
  back(c, s, width, height, scroll, speed, now, animate) {
    tile(c, `comic|${s.base}${s.tints[0]}`, width, height, scroll * 0.12, mix(s.base, s.tints[0], 0.1), (g, k) => space(g, s, width, height, k), true);
    // Stars: dots and four-pointed sparkles in plain white.
    c.fillStyle = mix(s.dust, "#ffffff", 0.4);
    c.beginPath();
    for (let i = 0; i < 54; i += 1) {
      const z = 0.25 + rnd(i + 11) * 0.8;
      const [x, y] = [rnd(i + 33) * width, (rnd(i) * height + scroll * z) % height];
      if (speed > 8) {
        const w = 0.5 + z;
        c.moveTo(x - w, y);
        c.lineTo(x, y - Math.min(90, speed * z));
        c.lineTo(x + w, y);
      } else if (i % 5) {
        c.moveTo(x + z * 1.2, y);
        c.arc(x, y, z * 1.2, 0, TAU);
      } else {
        const r = (3 + z * 4) * (animate ? 0.8 + 0.2 * Math.sin(now / 260 + i) : 1);
        for (let p = 0; p < 8; p += 1) {
          const d = p % 2 ? r * 0.16 : r;
          const a = (p * Math.PI) / 4;
          if (p) c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
          else c.moveTo(x + d, y);
        }
      }
    }
    c.fill();
  },
  flame(g, color, frame) {
    const long = [25, 21, 28][frame];
    const tongue = (w: number, l: number) => pathOf([[-w, 0], [-w * 1.25, l * 0.3], [-w * 0.75, l * 0.46], [-w * 0.8, l * 0.7], [(frame - 1) * w * 0.3, l], [w * 0.6, l * 0.62], [w * 0.85, l * 0.5], [w * 1.2, l * 0.28], [w, 0]]);
    g.lineJoin = "round";
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.stroke(tongue(4.2, long));
    g.fillStyle = color;
    g.fill(tongue(4.2, long));
    g.fillStyle = mix(color, "#fff6c0", 0.62);
    g.fill(tongue(2.6, long * 0.62));
    g.fillStyle = "#ffffff";
    g.fill(tongue(1.3, long * 0.34));
  },
  shot(g, shape, color, core) {
    const path = pathOf(shape);
    g.lineJoin = "round";
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.stroke(path);
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 2.6;
    g.stroke(path);
    g.fill(path);
    g.scale(0.62, 0.72);
    g.fillStyle = core;
    g.fill(path);
  },
  enemyShot(g, r, color) {
    g.lineJoin = "round";
    const spikes = pathOf(star(9, r * 1.9, 0.66, 3, 0.1));
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.stroke(spikes);
    g.fillStyle = mix(color, "#ff1a2a", 0.2);
    g.fill(spikes);
    g.fillStyle = INK;
    g.fill(pathOf(oval(0, 0, r * 0.98)));
    g.fillStyle = "#ffffff";
    g.fill(pathOf(oval(0, 0, r * 0.74)));
  },
  particle(c, p, back) {
    const t = p.life / p.max;
    if (back !== (p.kind === "smoke" || p.kind === "debris")) return;
    if (p.kind === "smoke") {
      const r = p.size * (1 + (1 - t) * 0.9) * Math.min(1, t * 2.2);
      const tone = mix(p.color, "#ffffff", 0.35);
      const step = Math.max(2, Math.round(r / 2) * 2);
      c.save();
      c.translate(p.x, p.y);
      sprite(c, `comic|puff|${tone}|${step}`, step * 3.4, step * 3.4, (g) => {
        for (const [grow, color] of [[1.3, INK], [0, tone]] as const) {
          g.fillStyle = color;
          for (let i = 0; i < 6; i += 1) g.fill(pathOf(oval(Math.cos(i * 1.05) * step * 0.62, Math.sin(i * 1.05) * step * 0.5, step * (0.5 + rnd(i) * 0.2) + grow, undefined, 14)));
        }
        g.fillStyle = mix(tone, "#ffffff", 0.5);
        g.fill(pathOf(oval(-step * 0.3, -step * 0.3, step * 0.5, step * 0.36, 14)));
      });
      c.restore();
    } else if (p.kind === "debris") {
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.angle);
      const s = p.size * Math.min(1, t * 2);
      c.fillStyle = INK;
      c.fillRect(-s * 0.5 - 1, -s * 0.4 - 1, s + 2.4, s * 0.8 + 2.4);
      c.fillStyle = mix(p.color, "#ffffff", 0.2);
      c.fillRect(-s * 0.5, -s * 0.4, s, s * 0.8);
      c.restore();
    } else if (p.kind === "spark") {
      // Action lines: a wedge of ink with color in it.
      const [dx, dy] = [p.vx * 0.085, p.vy * 0.085];
      const l = Math.hypot(dx, dy) || 1;
      for (const [w, color] of [[p.size * 1.5, INK], [p.size * 0.8, p.color]] as const) {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(p.x - (dy / l) * w * t, p.y + (dx / l) * w * t);
        c.lineTo(p.x + (dy / l) * w * t, p.y - (dx / l) * w * t);
        c.lineTo(p.x - dx * (0.4 + t), p.y - dy * (0.4 + t));
        c.fill();
      }
    } else if (p.kind === "ring") {
      const r = p.size * (1 - t * t) + 2;
      for (const [w, color] of [[4.5 * t + 2.4, INK], [4.5 * t, p.color]] as const) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        c.arc(p.x, p.y, r, 0, TAU);
        c.stroke();
      }
    } else if (p.size < 7) {
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(p.x, p.y, p.size * 0.62 * t, 0, TAU);
      c.fill();
    } else {
      c.save();
      c.translate(p.x, p.y);
      burst(c, p.size * (0.55 + Math.min(1, (1 - t) * 3) * 0.35) * (t < 0.3 ? 0.4 + t * 2 : 1), p.color, Math.floor(p.angle * 0.6) % 4, t > 0.6 ? 0 : t > 0.3 ? 1 : 2);
      c.restore();
    }
  },
  pickup(g, color, sign, k) {
    g.fillStyle = INK;
    g.fill(pathOf(oval(0.8, 1.2, 13)));
    body(g, [{ kind: "plate", points: oval(0, 0, 11.4), color, shade: mix(color, INK, 0.4), light: "#ffffff" }], k);
    g.lineJoin = "round";
    for (const s of sign) {
      g.strokeStyle = INK;
      g.lineWidth = 2.6;
      g.stroke(pathOf(s));
      g.fillStyle = "#ffffff";
      g.fill(pathOf(s));
    }
  },
  shield(g) {
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.stroke(pathOf(oval(0, 0, 29)));
    g.strokeStyle = "#8fe9ff";
    g.lineWidth = 2;
    g.stroke(pathOf(oval(0, 0, 29)));
    g.fillStyle = withAlpha("#bff4ff", 0.7);
    g.save();
    g.clip(pathOf(oval(0, 0, 28)));
    dots(g, -30, -30, 30, 30, 4, (x, y) => (Math.hypot(x, y) / 29) * 2.2 - 1.7);
    g.restore();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 2.6;
    g.lineCap = "round";
    g.beginPath();
    g.arc(0, 0, 24.5, Math.PI * 1.08, Math.PI * 1.36);
    g.stroke();
  },
  aim: { color: "#ff5078", width: 2.4, dash: [8, 6] },
};
