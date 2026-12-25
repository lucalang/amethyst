import { blit } from "./canvas-blit";
import { mix, withAlpha } from "./engine";
import { GROUND, HEIGHT, WIDTH } from "./flutter-base";
import { LANDS } from "./flutter-painted-lands";
import { backdrop, blade, dice, glow, maze, misted, picture, rain, rim, rnd, sheet, sparksOf, strip, TAU, textured, veil, wash, wrap, type Ctx, type Painted } from "./flutter-paint";

/** Three of Flutter's painted sceneries: a garden at night, a coral reef and an ink scroll. */

const is = (place: number, stage: number) => (place === stage ? 1 : 0);

// ---------------------------------------------------------------------------------------------
// Moonlit Garden: a garden at night, seen by something very small
// ---------------------------------------------------------------------------------------------

const MOON: [number, number] = [362, 176];
export const MOONLIGHT = "#dff1f4";

/** Cow parsley from below: rays that open into an umbrella of small flower heads. */
function umbel(g: Ctx, x: number, base: number, h: number, lean: number, spread: number) {
  const topX = x + lean;
  const topY = base - h;
  g.lineWidth = Math.max(2.4, spread * 0.075);
  g.beginPath();
  g.moveTo(x, base);
  g.quadraticCurveTo(x - lean * 0.3, base - h * 0.55, topX, topY);
  g.stroke();
  for (let i = 0; i < 11; i += 1) {
    const a = -Math.PI / 2 + ((i - 5) / 5) * 1.12;
    const ex = topX + Math.cos(a) * spread;
    const ey = topY + Math.sin(a) * spread * 0.62 - 3;
    g.lineWidth = Math.max(0.9, spread * 0.022);
    g.beginPath();
    g.moveTo(topX, topY);
    g.quadraticCurveTo(topX + Math.cos(a) * spread * 0.5, topY + Math.sin(a) * spread * 0.55, ex, ey);
    g.stroke();
    for (let k = 0; k < 9; k += 1) {
      g.beginPath();
      g.arc(ex + (rnd(i * 9 + k) - 0.5) * spread * 0.3, ey - rnd(i * 5 + k * 3) * spread * 0.1, spread * (0.03 + rnd(k + i) * 0.028), 0, TAU);
      g.fill();
    }
  }
}

function fern(g: Ctx, x: number, base: number, h: number, lean: number) {
  const at = (t: number): [number, number] => [x + lean * t * t, base - h * (t - 0.22 * t * t * t)];
  g.lineWidth = 2.2;
  g.beginPath();
  for (let t = 0; t <= 1.001; t += 0.1) g.lineTo(...at(t));
  g.stroke();
  for (let i = 3; i < 25; i += 1) {
    const t = i / 25;
    const [px, py] = at(t);
    const size = h * 0.25 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.13));
    const run = Math.atan2(-(1 - 0.66 * t * t) * h, 2 * lean * t);
    for (const side of [-1, 1]) {
      blade(g, px, py, size, size * 0.14, run + side * 1.12, side * -size * 0.12);
      g.fill();
    }
  }
}

export function broadLeaf(g: Ctx, x: number, y: number, length: number, angle: number, body: string, vein: string) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(length * 0.12, -length * 0.42, length * 0.62, -length * 0.4, length, 0);
  g.bezierCurveTo(length * 0.62, length * 0.34, length * 0.14, length * 0.36, 0, 0);
  g.fillStyle = body;
  g.fill();
  g.clip();
  g.strokeStyle = vein;
  g.lineWidth = Math.max(0.8, length * 0.018);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(length * 0.5, -length * 0.05, length, 0);
  for (let i = 1; i < 6; i += 1)
    for (const side of [-1, 1]) {
      const vx = length * i * 0.15;
      g.moveTo(vx, -length * 0.03);
      g.quadraticCurveTo(vx + length * 0.1, side * length * 0.16, vx + length * 0.24, side * length * 0.36);
    }
  g.stroke();
  g.restore();
}

/** An arching stem with small lantern flowers, far away: the pillars' flowers seen in the distance. */
function lanternStem(g: Ctx, x: number, base: number, h: number, side: number, petal: string, stem: string) {
  g.strokeStyle = stem;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x, base);
  g.bezierCurveTo(x, base - h * 0.8, x + side * h * 0.12, base - h, x + side * h * 0.5, base - h * 0.86);
  g.stroke();
  for (let i = 0; i < 4; i += 1) {
    const t = 0.62 + i * 0.125;
    const u = 1 - t;
    const px = u * u * u * x + 3 * u * u * t * x + 3 * u * t * t * (x + side * h * 0.12) + t * t * t * (x + side * h * 0.5);
    const py = u * u * u * base + 3 * u * u * t * (base - h * 0.8) + 3 * u * t * t * (base - h) + t * t * t * (base - h * 0.86);
    const r = 10.5 - i * 1.4;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + side * 2, py + 8);
    g.stroke();
    const cy = py + 8 + r;
    const light = g.createRadialGradient(px + side * 2, cy + r * 0.3, 0, px + side * 2, cy, r * 1.3);
    light.addColorStop(0, "#fff0bd");
    light.addColorStop(0.5, petal);
    light.addColorStop(1, mix(petal, "#3a2348", 0.6));
    g.fillStyle = light;
    g.beginPath();
    g.moveTo(px + side * 2, cy - r);
    g.bezierCurveTo(px + side * 2 + r * 1.25, cy - r * 0.8, px + side * 2 + r, cy + r * 0.8, px + side * 2, cy + r * 1.35);
    g.bezierCurveTo(px + side * 2 - r, cy + r * 0.8, px + side * 2 - r * 1.25, cy - r * 0.8, px + side * 2, cy - r);
    g.fill();
  }
}

function toadstool(g: Ctx, x: number, base: number, h: number, cap: string, stem: string) {
  g.fillStyle = stem;
  g.beginPath();
  g.moveTo(x - h * 0.1, base);
  g.quadraticCurveTo(x - h * 0.03, base - h * 0.5, x - h * 0.07, base - h * 0.75);
  g.lineTo(x + h * 0.07, base - h * 0.75);
  g.quadraticCurveTo(x + h * 0.06, base - h * 0.4, x + h * 0.13, base);
  g.fill();
  g.fillStyle = cap;
  g.beginPath();
  g.moveTo(x - h * 0.42, base - h * 0.62);
  g.bezierCurveTo(x - h * 0.36, base - h * 1.08, x + h * 0.36, base - h * 1.08, x + h * 0.42, base - h * 0.62);
  g.quadraticCurveTo(x, base - h * 0.76, x - h * 0.42, base - h * 0.62);
  g.fill();
}

