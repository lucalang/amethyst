import { blit } from "./canvas-blit";
import { mix, withAlpha } from "./engine";
import { GROUND, HEIGHT, RIDGE, WIDTH, extras, hash, type FlutterTheme } from "./flutter-base";
import { blank, pictureStore } from "./flutter-pen";
import { oneStep } from "./flutter-paint";
import { PAINTED } from "./flutter-painted";
import { SCENES, type Layer, type Scene } from "./flutter-scenes";

/**
 * Flutter's sky, land and ground: layers of silhouettes in haze with one light source. Every scenery exists in all five
 * places of the journey (day, sunset, night, storm, space): its own shapes under that place's light. On a plain canvas
 * each layer is one finished picture that only slides along; an art style's pen draws the same shapes itself.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export type Motes = "dust" | "fireflies" | "snow" | "petals" | "bubbles" | "embers" | "rain" | "none";
/** Everything needed to draw one scenery in one place. */
export type Scape = {
  key: string;
  place: number;
  sky: string[];
  /** The light: its color as "r g b", and where it stands with its radius. */
  sun: string;
  at: [number, number, number];
  land: string[];
  dark: string;
  mote: string;
  motes: Motes;
  ground: string;
  lip: string;
  scene: Scene;
  /** A color of the scenery in this place's light, `depth` 0 (far) to 3 (near). */
  tone: (color: string, depth: number) => string;
};

/** The five places of the journey, as they look with the standard scenery. */
const PLACES = [
  { sky: ["#4aa6c9", "#a5dbd2", "#fbe9b8"], sun: "255 246 205", at: [345, 300, 34], land: ["#a9d6c4", "#79bba9", "#4b9488", "#245f62"], dark: "#0f3a40", mote: "#ffffff" },
  { sky: ["#5b3a78", "#d8607a", "#ffb56a", "#ffe6a6"], sun: "255 236 170", at: [320, 400, 60], land: ["#f0966c", "#cc6163", "#8f3f5e", "#532850"], dark: "#33163a", mote: "#ffe9b0" },
  { sky: ["#0b1238", "#1b2f68", "#3f6b98"], sun: "214 232 255", at: [350, 130, 32], land: ["#33598a", "#234272", "#162d57", "#0c1b3d"], dark: "#070f28", mote: "#c8ff9a" },
  { sky: ["#1c2430", "#3d4c5c", "#7d8f98"], sun: "222 235 240", at: [150, 190, 26], land: ["#6b7e8a", "#4e606e", "#364653", "#202c38"], dark: "#121a23", mote: "#dfeaf2" },
  { sky: ["#06040f", "#1c1040", "#5b2a78", "#c25a8a"], sun: "255 190 210", at: [330, 210, 78], land: ["#5a2f78", "#3f2162", "#29154a", "#170b30"], dark: "#0d0620", mote: "#ffd6f2" },
] as const;
/** How much of its own color a scenery gives up to a place's light. */
const GIVES = [0, 0.5, 0.64, 0.6, 0.62];

const scapes = new Map<string, Scape>();

export function scapeOf(theme: FlutterTheme, place = 0): Scape {
  const id = SCENES[theme.scenery] ? theme.scenery : "";
  const key = `${id}|${place}`;
  const known = scapes.get(key);
  if (known) return known;
  const light = PLACES[place];
  const own = id ? SCENES[id] : null;
  const memo = new Map<string, string>();
  const tone = (color: string, depth: number) => {
    if (!place || !own) return color;
    const name = color + depth;
    let made = memo.get(name);
    if (!made) memo.set(name, (made = mix(color, light.land[Math.min(3, depth)], GIVES[place])));
    return made;
  };
  const scape: Scape = own
    ? {
        key,
        place,
        sky: !place ? own.sky : own.deep ? own.sky.map((color, i) => mix(color, light.sky[Math.min(i, light.sky.length - 1)], 0.62)) : [...light.sky],
        sun: place ? light.sun : own.sun,
        at: place && !own.deep ? [...light.at] : own.at,
        land: own.land.map((color, i) => tone(color, i)),
        dark: place ? mix(own.dark, light.dark, 0.6) : own.dark,
        mote: own.motes === "dust" && place ? light.mote : own.mote,
        motes: place === 3 ? "rain" : own.motes,
        ground: tone(own.ground, 3),
        lip: tone(own.lip, 3),
        scene: own,
        tone,
      }
    : {
        key,
        place,
        sky: [...light.sky],
        sun: light.sun,
        at: [...light.at],
        land: [...light.land],
        dark: light.dark,
        mote: light.mote,
        motes: place === 3 ? "rain" : place === 2 ? "fireflies" : "dust",
        ground: light.land[3],
        lip: mix(light.land[2], light.land[1], 0.4),
        scene: SCENES[["", "sunset-mesa", "night-woods", "storm-peaks", "space-rocks"][place] || "day-hills"],
        tone,
      };
  scapes.set(key, scape);
  return scape;
}

