import { mix, withAlpha } from "./engine";
import type { Technique } from "./space-blaster-art";
import { TAU, bloom, canvasOf, overlay, rnd, sprite, tile, type Ctx } from "./space-blaster-kit";
import { GALAXY, GIANT, SUNS, along, boxOf, clouds, giantParts, oval, pathOf, spiral, type Part, type SectorLook } from "./space-blaster-shapes";

/**
 * Pulp Cover: gouache in the manner of old science-fiction magazines. Bodies are built from single brush strokes, lit hard
 * and warm from the left with the far side sunk in shadow, then printed on cheap paper that has been read many times.
 */

const DEEP = "#150b1d";
const SUN = "#ffdf9e";

/** One stroke of a flat brush: a body of paint with ragged bristle marks in slightly different tones. */
function dab(g: Ctx, x: number, y: number, long: number, wide: number, angle: number, color: string, seed: number, alpha = 1) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const bend = (rnd(seed) - 0.5) * wide * 1.2;
  const line = (off: number, from: number, to: number) => {
    g.beginPath();
    g.moveTo(x + cos * from - sin * off, y + sin * from + cos * off);
    g.quadraticCurveTo(x - sin * (off + bend), y + cos * (off + bend), x + cos * to - sin * off, y + sin * to + cos * off);
    g.stroke();
  };
  g.lineCap = "round";
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = wide * 0.78;
  line(0, -long / 2, long / 2);
  g.lineCap = "butt";
  // Bristles show less in the broad strokes of the background.
  const ragged = wide > 5 ? 0.08 : 0.16;
  for (let i = 0; i < 3; i += 1) {
    const r = rnd(seed + i * 3 + 1);
    g.strokeStyle = r > 0.5 ? mix(color, "#fff0cc", ragged) : mix(color, "#0c0614", ragged);
    g.lineWidth = wide * 0.17;
    g.globalAlpha = alpha * 0.8;
    line((i - 1) * wide * 0.36, -long * (0.4 + r * 0.25), long * (0.3 + rnd(seed + i * 7) * 0.35));
  }
  g.globalAlpha = 1;
}

/** From deep shadow through the color itself to warm light. */
function lit(p: { color: string; shade: string; light: string }, t: number) {
  if (t < 0.22) return mix(DEEP, p.shade, 0.35 + t * 1.6);
  if (t < 0.45) return mix(p.shade, p.color, (t - 0.22) / 0.23);
  if (t < 0.72) return mix(p.color, mix(p.light, SUN, 0.35), ((t - 0.45) / 0.27) * 0.55);
  return mix(mix(p.color, mix(p.light, SUN, 0.35), 0.55), "#fff4d6", Math.min(1, (t - 0.72) / 0.28) * 0.8);
}

/** The dots of a cheap press, as light and dark on nothing. */
let press: HTMLCanvasElement | null = null;
function grain() {
  press ??= canvasOf(192, 192, (g) => {
    for (let i = 0; i < 5200; i += 1) {
      g.fillStyle = i % 3 ? `rgba(20, 8, 24, ${0.06 + rnd(i) * 0.2})` : `rgba(255, 240, 208, ${0.05 + rnd(i) * 0.17})`;
      g.fillRect(Math.floor(rnd(i + 0.2) * 192), Math.floor(rnd(i + 0.8) * 192), 1 + Math.round(rnd(i + 3) * 0.7), 1);
    }
  });
  return press;
}

function printed(g: Ctx, strength: number) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.globalAlpha = strength;
  const pattern = g.createPattern(grain(), "repeat");
  if (pattern) g.fillStyle = pattern;
  if (pattern) g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}