export const garden: Painted = {
  sky(c, offset, now, animate, place) {
    const shift = animate ? offset : 0;
    const mist = "#6fa9b5";
    const deep = "#1c4263";
    const key = "garden";
    const sky = () => picture(`${key}|sky`, WIDTH, HEIGHT, (g) => {
      veil(g, [[0, mix(deep, "#050b1f", 0.78)], [0.45, deep], [0.8, mix(deep, mist, 0.62)], [1, mist]], 1);
      sparksOf(g, 90, 0, 0, false, 0.9, "#e9f4ff", 400);
      const [mx, my] = MOON;
      for (const [r, a] of [[270, 0.34], [150, 0.42], [100, 0.4]]) glow(g, mx, my, r, "#cfe8ea", a);
      const face = g.createRadialGradient(mx + 18, my - 22, 8, mx, my, 72);
      face.addColorStop(0, "#fffdf0");
      face.addColorStop(0.7, "#f3ecd2");
      face.addColorStop(1, "#cfd2c4");
      g.fillStyle = face;
      g.beginPath();
      g.arc(mx, my, 68, 0, TAU);
      g.fill();
      g.clip();
      // Lunar seas: many soft overlapping patches rather than round craters.
      const r = dice(5);
      for (const [x, y, size] of [[-26, -24, 22], [-6, -34, 16], [16, -16, 17], [30, 4, 13], [-34, 4, 15], [-14, 12, 12], [10, 34, 9]])
        for (let i = 0; i < 7; i += 1) glow(g, mx + x + r(-9, 9), my + y + r(-7, 7), size * r(0.7, 1.3), "#8d9a9c", 0.3, r(0.8, 1.5));
      for (let i = 0; i < 26; i += 1) glow(g, mx + r(-56, 56), my + r(-56, 56), r(2, 5), i % 2 ? "#fffef4" : "#a3aaa4", 0.55);
      glow(g, mx + 8, my + 44, 9, "#ffffff", 0.8);
    });
    const galaxy = () => picture("garden|galaxy", WIDTH, 460, (g) => {
      veil(g, [[0, "#0a0620"], [0.7, "rgba(40, 20, 90, 0.7)"], [1, "rgba(60, 40, 120, 0)"]], 0.85, "source-over", 0, 460);
      const r = dice(9);
      for (let i = 0; i < 150; i += 1) {
        const t = r();
        glow(g, t * 560 - 40, 400 - t * 400 + r(-1, 1) * r(0, 70), r(16, 54), ["#8b6be0", "#d58fc6", "#6fa8f0", "#f3d9c4"][i % 4], 0.15, 1.3);
      }
      g.fillStyle = "#ffffff";
      for (let i = 0; i < 420; i += 1) {
        const t = r();
        g.globalAlpha = r(0.3, 1);
        g.fillRect(t * 560 - 40, 400 - t * 400 + r(-1, 1) * r(0, 90), r(0.6, 1.9), r(0.6, 1.9));
      }
      // The moon keeps its place in front of the galaxy.
      g.globalCompositeOperation = "destination-out";
      g.globalAlpha = 1;
      g.beginPath();
      g.arc(...MOON, 68, 0, TAU);
      g.fill();
    });
    // The journey's skies, behind the plants.
    backdrop(c, key, place, (g) => {
      g.drawImage(sky(), 0, 0, WIDTH, HEIGHT);
      veil(g, [[0.1, "rgba(120, 60, 120, 0)"], [0.55, "rgba(190, 88, 110, 0.55)"], [1, "#ffa964"]], is(place, 1), "source-over", 0, GROUND);
      veil(g, [[0, "#26306e"], [1, "#6a7cc0"]], is(place, 2) * 0.55, "multiply");
      veil(g, [[0, "#2c3646"], [0.6, "#54636f"], [1, "rgba(120, 140, 150, 0.2)"]], is(place, 3) * 0.62);
      if (!is(place, 4)) return;
      g.save();
      g.globalAlpha = is(place, 4);
      g.drawImage(galaxy(), 0, 0, WIDTH, 460);
      g.restore();
    });
    if (is(place, 2)) sparksOf(c, 70, shift, now, animate, is(place, 2), "#ffffff", 360);
    if (is(place, 3)) {
      c.save();
      c.globalAlpha = is(place, 3);
      for (const [y, factor] of [[-40, 0.1], [40, 0.17]])
        strip(c, "garden|clouds", 720, y, 240, shift * factor + y * 4, (g) => {
          const r = dice(3);
          for (let i = 0; i < 80; i += 1) {
            const x = r(0, 720);
            const cy = r(50, 170);
            glow(g, x, cy, r(34, 62), "#28323f", 0.7, 1.7);
            glow(g, x + 14, cy - 16, r(16, 34), "#93a6b4", 0.24, 1.9);
          }
        }, 0.5);
      c.restore();
    }
    if (is(place, 4)) {
      const beat = (now % 5200) / 700;
      if (animate && beat < 1) {
        const x = 60 + beat * 240;
        const y = 60 + beat * 90;
        const tail = c.createLinearGradient(x, y, x - 80, y - 30);
        tail.addColorStop(0, `rgba(255, 255, 255, ${Math.sin(beat * Math.PI) * is(place, 4)})`);
        tail.addColorStop(1, "rgba(255, 255, 255, 0)");
        c.strokeStyle = tail;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - 80, y - 30);
        c.stroke();
      }
    }
    // Three depths of plants, each nearer one darker and sharper, with mist between them.
    strip(c, `${key}|far`, 900, 130, 440, shift * 0.08, (g) => {
      const r = dice(21);
      const tone = mix(deep, mist, 0.42);
      g.fillStyle = tone;
      g.strokeStyle = tone;
      for (let i = 0; i < 7; i += 1) umbel(g, i * 128 + r(0, 50), 440, r(190, 370), r(-30, 30), r(44, 78));
      for (let i = 0; i < 26; i += 1) {
        blade(g, i * 35 + r(0, 20), 446, r(120, 300), r(5, 11), -Math.PI / 2 + r(-0.3, 0.3), r(-34, 34));
        g.fill();
      }
    }, 1, 2, (canvas) => misted(canvas, 190, 440, mist, 0.78));
    strip(c, `${key}|mid`, 1080, 190, 380, shift * 0.2, (g) => {
      const r = dice(43);
      const tone = mix(deep, "#071a2b", 0.36);
      for (let i = 0; i < 6; i += 1) {
        g.fillStyle = tone;
        g.strokeStyle = tone;
        const x = i * 180 + r(0, 40);
        fern(g, x, 384, r(170, 250), r(60, 120));
        fern(g, x + 12, 384, r(140, 210), r(-120, -60));
        umbel(g, x + 92, 384, r(150, 300), r(-24, 24), r(30, 46));
        blade(g, x + 60, 384, r(160, 260), 8, -1.7 + r(0, 0.35), r(-40, 40));
        g.fill();
      }
      for (const [x, h, side] of [[150, 270, 1], [520, 215, -1], [860, 300, 1]]) lanternStem(g, x, 384, h, side, mix("#f09058", tone, 0.12), tone);
    }, 2, 1, (canvas) => {
      rim(canvas, 2.4, -2.4, "#a7d8dc", 0.6);
      misted(canvas, 230, 380, mist, 0.62);
    });
    strip(c, `${key}|near`, 1200, 370, 200, shift * 0.42, (g) => {
      const r = dice(64);
      const tone = mix(deep, "#04121c", 0.7);
      for (let i = 0; i < 9; i += 1) {
        const x = i * 133 + r(0, 40);
        for (let k = 0; k < 5; k += 1) broadLeaf(g, x, 206, r(58, 116), -Math.PI / 2 + (k - 2) * 0.52 + r(-0.12, 0.12), mix(tone, "#1d5560", r(0, 0.5)), "rgba(140, 200, 204, 0.3)");
        if (i % 3 === 1) {
          toadstool(g, x + 70, 204, r(62, 84), mix(tone, "#9a7f8e", 0.55), mix(tone, "#b9c0b4", 0.5));
          toadstool(g, x + 98, 204, r(34, 46), mix(tone, "#9a7f8e", 0.45), mix(tone, "#b9c0b4", 0.4));
        }
        g.fillStyle = tone;
        for (let k = 0; k < 7; k += 1) {
          blade(g, x + r(-60, 80), 206, r(50, 130), r(2.5, 5), -Math.PI / 2 + r(-0.45, 0.45), r(-20, 20));
          g.fill();
        }
      }
    }, 2, 1, (canvas) => {
      rim(canvas, 2.2, -2.2, "#b9e2e2", 0.6);
      misted(canvas, 120, 200, mist, 0.4);
    });
  },
  ground(c, offset) {
    const moss = "#2f6350";
    strip(c, "garden|ground", 960, GROUND, HEIGHT - GROUND, offset, (g) => {
      const r = dice(77);
      // Cushions of moss, lit on top.
      for (let i = 0; i < 210; i += 1) {
        const y = r(2, 34);
        glow(g, r(0, 960), y + 4, r(5, 12), "#04141a", 0.5, 1.6);
        glow(g, r(0, 960), y, r(3, 8), mix(moss, "#a5dcb4", 0.45), 0.5 * (1 - y / 44), 1.7);
      }
      g.lineCap = "round";
      for (let i = 0; i < 330; i += 1) {
        const x = r(0, 960);
        const h = r(4, 13);
        g.strokeStyle = mix(moss, i % 3 ? "#0d2c2e" : "#a9dfbd", r(0.2, 0.7));
        g.lineWidth = r(0.8, 1.7);
        g.beginPath();
        g.moveTo(x, h + 2 + r(0, 20));
        g.quadraticCurveTo(x + r(-2, 2), h * 0.6, x + r(-5, 5), 2 + r(0, 14));
        g.stroke();
      }
      for (let i = 0; i < 16; i += 1) {
        // Clover, close to us.
        const x = i * 60 + r(0, 36);
        const y = r(30, 58);
        const size = r(9, 15);
        for (let k = 0; k < 3; k += 1) broadLeaf(g, x, y, size, -Math.PI / 2 + (k - 1) * 2.05, mix(moss, "#0e3634", r(0.2, 0.6)), "rgba(190, 232, 206, 0.35)");
      }
      for (let i = 0; i < 40; i += 1) {
        // Dew holds a point of moonlight.
        const x = r(0, 960);
        const y = r(8, 60);
        glow(g, x, y, r(3, 6), "#bfe9ee", 0.5);
        g.fillStyle = "#f4ffff";
        g.beginPath();
        g.arc(x, y, r(0.6, 1.4), 0, TAU);
        g.fill();
      }
      g.fillStyle = mix(moss, "#d4f5df", 0.62);
      g.fillRect(0, 0, 960, 2.4);
    }, 2, 1, undefined, (g) => {
      const soil = g.createLinearGradient(0, 0, 0, 70);
      soil.addColorStop(0, moss);
      soil.addColorStop(0.35, mix(moss, "#0a2024", 0.55));
      soil.addColorStop(1, "#06131a");
      g.fillStyle = soil;
      g.fillRect(0, 0, 960, 70);
    });
  },
  front(c, now, animate, full, place) {
    // Fireflies wander in slow loops and breathe their light.
    c.save();
    c.globalCompositeOperation = "lighter";
    const night = is(place, 2);
    for (let i = 0; i < 13 + Math.round(night * 9); i += 1) {
      const t = animate ? now / 1000 : 4;
      const x = wrap(rnd(i + 3) * 520 - t * (9 + rnd(i) * 12) + Math.sin(t * 0.7 + i) * 22, 520) - 20;
      const y = 200 + rnd(i + 50) * 340 + Math.sin(t * 0.9 + i * 2.3) * 18;
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.9);
      glow(c, x, y, 11, "#d9f07a", 0.2 + pulse * 0.5);
      glow(c, x, y, 3.2, "#fffbd0", 0.5 + pulse * 0.5);
    }
    c.restore();
    wash(c, place, { 1: ["#ffd6b0", "#ffb48a", 0.28], 2: ["#8b9bdc", "#9fb2e0", 0.3], 3: ["#93a2b4", "#a5b5c0", 0.32], 4: ["#a994e6", "#c6b2f2", 0.3] });
    if (is(place, 3) && animate) {
      rain(c, "#dcebf6", 1.3, is(place, 3), now, full);
      if (full) sheet(c, "#cfe0ff", is(place, 3), now);
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Coral Reef: the same flight under water
// ---------------------------------------------------------------------------------------------

/** A rounded coral head with winding ridges. */
export function brain(g: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
  glow(g, x, y + ry * 0.4, ry * 1.7, "#0b1238", 0.75, rx / ry);
  g.save();
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.clip();
  g.fillStyle = textured(g, maze("brain", 11, mix(color, "#2c1040", 0.62), mix(color, "#fff2d8", 0.24)), 0.5, x * 3, y * 5);
  g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  const light = g.createRadialGradient(x + rx * 0.35, y - ry * 0.55, 0, x, y, Math.max(rx, ry) * 1.15);
  light.addColorStop(0, "rgba(255, 252, 226, 0.42)");
  light.addColorStop(0.4, "rgba(255, 240, 220, 0)");
  light.addColorStop(1, "rgba(16, 14, 66, 0.72)");
  g.fillStyle = light;
  g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  g.restore();
}

export function tubes(g: Ctx, x: number, y: number, size: number, color: string, r: (a?: number, b?: number) => number) {
  for (const [dx, h] of [[-0.62, 0.8], [0.66, 0.9], [-0.05, 1.25], [0.32, 0.6]]) {
    const w = size * r(0.19, 0.25);
    const tx = x + dx * size;
    const top = y - h * size;
    const body = g.createLinearGradient(tx - w, 0, tx + w, 0);
    body.addColorStop(0, mix(color, "#1c1450", 0.68));
    body.addColorStop(0.65, color);
    body.addColorStop(1, mix(color, "#fff4dc", 0.35));
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(tx - w * 0.7, y + 16);
    g.quadraticCurveTo(tx - w * 0.8, y - h * size * 0.5, tx - w, top);
    g.lineTo(tx + w, top);
    g.quadraticCurveTo(tx + w * 0.8, y - h * size * 0.5, tx + w * 0.7, y + 16);
    g.fill();
    g.beginPath();
    g.ellipse(tx, top, w, w * 0.45, 0, 0, TAU);
    g.fillStyle = mix(color, "#fff4dc", 0.5);
    g.fill();
    g.beginPath();
    g.ellipse(tx, top + 0.5, w * 0.68, w * 0.27, 0, 0, TAU);
    g.fillStyle = mix(color, "#120a3a", 0.85);
    g.fill();
  }
}

export function branches(g: Ctx, x: number, y: number, length: number, angle: number, width: number, depth: number, color: string, r: (a?: number, b?: number) => number) {
  const ex = x + Math.cos(angle) * length;
  const ey = y + Math.sin(angle) * length;
  const line = (w: number, style: string, ox = 0) => {
    g.strokeStyle = style;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x + ox, y);
    g.quadraticCurveTo((x + ex) / 2 + ox + length * 0.1, (y + ey) / 2, ex + ox, ey);
    g.stroke();
  };
  line(width + 2, "rgba(18, 12, 60, 0.55)", -0.8);
  line(width, color);
  line(width * 0.3, mix(color, "#fff6e2", 0.5), width * 0.2);
  if (depth <= 0) {
    g.fillStyle = mix(color, "#fffbe8", 0.72);
    g.beginPath();
    g.arc(ex, ey, width * 0.56, 0, TAU);
    g.fill();
    return;
  }
  for (const side of [-1, 0.25, 1]) if (side !== 0.25 || depth > 1) branches(g, ex, ey, length * r(0.6, 0.8), angle + side * r(0.35, 0.65), width * 0.76, depth - 1, color, r);
}

