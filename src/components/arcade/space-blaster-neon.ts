import { mix, toRgb, withAlpha } from "./engine";
import type { Technique } from "./space-blaster-art";
import { TAU, bloom, rnd, sprite, tile, type Ctx } from "./space-blaster-kit";
import { GALAXY, GIANT, SUNS, along, boxOf, clouds, giantParts, oval, pathOf, type Part, type Point, type SectorLook } from "./space-blaster-shapes";

/**
 * Neon Tubes: everything is a sign bent from glass tube, lit by its own gas, with electrodes at the ends, glass posts
 * holding it and a cut-out back plate behind it. Space is the brick wall it hangs on, washed in the sector's light.
 */

const NIGHT = "#08070d";

/** The color a gas would glow in: the same hue, always bright. */
function gas(color: string) {
  const [r, g, b] = toRgb(color);
  const top = Math.max(r, g, b, 1);
  const low = Math.min(r, g, b);
  const grey = (top - low) / top < 0.16;
  const lift = 255 / top;
  const pull = (v: number) => Math.round(grey ? v * lift * 0.96 : Math.max(0, (v - low * 0.55) * (255 / (top - low * 0.55))));
  return `rgb(${pull(r)}, ${pull(g)}, ${pull(b)})`;
}

/** Glass cannot turn a sharp corner: every one becomes a small bend. The tube starts and ends with a gap between. */
function bend(points: Point[], closed: boolean, gap: number): Point[] {
  const n = points.length;
  const out: Point[] = [];
  for (let i = 0; i < n; i += 1) {
    const p = points[i];
    if (!closed && (i === 0 || i === n - 1)) {
      out.push(p);
      continue;
    }
    const [a, b] = [points[(i + n - 1) % n], points[(i + 1) % n]];
    const [la, lb] = [Math.hypot(a[0] - p[0], a[1] - p[1]) || 1, Math.hypot(b[0] - p[0], b[1] - p[1]) || 1];
    const [ra, rb] = [Math.min(2.2, la * 0.4) / la, Math.min(2.2, lb * 0.4) / lb];
    const [s, e]: Point[] = [[p[0] + (a[0] - p[0]) * ra, p[1] + (a[1] - p[1]) * ra], [p[0] + (b[0] - p[0]) * rb, p[1] + (b[1] - p[1]) * rb]];
    out.push(s, [(s[0] + e[0] + p[0] * 2) / 4, (s[1] + e[1] + p[1] * 2) / 4], e);
  }
  if (!closed) return out;
  // Start in the middle of the lowest edge, where a sign maker hides the ends.
  const steps = along([...out], 0.8, true);
  const low = steps.reduce((best, s, i) => (s.y + Math.abs(s.x) * 0.02 > steps[best].y + Math.abs(steps[best].x) * 0.02 ? i : best), 0);
  const skip = Math.max(1, Math.round(gap / 0.8));
  return Array.from({ length: Math.max(2, steps.length - skip) }, (_, i): Point => {
    const s = steps[(low + Math.ceil(skip / 2) + i) % steps.length];
    return [s.x, s.y];
  });
}