function body(g: Ctx, parts: Part[], k: number) {
  const whole = boxOf(parts.flatMap((p) => p.points)).size;
  // A soft dark contour lifts the figure off a painted sky.
  g.lineJoin = g.lineCap = "round";
  g.strokeStyle = withAlpha(DEEP, 0.5);
  g.lineWidth = Math.min(5, 1.8 + whole / 34);
  for (const p of parts) if (p.kind === "plate") g.stroke(pathOf(p.points));
  parts.forEach((p, n) => {
    const b = boxOf(p.points);
    if (p.kind === "seam") {
      const hot = p.color === "#ff9a3c";
      g.strokeStyle = hot ? "#c8380e" : withAlpha(DEEP, 0.75);
      g.lineWidth = hot ? 2.8 : 1.4;
      g.stroke(pathOf(p.points, false));
      if (hot) {
        g.strokeStyle = "#ffc65a";
        g.lineWidth = 1.3;
        g.stroke(pathOf(p.points, false));
      }
      return;
    }
    const path = pathOf(p.points);
    const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    // How far a place is turned toward the low sun on the left.
    const facing = (x: number, y: number) => 0.46 - ((x - cx) / (b.w || 1)) * 0.98 - ((y - cy) / (b.h || 1)) * 0.68;
    if (p.kind === "plate") {
      g.strokeStyle = mix(DEEP, p.shade, 0.25);
      g.lineWidth = whole > 120 ? 2.2 : 1.3;
      g.stroke(path);
    }
    g.save();
    g.fillStyle = p.kind === "lamp" ? p.color : lit(p, 0.4);
    g.fill(path);
    g.clip(path);
    if (p.kind === "lamp") {
      const glowing = g.createRadialGradient(cx - b.w * 0.1, cy - b.h * 0.1, 0, cx, cy, b.w * 0.55);
      glowing.addColorStop(0, "#fffbe8");
      glowing.addColorStop(0.38, mix(p.color, "#fff0c0", 0.5));
      glowing.addColorStop(0.75, p.color);
      glowing.addColorStop(1, mix(p.color, DEEP, 0.5));
      g.fillStyle = glowing;
      g.fillRect(b.x0, b.y0, b.w, b.h);
    } else {
      const wide = Math.max(1.5, Math.min(b.size * 0.085, 13), 2.2 / k);
      const lean = b.h > b.w * 1.15 ? Math.PI / 2 - 0.18 : -0.62;
      for (let y = b.y0; y < b.y1 + wide; y += wide * 0.8)
        for (let x = b.x0; x < b.x1 + wide * 2; x += wide * 1.9) {
          const id = n * 37 + x * 3.1 + y * 7.7;
          const [px, py] = [x + (rnd(id) - 0.5) * wide * 1.6, y + (rnd(id + 1) - 0.5) * wide];
          const t = facing(px, py) + (rnd(id + 2) - 0.5) * 0.2;
          dab(g, px, py, wide * (2.2 + rnd(id + 3) * 1.6), wide, lean + (rnd(id + 4) - 0.5) * 0.5, lit(p, p.kind === "mark" ? 0.24 + t * 0.55 : Math.max(0, Math.min(1, t))), id);
        }
      if (p.kind !== "mark") {
        // The sun catches the near edge; a cold gleam comes back from space on the other.
        for (const e of along(p.points, 1.2)) {
          const sun = -e.nx * 0.8 - e.ny * 0.6;
          if (sun > 0.35) {
            g.fillStyle = withAlpha("#fff0c4", Math.min(1, sun * 1.05));
            g.beginPath();
            g.arc(e.x, e.y, Math.min(2.4, 0.5 + b.size * 0.018) * (0.7 + rnd(e.at) * 0.5), 0, TAU);
            g.fill();
          } else if (sun < -0.62 && b.size > 14) {
            g.fillStyle = withAlpha(mix(p.shade, "#5fb6c8", 0.6), 0.55);
            g.beginPath();
            g.arc(e.x, e.y, Math.min(1.3, 0.35 + b.size * 0.01), 0, TAU);
            g.fill();
          }
        }
      }
      if (p.kind === "glass") {
        g.fillStyle = "#fffdf0";
        g.fill(pathOf(oval(b.x0 + b.w * 0.34, b.y0 + b.h * 0.26, b.w * 0.15, b.h * 0.13, 10)));
      }
    }
    g.restore();
  });
  printed(g, 0.7);
}

