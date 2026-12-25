import { mix, withAlpha } from "./engine";
import { TAU, bloom, overlay, rnd, sprite as painted, tile, type Ctx, type Paint } from "./space-blaster-kit";

/**
 * Space Blaster worlds, which rebuild the whole scene: Deep Dive, Sky Ace and Star Atlas.
 * Everything keeps the size, place and color meaning it has in the standard look, so hitboxes, upgrade
 * tiers and enemy fire read the same. Bodies are painted once into sprites; only moving parts are drawn live.
 */

export type WorldHull = { wingEdge: string; wingMid: string; bodyEdge: string; bodyLight: string; bodyShade: string; stripe: string; glassTop: string; glassBottom: string; outline: string; decal?: "shark" | "checker" | "flames" };
export type WorldRock = { r: number; angle: number; molten: boolean; /** Fixed per rock, 0 to 1. */ seed: number };

export type BlasterWorld = {
  /** Fills the whole field. `accent` is the equipped sector's color, null for the default sector. */
  back: (c: Ctx, width: number, height: number, scroll: number, accent: string | null, now: number, animate: boolean) => void;
  /** All bodies are drawn around the origin. The ship faces up, enemies face down. */
  ship: (c: Ctx, hull: WorldHull, flame: string, bank: number, now: number, animate: boolean) => void;
  rock: (c: Ctx, rock: WorldRock, flash: boolean, now: number) => void;
  raider: (c: Ctx, flash: boolean, now: number) => void;
  diver: (c: Ctx, charging: boolean, flash: boolean, now: number) => void;
  gunship: (c: Ctx, flash: boolean, now: number) => void;
  boss: (c: Ctx, core: string, flash: boolean, now: number) => void;
  shot: (c: Ctx, color: string, core: string, length: number, drone: boolean) => void;
  enemyShot: (c: Ctx, r: number, color: string, now: number) => void;
  drone: (c: Ctx, now: number) => void;
  /** Light and atmosphere over the finished scene, under the HUD. */
  over: (c: Ctx, width: number, height: number, now: number, animate: boolean) => void;

  // Art styles redraw the small things too; worlds keep the standard ones.
  /** Gives the canvas everything is drawn on until `over` puts it on screen, for styles with pixels of their own. */
  begin?: (c: Ctx) => Ctx;
  particle?: (c: Ctx, p: WorldParticle, back: boolean) => void;
  pickup?: (c: Ctx, color: string, repair: boolean) => void;
  missile?: (c: Ctx, angle: number) => void;
  shield?: (c: Ctx, now: number, animate: boolean) => void;
  aim?: (c: Ctx, x: number, y: number, toX: number, toY: number, now: number) => void;
  bar?: (c: Ctx, x: number, y: number, width: number, share: number, color: string) => void;
  /** The field is bright, so the score and texts are written in this dark ink. */
  ink?: string;
};
export type WorldParticle = { kind: "spark" | "glow" | "smoke" | "ring" | "debris"; x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; angle: number };

/** A body painted once around the origin; the flash version is the same shape in white. */
function sprite(c: Ctx, key: string, w: number, h: number, flash: boolean, paint: Paint) {
  painted(c, flash ? `${key}!` : key, w, h, (g, k) => {
    paint(g, k);
    if (!flash) return;
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = "rgba(255, 255, 255, 0.88)";
    g.fillRect(-w / 2, -h / 2, w, h);
  });
}

const shape = (d: string) => new Path2D(d);
const circle = (x: number, y: number, rx: number, ry = rx, turn = 0) => {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, turn, 0, TAU);
  return p;
};

/** Runs `paint` for the left and the right half. */
function both(g: Ctx, paint: (g: Ctx, side: number) => void) {
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    paint(g, side);
    g.restore();
  }
}

/** A rounded, lit body: light from the top left, a dark far side and a soft inner edge. */
function form(g: Ctx, path: Path2D, color: string, size: number, ink: string | null = null, inkWidth = 1.2) {
  g.save();
  g.fillStyle = color;
  g.fill(path);
  g.clip(path);
  const light = g.createLinearGradient(-size * 0.7, -size * 0.8, size * 0.7, size * 0.8);
  light.addColorStop(0, "rgba(255, 255, 255, 0.42)");
  light.addColorStop(0.36, "rgba(255, 255, 255, 0.04)");
  light.addColorStop(0.58, "rgba(0, 0, 0, 0.06)");
  light.addColorStop(1, "rgba(0, 0, 0, 0.5)");
  g.fillStyle = light;
  g.fillRect(-size * 2, -size * 2, size * 4, size * 4);
  g.strokeStyle = "rgba(0, 0, 0, 0.16)";
  g.lineJoin = "round";
  for (const w of [7, 4.5, 2.5]) {
    g.lineWidth = w;
    g.stroke(path);
  }
  g.restore();
  if (ink) {
    g.strokeStyle = ink;
    g.lineWidth = inkWidth;
    g.lineJoin = "round";
    g.stroke(path);
  }
}

function line(g: Ctx, d: string, color: string, width: number) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.stroke(shape(d));
}

