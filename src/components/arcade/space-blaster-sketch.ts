import { mix, withAlpha } from "./engine";
import type { Technique } from "./space-blaster-art";
import { TAU, canvasOf, rnd, sprite, tile, type Ctx } from "./space-blaster-kit";
import { GALAXY, GIANT, SUNS, boxOf, clouds, giantParts, oval, pathOf, spiral, type Part, type Point, type SectorLook } from "./space-blaster-shapes";

/**
 * Hand-drawn: graphite and wax crayon on sketchbook paper. Color is rubbed on in strokes that leave the tooth of the paper
 * showing, outlines are gone over twice, and everything is redrawn twice so the line lives.
 */

const PAPER = "#f3ecdc";
const LEAD = "#2a2833";

/** The tooth of the paper: specks that wax and graphite skip over. */
let tooth: HTMLCanvasElement | null = null;
function grain() {
  tooth ??= canvasOf(256, 256, (g) => {
    for (let i = 0; i < 9000; i += 1) {
      g.fillStyle = `rgba(0, 0, 0, ${0.12 + rnd(i) * 0.6})`;
      g.fillRect(Math.floor(rnd(i + 0.3) * 256), Math.floor(rnd(i + 0.7) * 256), 1 + Math.round(rnd(i + 5)), 1);
    }
  });
  return tooth;
}

/** Draws on a sheet of its own and rubs the grain out of it, so what lies below shows through. */
function rubbed(g: Ctx, strength: number, paint: (l: Ctx) => void) {
  const m = g.getTransform();
  const sheet = canvasOf(g.canvas.width, g.canvas.height, (l) => {
    l.setTransform(m);
    l.lineCap = l.lineJoin = "round";
    paint(l);
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = "destination-out";
    l.globalAlpha = strength;
    const pattern = l.createPattern(grain(), "repeat");
    if (pattern) l.fillStyle = pattern;
    if (pattern) l.fillRect(0, 0, l.canvas.width, l.canvas.height);
  });
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(sheet, 0, 0);
  g.restore();
}

/** Slanted crayon strokes across a box, back and forth the way a hand fills a shape. */
function strokes(g: Ctx, b: { x0: number; y0: number; x1: number; y1: number }, color: string, gap: number, width: number, slant: number, seed: number, alpha: number) {
  const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const reach = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 2;
  g.save();
  g.translate(cx, cy);
  g.rotate(slant);
  for (let y = -reach, i = 0; y < reach; y += gap, i += 1) {
    g.strokeStyle = withAlpha(color, alpha * (0.72 + rnd(seed + i) * 0.28));
    g.lineWidth = width * (0.8 + rnd(seed + i * 3) * 0.5);
    g.beginPath();
    g.moveTo(-reach, y + (rnd(seed + i * 5) - 0.5) * gap);
    g.quadraticCurveTo(0, y + (rnd(seed + i * 7) - 0.5) * gap * 2, reach, y + (rnd(seed + i * 9) - 0.5) * gap);
    g.stroke();
  }
  g.restore();
}