/** One lit tube: glow on the wall, colored glass, white-hot middle, a shine along the glass, and its two electrodes. */
function tube(g: Ctx, points: Point[], color: string, width: number, k: number, ends = true) {
  const path = pathOf(points, false);
  g.lineCap = "round";
  g.lineJoin = "round";
  g.globalCompositeOperation = "lighter";
  for (const [w, a] of [[5.2, 0.1], [3.6, 0.16], [2.3, 0.26]]) {
    g.strokeStyle = withAlpha(color, a);
    g.lineWidth = width * w;
    g.stroke(path);
  }
  g.globalCompositeOperation = "source-over";
  g.strokeStyle = mix(color, NIGHT, 0.5);
  g.lineWidth = width * 1.36;
  g.stroke(path);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(path);
  g.strokeStyle = mix(color, "#ffffff", 0.78);
  g.lineWidth = width * 0.44;
  g.stroke(path);
  if (!ends || points.length < 2) return;
  for (const [a, b] of [[points[0], points[1]], [points[points.length - 1], points[points.length - 2]]]) {
    const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    const [dx, dy] = [(a[0] - b[0]) / l, (a[1] - b[1]) / l];
    g.lineCap = "butt";
    for (const [from, to, w, tone] of [[-0.3, 1.7, 1.5, "#15131c"], [0, 0.6, 1.1, "#b9b2c4"], [0.9, 1.3, 1.2, "#6d667c"]] as const) {
      g.strokeStyle = tone;
      g.lineWidth = Math.max(width * w, 1 / k);
      g.beginPath();
      g.moveTo(a[0] + dx * from * width, a[1] + dy * from * width);
      g.lineTo(a[0] + dx * to * width, a[1] + dy * to * width);
      g.stroke();
    }
  }
}

/** The small dark posts that hold a tube off its plate. */
function posts(g: Ctx, points: Point[], width: number) {
  for (const s of along(points, 17, false).slice(1)) {
    g.strokeStyle = "#0b0a10";
    g.lineWidth = width * 0.8;
    g.lineCap = "butt";
    g.beginPath();
    g.moveTo(s.x - s.nx * width * 1.1, s.y - s.ny * width * 1.1);
    g.lineTo(s.x + s.nx * width * 1.1, s.y + s.ny * width * 1.1);
    g.stroke();
    g.strokeStyle = "rgba(220, 214, 235, 0.55)";
    g.lineWidth = width * 0.22;
    g.stroke();
  }
}

const inset = (points: Point[], by: number): Point[] => {
  const b = boxOf(points);
  const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const [sx, sy] = [Math.max(0.35, 1 - (by * 2) / b.w), Math.max(0.35, 1 - (by * 2) / b.h)];
  return points.map(([x, y]): Point => [cx + (x - cx) * sx, cy + (y - cy) * sy]);
};