function dot(g: Ctx, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

/** Enemy fire is always a dark-edged ball in its own color with a white heart, whatever the world. */
function fireball(c: Ctx, r: number, color: string, ink: string) {
  c.globalCompositeOperation = "lighter";
  bloom(c, 0, 0, r * 3, color, 0.75);
  c.globalCompositeOperation = "source-over";
  dot(c, 0, 0, r * 1.1, ink);
  dot(c, 0, 0, r * 0.86, color);
  dot(c, 0, 0, r * 0.46, "#ffffff");
}

// ---------------------------------------------------------------------------------------------
// Deep Dive: a submersible in a trench where everything makes its own light
// ---------------------------------------------------------------------------------------------

const SEA_INK = "#02111a";

/** One wall of the trench, `depth` deep; repeats every `height`. */
function trenchWall(width: number, height: number, side: -1 | 1, depth: number, seed: number, edgeOnly = false) {
  const x = (d: number) => (side < 0 ? d : width - d);
  const p = new Path2D();
  if (!edgeOnly) p.moveTo(x(-10), 0);
  for (let y = 0; y <= height; y += 8) {
    const t = (y / height) * TAU;
    const d = depth * (0.62 + 0.24 * Math.sin(t * 2 + seed) + 0.14 * Math.sin(t * 5 + seed * 3) + 0.08 * Math.sin(t * 11 + seed * 7));
    p.lineTo(x(d), y);
  }
  if (edgeOnly) return p;
  p.lineTo(x(-10), height);
  p.closePath();
  return p;
}

/** A stretch of a tapering arm, filled as one shape with round ends. */
function limb(c: Ctx, points: { x: number; y: number; w: number }[], from: number, to: number, grow: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  const edge = (k: number, turn: 1 | -1) => {
    const [a, b] = [points[Math.max(0, k - 1)], points[Math.min(points.length - 1, k + 1)]];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const r = (points[k].w + grow) / 2;
    if ((k === from && turn > 0) || (k === to && turn < 0)) return;
    if (k === (turn > 0 ? to : from)) c.arc(points[k].x, points[k].y, r, angle - (Math.PI / 2) * turn, angle + (Math.PI / 2) * turn);
    else c.lineTo(points[k].x + Math.sin(angle) * r * turn, points[k].y - Math.cos(angle) * r * turn);
  };
  for (let k = from; k <= to; k += 1) edge(k, 1);
  for (let k = to; k >= from; k -= 1) edge(k, -1);
  c.fill();
}

const deep: BlasterWorld = {
  back(c, width, height, scroll, accent, now, animate) {
    const water = accent ? mix("#052b3c", accent, 0.28) : "#052b3c";
    tile(c, `deep-far|${accent}`, width, height, scroll * 0.1, water, (g) => {
      for (let i = 0; i < 9; i += 1) {
        const [x, y, r] = [rnd(i) * width, rnd(i + 20) * height, 90 + rnd(i + 40) * 130];
        bloom(g, x, y, r, i % 3 ? mix(water, "#000910", 0.75) : mix(water, "#2aa6b8", 0.5), 0.55);
      }
    });
    tile(c, `deep-mid|${accent}`, width, height, scroll * 0.16, null, (g) => {
      g.fillStyle = mix(water, "#010a10", 0.45);
      for (const side of [-1, 1] as const) g.fill(trenchWall(width, height, side, 92, 2 + side));
    });
    tile(c, `deep-near|${accent}`, width, height, scroll * 0.24, null, (g) => {
      for (const side of [-1, 1] as const) {
        const wall = trenchWall(width, height, side, 50, 5 + side * 2);
        g.save();
        g.fillStyle = mix(water, "#010a10", 0.78);
        g.fill(wall);
        g.clip(wall);
        for (let i = 0; i < 46; i += 1) {
          const [x, y] = [rnd(i + 70 * side) * 56, rnd(i + 300) * height];
          line(g, `M${side < 0 ? x : width - x} ${y}l${side * -9} ${5 + rnd(i) * 8}l${side * 4} 9`, "rgba(120, 210, 220, 0.07)", 1.2);
        }
        g.strokeStyle = "rgba(110, 220, 225, 0.2)";
        g.lineWidth = 2.4;
        g.stroke(trenchWall(width, height, side, 50, 5 + side * 2, true));
        g.restore();
      }
      // Tube worms and polyps growing off the ledges.
      for (const side of [-1, 1] as const) {
        for (let i = 0; i < 9; i += 1) {
          const y = ((i + 0.5 + rnd(i + 9 * side) * 0.6) / 9) * height;
          const x = side < 0 ? 20 + rnd(i + 5) * 9 : width - 20 - rnd(i + 5) * 9;
          const color = ["#ff7a9c", "#59f0d0", "#ffc46b"][i % 3];
          for (let k = -1; k <= 1; k += 1) {
            const [tx, ty] = [x - side * (10 + rnd(i + k) * 7), y - 9 + k * 7];
            line(g, `M${x + side * 8} ${y + 4}Q${x} ${y + k * 5} ${tx} ${ty}`, mix(color, "#04202c", 0.62), 2.2);
            bloom(g, tx, ty, 9, color, 0.5);
            dot(g, tx, ty, 1.5, mix(color, "#ffffff", 0.35));
          }
        }
      }
    });
    // Marine snow.
    for (let i = 0; i < 70; i += 1) {
      const z = 0.3 + rnd(i + 11) * 0.7;
      const y = (rnd(i) * height + scroll * z * 0.75) % height;
      const x = (rnd(i + 33) * width + (animate ? Math.sin(now / 1900 + i) * 7 : 0) + width) % width;
      dot(c, x, y, 0.5 + z * 0.8, `rgba(196, 240, 236, ${0.1 + z * 0.3})`);
    }
  },
  ship(c, h, flame, bank, now, animate) {
    const flicker = animate ? 1 + Math.sin(now / 45) * 0.14 : 1;
    c.save();
    c.globalCompositeOperation = "lighter";
    // Twin head lamps reaching up the trench.
    c.save();
    c.translate(0, -94);
    painted(c, "deep-beam", 90, 154, (g) => {
      const beam = g.createLinearGradient(0, 74, 0, -76);
      beam.addColorStop(0, "rgba(214, 255, 244, 0.2)");
      beam.addColorStop(1, "rgba(214, 255, 244, 0)");
      g.fillStyle = beam;
      g.fill(shape("M-5 76L-44 -76H44L5 76Z"));
    });
    c.restore();
    for (const side of [-1, 1]) bloom(c, side * 14, 21, 12 * flicker, flame, 0.85);
    c.restore();
    c.scale(1 - Math.abs(bank) * 0.14, 1);
    const key = [h.wingEdge, h.wingMid, h.bodyLight, h.bodyEdge, h.stripe, h.glassTop].join("|");
    sprite(c, `deep-ship|${key}`, 60, 60, false, (g) => {
      both(g, () => {
        form(g, shape("M5 -4C13 -5 21 1 24 9L20 13C15 9 10 8 5 9Z"), h.wingMid, 20, SEA_INK, 1.4);
        form(g, shape("M10.5 1Q14 -2 17.5 1V17Q14 20 10.5 17Z"), mix(h.wingEdge, h.wingMid, 0.35), 14, SEA_INK, 1.3);
        line(g, "M11.5 5H16.5M11.5 13H16.5", withAlpha(h.outline, 0.75), 1);
        dot(g, 8, -15, 2.8, SEA_INK);
        dot(g, 8, -15.4, 1.8, "#f2fff6");
      });
      form(g, shape("M0 -24C7 -24 10 -16 10 -6C10 6 7 14 4 18H-4C-7 14 -10 6 -10 -6C-10 -16 -7 -24 0 -24Z"), mix(h.bodyLight, h.bodyEdge, 0.42), 19, SEA_INK, 1.5);
      line(g, "M-9.4 -1.5H9.4M-7.6 9H7.6", withAlpha(SEA_INK, 0.45), 0.9);
      form(g, shape("M-1.6 1H1.6V15H-1.6Z"), h.stripe, 6);
      for (const [x, y] of [[-7.4, 1], [7.4, 1], [-6.4, 7], [6.4, 7]]) dot(g, x, y, 0.7, withAlpha(SEA_INK, 0.65));
      // The glass dome.
      dot(g, 0, -12, 7.2, mix(h.wingEdge, SEA_INK, 0.4));
      const glass = g.createRadialGradient(-2, -14.5, 0.5, 0, -12, 6.4);
      glass.addColorStop(0, h.glassTop);
      glass.addColorStop(0.45, mix(h.glassTop, h.glassBottom, 0.6));
      glass.addColorStop(1, mix(h.glassBottom, SEA_INK, 0.35));
      g.fillStyle = glass;
      g.fill(circle(0, -12, 6));
      line(g, "M-3.6 -13.5Q-2.6 -16.2 0 -16.8", "rgba(255, 255, 255, 0.85)", 1.2);
    });
  },
  rock(c, rock, flash, now) {
    c.rotate(Math.sin(rock.angle) * 0.3);
    const variant = Math.floor(rock.seed * 4);
    c.save();
    c.scale(rock.r / 28, rock.r / 28);
    sprite(c, `deep-mine|${variant}|${rock.molten}`, 70, 70, flash, (g) => {
      const iron = rock.molten ? "#7a3524" : ["#5d6f74", "#6a6660", "#4f6a70", "#6e6258"][variant];
      for (let i = 0; i < 9; i += 1) {
        g.save();
        g.rotate((i / 9) * TAU + variant * 0.2);
        form(g, shape("M-4.4 -18L-3.4 -22.4H3.4L4.4 -18Z"), mix(iron, "#000000", 0.25), 24, SEA_INK, 1);
        form(g, shape("M-1.9 -22L-1.6 -26C-2.6 -29.4 2.6 -29.4 1.6 -26L1.9 -22Z"), mix(iron, "#d8c49c", 0.45), 26, SEA_INK, 1);
        g.restore();
      }
      form(g, circle(0, 0, 21.5), iron, 21, SEA_INK, 1.8);
      g.save();
      g.clip(circle(0, 0, 21));
      for (let i = 0; i < 9; i += 1) {
        // Rust and barnacles.
        const [a, d] = [rnd(i + variant * 13) * TAU, 6 + rnd(i + variant * 7) * 14];
        bloom(g, Math.cos(a) * d, Math.sin(a) * d, 4 + rnd(i) * 6, rock.molten ? "#ff7a2c" : "#b0622f", 0.5);
        if (i < 4) {
          dot(g, Math.cos(a) * d, Math.sin(a) * d, 1.9, "#cfd8cc");
          dot(g, Math.cos(a) * d, Math.sin(a) * d, 0.8, "#33464a");
        }
      }
      line(g, "M-24 5Q0 12 24 5", withAlpha(SEA_INK, 0.55), 1.8);
      line(g, "M-24 3.4Q0 10.4 24 3.4", "rgba(255, 255, 255, 0.16)", 0.9);
      g.restore();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU;
        const y = 7.6 + Math.sin(a) * 0.4;
        if (Math.cos(a) > -0.95) dot(g, Math.cos(a) * 16, y, 0.9, "rgba(255, 255, 255, 0.35)");
      }
      form(g, circle(0, -5, 5.6), mix(iron, "#000000", 0.35), 6, SEA_INK, 1);
    });
    const blink = 0.55 + 0.45 * Math.sin(now / 260 + rock.seed * 30);
    const lamp = rock.molten ? "#ff8a3a" : "#ff5a5a";
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, -5, 13, lamp, 0.8 * blink);
    if (rock.molten) bloom(c, 0, 0, 36, "#ff6a1f", 0.35);
    c.globalCompositeOperation = "source-over";
    dot(c, 0, -5, 3.1, mix("#4a1014", lamp, blink));
    c.restore();
  },
  raider(c, flash, now) {
    // A lantern fish seen from above, tail beating.
    const beat = Math.sin(now / 90);
    c.save();
    c.translate(0, -7);
    c.rotate(beat * 0.34);
    sprite(c, "deep-raider-tail", 24, 26, flash, (g) => form(g, shape("M-3 11C-3 5 -1.6 1 -1.4 -2C-3 -6 -6 -8 -7.4 -12Q-3 -10.4 0 -7.4Q3 -10.4 7.4 -12C6 -8 3 -6 1.4 -2C1.6 1 3 5 3 11Z"), "#c4384a", 9, SEA_INK, 1.2));
    c.restore();
    sprite(c, "deep-raider", 44, 46, flash, (g) => {
      both(g, () => {
        form(g, shape("M7 3C12 1 17 -3 18.5 -9C13 -9.4 8.6 -7 5.6 -3Z"), "#f08a5c", 12, SEA_INK, 1.1);
        line(g, "M8 -0.6Q12.6 -3 16.4 -7.4M7.4 -2.8Q11 -5 13.6 -8", withAlpha("#5a0d1c", 0.5), 0.8);
      });
      form(g, shape("M0 -10C5 -8 10.6 -1 10.6 6C10.6 13 6 18.4 0 18.4C-6 18.4 -10.6 13 -10.6 6C-10.6 -1 -5 -8 0 -10Z"), "#e84f55", 15, SEA_INK, 1.4);
      line(g, "M0 -9Q1.4 -2 0 5", withAlpha("#5a0d1c", 0.6), 1.5);
      line(g, "M-6 13.6Q0 18.6 6 13.6", SEA_INK, 1.6);
      for (const x of [-3.4, -1.1, 1.1, 3.4]) line(g, `M${x} ${15.8 - Math.abs(x) * 0.24}v2`, "#fff6e2", 1.1);
      both(g, () => {
        dot(g, 7.4, 8.4, 3.3, SEA_INK);
        dot(g, 7.4, 8.4, 2.5, "#fff0a8");
        dot(g, 7.2, 9.4, 1.2, SEA_INK);
      });
    });
    c.globalCompositeOperation = "lighter";
    for (const y of [-4, 1]) for (const side of [-1, 1]) bloom(c, side * 3.4, y, 5, "#ffc46b", 0.65);
    c.globalCompositeOperation = "source-over";
  },
  diver(c, charging, flash, now) {
    // A swordfish: the sword is the warning.
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, 2, 24, "#c77dff", charging ? 0.7 : 0.3);
    c.globalCompositeOperation = "source-over";
    c.save();
    c.translate(0, -9);
    c.rotate(Math.sin(now / 70) * 0.26);
    sprite(c, "deep-diver-tail", 28, 16, flash, (g) => form(g, shape("M0 6Q-3 0 -11 -5Q-4 -4 0 -2Q4 -4 11 -5Q3 0 0 6Z"), "#7a47c4", 9, SEA_INK, 1.1));
    c.restore();
    sprite(c, "deep-diver", 34, 46, flash, (g) => {
      both(g, () => form(g, shape("M4 -1L13 -7L6 5Z"), "#9a63e0", 10, SEA_INK, 1.1));
      form(g, shape("M0 -12C5 -8 6.6 -1 5.6 5C4.6 9 2 11 1 13L0 22L-1 13C-2 11 -4.6 9 -5.6 5C-6.6 -1 -5 -8 0 -12Z"), "#a877ee", 12, SEA_INK, 1.3);
      form(g, shape("M0 -9L1.7 0L0 4L-1.7 0Z"), "#e2ccff", 6);
      both(g, () => {
        dot(g, 3.3, 6.4, 1.7, SEA_INK);
        dot(g, 3.3, 6.4, 1.1, "#ffffff");
      });
    });
  },
  gunship(c, flash, now) {
    // A manta ray with rolling wingtips.
    const roll = Math.sin(now / 420);
    line(c, `M0 -14Q${roll * 6} -26 ${roll * -4} -36`, "#3d5a7c", 2.4);
    c.save();
    c.scale(1 + roll * 0.045, 1);
    sprite(c, "deep-gunship", 84, 60, flash, (g) => {
      form(g, shape("M0 -20C12 -20 22 -15 37 -4C29 -1 25 8 14 14C10 17 8 23 5 23C3 23 4 17 0 17C-4 17 -3 23 -5 23C-8 23 -10 17 -14 14C-25 8 -29 -1 -37 -4C-22 -15 -12 -20 0 -20Z"), "#4b6f98", 30, SEA_INK, 1.7);
      both(g, () => {
        line(g, "M6 -12Q18 -8 29 -4M6 -6Q16 -1 22 3", "rgba(205, 236, 255, 0.2)", 1.4);
        for (const [x, y, r] of [[12, -9, 2], [20, -6, 1.5], [9, -1, 1.5], [17, 1, 1.2]]) dot(g, x, y, r, "rgba(214, 240, 255, 0.55)");
        dot(g, 18, 6, 4.4, SEA_INK);
        dot(g, 8.6, 12.4, 2.5, SEA_INK);
        dot(g, 8.6, 12.4, 1.6, "#ffd58a");
      });
      line(g, "M0 -18V8", withAlpha(SEA_INK, 0.35), 2);
    });
    c.globalCompositeOperation = "lighter";
    for (const side of [-1, 1]) bloom(c, side * 18, 6, 10, "#ffb347", 0.7 + roll * 0.2);
    c.globalCompositeOperation = "source-over";
    for (const side of [-1, 1]) dot(c, side * 18, 6, 2.6, "#ffcf7d");
    c.restore();
  },
  boss(c, core, flash, now) {
    // A kraken: a tall mantle over eight arms that hang, spread and curl on their own.
    const arms = Array.from({ length: 8 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2);
      const reach = [88, 72, 48, 20][row];
      const drop = [16, 42, 58, 62][row];
      const rise = [-16, 2, 6, 0][row];
      const root = [24, 20, 13, 5][row];
      const sway = Math.sin(now / 560 + i * 1.7);
      return Array.from({ length: 23 }, (_, k) => {
        const t = k / 22;
        const wave = Math.sin(t * 5.4 - now / 420 + i) * 5 * t;
        const curl = Math.max(0, t - 0.62) / 0.38;
        return {
          x: side * (root + (reach - root) * Math.sin(t * 1.5) - curl * curl * 17 + (row === 3 ? wave : 0)),
          y: 16 + drop * t + rise * Math.sin(t * Math.PI) + (row === 3 ? 0 : wave) - curl * 17 * Math.sin(curl * 2.4) + sway * 4 * t,
          w: 12.5 * (1 - t) ** 0.8 + 2.2,
        };
      });
    });
    for (const arm of arms) limb(c, arm, 0, 22, 3, SEA_INK);
    for (const arm of arms) {
      for (let k = 0; k < 22; k += 4) limb(c, arm, k, Math.min(22, k + 5), 0, flash ? "#ffffff" : mix("#8f3a6e", "#e07a8c", ((k + 2) / 22) * 0.7));
    }
    sprite(c, "deep-boss", 120, 134, flash, (g) => {
      both(g, () => form(g, shape("M16 -46C30 -52 44 -44 46 -30C38 -32 30 -26 26 -18Z"), "#7d2f62", 40, SEA_INK, 2));
      form(g, shape("M0 -62C14 -58 29 -42 30 -22C30.6 -10 27 -5 31 4C35 14 29 27 17 30C8 32 -8 32 -17 30C-29 27 -35 14 -31 4C-27 -5 -30.6 -10 -30 -22C-29 -42 -14 -58 0 -62Z"), "#97396f", 44, SEA_INK, 2.4);
      for (let i = 0; i < 26; i += 1) {
        const [a, d] = [rnd(i + 3) * TAU, Math.sqrt(rnd(i + 50))];
        dot(g, Math.cos(a) * d * 22, -28 + Math.sin(a) * d * 24, 1 + rnd(i) * 2.6, i % 2 ? "rgba(255, 190, 210, 0.28)" : "rgba(40, 6, 40, 0.3)");
      }
      line(g, "M0 -57Q2 -34 0 -12M-14 -44Q-11 -28 -12 -12M14 -44Q11 -28 12 -12", "rgba(40, 6, 40, 0.24)", 1.8);
      both(g, () => {
        form(g, circle(20, 7, 12.5, 10.5), "#7d2f62", 12, SEA_INK, 1.4);
        dot(g, 20, 7, 8.6, SEA_INK);
      });
    });
    c.globalCompositeOperation = "lighter";
    for (const side of [-1, 1]) bloom(c, side * 20, 7, 24, core, 0.7);
    bloom(c, 0, -30, 28, core, 0.26 + Math.sin(now / 200) * 0.1);
    c.globalCompositeOperation = "source-over";
    for (const side of [-1, 1]) {
      c.fillStyle = core;
      c.fill(circle(side * 20, 7, 7.6));
      c.fillStyle = "rgba(255, 255, 255, 0.55)";
      c.fill(circle(side * 20, 7, 4.6));
      // The flat, slotted pupil of an octopus.
      c.fillStyle = SEA_INK;
      c.fill(circle(side * 20 + Math.sin(now / 900) * 1.4, 7.4, 5.4, 1.9));
    }
  },
  shot(c, color, core, length) {
    const h = length * 0.62;
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, 0, 13, color, 0.85);
    c.globalCompositeOperation = "source-over";
    c.fillStyle = color;
    c.fill(circle(0, 0, 2.7, h));
    c.fillStyle = core;
    c.fill(circle(0, -h * 0.2, 1.3, h * 0.6));
    c.strokeStyle = withAlpha("#dffcff", 0.55);
    c.lineWidth = 0.7;
    c.stroke(circle(-2.4, h + 5, 1.6));
    c.stroke(circle(1.8, h + 9, 1.1));
  },
  enemyShot: (c, r, color) => fireball(c, r, color, SEA_INK),
  drone(c, now) {
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, 0, 15, "#b6ff5c", 0.5);
    c.globalCompositeOperation = "source-over";
    for (let i = 0; i < 4; i += 1) line(c, `M${-4.5 + i * 3} 3Q${-5 + i * 3 + Math.sin(now / 200 + i) * 3} 8 ${-4.5 + i * 3} 12`, "rgba(182, 255, 92, 0.7)", 1.2);
    sprite(c, "deep-drone", 20, 18, false, (g) => form(g, shape("M-7 3C-7 -9 7 -9 7 3Q3.5 5.4 0 3Q-3.5 5.4 -7 3Z"), "#a6e85a", 8, "#1e3a10", 1.2));
  },
  over(c, width, height, now, animate) {
    c.save();
    for (let i = 0; i < 4; i += 1) {
      const x = width * (0.14 + i * 0.25) + (animate ? Math.sin(now / 2600 + i * 2) * 26 : 0);
      // The strength is painted in, in steps: adding light up in every frame costs three times as much.
      const strength = Math.round((0.055 + 0.02 * (animate ? Math.sin(now / 1500 + i) : 0)) * 1.25 * 250) / 250;
      // In steps down the slope, so little of each picture is empty; the last fifth is too faint to see.
      const step = (height * 0.72) / 5;
      for (let n = 0; n < 4; n += 1) {
        c.save();
        c.translate(x + 4 + (n + 0.5) * 7.2, (n + 0.5) * step);
        painted(c, `deep-ray|${height}|${n}|${strength}`, 52 + n * 10.4, step, (g) => {
          g.translate(-4 - (n + 0.5) * 7.2, -(n + 0.5) * step);
          const ray = g.createLinearGradient(0, 0, 0, height * 0.72);
          ray.addColorStop(0, `rgba(130, 235, 235, ${strength})`);
          ray.addColorStop(1, "rgba(130, 235, 235, 0)");
          g.fillStyle = ray;
          g.fill(new Path2D(`M-12 0H20L82 ${height * 0.72}H-2Z`));
        });
        c.restore();
      }
    }
    c.restore();
    overlay(c, "deep-light", width, height, (g) => {
      const dark = g.createRadialGradient(width / 2, height * 0.56, height * 0.34, width / 2, height * 0.56, height * 0.78);
      dark.addColorStop(0, "rgba(0, 6, 12, 0)");
      dark.addColorStop(1, "rgba(0, 6, 12, 0.55)");
      g.fillStyle = dark;
      g.fillRect(0, 0, width, height);
    });
  },
};