/** A pencil line along an outline: straight edges overshoot their corners a little, curves wobble. */
function pencil(g: Ctx, points: Point[], closed: boolean, width: number, seed: number, color = LEAD) {
  g.strokeStyle = color;
  const n = points.length;
  for (let pass = 0; pass < 2; pass += 1) {
    const off = (i: number) => (rnd(seed + pass * 50 + i * 2.7) - 0.5) * (width * 0.75);
    g.lineWidth = width * (pass ? 0.62 : 1);
    g.globalAlpha = pass ? 0.55 : 0.92;
    g.beginPath();
    let open = false;
    for (let i = 0; i < n - (closed ? 0 : 1); i += 1) {
      const [x, y] = points[i];
      const [a, b] = points[(i + 1) % n];
      const long = Math.hypot(a - x, b - y);
      if (long > 5) {
        const [dx, dy] = [((a - x) / long) * 0.7, ((b - y) / long) * 0.7];
        g.moveTo(x - dx + off(i), y - dy + off(i + 9));
        g.quadraticCurveTo((x + a) / 2 + off(i + 3) * 1.6, (y + b) / 2 + off(i + 4) * 1.6, a + dx + off(i + 5), b + dy + off(i + 6));
        open = false;
      } else {
        if (!open) g.moveTo(x + off(i), y + off(i + 9));
        g.lineTo(a + off(i + 1), b + off(i + 10));
        open = true;
      }
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}

function body(g: Ctx, parts: Part[], k: number, take: number) {
  parts.forEach((p, n) => {
    const seed = n * 13 + take * 71;
    const b = boxOf(p.points);
    const path = pathOf(p.points, p.kind !== "seam");
    if (p.kind === "seam") {
      if (p.color === "#ff9a3c") rubbed(g, 0.5, (l) => pencil(l, p.points, false, 2.6, seed, "#e8641c"));
      return rubbed(g, 0.5, (l) => pencil(l, p.points, false, 0.9, seed + 4));
    }
    const big = b.size > 200;
    const wax = Math.max(1.5, 2.2 / k) * (big ? 2.4 : 1);
    // Paper first, so nothing behind shows through the strokes.
    g.fillStyle = p.kind === "plate" ? mix(PAPER, p.color, 0.42) : p.kind === "mark" && b.size > 14 ? mix(PAPER, p.color, 0.6) : p.color;
    g.fill(path);
    rubbed(g, p.kind === "plate" ? 0.72 : 0.42, (l) => {
      l.save();
      l.clip(path);
      if (b.size > 5) {
        strokes(l, b, p.color, wax * 0.82, wax * 1.05, -0.95 + (n % 3) * 0.16, seed, 0.86);
        if (p.kind === "plate" || p.kind === "glass") {
          // The shaded side: a second layer across the first, leaning on the crayon.
          const [dx, dy] = [b.w * 0.36, b.h * 0.34];
          l.save();
          const lit = new Path2D();
          lit.rect(b.x0 - 40, b.y0 - 40, b.w + 80, b.h + 80);
          lit.addPath(path, new DOMMatrix().translate(-dx, -dy));
          l.clip(lit, "evenodd");
          strokes(l, b, p.shade, wax * 0.9, wax, -0.55 + (n % 2) * 0.2, seed + 7, 0.75);
          l.restore();
          l.save();
          const edge = new Path2D();
          edge.rect(b.x0 - 40, b.y0 - 40, b.w + 80, b.h + 80);
          edge.addPath(path, new DOMMatrix().translate(-dx * 0.42, -dy * 0.42));
          l.clip(edge, "evenodd");
          strokes(l, b, mix(p.shade, LEAD, 0.6), wax * 1.15, wax * 0.7, 0.75, seed + 9, 0.6);
          l.restore();
          // Light left white, with a touch of chalk.
          l.strokeStyle = withAlpha(p.light, 0.85);
          l.lineWidth = Math.min(3, b.size * 0.09) * (big ? 4 : 1);
          l.stroke(pathOf(p.points.map(([x, y]): Point => [x + Math.min(1.6, b.w * 0.09), y + Math.min(1.8, b.h * 0.09)])));
        }
      }
      l.restore();
    });
    if (p.kind === "lamp") {
      g.fillStyle = withAlpha("#ffffff", 0.9);
      g.fill(pathOf(oval(b.x0 + b.w * 0.38, b.y0 + b.h * 0.36, b.w * 0.17, undefined, 10)));
    }
    if (p.kind === "glass") {
      g.strokeStyle = "#ffffff";
      g.lineCap = "round";
      g.lineWidth = b.w * 0.17;
      g.stroke(pathOf([[b.x0 + b.w * 0.28, b.y0 + b.h * 0.42], [b.x0 + b.w * 0.4, b.y0 + b.h * 0.2]], false));
    }
    rubbed(g, 0.4, (l) => pencil(l, p.points, true, p.kind === "mark" ? (big ? 1 : 0.6) : Math.min(1.7, 0.85 + b.size / 130), seed));
  });
}

function space(g: Ctx, s: SectorLook, width: number, height: number, k: number) {
  const at = clouds(s, width, height);
  // The paper's own cloudiness.
  for (let i = 0; i < 1500; i += 1) {
    g.fillStyle = i % 2 ? "rgba(120, 96, 60, 0.07)" : "rgba(255, 255, 255, 0.3)";
    g.fillRect(rnd(i + 0.1) * width, rnd(i + 0.6) * height, 0.7 + rnd(i) * 1.6, 0.7);
  }
  rubbed(g, 0.95, (l) => {
    // Colored pencil in patches of parallel strokes, heavier where the cloud is thick.
    const laid = (gap: number, long: number, slant: number, width_: number, seed: number, tone: (x: number, y: number) => [string, number] | null) => {
      const [cos, sin] = [Math.cos(slant), Math.sin(slant)];
      for (let y = -gap; y < height + gap; y += gap)
        for (let x = (Math.floor(y / gap) % 2) * long * 0.5 - long; x < width + long; x += long * 0.9) {
          const id = seed + x * 1.37 + y * 7.1;
          const [px, py] = [x + (rnd(id) - 0.5) * long * 0.7, y + (rnd(id + 1) - 0.5) * gap];
          const paint = tone(px, ((py % height) + height) % height);
          if (!paint || paint[1] < 0.05) continue;
          const half = long * (0.42 + rnd(id + 2) * 0.3);
          l.strokeStyle = withAlpha(paint[0], Math.min(0.85, paint[1]));
          l.lineWidth = width_ * (0.7 + rnd(id + 3) * 0.6);
          for (const oy of py < 40 ? [0, height] : py > height - 40 ? [0, -height] : [0]) {
            l.beginPath();
            l.moveTo(px - cos * half, py - sin * half + oy);
            l.quadraticCurveTo(px + (rnd(id + 4) - 0.5) * 3, py + (rnd(id + 5) - 0.5) * 3 + oy, px + cos * half, py + sin * half + oy);
            l.stroke();
          }
        }
    };
    const dark = mix(s.base, s.tints[0], 0.55);
    laid(3.4, 26, -0.86, 1.7, 3, (x, y) => {
      const c = at(x, y);
      return [c.tint, (c.thick - 0.12) * 0.5];
    });
    laid(4.6, 22, -0.5, 1.5, 71, (x, y) => {
      const c = at(x, y);
      return c.thick > 0.5 ? [mix(c.tint, dark, 0.35), (c.thick - 0.45) * 0.66] : null;
    });
    laid(5.2, 24, -1.15, 1.3, 171, (x, y) => (at(x, y).thick < 0.4 ? [dark, (0.42 - at(x, y).thick) * 0.45] : null));
  });
  const put = (x: number, y: number, parts: Part[]) => {
    g.save();
    g.translate(x, y);
    body(g, parts, k, 0);
    g.restore();
  };
  if (s.feature === "giant") put(width * GIANT.x, height * GIANT.y, giantParts(Math.min(width, height) * GIANT.r).map((p) => ({ ...p, color: mix(p.color, PAPER, 0.3), shade: mix(p.shade, "#8a4a2a", 0.5) })));
  else if (s.feature === "binary")
    for (const sun of SUNS) {
      const [x, y] = [sun.x * width, sun.y * height];
      rubbed(g, 0.7, (l) => {
        for (let i = 0; i < 34; i += 1) {
          const a = (i / 34) * TAU + rnd(i) * 0.08;
          const far = sun.r * (1.9 + rnd(i + 9) * 1.3);
          pencil(l, [[x + Math.cos(a) * sun.r * 1.25, y + Math.sin(a) * sun.r * 1.25], [x + Math.cos(a) * far, y + Math.sin(a) * far]], false, 2.4, i, mix(sun.color, "#c8641c", sun.r > 25 ? 0.4 : 0));
        }
      });
      put(x, y, [{ kind: "plate", points: oval(0, 0, sun.r), color: mix(sun.color, "#ffd84a", sun.r > 25 ? 0.4 : 0), shade: sun.color, light: "#ffffff" }]);
    }
  else if (s.feature === "spiral") {
    const [x, y] = [width * GALAXY.x, height * GALAXY.y];
    rubbed(g, 0.6, (l) => {
      for (const p of spiral(260)) {
        const long = 5 + (1 - p.t) * 7;
        const a = p.a + Math.PI / 2;
        l.strokeStyle = withAlpha(p.t < 0.3 ? "#d8932a" : p.seed > 0.5 ? "#3a5ac0" : "#7a5ac8", 0.75 - p.t * 0.35);
        l.lineWidth = 2.2 - p.t;
        l.beginPath();
        l.moveTo(x + p.x - Math.cos(a) * long, y + p.y - Math.sin(a) * long * 0.5);
        l.lineTo(x + p.x + Math.cos(a) * long, y + p.y + Math.sin(a) * long * 0.5);
        l.stroke();
      }
    });
    put(x, y, [{ kind: "plate", points: oval(0, 0, 15, 9), color: "#ffcf5a", shade: "#d8932a", light: "#fff6d0" }]);
  }
}

/** Doodled stars: five points without lifting the pencil, small crosses and dots. */
function doodle(g: Ctx, kind: number, r: number) {
  if (kind === 0) {
    const five = Array.from({ length: 6 }, (_, i): Point => [Math.cos((i * 4 * Math.PI) / 5 - Math.PI / 2) * r, Math.sin((i * 4 * Math.PI) / 5 - Math.PI / 2) * r]);
    g.fillStyle = "#ffcf3a";
    g.fill(pathOf(Array.from({ length: 10 }, (_, i): Point => [Math.cos((i * Math.PI) / 5 - Math.PI / 2) * (i % 2 ? r * 0.42 : r), Math.sin((i * Math.PI) / 5 - Math.PI / 2) * (i % 2 ? r * 0.42 : r)])));
    pencil(g, five, false, 0.9, 3);
  } else if (kind === 1) for (let i = 0; i < 4; i += 1) pencil(g, [[Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r], [-Math.cos((i * Math.PI) / 4) * r, -Math.sin((i * Math.PI) / 4) * r]], false, 0.8, i);
  else {
    g.fillStyle = LEAD;
    g.fill(pathOf(oval(0, 0, r * 0.3, undefined, 8)));
  }
}

/** Darkens pale colors just enough to stand on white paper. */
const waxy = (color: string) => mix(color, "#000000", 0.08);

export const sketch: Technique = {
  name: "sketch",
  body,
  pad: 4,
  turns: 12,
  boils: true,
  ink: LEAD,
  back(c, s, width, height, scroll, speed) {
    tile(c, `sketch|${s.base}${s.tints[0]}`, width, height, scroll * 0.12, PAPER, (g, k) => space(g, s, width, height, k), true);
    c.strokeStyle = withAlpha(LEAD, 0.45);
    c.lineWidth = 1;
    if (speed > 8) c.beginPath();
    for (let i = 0; i < 34; i += 1) {
      const z = 0.3 + rnd(i + 11) * 0.7;
      const [x, y] = [rnd(i + 33) * width, ((rnd(i) * height + scroll * z) % (height + 20)) - 10];
      if (speed > 8) {
        c.moveTo(x, y);
        c.lineTo(x + 0.6, y - Math.min(80, speed * z));
        continue;
      }
      c.save();
      c.translate(x, y);
      const kind = i % 6 === 0 ? 0 : i % 2 ? 1 : 2;
      const r = kind ? 2.6 + Math.round(z * 2) : 6;
      c.globalAlpha = 0.6;
      sprite(c, `sketch|star|${kind}|${r}`, 20, 20, (g) => doodle(g, kind, r));
      c.restore();
    }
    if (speed > 8) c.stroke();
  },
  flame(g, color, frame) {
    rubbed(g, 0.45, (l) => {
      const long = [24, 20, 27][frame];
      for (let i = 0; i < 9; i += 1) {
        const x = (i - 4) * 1.05;
        const reach = long * (1 - Math.abs(i - 4) * 0.13) * (0.8 + rnd(i + frame * 9) * 0.35);
        l.strokeStyle = i % 3 === 1 ? mix(color, "#a03010", 0.3) : waxy(color);
        l.lineWidth = 2.1;
        l.beginPath();
        l.moveTo(x, 0);
        l.quadraticCurveTo(x * 1.5, reach * 0.5, x * 0.4 + (rnd(i + frame) - 0.5) * 3, reach);
        l.stroke();
      }
      pencil(l, [[-4.6, 1], [-5.6, long * 0.32], [-3.4, long * 0.62], [(frame - 1) * 1.6, long + 1], [3.4, long * 0.6], [5.6, long * 0.3], [4.6, 1]], false, 0.8, frame);
    });
  },
  shot(g, shape, color, core) {
    const path = pathOf(shape);
    g.lineJoin = "round";
    g.strokeStyle = LEAD;
    g.lineWidth = 4;
    g.stroke(path);
    rubbed(g, 0.3, (l) => {
      l.strokeStyle = l.fillStyle = waxy(color);
      l.lineWidth = 2.5;
      l.stroke(path);
      l.fill(path);
    });
    g.scale(0.45, 0.62);
    g.fillStyle = core;
    g.fill(path);
  },
  enemyShot(g, r, color, k) {
    const wax = mix(color, "#e0102a", 0.35);
    g.fillStyle = wax;
    g.fill(pathOf(oval(0, 0, r * 1.25)));
    rubbed(g, 0.3, (l) => {
      l.save();
      l.clip(pathOf(oval(0, 0, r * 1.25)));
      strokes(l, { x0: -r * 1.3, y0: -r * 1.3, x1: r * 1.3, y1: r * 1.3 }, mix(wax, "#7a0018", 0.4), 2.2, 1.2, -0.8, 3, 0.7);
      l.restore();
    });
    pencil(g, oval(0, 0, r * 1.32), true, Math.max(1.5, 2 / k), 5);
    g.fillStyle = "#ffffff";
    g.fill(pathOf(oval(0, 0, r * 0.52)));
  },
  particle(c, p, back) {
    const t = p.life / p.max;
    if (back !== (p.kind === "smoke" || p.kind === "debris")) return;
    c.save();
    c.translate(p.x, p.y);
    if (p.kind === "smoke") {
      // A scribbled puff.
      const step = Math.max(3, Math.round((p.size * (1 + (1 - t))) / 3) * 3);
      c.globalAlpha = Math.min(1, t * 1.8);
      const tone = mix(p.color, "#8a8794", 0.55);
      sprite(c, `sketch|puff|${tone}|${step}`, step * 2.8, step * 2.8, (g) =>
        rubbed(g, 0.7, (l) => {
          l.strokeStyle = tone;
          l.lineWidth = 1.3;
          l.beginPath();
          for (let i = 0; i < 70; i += 1) {
            const a = i * 0.62;
            const r = step * (0.35 + 0.6 * (i / 70)) + Math.sin(i * 1.9) * step * 0.16;
            l.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.86);
          }
          l.stroke();
        }),
      );
    } else if (p.kind === "debris") {
      c.rotate(p.angle);
      c.globalAlpha = Math.min(1, t * 2);
      c.fillStyle = p.color;
      c.strokeStyle = LEAD;
      c.lineWidth = 0.9;
      c.fillRect(-p.size / 2, -p.size * 0.4, p.size, p.size * 0.8);
      c.strokeRect(-p.size / 2, -p.size * 0.4, p.size, p.size * 0.8);
    } else if (p.kind === "spark") {
      c.lineCap = "round";
      c.globalAlpha = Math.min(1, t * 1.6);
      const pale = p.color === "#ffffff" || p.color === "#ffe6a8";
      c.strokeStyle = pale ? "#e8a020" : waxy(p.color);
      c.lineWidth = p.size * 1.1;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-p.vx * 0.06, -p.vy * 0.06);
      c.stroke();
    } else if (p.kind === "ring") {
      const r = p.size * (1 - t * t) + 2;
      c.globalAlpha = Math.min(1, t * 1.6);
      for (const [d, w, color] of [[0, 1 + t * 3.4, waxy(p.color)], [1.4 + t * 1.6, 0.9, LEAD]] as const) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        c.ellipse(0, 0, r + d, r * 0.96 + d, p.angle, 0.1, TAU + 0.35);
        c.stroke();
      }
    } else if (p.size < 7) {
      c.globalAlpha = Math.min(1, t * 1.3);
      c.fillStyle = waxy(p.color);
      c.beginPath();
      c.arc(0, 0, p.size * 0.5, 0, TAU);
      c.fill();
    } else {
      // A flash is a star of quick crayon strokes.
      const step = Math.max(6, Math.round((p.size * (0.6 + Math.min(1, (1 - t) * 3) * 0.35)) / 6) * 6);
      c.globalAlpha = Math.min(1, t * 2);
      const color = p.color === "#fff3c4" ? "#ffc23a" : waxy(p.color);
      sprite(c, `sketch|flash|${color}|${step}`, step * 2.5, step * 2.5, (g) => {
        rubbed(g, 0.4, (l) => {
          for (let i = 0; i < step * 1.5 + 10; i += 1) {
            const a = rnd(i + step) * TAU;
            const r = step * (0.45 + rnd(i * 3) * 0.6);
            l.strokeStyle = i % 4 === 0 ? mix(color, "#c03010", 0.45) : i % 3 ? color : "#ffe27a";
            l.lineWidth = Math.max(1.4, step * 0.09);
            l.beginPath();
            l.moveTo(Math.cos(a) * step * 0.12, Math.sin(a) * step * 0.12);
            l.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            l.stroke();
          }
        });
        g.fillStyle = "#fffaf0";
        g.fill(pathOf(oval(0, 0, step * 0.26)));
      });
    }
    c.restore();
  },
  pickup(g, color, sign, k) {
    body(g, [{ kind: "plate", points: oval(0, 0, 12), color, shade: mix(color, LEAD, 0.35), light: "#ffffff" }], k, 0);
    for (const s of sign) {
      g.fillStyle = "#ffffff";
      g.fill(pathOf(s));
      pencil(g, s, true, 1, 3);
    }
  },
  shield(g, _k, take) {
    rubbed(g, 0.5, (l) => {
      l.strokeStyle = "#2f9fc8";
      l.lineWidth = 2.6;
      for (let i = 0; i < 2; i += 1) {
        l.beginPath();
        l.ellipse(0, 0, 29 - i, 28.4 + i, take + i, 0.2, TAU + 0.5);
        l.stroke();
      }
      l.lineWidth = 1.2;
      for (let i = 0; i < 9; i += 1) {
        const a = -2.6 + i * 0.13;
        l.beginPath();
        l.moveTo(Math.cos(a) * 27, Math.sin(a) * 27);
        l.lineTo(Math.cos(a + 0.12) * 21, Math.sin(a + 0.12) * 21);
        l.stroke();
      }
    });
  },
  aim: { color: "#d8204a", width: 2, dash: [7, 6] },
};
