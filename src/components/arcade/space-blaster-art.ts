import { mix } from "./engine";
import { TAU, sprite, type Ctx } from "./space-blaster-kit";
import { DIVER, DRONE, GUNSHIP, MISSILE, RAIDER, ROCK_KINDS, bossParts, oval, rockParts, shipParts, type Part, type Point, type SectorLook } from "./space-blaster-shapes";
import type { BlasterWorld, WorldHull, WorldParticle } from "./space-blaster-worlds";

/**
 * Art styles that really redraw Space Blaster: each technique says how it draws a body, a laser, a flame or a spark, and
 * this turns it into the full set the game needs. The shapes and colors come from whatever is equipped.
 */

export type WeaponLook = { core: string; width: number; length: number; shape?: "crescent" | "star" | "orb" };
export type Technique = {
  name: string;
  /** Draws a finished body from its parts around the origin. `take` 0 or 1 is the same drawing made twice, for a living line. */
  body: (g: Ctx, parts: Part[], k: number, take: number) => void;
  /** Room a body needs around its shapes, for shadows and glows. */
  pad: number;
  /** Redrawn a few times a second, like a hand-drawn film. */
  boils?: boolean;
  back: (c: Ctx, sector: SectorLook, width: number, height: number, scroll: number, speed: number, now: number, animate: boolean) => void;
  /** One engine flame, its root at the origin, pointing down. `frame` counts 0 to 2. */
  flame: (g: Ctx, color: string, frame: number, k: number) => void;
  /** A laser of the given outline around the origin. */
  shot: (g: Ctx, shape: Point[], color: string, core: string, k: number) => void;
  enemyShot: (g: Ctx, r: number, color: string, k: number) => void;
  particle: (c: Ctx, p: WorldParticle, back: boolean) => void;
  pickup: (g: Ctx, color: string, sign: Point[][], k: number, repair: boolean) => void;
  shield: (g: Ctx, k: number, take: number) => void;
  aim: { color: string; width: number; dash: number[] };
  /** Colored light around engines, cores and molten rocks, for styles that have any. */
  halo?: (c: Ctx, x: number, y: number, r: number, color: string, alpha: number) => void;
  over?: (c: Ctx, width: number, height: number) => void;
  begin?: (c: Ctx) => Ctx;
  /** Turned rocks are drawn afresh in this many positions, so the light stays where it is. */
  turns: number;
  ink?: string;
};

/** The outline of a laser: a bolt as wide and long as the equipped weapon, or its special shape. */
export function boltShape(w: { width: number; length: number; shape?: WeaponLook["shape"] }, turn = 0): Point[] {
  if (w.shape === "crescent") {
    const arc = (cy: number, r: number, from: number, to: number) => Array.from({ length: 11 }, (_, i): Point => [Math.cos(from + ((to - from) * i) / 10) * r, cy + Math.sin(from + ((to - from) * i) / 10) * r]);
    return [...arc(4, 8, Math.PI * 1.1, Math.PI * 1.9), ...arc(8.6, 8, Math.PI * 1.78, Math.PI * 1.22)];
  }
  if (w.shape === "star") return Array.from({ length: 8 }, (_, k): Point => [Math.cos(turn + (k * Math.PI) / 4) * (k % 2 ? 2.6 : 6.6), Math.sin(turn + (k * Math.PI) / 4) * (k % 2 ? 2.6 : 6.6)]);
  if (w.shape === "orb") return oval(0, 0, 4.4, 4.4, 18);
  const [x, top, end] = [w.width / 2 + 0.55, -w.length * 0.6, w.length * 0.4];
  return [[-x, top + x], [0, top - x * 0.8], [x, top + x], [x, end - x], [0, end + x * 0.6], [-x, end - x]];
}

/** One square of `size` whole pixels of the canvas, for styles with pixels of their own. */
export function dot(c: Ctx, x: number, y: number, size: number) {
  const m = c.getTransform();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillRect(Math.round(m.a * x + m.e - size / 2), Math.round(m.d * y + m.f - size / 2), size, size);
  c.setTransform(m);
}

const CROSS: Point[][] = [[[-1.8, -5.6], [1.8, -5.6], [1.8, -1.8], [5.6, -1.8], [5.6, 1.8], [1.8, 1.8], [1.8, 5.6], [-1.8, 5.6], [-1.8, 1.8], [-5.6, 1.8], [-5.6, -1.8], [-1.8, -1.8]]];
const CHARGE: Point[][] = [[[1.8, -6.4], [-4.2, 0.9], [-0.7, 0.9], [-1.8, 6.4], [4.2, -1.2], [0.7, -1.2]]];