// ---------------------------------------------------------------------------------------------
// Sky Ace: a biplane over islands in the last light
// ---------------------------------------------------------------------------------------------

const SKY_INK = "#1c1a2b";

/** A closed, slightly wobbly outline. */
function blob(x: number, y: number, r: number, seed: number, wobble = 0.24, flat = 1) {
  const p = new Path2D();
  const n = 36;
  for (let i = 0; i <= n; i += 1) {
    const a = ((i % n) / n) * TAU;
    const k = r * (1 + wobble * (Math.sin(a * 2 + seed) * 0.5 + Math.sin(a * 3 + seed * 2.3) * 0.32 + Math.sin(a * 7 + seed * 5) * 0.13));
    if (i) p.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k * flat);
    else p.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k * flat);
  }
  return p;
}

/** A cloud bank in three flat, painted layers: violet foot, warm body and a crown lit by the low sun. */
function cloud(g: Ctx, x: number, y: number, w: number, seed: number) {
  const lobes = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const swell = Math.sin(t * Math.PI);
    return { x: (t - 0.5) * w, y: (rnd(seed + i * 3) - 0.5) * w * 0.1, r: w * (0.045 + 0.13 * swell * (0.55 + rnd(seed + i * 5) * 0.45)) };
  });
  const layer = document.createElement("canvas");
  layer.width = w * 3;
  layer.height = w * 1.6;
  const l = layer.getContext("2d");
  if (!l) return;
  l.scale(2, 2);
  l.translate(w * 0.75, w * 0.4);
  for (const [grow, dx, dy, color] of [[1, 0, 0, "#9384a6"], [0.93, -0.02, -0.022, "#d9a9a0"], [0.76, -0.035, -0.05, "#f3cdb0"], [0.48, -0.05, -0.085, "#ffe9cd"]] as const) {
    l.shadowColor = color;
    l.shadowBlur = 5;
    for (const lobe of lobes) dot(l, lobe.x + dx * w, lobe.y + dy * w * (0.5 + lobe.r / (w * 0.18)), lobe.r * grow, color);
  }
  g.save();
  g.globalAlpha = 0.86;
  g.drawImage(layer, x - w * 0.75, y - w * 0.4, w * 1.5, w * 0.8);
  g.restore();
}