// ---------------------------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------------------------

const pictures = pictureStore(46e6);
const isPen = (c: Ctx) => Boolean(extras(c).panorama);

/** A finished picture `w` by `h` world units, at the exact size it has on screen. */
function shown(c: Ctx, name: string, x: number, y: number, w: number, h: number, paint: (g: Ctx) => void) {
  const k = Math.min(3, c.getTransform().a);
  const picture = pictures.get(`${name}|${k}`, () => {
    const [canvas, g] = blank(Math.round(w * k), Math.round(h * k));
    g.scale(k, k);
    paint(g);
    return canvas;
  });
  blit(c, picture, x, y, w, h);
}

const down = (c: Ctx, stops: readonly string[], y0: number, y1: number) => {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((stop, i) => g.addColorStop(i / (stops.length - 1), stop));
  return g;
};

function dot(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

const wrap = (v: number, by: number) => ((v % by) + by) % by;

// ---------------------------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------------------------

function paintSky(c: Ctx, q: Scape) {
  c.fillStyle = down(c, q.sky, 0, GROUND);
  c.fillRect(0, 0, WIDTH, HEIGHT);
  const [x, y, r] = q.at;
  if (!isPen(c) && !q.scene.deep && (q.place === 2 || q.place === 4 || (q.scene.stars && !q.place)))
    for (let i = 0; i < 90; i += 1) {
      c.fillStyle = `rgba(255, 255, 255, ${(0.2 + 0.7 * hash(i * 3)).toFixed(2)})`;
      dot(c, hash(i + 40) * WIDTH, hash(i) ** 1.4 * 460, 0.5 + hash(i * 7) ** 4 * 1.8);
    }
  if (r) {
    const [red, green, blue] = q.sun.split(" ");
    const glow = c.createRadialGradient(x, y, r * 0.8, x, y, r * 6.5);
    glow.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${q.place === 3 ? 0.35 : 0.56})`);
    glow.addColorStop(0.35, `rgba(${red}, ${green}, ${blue}, 0.18)`);
    glow.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
    c.fillStyle = glow;
    c.fillRect(0, 0, WIDTH, HEIGHT);
    if (q.place === 4 && !q.scene.deep) {
      const body = c.createLinearGradient(x - 60, y - 60, x + 60, y + 70);
      body.addColorStop(0, "#ffd9c4");
      body.addColorStop(0.5, "#e0709a");
      body.addColorStop(1, "#4a1f6a");
      c.fillStyle = body;
      dot(c, x, y, r);
      c.strokeStyle = "rgba(255, 224, 214, 0.75)";
      c.lineWidth = 2;
      for (const k of [1.45, 1.56, 1.7]) {
        c.beginPath();
        c.ellipse(x, y, r * k, r * k * 0.2, -0.3, -0.35, Math.PI + 0.35);
        c.stroke();
      }
    } else {
      c.fillStyle = `rgba(${red}, ${green}, ${blue}, ${q.place === 3 ? 0.62 : 1})`;
      dot(c, x, y, r);
    }
  }
  q.scene.back?.(c, q);
}

/** Long thin banks of cloud, or whole little clouds for a pen that turns every shape into a solid piece. */
function paintClouds(c: Ctx, q: Scape, shift: number) {
  const pen = isPen(c);
  const storm = q.place === 3;
  c.fillStyle = storm ? (pen ? "#5a6875" : "rgba(24, 32, 42, 0.3)") : withAlpha(q.place === 1 ? "#ffd6aa" : (q.scene.cloud ?? "#ffffff"), pen ? 0.75 : 0.27);
  for (let i = 0; i < 4; i += 1) {
    const x = wrap(i * 240 + hash(i * 3) * 90 - shift + 200, RIDGE) - 200;
    if (pen && x > WIDTH + 120) continue;
    const y = storm ? 40 + hash(i) * 110 : 80 + hash(i) * 190;
    if (pen) {
      c.beginPath();
      for (const [dx, dy, r] of [[-34, 0, 15], [-12, -9, 21], [16, -4, 18], [38, 2, 12]]) {
        c.moveTo(x + dx + r, y + dy);
        c.arc(x + dx, y + dy, r, 0, TAU);
      }
      c.fill();
      continue;
    }
    for (const at of [x, x - RIDGE])
      for (let k = 0; k < 4; k += 1) {
        c.beginPath();
        c.ellipse(at + (hash(i * 5 + k) - 0.5) * 150, y + k * 9, 110 - k * 12, 7 + hash(i + k) * 7, 0, 0, TAU);
        c.fill();
      }
  }
}

/** Places things all along one round of a layer, those near its ends twice so that it repeats without a seam. */
const round =
  (layer: Layer, i: number): Parameters<NonNullable<Layer["on"]>>[2] =>
  (n, span, draw, fixed) => {
    for (let k = 0; k < n; k += 1) {
      const at = fixed ?? (k / n) * RIDGE + hash(k * 3 + i) * (RIDGE / n) * 0.6;
      for (const x of [at, at - RIDGE, at + RIDGE]) if (x > -span && x < RIDGE + span) draw(x, layer.height?.(at) ?? GROUND, k % 12);
    }
  };

/** The sky and every layer of land of one place. */
export function drawSky(c: Ctx, theme: FlutterTheme, offset: number, now: number, animate: boolean, place = 0) {
  const pen = isPen(c);
  const painted = pen ? undefined : PAINTED[theme.scenery];
  if (painted) return painted.sky(c, offset, now, animate, place);
  const q = scapeOf(theme, place);
  const off = animate ? offset : 0;
  const fork = extras(c).fork;
  if (fork) shown(c, `${theme.style}|${q.key}|sky`, 0, 0, WIDTH, HEIGHT, (g) => paintSky(fork(g) as Ctx, q));
  else if (pen) paintSky(c, q);
  else {
    shown(c, `${q.key}|sky`, 0, 0, WIDTH, HEIGHT, (g) => paintSky(g, q));
    if (animate && !q.scene.deep && (place === 2 || place === 4 || (q.scene.stars && !place))) {
      c.fillStyle = "#ffffff";
      for (let i = 0; i < 16; i += 1) {
        c.globalAlpha = Math.max(0, Math.sin(now / 700 + i * 2.4)) * 0.9;
        dot(c, wrap(hash(i + 9) * WIDTH - off * 0.02, WIDTH), hash(i + 70) * 330, 0.8 + hash(i) * 1.1);
      }
      c.globalAlpha = 1;
    }
  }
  if (place !== 2 && place !== 4 && q.scene.cloud !== "") {
    const drift = wrap(off * 0.07 + (animate && !pen ? now * 0.003 : 0), RIDGE);
    if (pen) paintClouds(c, q, drift);
    else for (const x of [-drift, RIDGE - drift]) if (x < WIDTH) shown(c, `${q.key}|clouds`, x, 0, RIDGE, 330, (g) => paintClouds(g, q, 0));
  }
  q.scene.layers.forEach((layer, i) => {
    const land = layer.land ?? Math.min(3, i);
    const shift = wrap(off * layer.speed, RIDGE);
    if (pen) {
      if (layer.height) {
        const height = layer.height;
        c.fillStyle = q.land[land];
        extras(c).panorama!(`${q.scene.name}|${i}`, shift, layer.top, GROUND, height);
      }
      if (fork && layer.on) {
        // Everything on the land goes into one picture, however much it is.
        const top = Math.floor(layer.top - (layer.tall ?? 0)) - 8;
        for (const x of [-shift, RIDGE - shift])
          if (x < WIDTH)
            shown(c, `${theme.style}|${q.key}|${i}`, x, top, RIDGE, GROUND + 12 - top, (g) => {
              g.translate(0, -top);
              layer.on!(fork(g), q, round(layer, i));
            });
        return;
      }
      layer.on?.(c, q, (n, span, draw, fixed) => {
        for (let k = 0; k < n; k += 1) {
          const at = fixed ?? (k / n) * RIDGE + hash(k * 3 + i) * (RIDGE / n) * 0.6;
          const x = wrap(at - shift + span, RIDGE) - span;
          if (x < WIDTH + span) draw(x, layer.height?.(at) ?? GROUND, k % 12);
        }
      });
      return;
    }
    const top = Math.floor(layer.top - (layer.tall ?? 0));
    const paint = (g: Ctx) => {
      g.translate(0, -top);
      if (layer.height) {
        g.beginPath();
        g.moveTo(-10, GROUND + 4);
        for (let x = -12; x <= RIDGE + 12; x += 3) g.lineTo(x, layer.height(x));
        g.lineTo(RIDGE + 12, GROUND + 4);
        g.closePath();
        // Haze gathers at the foot of every layer.
        g.fillStyle = down(g, [q.land[land], land < 3 ? mix(q.land[land], q.land[Math.max(0, land - 1)], 0.85) : q.land[land]], layer.top, GROUND);
        g.fill();
        if (layer.rim) {
          g.save();
          g.clip();
          g.strokeStyle = withAlpha(mix(q.land[Math.max(0, land - 1)], "#ffffff", 0.45), 0.6);
          g.lineWidth = 3;
          g.stroke();
          g.restore();
        }
      }
      layer.on?.(g, q, round(layer, i));
    };
    const bob = layer.bob && animate ? Math.round(Math.sin(now / 1300) * layer.bob * 2) / 2 : 0;
    for (const x of [-shift, RIDGE - shift]) if (x < WIDTH) shown(c, `${q.key}|${i}`, x, top + bob, RIDGE, GROUND + 4 - top, paint);
  });
}

// ---------------------------------------------------------------------------------------------
// Ground and what lies in front
// ---------------------------------------------------------------------------------------------

/** Slides a strip and lets its upper edge sway, like grass in the wind. */
function strip(c: Ctx, name: string, y: number, h: number, shift: number, sway: number, paint: (g: Ctx) => void) {
  c.save();
  for (const x of [-shift, RIDGE - shift]) {
    if (x >= WIDTH) continue;
    if (!sway) shown(c, name, x, y, RIDGE, h, paint);
    else {
      const k = Math.min(3, c.getTransform().a);
      const picture = pictures.get(`${name}|${k}`, () => {
        const [canvas, g] = blank(Math.round(RIDGE * k), Math.round(h * k));
        g.scale(k, k);
        paint(g);
        return canvas;
      });
      c.save();
      c.translate(x, y + h);
      c.transform(1, 0, sway, 1, 0, 0);
      c.drawImage(picture, 0, -h, RIDGE, h);
      c.restore();
    }
  }
  c.restore();
}

export function drawGround(c: Ctx, theme: FlutterTheme, offset: number, now = 0, animate = false, place = 0) {
  const painted = isPen(c) ? undefined : PAINTED[theme.scenery];
  if (painted) return painted.ground(c, offset, now, animate, place);
  const q = scapeOf(theme, place);
  const shift = wrap(offset, RIDGE);
  strip(c, `${q.key}|ground`, GROUND, HEIGHT - GROUND, shift, 0, (g) => {
    g.fillStyle = down(g, [q.ground, mix(q.ground, q.dark, 0.75), q.dark], 0, HEIGHT - GROUND);
    g.fillRect(0, 0, RIDGE, HEIGHT - GROUND);
    q.scene.floor?.(g, q);
    const [r, gr, b] = q.sun.split(" ");
    g.fillStyle = `rgba(${r}, ${gr}, ${b}, 0.4)`;
    g.fillRect(0, 0, RIDGE, 1.5);
  });
  const { grass } = q.scene;
  if (!grass) return;
  strip(c, `${q.key}|grass`, GROUND - 28, 30, shift, animate ? Math.sin(now / 900) * 0.09 : 0, (g) => {
    g.lineCap = "round";
    for (let i = 0; i < 137; i += 1) {
      const x = i * 7.007;
      const h = grass * (0.4 + hash(i) * 0.75);
      const lean = Math.sin(i * 0.35) * 3 - 3;
      g.strokeStyle = i % 3 ? q.ground : q.lip;
      g.lineWidth = 1.9;
      for (const at of [x, x + RIDGE]) {
        g.beginPath();
        g.moveTo(at, 30);
        g.quadraticCurveTo(at, 28 - h * 0.6, at + lean, 28 - h);
        g.stroke();
      }
    }
  });
}

/** What drifts through the air: dust in the light, fireflies, snow, petals, bubbles or rain. */
function drawMotes(c: Ctx, q: Scape, offset: number, now: number, animate: boolean, full: boolean) {
  if (q.motes === "none" || (!animate && q.motes === "rain")) return;
  const t = animate ? now : 900;
  c.fillStyle = q.mote;
  if (q.motes === "rain") {
    c.strokeStyle = "#dfeaf2";
    c.lineWidth = 1.2;
    c.globalAlpha = 0.42;
    c.beginPath();
    for (let i = 0; i < (full ? 46 : 24); i += 1) {
      const x = wrap(hash(i + 41) * 560 - offset * 1.3 - t * 0.14, 560) - 30;
      const y = ((hash(i) * 720 + t * (0.8 + hash(i * 3) * 0.4)) % 720) - 50;
      c.moveTo(x, y);
      c.lineTo(x - 8, y + 26);
    }
    c.stroke();
    c.globalAlpha = 1;
    return;
  }
  const falls = q.motes === "snow" || q.motes === "petals";
  const count = (falls ? 34 : q.motes === "bubbles" ? 16 : q.motes === "embers" ? 22 : 9) * (full ? 1 : 0.6);
  for (let i = 0; i < count; i += 1) {
    const speed = 0.02 + hash(i) * 0.03;
    const x = wrap(hash(i * 7) * 540 + Math.sin(t / 900 + i) * 14 - offset * (0.5 + hash(i + 3) * 0.7), 540) - 30;
    if (q.motes === "snow") {
      c.globalAlpha = 0.85;
      dot(c, x, (hash(i * 11) * GROUND + t * speed) % GROUND, 1.2 + hash(i * 3) * 2.1);
    } else if (q.motes === "petals") {
      c.globalAlpha = 0.92;
      c.fillStyle = i % 3 ? q.mote : "#ffffff";
      c.beginPath();
      c.ellipse(x, (hash(i * 11) * GROUND + t * speed * 1.2) % GROUND, 3.8, 2 * Math.abs(Math.cos(t / 500 + i)) + 0.5, t / 700 + i, 0, TAU);
      c.fill();
    } else if (q.motes === "embers") {
      const y = GROUND - ((hash(i * 9) * GROUND + t * speed * 1.9) % GROUND);
      c.globalAlpha = 0.95 * Math.min(1, y / 300 + 0.15) * (0.7 + 0.3 * Math.sin(t / 130 + i));
      dot(c, x, y, 1 + hash(i * 3) * 1.7);
      if (extras(c).cut) continue;
      c.globalAlpha *= 0.22;
      dot(c, x, y, 5 + hash(i * 3) * 4);
    } else if (q.motes === "bubbles") {
      c.globalAlpha = 0.6;
      c.strokeStyle = q.mote;
      c.lineWidth = 1.3;
      c.beginPath();
      c.arc(x, GROUND - ((hash(i * 9) * GROUND + t * speed * 1.4) % GROUND), 2 + hash(i * 3) * 3.4, 0, TAU);
      c.stroke();
    } else {
      const y = 120 + hash(i) * 430 + Math.sin(t / 900 + i * 3) * 18;
      const near = q.motes === "fireflies";
      c.globalAlpha = (near ? 0.95 : 0.6) * (0.5 + 0.5 * Math.sin(t / 500 + i * 2));
      dot(c, x, y, near ? 2.4 : 1.7);
      if (extras(c).cut) continue;
      c.globalAlpha *= 0.2;
      dot(c, x, y, near ? 9.5 : 7);
    }
  }
  c.globalAlpha = 1;
}

/** The nearest plants, dark and out of the light, the weather, and a soft darkening of the corners. */
export function drawFront(c: Ctx, theme: FlutterTheme, offset: number, now: number, animate: boolean, full: boolean, place = 0) {
  const painted = isPen(c) ? undefined : PAINTED[theme.scenery];
  if (painted) return painted.front(c, now, animate, full, place);
  const q = scapeOf(theme, place);
  drawMotes(c, q, offset, now, animate, full);
  if (place === 3 && animate && full) {
    // A soft sheet of distant lightning every few seconds, never a hard flash.
    const beat = (now % 7400) / 7400;
    const glow = beat < 0.05 ? Math.sin((beat / 0.05) * Math.PI) : 0;
    if (glow > 0) {
      c.fillStyle = `rgba(207, 224, 255, ${(glow * 0.16).toFixed(3)})`;
      c.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }
  if (isPen(c)) return;
  const near = q.scene.near;
  if (near) strip(c, `${q.key}|near`, HEIGHT - 72, 72, wrap(offset * 1.55, RIDGE), near === "grass" && animate ? Math.sin(now / 1100) * 0.07 : 0, (g) => {
    g.fillStyle = q.dark;
    for (let i = 0; i < 20; i += 1)
      for (let k = 0; k < 4; k += 1) {
        const h = 26 + hash(i * 7 + k) * 34;
        const lean = (hash(i + k * 5) - 0.6) * 26;
        for (const x of [i * 48 + k * 9, i * 48 + k * 9 + RIDGE, i * 48 + k * 9 - RIDGE]) {
          g.beginPath();
          if (near === "rocks") {
            if (k > 1) continue;
            g.moveTo(x + k * 9, 74);
            g.lineTo(x + k * 9 + 6, 72 - h * 0.7);
            g.lineTo(x + k * 9 + 20, 72 - h * 0.4);
            g.lineTo(x + k * 9 + 28, 74);
          } else {
            g.moveTo(x, 74);
            g.quadraticCurveTo(x + 2, 72 - h * 0.6, x + lean, 72 - h);
            g.quadraticCurveTo(x + 7, 72 - h * 0.5, x + 8, 74);
          }
          g.fill();
        }
      }
  });
  shown(c, "corners", 0, 0, WIDTH, HEIGHT, (g) => {
    const v = g.createRadialGradient(WIDTH / 2, HEIGHT * 0.45, 260, WIDTH / 2, HEIGHT * 0.45, 460);
    v.addColorStop(0, "rgba(0, 0, 0, 0)");
    v.addColorStop(1, "rgba(0, 0, 0, 0.28)");
    g.fillStyle = v;
    g.fillRect(0, 0, WIDTH, HEIGHT);
  });
}

/** Colors for the score and for art styles that build their own ground. */
export function sceneryOf(theme: FlutterTheme, place = 0) {
  const q = scapeOf(theme, place);
  return { top: q.sky[0], bottom: q.sky[q.sky.length - 1], ground: q.ground, groundTop: q.lip, stripe: withAlpha(q.dark, 0.3), text: "#ffffff", outline: "rgba(20, 12, 40, 0.5)", glow: q.sun };
}

/** Makes the pictures of a later place while there is time, so reaching it never makes the flight stutter. */
export function warmPlace(theme: FlutterTheme, scale: number, place: number): boolean {
  const [, c] = blank(1, 1);
  c.setTransform(scale, 0, 0, scale, 0, 0);
  if (PAINTED[theme.scenery])
    return oneStep(() => {
      drawSky(c, theme, 0, 0, true, place);
      drawGround(c, theme, 0, 0, true, place);
      drawFront(c, theme, 0, 0, true, false, place);
    });
  for (const offset of [0, 1300]) drawSky(c, theme, offset, 0, true, place);
  drawGround(c, theme, 700, 0, true, place);
  drawFront(c, theme, 500, 0, true, false, place);
  return true;
}