export function anemone(g: Ctx, x: number, y: number, size: number, color: string, r: (a?: number, b?: number) => number) {
  for (let i = 0; i < 34; i += 1) {
    const a = -Math.PI / 2 + r(-1.5, 1.5);
    const h = size * r(0.55, 1);
    const ex = x + Math.cos(a) * h * 1.1;
    const ey = y + Math.sin(a) * h * 0.8;
    g.strokeStyle = mix(color, "#1a1250", (1 - i / 34) * 0.55);
    g.lineWidth = size * 0.11;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * size * 0.25, y);
    g.quadraticCurveTo(x + Math.cos(a) * h * 0.4, y - h * 0.6, ex, ey);
    g.stroke();
    g.fillStyle = mix(color, "#fffdf0", 0.4 + (i / 34) * 0.4);
    g.beginPath();
    g.arc(ex, ey, size * 0.085, 0, TAU);
    g.fill();
  }
}

function reefFish(c: Ctx, x: number, y: number, size: number, frame: number, color: string) {
  const canvas = picture(`reef|fish|${color}|${frame}`, 24, 14, (g) => {
    g.translate(13, 7);
    g.fillStyle = mix(color, "#0f3f78", 0.35);
    g.beginPath();
    g.moveTo(-5, 0);
    g.lineTo(-12, -4 + frame * 2);
    g.quadraticCurveTo(-9.5, 0, -12, 4 - frame);
    g.closePath();
    g.moveTo(-2, -3);
    g.quadraticCurveTo(-3, -6.4, -5, -6);
    g.lineTo(4, -3);
    g.fill();
    const scales = g.createLinearGradient(0, -5, 0, 5);
    scales.addColorStop(0, color);
    scales.addColorStop(0.45, mix(color, "#ffffff", 0.45));
    scales.addColorStop(1, mix(color, "#0f3f78", 0.45));
    g.fillStyle = scales;
    g.beginPath();
    g.moveTo(10, 0);
    g.bezierCurveTo(6, -5.4, -2, -5, -7, 0);
    g.bezierCurveTo(-2, 5, 6, 5.4, 10, 0);
    g.fill();
    g.fillStyle = "#0b2347";
    g.beginPath();
    g.arc(6, -0.9, 1, 0, TAU);
    g.fill();
  }, 3);
  c.drawImage(canvas, x - 13 * size, y - 7 * size, 24 * size, 14 * size);
}