function body(g: Ctx, parts: Part[], k: number) {
  const whole = boxOf(parts.flatMap((p) => p.points)).size;
  const width = whole > 120 ? 2.3 : whole > 60 ? 1.9 : whole > 24 ? 1.6 : 1.35;
  const plates = parts.filter((p) => p.kind === "plate");
  g.lineJoin = "round";
  // The cut-out plate behind it all, standing a little off the wall.
  g.save();
  g.translate(width * 0.9, width * 1.8);
  g.fillStyle = g.strokeStyle = "rgba(0, 0, 0, 0.42)";
  g.lineWidth = width * 1.6;
  for (const p of plates) {
    g.fill(pathOf(p.points));
    g.stroke(pathOf(p.points));
  }
  g.restore();
  for (const p of plates) {
    const path = pathOf(p.points);
    const b = boxOf(p.points);
    g.strokeStyle = "#1c1a26";
    g.lineWidth = width * 1.5;
    g.stroke(path);
    const sheet = g.createLinearGradient(0, b.y0, 0, b.y1);
    sheet.addColorStop(0, mix(NIGHT, p.color, 0.34));
    sheet.addColorStop(1, mix(NIGHT, p.shade, 0.3));
    g.fillStyle = sheet;
    g.fill(path);
    // A lacquered edge.
    g.strokeStyle = withAlpha(mix(p.color, "#ffffff", 0.3), 0.22);
    g.lineWidth = 0.7;
    g.stroke(path);
  }
  for (const p of parts) {
    const b = boxOf(p.points);
    // Dark paint has no gas of its own: the light part of its colors does the glowing.
    const [r, gg, bb] = toRgb(p.color);
    const dim = Math.max(r, gg, bb) < 105;
    if (p.kind === "seam") {
      tube(g, bend(p.points, false, 0), gas(p.color === "#ff9a3c" ? "#ff7a1c" : mix(p.color, "#aab4e8", 0.6)), width * 0.6, k);
      continue;
    }
    if (p.kind === "lamp") {
      const color = gas(p.color);
      const ring = Math.min(b.w, b.h) / 2;
      if (ring < 3.4) {
        g.fillStyle = "#14121b";
        g.fill(pathOf(oval((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, ring + 0.9, undefined, 14)));
        g.fillStyle = color;
        g.fill(pathOf(p.points));
        g.fillStyle = mix(color, "#ffffff", 0.8);
        g.fill(pathOf(oval((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, ring * 0.5, undefined, 10)));
      } else {
        // A round lamp is one tube wound inwards.
        const turns = Math.max(1.6, ring / (width * 2.1));
        const wound = Array.from({ length: 60 }, (_, i): Point => {
          const t = i / 59;
          const a = t * turns * TAU + 1.2;
          return [(b.x0 + b.x1) / 2 + Math.cos(a) * ring * (1 - t * 0.92), (b.y0 + b.y1) / 2 + Math.sin(a) * ring * (1 - t * 0.92)];
        });
        tube(g, wound, color, width * 1.05, k);
      }
      continue;
    }
    if (p.kind === "mark") {
      if (Math.max(r, gg, bb) < 40) {
        g.fillStyle = "#040308";
        g.fill(pathOf(p.points));
        continue;
      }
      if (Math.min(b.w, b.h) < width * 3) {
        // Slim paint becomes a single straight or bent stick.
        const tall = b.h > b.w;
        const line: Point[] = tall ? [[(b.x0 + b.x1) / 2, b.y0 + width * 0.5], [(b.x0 + b.x1) / 2, b.y1 - width * 0.5]] : [[b.x0 + width * 0.5, (b.y0 + b.y1) / 2], [b.x1 - width * 0.5, (b.y0 + b.y1) / 2]];
        tube(g, line, gas(p.color), width * 0.8, k, b.size > 7);
      } else tube(g, bend(inset(p.points, width * 0.7), true, width * 1.8), gas(dim ? p.light : p.color), width * 0.62, k, b.size > 30);
      continue;
    }
    const color = p.kind === "glass" ? gas(mix(p.light, p.color, 0.7)) : gas(dim ? p.light : mix(p.color, p.light, 0.25));
    const line = bend(inset(p.points, p.kind === "glass" ? 0.4 : width * 0.55), true, b.size > 14 ? width * 3 : width * 1.6);
    if (b.size > 24) posts(g, line, width);
    tube(g, line, color, p.kind === "glass" ? width * 0.8 : b.size < 12 ? width * 0.7 : width, k, b.size > 10);
  }
}

/** Night-dark bricks, each a little different, with the sector's clouds as colored light falling on them. */
function wall(g: Ctx, s: SectorLook, width: number, height: number, k: number) {
  const at = clouds(s, width, height);
  g.fillStyle = mix(s.base, "#000000", 0.6);
  g.fillRect(0, 0, width, height);
  const [bw, bh] = [40, 16];
  for (let row = 0; row * bh < height; row += 1)
    for (let col = -1; col * bw < width; col += 1) {
      const [x, y] = [col * bw + (row % 2 ? bw / 2 : 0), row * bh];
      const id = row * 31 + col * 7;
      const c = at(x + bw / 2, y + bh / 2);
      const light = 0.05 + c.thick * 0.3 * (0.6 + c.lead * 0.4);
      const tone = mix(mix(s.base, "#2a2632", 0.32 + rnd(id) * 0.2), c.tint, light);
      g.fillStyle = tone;
      g.beginPath();
      g.roundRect(x + 0.9, y + 0.9, bw - 1.8, bh - 1.8, 1.6);
      g.fill();
      // Worn face: light along the top edge, shade below, pits.
      g.fillStyle = withAlpha(mix(c.tint, "#ffffff", 0.35), 0.1 + light * 0.3);
      g.fillRect(x + 2, y + 1, bw - 4, 0.8);
      g.fillStyle = "rgba(0, 0, 0, 0.3)";
      g.fillRect(x + 2, y + bh - 2.4, bw - 4, 1.4);
      for (let i = 0; i < 5; i += 1) {
        g.fillStyle = i % 2 ? "rgba(0, 0, 0, 0.22)" : "rgba(255, 255, 255, 0.035)";
        g.fillRect(x + 3 + rnd(id + i * 3) * (bw - 9), y + 2.5 + rnd(id + i * 5) * (bh - 7), 1 + rnd(id + i) * 4, 0.7 + rnd(id + i * 9) * 1.4);
      }
    }
  // Landmarks hang on this wall too, turned down so they stay behind the fight.
  g.save();
  if (s.feature === "giant") {
    const r = Math.min(width, height) * GIANT.r;
    g.translate(width * GIANT.x, height * GIANT.y);
    bloom(g, 0, 0, r * 1.4, "#c8642c", 0.35);
    g.globalAlpha = 0.72;
    tube(g, bend(oval(0, 0, r), true, 10), "#d9743a", 3, k);
    for (const p of giantParts(r).slice(2)) {
      const row = p.points.slice(0, 25).slice(1, -1);
      const spot = p.points.length < 40 && boxOf(p.points).w < r * 0.5;
      tube(g, spot ? bend(p.points, true, 6) : row, mix(gas(p.color), "#5a2412", spot ? 0 : 0.42), 2, k);
    }
  } else if (s.feature === "binary")
    for (const sun of SUNS) {
      g.save();
      g.translate(width * sun.x, height * sun.y);
      bloom(g, 0, 0, sun.r * 5, sun.color, 0.55);
      for (const r of [sun.r, sun.r * 0.6]) tube(g, bend(oval(0, 0, r), true, 5), gas(sun.color), 2.4, k);
      for (let i = 0; i < 14; i += 1) {
        const a = (i / 14) * TAU;
        const [near, far] = [sun.r * 1.4, sun.r * (i % 2 ? 1.9 : 2.4)];
        tube(g, [[Math.cos(a) * near, Math.sin(a) * near], [Math.cos(a) * far, Math.sin(a) * far]], mix(gas(sun.color), "#201018", 0.25), 1.8, k);
      }
      g.restore();
    }
  else if (s.feature === "spiral") {
    g.translate(width * GALAXY.x, height * GALAXY.y);
    bloom(g, 0, 0, 120, "#6a86e8", 0.4);
    g.globalAlpha = 0.8;
    for (let arm = 0; arm < 4; arm += 1) {
      const from = arm % 2 ? 0.42 : 0.04;
      const line = Array.from({ length: 60 }, (_, i): Point => {
        const t = from + (i / 59) * (arm % 2 ? 0.58 : 0.8);
        const a = (arm >> 1) * Math.PI + t * Math.PI * 3.2 + (arm % 2 ? 0.45 : 0);
        return [Math.cos(a) * (8 + t * 128), Math.sin(a) * (8 + t * 128) * 0.5];
      });
      tube(g, line, arm % 2 ? "#5a78d8" : "#a8c0ff", arm % 2 ? 1.7 : 2.3, k);
    }
    tube(g, bend(oval(0, 0, 13, 7), true, 4), "#ffd98a", 2.2, k);
  }
  g.restore();
}

export const neon: Technique = {
  name: "neon",
  body,
  pad: 9,
  turns: 12,
  back(c, s, width, height, scroll, speed, now, animate) {
    tile(c, `neon|${s.base}${s.tints[0]}`, width, height, scroll * 0.12, NIGHT, (g, k) => wall(g, s, width, height, k), true);
    // Stars are tiny signs of their own: crosses of thin tube and single bulbs.
    for (let i = 0; i < 40; i += 1) {
      const z = 0.3 + rnd(i + 11) * 0.7;
      const [x, y] = [rnd(i + 33) * width, ((rnd(i) * height + scroll * z) % (height + 20)) - 10];
      if (speed > 8) {
        c.strokeStyle = withAlpha(s.dust, 0.2 + z * 0.4);
        c.lineWidth = z * 1.4;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, y - Math.min(80, speed * z));
        c.stroke();
        continue;
      }
      c.save();
      c.translate(x, y);
      const cross = i % 6 === 0;
      c.globalAlpha = animate ? 0.55 + 0.3 * Math.sin(now / 420 + i * 2) : 0.7;
      sprite(c, `neon|star|${cross}|${s.dust}`, 20, 20, (g, k) => {
        if (cross) for (const l of [[[0, -5], [0, 5]], [[-3.4, 0], [3.4, 0]]] as Point[][]) tube(g, l, gas(s.dust), 0.8, k, false);
        else {
          bloom(g, 0, 0, 4, s.dust, 0.5);
          g.fillStyle = "#ffffff";
          g.fill(pathOf(oval(0, 0, 0.8, undefined, 8)));
        }
      });
      c.restore();
    }
  },
  halo(c, x, y, r, color, alpha) {
    c.globalCompositeOperation = "lighter";
    bloom(c, x, y, r, color, alpha * 0.75);
    c.globalCompositeOperation = "source-over";
  },
  flame(g, color, frame, k) {
    // Three flames hang one over the other; like a moving sign, only one is lit at a time.
    const drop = (w: number, l: number): Point[] => [[-w * 0.6, 0], [-w, l * 0.36], [-w * 0.5, l * 0.72], [0, l], [w * 0.5, l * 0.72], [w, l * 0.36], [w * 0.6, 0]];
    [19, 25, 31].forEach((l, i) => {
      if (i === frame) return;
      g.strokeStyle = withAlpha(mix(color, NIGHT, 0.6), 0.55);
      g.lineWidth = 1.2;
      g.stroke(pathOf(bend(drop(3.4 + i * 0.7, l), false, 0), false));
    });
    tube(g, bend(drop(3.4 + frame * 0.7, 19 + frame * 6), false, 0), gas(color), 1.6, k, false);
    tube(g, [[0, 2], [0, 9 + frame * 3]], mix(gas(color), "#ffffff", 0.35), 1.4, k, false);
  },
  shot(g, shape, color, core, k) {
    const b = boxOf(shape);
    const special = b.w > 7;
    const line: Point[] = special ? bend(shape, true, 0.8) : [[0, b.y0 + 1], [0, b.y1 - 1]];
    const wide = special ? 1.9 : Math.max(1.9, b.w * 0.95);
    g.strokeStyle = "rgba(4, 3, 8, 0.8)";
    g.lineWidth = wide * 2.1;
    g.lineCap = g.lineJoin = "round";
    g.stroke(pathOf(line, special));
    tube(g, line, gas(color), wide, k, !special);
    g.strokeStyle = core;
    g.lineWidth = wide * 0.42;
    g.lineCap = "round";
    g.stroke(pathOf(line, false));
  },
  enemyShot(g, r, color) {
    // Bare bulbs: brighter than any tube, with a dark rim.
    g.globalCompositeOperation = "lighter";
    bloom(g, 0, 0, r * 2.9, color, 0.85);
    g.globalCompositeOperation = "source-over";
    for (const [k, tone] of [[1.5, NIGHT], [1.26, gas(color)], [0.72, "#ffffff"]] as const) {
      g.fillStyle = tone;
      g.fill(pathOf(oval(0, 0, r * k)));
    }
  },
  particle(c, p, back) {
    const t = p.life / p.max;
    if (back !== (p.kind === "smoke" || p.kind === "debris")) return;
    if (p.kind === "smoke") {
      // Thin haze, lit from the side.
      bloom(c, p.x, p.y, p.size * (1.4 + (1 - t) * 1.4), mix(p.color, "#8a86a8", 0.35), 0.5 * t);
      return;
    }
    c.save();
    c.translate(p.x, p.y);
    if (p.kind === "debris") {
      // Splinters of broken tube.
      c.rotate(p.angle);
      c.globalAlpha = Math.min(1, t * 2);
      c.lineCap = "round";
      for (const [w, color] of [[2.6, "#17151f"], [1.7, gas(p.color)], [0.6, "#ffffff"]] as const) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(-p.size * 0.8, 0);
        c.quadraticCurveTo(0, p.size * 0.5, p.size * 0.8, 0);
        c.stroke();
      }
    } else if (p.kind === "spark") {
      c.globalCompositeOperation = "lighter";
      c.lineCap = "round";
      for (const [w, a, color] of [[p.size * 2.6, 0.35, p.color], [p.size * 1.2, 1, p.color], [p.size * 0.5, 1, "#ffffff"]] as const) {
        c.globalAlpha = a * t;
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(-p.vx * 0.05, -p.vy * 0.05);
        c.stroke();
      }
    } else if (p.kind === "ring") {
      const r = p.size * (1 - t * t) + 2;
      const color = gas(p.color);
      for (const [w, a, tone] of [[7, 0.25 * t, color], [2.6, t, color], [1, t, "#ffffff"]] as const) {
        c.globalAlpha = a;
        c.strokeStyle = tone;
        c.lineWidth = w;
        c.beginPath();
        c.arc(0, 0, r, p.angle, p.angle + TAU * 0.96);
        c.stroke();
      }
    } else {
      c.globalCompositeOperation = "lighter";
      bloom(c, 0, 0, p.size * (0.8 + t * 0.5), p.color, t);
      if (p.size > 14) {
        // Big flashes light up a star of short sticks.
        const step = Math.round(p.size / 6) * 6;
        c.globalCompositeOperation = "source-over";
        c.globalAlpha = Math.min(1, t * 1.8);
        sprite(c, `neon|flash|${step}|${p.color}`, step * 2.6, step * 2.6, (g, k) => {
          const n = step > 30 ? 12 : 8;
          for (let i = 0; i < n; i += 1) {
            const a = (i / n) * TAU + 0.2;
            const [near, far] = [step * (i % 2 ? 0.42 : 0.28), step * (i % 2 ? 0.62 : 0.84)];
            tube(g, [[Math.cos(a) * near, Math.sin(a) * near], [Math.cos(a) * far, Math.sin(a) * far]], i % 2 ? "#ffcf5a" : gas(mix(p.color, "#ff7a2a", 0.4)), Math.max(1.4, step * 0.055), k);
          }
        });
      }
    }
    c.restore();
  },
  pickup(g, color, sign, k) {
    g.fillStyle = "rgba(0, 0, 0, 0.45)";
    g.fill(pathOf(oval(1.4, 2.6, 13)));
    g.fillStyle = mix(NIGHT, color, 0.2);
    g.fill(pathOf(oval(0, 0, 12.6)));
    tube(g, bend(oval(0, 0, 10.6), true, 4), gas(color), 1.7, k);
    for (const s of sign) tube(g, bend(s.map(([x, y]): Point => [x * 0.9, y * 0.9]), true, 0.8), mix(gas(color), "#ffffff", 0.45), 1.1, k, false);
  },
  shield(g, k) {
    for (let i = 0; i < 3; i += 1) {
      const from = (i / 3) * TAU + 0.12;
      tube(g, Array.from({ length: 24 }, (_, j): Point => [Math.cos(from + (j / 23) * (TAU / 3 - 0.24)) * 29, Math.sin(from + (j / 23) * (TAU / 3 - 0.24)) * 29]), "#7fe4ff", 1.6, k);
    }
  },
  aim: { color: "#ff4a7a", width: 1.8, dash: [9, 7] },
};