export function artWorld(t: Technique, weapon: WeaponLook, sector: SectorLook, sectorName: string): BlasterWorld {
  let moving = true;
  let last = { scroll: 0, now: 0, speed: 0 };
  const take = (now: number, off = 0) => (t.boils && moving ? Math.abs(Math.floor(now / 190 + off) % 2) : 0);
  /** A body as a picture of its own; hit, it turns white but keeps its outline. */
  const body = (c: Ctx, key: string, w: number, h: number, flash: boolean, frame: number, parts: () => Part[]) =>
    sprite(c, `${t.name}|${key}|${frame}${flash ? "!" : ""}`, w + t.pad * 2, h + t.pad * 2, (g, k) => {
      const white = (p: Part): Part => ({ ...p, color: p.kind === "seam" || p.kind === "mark" ? "#e4e4ee" : "#ffffff", shade: "#c6c6d6", light: "#ffffff" });
      t.body(g, flash ? parts().map(white) : parts(), k, frame);
    });
  const seedOf = (c: Ctx) => Math.floor(c.getTransform().e / 40);

  return {
    ink: t.ink,
    begin: t.begin,
    back(c, width, height, scroll, _accent, now, animate) {
      moving = animate;
      // How fast space rushes by, for streaks at the start of a wave.
      const dt = now - last.now;
      if (dt > 4) last = { scroll, now, speed: dt < 200 && animate ? last.speed * 0.8 + ((scroll - last.scroll) / dt) * 200 : 0 };
      t.back(c, sector, width, height, scroll, Math.max(0, last.speed - 60), now, animate);
    },
    ship(c, h: WorldHull, flame, bank, now, animate) {
      const frame = animate ? Math.floor(now / 55) % 3 : 0;
      t.halo?.(c, 0, 20, 30, flame, 0.5);
      for (const side of [-1, 1]) {
        c.save();
        c.translate(side * 6, 16);
        sprite(c, `${t.name}|flame|${flame}|${frame}`, 14 + t.pad * 2, 52 + t.pad * 2, (g, k) => t.flame(g, flame, frame, k));
        c.restore();
      }
      const lean = Math.round(Math.abs(bank) * 3);
      const key = [h.wingEdge, h.wingMid, h.bodyLight, h.stripe, h.glassTop, h.decal].join();
      body(c, `ship|${key}|${lean}`, 48, 52, false, take(now), () => shipParts(h, lean / 3));
    },
    rock(c, rock, flash, now) {
      const kind = Math.floor(rock.seed * 0.999 * ROCK_KINDS);
      // The white of a hit is too short to show where the light falls, so a few pictures do.
      const turns = flash && !t.begin ? 3 : t.turns;
      const step = TAU / turns;
      const at = ((Math.round(rock.angle / step) % turns) + turns) % turns;
      if (rock.molten) t.halo?.(c, 0, 0, rock.r * 1.5, "#ff6a1f", 0.4 + Math.sin(now / 200 + rock.seed * 9) * 0.1);
      c.save();
      // The little that is missing is turned for real; styles with pixels of their own stay upright.
      if (!t.begin) c.rotate(rock.angle - Math.round(rock.angle / step) * step);
      body(c, `rock|${rock.r}|${kind}|${rock.molten}|${at}`, rock.r * 2.2, rock.r * 2.2, flash, 0, () => rockParts(rock.r, kind, rock.molten, at * step));
      c.restore();
    },
    raider(c, flash, now) {
      t.halo?.(c, 0, -12, 13, "#ff7ab0", 0.6);
      body(c, "raider", 38, 34, flash, take(now, seedOf(c)), () => RAIDER);
    },
    diver(c, charging, flash, now) {
      t.halo?.(c, 0, 0, charging ? 28 : 22, "#c77dff", charging ? 0.8 : 0.4);
      const parts = () => (charging ? DIVER.map((p) => (p.kind === "lamp" ? { ...p, color: "#ff5f8f" } : p)) : DIVER);
      body(c, `diver|${charging}`, 26, 40, flash, take(now, seedOf(c)), parts);
    },
    gunship(c, flash, now) {
      t.halo?.(c, 0, -22, 26, "#ffb347", 0.45);
      body(c, "gunship", 72, 54, flash, take(now, seedOf(c)), () => GUNSHIP);
    },
    boss(c, core, flash, now) {
      body(c, `boss|${sectorName}|${core}`, 176, 104, flash, take(now), () => bossParts(sector, core));
      t.halo?.(c, 0, 6, 46 + Math.sin(now / 160) * 6, core, 0.6);
    },
    drone(c, now) {
      t.halo?.(c, 0, 0, 14, "#b6ff5c", 0.5);
      c.save();
      if (!t.begin && moving) c.rotate(now / 600);
      body(c, "drone", 18, 18, false, 0, () => DRONE);
      c.restore();
    },
    shot(c, color, core, length, drone) {
      const w = drone ? { width: 2, length } : weapon;
      const turn = !drone && weapon.shape === "star" ? Math.abs(Math.floor(c.getTransform().f / 14) % (t.begin ? 2 : 4)) * (t.begin ? 2 : 1) : 0;
      const size = Math.max(16, w.length + 6) + t.pad * 2;
      sprite(c, `${t.name}|shot|${drone ? "" : weapon.shape}|${w.width}|${w.length}|${color}|${core}|${turn}`, 20 + t.pad * 2, size * 1.2, (g, k) => t.shot(g, boltShape(w, (turn * Math.PI) / 8), color, core, k));
    },
    enemyShot: (c, r, color) => sprite(c, `${t.name}|fire|${r}|${color}`, r * 4 + t.pad * 2, r * 4 + t.pad * 2, (g, k) => t.enemyShot(g, r * 1.12, color, k)),
    particle: t.particle,
    pickup: (c, color, repair) => sprite(c, `${t.name}|pickup|${color}`, 28 + t.pad * 2, 28 + t.pad * 2, (g, k) => t.pickup(g, color, repair ? CROSS : CHARGE, k, repair)),
    missile(c, angle) {
      const step = TAU / 16;
      const at = Math.round(angle / step);
      const [cos, sin] = [Math.cos(at * step), Math.sin(at * step)];
      t.halo?.(c, -cos * 8, -sin * 8, 12, "#ff8a5c", 0.7);
      body(c, `missile|${((at % 16) + 16) % 16}`, 20, 20, false, 0, () => MISSILE.map((p) => ({ ...p, points: p.points.map(([x, y]): Point => [x * cos - y * sin, x * sin + y * cos]) })));
    },
    shield: (c, now) => sprite(c, `${t.name}|shield|${take(now)}`, 64 + t.pad * 2, 64 + t.pad * 2, (g, k) => t.shield(g, k, take(now))),
    aim(c, x, y, toX, toY, now) {
      if (t.begin) {
        // Whole pixels, marching toward the target.
        const long = Math.hypot(toX - x, toY - y) || 1;
        c.fillStyle = t.aim.color;
        for (let d = moving ? (now / 20) % 12 : 0; d < long; d += 12) for (const more of [0, 2]) dot(c, x + ((toX - x) / long) * (d + more), y + ((toY - y) / long) * (d + more), 1);
        return;
      }
      c.save();
      c.globalAlpha *= 0.55 + Math.sin(now / 50) * 0.25;
      c.setLineDash(t.aim.dash);
      if (moving) c.lineDashOffset = -now / 20;
      c.strokeStyle = t.aim.color;
      c.lineWidth = t.aim.width;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(toX, toY);
      c.stroke();
      c.restore();
    },
    bar(c, x, y, w, share, color) {
      if (t.begin) {
        const m = c.getTransform();
        const [left, top, long] = [Math.round(m.a * x + m.e), Math.round(m.d * y + m.f), Math.round(w * m.a)];
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = "#120c20";
        c.fillRect(left - 1, top - 1, long + 2, 4);
        c.fillStyle = color;
        c.fillRect(left, top, Math.round(long * Math.max(0, share)), 2);
        c.setTransform(m);
        return;
      }
      c.fillStyle = t.ink ?? "#0b0716";
      c.fillRect(x - 1.5, y - 1.5, w + 3, 7);
      c.fillStyle = t.ink ? "#fbf6ea" : mix(color, "#0b0716", 0.7);
      c.fillRect(x, y, w, 4);
      c.fillStyle = color;
      c.fillRect(x, y, w * Math.max(0, share), 4);
    },
    over: (c, width, height) => t.over?.(c, width, height),
  };
}