/** A turning propeller, seen edge on from above. */
function propeller(c: Ctx, x: number, y: number, r: number, now: number) {
  const k = Math.cos(now / 24);
  c.fillStyle = "rgba(255, 240, 214, 0.2)";
  c.fill(circle(x, y, r, 1.7));
  c.strokeStyle = "#4b2f22";
  c.lineWidth = 1.7;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x - r * k, y);
  c.lineTo(x + r * k, y);
  c.stroke();
}

const shadowOf = (c: Ctx, path: Path2D, dx = 13, dy = 20) => {
  c.save();
  c.translate(dx, dy);
  c.fillStyle = "rgba(8, 18, 40, 0.24)";
  c.fill(path);
  c.restore();
};
const PLANE_SHADOW = shape("M-23 -4H23V6H6L3 17H-3L-6 6H-23Z");

const sky: BlasterWorld = {
  back(c, width, height, scroll, accent, now, animate) {
    const sea = accent ? mix("#1f5c74", accent, 0.3) : "#1f5c74";
    tile(c, `sky-sea|${accent}`, width, height, scroll * 0.3, sea, (g) => {
      for (let i = 0; i < 8; i += 1) bloom(g, rnd(i + 2) * width, rnd(i + 12) * height, 100 + rnd(i) * 90, i % 2 ? mix(sea, "#0b2743", 0.8) : mix(sea, "#e08a6a", 0.42), 0.5);
      for (let i = 0; i < 260; i += 1) {
        const [x, y, l] = [rnd(i + 400) * width, rnd(i + 700) * height, 3 + rnd(i) * 7];
        line(g, `M${x} ${y}q${l / 2} -1.8 ${l} 0`, i % 4 ? "rgba(10, 34, 62, 0.22)" : "rgba(255, 214, 170, 0.26)", 0.9);
      }
      for (const [fx, fy, r, seed] of [[0.2, 0.2, 54, 3], [0.86, 0.46, 70, 8], [0.36, 0.78, 34, 5], [0.72, 0.93, 22, 12]]) {
        const [x, y] = [fx * width, fy * height];
        for (const [k, alpha] of [[1.6, 0.12], [1.38, 0.2], [1.2, 0.32]]) {
          g.fillStyle = `rgba(110, 214, 200, ${alpha})`;
          g.fill(blob(x, y, r * k, seed));
        }
        g.fillStyle = "rgba(255, 246, 226, 0.65)";
        g.fill(blob(x, y, r * 1.08, seed));
        g.fillStyle = "#d9b67e";
        g.fill(blob(x, y, r, seed));
        g.save();
        const land = blob(x, y - r * 0.02, r * 0.84, seed);
        g.fillStyle = "#54723f";
        g.fill(land);
        g.clip(land);
        // Wooded ridges, lit from the low sun on the left.
        for (let i = 0; i < r * 1.7; i += 1) {
          const [a, d] = [rnd(i + seed * 40) * TAU, Math.sqrt(rnd(i + seed * 90)) * r * 0.85];
          const [tx, ty, s] = [x + Math.cos(a) * d, y + Math.sin(a) * d, 2.4 + rnd(i) * 2.6];
          dot(g, tx + 1.3, ty + 1.6, s, "rgba(20, 34, 36, 0.4)");
          dot(g, tx, ty, s, ["#3f6038", "#5c7d42", "#48693b"][i % 3]);
          dot(g, tx - s * 0.32, ty - s * 0.35, s * 0.45, "rgba(247, 205, 130, 0.42)");
        }
        g.restore();
        if (r > 50) {
          const hill = blob(x + r * 0.1, y - r * 0.05, r * 0.36, seed + 4, 0.4);
          form(g, hill, "#8d7f71", 0.1, "rgba(28, 26, 43, 0.35)", 1);
          g.fillStyle = "rgba(255, 214, 158, 0.55)";
          g.fill(blob(x + r * 0.02, y - r * 0.12, r * 0.2, seed + 6, 0.5));
        }
      }
    });
    const drift = animate ? now / 260 : 0;
    tile(c, "sky-cloud-low", width, height, scroll * 0.52 + drift * 0.2, null, (g) => {
      for (const [x, y, w, s] of [[0.06, 0.12, 130, 1], [0.94, 0.34, 140, 5], [0.24, 0.57, 96, 9], [0.96, 0.8, 120, 14]]) {
        bloom(g, x * width + 24, y * height + 34, w * 0.55, "#0c2038", 0.3);
        cloud(g, x * width, y * height, w, s);
      }
    });
  },
  ship(c, h, flame, bank, now, animate) {
    c.scale(1 - Math.abs(bank) * 0.2, 1);
    shadowOf(c, PLANE_SHADOW);
    c.globalCompositeOperation = "lighter";
    for (const side of [-1, 1]) bloom(c, side * 4.4, -8, 9 + (animate ? Math.sin(now / 40) * 1.4 : 0), flame, 0.8);
    c.globalCompositeOperation = "source-over";
    const key = [h.wingEdge, h.wingMid, h.bodyLight, h.bodyEdge, h.stripe, h.glassTop].join("|");
    sprite(c, `sky-ship|${key}`, 58, 58, false, (g) => {
      const wood = mix(h.wingMid, h.wingEdge, 0.45);
      form(g, shape("M-21 3.5Q-23 6.5 -21 9.5H21Q23 6.5 21 3.5Z"), wood, 18, SKY_INK, 1.2);
      form(g, shape("M-9 15Q-11 18.5 -8 20.5H8Q11 18.5 9 15Z"), h.wingMid, 12, SKY_INK, 1.2);
      form(g, shape("M0 -21C4.4 -21 5.4 -17 5.4 -11C5.4 0 3 12 1.8 21H-1.8C-3 12 -5.4 0 -5.4 -11C-5.4 -17 -4.4 -21 0 -21Z"), mix(h.bodyLight, h.bodyEdge, 0.4), 15, SKY_INK, 1.4);
      form(g, shape("M-23 -8.5Q-26 -4 -23 0H23Q26 -4 23 -8.5Z"), h.wingMid, 20, SKY_INK, 1.4);
      for (let x = -20; x <= 20; x += 5) line(g, `M${x} -7.6V-0.8`, withAlpha(h.wingEdge, 0.4), 0.7);
      both(g, () => {
        g.fillStyle = h.stripe;
        g.fill(shape("M13 -8.3H16V-0.2H13Z"));
        dot(g, 19.8, -4.2, 2.5, h.bodyLight);
        dot(g, 19.8, -4.2, 1.2, h.stripe);
      });
      // Cockpit, pilot in a scarf.
      g.fillStyle = SKY_INK;
      g.fill(circle(0, 4.6, 3.5, 4.4));
      dot(g, 0, 5.2, 2.6, "#7a4a2c");
      line(g, "M-1.7 4.2H1.7", h.glassTop, 1.5);
      line(g, "M0.6 7.8Q2.2 11 1 14", "#ff6a55", 1.7);
      form(g, circle(0, -19, 3.1, 2.4), h.stripe, 4, SKY_INK, 0.9);
    });
    propeller(c, 0, -21.6, 9, animate ? now : 0);
  },
  rock(c, rock, flash, now) {
    // A floating islet: grass on top, raw rock underneath.
    const variant = Math.floor(rock.seed * 5);
    const seed = 2 + variant * 3.1;
    c.rotate(Math.sin(rock.angle) * 0.22);
    c.scale(rock.r / 28, rock.r / 28);
    shadowOf(c, circle(0, 0, 25), 16, 26);
    sprite(c, `sky-rock|${variant}|${rock.molten}`, 74, 74, flash, (g) => {
      const stone = rock.molten ? "#4b3134" : "#8b7a76";
      form(g, blob(0, 2.5, 26.5, seed, 0.2), stone, 26, SKY_INK, 1.8);
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * TAU + rnd(i + variant) * 0.3;
        line(g, `M${Math.cos(a) * 20} ${2.5 + Math.sin(a) * 20}L${Math.cos(a + 0.09) * 25} ${2.5 + Math.sin(a + 0.09) * 25}`, rock.molten ? "rgba(255, 140, 60, 0.75)" : "rgba(28, 26, 43, 0.34)", 1.3);
      }
      const top = blob(-1, -2, 20.5, seed, 0.24);
      form(g, top, rock.molten ? "#6b4038" : "#6d9150", 20, "rgba(28, 26, 43, 0.45)", 1);
      g.save();
      g.clip(top);
      if (rock.molten) {
        for (let i = 0; i < 5; i += 1) {
          const a = i * 1.3 + variant;
          line(g, `M0 -2Q${Math.cos(a) * 9} ${Math.sin(a) * 9 + 3} ${Math.cos(a + 0.4) * 21} ${Math.sin(a + 0.4) * 21}`, "#ff8a3a", 2.4);
          line(g, `M0 -2Q${Math.cos(a) * 9} ${Math.sin(a) * 9 + 3} ${Math.cos(a + 0.4) * 21} ${Math.sin(a + 0.4) * 21}`, "#ffe08a", 0.9);
        }
        dot(g, 0, -2, 6, "#3a2026");
        dot(g, 0, -2, 4.4, "#ff9a3c");
        dot(g, -0.5, -2.6, 2.4, "#fff0a8");
      } else {
        for (let i = 0; i < 9; i += 1) {
          const [a, d] = [rnd(i + variant * 17) * TAU, 5 + rnd(i + variant * 5) * 12];
          const [x, y, s] = [Math.cos(a) * d - 1, Math.sin(a) * d - 2, 2.6 + rnd(i) * 1.8];
          dot(g, x + 1.4, y + 1.8, s, "rgba(24, 38, 34, 0.45)");
          dot(g, x, y, s, i % 2 ? "#4c7040" : "#5d8446");
          dot(g, x - s * 0.3, y - s * 0.35, s * 0.42, "rgba(255, 222, 150, 0.55)");
        }
      }
      g.restore();
    });
    if (rock.molten) {
      c.globalCompositeOperation = "lighter";
      bloom(c, 0, -2, 34, "#ff6a1f", 0.36 + Math.sin(now / 200 + rock.seed * 9) * 0.1);
      c.globalCompositeOperation = "source-over";
    }
  },
  raider(c, flash, now) {
    shadowOf(c, shape("M-19 -5H19V5H4L3 -13H-3L-4 5H-19Z"));
    sprite(c, "sky-raider", 48, 44, flash, (g) => {
      form(g, shape("M-7 -14Q-9 -11 -7 -9H7Q9 -11 7 -14Z"), "#a8242f", 9, SKY_INK, 1.1);
      form(g, shape("M0 17C3.8 17 4.8 13 4.6 8C4.3 0 2.6 -8 1.4 -14H-1.4C-2.6 -8 -4.3 0 -4.6 8C-4.8 13 -3.8 17 0 17Z"), "#e04a44", 13, SKY_INK, 1.3);
      form(g, shape("M-18.5 0.5Q-21 4.5 -18.5 8.5H18.5Q21 4.5 18.5 0.5Z"), "#d8373b", 16, SKY_INK, 1.3);
      both(g, () => {
        dot(g, 13, 4.5, 2.9, "#fff1dc");
        line(g, "M11.5 3L14.5 6M14.5 3L11.5 6", SKY_INK, 1.1);
        for (const x of [4.5, 8.5]) line(g, `M${x} 1.4V7.6`, "rgba(70, 6, 20, 0.4)", 0.7);
      });
      dot(g, 0, -1.4, 2.6, SKY_INK);
      dot(g, 0, -1.6, 1.6, "#fff3c4");
    });
    propeller(c, 0, 17.6, 8, now);
  },
  diver(c, charging, flash, now) {
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, -13, charging ? 18 : 11, "#e0a8ff", charging ? 0.95 : 0.6);
    c.globalCompositeOperation = "source-over";
    shadowOf(c, shape("M0 18L11 -6L0 -12L-11 -6Z"));
    // A swept racer that folds its wings to dive.
    sprite(c, `sky-diver|${charging}`, 38, 46, flash, (g) => {
      const reach = charging ? 8.5 : 12.5;
      both(g, () => {
        form(g, shape(`M2.4 7L${reach} -6L${reach - 1.6} -10.5L2.4 -3Z`), "#8a55cf", 11, SKY_INK, 1.2);
        line(g, `M4 2L${reach - 1.4} -7`, "#f0dcff", 1.2);
      });
      form(g, shape("M0 20C3 14 4.2 6 3.4 -3L2.4 -14H-2.4L-3.4 -3C-4.2 6 -3 14 0 20Z"), "#b58af0", 11, SKY_INK, 1.3);
      form(g, shape("M0 -15L1.4 -5H-1.4Z"), "#ffd75e", 5, SKY_INK, 0.7);
      g.fillStyle = SKY_INK;
      g.fill(circle(0, 3, 2.3, 3.8));
      g.fillStyle = "#ffffff";
      g.fill(circle(-0.4, 4, 1.2, 2));
    });
    if (charging) propeller(c, 0, 20, 5, now);
  },
  gunship(c, flash, now) {
    shadowOf(c, shape("M-34 -5H34V7H6L4 -20H-4L-6 7H-34Z"), 16, 26);
    sprite(c, "sky-gunship", 84, 64, flash, (g) => {
      form(g, shape("M-13 -23Q-15 -19 -13 -16H13Q15 -19 13 -23Z"), "#5a6484", 14, SKY_INK, 1.3);
      form(g, shape("M-5.6 -21H5.6C6.6 -8 7.6 6 6.6 16C5.8 23 3 25.5 0 25.5C-3 25.5 -5.8 23 -6.6 16C-7.6 6 -6.6 -8 -5.6 -21Z"), "#8590b2", 22, SKY_INK, 1.6);
      form(g, shape("M-35 -5Q-38 0 -34 6L-8 10H8L34 6Q38 0 35 -5L8 -8H-8Z"), "#77829f", 30, SKY_INK, 1.6);
      both(g, () => {
        for (const x of [14, 26]) form(g, shape(`M${x - 2.8} -6H${x + 2.8}V10Q${x} 13 ${x - 2.8} 10Z`), "#525b78", 14, SKY_INK, 1.1);
        g.fillStyle = "#ffb347";
        g.fill(shape("M30 -4.4H33V5.6L30 6Z"));
        for (const x of [9.5, 20]) line(g, `M${x} -6.6V8.4`, "rgba(28, 26, 43, 0.35)", 0.8);
      });
      form(g, circle(0, 18, 3.8, 4.6), "#ffcf86", 5, SKY_INK, 1.1);
      line(g, "M-3.4 18H3.4M0 13.6V22.4", SKY_INK, 0.7);
      dot(g, 0, -4, 3.4, "#3a4159");
      line(g, "M-1.2 -4V2.4M1.2 -4V2.4", SKY_INK, 1.1);
    });
    for (const x of [-26, -14, 14, 26]) propeller(c, x, 12.6, 6.4, now + x * 9);
  },
  boss(c, core, flash, now) {
    // An airship, broadside, with its gondola below.
    shadowOf(c, circle(0, -4, 84, 32), 26, 44);
    for (const side of [-1, 1]) propeller(c, side * 60, 33, 9, now + side * 13);
    sprite(c, "sky-boss", 190, 116, flash, (g) => {
      both(g, () => {
        line(g, "M46 20L58 31", SKY_INK, 3);
        form(g, shape("M53 25H66V33H53Z"), "#4b5270", 50, SKY_INK, 1.3);
      });
      form(g, shape("M66 -34L90 -42V-22L74 -14ZM66 6L90 14V-2L74 -8Z"), "#b8423f", 60, SKY_INK, 1.8);
      form(g, shape("M-87 -10C-80 -34 -42 -46 0 -46C42 -46 72 -34 84 -10C72 14 42 26 0 26C-42 26 -80 14 -87 -10Z"), "#d9c3a0", 62, SKY_INK, 2.4);
      g.save();
      g.clip(shape("M-87 -10C-80 -34 -42 -46 0 -46C42 -46 72 -34 84 -10C72 14 42 26 0 26C-42 26 -80 14 -87 -10Z"));
      for (const [k, w] of [[0.34, 1.2], [0.7, 1.2]]) {
        g.strokeStyle = "rgba(60, 34, 40, 0.32)";
        g.lineWidth = w;
        g.stroke(circle(-2, -10, 86, 36 * k));
      }
      for (let x = -70; x <= 72; x += 20) line(g, `M${x} -46Q${x * 1.05} -10 ${x} 26`, "rgba(60, 34, 40, 0.26)", 1);
      g.fillStyle = "rgba(184, 66, 63, 0.94)";
      g.fill(shape("M-90 -17H90V-3H-90Z"));
      line(g, "M-90 -17H90M-90 -3H90", "rgba(255, 226, 170, 0.75)", 1.2);
      const under = g.createLinearGradient(0, -10, 0, 28);
      under.addColorStop(0, "rgba(28, 20, 50, 0)");
      under.addColorStop(1, "rgba(28, 20, 50, 0.5)");
      g.fillStyle = under;
      g.fillRect(-90, -10, 180, 40);
      g.restore();
      line(g, "M-24 24L-20 34M24 24L20 34", SKY_INK, 2);
      form(g, shape("M-34 31H34L27 45Q0 52 -27 45Z"), "#6b4334", 34, SKY_INK, 2);
      for (let x = -22; x <= 22; x += 8.8) {
        g.fillStyle = SKY_INK;
        g.fillRect(x - 3.2, 34, 6.4, 6);
        g.fillStyle = "#ffd98c";
        g.fillRect(x - 2.4, 34.8, 4.8, 4.4);
      }
      dot(g, 0, -10, 15.5, SKY_INK);
      dot(g, 0, -10, 13.5, "#fff0d4");
    });
    const pulse = 1 + Math.sin(now / 160) * 0.1;
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, -10, 40 * pulse, core, 0.55);
    c.globalCompositeOperation = "source-over";
    dot(c, 0, -10, 10.5, core);
    c.save();
    c.translate(0, -10);
    c.rotate(now / 2600);
    c.fillStyle = "#ffffff";
    c.beginPath();
    for (let i = 0; i < 10; i += 1) c.lineTo(Math.cos((i / 10) * TAU) * (i % 2 ? 3.2 : 8), Math.sin((i / 10) * TAU) * (i % 2 ? 3.2 : 8));
    c.fill();
    c.restore();
  },
  shot(c, color, core, length) {
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, 0, 11, color, 0.7);
    c.globalCompositeOperation = "source-over";
    const h = length * 0.62;
    c.lineCap = "round";
    for (const [w, tint] of [[5.4, "rgba(28, 26, 43, 0.75)"], [3.4, color], [1.5, core]] as const) {
      c.strokeStyle = tint;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(0, -h);
      c.lineTo(0, h * 0.7);
      c.stroke();
    }
  },
  enemyShot: (c, r, color) => fireball(c, r, color, SKY_INK),
  drone(c, now) {
    sprite(c, "sky-drone", 24, 22, false, (g) => {
      form(g, shape("M-10 -2.6Q-11.4 0 -10 2.6H10Q11.4 0 10 -2.6Z"), "#a6e85a", 9, "#1e3a10", 1.1);
      form(g, shape("M0 -8Q2.6 -7 2 0L0.9 8H-0.9L-2 0Q-2.6 -7 0 -8Z"), "#e4ffc2", 8, "#1e3a10", 1.1);
    });
    propeller(c, 0, -8.4, 4.6, now);
  },
  over(c, width, height) {
    // The low sun from the left, dusk on the right.
    overlay(c, "sky-light", width, height, (g) => {
      const sun = g.createLinearGradient(0, height * 0.2, width, height * 0.75);
      sun.addColorStop(0, "rgba(255, 176, 96, 0.2)");
      sun.addColorStop(0.5, "rgba(255, 150, 110, 0.03)");
      sun.addColorStop(1, "rgba(30, 14, 70, 0.32)");
      g.fillStyle = sun;
      g.fillRect(0, 0, width, height);
    });
  },
};

