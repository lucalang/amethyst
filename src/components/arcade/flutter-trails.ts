import { withAlpha } from "./engine";
import { extras, hash, type FlutterTheme } from "./flutter-base";
import type { FlutterPen } from "./flutter-pen";

/**
 * Flutter's flight trails. Things that are dropped stay where they were in the air and fall behind; bands follow the
 * exact path of the flight.
 */

type Ctx = CanvasRenderingContext2D;
/** Newest first. `s` is how far the flight had come at that point, so dropped things keep their place. */
export type TrailPoint = { x: number; y: number; s?: number };
const TAU = Math.PI * 2;

type Dropped = { x: number; y: number; id: number; /** 1 when just dropped, 0 at the end. */ k: number };

/** One thing every `gap` units of flight, at the spot where it was dropped. */
function dropped(points: TrailPoint[], gap: number): Dropped[] {
  const list: Dropped[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const [to, from] = [points[i - 1], points[i]];
    const [a, b] = [from.s ?? -i * 2.6, to.s ?? (1 - i) * 2.6];
    const id = Math.floor(b / gap);
    if (Math.floor(a / gap) === id) continue;
    list.push({ x: from.x + (id * gap - a), y: from.y, id: Math.abs(id), k: 1 - i / points.length });
  }
  return list;
}
/** Sizes in steps, so art styles can use the same picture again. */
const step = (v: number) => Math.ceil(v * 6) / 6;

const isPen = (c: Ctx) => Boolean(extras(c).panorama);

type Shift = (i: number) => number;
/** A band along the flight, `wide(k)` thick, fading out toward its end. `colors` run from the flyer backward. */
function band(c: Ctx, points: TrailPoint[], wide: (k: number, i: number) => number, colors: [string, number][], dy: Shift = () => 0) {
  const n = points.length;
  if (isPen(c)) {
    // Many short lines instead of one ever-changing shape.
    for (let i = 2; i < n; i += 2) {
      const k = 1 - i / n;
      const [color, alpha] = colors[Math.min(colors.length - 1, Math.floor((i / n) * colors.length))];
      c.strokeStyle = withAlpha(color, Math.min(1, alpha * k * 1.6));
      c.lineWidth = Math.max(1, Math.round(wide(k, i) * 2) / 2);
      c.beginPath();
      c.moveTo(points[i - 2].x, points[i - 2].y + dy(i - 2));
      c.lineTo(points[i].x, points[i].y + dy(i));
      c.stroke();
    }
    return;
  }
  const fade = c.createLinearGradient(points[0].x, 0, points[n - 1].x, 0);
  colors.forEach(([color, alpha], i) => fade.addColorStop(i / colors.length, withAlpha(color, alpha)));
  fade.addColorStop(1, withAlpha(colors[colors.length - 1][0], 0));
  c.fillStyle = fade;
  c.beginPath();
  for (let i = 0; i < n; i += 1) c.lineTo(points[i].x, points[i].y + dy(i) - wide(1 - i / n, i) / 2);
  for (let i = n - 1; i >= 0; i -= 1) c.lineTo(points[i].x, points[i].y + dy(i) + wide(1 - i / n, i) / 2);
  c.closePath();
  c.fill();
}