/** Space, laid in with a broad brush that follows the drift of the clouds. */
function sky(g: Ctx, s: SectorLook, width: number, height: number, k: number) {
  const at = clouds(s, width, height);
  const night = mix(s.base, DEEP, 0.3);
  const drift = (x: number, y: number) => Math.sin(x / 90 + Math.sin((y / height) * TAU * 2) * 1.3) * 0.9 - 0.5;
  const stroke = (x: number, y: number, long: number, wide: number, id: number, color: string, alpha: number, turn = 0) => {
    for (const oy of y < 40 ? [0, height] : y > height - 40 ? [0, -height] : [0]) dab(g, x, y + oy, long, wide, drift(x, y) + turn + (rnd(id + 4) - 0.5) * 0.45, color, id, alpha);
  };
  for (const [gap, wide, long] of [[15, 15, 46], [9, 8, 30]])
    for (let y = 0; y < height; y += gap)
      for (let x = -10; x < width + 20; x += gap * 1.7) {
        const id = x * 1.9 + y * 5.3 + gap;
        const [px, py] = [x + (rnd(id) - 0.5) * gap * 2, Math.max(0, Math.min(height - 1, y + (rnd(id + 1) - 0.5) * gap * 1.4))];
        const c = at(px, py);
        const t = c.thick * (0.45 + c.lead * 0.55) + (rnd(id + 2) - 0.5) * 0.18;
        // Clouds turn their left flank to the sun as well: compare with a place a little to the left.
        const edge = c.thick - at(px - 26, (py - 16 + height) % height).thick;
        const color = t < 0.28 ? mix(night, c.tint, Math.max(0.03, t * 0.7)) : mix(mix(night, c.tint, 0.14 + t * 0.4), mix(c.tint, SUN, 0.45), Math.max(0, Math.min(0.34, edge * 1.2)));
        stroke(px, py, long * (0.7 + rnd(id + 3) * 0.6), wide * (0.7 + rnd(id + 5) * 0.5), id, color, 0.92);
      }
  const put = (x: number, y: number, parts: Part[]) => {
    g.save();
    g.translate(x, y);
    body(g, parts, k);
    g.restore();
  };
  if (s.feature === "giant") put(width * GIANT.x, height * GIANT.y, giantParts(Math.min(width, height) * GIANT.r).map((p) => ({ ...p, color: mix(p.color, night, 0.18), shade: mix(p.shade, "#3a1018", 0.4) })));
  else if (s.feature === "binary")
    for (const sun of SUNS) {
      const [x, y] = [width * sun.x, height * sun.y];
      for (let ring = 7; ring >= 1; ring -= 1)
        for (let i = 0; i < 12 + ring * 5; i += 1) {
          const a = (i / (12 + ring * 5)) * TAU + rnd(i + ring) * 0.3;
          // Strokes wander in and out, or the glow would read as hard rings.
          const r = sun.r * (0.75 + (ring + (rnd(i * 3 + ring * 17) - 0.5) * 1.5) * 0.42);
          dab(g, x + Math.cos(a) * r, y + Math.sin(a) * r, sun.r * 0.9, sun.r * 0.34, a + Math.PI / 2, mix(sun.color, night, ring * 0.125), i + ring * 50, 0.6);
        }
      g.fillStyle = mix(sun.color, "#fff6dc", 0.75);
      g.fill(pathOf(oval(x, y, sun.r)));
      for (let i = 0; i < 14; i += 1) dab(g, x + (rnd(i) - 0.5) * sun.r, y + (rnd(i + 20) - 0.5) * sun.r, sun.r * 0.7, sun.r * 0.24, rnd(i + 5) * 3, i % 2 ? "#fffbe6" : mix(sun.color, "#fff6dc", 0.6), i, 0.8);
    }
  else if (s.feature === "spiral") {
    const [x, y] = [width * GALAXY.x, height * GALAXY.y];
    for (const [grow, dim] of [[2.1, 0.55], [1, 0]])
      for (const p of spiral(170)) dab(g, x + p.x, y + p.y, (8 + (1 - p.t) * 9) * grow, (2 + (1 - p.t) * 3.4) * grow, p.a + Math.PI / 2, mix(p.t < 0.3 ? "#ffe6ae" : p.seed > 0.55 ? "#8fb0f0" : "#5f78cc", night, dim + p.t * 0.4), p.seed * 99, 0.75);
    g.fillStyle = "#fff6d8";
    g.fill(pathOf(oval(x, y, 13, 7)));
  }
  // Spatter from a loaded brush: the far stars.
  for (let i = 0; i < 230; i += 1) {
    g.fillStyle = withAlpha(mix(s.dust, "#fff0cc", 0.4), 0.25 + rnd(i + 700) * 0.55);
    g.fill(pathOf(oval(rnd(i + 0.4) * width, rnd(i + 0.9) * height, 0.35 + rnd(i + 300) ** 5 * 1.7, undefined, 7)));
  }
  printed(g, 0.9);
}