// ---------------------------------------------------------------------------------------------
// Star Atlas: an engraved chart of the heavens whose figures have come loose
// ---------------------------------------------------------------------------------------------

const GOLD = "#ecc678";
const PAPER = "#0d1734";

/** An engraved figure: dark ground, a hatched shadow side and a gold outline. */
function engrave(g: Ctx, path: Path2D, ground: string, ink: string, size: number, width = 1.3) {
  g.save();
  g.fillStyle = ground;
  g.fill(path);
  g.clip(path);
  g.lineCap = "butt";
  // Hatching gets denser toward the lower right, as on a copper plate.
  for (let i = -size * 2; i < size * 2; i += 2.1) {
    const t = Math.max(0, Math.min(1, (i + size * 0.55) / (size * 1.8)));
    if (!t) continue;
    g.strokeStyle = withAlpha(ink, 0.14 + t * 0.5);
    g.lineWidth = 0.35 + t * 0.55;
    g.beginPath();
    g.moveTo(i - size, size);
    g.lineTo(i + size, -size);
    g.stroke();
  }
  g.restore();
  g.strokeStyle = PAPER;
  g.lineWidth = width + 2.2;
  g.lineJoin = "round";
  g.globalCompositeOperation = "destination-over";
  g.stroke(path);
  g.globalCompositeOperation = "source-over";
  g.strokeStyle = ink;
  g.lineWidth = width;
  g.stroke(path);
}