/** An old ship on its side: planks, portholes, broken masts, weed in the rigging. */
function wreck(g: Ctx, x: number, y: number, tone: string, light: string) {
  const r = dice(17);
  g.save();
  g.translate(x, y);
  g.rotate(-0.13);
  g.lineCap = "round";
  // Masts and torn sails behind the hull.
  for (const [mx, h, lean] of [[-52, 138, -8], [28, 96, 10]]) {
    g.strokeStyle = mix(tone, "#04162c", 0.35);
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(mx, -20);
    g.lineTo(mx + lean, -h);
    g.stroke();
    g.strokeStyle = withAlpha(light, 0.4);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(mx + 2, -20);
    g.lineTo(mx + lean + 2, -h);
    g.stroke();
    g.strokeStyle = mix(tone, "#04162c", 0.35);
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(mx + lean - 38, -h * 0.8 + 6);
    g.lineTo(mx + lean + 34, -h * 0.86);
    g.stroke();
    const cloth = g.createLinearGradient(mx - 30, 0, mx + 34, 0);
    cloth.addColorStop(0, mix(tone, "#04162c", 0.2));
    cloth.addColorStop(1, mix(tone, light, 0.36));
    g.fillStyle = cloth;
    g.beginPath();
    g.moveTo(mx + lean - 35, -h * 0.8 + 8);
    g.lineTo(mx + lean + 31, -h * 0.86 + 2);
    g.quadraticCurveTo(mx + lean + 40, -h * 0.6, mx + lean + 26, -h * 0.42);
    for (const [dx, dy] of [[14, 0.5], [8, 0.36], [-6, 0.46], [-14, 0.34], [-26, 0.44]]) g.lineTo(mx + lean + dx, -h * dy);
    g.quadraticCurveTo(mx + lean - 28, -h * 0.62, mx + lean - 35, -h * 0.8 + 8);
    g.fill();
    g.strokeStyle = withAlpha("#04162c", 0.3);
    g.lineWidth = 0.9;
    g.beginPath();
    for (const dx of [-20, -4, 12]) {
      g.moveTo(mx + lean + dx, -h * 0.83);
      g.quadraticCurveTo(mx + lean + dx + 6, -h * 0.64, mx + lean + dx + 2, -h * 0.5);
    }
    // Rigging down to the rail.
    for (const dx of [-54, -30, 34, 58]) {
      g.moveTo(mx + lean, -h * 0.96);
      g.lineTo(mx + dx, -26);
    }
    g.stroke();
  }
  const hull = () => {
    g.beginPath();
    g.moveTo(-150, -58);
    g.lineTo(-104, -52);
    g.quadraticCurveTo(-98, -28, -78, -27);
    g.lineTo(68, -24);
    g.quadraticCurveTo(98, -26, 142, -54);
    g.lineTo(172, -66);
    g.quadraticCurveTo(132, 18, 72, 46);
    g.quadraticCurveTo(-40, 62, -112, 40);
    g.quadraticCurveTo(-150, 0, -150, -58);
    g.closePath();
  };
  hull();
  const body = g.createLinearGradient(0, -60, 0, 50);
  body.addColorStop(0, mix(tone, light, 0.4));
  body.addColorStop(0.4, tone);
  body.addColorStop(1, mix(tone, "#04162c", 0.6));
  g.fillStyle = body;
  g.fill();
  g.save();
  g.clip();
  for (let k = 0; k < 11; k += 1) {
    // Planks follow the bend of the hull.
    for (const [o, color] of [[0, withAlpha("#04162c", 0.5)], [1.4, withAlpha(light, 0.26)]] as const) {
      g.strokeStyle = color;
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(-154, -50 + k * 10 + o);
      g.quadraticCurveTo(0, -16 + k * 9 + o, 176, -58 + k * 11 + o);
      g.stroke();
    }
  }
  for (let i = 0; i < 90; i += 1) {
    g.fillStyle = withAlpha(i % 2 ? "#04162c" : light, r(0.08, 0.26));
    g.fillRect(r(-150, 160), r(-54, 48), r(3, 14), r(0.8, 2.2));
  }
  // The hole that sank it, with ribs showing.
  g.fillStyle = mix(tone, "#020c1c", 0.8);
  g.beginPath();
  for (const [hx, hy] of [[10, -6], [24, -13], [35, -4], [50, -8], [58, 8], [46, 24], [32, 20], [20, 29], [8, 14]]) g.lineTo(hx, hy);
  g.fill();
  g.strokeStyle = mix(tone, light, 0.2);
  g.lineWidth = 3;
  for (const hx of [22, 34, 46]) {
    g.beginPath();
    g.moveTo(hx, -10);
    g.quadraticCurveTo(hx + 5, 6, hx - 1, 22);
    g.stroke();
  }
  g.restore();
  g.strokeStyle = withAlpha(light, 0.62);
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(-150, -58);
  g.lineTo(-104, -52);
  g.quadraticCurveTo(-98, -28, -78, -27);
  g.lineTo(68, -24);
  g.quadraticCurveTo(98, -26, 142, -54);
  g.lineTo(172, -66);
  g.stroke();
  g.strokeStyle = mix(tone, "#04162c", 0.2);
  g.lineWidth = 2;
  g.beginPath();
  for (let px = -70; px < 66; px += 13) {
    if (px > -10 && px < 20) continue;
    g.moveTo(px, -26);
    g.lineTo(px, -38);
    g.lineTo(px + 12, -38);
  }
  g.stroke();
  for (const px of [-122, -92, -62, -32, 82, 108]) {
    g.fillStyle = mix(tone, "#020c1c", 0.78);
    g.beginPath();
    g.arc(px, -4 - Math.abs(px) * 0.06, 6.4, 0, TAU);
    g.fill();
    g.strokeStyle = mix(tone, light, 0.55);
    g.lineWidth = 1.8;
    g.stroke();
  }
  // The reef has begun to take it.
  for (let i = 0; i < 13; i += 1) brain(g, -120 + i * 20 + r(-6, 6), 44 + r(-8, 6), r(9, 17), r(8, 14), mix(["#b85c86", "#d2875c", "#7c69b4", "#4f9a94"][i % 4], tone, 0.5));
  for (const px of [-134, -70, 122]) for (const a of [-2, -1.57, -1.1]) branches(g, px, -34, 13, a, 4, 2, mix("#d2875c", tone, 0.42), r);
  g.restore();
}