/** Runs `draw` at a dropped thing's place, turned and faded. */
function at(c: Ctx, x: number, y: number, turn: number, alpha: number, draw: () => void) {
  c.save();
  c.globalAlpha *= Math.max(0, Math.min(1, alpha));
  c.translate(x, y);
  c.rotate(turn);
  draw();
  c.restore();
}
function dot(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function burst(c: Ctx, r: number, points: number, inner: number) {
  c.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}
const RAINBOW = ["#ff5a5f", "#ff9f43", "#ffd84d", "#4fd483", "#4aa8ff", "#a57bff"];

const TRAILS: Record<string, (c: Ctx, points: TrailPoint[], now: number, subtle: boolean) => void> = {
  // The air the wings leave behind: a warm streak and a few soft puffs.
  ""(c, points) {
    band(c, points, (k) => 11 * k, [["#fff0d2", 0.62], ["#ffd9a0", 0.34]]);
    for (const { x, y, id, k } of dropped(points, 26)) {
      c.fillStyle = `rgba(255, 255, 255, ${(k * 0.42).toFixed(2)})`;
      dot(c, x, y + 5 + hash(id) * 6, 2.5 + step(1 - k) * 6);
    }
  },
  sparkles(c, points, now, subtle) {
    if (!subtle && !isPen(c)) band(c, points, (k) => 5 * k, [["#fff3bd", 0.5]]);
    for (const { x, y, id, k } of dropped(points, 9)) {
      const twinkle = subtle ? 0.9 : 0.62 + 0.38 * Math.sin(now / 110 + id * 1.9);
      const drift = (hash(id) - 0.5) * 26;
      const size = [10, 5, 7, 4][id % 4];
      at(c, x, y + drift, hash(id * 3) * 0.6, k * 1.5, () => {
        c.scale(twinkle, twinkle);
        c.fillStyle = id % 3 ? "#ffd966" : "#fffbe6";
        burst(c, size, 4, 0.2);
        c.fillStyle = "#ffffff";
        dot(c, 0, 0, size * 0.18);
      });
    }
  },
  bubbles(c, points, now, subtle) {
    for (const { x, y, id, k } of dropped(points, 11)) {
      const r = 3.4 + hash(id * 3) * 6;
      const rise = subtle ? 0 : (1 - k) * 24;
      at(c, x + (subtle ? 0 : Math.sin(now / 260 + id) * 2), y - rise + (hash(id) - 0.5) * 20, 0, k * 1.8, () => {
        if (!isPen(c)) {
          // Thin film: blue at the core, a rim that runs from pink to green.
          const film = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
          film.addColorStop(0, "rgba(255, 255, 255, 0.08)");
          film.addColorStop(0.7, "rgba(170, 225, 255, 0.24)");
          film.addColorStop(0.9, "rgba(255, 180, 240, 0.5)");
          film.addColorStop(1, "rgba(160, 255, 225, 0.75)");
          c.fillStyle = film;
        } else c.fillStyle = "#bfeaff";
        dot(c, 0, 0, r);
        c.strokeStyle = "rgba(255, 255, 255, 0.95)";
        c.lineWidth = 1.1;
        c.beginPath();
        c.arc(0, 0, r, 0, TAU);
        c.stroke();
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.ellipse(-r * 0.4, -r * 0.42, r * 0.28, r * 0.15, -0.7, 0, TAU);
        c.fill();
        if (r > 6) dot(c, r * 0.42, r * 0.42, r * 0.1);
      });
    }
  },
  hearts(c, points, now, subtle) {
    for (const { x, y, id, k } of dropped(points, 15)) {
      const s = [9, 6, 7.5][id % 3];
      const [top, low] = [["#ff8fb4", "#e8356f"], ["#ffc4d8", "#ff7aa8"], ["#ff6f7d", "#c2264f"]][id % 3];
      at(c, x, y + (hash(id) - 0.5) * 18 - (subtle ? 0 : (1 - k) * 16), (subtle ? 0 : Math.sin(now / 300 + id) * 0.3) + (hash(id * 5) - 0.5) * 0.5, k * 1.8, () => {
        const pulse = 0.75 + k * 0.35;
        c.scale(pulse, pulse);
        const fill = c.createLinearGradient(0, -s, 0, s);
        fill.addColorStop(0, top);
        fill.addColorStop(1, low);
        c.fillStyle = fill;
        c.beginPath();
        c.moveTo(0, s * 0.95);
        c.bezierCurveTo(-s * 1.5, -s * 0.05, -s * 0.95, -s * 1.15, 0, -s * 0.38);
        c.bezierCurveTo(s * 0.95, -s * 1.15, s * 1.5, -s * 0.05, 0, s * 0.95);
        c.closePath();
        c.fill();
        c.fillStyle = "rgba(255, 255, 255, 0.8)";
        c.beginPath();
        c.ellipse(-s * 0.48, -s * 0.36, s * 0.24, s * 0.13, -0.7, 0, TAU);
        c.fill();
      });
    }
  },
  stars(c, points, now, subtle) {
    for (const { x, y, id, k } of dropped(points, 17)) {
      const s = [8.5, 6, 7][id % 3];
      const fall = (hash(id) - 0.5) * 24;
      if (!isPen(c)) {
        // Each one draws its own streak.
        const tail = c.createLinearGradient(x, 0, x - 30, 0);
        tail.addColorStop(0, `rgba(255, 224, 130, ${(k * 0.75).toFixed(2)})`);
        tail.addColorStop(1, "rgba(255, 224, 130, 0)");
        c.fillStyle = tail;
        c.beginPath();
        c.moveTo(x, y + fall - s * 0.42);
        c.lineTo(x - 30, y + fall - 5);
        c.lineTo(x, y + fall + s * 0.42);
        c.fill();
      }
      at(c, x, y + fall, subtle ? 0.2 : now / 420 + id, k * 1.8, () => {
        c.fillStyle = id % 3 === 1 ? "#ffffff" : "#ffcf3f";
        burst(c, s, 5, 0.5);
        c.fillStyle = id % 3 === 1 ? "#ffe59a" : "#fff2b0";
        burst(c, s * 0.52, 5, 0.5);
      });
    }
  },
  // Two-sided silk: it turns over as it streams out, showing its darker back.
  ribbon(c, points, now, subtle) {
    const n = points.length;
    const twist = (i: number) => Math.cos(i * 0.21 - (subtle ? 0 : now / 210));
    const sway = (i: number) => (subtle ? 0 : Math.sin(i * 0.19 - now / 160) * (i / n) * 11);
    const pen = isPen(c);
    for (const side of [0, 1]) {
      const pts = points.map((p, i) => [p.x, p.y + sway(i) + side * 5]);
      const step2 = pen ? 3 : 1;
      for (let i = step2; i < n; i += step2) {
        const [a, b] = [twist(i - step2 + side * 9), twist(i + side * 9)];
        const front = a + b > 0;
        const end = i > n * 0.8 ? (n - i) / (n * 0.2) : 1;
        const wide = (v: number) => (1.4 + Math.abs(v) * 5.4) * (side ? 0.6 : 1);
        const color = side ? (front ? "#ffd27a" : "#d9903c") : front ? "#ff5f92" : "#a8285e";
        if (pen) {
          c.strokeStyle = withAlpha(color, end);
          c.lineWidth = Math.round(wide(b) * 2);
          c.beginPath();
          c.moveTo(pts[i - step2][0], pts[i - step2][1]);
          c.lineTo(pts[i][0], pts[i][1]);
          c.stroke();
          continue;
        }
        c.fillStyle = withAlpha(color, end);
        const [[x0, y0], [x1, y1]] = [pts[i - 1], pts[i]];
        c.beginPath();
        c.moveTo(x0 + 0.5, y0 - wide(a));
        c.lineTo(x1, y1 - wide(b));
        c.lineTo(x1, y1 + wide(b));
        c.lineTo(x0 + 0.5, y0 + wide(a));
        c.fill();
        if (!front || side) continue;
        c.strokeStyle = `rgba(255, 226, 236, ${(0.75 * end * Math.abs(b)).toFixed(2)})`;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x0, y0 - wide(a) * 0.6);
        c.lineTo(x1, y1 - wide(b) * 0.6);
        c.stroke();
      }
    }
  },
  rainbow(c, points, now, subtle) {
    const n = points.length;
    const wave = (i: number) => (subtle ? 0 : Math.sin(i * 0.22 - now / 190) * 2.2 * (i / n));
    RAINBOW.forEach((color, i) => band(c, points, (k) => (k > 0.12 ? 4 : 4 * (k / 0.12)), [[color, 0.98], [color, 0.95], [color, 0.75]], (at) => (i - 2.5) * 3.6 + wave(at)));
    if (isPen(c)) return;
    band(c, points, () => 1.1, [["#ffffff", 0.75]], (at) => -9.8 + wave(at));
    for (const { x, y, id, k } of dropped(points, 23))
      at(c, x, y + (hash(id) - 0.5) * 30, 0, k * 1.4, () => {
        c.fillStyle = "#ffffff";
        burst(c, 5.5, 4, 0.2);
      });
  },
  comet(c, points, now, subtle) {
    const n = points.length;
    const lick = (seed: number) => (i: number) => (subtle ? 0 : Math.sin(i * 0.42 - now / 55 + seed) * 3.6 * (i / n));
    band(c, points, (k) => 26 * k ** 0.8, [["#ff5a2e", 0.6], ["#e02a5a", 0.45], ["#7a2a9a", 0.25]], lick(0));
    band(c, points.slice(0, Math.ceil(n * 0.75)), (k) => 17 * k ** 0.9, [["#ffb03a", 0.95], ["#ff6a2a", 0.75]], lick(2));
    band(c, points.slice(0, Math.ceil(n * 0.48)), (k) => 9 * k, [["#fffbe0", 1], ["#ffe07a", 0.8]], lick(4));
    for (const { x, y, id, k } of dropped(points, 8)) {
      c.fillStyle = withAlpha(id % 2 ? "#ffcf5a" : "#ff8a3a", Math.min(1, k * 1.6));
      dot(c, x, y + (hash(id) - 0.5) * 34 - (subtle ? 0 : (1 - k) * 9), step(0.3 + hash(id * 3) * 0.7) * 2);
    }
  },
  // Five lines of music, the notes sitting where the flight was high or low.
  notes(c, points, now, subtle) {
    const n = points.length;
    const wave = (i: number) => (subtle ? 0 : Math.sin(i * 0.2 - now / 260) * 4 * (i / n));
    for (let line = -2; line <= 2; line += 1) band(c, points, () => 1.2, [["#ffffff", 0.75], ["#ffffff", 0.6]], (i) => line * 5.4 + wave(i));
    const colors = ["#ffd23f", "#ff7ad9", "#6fe0ff", "#a5f07a"];
    for (const { x, y, id, k } of dropped(points, 24)) {
      const pitch = (Math.floor(hash(id) * 5) - 2) * 5.4;
      at(c, x, y + pitch + wave(n * (1 - k)) - (subtle ? 0 : Math.abs(Math.sin(now / 230 + id)) * 2.5), 0, k * 1.9, () => {
        c.fillStyle = colors[id % 4];
        c.strokeStyle = colors[id % 4];
        c.lineWidth = 2;
        c.lineCap = "round";
        const pair = id % 3 === 0;
        c.beginPath();
        c.ellipse(0, 0, 4.8, 3.5, -0.4, 0, TAU);
        c.fill();
        if (pair) {
          c.beginPath();
          c.ellipse(12, -2, 4.8, 3.5, -0.4, 0, TAU);
          c.fill();
          c.beginPath();
          c.moveTo(15.9, -19.6);
          c.lineTo(15.9, -15.2);
          c.lineTo(3.4, -13.2);
          c.lineTo(3.4, -17.6);
          c.closePath();
          c.fill();
        }
        c.beginPath();
        c.moveTo(4.3, -1);
        c.lineTo(4.3, -16);
        if (pair) {
          c.moveTo(16, -3);
          c.lineTo(16, -18);
        } else c.quadraticCurveTo(6, -11, 10.5, -8);
        c.stroke();
      });
    }
  },
  feathers(c, points, now, subtle) {
    for (const { x, y, id, k } of dropped(points, 21)) {
      const swing = subtle ? 0.35 : Math.sin(now / 330 + id * 2);
      const size = 11 + hash(id) * 5;
      at(c, x + swing * 6, y + (subtle ? 0 : (1 - k) * 30) + (hash(id * 3) - 0.5) * 12, 0.5 + swing * 0.65, k * 1.9, () => {
        const fill = c.createLinearGradient(-size, 0, size, 0);
        fill.addColorStop(0, "#ffffff");
        fill.addColorStop(1, id % 2 ? "#cfd9f2" : "#f2dcc8");
        c.fillStyle = fill;
        c.beginPath();
        c.moveTo(-size, 1);
        c.quadraticCurveTo(-size * 0.4, -size * 0.5, size * 0.5, -size * 0.34);
        c.quadraticCurveTo(size * 0.95, -size * 0.2, size, 0);
        c.quadraticCurveTo(size * 0.7, size * 0.36, size * 0.1, size * 0.34);
        c.lineTo(-size * 0.08, size * 0.14);
        c.lineTo(-size * 0.2, size * 0.34);
        c.quadraticCurveTo(-size * 0.7, size * 0.26, -size, 1);
        c.closePath();
        c.fill();
        c.strokeStyle = "rgba(110, 100, 140, 0.6)";
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(-size * 1.35, 2.4);
        c.quadraticCurveTo(-size * 0.2, -0.8, size * 0.9, 0);
        for (let i = 0; i < 4; i += 1) {
          const bx = -size * 0.5 + i * size * 0.32;
          c.moveTo(bx, 0);
          c.lineTo(bx + size * 0.2, -size * 0.28);
          c.moveTo(bx, 0);
          c.lineTo(bx + size * 0.2, size * 0.24);
        }
        c.stroke();
      });
    }
  },
  // One loaded brush: streaks of bristles, splashes at the edge, drips that run.
  "paint-splats"(c, points, _, subtle) {
    const paints = ["#12b5cb", "#f0386b", "#ffc21a", "#7a3fd0"];
    const n = points.length;
    const colorAt = (s: number) => paints[((Math.floor(s / 62) % 4) + 4) % 4];
    const pen = isPen(c);
    const stride = pen ? 4 : 2;
    for (let i = stride; i < n; i += stride) {
      const [a, b] = [points[i - stride], points[i]];
      const k = 1 - i / n;
      c.strokeStyle = withAlpha(colorAt(b.s ?? -i * 2.6), Math.min(1, k * 2.4));
      c.lineWidth = Math.round((5 + k * 11) * 2) / 2;
      c.lineCap = pen || k > 0.45 ? "round" : "butt";
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    if (!pen) for (const dy of [-4.6, -1.2, 3.4]) band(c, points.slice(0, Math.ceil(n * 0.7)), (k) => 1.3 * k, [["#ffffff", 0.5]], () => dy);
    for (const { x, y, id, k } of dropped(points, 20)) {
      c.fillStyle = withAlpha(colorAt(id * 20), Math.min(1, k * 2.2));
      for (let i = 0; i < 5; i += 1) {
        const a = hash(id * 7 + i) * TAU;
        const far = 9 + hash(id * 3 + i) * 9;
        dot(c, x + Math.cos(a) * far, y + Math.sin(a) * far, 1.2 + hash(i + id) * 2.6);
      }
      if (subtle) continue;
      const drip = Math.round((1 - k) * 9) * 3;
      c.beginPath();
      c.roundRect(x - 1.7, y, 3.4, drip + 6, 1.7);
      c.fill();
      dot(c, x, y + drip + 5, 2.7);
    }
  },
  // Small lights that hang in the air and breathe.
  fireflies(c, points, now, subtle) {
    const pen = isPen(c);
    for (const { x, y, id, k } of dropped(points, 10)) {
      const t = subtle ? 0 : now / 1000;
      const [dx, dy] = [Math.sin(t * 1.3 + id * 2.1) * 6, Math.cos(t * 1.1 + id) * 7 + (hash(id) - 0.5) * 34];
      const pulse = subtle ? 0.8 : 0.55 + 0.45 * Math.sin(t * 4 + id * 1.7);
      const r = 2.1 + hash(id * 3) * 1.6;
      at(c, x + dx, y + dy, 0, k * 1.7, () => {
        if (!pen) {
          const halo = c.createRadialGradient(0, 0, 0, 0, 0, r * 6);
          halo.addColorStop(0, `rgba(226, 255, 140, ${(0.75 * pulse).toFixed(2)})`);
          halo.addColorStop(0.4, `rgba(180, 240, 110, ${(0.26 * pulse).toFixed(2)})`);
          halo.addColorStop(1, "rgba(150, 230, 110, 0)");
          c.fillStyle = halo;
          dot(c, 0, 0, r * 6);
        }
        c.fillStyle = id % 3 ? "#e9ff9a" : "#fff6b8";
        dot(c, 0, 0, step(0.6 + pulse * 0.4) * r);
      });
    }
  },
  // Little spirits that follow for a moment and dissolve.
  wisps(c, points, now, subtle) {
    const n = points.length;
    const sway = (i: number) => (subtle ? 0 : Math.sin(i * 0.24 - now / 180) * 6 * (i / n));
    if (!isPen(c)) {
      band(c, points, (k) => 15 * k, [["#a9e4ff", 0.42], ["#8f9cff", 0.24]], sway);
      band(c, points, (k) => 5 * k, [["#f2fdff", 0.75], ["#b9d2ff", 0.4]], sway);
    }
    for (const { x, y, id, k } of dropped(points, 27)) {
      const s = 7 + hash(id) * 3.4;
      const lick = subtle ? 0 : Math.sin(now / 150 + id) * 3;
      at(c, x, y + (hash(id * 3) - 0.5) * 22 - (subtle ? 0 : (1 - k) * 12), 0, k * 1.8, () => {
        const flame = c.createLinearGradient(s, 0, -s * 2.4, 0);
        flame.addColorStop(0, "#ffffff");
        flame.addColorStop(0.45, "#a6ecff");
        flame.addColorStop(1, isPen(c) ? "#7f8cf5" : "rgba(120, 130, 250, 0.1)");
        c.fillStyle = flame;
        c.beginPath();
        c.moveTo(s, 0);
        c.bezierCurveTo(s, -s * 1.15, -s * 0.5, -s * 1.1, -s * 1.1, -s * 0.5);
        c.quadraticCurveTo(-s * 1.7, -s * 0.2 + lick, -s * 2.6, -s * 0.7 + lick);
        c.quadraticCurveTo(-s * 1.9, s * 0.5 + lick, -s * 0.9, s * 0.7);
        c.bezierCurveTo(-s * 0.3, s * 1.1, s, s, s, 0);
        c.closePath();
        c.fill();
        c.fillStyle = "#2f2a66";
        c.beginPath();
        c.ellipse(s * 0.42, -s * 0.12, s * 0.13, s * 0.24, 0, 0, TAU);
        c.moveTo(-s * 0.05, -s * 0.12);
        c.ellipse(-s * 0.18, -s * 0.12, s * 0.13, s * 0.24, 0, 0, TAU);
        c.fill();
      });
    }
  },
  // Warm steam in rolling clouds, and now and then a cog that came loose.
  steam(c, points, now, subtle) {
    const list = dropped(points, 9);
    for (const [grow, color, up] of [[1, "#c9a78c", 2.5], [0.8, "#fff4e0", 0]] as const)
      for (const { x, y, id, k } of list) {
        const r = step((0.45 + (1 - k) * 0.85) * (0.75 + hash(id) * 0.4)) * 12 * grow;
        c.fillStyle = withAlpha(color, Math.min(0.9, k * 1.15));
        dot(c, x + (hash(id * 5) - 0.5) * 6, y + (hash(id * 3) - 0.5) * 12 + up - (subtle ? 0 : (1 - k) * 20), r);
      }
    for (const { x, y, id, k } of dropped(points, 46))
      at(c, x, y + 6 + (subtle ? 0 : (1 - k) ** 2 * 62), subtle ? 0.3 : now / 300 + id, k * 2, () => {
        c.fillStyle = id % 2 ? "#d9953f" : "#f2c566";
        burst(c, 7.6, 8, 0.72);
        c.fillStyle = "#6e4024";
        dot(c, 0, 0, 2.2);
      });
  },
  petals(c, points, now, subtle) {
    const pen = isPen(c);
    for (const { x, y, id, k } of dropped(points, 8)) {
      const spin = subtle ? hash(id) * TAU : now / (340 + hash(id) * 260) + id * 2;
      const s = 5 + hash(id * 3) * 3.4;
      const flip = pen ? 1 : 0.45 + 0.55 * Math.abs(Math.cos(spin * 0.8));
      const drop = subtle ? 0 : (1 - k) * (12 + hash(id * 7) * 26);
      at(c, x + (subtle ? 0 : Math.sin(spin) * 4), y + (hash(id) - 0.5) * 26 + drop, spin * 0.6, k * 1.9, () => {
        c.scale(1, flip);
        const tint = c.createLinearGradient(-s, 0, s, 0);
        const [root, edge] = [["#f0678f", "#ffc9d8"], ["#ff9db8", "#fff2f4"], ["#e8527e", "#ffaec4"]][id % 3];
        tint.addColorStop(0, root);
        tint.addColorStop(1, edge);
        c.fillStyle = tint;
        // Rounded, with the small notch only a cherry petal has.
        c.beginPath();
        c.moveTo(-s, 0);
        c.bezierCurveTo(-s * 0.4, -s * 0.95, s * 0.7, -s * 0.9, s, -s * 0.28);
        c.lineTo(s * 0.66, 0);
        c.lineTo(s, s * 0.28);
        c.bezierCurveTo(s * 0.7, s * 0.9, -s * 0.4, s * 0.95, -s, 0);
        c.closePath();
        c.fill();
      });
    }
  },
  brushstroke(c, points, now, subtle) {
    void now;
    // One stroke of a loaded brush: thick and wet at first, then the hairs part and the paper shows.
    band(c, points, (k, i) => 3 + 13 * k * (0.82 + 0.18 * Math.sin(i * 0.4)), [["#2c2826", 0.3], ["#3a3532", 0.22], ["#5a534e", 0.12]]);
    band(c, points, (k) => 1 + 8.4 * k ** 1.4, [["#1c1918", 0.86], ["#24201e", 0.66], ["#3a3532", 0.3]]);
    if (!isPen(c))
      for (let h = 0; h < 9; h += 1) {
        // Single hairs, each running dry on its own.
        const from = 2 + Math.floor(hash(h + 3) * 10);
        const to = Math.min(points.length - 1, Math.floor(points.length * (0.55 + hash(h + 8) * 0.45)));
        c.strokeStyle = withAlpha(h % 4 === 1 ? "#f4ead2" : "#24201e", h % 4 === 1 ? 0.5 : 0.5 - h * 0.02);
        c.lineWidth = 0.7 + hash(h) * 0.9;
        c.beginPath();
        for (let i = from; i < to; i += 1) c.lineTo(points[i].x, points[i].y + (h - 4) * (1.1 + (i / points.length) * 1.5));
        c.stroke();
      }
    if (subtle) return;
    // Flicked drops; now and then one of red.
    for (const { x, y, id, k } of dropped(points, 11)) {
      c.fillStyle = withAlpha(id % 5 === 0 ? "#c4361e" : "#24201e", Math.min(0.85, k * 1.5));
      const size = 0.9 + hash(id) * 2.1;
      c.beginPath();
      c.ellipse(x, y + (hash(id * 3) - 0.5) * 34, size * 1.3, size, hash(id * 5) * TAU, 0, TAU);
      c.fill();
    }
  },
};

/** `subtle` keeps trails short and calm. */
export function drawTrail(c: Ctx, theme: FlutterTheme, points: TrailPoint[], now: number, subtle: boolean) {
  const shown = subtle ? points.slice(0, 26) : points;
  if (shown.length < 3) return;
  c.lineCap = "round";
  c.lineJoin = "round";
  // Second round of an art style that puts all dark edges down first: only lines take part in it.
  if ((c as Partial<FlutterPen>).pass === "edge" && !["", "ribbon", "rainbow", "comet", "notes", "paint-splats", "brushstroke"].includes(theme.trail)) return;
  (TRAILS[theme.trail] ?? TRAILS[""])(c, shown, now, subtle);
}