/** A chart star with `points` long rays. */
function star(g: Ctx, x: number, y: number, r: number, points: number, color: string, turn = 0) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const a = (i / (points * 2)) * TAU - Math.PI / 2 + turn;
    const k = i % 2 ? r * 0.3 : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.fill();
}

const atlas: BlasterWorld = {
  back(c, width, height, scroll, accent, now, animate) {
    const ground = accent ? mix("#0d1734", accent, 0.24) : "#0d1734";
    tile(c, `atlas-chart|${accent}`, width, height, scroll * 0.12, ground, (g) => {
      for (let i = 0; i < 12; i += 1) bloom(g, rnd(i + 1) * width, rnd(i + 31) * height, 70 + rnd(i + 5) * 120, i % 2 ? mix(ground, "#4a6ab8", 0.4) : mix(ground, "#02040c", 0.7), 0.4);
      const [cx, cy] = [width * 0.5, height * 0.5];
      // The great circles of the chart, with a graduated ring.
      for (const [r, w, alpha] of [[70, 0.8, 0.2], [136, 0.8, 0.2], [200, 1, 0.24], [208, 0.6, 0.24], [282, 0.8, 0.14]]) {
        g.strokeStyle = withAlpha(GOLD, alpha);
        g.lineWidth = w;
        g.stroke(circle(cx, cy, r));
      }
      for (let i = 0; i < 180; i += 1) {
        const a = (i / 180) * TAU;
        const l = i % 15 ? 204 : 214;
        line(g, `M${cx + Math.cos(a) * 200} ${cy + Math.sin(a) * 200}L${cx + Math.cos(a) * l} ${cy + Math.sin(a) * l}`, withAlpha(GOLD, 0.24), 0.7);
      }
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU;
        line(g, `M${cx + Math.cos(a) * 24} ${cy + Math.sin(a) * 24}L${cx + Math.cos(a) * 282} ${cy + Math.sin(a) * 282}`, withAlpha(GOLD, 0.1), 0.7);
      }
      g.strokeStyle = withAlpha("#8fb4ff", 0.2);
      g.lineWidth = 0.9;
      g.setLineDash([5, 4]);
      g.stroke(circle(cx - 46, cy + 22, 172));
      g.setLineDash([]);
      star(g, cx, cy, 22, 8, withAlpha(GOLD, 0.16));
      // Constellations.
      const figures = [
        [[0.1, 0.1], [0.19, 0.06], [0.27, 0.12], [0.24, 0.2], [0.14, 0.21], [0.1, 0.1]],
        [[0.7, 0.07], [0.78, 0.14], [0.76, 0.22], [0.86, 0.25], [0.93, 0.19]],
        [[0.08, 0.62], [0.17, 0.68], [0.15, 0.78], [0.26, 0.83], [0.32, 0.92]],
        [[0.72, 0.7], [0.81, 0.66], [0.9, 0.72], [0.86, 0.82], [0.75, 0.84], [0.72, 0.7]],
      ];
      for (const figure of figures) {
        const points = figure.map(([x, y]) => [x * width, y * height]);
        line(g, `M${points.map((p) => p.join(" ")).join("L")}`, withAlpha(GOLD, 0.34), 0.8);
        points.forEach(([x, y], i) => {
          dot(g, x, y, 5, ground);
          star(g, x, y, i % 2 ? 4 : 5.5, i % 2 ? 5 : 6, withAlpha(GOLD, 0.66));
        });
      }
      // The grain of the vellum.
      for (let i = 0; i < 900; i += 1) {
        g.fillStyle = i % 2 ? "rgba(255, 240, 210, 0.05)" : "rgba(0, 0, 0, 0.12)";
        g.fillRect(rnd(i + 1000) * width, rnd(i + 3000) * height, 1.1, 0.7);
      }
    });
    for (let i = 0; i < 38; i += 1) {
      const z = 0.3 + rnd(i + 61) * 0.7;
      const y = (rnd(i + 5) * height + scroll * z * 0.6) % height;
      const twinkle = animate ? 0.7 + 0.3 * Math.sin(now / 500 + i * 2.1) : 1;
      star(c, rnd(i + 91) * width, y, 1.4 + z * 2.4, i % 5 ? 4 : 6, `rgba(255, 238, 200, ${(0.16 + z * 0.4) * twinkle})`);
    }
  },
  ship(c, h, flame, bank, now, animate) {
    // A caravel from above, sails full, leaving a comet's tail.
    const flicker = animate ? 1 + Math.sin(now / 50) * 0.12 : 1;
    c.globalCompositeOperation = "lighter";
    const tail = c.createLinearGradient(0, 14, 0, 46);
    tail.addColorStop(0, withAlpha(flame, 0.75));
    tail.addColorStop(1, withAlpha(flame, 0));
    c.fillStyle = tail;
    for (const x of [-4, 0, 4]) {
      c.beginPath();
      c.moveTo(x - 1.6, 15);
      c.lineTo(x * 2.4, 15 + (x ? 22 : 32) * flicker);
      c.lineTo(x + 1.6, 15);
      c.fill();
    }
    bloom(c, 0, 0, 34, h.outline, 0.24);
    c.globalCompositeOperation = "source-over";
    c.scale(1 - Math.abs(bank) * 0.16, 1);
    const key = [h.wingEdge, h.wingMid, h.bodyLight, h.bodyEdge, h.stripe, h.outline].join("|");
    sprite(c, `atlas-ship|${key}`, 60, 60, false, (g) => {
      const ink = mix(GOLD, "#ffffff", 0.3);
      form(g, shape("M0 -25C7 -15 9 -4 8 8L6 18H-6L-8 8C-9 -4 -7 -15 0 -25Z"), mix(h.wingEdge, "#7a5230", 0.45), 18, ink, 1.4);
      line(g, "M-2.8 -14V16M2.8 -14V16M-5.8 -6V15M5.8 -6V15", withAlpha(ink, 0.32), 0.7);
      line(g, "M0 -25V-32M-6 18H6", ink, 1.4);
      for (const [y, w, color] of [[7.5, 23, h.wingMid], [-7, 17.5, h.bodyLight]] as const) {
        const sail = shape(`M${-w} ${y + 3.6}Q${-w * 0.5} ${y - 7} 0 ${y - 7}Q${w * 0.5} ${y - 7} ${w} ${y + 3.6}Q${w * 0.5} ${y + 0.4} 0 ${y + 0.4}Q${-w * 0.5} ${y + 0.4} ${-w} ${y + 3.6}Z`);
        form(g, sail, color, 20, ink, 1.3);
        for (const k of [-0.66, -0.33, 0.33, 0.66]) line(g, `M${w * k} ${y - 4.6 + Math.abs(k) * 3}Q${w * k * 1.05} ${y - 1} ${w * k} ${y + 1 + Math.abs(k)}`, withAlpha(h.wingEdge, 0.45), 0.8);
      }
      star(g, 0, 4, 4, 8, h.stripe);
      dot(g, 0, 15, 1.8, h.glassTop);
    });
  },
  rock(c, rock, flash, now) {
    c.rotate(rock.angle * 0.35);
    c.scale(rock.r / 28, rock.r / 28);
    const variant = Math.floor(rock.seed * 5);
    sprite(c, `atlas-moon|${variant}|${rock.molten}`, 66, 66, flash, (g) => {
      const ink = rock.molten ? "#ffa25c" : "#d7d3ee";
      const ground = rock.molten ? "#4a1c22" : "#313a66";
      const body = blob(0, 0, 27, 1 + variant * 2.7, 0.1);
      engrave(g, body, ground, ink, 27, 1.7);
      g.save();
      g.clip(body);
      for (let i = 0; i < 6; i += 1) {
        const [a, d, r] = [rnd(i + variant * 11) * TAU, 4 + rnd(i + variant * 3) * 17, 2.6 + rnd(i + variant) * 4.4];
        const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
        dot(g, x, y, r, mix(ground, "#000000", 0.35));
        g.strokeStyle = ink;
        g.lineWidth = 1;
        g.stroke(circle(x, y, r));
        for (let k = 0; k < 10; k += 1) {
          const b = (k / 10) * TAU;
          line(g, `M${x + Math.cos(b) * (r + 1.2)} ${y + Math.sin(b) * (r + 1.2)}L${x + Math.cos(b) * (r + 3)} ${y + Math.sin(b) * (r + 3)}`, withAlpha(ink, 0.6), 0.6);
        }
      }
      g.restore();
    });
    if (rock.molten) {
      c.globalCompositeOperation = "lighter";
      bloom(c, 0, 0, 38, "#ff6a1f", 0.34 + Math.sin(now / 200 + rock.seed * 9) * 0.1);
      c.globalCompositeOperation = "source-over";
    }
  },
  raider(c, flash, now) {
    // Corvus, the raven.
    const flap = 1 - Math.abs(Math.sin(now / 170)) * 0.24;
    c.save();
    c.scale(flap, 1);
    sprite(c, "atlas-raider-wing", 48, 40, flash, (g) =>
      both(g, () => {
        engrave(g, shape("M2 -3C8 -13 16 -14 20 -9L17.4 -8L19 -4.6L15.6 -4.6L16.4 -0.6L12.6 -1.6L12.4 2.4L8.8 1L3 6Z"), "#5a1a2c", "#ff8f7a", 18, 1.2);
        line(g, "M5 -4Q11 -9 17.4 -8M5 -1Q10 -5 15.6 -4.6", withAlpha("#ffb8a0", 0.7), 0.8);
      }),
    );
    c.restore();
    sprite(c, "atlas-raider", 24, 44, flash, (g) => {
      engrave(g, shape("M0 -7C4 -4 4.4 3 3.4 8C4 10 3 12.6 1.4 13L0 18.4L-1.4 13C-3 12.6 -4 10 -3.4 8C-4.4 3 -4 -4 0 -7ZM-4 -15L0 -6L4 -15L0 -13Z"), "#7a2236", "#ffa08a", 12, 1.3);
      both(g, () => dot(g, 1.6, 10, 1, "#fff3c4"));
    });
  },
  diver(c, charging, flash, now) {
    // Scorpius: the sting curls while it aims.
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, 0, 22, "#c77dff", charging ? 0.75 : 0.36);
    c.globalCompositeOperation = "source-over";
    const curl = charging ? Math.sin(now / 60) * 1.6 : Math.sin(now / 300) * 2.4;
    for (let i = 0; i < 5; i += 1) {
      const [x, y] = [curl * i * 0.5, -5 - i * 3];
      dot(c, x, y, 3.3 - i * 0.35, PAPER);
      dot(c, x, y, 2.5 - i * 0.3, flash ? "#ffffff" : "#c79bff");
    }
    sprite(c, "atlas-diver", 34, 42, flash, (g) => {
      both(g, () => {
        for (const [y, r] of [[-3, 10], [1, 11], [5, 9.5]]) line(g, `M3 ${y}L${r * 0.7} ${y - 2.5}L${r} ${y + 1.5}`, "#c79bff", 1.1);
        engrave(g, shape("M2.4 8C7 8 10 11 8.6 15.4L5 19L5.8 14.6L2.8 17.4C2 14 4 12.4 2 10Z"), "#3d2268", "#dcbcff", 9, 1.1);
      });
      engrave(g, shape("M0 -7C5 -6 5.4 4 3.6 9Q0 12 -3.6 9C-5.4 4 -5 -6 0 -7Z"), "#472878", "#e0c4ff", 9, 1.3);
      line(g, "M-3.8 -2.4Q0 -0.6 3.8 -2.4M-4.2 1.4Q0 3.4 4.2 1.4M-3.8 5.2Q0 7 3.8 5.2", "#e0c4ff", 0.9);
      star(g, 0, 2, 2.6, 4, "#ffffff");
    });
  },
  gunship(c, flash, now) {
    // Cancer, the crab.
    const snap = Math.sin(now / 260) * 0.12;
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      c.translate(22, 6);
      c.rotate(snap);
      sprite(c, "atlas-claw", 34, 36, flash, (g) => {
        engrave(g, shape("M-6 -6C2 -12 13 -8 13 2C13 9 8 14 4 14C6 9 6 5 3 3C3 8 0 12 -4 12C-6 6 -8 0 -6 -6Z"), "#5a3d1c", "#ffcf7d", 14, 1.4);
      });
      c.restore();
    }
    sprite(c, "atlas-gunship", 78, 56, flash, (g) => {
      both(g, () => {
        for (const [y, l] of [[-11, 30], [-4, 34]]) line(g, `M14 ${y + 3}L${l * 0.8} ${y - 6}L${l} ${y + 1}`, "#ffcf7d", 2);
      });
      engrave(g, shape("M0 -20C14 -20 22 -12 21 -2C20 8 12 15 0 15C-12 15 -20 8 -21 -2C-22 -12 -14 -20 0 -20Z"), "#4c3a34", "#ffcf7d", 22, 1.7);
      both(g, () => {
        g.strokeStyle = "#ffcf7d";
        g.lineWidth = 1;
        g.stroke(circle(9, -6, 5));
        dot(g, 5, 13.4, 2.4, PAPER);
        dot(g, 5, 13.4, 1.6, "#ffffff");
      });
      star(g, 0, -3, 8.5, 8, "#ffcf7d");
      dot(g, 0, -3, 2, "#4c3a34");
    });
  },
  boss(c, core, flash, now) {
    // The Sun itself, wearing its engraved face.
    const breathe = 1 + Math.sin(now / 400) * 0.03;
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, 0, 104 * breathe, core, 0.5);
    c.globalCompositeOperation = "source-over";
    c.save();
    c.rotate(now / 7000);
    sprite(c, "atlas-boss-rays", 176, 176, flash, (g) => {
      for (let i = 0; i < 24; i += 1) {
        g.save();
        g.rotate((i / 24) * TAU);
        if (i % 2) engrave(g, shape("M-5.4 -40L0 -68L5.4 -40Z"), "#7a5220", GOLD, 60, 1.1);
        else engrave(g, shape("M-6 -40C-9 -52 3 -58 -2 -72C-1 -78 0 -82 1 -84C8 -70 -1 -60 6 -40Z"), "#96622a", mix(GOLD, "#ffffff", 0.2), 70, 1.2);
        g.restore();
      }
    });
    c.restore();
    sprite(c, "atlas-boss", 110, 110, flash, (g) => {
      engrave(g, circle(0, 0, 46), "#8a5a24", "#ffe2a0", 46, 2.4);
      g.strokeStyle = "#ffe2a0";
      g.lineWidth = 1;
      g.stroke(circle(0, 0, 41.5));
      form(g, circle(0, 0, 38), "#d09a4c", 36, "#5c3513", 1.4);
      const ink = "#4a2810";
      both(g, () => {
        // Brow, eye socket, cheek, and hatching down the side of the face.
        line(g, "M4 -13C10 -21 22 -21 29 -12", ink, 2.6);
        g.fillStyle = ink;
        g.fill(shape("M7 -6C12 -13 23 -13 28 -5C23 2 12 2 7 -6Z"));
        line(g, "M9 3Q18 7 27 2M14 13Q22 12 27 6", withAlpha(ink, 0.7), 1.1);
        for (let i = 0; i < 9; i += 1) line(g, `M${31 - i * 1.4} ${4 + i * 3.2}l5 -4`, withAlpha(ink, 0.5), 0.8);
      });
      line(g, "M-2.4 -10C-3 0 -6 6 -5.4 9Q0 13 5.4 9C6 6 3 0 2.4 -10", ink, 1.5);
      g.fillStyle = "#6a2c14";
      g.fill(shape("M-13 19Q-6 15.4 0 18Q6 15.4 13 19Q6 26 0 26Q-6 26 -13 19Z"));
      line(g, "M-15 18.6Q0 22 15 18.6M-6 31Q0 33 6 31", ink, 1.4);
      star(g, 0, -27, 7, 8, "#fff0c4");
    });
    c.globalCompositeOperation = "lighter";
    for (const side of [-1, 1]) bloom(c, side * 17.5, -5.4, 18, core, 0.8);
    c.globalCompositeOperation = "source-over";
    for (const side of [-1, 1]) {
      c.fillStyle = core;
      c.fill(circle(side * 17.5, -5.4, 6.4, 4.4));
      dot(c, side * 17.5 + Math.sin(now / 800) * 1.6, -5.2, 2.3, "#ffffff");
    }
  },
  shot(c, color, core, length) {
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, 0, 12, color, 0.8);
    c.globalCompositeOperation = "source-over";
    line(c, `M0 0V${length * 0.95}`, withAlpha(color, 0.7), 1.6);
    c.save();
    c.scale(0.62, 1);
    star(c, 0, 0, length * 0.62 + 1, 4, color);
    star(c, 0, 0, length * 0.36, 4, core);
    c.restore();
  },
  enemyShot(c, r, color, now) {
    c.save();
    c.rotate(now / 260);
    star(c, 0, 0, r * 1.75, 8, withAlpha(color, 0.9));
    c.restore();
    fireball(c, r, color, PAPER);
  },
  drone(c, now) {
    c.globalCompositeOperation = "lighter";
    bloom(c, 0, 0, 15, "#b6ff5c", 0.5);
    c.globalCompositeOperation = "source-over";
    star(c, 0, 0, 10, 6, "#1e3a10", now / 900);
    star(c, 0, 0, 8.4, 6, "#b6ff5c", now / 900);
    dot(c, 0, 0, 2, "#ffffff");
  },
  over(c, width, height) {
    overlay(c, "atlas-light", width, height, (g) => {
      const edge = g.createRadialGradient(width / 2, height / 2, height * 0.36, width / 2, height / 2, height * 0.78);
      edge.addColorStop(0, "rgba(3, 5, 16, 0)");
      edge.addColorStop(1, "rgba(3, 5, 16, 0.5)");
      g.fillStyle = edge;
      g.fillRect(0, 0, width, height);
    });
  },
};

export const BLASTER_WORLDS = { deep, sky, atlas } satisfies Record<string, BlasterWorld>;
export type BlasterWorldId = keyof typeof BLASTER_WORLDS;