export const reef: Painted = {
  sky(c, offset, now, animate, place) {
    const shift = animate ? offset : 0;
    const t = animate ? now / 1000 : 2;
    const water = "#2391b8";
    const key = "reef";
    const sky = () => picture(`${key}|sky`, WIDTH, HEIGHT, (g) => {
      veil(g, [[0, mix(water, "#d9fff4", 0.72)], [0.12, mix(water, "#8cf0e2", 0.42)], [0.45, water], [1, mix(water, "#0a3a76", 0.66)]], 1);
      glow(g, 320, -30, 330, "#e9fff2", 0.62);
      // The surface from below.
      const web = maze("surface", 4, "#ffffff", "#ffffff", true);
      for (let y = 0; y < 60; y += 1) {
        g.globalAlpha = 0.6 * (1 - y / 60) ** 1.6;
        for (let x = -40; x < WIDTH; x += 260) g.drawImage(web, 0, y * 2.6, 160, 2.6, x, y, 260, 1);
      }
      g.globalAlpha = 1;
    });
    // The journey's water.
    backdrop(c, key, place, (g) => {
      g.drawImage(sky(), 0, 0, WIDTH, HEIGHT);
      veil(g, [[0, "#ffc46a"], [0.5, "rgba(240, 110, 100, 0.55)"], [1, "rgba(90, 40, 120, 0.35)"]], is(place, 1) * 0.72);
      veil(g, [[0, "#1a4a86"], [1, "#071a44"]], is(place, 2) * 0.78);
      veil(g, [[0, "#5f8a80"], [1, "#1d3f4a"]], is(place, 3) * 0.78);
      veil(g, [[0, "#141a58"], [0.6, "#0a0c34"], [1, "#1c1050"]], is(place, 4) * 0.88);
    });
    const dark = Math.max(is(place, 2) * 0.6, is(place, 3) * 0.7, is(place, 4) * 0.94);
    const far = mix(mix(water, "#0a3a76", 0.3), "#041238", dark * 0.7);
    // Distant ridges with arches and fans, sinking into the water of the stage.
    c.save();
    c.globalAlpha = 1 - is(place, 1) * 0.32 - Math.max(is(place, 2), is(place, 3)) * 0.78 - is(place, 4) * 0.88;
    strip(c, `${key}|far`, 960, 300, 270, shift * 0.1, (g) => {
      const r = dice(12);
      g.fillStyle = mix(water, "#0a3a76", 0.44);
      for (let i = 0; i < 8; i += 1) {
        const x = i * 120 + r(0, 40);
        const h = r(80, 200);
        g.beginPath();
        g.moveTo(x - r(60, 90), 274);
        g.bezierCurveTo(x - 50, 274 - h * 0.7, x - 34, 274 - h, x, 274 - h * 1.02);
        g.bezierCurveTo(x + 40, 274 - h, x + 40, 274 - h * 0.4, x + r(70, 110), 274);
        g.fill();
        for (let k = 0; k < 6; k += 1) {
          g.beginPath();
          g.arc(x + r(-34, 34), 274 - h * r(0.7, 1), r(9, 24), 0, TAU);
          g.fill();
        }
      }
    }, 1, 2);
    strip(c, `${key}|wreck`, 1500, 230, 340, shift * 0.16, (g) => wreck(g, 380, 232, mix("#8a6a52", water, 0.62), "#c8f4e8"), 1.5, 1, (canvas) => misted(canvas, 190, 340, water, 0.5));
    c.restore();
    // Light shafts sway and trade places.
    c.save();
    for (const i of [0, 1]) {
      const shafts = picture(`reef|shafts|${i}`, 640, 560, (g) => {
        const r = dice(i * 17 + 8);
        for (let k = 0; k < 8; k += 1) {
          const x = 180 + k * 62 + r(-20, 20);
          const w = r(8, 30);
          const beam = g.createLinearGradient(0, 0, 0, 560);
          beam.addColorStop(0, `rgba(226, 255, 236, ${r(0.3, 0.6)})`);
          beam.addColorStop(1, "rgba(160, 240, 240, 0)");
          g.fillStyle = beam;
          g.beginPath();
          g.moveTo(x, -4);
          g.lineTo(x + w, -4);
          g.lineTo(x + w * 2.4 - 190, 560);
          g.lineTo(x - 190 - w, 560);
          g.fill();
        }
      }, 0.5, 4);
      c.globalAlpha = (0.42 + 0.26 * Math.sin(t * 0.5 + i * Math.PI)) * (1 - dark);
      if (dark < 0.9) blit(c, shafts, -90 + Math.sin(t * 0.23 + i * 2) * 18, 0, 640, 560);
    }
    c.restore();
    // A manta crosses far away.
    if (!place) {
      const x = 560 - wrap(shift * 0.06 + (animate ? t * 9 : 260), 760);
      const flap = Math.sin(t * 1.3) * 10;
      c.fillStyle = withAlpha(far, 0.75);
      c.beginPath();
      c.moveTo(x - 24, 204);
      c.bezierCurveTo(x - 12, 196, x + 2, 178, x + 26, 164 + flap);
      c.bezierCurveTo(x + 17, 184, x + 17, 198, x + 30, 206);
      c.lineTo(x + 30, 210);
      c.bezierCurveTo(x + 16, 217, x + 14, 226, x + 21, 241 - flap);
      c.bezierCurveTo(x - 2, 232, x - 14, 220, x - 24, 212);
      c.quadraticCurveTo(x - 19, 208, x - 24, 204);
      c.fill();
      c.strokeStyle = withAlpha(far, 0.75);
      c.lineWidth = 2.6;
      c.lineCap = "round";
      c.beginPath();
      // Two horns at the mouth, one long tail.
      c.moveTo(x - 23, 204);
      c.quadraticCurveTo(x - 31, 203, x - 34, 206);
      c.moveTo(x - 23, 212);
      c.quadraticCurveTo(x - 31, 214, x - 34, 211);
      c.stroke();
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x + 28, 208);
      c.quadraticCurveTo(x + 52, 212 + flap * 0.2, x + 78, 206);
      c.stroke();
    }
    // Schools turn together; each fish keeps its own small beat.
    for (const [s, count, size, y0, speed, color] of [[1, 16, 0.62, 250, 0.16, "#a5e4ea"], [2, 13, 0.9, 400, 0.27, "#ffd36e"], [3, 11, 0.8, 318, 0.21, "#ff9a7a"]] as const) {
      const span = 860;
      const x0 = span - 160 - wrap(shift * speed + s * 330 - t * 10, span);
      c.save();
      c.globalAlpha = 1 - dark * 0.45;
      for (let i = 0; i < count; i += 1) {
        const a = rnd(i * 3 + s) * TAU;
        const d = Math.sqrt(rnd(i + s * 40));
        const x = x0 + Math.cos(a) * d * 78 + Math.sin(t * 1.2 + i) * 4;
        const y = y0 + Math.sin(a) * d * 34 + Math.sin(t * 0.8 + x / 60) * 10;
        if (x > -20 && x < WIDTH + 20) reefFish(c, x, y, size * (0.8 + rnd(i + 9) * 0.4), Math.sin(t * 9 + i * 2) > 0 ? 1 : 0, color);
      }
      c.restore();
    }
    // Kelp bends with the swell.
    const kelp = mix(mix(water, "#12502f", 0.66), "#041a30", dark * 0.6);
    const kelpShift = shift * 0.24;
    const first = Math.floor(kelpShift / 118);
    for (let i = first; i < first + 6; i += 1) {
      const tone = mix(kelp, "#7fb06a", 0.08 + rnd(i + 8) * 0.22);
      const x = i * 118 - kelpShift + rnd(i + 2) * 50 - 20;
      const h = 190 + rnd(i * 3) * 200;
      const at = (u: number): [number, number] => [x + Math.sin(t * 0.7 + u * 3.2 + i) * 20 * u, GROUND - h * u];
      c.strokeStyle = tone;
      c.lineWidth = 3.4;
      c.beginPath();
      for (let u = 0; u <= 1.01; u += 0.1) c.lineTo(...at(u));
      c.stroke();
      c.fillStyle = tone;
      c.beginPath();
      for (let k = 1; k < 24; k += 1) {
        const u = k / 23;
        const [px, py] = at(u);
        const side = k % 2 ? 1 : -1;
        const size = 46 * (1 - u * 0.5);
        const tip = Math.sin(t * 0.9 + k + i) * 6;
        c.moveTo(px, py);
        c.quadraticCurveTo(px + side * size * 0.5, py - size * 0.75, px + side * size * 0.9 + tip, py - size * 0.85);
        c.quadraticCurveTo(px + side * size * 0.75, py - size * 0.12, px, py);
      }
      c.fill();
    }
    c.save();
    c.globalAlpha = 1 - dark * 0.35;
    strip(c, `${key}|mid`, 1080, 380, 190, shift * 0.4, (g) => {
      const r = dice(31);
      const base = mix(water, "#0b2f68", 0.62);
      g.lineCap = "round";
      for (let i = 0; i < 9; i += 1) {
        const x = i * 120 + r(0, 30);
        const tone = ["#b85c86", "#d2875c", "#7c69b4", "#4f9a94"][i % 4];
        g.fillStyle = base;
        g.beginPath();
        g.ellipse(x, 196, r(66, 94), r(34, 66), 0, 0, TAU);
        g.fill();
        // Low mounds of coral keep the reef closed between the big heads.
        for (let k = 0; k < 4; k += 1) brain(g, x - 60 + k * 32 + r(-8, 8), 186 + r(-10, 4), r(13, 22), r(11, 17), mix(["#b85c86", "#d2875c", "#7c69b4", "#4f9a94"][(i + k) % 4], base, 0.62));
        if (i % 3 === 0) {
          // Sea fan: a flat net of fine branches.
          for (let k = -5; k <= 5; k += 1) branches(g, x + k * 1.4, 160, r(20, 28), -Math.PI / 2 + k * 0.2, 2.6, 2, mix(tone, base, 0.42), r);
        } else if (i % 3 === 1) {
          for (const q of [-26, 4, 32]) brain(g, x + q, 164 + Math.abs(q) * 0.4, r(20, 32), r(17, 26), mix(tone, base, 0.48));
        } else {
          for (const a of [-2.1, -1.57, -1]) branches(g, x, 178, 32, a, 9, 2, mix(tone, base, 0.45), r);
          tubes(g, x + 44, 172, 30, mix(tone, base, 0.4), r);
        }
      }
    }, 2, 1);
    c.restore();
    veil(c, [[0, withAlpha(water, 0)], [1, withAlpha(water, 0.42 * (1 - dark))]], 1, "source-over", 430, GROUND - 430);
    if (is(place, 2)) sparksOf(c, 60, shift * 4, now, animate, is(place, 2), "#8ff5ff", GROUND);
    if (is(place, 4)) {
      // The deep: jellies that carry their own light.
      const w = is(place, 4);
      sparksOf(c, 70, shift * 4, now, animate, w, "#b7a5ff", GROUND);
      for (let i = 0; i < 4; i += 1) {
        const x = 540 - wrap(shift * 0.18 + i * 170 + rnd(i) * 60, 640);
        const y = 130 + rnd(i + 6) * 300 + Math.sin(t * 0.8 + i) * 14;
        const pulse = 1 + Math.sin(t * 2 + i * 1.7) * 0.08;
        const size = 17 + rnd(i + 2) * 12;
        const color = i % 2 ? "#ff9fe0" : "#7fe9ff";
        c.save();
        c.globalAlpha = w * 0.85;
        glow(c, x, y, size * 3, color, 0.5);
        c.strokeStyle = withAlpha(color, 0.6);
        c.lineWidth = 1.2;
        c.beginPath();
        for (let k = -3; k <= 3; k += 1) {
          c.moveTo(x + k * size * 0.24, y);
          c.bezierCurveTo(x + k * size * 0.3 + Math.sin(t * 2 + k) * 5, y + size, x + k * size * 0.2, y + size * 1.7, x + k * size * 0.3 + Math.sin(t * 1.5 + k) * 6, y + size * 2.4);
        }
        c.stroke();
        c.fillStyle = withAlpha(mix(color, "#ffffff", 0.45), 0.6);
        c.beginPath();
        c.moveTo(x - size * pulse, y + 2);
        c.bezierCurveTo(x - size * pulse, y - size * 1.35, x + size * pulse, y - size * 1.35, x + size * pulse, y + 2);
        c.quadraticCurveTo(x, y - size * 0.3, x - size * pulse, y + 2);
        c.fill();
        c.restore();
      }
    }
  },
  ground(c, offset, now, animate) {
    const h = HEIGHT - GROUND;
    const sand = "#e6d3a0";
    strip(c, "reef|ground", 960, GROUND, h, offset, (g) => {
      const r = dice(55);
      // Ripples the current left: a soft shadow with a lit crest.
      for (let row = 0; row < 6; row += 1)
        for (const [dy, color] of [[0, "rgba(30, 84, 116, 0.3)"], [-2, "rgba(255, 250, 220, 0.4)"]] as const) {
          g.strokeStyle = color;
          g.lineWidth = 1.4 + row * 0.35;
          g.beginPath();
          for (let x = 0; x <= 960; x += 8) g.lineTo(x, 9 + row * 11 + dy + Math.sin((x / 960) * TAU * (9 - row) + row * 2) * (1.6 + row * 0.5) + Math.sin((x / 960) * TAU * 23 + row) * 1.1);
          g.stroke();
        }
      for (let i = 0; i < 260; i += 1) {
        g.fillStyle = i % 2 ? "rgba(255, 252, 230, 0.5)" : "rgba(40, 80, 110, 0.4)";
        g.fillRect(r(0, 960), r(5, h), r(0.6, 1.6), r(0.6, 1.4));
      }
      for (let i = 0; i < 15; i += 1) {
        const x = i * 64 + r(0, 34);
        const y = r(20, 52);
        const size = r(6, 10);
        glow(g, x - 2, y + size * 0.6, size * 1.6, "#1d4f78", 0.6, 1.6);
        if (i % 4 === 0) {
          // Starfish.
          g.fillStyle = "#e0694a";
          g.strokeStyle = "#ffc59a";
          g.lineWidth = 1;
          g.beginPath();
          for (let k = 0; k < 5; k += 1) {
            const a = (k / 5) * TAU + i;
            const n = a + TAU / 10;
            g.quadraticCurveTo(x + Math.cos(a - 0.2) * size * 1.2, y + Math.sin(a - 0.2) * size * 0.75, x + Math.cos(a) * size * 1.35, y + Math.sin(a) * size * 0.85);
            g.quadraticCurveTo(x + Math.cos(a + 0.2) * size * 1.2, y + Math.sin(a + 0.2) * size * 0.75, x + Math.cos(n) * size * 0.5, y + Math.sin(n) * size * 0.32);
          }
          g.closePath();
          g.fill();
          g.stroke();
        } else if (i % 4 === 2) {
          // Scallop shell.
          g.fillStyle = i % 8 === 2 ? "#f2c1b6" : "#e9e0cc";
          g.beginPath();
          g.moveTo(x, y + size * 0.6);
          for (let k = 0; k <= 8; k += 1) {
            const a = Math.PI + (k / 8) * Math.PI;
            g.lineTo(x + Math.cos(a) * size * (k % 2 ? 1.1 : 1), y + Math.sin(a) * size * (k % 2 ? 0.95 : 0.86));
          }
          g.closePath();
          g.fill();
          g.strokeStyle = "rgba(140, 74, 90, 0.6)";
          g.lineWidth = 0.8;
          g.beginPath();
          for (let k = 1; k < 8; k += 1) {
            const a = Math.PI + (k / 8) * Math.PI;
            g.moveTo(x, y + size * 0.6);
            g.lineTo(x + Math.cos(a) * size * 0.94, y + Math.sin(a) * size * 0.8);
          }
          g.stroke();
        } else {
          for (const [dx, s] of [[0, 1], [size * 1.1, 0.6]]) {
            const stone = g.createRadialGradient(x + dx + 2, y - size * s * 0.4, 0, x + dx, y, size * s * 1.2);
            stone.addColorStop(0, "#c9d2cc");
            stone.addColorStop(1, "#446684");
            g.fillStyle = stone;
            g.beginPath();
            g.ellipse(x + dx, y, size * s * 1.15, size * s * 0.72, 0, 0, TAU);
            g.fill();
          }
        }
      }
      g.fillStyle = "#fffbe2";
      g.fillRect(0, 0, 960, 2.6);
    }, 2, 1, undefined, (g) => {
      const bed = g.createLinearGradient(0, 0, 0, h);
      bed.addColorStop(0, sand);
      bed.addColorStop(0.4, mix(sand, "#5d9aa8", 0.34));
      bed.addColorStop(1, mix(sand, "#1c5a86", 0.72));
      g.fillStyle = bed;
      g.fillRect(0, 0, 960, h);
    });
    // Light through the waves plays over the sand.
    const web = maze("surface", 4, "#ffffff", "#ffffff", true);
    c.save();
    c.globalCompositeOperation = "screen";
    c.globalAlpha = 0.3;
    c.beginPath();
    c.rect(0, GROUND + 2, WIDTH, h);
    c.clip();
    for (let x = -wrap(offset + (animate ? now / 60 : 0), 160); x < WIDTH; x += 160) c.drawImage(web, x, GROUND, 160.5, h);
    c.restore();
  },
  front(c, now, animate, full, place) {
    const t = animate ? now / 1000 : 3;
    c.save();
    c.lineWidth = 1.2;
    for (let i = 0; i < 12; i += 1) {
      const size = 1.6 + rnd(i + 4) * 3.4;
      const y = GROUND - wrap(rnd(i) * GROUND + t * (26 + size * 9), GROUND);
      const x = wrap(rnd(i + 20) * 500 - t * 24 + Math.sin(t * 2 + i) * 5, 500) - 10;
      c.strokeStyle = "rgba(236, 255, 255, 0.62)";
      c.fillStyle = "rgba(210, 248, 255, 0.16)";
      c.beginPath();
      c.arc(x, y, size, 0, TAU);
      c.fill();
      c.stroke();
      c.fillStyle = "rgba(255, 255, 255, 0.85)";
      c.fillRect(x + size * 0.2, y - size * 0.6, size * 0.34, size * 0.34);
    }
    c.restore();
    wash(c, place, { 1: ["#ffdca0", "#f0a8a0", 0.45], 2: ["#86a5e0", "#6f88cc", 0.42], 3: ["#a0bdb0", "#86a4a6", 0.45], 4: ["#9a8fe6", "#8c7fdc", 0.4] });
    const storm = is(place, 3);
    if (storm && animate) {
      // The swell drives sand and torn weed past.
      c.save();
      c.strokeStyle = "#e8ecca";
      c.lineCap = "round";
      c.globalAlpha = storm * 0.5;
      c.lineWidth = 1.5;
      c.beginPath();
      for (let i = 0; i < (full ? 56 : 26); i += 1) {
        const speed = 180 + rnd(i + 2) * 200;
        const x = wrap(rnd(i) * 560 - t * speed, 560) - 40;
        const y = rnd(i + 9) * GROUND + Math.sin(t * 1.6 + x / 70 + i) * 16;
        c.moveTo(x, y);
        c.lineTo(x + 5 + speed * 0.03, y - Math.cos(t * 1.6 + x / 70 + i) * 2);
      }
      c.stroke();
      c.restore();
      if (full) sheet(c, "#d6fff0", storm, now);
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Ink Scroll: brush, water and one red on a long sheet of paper
// ---------------------------------------------------------------------------------------------

export const INK = "#24211f";
const PAPER = "#eee2c8";
const VERMILION = "#b93a22";

/** Mountains as one loaded brush lays them: dark along the ridge, thinning into mist below. */
function peaks(g: Ctx, span: number, floor: number, seed: number, count: number, low: number, high: number, tone: string, strength: number, detail: number) {
  const r = dice(seed);
  const list = Array.from({ length: count }, (_, i) => ({ x: ((i + r(0.15, 0.85)) / count) * span, h: r(low, high), w: r(46, 104), lean: r(-0.28, 0.28) }));
  const ridge = (x: number) => {
    let top = low * 0.35;
    for (const p of list) {
      const d = wrap(x - p.x + span / 2, span) - span / 2;
      const u = Math.abs(d) / (p.w * (d > 0 ? 1 + p.lean : 1 - p.lean));
      // Steep shoulders with a rounded head, the way old peaks are painted.
      if (u < 1.9) top = Math.max(top, p.h * (1 / (1 + u ** 3.2 * 1.6)));
    }
    const a = (x / span) * TAU;
    return floor - top - Math.sin(a * 31) * 2.4 - Math.sin(a * 57 + 1) * 1.8 - Math.sin(a * 13 + 2) * 4;
  };
  for (let x = 0; x < span; x += 1) {
    const y = ridge(x);
    const a = (x / span) * TAU;
    const load = strength * (0.76 + 0.24 * Math.sin(a * 5 + seed) * Math.sin(a * 11));
    const fall = Math.min(floor - y, 120 + 34 * Math.sin(a * 7 + seed));
    const ink = g.createLinearGradient(0, y, 0, y + fall);
    ink.addColorStop(0, withAlpha(tone, load));
    ink.addColorStop(0.05, withAlpha(tone, load * 0.72));
    ink.addColorStop(0.4, withAlpha(tone, load * 0.36));
    ink.addColorStop(1, withAlpha(tone, 0));
    g.fillStyle = ink;
    g.fillRect(x, y, 1, fall);
  }
  if (!detail) return;
  g.lineCap = "round";
  // Dry strokes follow the slopes; clustered dots are trees on the ridges.
  for (let i = 0; i < count * 44; i += 1) {
    const p = list[i % count];
    const x = p.x + r(-1, 1) * p.w * 0.85;
    const y = ridge(x) + r(4, 74);
    const side = x > p.x ? 1 : -1;
    const length = r(10, 30);
    g.strokeStyle = withAlpha(tone, r(0.08, 0.36) * detail);
    g.lineWidth = r(0.5, 2);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + side * 2, y + length * 0.5, x + side * length * 0.42, y + length);
    g.stroke();
  }
  for (let i = 0; i < count * 5; i += 1) {
    const cx = list[i % count].x + r(-1, 1) * 84;
    for (let k = 0; k < 9; k += 1) {
      const x = cx + r(-12, 12);
      g.fillStyle = withAlpha(tone, r(0.35, 0.8) * detail);
      g.beginPath();
      g.ellipse(x, ridge(x) + r(-3, 5), r(1.4, 3.4), r(0.9, 1.9), 0, 0, TAU);
      g.fill();
    }
  }
}

/** A leaning pine: one bent trunk and flat fans of needles. */
function pineTree(g: Ctx, x: number, base: number, h: number, lean: number, tone: string, r: (a?: number, b?: number) => number) {
  const at = (t: number): [number, number] => [x + lean * h * (t * t) + Math.sin(t * 5) * h * 0.04, base - h * t];
  g.lineCap = "round";
  g.strokeStyle = tone;
  for (let i = 0; i < 12; i += 1) {
    g.lineWidth = h * 0.055 * (1 - i / 14);
    g.globalAlpha = 0.85;
    g.beginPath();
    g.moveTo(...at(i / 12));
    g.lineTo(...at((i + 1) / 12));
    g.stroke();
  }
  for (const [t, side, reach] of [[0.48, 1, 0.46], [0.58, -1, 0.42], [0.72, 1, 0.38], [0.82, -1, 0.3], [0.98, 0.3, 0.16]]) {
    const [bx, by] = at(t);
    const ex = bx + side * h * reach;
    g.globalAlpha = 0.8;
    g.lineWidth = h * 0.02;
    g.beginPath();
    g.moveTo(bx, by);
    g.quadraticCurveTo(bx + side * h * reach * 0.5, by - h * 0.06, ex, by - h * 0.015);
    g.stroke();
    for (let k = 0; k < 7; k += 1) {
      const cx = bx + (ex - bx) * (0.4 + k * 0.1);
      const cy = by - h * 0.02 + r(-2, 2);
      glow(g, cx, cy - h * 0.03, h * 0.1, tone, 0.34, 1.7);
      g.lineWidth = 0.75;
      g.globalAlpha = 0.72;
      g.beginPath();
      for (let n = 0; n < 11; n += 1) {
        const a = -Math.PI + (n / 10) * Math.PI;
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * h * 0.1, cy + Math.sin(a) * h * 0.085);
      }
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}

export const inkScroll: Painted = {
  sky(c, offset, now, animate, place) {
    const shift = animate ? offset : 0;
    const t = animate ? now / 1000 : 2;
    const pigment = "#4d5a60";
    const key = "ink";
    const sky = () => picture(`${key}|sky`, WIDTH, HEIGHT, (g) => {
      g.fillStyle = PAPER;
      g.fillRect(0, 0, WIDTH, HEIGHT);
      const r = dice(2);
      for (let i = 0; i < 40; i += 1) glow(g, r(0, WIDTH), r(0, HEIGHT), r(40, 130), i % 2 ? "#fdf5e0" : "#d3bd92", 0.2, 1.5);
      // Wet washes of sky, let run.
      for (let i = 0; i < 26; i += 1) glow(g, r(-40, 520), r(-10, 130), r(30, 80), pigment, 0.1, 2.6);
    }, 1);
    const [, w1, w2, w3, w4] = [0, 1, 2, 3, 4].map((stage) => is(place, stage));
    const [sx, sy] = [352, 186];
    backdrop(c, key, place, (g) => {
      const [d1, d2, d3, d4] = [1, 2, 3, 4].map((stage) => is(place, stage));
      g.drawImage(sky(), 0, 0, WIDTH, HEIGHT);
      if (d1) {
        const dusk = picture("ink|dusk", WIDTH, GROUND, (d) => {
          const r = dice(14);
          for (let i = 0; i < 70; i += 1) glow(d, r(-40, 520), 90 + r(0, 420), r(40, 110), i % 3 ? "#d8653e" : "#e8a052", 0.13, 2.4);
        }, 0.5);
        g.save();
        g.globalAlpha = d1;
        g.drawImage(dusk, 0, 0, WIDTH, GROUND);
        g.restore();
      }
      veil(g, [[0, "#3d4a66"], [0.6, "#77839a"], [1, "#a9ada6"]], d2 * 0.92);
      veil(g, [[0, "#4b4c50"], [0.55, "#8f8f8c"], [1, "#cfc6b0"]], d3 * 0.82);
      veil(g, [[0, "#1d2040"], [0.6, "#474878"], [1, "#8d86a4"]], d4 * 0.96);
    });
    // The sun is a single touch of red; by night the bare paper is the moon.
    const disc = (color: string, alpha: number, r: number) => {
      if (alpha <= 0) return;
      const canvas = picture(`ink|disc|${color}`, 120, 120, (g) => {
        const d = dice(6);
        g.fillStyle = color;
        g.beginPath();
        for (let i = 0; i < 60; i += 1) {
          const a = (i / 60) * TAU;
          g.lineTo(60 + Math.cos(a) * (42 + d(-0.7, 0.7)), 60 + Math.sin(a) * (42 + d(-0.7, 0.7)));
        }
        g.closePath();
        g.globalAlpha = 0.86;
        g.fill();
        g.clip();
        for (let i = 0; i < 26; i += 1) glow(g, d(18, 102), d(18, 102), d(8, 26), i % 2 ? mix(color, "#ffffff", 0.3) : mix(color, "#5a1408", 0.2), 0.24, 1.6);
        g.globalAlpha = 0.6;
        g.strokeStyle = mix(color, "#5a1408", 0.25);
        g.lineWidth = 2;
        g.stroke();
      });
      c.save();
      c.globalAlpha = alpha;
      c.drawImage(canvas, sx - (60 * r) / 42, sy - (60 * r) / 42, (120 * r) / 42, (120 * r) / 42);
      c.restore();
    };
    const night = Math.min(1, w2 + w4);
    disc(VERMILION, (1 - night) * (1 - w3 * 0.75), 38 + w1 * 14);
    disc("#f3ead2", night, 38);
    if (w4) sparksOf(c, 130, shift, now, animate, w4, "#fff8e2", 400);
    if (w2) sparksOf(c, 40, shift, now, animate, w2 * 0.8, "#fff8e2", 330);
    // A line of geese.
    c.strokeStyle = withAlpha(night ? "#f3ead2" : INK, 0.75);
    c.lineWidth = 1.5;
    c.lineCap = "round";
    c.beginPath();
    const flock = 560 - wrap(shift * 0.05 + (animate ? t * 7 : 330), 700);
    for (let i = 0; i < 7; i += 1) {
      const x = flock + Math.abs(i - 2) * 15;
      const y = 262 + (i - 2) * 9 + Math.sin(t + i) * 2;
      const flap = Math.sin(t * 5 + i * 0.9) * 2.6;
      c.moveTo(x - 6, y - 2 - flap);
      c.quadraticCurveTo(x - 2, y - 2, x, y);
      c.quadraticCurveTo(x + 2, y - 2, x + 6, y - 2 - flap);
    }
    c.stroke();
    strip(c, `${key}|far`, 1000, 150, 420, shift * 0.06, (g) => peaks(g, 1000, 420, 5, 7, 130, 330, mix(pigment, "#8f9aa0", 0.4), 0.42, 0));
    const mist = (y: number, drift: number) =>
      strip(c, "ink|mist", 900, y, 200, drift, (g) => {
        const r = dice(8);
        for (let i = 0; i < 46; i += 1) glow(g, r(0, 900), r(60, 190), r(26, 60), "#f3e9d2", 0.36, 3);
      }, 0.5);
    mist(370, shift * 0.1 + t * 3);
    strip(c, `${key}|mid`, 1200, 210, 360, shift * 0.14, (g) => {
      peaks(g, 1200, 360, 11, 6, 110, 270, mix(pigment, INK, 0.42), 0.74, 1);
      // A waterfall is paper left bare between two strokes.
      for (const x of [262, 846]) {
        for (let k = 0; k < 9; k += 1) {
          const fall = g.createLinearGradient(0, 196, 0, 330);
          fall.addColorStop(0, "rgba(246, 238, 218, 0)");
          fall.addColorStop(0.2, "rgba(246, 238, 218, 0.8)");
          fall.addColorStop(1, "rgba(246, 238, 218, 0)");
          g.strokeStyle = fall;
          g.lineWidth = 1 + (k % 3) * 0.6;
          g.beginPath();
          g.moveTo(x + k * 0.7, 196);
          g.quadraticCurveTo(x + k * 1.2 + 4, 246, x + k * 1.9 - 2, 330);
          g.stroke();
        }
      }
    });
    mist(410, shift * 0.2 + 300 + t * 4);
    strip(c, `${key}|near`, 1300, 390, 180, shift * 0.32, (g) => {
      const r = dice(71);
      peaks(g, 1300, 180, 27, 8, 40, 92, mix(pigment, INK, 0.62), 0.8, 0.9);
      for (const [x, h, lean] of [[120, 120, 0.3], [420, 88, -0.35], [476, 112, 0.22], [800, 126, -0.28], [1090, 96, 0.34]]) pineTree(g, x, 172, h, lean, mix(pigment, INK, 0.75), r);
      // A small boat rests on the water between the banks.
      for (const x of [640, 1215]) {
        g.strokeStyle = INK;
        g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(x - 26, 146);
        g.quadraticCurveTo(x, 160, x + 28, 143);
        g.stroke();
        g.fillStyle = withAlpha(INK, 0.75);
        g.beginPath();
        g.moveTo(x - 11, 150);
        g.quadraticCurveTo(x - 2, 131, x + 12, 149);
        g.fill();
        g.lineWidth = 0.8;
        g.beginPath();
        for (let k = 0; k < 4; k += 1) {
          g.moveTo(x - 34 + k * 9, 160 + k * 3.4);
          g.lineTo(x + 26 - k * 5, 160 + k * 3.4);
        }
        g.stroke();
      }
    });
    if (w3) {
      // Storm: a broad wet brush dragged across the top.
      c.save();
      c.globalAlpha = w3;
      strip(c, "ink|storm", 800, -30, 230, shift * 0.16, (g) => {
        const r = dice(19);
        for (let i = 0; i < 90; i += 1) glow(g, r(0, 800), r(0, 1) ** 1.6 * 160 + 20, r(24, 56), i % 4 ? "#26272b" : "#6c6c6c", 0.4, 2.4);
      }, 0.5);
      c.restore();
    }
  },
  ground(c, offset) {
    const pigment = "#5a5f56";
    strip(c, "ink|ground", 960, GROUND, HEIGHT - GROUND, offset, (g) => {
      const r = dice(33);
      for (let i = 0; i < 80; i += 1) glow(g, r(0, 960), r(4, 34), r(10, 34), pigment, 0.3, 2.6);
      // Bank stones: a dark contour, a wash inside, bare paper on top.
      for (let i = 0; i < 17; i += 1) {
        const x = i * 56 + r(0, 30);
        const w = r(14, 32);
        const h = r(9, 18);
        const y = 44 + r(-4, 6);
        g.beginPath();
        g.moveTo(x - w, y);
        g.bezierCurveTo(x - w, y - h * 0.9, x - w * 0.4, y - h * 1.3, x, y - h);
        g.bezierCurveTo(x + w * 0.6, y - h * 1.1, x + w, y - h * 0.4, x + w, y);
        g.fillStyle = mix("#e6d7b6", pigment, 0.3);
        g.fill();
        g.strokeStyle = withAlpha(INK, 0.8);
        g.lineWidth = r(1.2, 2.6);
        g.stroke();
        g.strokeStyle = withAlpha(INK, 0.35);
        g.lineWidth = 0.9;
        g.beginPath();
        for (let k = 0; k < 5; k += 1) {
          const lx = x - w * 0.6 + k * w * 0.3;
          g.moveTo(lx, y - h * r(0.4, 0.8));
          g.lineTo(lx + w * 0.2, y - 1);
        }
        g.stroke();
      }
      for (let i = 0; i < 34; i += 1) {
        const x = r(0, 960);
        for (let k = 0; k < 5; k += 1) {
          blade(g, x + k * 2, r(24, 40), r(10, 18), 0.9, -Math.PI / 2 + (k - 2) * 0.28, r(-2, 2));
          g.fillStyle = withAlpha(INK, r(0.4, 0.85));
          g.fill();
        }
      }
      // The bank is one stroke whose upper edge is exactly the ground.
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(960, 0);
      for (let x = 960; x >= 0; x -= 6) g.lineTo(x, 4.6 + Math.sin((x / 960) * TAU * 7) * 1.7 + (x === 0 || x === 960 ? 0 : rnd(x) * 1.5));
      g.fill();
      for (let i = 0; i < 150; i += 1) {
        g.fillStyle = withAlpha(i % 3 ? INK : "#e6d7b6", 0.6);
        g.fillRect(r(0, 960), r(2.4, 8), r(8, 40), r(0.4, 1));
      }
      // The scroll's woven silk mount.
      g.fillStyle = "#5d4a38";
      g.fillRect(0, 54, 960, 16);
      g.strokeStyle = "rgba(226, 196, 140, 0.34)";
      g.lineWidth = 0.8;
      g.beginPath();
      for (let x = 0; x < 960; x += 8) {
        g.moveTo(x, 63);
        g.lineTo(x + 4, 58.5);
        g.lineTo(x + 8, 63);
        g.lineTo(x + 4, 67.5);
        g.closePath();
      }
      g.stroke();
      g.fillStyle = "#c9a566";
      g.fillRect(0, 54, 960, 1.4);
    }, 2, 1, undefined, (g) => {
      g.fillStyle = "#e6d7b6";
      g.fillRect(0, 0, 960, 70);
    });
  },
  front(c, now, animate, full, place) {
    wash(c, place, { 1: ["#f7c39a", "#f2b083", 0.42], 2: ["#a9b4cc", "#b6bccb", 0.42], 3: ["#b9b9b8", "#c7c4ba", 0.45], 4: ["#a9a2d0", "#b7aecb", 0.42] });
    if (is(place, 3) && animate) {
      rain(c, INK, 1.1, is(place, 3), now, full);
      if (full) sheet(c, "#fff6dc", is(place, 3), now);
    }
    // Fibres of the sheet run through everything painted on it.
    blit(c, picture("ink|paper", WIDTH, HEIGHT, (g) => {
      const r = dice(4);
      for (let i = 0; i < 2600; i += 1) {
        const x = r(0, WIDTH);
        const y = r(0, HEIGHT);
        const a = r(-0.5, 0.5);
        g.strokeStyle = `rgba(132, 104, 66, ${r(0.03, 0.12)})`;
        g.lineWidth = r(0.3, 0.7);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * r(3, 10), y + Math.sin(a) * 8);
        g.stroke();
      }
    }, 1.5), 0, 0, WIDTH, HEIGHT);
  },
};

/** Landscapes with a painting of their own; the others are drawn from the shapes in flutter-scenes.ts. */
export const PAINTED: Record<string, Painted | undefined> = { "moonlit-garden": garden, reef, "ink-peaks": inkScroll, ...LANDS };