/** A painted fireball: smoke-dark rim, orange body, white-hot heart. */
function blaze(g: Ctx, r: number, color: string, seed: number) {
  const hot = mix(color, "#ff6a1a", 0.62);
  const rings: [number, number, string, number][] = [[0.98, 0.2, mix(hot, "#5a1420", 0.72), 26], [0.78, 0.24, mix(hot, "#c8300e", 0.45), 24], [0.58, 0.26, hot, 18], [0.36, 0.26, mix(hot, "#ffc84a", 0.75), 13], [0.15, 0.24, "#fff6d8", 7]];
  for (const [d, wide, tone, n] of rings)
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU + rnd(seed + i + d * 9) * 0.5;
      const far = r * d * (0.66 + rnd(seed + i * 3 + d) * 0.38);
      // Flames lick outwards on the sunny side and curl back on the other.
      dab(g, Math.cos(a) * far, Math.sin(a) * far, r * (0.26 + rnd(seed + i * 5) * 0.2), r * wide * (0.55 + rnd(seed + i * 11) * 0.5), a + 0.5 + (rnd(seed + i) - 0.5) * 1.5, mix(tone, i % 3 ? tone : SUN, 0.25), seed + i * 7, 0.92);
    }
  g.globalAlpha = 1;
}

export const pulp: Technique = {
  name: "pulp",
  body,
  pad: 5,
  turns: 16,
  back(c, s, width, height, scroll, speed, now, animate) {
    tile(c, `pulp|${s.base}${s.tints[0]}`, width, height, scroll * 0.12, mix(s.base, DEEP, 0.3), (g, k) => sky(g, s, width, height, k), true);
    for (let i = 0; i < 30; i += 1) {
      const z = 0.3 + rnd(i + 11) * 0.7;
      const [x, y] = [rnd(i + 33) * width, ((rnd(i) * height + scroll * z) % (height + 20)) - 10];
      if (speed > 8) {
        c.strokeStyle = withAlpha("#ffeecb", 0.2 + z * 0.4);
        c.lineWidth = z * 1.8;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, y - Math.min(80, speed * z));
        c.stroke();
        continue;
      }
      c.save();
      c.translate(x, y);
      const big = i % 7 === 0;
      c.globalAlpha = big && animate ? 0.75 + 0.2 * Math.sin(now / 480 + i) : 0.85;
      const r = big ? 2 : 0.6 + Math.round(z * 3) * 0.25;
      sprite(c, `pulp|star|${r}`, 26, 26, (g) => {
        if (big) {
          bloom(g, 0, 0, 12, SUN, 0.45);
          for (const a of [0, Math.PI / 2]) dab(g, 0, 0, 15, 0.9, a + 0.05, "#fff0c8", 3, 0.9);
        }
        g.fillStyle = "#fff6dc";
        g.fill(pathOf(oval(0, 0, r, undefined, 9)));
      });
      c.restore();
    }
  },
  halo(c, x, y, r, color, alpha) {
    c.globalCompositeOperation = "lighter";
    bloom(c, x, y, r, mix(color, "#ff9a3c", 0.25), alpha * 0.6);
    c.globalCompositeOperation = "source-over";
  },
  flame(g, color, frame) {
    const long = [25, 21, 29][frame];
    for (let i = 0; i < 16; i += 1) {
      const t = i / 15;
      const x = Math.sin(i * 2.4 + frame) * 2.6 * (1 - t * 0.7);
      dab(g, x, 1 + t * long, 9 * (1 - t * 0.4), 3.6 * (1 - t * 0.62), Math.PI / 2 + (rnd(i + frame * 5) - 0.5) * 0.4, t > 0.7 ? mix(color, DEEP, 0.3) : color, i + frame, 0.95);
    }
    for (let i = 0; i < 6; i += 1) dab(g, Math.sin(i * 2.4) * 0.9, 1 + i * long * 0.075, 6.5, 2.6 - i * 0.28, Math.PI / 2, mix(color, "#fff6d8", 0.85 - i * 0.09), i, 1);
    printed(g, 0.5);
  },
  shot(g, shape, color, core) {
    const path = pathOf(shape);
    g.globalCompositeOperation = "lighter";
    bloom(g, 0, 0, 12, color, 0.42);
    g.globalCompositeOperation = "source-over";
    g.lineJoin = g.lineCap = "round";
    g.strokeStyle = withAlpha(DEEP, 0.55);
    g.lineWidth = 4.2;
    g.stroke(path);
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 2.5;
    g.stroke(path);
    g.fill(path);
    const b = boxOf(shape);
    // Dry ends: the brush runs out of paint.
    if (b.w < 7) for (let i = 0; i < 3; i += 1) dab(g, (i - 1) * 0.9, b.y1 + 2 + (i % 2) * 1.6, 5, 0.9, Math.PI / 2, color, i, 0.7);
    g.save();
    g.scale(0.55, 0.7);
    g.fillStyle = mix(core, "#fff6dc", 0.4);
    g.fill(path);
    g.restore();
  },
  enemyShot(g, r, color) {
    const hot = mix(color, "#ff2a1a", 0.25);
    g.globalCompositeOperation = "lighter";
    bloom(g, 0, 0, r * 2.6, color, 0.65);
    g.globalCompositeOperation = "source-over";
    for (const [k, tone] of [[1.5, DEEP], [1.26, hot]] as const) {
      g.fillStyle = tone;
      g.fill(pathOf(oval(0, 0, r * k)));
    }
    for (let i = 0; i < 9; i += 1) dab(g, Math.cos(i * 0.7) * r * 0.82, Math.sin(i * 0.7) * r * 0.82, r * 0.8, r * 0.42, i * 0.7 + 1.57, i > 2 && i < 7 ? mix(hot, "#ffe0a0", 0.4) : mix(hot, DEEP, 0.2), i);
    g.fillStyle = "#fffbe8";
    g.fill(pathOf(oval(-r * 0.06, -r * 0.06, r * 0.66)));
  },
  particle(c, p, back) {
    const t = p.life / p.max;
    if (back !== (p.kind === "smoke" || p.kind === "debris")) return;
    c.save();
    c.translate(p.x, p.y);
    if (p.kind === "smoke") {
      const step = Math.max(3, Math.round((p.size * (1 + (1 - t) * 1.2)) / 3) * 3);
      c.globalAlpha = Math.min(0.85, t * 1.5);
      const tone = mix(p.color, "#8a6a62", 0.42);
      sprite(c, `pulp|smoke|${tone}|${step}`, step * 3.2, step * 3.2, (g) => {
        for (let i = 0; i < 13; i += 1) {
          const [a, d] = [i * 2.4, step * 0.75 * Math.sqrt(i / 13)];
          const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
          dab(g, x, y, step * 0.8, step * 0.42, a + 1.2, mix(tone, x + y < 0 ? "#ffd8a0" : DEEP, 0.1 + rnd(i) * 0.35), i, 0.9);
        }
      });
    } else if (p.kind === "debris") {
      c.rotate(p.angle);
      c.globalAlpha = Math.min(1, t * 2);
      c.fillStyle = mix(p.color, DEEP, 0.55);
      c.fillRect(-p.size * 0.6, -p.size * 0.45, p.size * 1.2, p.size * 0.95);
      c.fillStyle = mix(p.color, SUN, 0.45);
      c.fillRect(-p.size * 0.6, -p.size * 0.45, p.size * 0.75, p.size * 0.5);
    } else if (p.kind === "spark") {
      const l = Math.hypot(p.vx, p.vy) || 1;
      const [nx, ny] = [-p.vy / l, p.vx / l];
      c.globalAlpha = Math.min(1, t * 1.8);
      for (const [w, long, color] of [[p.size * 0.95, 0.07, p.color], [p.size * 0.4, 0.04, "#fff6d8"]] as const) {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(nx * w, ny * w);
        c.lineTo(-nx * w, -ny * w);
        c.lineTo(-p.vx * long, -p.vy * long);
        c.fill();
      }
    } else if (p.kind === "ring") {
      const r = p.size * (1 - t * t) + 2;
      c.globalAlpha = Math.min(1, t * 1.5);
      // A shock wave in a few broken strokes.
      for (const [w, from, to, color] of [[1.4 + t * 4, 0, 0.92, p.color], [0.8 + t * 1.4, 0.5, 0.84, "#fff0c8"]] as const) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        c.arc(0, 0, r, p.angle + from * TAU, p.angle + to * TAU);
        c.stroke();
      }
    } else if (p.size < 7) {
      c.globalAlpha = Math.min(1, t * 1.4);
      c.fillStyle = mix(p.color, "#fff0c4", t * 0.3);
      c.beginPath();
      c.ellipse(0, 0, p.size * 0.42, p.size * 0.85, 0, 0, TAU);
      c.fill();
    } else {
      const step = Math.max(6, Math.round((p.size * (0.6 + Math.min(1, (1 - t) * 3) * 0.32)) / 6) * 6);
      const kind = Math.floor(p.angle * 0.4) % 3;
      c.globalAlpha = Math.min(1, t * 2);
      if (step > 14) pulp.halo?.(c, 0, 0, step * 1.7, "#ff9a3c", 0.7 * t);
      sprite(c, `pulp|blaze|${step}|${p.color}|${kind}`, step * 2.5, step * 2.5, (g) => blaze(g, step, p.color, kind * 31));
    }
    c.restore();
  },
  pickup(g, color, sign, k) {
    g.fillStyle = withAlpha(DEEP, 0.5);
    g.fill(pathOf(oval(1.2, 1.6, 13)));
    body(g, [{ kind: "plate", points: oval(0, 0, 12), color, shade: mix(color, DEEP, 0.55), light: mix(color, "#ffffff", 0.5) }], k);
    for (const s of sign) {
      g.lineJoin = "round";
      g.strokeStyle = withAlpha(DEEP, 0.75);
      g.lineWidth = 2.4;
      g.stroke(pathOf(s));
      g.fillStyle = "#fff6dc";
      g.fill(pathOf(s));
    }
  },
  shield(g) {
    bloom(g, 0, 0, 34, "#8fe9ff", 0.16);
    for (let i = 0; i < 30; i += 1) {
      const a = (i / 30) * TAU;
      const sun = Math.max(0, -Math.cos(a) * 0.8 - Math.sin(a) * 0.6);
      dab(g, Math.cos(a) * 29, Math.sin(a) * 29, 7.5, 1.3 + sun * 1.8, a + Math.PI / 2, mix("#4fa8c4", "#f0fff6", 0.15 + sun * 0.75), i, 0.8);
    }
  },
  aim: { color: "#ff5a4a", width: 2, dash: [10, 7] },
  over(c, width, height) {
    // Wear: rubbed edges, a crease and dog-eared corners, all outside where the fight happens.
    overlay(c, "pulp-wear", width, height, (g) => {
      const paper = "#e9d8b0";
      for (let i = 0; i < 620; i += 1) {
        const side = i % 4;
        const inward = rnd(i + 20) ** 4 * 15;
        const at = rnd(i + 90);
        const [x, y] = side < 2 ? [side ? width - inward : inward, at * height] : [at * width, side === 2 ? inward : height - inward];
        g.fillStyle = withAlpha(paper, 0.12 + rnd(i + 7) * 0.4);
        const long = 1 + rnd(i + 3) * 7;
        g.fillRect(x, y, side < 2 ? 0.6 + rnd(i) : long, side < 2 ? long : 0.6 + rnd(i));
      }
      for (const [x, y, sx, sy] of [[0, 0, 1, 1], [width, 0, -1, 1], [0, height, 1, -1], [width, height, -1, -1]]) {
        for (let i = 0; i < 46; i += 1) {
          const [d, a] = [rnd(i + x + y) ** 2 * 26, rnd(i * 3 + x) * 1.57];
          g.fillStyle = withAlpha(paper, 0.2 + rnd(i) * 0.5);
          g.fillRect(x + sx * Math.cos(a) * d, y + sy * Math.sin(a) * d, 0.8 + rnd(i + 1) * 2.6, 0.8 + rnd(i + 2) * 1.6);
        }
      }
      g.lineWidth = 0.7;
      for (let i = 0; i < 60; i += 1) {
        const y = (i / 60) * height;
        g.strokeStyle = withAlpha(paper, 0.05 + rnd(i + 11) * 0.16);
        g.beginPath();
        g.moveTo(width * 0.035 + Math.sin(i / 7) * 1.2, y);
        g.lineTo(width * 0.035 + Math.sin((i + 1) / 7) * 1.2, y + height / 60);
        g.stroke();
      }
    });
  },
};
