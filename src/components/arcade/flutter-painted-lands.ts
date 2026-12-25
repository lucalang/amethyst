import { mix, withAlpha } from "./engine";
import { GROUND, HEIGHT, WIDTH } from "./flutter-base";
import { blade, dice, glow, gnarl, heaven, land, picture, rain, rnd, rocky, rounded, sheet, shingles, sparksOf, stones, strip, TAU, wash, wrap, type AddLamp, type Air, type Ctx, type Dice, type Painted } from "./flutter-paint";

/** Four of Flutter's painted sceneries: a haunted manor, a clockwork city, a sakura festival and a dragon's volcano. */

const DEEP = HEIGHT - GROUND;

// ---------------------------------------------------------------------------------------------
// Parts of buildings
// ---------------------------------------------------------------------------------------------

/** A round tower with a tall pointed roof, a cornice and windows. `cx` is its middle, `base` its foot. */
function tower(g: Ctx, cx: number, base: number, half: number, top: number, roof: number, wall: string, tiles: string, r: Dice, lamp: AddLamp, windows: number, row = 7) {
  stones(g, cx - half, top, half * 2, base - top, wall, row, r);
  for (let i = 0; i < windows; i += 1) lamp(cx - half * 0.26, top + 16 + i * 34, half * 0.52, half * 1.05);
  // Cornice on small brackets.
  g.fillStyle = mix(wall, "#fff0dc", 0.22);
  g.fillRect(cx - half - 4, top - 4, half * 2 + 8, 5);
  g.fillStyle = mix(wall, "#06030e", 0.6);
  g.fillRect(cx - half - 4, top + 1, half * 2 + 8, 2);
  for (let x = cx - half; x < cx + half; x += 5) g.fillRect(x, top + 2, 2.4, 5);
  const eave = half + 9;
  g.beginPath();
  g.moveTo(cx, roof);
  g.quadraticCurveTo(cx + half * 0.34, top - (top - roof) * 0.34, cx + eave, top - 2);
  g.quadraticCurveTo(cx, top + 5, cx - eave, top - 2);
  g.quadraticCurveTo(cx - half * 0.34, top - (top - roof) * 0.34, cx, roof);
  shingles(g, cx - eave, roof, eave * 2, top - roof + 6, tiles, 6, r);
  g.strokeStyle = mix(tiles, "#ffe9c8", 0.4);
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(cx, roof + 2);
  g.lineTo(cx, roof - 17);
  g.stroke();
  g.fillStyle = mix(tiles, "#ffe9c8", 0.5);
  g.beginPath();
  g.arc(cx, roof - 5, 2.3, 0, TAU);
  g.fill();
}

/** A house front with a steep gable, a round window under it and rows of lit windows. */
function gable(g: Ctx, x: number, w: number, top: number, base: number, roof: number, wall: string, tiles: string, r: Dice, lamp: AddLamp, cols: number, rows: number, row = 7) {
  stones(g, x, top, w, base - top, wall, row, r);
  g.save();
  g.beginPath();
  g.moveTo(x, top + 1);
  g.lineTo(x + w / 2, roof + 6);
  g.lineTo(x + w, top + 1);
  g.clip();
  stones(g, x, roof, w, top - roof + 2, mix(wall, "#fff0dc", 0.05), row, r);
  g.restore();
  for (const side of [-1, 1]) {
    const cx = x + w / 2;
    g.beginPath();
    g.moveTo(cx, roof - 6);
    g.lineTo(cx + side * (w / 2 + 9), top + 7);
    g.lineTo(cx + side * (w / 2 + 3), top + 11);
    g.lineTo(cx, roof + 9);
    g.closePath();
    shingles(g, side < 0 ? cx - w / 2 - 9 : cx, roof - 6, w / 2 + 9, top - roof + 18, side < 0 ? mix(tiles, "#07040f", 0.3) : tiles, 5, r);
  }
  lamp(x + w / 2 - w * 0.09, roof + (top - roof) * 0.44, w * 0.18, w * 0.18, "#ffb24e", true);
  const gapX = w / cols;
  const gapY = (base - top - 12) / rows;
  for (let i = 0; i < cols; i += 1)
    for (let k = 0; k < rows; k += 1) {
      const ww = Math.min(9, gapX * 0.42);
      const hh = Math.min(ww * 1.9, gapY * 0.62);
      const wx = x + gapX * (i + 0.5) - ww / 2;
      const wy = top + 12 + gapY * k;
      if ((i * 5 + k * 3) % 7 !== 4) lamp(wx, wy, ww, hh);
      else {
        g.fillStyle = mix(wall, "#05030c", 0.75);
        g.fillRect(wx, wy, ww, hh);
      }
      g.fillStyle = mix(wall, "#fff0dc", 0.3);
      g.fillRect(wx - 2, wy + hh + 1, ww + 4, 1.6);
    }
}

function chimney(g: Ctx, x: number, y: number, w: number, h: number, tone: string, r: Dice) {
  stones(g, x, y, w, h, tone, 5, r);
  g.fillStyle = mix(tone, "#fff0dc", 0.25);
  g.fillRect(x - 2, y - 3, w + 4, 4);
  g.fillStyle = mix(tone, "#06030e", 0.6);
  g.fillRect(x + 1, y - 7, w * 0.3, 5);
  g.fillRect(x + w * 0.6, y - 7, w * 0.3, 5);
}

function smoke(c: Ctx, x: number, y: number, color: string, now: number, animate: boolean, size = 1) {
  if (x < -60 || x > WIDTH + 80) return;
  for (let i = 0; i < 7; i += 1) {
    const t = ((animate ? now / 4200 : 0.3) + i / 7) % 1;
    glow(c, x - t * 34 * size + Math.sin(t * 6 + i) * 4, y - t * 78 * size, (7 + t * 22) * size, color, 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08)), 1.2);
  }
}

// ---------------------------------------------------------------------------------------------
// Haunted Manor
// ---------------------------------------------------------------------------------------------

const MANOR: Air[] = [
  { stops: [[0, "#0d0a28"], [0.36, "#2c1d56"], [0.7, "#6d4888"], [1, "#b48aa6"]], disc: [338, 150, 54, "#f8e9c2", "#d8bd92"], moon: true, halo: "#ffdca6", stars: 0.7, cloud: ["#b991c0", "#21153f", 1], tint: "#ffffff", mist: "#8a6ea6", lamp: 0.9 },
  { stops: [[0, "#2a1038"], [0.34, "#7c2c4c"], [0.68, "#dd6c3e"], [1, "#f8bc68"]], disc: [338, 238, 50, "#ffdf98", "#ff9e4c"], halo: "#ffb45e", cloud: ["#ffa670", "#571f42", 1.3], tint: "#ffc4a4", mist: "#d07a52", lamp: 0.8 },
  { stops: [[0, "#040a22"], [0.4, "#102450"], [0.75, "#2f5482"], [1, "#6a9ab4"]], disc: [338, 150, 54, "#e6efff", "#a8bbdc"], moon: true, halo: "#a8c8ff", stars: 1, cloud: ["#7d9cc8", "#0d1a38", 0.8], tint: "#92aae6", mist: "#4e769c", lamp: 1 },
  { stops: [[0, "#12181b"], [0.4, "#2f3b3a"], [0.75, "#5d6e5e"], [1, "#96a482"]], halo: "#c8d8a8", cloud: ["#84958a", "#141b1d", 3], tint: "#9cb0a2", mist: "#6e806e", lamp: 1 },
  { stops: [[0, "#05030f"], [0.4, "#170d3a"], [0.75, "#40206e"], [1, "#8652a4"]], disc: [338, 150, 60, "#b9f0c8", "#3f7f8c"], moon: true, halo: "#8ff0c4", stars: 1, nebula: ["#7a3fd0", "#d25fb4", "#3f8fd0", "#58d0a8"], cloud: ["#a678d8", "#1c1040", 0.5], tint: "#ac98f4", mist: "#6c4ea0", lamp: 1 },
];

/** An iron fence with spear points and scrolls. */
function fence(g: Ctx, x: number, base: number, w: number, h: number, tone: string, r: Dice) {
  g.strokeStyle = tone;
  g.fillStyle = tone;
  g.lineCap = "round";
  for (const at of [0.26, 0.86]) {
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, base - h * (1 - at * 0.9));
    g.lineTo(x + w, base - h * (1 - at * 0.9));
    g.stroke();
  }
  for (let px = x; px <= x + w; px += 11) {
    const post = Math.round((px - x) / 11) % 6 === 0;
    const tall = h * (post ? 1.16 : 1) + r(-1.5, 1.5);
    g.lineWidth = post ? 3.6 : 1.9;
    g.beginPath();
    g.moveTo(px, base);
    g.lineTo(px + r(-0.8, 0.8), base - tall);
    g.stroke();
    g.beginPath();
    if (post) g.arc(px, base - tall - 3, 3.4, 0, TAU);
    else {
      g.moveTo(px, base - tall - 8);
      g.quadraticCurveTo(px + 3.4, base - tall - 2, px, base - tall + 1);
      g.quadraticCurveTo(px - 3.4, base - tall - 2, px, base - tall - 8);
    }
    g.fill();
    if (!post) {
      g.lineWidth = 1.1;
      g.beginPath();
      g.arc(px + 5.5, base - h * 0.66, 3.4, 0, TAU);
      g.stroke();
    }
  }
}

function grave(g: Ctx, x: number, base: number, size: number, kind: number, tone: string, r: Dice) {
  g.save();
  g.translate(x, base);
  g.rotate(r(-0.12, 0.12));
  const w = size * 0.62;
  g.beginPath();
  if (kind === 1) {
    // A ring cross.
    for (const [cx, cy, cw, ch] of [[-w * 0.17, -size * 1.3, w * 0.34, size * 1.32], [-w * 0.55, -size * 1.02, w * 1.1, size * 0.24]]) g.rect(cx, cy, cw, ch);
    g.moveTo(w * 0.42, -size * 0.9);
    g.arc(0, -size * 0.9, w * 0.42, 0, TAU);
    g.moveTo(w * 0.26, -size * 0.9);
    g.arc(0, -size * 0.9, w * 0.26, 0, TAU, true);
  } else {
    g.moveTo(-w / 2, 4);
    g.lineTo(-w / 2, -size * 0.7);
    if (kind === 2) g.lineTo(0, -size * 1.1);
    else g.bezierCurveTo(-w / 2, -size * 1.14, w / 2, -size * 1.14, w / 2, -size * 0.7);
    g.lineTo(w / 2, -size * 0.7);
    g.lineTo(w / 2, 4);
  }
  g.save();
  g.clip();
  g.fillStyle = tone;
  g.fillRect(-w, -size * 1.5, w * 2, size * 1.6);
  for (let i = 0; i < 60; i += 1) {
    g.fillStyle = i % 2 ? "rgba(255, 244, 226, 0.1)" : "rgba(8, 4, 18, 0.2)";
    g.beginPath();
    g.ellipse(r(-w, w), r(-size * 1.4, 4), r(1, 5), r(0.6, 2.4), r(0, 3), 0, TAU);
    g.fill();
  }
  rounded(g, -w / 2, -size * 1.4, w, size * 1.6, 0.55, 0.35);
  if (kind !== 1) {
    g.strokeStyle = "rgba(8, 4, 18, 0.55)";
    g.lineWidth = 1.2;
    g.beginPath();
    for (let k = 0; k < 3; k += 1) {
      g.moveTo(-w * 0.28, -size * (0.62 - k * 0.13));
      g.lineTo(w * (0.28 - (k % 2) * 0.12), -size * (0.62 - k * 0.13));
    }
    g.moveTo(w * 0.2, -size * 0.95);
    g.lineTo(w * 0.06, -size * 0.78);
    g.lineTo(w * 0.2, -size * 0.66);
    g.stroke();
  }
  // Moss climbs from the foot.
  for (let i = 0; i < 26; i += 1) glow(g, r(-w / 2, w / 2), 2 - r(0, 1) ** 2 * size * 0.5, r(2, 5), i % 2 ? "#5d7a4c" : "#2c4434", 0.6);
  g.restore();
  g.restore();
}

function pumpkin(g: Ctx, x: number, base: number, size: number, lamp: AddLamp) {
  glow(g, x, base, size * 1.5, "#06030e", 0.7, 1.6);
  for (const k of [-0.75, 0.75, -0.4, 0.4, 0]) {
    const body = g.createRadialGradient(x + k * size + size * 0.2, base - size * 0.9, 0, x + k * size * 0.8, base - size * 0.5, size * 0.95);
    body.addColorStop(0, "#f0a04c");
    body.addColorStop(0.6, "#c05c24");
    body.addColorStop(1, "#5a2030");
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(x + k * size * 0.72, base - size * 0.55, size * 0.42, size * (0.62 - Math.abs(k) * 0.12), 0, 0, TAU);
    g.fill();
  }
  g.strokeStyle = "#4f6238";
  g.lineWidth = size * 0.16;
  g.beginPath();
  g.moveTo(x, base - size * 1.1);
  g.quadraticCurveTo(x, base - size * 1.4, x + size * 0.24, base - size * 1.45);
  g.stroke();
  for (const side of [-1, 1]) lamp(x + side * size * 0.36 - size * 0.12, base - size * 0.82, size * 0.24, size * 0.24, "#ffcf58", true);
  lamp(x - size * 0.4, base - size * 0.44, size * 0.8, size * 0.2, "#ffcf58", true);
}

/** The house on its crag; `y` is the plateau it stands on. */
function manor(g: Ctx, x: number, y: number, r: Dice, lamp: AddLamp) {
  const wall = "#5a4a72";
  const tiles = "#33284e";
  g.beginPath();
  g.moveTo(x - 260, 470);
  g.bezierCurveTo(x - 210, 400, x - 186, 392, x - 166, y + 60);
  g.bezierCurveTo(x - 158, y + 24, x - 140, y + 6, x - 116, y);
  g.lineTo(x + 122, y);
  g.bezierCurveTo(x + 148, y + 10, x + 150, y + 40, x + 176, y + 58);
  g.bezierCurveTo(x + 204, y + 80, x + 214, 420, x + 280, 470);
  rocky(g, x - 260, y - 4, 540, 474 - y, "#40335c", r);
  chimney(g, x - 42, y - 176, 13, 40, wall, r);
  tower(g, x + 6, y, 20, y - 176, y - 292, wall, tiles, r, lamp, 3);
  chimney(g, x + 84, y - 128, 12, 50, wall, r);
  gable(g, x + 40, 74, y - 74, y, y - 118, mix(wall, "#120a22", 0.14), tiles, r, lamp, 3, 2);
  tower(g, x - 92, y, 17, y - 122, y - 214, mix(wall, "#120a22", 0.08), tiles, r, lamp, 3);
  gable(g, x - 74, 112, y - 92, y, y - 158, wall, tiles, r, lamp, 4, 2);
  // A turret hangs off the right corner.
  tower(g, x + 116, y - 26, 10, y - 84, y - 140, wall, tiles, r, lamp, 1, 5);
  g.fillStyle = mix(wall, "#06030e", 0.55);
  g.beginPath();
  g.moveTo(x + 106, y - 26);
  g.lineTo(x + 126, y - 26);
  g.lineTo(x + 112, y - 8);
  g.fill();
  // Door, porch and lantern.
  g.fillStyle = mix(wall, "#fff0dc", 0.2);
  g.beginPath();
  g.moveTo(x - 38, y - 34);
  g.lineTo(x - 18, y - 48);
  g.lineTo(x + 2, y - 34);
  g.fill();
  lamp(x - 25, y - 28, 14, 28, "#ff9f46");
  // The path winds down the rock with a lamp at every bend.
  g.lineCap = "round";
  for (const [color, width, dy] of [["rgba(8, 4, 18, 0.5)", 11, 3], ["#86759c", 8, 0], ["rgba(255, 240, 220, 0.25)", 3, -1.6]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x - 18, y + 4 + dy);
    g.bezierCurveTo(x + 40, y + 34 + dy, x + 96, y + 26 + dy, x + 84, y + 58 + dy);
    g.bezierCurveTo(x + 70, y + 92 + dy, x - 90, y + 62 + dy, x - 108, y + 102 + dy);
    g.bezierCurveTo(x - 116, y + 130 + dy, x - 40, y + 134 + dy, x + 6, y + 170 + dy);
    g.stroke();
  }
  for (const [lx, ly] of [[x + 92, y + 40], [x - 116, y + 84], [x - 20, y + 128]]) {
    g.fillStyle = "#191227";
    g.fillRect(lx - 1, ly - 20, 2, 22);
    lamp(lx - 3.5, ly - 30, 7, 10, "#ffc862");
  }
}

function deadTree(g: Ctx, x: number, base: number, h: number, tone: string, r: Dice) {
  const w = h * 0.12;
  g.fillStyle = mix(tone, "#04020a", 0.3);
  for (const k of [-2, -1, 1, 2]) {
    g.beginPath();
    g.moveTo(x + k * w * 0.2, base - h * 0.16);
    g.quadraticCurveTo(x + k * w * 0.5, base - 4, x + k * w * 1.1, base + 5);
    g.lineTo(x + k * w * 0.1, base + 6);
    g.fill();
  }
  gnarl(g, x, base + 4, h * 0.36, -Math.PI / 2 + r(-0.16, 0.16), w, 5, tone, r);
}

export const hauntedManor: Painted = {
  sky(c, offset, now, animate, place) {
    const shift = animate ? offset : 0;
    const air = MANOR[place];
    const key = "manor";
    const at = { place, air };
    heaven(c, key, place, air, shift, animate ? now : 0);
    if (air.stars) sparksOf(c, 26, shift, now, animate, air.stars, "#ffffff", 330);
    // Bats circle the towers.
    c.fillStyle = mix(air.stops[0][1], "#05020c", 0.4);
    for (let i = 0; i < 7; i += 1) {
      const t = (animate ? now : 900) / 1000 + i * 9;
      const x = wrap(i * 97 + 60 - shift * 0.1 - t * (8 + i), WIDTH + 60) - 30;
      const y = 120 + rnd(i) * 130 + Math.sin(t * 0.8) * 16;
      const s = 5 + rnd(i + 4) * 6;
      const flap = Math.sin(t * 9) * 0.6;
      c.beginPath();
      c.ellipse(x, y, s * 0.2, s * 0.42, 0, 0, TAU);
      for (const side of [-1, 1]) {
        c.moveTo(x, y - s * 0.2);
        c.quadraticCurveTo(x + side * s, y - s * (0.7 + flap), x + side * s * 1.9, y - s * flap);
        c.quadraticCurveTo(x + side * s * 1.4, y + s * (0.1 - flap * 0.4), x + side * s * 1.1, y + s * 0.4);
        c.quadraticCurveTo(x + side * s * 0.8, y + s * 0.05, x + side * s * 0.5, y + s * 0.42);
        c.quadraticCurveTo(x + side * s * 0.3, y + s * 0.1, x, y + s * 0.3);
      }
      c.fill();
    }
    land(c, { ...at, key: `${key}|far`, w: 900, y: 210, h: 360, shift: shift * 0.06, scale: 1, blur: 2, mist: [90, 0.86], haze: 0.3, paint(g) {
      const r = dice(12);
      const tone = "#54427a";
      g.fillStyle = tone;
      g.beginPath();
      g.moveTo(0, 360);
      for (let x = 0; x <= 900; x += 10) g.lineTo(x, 214 - Math.sin((x / 900) * TAU * 2) * 34 - Math.sin((x / 900) * TAU * 5 + 1) * 16);
      g.lineTo(900, 360);
      g.fill();
      for (const x of [130, 610]) {
        // Chapel spires in the distance.
        g.fillRect(x, 120, 26, 140);
        g.beginPath();
        g.moveTo(x - 4, 122);
        g.lineTo(x + 13, 40);
        g.lineTo(x + 30, 122);
        g.fill();
        g.fillRect(x + 26, 160, 60, 100);
        g.beginPath();
        g.moveTo(x + 22, 162);
        g.lineTo(x + 56, 126);
        g.lineTo(x + 92, 162);
        g.fill();
      }
      for (let i = 0; i < 17; i += 1) deadTree(g, i * 53 + r(0, 30), 270, r(110, 190), tone, r);
    } });
    land(c, { ...at, key: `${key}|house`, w: 1240, y: 100, h: 470, shift: shift * 0.13, scale: 1.5, edge: [2, -2, "#f3dcd2", 0.5], mist: [250, 0.7], paint(g, lamp) {
      const r = dice(31);
      // Hills between the crags.
      g.beginPath();
      g.moveTo(0, 480);
      for (let x = 0; x <= 1240; x += 10) g.lineTo(x, 388 - Math.sin((x / 1240) * TAU * 3 + 1) * 22 - Math.sin((x / 1240) * TAU * 7) * 9);
      g.lineTo(1240, 480);
      rocky(g, 0, 340, 1240, 130, "#3c3059", r, 0.6);
      manor(g, 330, 300, r, lamp);
      // The old chapel, half fallen in.
      const wall = "#564771";
      g.beginPath();
      g.moveTo(760, 474);
      g.bezierCurveTo(800, 380, 850, 372, 900, 366);
      g.lineTo(1050, 370);
      g.bezierCurveTo(1110, 380, 1130, 420, 1170, 474);
      rocky(g, 760, 360, 420, 116, "#3e3259", r);
      tower(g, 906, 370, 19, 236, 146, wall, "#32274c", r, lamp, 2);
      gable(g, 926, 96, 300, 370, 252, wall, "#32274c", r, lamp, 3, 1);
      g.save();
      g.beginPath();
      g.moveTo(1040, 372);
      g.lineTo(1040, 322);
      g.lineTo(1056, 312);
      g.lineTo(1064, 330);
      g.lineTo(1084, 326);
      g.lineTo(1090, 352);
      g.lineTo(1112, 356);
      g.lineTo(1112, 372);
      g.clip();
      stones(g, 1036, 306, 84, 68, wall, 8, r);
      g.restore();
      for (const [x, y, h] of [[118, 410, 90], [196, 380, 70], [500, 366, 84], [566, 398, 110], [700, 416, 96], [826, 384, 80], [1150, 420, 110]]) deadTree(g, x, y, h, "#2d2244", r);
    } });
    if (animate) for (const x of [x0(shift * 0.13, 1240, 295), x0(shift * 0.13, 1240, 420)]) smoke(c, x, 218, mix(air.mist, "#1c1230", 0.3), now, true, 0.7);
    land(c, { ...at, key: `${key}|trees`, w: 1080, y: 250, h: 320, shift: shift * 0.26, edge: [2, -2, "#d8c4ea", 0.55], mist: [170, 0.62], paint(g, lamp) {
      const r = dice(74);
      const tone = "#2b2142";
      g.beginPath();
      g.moveTo(0, 330);
      for (let x = 0; x <= 1080; x += 10) g.lineTo(x, 280 - Math.sin((x / 1080) * TAU * 2) * 14 - Math.sin((x / 1080) * TAU * 6 + 2) * 7);
      g.lineTo(1080, 330);
      rocky(g, 0, 250, 1080, 80, "#2f2549", r, 0.7);
      for (const [x, h] of [[90, 270], [372, 190], [600, 285], [905, 230]]) deadTree(g, x, 284, h, tone, r);
      // Lanterns hang from a rope between the big trees.
      for (const [from, to] of [[96, 372], [606, 905]]) {
        const at2 = (t: number): [number, number] => [from + (to - from) * t, 150 + Math.sin(t * Math.PI) * 40];
        g.strokeStyle = "#171026";
        g.lineWidth = 1.6;
        g.beginPath();
        for (let t = 0; t <= 1.01; t += 0.1) g.lineTo(...at2(t));
        g.stroke();
        for (const t of [0.24, 0.5, 0.76]) {
          const [lx, ly] = at2(t);
          g.beginPath();
          g.moveTo(lx, ly);
          g.lineTo(lx, ly + 8);
          g.stroke();
          g.fillStyle = "#171026";
          g.fillRect(lx - 6, ly + 7, 12, 3);
          g.fillRect(lx - 6, ly + 24, 12, 3);
          lamp(lx - 4.5, ly + 10, 9, 14, "#ffb24e");
        }
      }
      stones(g, 716, 214, 74, 72, "#54466e", 9, r);
      g.beginPath();
      g.moveTo(706, 216);
      g.lineTo(753, 178);
      g.lineTo(800, 216);
      g.closePath();
      shingles(g, 706, 178, 94, 40, "#372b52", 7, r);
      for (const x of [722, 776]) stones(g, x, 214, 9, 72, "#7a6a94", 14, r);
      lamp(742, 236, 22, 50, "#8df0d0");
    } });
    land(c, { ...at, key: `${key}|yard`, w: 1200, y: 420, h: 150, shift: shift * 0.42, edge: [1.8, -1.8, "#d9cdf0", 0.6], mist: [70, 0.24], paint(g, lamp) {
      const r = dice(118);
      for (let i = 0; i < 26; i += 1) {
        // Low bushes, leaf by leaf.
        const x = i * 46 + r(0, 30);
        for (let k = 0; k < 40; k += 1) {
          blade(g, x + r(-34, 34), 150 - r(0, 1) ** 1.6 * 34, r(6, 13), 2.4, r(-2.6, -0.5), 0);
          g.fillStyle = mix("#231a39", "#6a5a86", r(0, 0.5));
          g.fill();
        }
      }
      fence(g, 20, 152, 300, 62, "#1a1329", r);
      fence(g, 640, 152, 250, 62, "#1a1329", r);
      [[372, 44, 0], [424, 36, 1], [474, 40, 2], [548, 48, 0], [946, 42, 1], [1000, 46, 0], [1090, 38, 2], [1140, 44, 0]].forEach(([x, size, kind]) => grave(g, x, 150, size, kind, "#7b7090", r));
      pumpkin(g, 512, 151, 17, lamp);
      pumpkin(g, 340, 152, 13, lamp);
      pumpkin(g, 1046, 151, 18, lamp);
      for (let i = 0; i < 150; i += 1) {
        const x = r(0, 1200);
        blade(g, x, 154, r(10, 30), 1.7, -Math.PI / 2 + r(-0.5, 0.5), r(-6, 6));
        g.fillStyle = mix("#1c1530", "#7a6a92", r(0, 0.55));
        g.fill();
      }
    } });
    // Mist creeps between the graves.
    strip(c, `${key}|creep|${place}`, 900, 440, 150, shift * 0.5 + (animate ? now / 90 : 0), (g) => {
      const r = dice(6);
      for (let i = 0; i < 34; i += 1) glow(g, r(0, 900), r(78, 124), r(16, 36), mix(air.mist, "#ffffff", 0.24), 0.26, 3.2);
    }, 0.5);
  },
  ground(c, offset, now, animate, place) {
    const air = MANOR[place];
    land(c, { key: "manor|ground", place, air, w: 960, y: GROUND, h: DEEP, shift: offset, base(g) {
      const soil = g.createLinearGradient(0, 0, 0, DEEP);
      soil.addColorStop(0, "#4a3d5e");
      soil.addColorStop(0.4, "#2a2040");
      soil.addColorStop(1, "#120c20");
      g.fillStyle = soil;
      g.fillRect(-2, 0, 964, DEEP);
    }, paint(g) {
      const r = dice(41);
      // Sunken paving with moss in the joints.
      for (let row = 0; row < 4; row += 1) {
        const y = 8 + row * 15 + row * row;
        for (let x = r(-30, 0); x < 960; ) {
          const w = r(24, 46) + row * 5;
          const h = 11 + row * 2.4;
          if (r() > 0.14) {
            const stone = g.createLinearGradient(0, y, 0, y + h);
            const tone = mix("#6f6286", "#2a2040", r(0, 0.45) + row * 0.12);
            stone.addColorStop(0, mix(tone, "#fff0e0", 0.2));
            stone.addColorStop(0.24, tone);
            stone.addColorStop(1, mix(tone, "#0c0718", 0.5));
            g.fillStyle = stone;
            g.beginPath();
            g.roundRect(x, y + r(-1, 1.4), w - 3, h, 4);
            g.fill();
            if (r() > 0.6) {
              g.strokeStyle = "rgba(8, 4, 18, 0.6)";
              g.lineWidth = 0.9;
              g.beginPath();
              g.moveTo(x + w * 0.3, y);
              g.lineTo(x + w * 0.42, y + h * 0.5);
              g.lineTo(x + w * 0.34, y + h);
              g.stroke();
            }
          }
          for (let k = 0; k < 3; k += 1) glow(g, x + r(-4, 4), y + r(0, h), r(2, 5), "#526c4a", 0.55);
          x += w;
        }
      }
      for (let i = 0; i < 44; i += 1) {
        // Fallen leaves.
        blade(g, r(0, 960), r(8, 62), r(5, 9), 2.2, r(0, TAU), 1);
        g.fillStyle = mix(["#a8572e", "#7c3a3a", "#c08a3c"][i % 3], "#2a2040", r(0, 0.4));
        g.fill();
      }
      for (let i = 0; i < 190; i += 1) {
        blade(g, r(0, 960), r(5, 9), r(4, 9), 1.1, -Math.PI / 2 + r(-0.6, 0.6), 0);
        g.fillStyle = mix("#2e4038", "#93a884", r(0, 0.5));
        g.fill();
      }
      g.fillStyle = "#b9abc8";
      g.fillRect(-2, 0, 964, 2.2);
    } });
  },
  front(c, now, animate, full, place) {
    c.save();
    c.globalCompositeOperation = "lighter";
    // Lost souls: a pale flame that drags a tail.
    for (let i = 0; i < 7; i += 1) {
      const t = (animate ? now / 1000 : 3) + i * 5;
      const x = wrap(rnd(i + 3) * 520 - t * (10 + rnd(i) * 10), 540) - 30;
      const y = 230 + rnd(i + 50) * 270 + Math.sin(t * 0.9) * 20;
      const beat = 0.6 + 0.4 * Math.sin(t * 2.1);
      const color = place === 4 ? "#b48cff" : "#7ff0dc";
      glow(c, x, y, 17, color, 0.3 * beat);
      for (let k = 0; k < 5; k += 1) glow(c, x + k * 3.6, y - k * 3 + Math.sin(t * 3 + k) * 2, 5.4 - k * 0.8, k ? color : "#f2fffb", 0.7 * beat);
    }
    c.restore();
    wash(c, place, { 1: ["#ffd2b0", "#ffb08a", 0.26], 2: ["#9aaae4", "#a4b8e6", 0.24], 3: ["#a2b2a8", "#aebcaa", 0.3], 4: ["#b0a0ec", "#c4b0f2", 0.26] });
    if (place === 3 && animate) {
      rain(c, "#e0ecdc", 1.3, 1, now, full);
      if (full) sheet(c, "#e2ffd8", 1, now);
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Clockwork City
// ---------------------------------------------------------------------------------------------

const BRASS: Air[] = [
  { stops: [[0, "#8a5638"], [0.3, "#c98a50"], [0.65, "#f2c888"], [1, "#ffe9bc"]], disc: [322, 232, 44, "#fff3cc", "#ffd48a"], halo: "#fff0be", cloud: ["#fff0cc", "#a8683e", 1.7], tint: "#ffffff", mist: "#f0c68a", lamp: 0.45 },
  { stops: [[0, "#3c1c40"], [0.32, "#94384a"], [0.66, "#ec7e46"], [1, "#ffcf78"]], disc: [322, 270, 48, "#ffe7a4", "#ff9f4a"], halo: "#ffc068", cloud: ["#ffb278", "#6a2946", 1.7], tint: "#f8b08c", mist: "#ea9058", lamp: 0.9 },
  { stops: [[0, "#070d24"], [0.4, "#152c52"], [0.72, "#386280"], [1, "#7ba4a4"]], disc: [330, 150, 44, "#f0f2e2", "#b8c4cc"], moon: true, halo: "#cfe2ea", stars: 1, cloud: ["#7c9cb4", "#101f3a", 1], tint: "#6c80b8", mist: "#406884", lamp: 1 },
  { stops: [[0, "#1c1a1e"], [0.4, "#433c3c"], [0.72, "#786a58"], [1, "#b49e74"]], halo: "#e8d09a", cloud: ["#9c8c78", "#221e22", 3.4], tint: "#a09a98", mist: "#86765e", lamp: 1 },
  { stops: [[0, "#070518"], [0.4, "#1c1246"], [0.72, "#5a2c74"], [1, "#c2708c"]], disc: [330, 150, 50, "#ffd9a4", "#b86a5c"], moon: true, halo: "#ffb48a", stars: 1, nebula: ["#8a4fd8", "#e07a9a", "#4f7fe0", "#f0b070"], cloud: ["#b880c4", "#1c1240", 0.6], tint: "#9c84d8", mist: "#8a4c84", lamp: 1 },
];

/** A cogwheel with spokes, a hub and a worn rim. */
export function cog(g: Ctx, x: number, y: number, size: number, teeth: number, tone: string, turn = 0) {
  const path = (grow: number) => {
    g.beginPath();
    for (let i = 0; i < teeth * 4; i += 1) {
      const a = turn + ((i + 0.5) / (teeth * 4)) * TAU;
      const d = size * (i % 4 < 2 ? 1 : 0.84) + grow;
      g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.closePath();
    for (let i = 0; i < 6; i += 1) {
      const a = turn + (i / 6) * TAU;
      const cx = x + Math.cos(a) * size * 0.48;
      const cy = y + Math.sin(a) * size * 0.48;
      g.moveTo(cx + size * 0.17, cy);
      g.arc(cx, cy, size * 0.17, 0, TAU, true);
    }
  };
  path(1.4);
  g.fillStyle = mix(tone, "#140806", 0.78);
  g.fill();
  const metal = g.createLinearGradient(x + size * 0.7, y - size * 0.7, x - size * 0.7, y + size * 0.7);
  metal.addColorStop(0, mix(tone, "#fff6d2", 0.62));
  metal.addColorStop(0.4, tone);
  metal.addColorStop(1, mix(tone, "#2a1008", 0.62));
  path(0);
  g.fillStyle = metal;
  g.fill();
  g.lineWidth = Math.max(0.7, size * 0.03);
  for (const [d, color] of [[0.76, "rgba(30, 10, 4, 0.55)"], [0.73, "rgba(255, 244, 208, 0.45)"], [0.24, "rgba(30, 10, 4, 0.65)"]] as const) {
    g.strokeStyle = color;
    g.beginPath();
    g.arc(x, y, size * d, 0, TAU);
    g.stroke();
  }
  const hub = g.createRadialGradient(x + size * 0.06, y - size * 0.07, 0, x, y, size * 0.2);
  hub.addColorStop(0, mix(tone, "#fffbe6", 0.8));
  hub.addColorStop(1, mix(tone, "#2a1008", 0.5));
  g.fillStyle = hub;
  g.beginPath();
  g.arc(x, y, size * 0.17, 0, TAU);
  g.fill();
}

/** A pipe along points, with flanges at every bend. */
function pipe(g: Ctx, points: [number, number][], width: number, tone: string) {
  g.lineJoin = "round";
  g.lineCap = "butt";
  for (const [w, color, o] of [[width + 2.4, "#1c0c0a", 0], [width, mix(tone, "#2a1008", 0.45), 0], [width * 0.62, tone, width * 0.12], [width * 0.2, mix(tone, "#fff6d6", 0.7), width * 0.2]] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x + o, y - o);
    g.stroke();
  }
  points.forEach(([x, y], i) => {
    const [nx, ny] = points[i + 1] ?? points[i - 1];
    const across = Math.abs(nx - x) > Math.abs(ny - y);
    const way = Math.sign(across ? nx - x : ny - y) * width * 0.95;
    const [fx, fy, fw, fh] = across ? [x + way - 2, y - width * 0.72, 4.4, width * 1.44] : [x - width * 0.72, y + way - 2, width * 1.44, 4.4];
    const band = across ? g.createLinearGradient(0, fy, 0, fy + fh) : g.createLinearGradient(fx + fw, 0, fx, 0);
    band.addColorStop(0, mix(tone, "#fff6d6", 0.6));
    band.addColorStop(1, mix(tone, "#1c0806", 0.6));
    g.fillStyle = band;
    g.fillRect(fx, fy, fw, fh);
  });
}

/** A ribbed copper dome with a lantern on top. */
function dome(g: Ctx, x: number, y: number, half: number, h: number, tone: string, lamp: AddLamp) {
  const shape = () => {
    g.beginPath();
    g.moveTo(x - half, y);
    g.bezierCurveTo(x - half * 1.06, y - h * 0.72, x - half * 0.4, y - h * 0.94, x, y - h);
    g.bezierCurveTo(x + half * 0.4, y - h * 0.94, x + half * 1.06, y - h * 0.72, x + half, y);
    g.closePath();
  };
  shape();
  const metal = g.createRadialGradient(x + half * 0.4, y - h * 0.62, 0, x, y - h * 0.3, half * 1.5);
  metal.addColorStop(0, mix(tone, "#fff4d4", 0.62));
  metal.addColorStop(0.45, tone);
  metal.addColorStop(1, mix(tone, "#200c14", 0.66));
  g.fillStyle = metal;
  g.fill();
  g.save();
  g.clip();
  for (let k = -4; k <= 4; k += 1)
    for (const [o, color] of [[0, "rgba(30, 10, 8, 0.5)"], [1.4, "rgba(255, 242, 206, 0.3)"]] as const) {
      g.strokeStyle = color;
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(x + (k / 4) * half * 0.98 + o, y);
      g.quadraticCurveTo(x + (k / 4) * half * 0.94 + o, y - h * 0.72, x + o, y - h);
      g.stroke();
    }
  // Verdigris runs from the seams.
  const r = dice(Math.round(x));
  for (let i = 0; i < 26; i += 1) glow(g, x + r(-1, 1) * half, y - r(0, 0.8) * h, r(3, 9), "#5fae98", 0.24, 0.5);
  g.restore();
  g.fillStyle = mix(tone, "#200c14", 0.5);
  g.fillRect(x - half - 4, y - 2, half * 2 + 8, 6);
  g.fillStyle = mix(tone, "#fff4d4", 0.5);
  g.fillRect(x - half - 4, y - 3, half * 2 + 8, 2);
  g.fillStyle = mix(tone, "#200c14", 0.3);
  g.fillRect(x - half * 0.16, y - h - 13, half * 0.32, 14);
  lamp(x - half * 0.09, y - h - 11, half * 0.18, 9);
  g.beginPath();
  g.moveTo(x - half * 0.22, y - h - 12);
  g.lineTo(x, y - h - 34);
  g.lineTo(x + half * 0.22, y - h - 12);
  g.fill();
}

/** A town house: bricks, copper bands, a roof with dormers. */
function house(g: Ctx, x: number, w: number, top: number, base: number, wall: string, tiles: string, r: Dice, lamp: AddLamp, cols: number, rows: number) {
  stones(g, x, top, w, base - top, wall, 6, r);
  const roof = Math.min(46, w * 0.5);
  g.beginPath();
  g.moveTo(x - 6, top + 2);
  g.quadraticCurveTo(x + w * 0.1, top - roof * 0.4, x + w * 0.18, top - roof);
  g.lineTo(x + w * 0.82, top - roof);
  g.quadraticCurveTo(x + w * 0.9, top - roof * 0.4, x + w + 6, top + 2);
  g.closePath();
  shingles(g, x - 6, top - roof, w + 12, roof + 4, tiles, 5, r);
  g.fillStyle = "#e0b05c";
  g.fillRect(x + w * 0.16, top - roof - 2, w * 0.68, 3);
  g.fillStyle = "#b9803c";
  g.fillRect(x - 7, top, w + 14, 4);
  g.fillStyle = "rgba(255, 246, 214, 0.6)";
  g.fillRect(x - 7, top, w + 14, 1.2);
  const gx = w / cols;
  const gy = (base - top - 10) / rows;
  for (let i = 0; i < cols; i += 1) {
    if (roof > 26 && i % 2 === 0) {
      const dx = x + gx * (i + 0.5);
      g.fillStyle = mix(tiles, "#fff0d0", 0.2);
      g.beginPath();
      g.moveTo(dx - 9, top - 3);
      g.lineTo(dx - 9, top - 17);
      g.lineTo(dx, top - 26);
      g.lineTo(dx + 9, top - 17);
      g.lineTo(dx + 9, top - 3);
      g.fill();
      lamp(dx - 4, top - 17, 8, 12);
    }
    for (let k = 0; k < rows; k += 1) {
      const ww = Math.min(10, gx * 0.44);
      const hh = Math.min(ww * 1.7, gy * 0.6);
      const wx = x + gx * (i + 0.5) - ww / 2;
      const wy = top + 12 + gy * k;
      if ((i * 3 + k * 5 + Math.round(x)) % 5 !== 2) lamp(wx, wy, ww, hh);
      else {
        g.fillStyle = mix(wall, "#120808", 0.7);
        g.fillRect(wx, wy, ww, hh);
        g.fillStyle = "rgba(255, 240, 210, 0.2)";
        g.fillRect(wx + ww * 0.5, wy, ww * 0.2, hh);
      }
      g.fillStyle = "#d8a358";
      g.fillRect(wx - 2, wy + hh + 1, ww + 4, 1.8);
    }
  }
}

function clockTower(g: Ctx, x: number, base: number, r: Dice, lamp: AddLamp) {
  const wall = "#9c6844";
  stones(g, x - 34, 190, 68, base - 190, wall, 8, r);
  for (const side of [-1, 1]) {
    stones(g, x + side * 34 - 6, 196, 12, base - 196, mix(wall, "#fff0d0", 0.2), 13, r);
    g.fillStyle = "#d8a050";
    g.beginPath();
    g.moveTo(x + side * 34 - 7, 197);
    g.lineTo(x + side * 34, 172);
    g.lineTo(x + side * 34 + 7, 197);
    g.fill();
  }
  for (const y of [190, 262, 330, 396]) {
    g.fillStyle = "#b9803c";
    g.fillRect(x - 43, y - 4, 86, 7);
    g.fillStyle = "#ffe2a0";
    g.fillRect(x - 43, y - 4, 86, 1.6);
    g.fillStyle = "rgba(30, 10, 6, 0.5)";
    g.fillRect(x - 41, y + 3, 82, 3);
  }
  g.beginPath();
  g.moveTo(x, 56);
  g.bezierCurveTo(x + 8, 112, x + 22, 142, x + 42, 187);
  g.lineTo(x - 42, 187);
  g.bezierCurveTo(x - 22, 142, x - 8, 112, x, 56);
  shingles(g, x - 42, 56, 84, 132, "#4f8a7c", 7, r);
  g.fillStyle = "#e8b860";
  g.fillRect(x - 1.2, 30, 2.4, 28);
  cog(g, x, 34, 8, 8, "#e8b860");
  // The dial glows from inside; numerals and hands are cut from dark metal.
  g.fillStyle = "#4a2414";
  g.beginPath();
  g.arc(x, 226, 30, 0, TAU);
  g.fill();
  g.strokeStyle = "#e8b860";
  g.lineWidth = 4;
  g.stroke();
  lamp(x - 24, 202, 48, 48, "#ffe7a8", true);
  for (let i = 0; i < 3; i += 1) for (const dx of [-14, 7]) lamp(x + dx - 1, 276 + i * 66, 9, 26);
}

/** Dial marks and hands go over the lit glass. */
function dial(g: Ctx, x: number, y: number) {
  g.strokeStyle = "#3a1a10";
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU;
    g.lineWidth = i % 3 ? 1.4 : 2.8;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18);
    g.lineTo(x + Math.cos(a) * 22, y + Math.sin(a) * 22);
    g.stroke();
  }
  g.lineCap = "round";
  for (const [a, size, w] of [[-2.2, 11, 3], [-0.6, 17, 2]]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x - Math.cos(a) * 4, y - Math.sin(a) * 4);
    g.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
    g.stroke();
  }
  g.fillStyle = "#3a1a10";
  g.beginPath();
  g.arc(x, y, 3, 0, TAU);
  g.fill();
}

function airship(c: Ctx, x: number, y: number, size: number, color: string, lit: number) {
  const canvas = picture(`brass|airship|${color}|${lit}`, 170, 110, (g) => {
    g.translate(88, 42);
    // Fins.
    g.fillStyle = mix(color, "#2a1010", 0.4);
    for (const [y1, y2] of [[-6, -34], [6, 32]]) {
      g.beginPath();
      g.moveTo(-46, y1);
      g.quadraticCurveTo(-66, y2, -84, y2 * 0.94);
      g.lineTo(-72, 0);
      g.fill();
    }
    g.beginPath();
    g.ellipse(0, 0, 74, 28, 0, 0, TAU);
    const skin = g.createLinearGradient(0, -28, 0, 28);
    skin.addColorStop(0, mix(color, "#fff4d8", 0.6));
    skin.addColorStop(0.35, color);
    skin.addColorStop(1, mix(color, "#240c14", 0.66));
    g.fillStyle = skin;
    g.fill();
    g.save();
    g.clip();
    for (let k = -3; k <= 3; k += 1) {
      g.strokeStyle = k % 2 ? "rgba(40, 14, 10, 0.4)" : "rgba(255, 240, 204, 0.42)";
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(0, k * 3, 78, Math.abs(28 - Math.abs(k) * 5), 0, k < 0 ? Math.PI : 0, k < 0 ? TAU : Math.PI);
      g.stroke();
    }
    for (const bx of [-44, -16, 16, 44]) {
      g.fillStyle = "#d9a24c";
      g.fillRect(bx, -30, 3.4, 60);
      g.fillStyle = "rgba(40, 14, 10, 0.4)";
      g.fillRect(bx + 3.4, -30, 1.4, 60);
    }
    g.restore();
    // Ropes and the gondola.
    g.strokeStyle = "#3a1c14";
    g.lineWidth = 1;
    g.beginPath();
    for (const bx of [-26, -8, 10, 28]) {
      g.moveTo(bx, 26);
      g.lineTo(bx * 0.8, 42);
    }
    g.stroke();
    const boat = g.createLinearGradient(0, 40, 0, 58);
    boat.addColorStop(0, "#b8743c");
    boat.addColorStop(1, "#4a2016");
    g.fillStyle = boat;
    g.beginPath();
    g.moveTo(-32, 40);
    g.lineTo(34, 40);
    g.quadraticCurveTo(28, 57, 10, 58);
    g.lineTo(-18, 58);
    g.quadraticCurveTo(-30, 54, -32, 40);
    g.fill();
    g.fillStyle = "#e8b860";
    g.fillRect(-33, 39, 68, 2.2);
    for (let k = 0; k < 6; k += 1) {
      const wx = -24 + k * 9;
      glow(g, wx, 48, 8, "#ffc862", 0.5 * lit);
      g.fillStyle = mix("#6a3420", "#ffe19a", lit);
      g.beginPath();
      g.arc(wx, 48, 2.5, 0, TAU);
      g.fill();
    }
  });
  c.drawImage(canvas, x - 88 * size, y - 42 * size, 170 * size, 110 * size);
  if (x < -100 || x > WIDTH + 100) return;
  // The propeller blurs behind the gondola.
  c.fillStyle = "rgba(255, 238, 204, 0.4)";
  c.beginPath();
  c.ellipse(x - 36 * size, y + 48 * size, 2.4 * size, 11 * size, 0, 0, TAU);
  c.fill();
}

export const brassCity: Painted = {
  sky(c, offset, now, animate, place) {
    const shift = animate ? offset : 0;
    const air = BRASS[place];
    const key = "brass";
    const at = { place, air };
    const time = animate ? now : 0;
    heaven(c, key, place, air, shift, time);
    land(c, { ...at, key: `${key}|far`, w: 1000, y: 190, h: 380, shift: shift * 0.06, scale: 1, blur: 2, mist: [110, 0.9], haze: 0.55, paint(g) {
      const r = dice(8);
      for (let i = 0; i < 24; i += 1) {
        const x = i * 42 + r(-8, 8);
        const w = r(26, 52);
        const top = r(70, 190);
        g.fillStyle = mix("#c0854e", "#d9a468", r());
        g.fillRect(x, top, w, 320);
        g.beginPath();
        if (i % 4 === 0) g.ellipse(x + w / 2, top, w / 2, w * 0.6, 0, Math.PI, TAU);
        else if (i % 4 === 1) {
          g.moveTo(x - 3, top);
          g.lineTo(x + w / 2, top - w * 1.3);
          g.lineTo(x + w + 3, top);
        } else if (i % 4 === 2) {
          for (const dx of [0.15, 0.6]) g.rect(x + w * dx, top - r(30, 60), w * 0.24, 62);
        }
        g.fill();
      }
    } });
    for (const [i, x, y, size, color] of [[0, 90, 96, 0.92, "#d98a4c"], [1, 420, 160, 0.62, "#b8504a"], [2, 700, 70, 0.5, "#6f9c8c"]] as const)
      airship(c, wrap(x - shift * (0.09 + i * 0.02) - time * (0.004 + i * 0.002) + 120, 900) - 120, y + Math.sin(time / 1700 + i * 2) * 5, size, mix(color, air.tint === "#ffffff" ? color : air.tint, 0.3), air.lamp);
    land(c, { ...at, key: `${key}|mid`, w: 1240, y: 110, h: 460, shift: shift * 0.14, scale: 1.5, edge: [2, -1.6, "#fff0c8", 0.6], mist: [240, 0.8], paint(g, lamp) {
      const r = dice(23);
      const base = 470;
      for (let i = 0; i < 13; i += 1) house(g, i * 96 + r(-6, 10), r(62, 90), r(250, 320), base, mix("#a8764c", "#8a5848", r()), mix("#6c4a44", "#5a7a70", r()), r, lamp, 3, 4);
      tower(g, 96, base, 21, 220, 136, "#a87450", "#5a4650", r, lamp, 4, 7);
      stones(g, 180, 250, 130, 220, "#b0805a", 8, r);
      for (let i = 0; i < 5; i += 1) lamp(192 + i * 23, 272, 12, 36);
      dome(g, 245, 250, 62, 78, "#c48448", lamp);
      clockTower(g, 420, base, r, lamp);
      tower(g, 560, base, 18, 206, 128, "#99684a", "#4f7a70", r, lamp, 4, 6);
      house(g, 590, 100, 236, base, "#a06c4a", "#5c4048", r, lamp, 4, 5);
      stones(g, 742, 270, 96, 200, "#a8765a", 8, r);
      for (let i = 0; i < 4; i += 1) lamp(753 + i * 21, 290, 11, 30);
      dome(g, 790, 270, 46, 58, "#5f9a88", lamp);
      for (const [x, top] of [[880, 160], [914, 190], [948, 146]]) {
        // Factory stacks with iron bands.
        stones(g, x, top, 20, base - top, "#94583e", 6, r);
        g.fillStyle = "#c8904a";
        for (let y = top; y < 420; y += 44) g.fillRect(x - 2.4, y, 24.8, 4);
        g.fillStyle = "#2a1210";
        g.fillRect(x + 1, top - 3, 18, 4);
      }
      house(g, 980, 118, 262, base, "#96603f", "#6a4040", r, lamp, 4, 4);
      cog(g, 1040, 222, 26, 14, "#c8904a");
      tower(g, 1160, base, 24, 196, 96, "#a8744c", "#4f7a70", r, lamp, 5, 7);
    }, shine: (g) => dial(g, 420, 226) });
    for (const [x, y] of [[890, 268], [924, 298], [958, 254]]) smoke(c, x0(shift * 0.14, 1240, x), y, mix(air.mist, "#fff4e0", 0.4), time, animate);
    // Slow wheels turn behind the workshops.
    const wheel = (x: number, y: number, size: number, teeth: number, way: number) => {
      const at2 = x0(shift * 0.3, 1200, x);
      if (at2 > WIDTH + size + 10) return;
      const big = picture(`brass|cog|${size}|${teeth}|${place}`, size * 2 + 6, size * 2 + 6, (g) => {
        cog(g, size + 3, size + 3, size, teeth, mix("#c08444", air.tint, 0));
        g.globalCompositeOperation = "source-atop";
        g.fillStyle = withAlpha(mix(air.tint, "#20101c", 0.55), place ? 0.42 : 0.12);
        g.fillRect(0, 0, size * 2 + 6, size * 2 + 6);
      });
      c.save();
      c.translate(at2, y);
      c.rotate((way * (shift * 0.3 + time / 60)) / size);
      c.drawImage(big, -size - 3, -size - 3, size * 2 + 6, size * 2 + 6);
      c.restore();
    };
    wheel(270, 478, 56, 22, 1);
    wheel(352, 512, 34, 14, -1);
    wheel(886, 470, 66, 26, -1);
    land(c, { ...at, key: `${key}|near`, w: 1200, y: 330, h: 240, shift: shift * 0.3, edge: [2, -1.8, "#ffe6b4", 0.65], mist: [110, 0.42], paint(g, lamp) {
      const r = dice(57);
      const base = 246;
      house(g, 8, 104, 118, base, "#7c4a38", "#3e3440", r, lamp, 3, 3);
      chimney(g, 26, 48, 15, 46, "#6c4034", r);
      house(g, 122, 82, 156, base, "#6e4236", "#35505a", r, lamp, 3, 2);
      house(g, 408, 116, 104, base, "#7a4838", "#3c3340", r, lamp, 4, 3);
      chimney(g, 494, 34, 16, 48, "#6c4034", r);
      stones(g, 546, 150, 118, 100, "#6a4238", 8, r);
      for (let i = 0; i < 3; i += 1) lamp(560 + i * 36, 174, 20, 42);
      dome(g, 605, 150, 56, 58, "#a86a3c", lamp);
      house(g, 690, 92, 132, base, "#744636", "#35505a", r, lamp, 3, 3);
      house(g, 966, 110, 112, base, "#7c4a38", "#3e3440", r, lamp, 4, 3);
      chimney(g, 984, 44, 15, 46, "#6c4034", r);
      house(g, 1092, 88, 150, base, "#6a4036", "#4a3440", r, lamp, 3, 2);
      pipe(g, [[204, 250], [204, 196], [246, 196], [246, 170], [300, 170], [300, 250]], 13, "#c07c42");
      pipe(g, [[226, 250], [226, 222], [398, 222], [398, 140], [410, 140]], 10, "#8a9a86");
      pipe(g, [[786, 250], [786, 184], [842, 184], [842, 150], [968, 150]], 13, "#c07c42");
      pipe(g, [[806, 250], [806, 214], [960, 214], [960, 250]], 10, "#8a9a86");
      for (const [x, y] of [[262, 170], [872, 150]]) {
        // Pressure gauges.
        g.fillStyle = "#2a1210";
        g.beginPath();
        g.arc(x, y, 11.5, 0, TAU);
        g.fill();
        g.strokeStyle = "#e8b860";
        g.lineWidth = 2.6;
        g.stroke();
        lamp(x - 8, y - 8, 16, 16, "#ffeec0", true);
      }
      for (const x of [388, 674, 948, 1186]) {
        // Gas lamps along the street.
        g.fillStyle = "#24140f";
        g.fillRect(x - 1.7, 150, 3.4, 96);
        g.fillRect(x - 5, 234, 10, 12);
        g.fillRect(x - 3, 176, 6, 3);
        g.beginPath();
        g.moveTo(x - 9, 128);
        g.lineTo(x, 118);
        g.lineTo(x + 9, 128);
        g.fill();
        g.fillRect(x - 6, 148, 12, 3);
        lamp(x - 5.5, 129, 11, 18, "#ffd47a");
      }
    } });
    for (const [x, y] of [[33, 372], [502, 358], [991, 368]]) smoke(c, x0(shift * 0.3, 1200, x), y, mix(air.mist, "#fff4e0", 0.5), time + x * 9, animate, 0.75);
  },
  ground(c, offset, now, animate, place) {
    const air = BRASS[place];
    land(c, { key: "brass|ground", place, air, w: 960, y: GROUND, h: DEEP, shift: offset, base(g) {
      g.fillStyle = "#2c1712";
      g.fillRect(0, 0, 960, DEEP);
    }, paint(g) {
      const r = dice(63);
      // Setts in fans, polished by wheels.
      for (let row = 0; row < 6; row += 1) {
        const y = 15 + row * 9.4;
        const w = 12 + row * 1.6;
        const count = Math.round(960 / w);
        for (let i = 0; i < count; i += 1) {
          const x = ((i + (row % 2) * 0.5) / count) * 960;
          const tone = mix(["#8a5a44", "#74493a", "#9c6e52"][Math.floor(r(0, 2.99))], "#2c1712", r(0, 0.3) + row * 0.05);
          const sett = g.createLinearGradient(0, y, 0, y + 9);
          sett.addColorStop(0, mix(tone, "#fff0d4", 0.42));
          sett.addColorStop(0.35, tone);
          sett.addColorStop(1, mix(tone, "#1a0a08", 0.5));
          g.fillStyle = sett;
          g.beginPath();
          g.roundRect(x, y + Math.sin((x / 960) * TAU * 12) * 1.2, 960 / count - 1.4, 8.2, 2.6);
          g.fill();
        }
      }
      // Tram rails.
      for (const y of [29, 53]) {
        g.fillStyle = "#1a0c0a";
        g.fillRect(0, y - 1.4, 960, 5.6);
        g.fillStyle = "#b8bcb4";
        g.fillRect(0, y, 960, 2.2);
        g.fillStyle = "#fffbe8";
        g.fillRect(0, y, 960, 0.7);
      }
      // Puddles hold the sky.
      for (const [x, y, w] of [[150, 43, 40], [520, 64, 54], [806, 42, 34]]) {
        g.fillStyle = "rgba(255, 220, 156, 0.4)";
        g.beginPath();
        g.ellipse(x, y, w, 3.8, 0, 0, TAU);
        g.fill();
        g.fillStyle = "rgba(255, 250, 226, 0.55)";
        g.fillRect(x - w * 0.5, y - 1.8, w * 0.7, 0.9);
      }
      // The curb: brass plates, riveted.
      const brass = g.createLinearGradient(0, 0, 0, 13);
      brass.addColorStop(0, "#ffe7a6");
      brass.addColorStop(0.28, "#d59a4a");
      brass.addColorStop(1, "#6a3a1c");
      g.fillStyle = brass;
      g.fillRect(0, 0, 960, 12);
      g.fillStyle = "rgba(20, 8, 6, 0.6)";
      g.fillRect(0, 12, 960, 2.6);
      for (let x = 0; x < 960; x += 60) {
        g.fillStyle = "rgba(40, 16, 8, 0.7)";
        g.fillRect(x, 1, 1.4, 11);
        for (const dx of [7, 54]) {
          g.fillStyle = "#5a2e16";
          g.beginPath();
          g.arc(x + dx, 7, 2.2, 0, TAU);
          g.fill();
          g.fillStyle = "#fff0c0";
          g.beginPath();
          g.arc(x + dx + 0.4, 6.4, 1.1, 0, TAU);
          g.fill();
        }
      }
    } });
  },
  front(c, now, animate, full, place) {
    // Sparks and soot in the warm air.
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 16; i += 1) {
      const t = (animate ? now / 1000 : 3) + i * 3;
      const x = wrap(rnd(i + 3) * 520 - t * (14 + rnd(i) * 14), 520) - 20;
      const y = GROUND - wrap(rnd(i + 50) * 420 + t * (10 + rnd(i + 9) * 12), 420);
      glow(c, x + Math.sin(t) * 8, y, 2 + rnd(i) * 3, "#ffce78", 0.5 + 0.4 * Math.sin(t * 3));
    }
    c.restore();
    wash(c, place, { 1: ["#ffd0a8", "#ffb284", 0.26], 2: ["#98a8dc", "#a8bcdc", 0.3], 3: ["#aca8a8", "#b8b0a4", 0.3], 4: ["#b4a0e8", "#ccb0e4", 0.28] });
    if (place === 3 && animate) {
      rain(c, "#f0e6d8", 1.3, 1, now, full);
      if (full) sheet(c, "#ffeccc", 1, now);
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Sakura Festival
// ---------------------------------------------------------------------------------------------

const SAKURA: Air[] = [
  { stops: [[0, "#7fb4dc"], [0.34, "#b9cfe8"], [0.66, "#fbd6dc"], [1, "#fff0e0"]], disc: [340, 128, 34, "#fffdf0", "#fff0cc"], halo: "#fff6e0", cloud: ["#ffffff", "#c79cc0", 1.8], tint: "#ffffff", mist: "#fbdfe4", lamp: 0.35 },
  { stops: [[0, "#5a3a78"], [0.34, "#c25c86"], [0.68, "#ff9c7c"], [1, "#ffdca0"]], disc: [340, 250, 48, "#fff0bc", "#ffb46a"], halo: "#ffd28a", cloud: ["#ffc0a4", "#8a4478", 1.8], tint: "#ffc6b0", mist: "#ffb494", lamp: 0.85 },
  { stops: [[0, "#0b1034"], [0.4, "#232c66"], [0.74, "#5a5a9c"], [1, "#a48cb8"]], disc: [340, 140, 46, "#fff8e6", "#d4cce0"], moon: true, halo: "#e6d8ff", stars: 1, cloud: ["#9c94cc", "#1a1f4c", 0.8], tint: "#aca6dc", mist: "#6c6aa8", lamp: 1 },
  { stops: [[0, "#4a4658"], [0.4, "#7d7488"], [0.74, "#b09cac"], [1, "#d8c4c4"]], halo: "#f4e0e4", cloud: ["#b8a8b8", "#4c465a", 3], tint: "#b8aebc", mist: "#b4a2b2", lamp: 1 },
  { stops: [[0, "#0a0522"], [0.4, "#2e1454"], [0.74, "#7c3486"], [1, "#e27aa8"]], disc: [340, 140, 52, "#ffd6e8", "#c878a8"], moon: true, halo: "#ff9ccc", stars: 1, nebula: ["#a04fd8", "#ff7ab8", "#5f7fe8", "#ffb0c8"], cloud: ["#dc8cc8", "#2a1248", 0.6], tint: "#ac8ce0", mist: "#a45ca4", lamp: 1 },
];

const PETALS = ["#b04a78", "#d8709c", "#ee94b4", "#fab8cc", "#ffd9e2", "#fff2f4"];

export function flower(g: Ctx, x: number, y: number, size: number, tone: string, turn: number) {
  g.fillStyle = tone;
  g.beginPath();
  for (let k = 0; k < 5; k += 1) {
    const a = turn + (k / 5) * TAU;
    g.moveTo(x, y);
    g.ellipse(x + Math.cos(a) * size * 0.56, y + Math.sin(a) * size * 0.56, size * 0.52, size * 0.38, a, 0, TAU);
  }
  g.fill();
  g.fillStyle = "#c2487a";
  g.beginPath();
  g.arc(x, y, size * 0.2, 0, TAU);
  g.fill();
}

/** One cloud of blossom: hundreds of dabs, shaded below and lit from the upper right. */
function bloom(g: Ctx, x: number, y: number, rx: number, ry: number, r: Dice, dab: number, flowers: number) {
  const layers: [number, number, number, number][] = [[0, 0.06, 1, 0.9], [1, 0.03, 0.96, 0.9], [2, 0, 0.88, 0.85], [3, -0.1, 0.74, 0.85], [4, -0.22, 0.56, 0.8], [5, -0.34, 0.36, 0.75]];
  for (const [tone, drop, wide, alpha] of layers) {
    g.fillStyle = PETALS[tone];
    g.globalAlpha = alpha;
    const count = Math.round(((rx * ry) / (dab * dab)) * 1.5 * wide);
    for (let i = 0; i < count; i += 1) {
      const a = r(0, TAU);
      const d = Math.sqrt(r()) * wide;
      const lump = 1 + Math.sin(a * 5 + x) * 0.09;
      g.beginPath();
      g.ellipse(x + (Math.cos(a) * d * lump - drop * 0.5) * rx, y + (Math.sin(a) * d * lump + drop) * ry, dab * r(0.5, 1.15), dab * r(0.35, 0.8), r(0, 3), 0, TAU);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  for (let i = 0; i < flowers; i += 1) {
    const a = r(0, TAU);
    const d = Math.sqrt(r()) * 0.95;
    flower(g, x + Math.cos(a) * d * rx, y + Math.sin(a) * d * ry, dab * r(0.7, 1.05), PETALS[Math.min(5, 3 + Math.floor(r(0, 2.4) - Math.sin(a) * d))], r(0, 1));
  }
}

function cherry(g: Ctx, x: number, base: number, h: number, r: Dice, dab: number, flowers: number) {
  const tone = "#5c3644";
  g.fillStyle = mix(tone, "#1c0c1c", 0.3);
  for (const k of [-2, -1, 1, 2]) {
    g.beginPath();
    g.moveTo(x + k * h * 0.02, base - h * 0.14);
    g.quadraticCurveTo(x + k * h * 0.045, base - 3, x + k * h * 0.09, base + 5);
    g.lineTo(x, base + 6);
    g.fill();
  }
  // Shaded blossom behind the boughs, the lit clouds in front.
  for (const [dx, dy, s] of [[-0.3, -0.6, 0.22], [0.28, -0.64, 0.24], [0, -0.78, 0.26]]) {
    bloom(g, x + dx * h, base + dy * h, s * h * 1.2, s * h * 0.8, r, dab, 0);
  }
  gnarl(g, x, base + 4, h * 0.34, -Math.PI / 2 + r(-0.2, 0.2), h * 0.1, 3, tone, r);
  for (const [dx, dy, s] of [[-0.42, -0.5, 0.18], [0.44, -0.54, 0.18], [-0.24, -0.72, 0.21], [0.22, -0.78, 0.22], [-0.02, -0.92, 0.2], [0.1, -0.6, 0.13]]) bloom(g, x + dx * h, base + dy * h, s * h * 1.25, s * h * 0.8, r, dab, Math.round(flowers * s * 5));
}

/** A swept tile roof with a bright eave, seen from the front. */
function eaves(g: Ctx, x: number, y: number, half: number, h: number, tone: string, r: Dice, size = 5) {
  g.fillStyle = "rgba(20, 8, 24, 0.45)";
  g.fillRect(x - half * 0.72, y, half * 1.44, h * 0.4);
  g.beginPath();
  g.moveTo(x - half * 0.42, y - h);
  g.lineTo(x + half * 0.42, y - h);
  g.quadraticCurveTo(x + half * 0.6, y - h * 0.26, x + half * 1.08, y - h * 0.28);
  g.quadraticCurveTo(x + half * 0.9, y + h * 0.16, x + half * 0.72, y + h * 0.12);
  g.lineTo(x - half * 0.72, y + h * 0.12);
  g.quadraticCurveTo(x - half * 0.9, y + h * 0.16, x - half * 1.08, y - h * 0.28);
  g.quadraticCurveTo(x - half * 0.6, y - h * 0.26, x - half * 0.42, y - h);
  g.closePath();
  shingles(g, x - half * 1.1, y - h, half * 2.2, h * 1.3, tone, size, r);
  g.strokeStyle = "#e8b45c";
  g.lineWidth = Math.max(1.2, h * 0.08);
  g.beginPath();
  g.moveTo(x - half * 1.08, y - h * 0.28);
  g.quadraticCurveTo(x - half * 0.9, y + h * 0.16, x - half * 0.72, y + h * 0.12);
  g.lineTo(x + half * 0.72, y + h * 0.12);
  g.quadraticCurveTo(x + half * 0.9, y + h * 0.16, x + half * 1.08, y - h * 0.28);
  g.stroke();
}

/** One storey: white walls between red posts, paper windows, a rail. */
function storey(g: Ctx, x: number, y: number, half: number, h: number, lamp: AddLamp, bays: number) {
  g.fillStyle = "#f4e6d8";
  g.fillRect(x - half, y - h, half * 2, h);
  const w = (half * 2) / bays;
  for (let i = 0; i < bays; i += 1) lamp(x - half + w * i + w * 0.24, y - h * 0.82, w * 0.52, h * 0.56, "#ffd48a");
  g.fillStyle = "#c23a34";
  for (let i = 0; i <= bays; i += 1) g.fillRect(x - half + w * i - 1.6, y - h, 3.2, h);
  g.fillRect(x - half - 6, y - h * 0.2, half * 2 + 12, 2);
  for (let px = x - half - 5; px <= x + half + 5; px += 4) g.fillRect(px, y - h * 0.2, 1, h * 0.2);
  g.fillStyle = "#7c2030";
  g.fillRect(x - half - 6, y - 2, half * 2 + 12, 3);
  rounded(g, x - half - 6, y - h, half * 2 + 12, h, 0.4, 0.14);
}

function pagoda(g: Ctx, x: number, base: number, r: Dice, lamp: AddLamp, floors = 5, size = 1) {
  let y = base;
  stones(g, x - 52 * size, y - 12 * size, 104 * size, 14 * size, "#b0a0a8", 6, r);
  y -= 12 * size;
  for (let i = 0; i < floors; i += 1) {
    const half = (38 - i * 4.4) * size;
    storey(g, x, y, half, 30 * size, lamp, i < 3 ? 5 : 3);
    y -= 30 * size;
    eaves(g, x, y + 4 * size, half * 1.5, 18 * size, "#4c5c86", r, 4.4);
    y -= 11 * size;
  }
  g.fillStyle = "#e8b45c";
  g.fillRect(x - 1.4, y - 44 * size, 2.8, 48 * size);
  for (let k = 0; k < 6; k += 1) g.fillRect(x - (6 - k * 0.7) * size, y - (6 + k * 5.4) * size, (12 - k * 1.4) * size, 2);
  g.beginPath();
  g.arc(x, y - 46 * size, 3.2, 0, TAU);
  g.fill();
}

function torii(g: Ctx, x: number, base: number, half: number, h: number) {
  const beam = (bx: number, by: number, bw: number, bh: number, tone: string) => {
    const paint = g.createLinearGradient(0, by, 0, by + bh);
    paint.addColorStop(0, mix(tone, "#ffe0c0", 0.4));
    paint.addColorStop(0.3, tone);
    paint.addColorStop(1, mix(tone, "#2a0818", 0.5));
    g.fillStyle = paint;
    g.fillRect(bx, by, bw, bh);
  };
  for (const side of [-1, 1]) {
    const post = g.createLinearGradient(x + side * half - 7, 0, x + side * half + 7, 0);
    post.addColorStop(0, "#6a1626");
    post.addColorStop(0.6, "#dc4434");
    post.addColorStop(0.85, "#ff8a68");
    post.addColorStop(1, "#b02c2c");
    g.fillStyle = post;
    g.beginPath();
    g.moveTo(x + side * (half - 2) - 5, base - h);
    g.lineTo(x + side * (half - 2) + 5, base - h);
    g.lineTo(x + side * (half + 4) + 6.5, base);
    g.lineTo(x + side * (half + 4) - 6.5, base);
    g.fill();
    g.fillStyle = "#2c1a28";
    g.fillRect(x + side * (half + 4) - 8.5, base - 16, 17, 18);
    // Grain.
    g.strokeStyle = "rgba(60, 8, 20, 0.35)";
    g.lineWidth = 0.7;
    g.beginPath();
    for (const o of [-3, -0.6, 2]) {
      g.moveTo(x + side * (half - 2) + o, base - h);
      g.lineTo(x + side * (half + 4) + o * 1.3, base - 16);
    }
    g.stroke();
  }
  beam(x - half - 14, base - h * 0.74, half * 2 + 28, h * 0.075, "#d23c30");
  g.fillStyle = "#2c1a28";
  g.fillRect(x - 9, base - h * 0.96, 18, h * 0.24);
  g.fillStyle = "#e8b45c";
  g.fillRect(x - 6.5, base - h * 0.935, 13, h * 0.19);
  g.fillStyle = "#5a2418";
  for (let k = 0; k < 3; k += 1) g.fillRect(x - 3 + (k % 2) * 1.4, base - h * (0.91 - k * 0.05), 5, 1.8);
  const curve = (dy: number, thick: number, reach: number) => {
    g.beginPath();
    g.moveTo(x - half - reach, base - h - dy - 9);
    g.quadraticCurveTo(x, base - h - dy + 7, x + half + reach, base - h - dy - 9);
    g.lineTo(x + half + reach - 4, base - h - dy - 9 + thick);
    g.quadraticCurveTo(x, base - h - dy + 7 + thick, x - half - reach + 4, base - h - dy - 9 + thick);
    g.closePath();
  };
  curve(4, 12, 26);
  g.fillStyle = "#d23c30";
  g.fill();
  curve(12, 9, 32);
  g.fillStyle = "#33202e";
  g.fill();
  curve(13, 2, 32);
  g.fillStyle = "#ffd9b8";
  g.fill();
  // The rope with its tassels and paper zigzags.
  g.strokeStyle = "#ecd49a";
  g.lineWidth = 5;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x - half + 4, base - h * 0.62);
  g.quadraticCurveTo(x, base - h * 0.44, x + half - 4, base - h * 0.62);
  g.stroke();
  g.strokeStyle = "rgba(130, 84, 40, 0.8)";
  g.lineWidth = 1;
  for (let t = 0.04; t < 1; t += 0.05) {
    const px = x - half + 4 + (half * 2 - 8) * t;
    const py = base - h * (0.62 - 0.36 * t * (1 - t));
    g.beginPath();
    g.moveTo(px - 2, py - 2.6);
    g.lineTo(px + 2, py + 2.6);
    g.stroke();
  }
  for (const t of [0.2, 0.5, 0.8]) {
    const px = x - half + 4 + (half * 2 - 8) * t;
    const py = base - h * (0.62 - 0.36 * t * (1 - t)) + 2;
    g.fillStyle = "#fffaf4";
    g.beginPath();
    g.moveTo(px - 3, py);
    g.lineTo(px + 3, py);
    g.lineTo(px + 1, py + 6);
    g.lineTo(px + 6, py + 6);
    g.lineTo(px + 3, py + 13);
    g.lineTo(px + 7, py + 13);
    g.lineTo(px + 1, py + 22);
    g.lineTo(px + 1, py + 15);
    g.lineTo(px - 3, py + 15);
    g.lineTo(px, py + 8);
    g.lineTo(px - 4, py + 8);
    g.fill();
  }
}

function stoneLantern(g: Ctx, x: number, base: number, size: number, r: Dice, lamp: AddLamp) {
  const tone = "#a29aa6";
  stones(g, x - size * 0.34, base - size * 0.16, size * 0.68, size * 0.2, tone, 5, r);
  stones(g, x - size * 0.11, base - size * 0.74, size * 0.22, size * 0.6, tone, 12, r);
  stones(g, x - size * 0.28, base - size * 0.82, size * 0.56, size * 0.1, mix(tone, "#ffffff", 0.2), 6, r);
  stones(g, x - size * 0.2, base - size * 1.12, size * 0.4, size * 0.3, tone, 10, r);
  lamp(x - size * 0.11, base - size * 1.08, size * 0.22, size * 0.22, "#ffc46a");
  g.beginPath();
  g.moveTo(x, base - size * 1.42);
  g.quadraticCurveTo(x + size * 0.12, base - size * 1.2, x + size * 0.42, base - size * 1.14);
  g.lineTo(x + size * 0.38, base - size * 1.07);
  g.lineTo(x - size * 0.38, base - size * 1.07);
  g.lineTo(x - size * 0.42, base - size * 1.14);
  g.quadraticCurveTo(x - size * 0.12, base - size * 1.2, x, base - size * 1.42);
  rocky(g, x - size / 2, base - size * 1.45, size, size * 0.42, tone, r, 6);
  for (let i = 0; i < 16; i += 1) glow(g, x + r(-0.34, 0.34) * size, base - r(0, 0.2) * size, r(2, 5), "#6f9a5c", 0.55);
}

/** Paper lanterns on a sagging rope. */
function garland(g: Ctx, from: [number, number], to: [number, number], sag: number, count: number, lamp: AddLamp) {
  const at = (t: number): [number, number] => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + sag * 4 * t * (1 - t)];
  g.strokeStyle = "#4a2838";
  g.lineWidth = 1.5;
  g.beginPath();
  for (let t = 0; t <= 1.001; t += 0.05) g.lineTo(...at(t));
  g.stroke();
  for (let i = 0; i < count; i += 1) {
    const [x, y] = at((i + 0.5) / count);
    g.fillStyle = "#33202e";
    g.fillRect(x - 4, y + 2, 8, 3);
    lamp(x - 8, y + 4, 16, 20, i % 2 ? "#ff7a5c" : "#ffd08a", true);
    g.fillRect(x - 4, y + 23, 8, 3);
    g.fillRect(x - 0.6, y + 26, 1.2, 7);
  }
}

export const sakura: Painted = {
  sky(c, offset, now, animate, place) {
    const shift = animate ? offset : 0;
    const air = SAKURA[place];
    const key = "sakura";
    const at = { place, air };
    heaven(c, key, place, air, shift, animate ? now : 0);
    land(c, { ...at, key: `${key}|far`, w: 1100, y: 170, h: 400, shift: shift * 0.05, scale: 1.25, mist: [120, 0.95], haze: 0.14, paint(g) {
      const r = dice(4);
      // The great mountain: ridges run down from the crater, snow lies between them.
      const slope = (x: number) => 24 + Math.abs(x) ** 1.22 * 0.62 + Math.max(0, 14 - Math.abs(x)) * -0.3;
      g.beginPath();
      g.moveTo(90, 420);
      for (let x = -330; x <= 330; x += 5) g.lineTo(420 + x, slope(x) + Math.sin(x * 0.4) * 1.4);
      g.lineTo(760, 420);
      g.closePath();
      g.save();
      g.clip();
      const body = g.createLinearGradient(200, 0, 640, 0);
      body.addColorStop(0, "#5f6ea6");
      body.addColorStop(0.5, "#8492c4");
      body.addColorStop(1, "#b4bce0");
      g.fillStyle = body;
      g.fillRect(80, 0, 700, 420);
      for (let i = 0; i < 230; i += 1) {
        const a = r(-1, 1);
        const len = r(60, 240);
        g.strokeStyle = i % 2 ? "rgba(48, 52, 104, 0.2)" : "rgba(240, 240, 255, 0.2)";
        g.lineWidth = r(0.8, 3);
        g.beginPath();
        const top = r(30, 210);
        const x = a * (top / 0.8);
        g.moveTo(420 + x, top + 10);
        g.quadraticCurveTo(420 + x * 1.3, top + len * 0.4, 420 + x * 1.3 + a * len * 0.95, top + len);
        g.stroke();
      }
      g.fillStyle = "#ffffff";
      for (let i = 0; i < 46; i += 1) {
        const a = (i / 45) * 2 - 1;
        const len = r(40, 96) + (i % 4 === 0 ? 26 : 0);
        g.globalAlpha = a > 0 ? 0.95 : 0.74;
        g.beginPath();
        g.moveTo(420 + a * 14 - 4, 14);
        g.lineTo(420 + a * 14 + 4, 14);
        g.quadraticCurveTo(420 + a * len * 0.6 + 7, 20 + len * 0.5, 420 + a * len * 1.02, 24 + len);
        g.quadraticCurveTo(420 + a * len * 0.6 - 7, 20 + len * 0.6, 420 + a * 14 - 4, 14);
        g.fill();
      }
      g.restore();
      g.globalAlpha = 1;
      for (const [base, amp, tone, waves] of [[270, 40, "#93a0cc", 3], [310, 34, "#a4a4c8", 4], [350, 26, "#b8aac8", 5]] as const) {
        g.beginPath();
        g.moveTo(0, 410);
        for (let x = 0; x <= 1100; x += 6) g.lineTo(x, base - Math.sin((x / 1100) * TAU * waves + base) * amp - Math.sin((x / 1100) * TAU * (waves * 3 + 1)) * 8 - Math.abs(Math.sin((x / 1100) * TAU * 60)) * 4);
        g.lineTo(1100, 410);
        g.closePath();
        rocky(g, 0, base - 60, 1100, 480 - base, tone, r, 0.3);
      }
    } });
    land(c, { ...at, key: `${key}|mid`, w: 1240, y: 170, h: 400, shift: shift * 0.14, scale: 1.5, edge: [1.8, -1.8, "#fff4ec", 0.55], mist: [220, 0.74], paint(g, lamp) {
      const r = dice(29);
      const hill = (x: number) => 316 - Math.sin((x / 1240) * TAU * 2 + 0.6) * 34 - Math.sin((x / 1240) * TAU * 5) * 12;
      g.beginPath();
      g.moveTo(0, 410);
      for (let x = 0; x <= 1240; x += 8) g.lineTo(x, hill(x));
      g.lineTo(1240, 410);
      g.closePath();
      g.save();
      g.clip();
      const grass = g.createLinearGradient(0, 260, 0, 400);
      grass.addColorStop(0, "#9ac07c");
      grass.addColorStop(1, "#5c8c74");
      g.fillStyle = grass;
      g.fillRect(0, 250, 1240, 160);
      for (let i = 0; i < 700; i += 1) {
        const x = r(0, 1240);
        blade(g, x, hill(x) + r(4, 90), r(4, 10), 1.2, -1.57 + r(-0.5, 0.5), 0);
        g.fillStyle = i % 2 ? "rgba(236, 250, 190, 0.4)" : "rgba(38, 84, 72, 0.35)";
        g.fill();
      }
      g.restore();
      // Groves on the hills, small trees in rows.
      for (let i = 0; i < 40; i += 1) {
        const x = i * 31 + r(-8, 8);
        const y = hill(x) + r(-2, 26) + (i % 3) * 8;
        g.fillStyle = "#5c3644";
        g.fillRect(x - 1.6, y - 20, 3.2, 20);
        bloom(g, x, y - 28, r(17, 27), r(13, 19), r, 3, 0);
      }
      pagoda(g, 300, hill(300) + 6, r, lamp, 5, 1.12);
      for (const x of [206, 396]) {
        cherry(g, x, hill(x) + 22, 104, r, 3.6, 24);
      }
      // A village and a smaller shrine on the next hill.
      for (const [x, half] of [[660, 30], [730, 38], [812, 28]]) {
        const y = hill(x) + 18;
        storey(g, x, y, half, 30, lamp, 4);
        eaves(g, x, y - 27, half * 1.5, 26, x === 730 ? "#8c4a58" : "#4c5c86", r, 5);
      }
      pagoda(g, 980, hill(980) + 8, r, lamp, 3, 0.94);
      for (const x of [590, 882, 1060, 1150, 60]) cherry(g, x, hill(x) + 26, r(88, 116), r, 3.6, 24);
    } });
    land(c, { ...at, key: `${key}|near`, w: 1200, y: 240, h: 330, shift: shift * 0.3, edge: [2, -2, "#fffaf2", 0.5], mist: [220, 0.24], haze: 0.1, paint(g, lamp) {
      const r = dice(83);
      const base = 334;
      for (const [x, h] of [[96, 286], [520, 236], [872, 292]]) cherry(g, x, base - 2, h, r, 5.6, 64);
      garland(g, [116, 196], [486, 204], 26, 7, lamp);
      garland(g, [900, 190], [1290, 196], 24, 7, lamp);
      garland(g, [-300, 190], [90, 196], 24, 7, lamp);
      torii(g, 312, base, 62, 138);
      stoneLantern(g, 212, base, 56, r, lamp);
      stoneLantern(g, 412, base, 56, r, lamp);
      stoneLantern(g, 1010, base, 60, r, lamp);
      // A red bridge over a stream.
      g.fillStyle = "#6f9cc0";
      g.fillRect(622, base - 12, 170, 14);
      g.fillStyle = "rgba(255, 255, 255, 0.6)";
      for (let i = 0; i < 18; i += 1) g.fillRect(622 + r(0, 150), base - r(1, 11), r(8, 24), 0.9);
      for (const [dy, thick, tone] of [[0, 11, "#a32a30"], [-2, 5, "#e2503c"], [-32, 5, "#d23c30"], [-34, 2, "#ff9a78"]] as const) {
        g.strokeStyle = tone;
        g.lineWidth = thick;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(606, base - 6 + dy);
        g.quadraticCurveTo(706, base - 74 + dy, 806, base - 6 + dy);
        g.stroke();
      }
      for (let t = 0; t <= 1.001; t += 0.125) {
        const px = 606 + 200 * t;
        const py = base - 6 - 136 * t * (1 - t);
        g.fillStyle = "#c23a34";
        g.fillRect(px - 2.4, py - 36, 4.8, 36);
        g.fillStyle = "#e8b45c";
        g.fillRect(px - 3.4, py - 40, 6.8, 5);
      }
      // Azaleas along the path.
      for (let i = 0; i < 24; i += 1) {
        const x = i * 50 + r(0, 30);
        if (x > 610 && x < 800) continue;
        for (let k = 0; k < 34; k += 1) {
          blade(g, x + r(-24, 24), base + 2 - r(0, 1) ** 1.5 * 24, r(5, 11), 2.4, r(-2.6, -0.5), 0);
          g.fillStyle = mix("#3c6e58", "#b4d48c", r(0, 0.8));
          g.fill();
        }
        for (let k = 0; k < 7; k += 1) flower(g, x + r(-22, 22), base - r(3, 22), r(3, 4.6), ["#ff86b0", "#fff0f4", "#ffb4cc"][k % 3], r(0, 1));
      }
    } });
  },
  ground(c, offset, _now, _animate, place) {
    land(c, { key: "sakura|ground", place, air: SAKURA[place], w: 960, y: GROUND, h: DEEP, shift: offset, base(g) {
      const lawn = g.createLinearGradient(0, 0, 0, DEEP);
      lawn.addColorStop(0, "#8cbc6c");
      lawn.addColorStop(0.4, "#5a945e");
      lawn.addColorStop(1, "#356a5a");
      g.fillStyle = lawn;
      g.fillRect(0, 0, 960, DEEP);
    }, paint(g) {
      const r = dice(37);
      for (let i = 0; i < 900; i += 1) {
        const y = r(4, DEEP + 6);
        blade(g, r(0, 960), y, r(5, 12), 1.3, -1.57 + r(-0.6, 0.6), r(-2, 2));
        g.fillStyle = mix(i % 2 ? "#2f6a54" : "#d4ec94", "#5a945e", r(0.1, 0.7));
        g.fill();
      }
      // Stepping stones, worn smooth.
      for (let i = 0; i < 12; i += 1) {
        const x = i * 80 + 30 + r(-6, 6);
        const w = r(25, 33);
        glow(g, x, 44, w * 1.1, "#1c4440", 0.7, 1.4);
        const stone = g.createRadialGradient(x + 8, 32, 2, x, 38, w * 1.1);
        stone.addColorStop(0, "#f2ecec");
        stone.addColorStop(0.6, "#b8b0bc");
        stone.addColorStop(1, "#7c7690");
        g.fillStyle = stone;
        g.beginPath();
        g.ellipse(x, 38, w, 10.5, r(-0.04, 0.04), 0, TAU);
        g.fill();
        for (let k = 0; k < 16; k += 1) {
          g.fillStyle = k % 2 ? "rgba(255, 255, 255, 0.4)" : "rgba(70, 62, 92, 0.35)";
          g.fillRect(x + r(-0.8, 0.8) * w, 38 + r(-7, 7), r(1, 4), 0.9);
        }
      }
      // Fallen petals drift together.
      for (let i = 0; i < 420; i += 1) {
        const x = r(0, 960);
        g.fillStyle = PETALS[2 + Math.floor(r(0, 3.99))];
        g.beginPath();
        g.ellipse(x, 5 + r(0, 1) * 62, r(1.5, 3.4), r(0.9, 1.8), r(0, 3), 0, TAU);
        g.fill();
      }
      for (let i = 0; i < 20; i += 1) flower(g, r(0, 960), r(10, 62), r(3, 4.6), PETALS[4], r(0, 1));
      g.fillStyle = "#f0fbc8";
      g.fillRect(0, 0, 960, 2.4);
    } });
  },
  front(c, now, animate, full, place) {
    const t = animate ? now / 1000 : 3;
    const gust = place === 3 ? 2.6 : 1;
    // Petals tumble: they show their edge, then their face.
    c.save();
    for (let i = 0; i < (full ? 34 : 18); i += 1) {
      const x = wrap(rnd(i + 3) * 540 - t * (22 + rnd(i) * 26) * gust + Math.sin(t * 1.3 + i) * 14, 540) - 30;
      const y = wrap(rnd(i + 50) * 600 + t * (16 + rnd(i + 7) * 22), 600) - 20;
      const size = 2.6 + rnd(i + 12) * 3.6;
      c.save();
      c.translate(x, y);
      c.rotate(t * (0.6 + rnd(i)) + i);
      c.scale(1, 0.3 + 0.7 * Math.abs(Math.sin(t * 1.9 + i)));
      c.globalAlpha = 0.9;
      c.fillStyle = PETALS[2 + (i % 4)];
      c.beginPath();
      c.moveTo(-size, 0);
      c.bezierCurveTo(-size * 0.4, -size * 0.9, size * 0.7, -size * 0.8, size, -size * 0.16);
      c.lineTo(size * 0.72, 0);
      c.lineTo(size, size * 0.16);
      c.bezierCurveTo(size * 0.7, size * 0.8, -size * 0.4, size * 0.9, -size, 0);
      c.fill();
      c.restore();
    }
    c.restore();
    wash(c, place, { 1: ["#ffd4b8", "#ffb89c", 0.24], 2: ["#a4aae4", "#b4b4e4", 0.3], 3: ["#b0a8b4", "#c0b4bc", 0.3], 4: ["#c0a0ec", "#dcb0e4", 0.26] });
    if (place === 3 && animate) {
      rain(c, "#fbeef4", 1.3, 1, now, full);
      if (full) sheet(c, "#ffe4f0", 1, now);
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Dragon Peak
// ---------------------------------------------------------------------------------------------

const EMBER: Air[] = [
  { stops: [[0, "#24101e"], [0.32, "#5e1c2a"], [0.66, "#b8402c"], [1, "#f49a4a"]], disc: [104, 330, 36, "#ffe2a0", "#ff9a4c"], halo: "#ffae5a", cloud: ["#e0684a", "#2a1420", 2], tint: "#ffffff", mist: "#b04a34", lamp: 0.9 },
  { stops: [[0, "#3a1226"], [0.32, "#9a2c2c"], [0.66, "#ee6c2e"], [1, "#ffcc6a"]], disc: [104, 350, 44, "#fff0b4", "#ffa84c"], halo: "#ffc868", cloud: ["#ff9a5c", "#4c1628", 2], tint: "#ffbc98", mist: "#e07038", lamp: 0.9 },
  { stops: [[0, "#060818"], [0.4, "#1a1e40"], [0.72, "#4a2c4c"], [1, "#a4483c"]], disc: [104, 140, 36, "#ffe4cc", "#c89a90"], moon: true, halo: "#e8b8a8", stars: 1, cloud: ["#8a4a5c", "#0c0e20", 1.4], tint: "#a0a0d0", mist: "#5c3448", lamp: 1 },
  { stops: [[0, "#121014"], [0.4, "#332a2c"], [0.72, "#5e4238"], [1, "#a0583a"]], halo: "#e8a070", cloud: ["#7c5c54", "#141014", 3.4], tint: "#a89a98", mist: "#6a463c", lamp: 1 },
  { stops: [[0, "#060314"], [0.4, "#1e0c3a"], [0.72, "#5c1c58"], [1, "#d84c54"]], disc: [104, 150, 44, "#ffb4a4", "#8c2c48"], moon: true, halo: "#ff6a70", stars: 1, nebula: ["#7a2fc0", "#e04a78", "#ff8a4c", "#4a4fd0"], cloud: ["#b04a84", "#180a30", 0.8], tint: "#b494e0", mist: "#7c2c5c", lamp: 1 },
];

/** Molten rock along points: a wide glow, a red skin, a bright heart. */
function lava(g: Ctx, points: [number, number][], width: number) {
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const [w, color] of [[width * 4.6, "rgba(255, 70, 20, 0.1)"], [width * 3, "rgba(255, 90, 24, 0.18)"], [width * 1.5, "#b4240f"], [width, "#ff5a1c"], [width * 0.62, "#ffa030"], [width * 0.26, "#fff0a4"]] as const) {
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(...points[0]);
    points.slice(1).forEach(([x, y], i) => {
      const next = points[i + 2];
      if (next) g.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
      else g.lineTo(x, y);
    });
    g.lineWidth = w;
    g.stroke();
  }
}

function dragon(c: Ctx, x: number, y: number, size: number, t: number, color: string) {
  // The wings beat from just below the back to high above it.
  const flap = 0.42 + 0.58 * Math.sin(t);
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.fillStyle = color;
  c.beginPath();
  // Neck, body and a tail that ends in a spade.
  c.moveTo(-46, -8);
  c.lineTo(-36, -14);
  c.lineTo(-32, -20);
  c.lineTo(-29, -13);
  c.quadraticCurveTo(-18, -10, -8, -4);
  c.quadraticCurveTo(12, -8, 30, 0);
  c.quadraticCurveTo(52, 10 + flap * 3, 76, 2);
  c.lineTo(86, -5);
  c.lineTo(84, 9);
  c.lineTo(75, 5);
  c.quadraticCurveTo(50, 16 + flap * 3, 26, 9);
  c.quadraticCurveTo(4, 14, -10, 6);
  c.quadraticCurveTo(-22, 0, -32, -5);
  c.closePath();
  c.fill();
  for (const [k, far] of [[1, 0], [0.86, 6]]) {
    // A long arm to the claw, then skin stretched between four fingers.
    const at = (px: number, py: number): [number, number] => [px + far, -py * flap * k];
    c.beginPath();
    c.moveTo(-10 + far, -3);
    c.lineTo(...at(-20, 34));
    c.lineTo(...at(-24, 42));
    c.lineTo(...at(-13, 38));
    c.quadraticCurveTo(...at(10, 66), ...at(46, 74));
    c.quadraticCurveTo(...at(34, 56), ...at(44, 46));
    c.quadraticCurveTo(...at(28, 38), ...at(36, 22));
    c.quadraticCurveTo(...at(22, 20), 20 + far, 4);
    c.fill();
  }
  c.restore();
}

/** Basalt: six-sided columns packed together, with lit tops. */
function basalt(g: Ctx, x: number, base: number, count: number, high: number, r: Dice, tone: string) {
  const list = Array.from({ length: count }, (_, i) => ({ x: x + i * 15 + r(-2, 2), h: high * (0.35 + 0.65 * Math.sin(((i + 0.6) / count) * Math.PI)) * r(0.7, 1.1) }));
  for (const { x: cx, h } of [...list].sort((a, b) => b.h - a.h)) {
    const w = 10;
    const top = base - h;
    for (const [from, to, color] of [[-w, -w * 0.4, mix(tone, "#07040c", 0.6)], [-w * 0.4, w * 0.45, tone], [w * 0.45, w, mix(tone, "#ffb088", 0.28)]] as const) {
      g.fillStyle = color;
      g.fillRect(cx + from, top, to - from + 0.4, h + 6);
    }
    for (let y = top + r(10, 24); y < base; y += r(16, 34)) {
      g.fillStyle = "rgba(6, 3, 10, 0.6)";
      g.fillRect(cx - w, y, w * 2, 1.4);
      g.fillStyle = "rgba(255, 200, 170, 0.16)";
      g.fillRect(cx - w, y + 1.4, w * 2, 0.9);
    }
    g.fillStyle = mix(tone, "#ffc4a0", 0.42);
    g.beginPath();
    for (const [dx, dy] of [[-w, 0], [-w * 0.4, -4], [w * 0.45, -4], [w, 0], [w * 0.45, 3.4], [-w * 0.4, 3.4]]) g.lineTo(cx + dx, top + dy);
    g.fill();
  }
}

/** A fluted column with a carved head; `whole` false leaves it broken. */
function column(g: Ctx, x: number, base: number, h: number, half: number, whole: boolean, r: Dice) {
  const tone = "#7c5a5e";
  const top = base - h;
  stones(g, x - half - 5, base - 9, half * 2 + 10, 12, tone, 6, r);
  g.save();
  g.beginPath();
  g.moveTo(x - half, base - 8);
  g.lineTo(x - half * 0.9, top + (whole ? 0 : r(2, 9)));
  if (!whole) for (const [dx, dy] of [[-0.5, -5], [-0.1, 6], [0.35, -3]]) g.lineTo(x + dx * half, top + dy);
  g.lineTo(x + half * 0.9, top + (whole ? 0 : r(4, 12)));
  g.lineTo(x + half, base - 8);
  g.closePath();
  g.clip();
  g.fillStyle = tone;
  g.fillRect(x - half, top - 8, half * 2, h + 8);
  for (let k = 0; k < 6; k += 1) {
    const fx = x - half + (k + 0.5) * (half / 3);
    g.fillStyle = "rgba(20, 6, 16, 0.5)";
    g.fillRect(fx - 1.4, top - 8, 1.9, h + 8);
    g.fillStyle = "rgba(255, 220, 196, 0.24)";
    g.fillRect(fx + 0.6, top - 8, 0.9, h + 8);
  }
  for (let y = base - 8 - h * 0.24; y > top; y -= h * 0.24) {
    g.fillStyle = "rgba(20, 6, 16, 0.6)";
    g.fillRect(x - half, y, half * 2, 1.4);
  }
  for (let i = 0; i < 14; i += 1) glow(g, x + r(-1, 1) * half, r(top, base), r(2, 7), "#1e0c18", 0.5);
  rounded(g, x - half, top - 8, half * 2, h + 8, 0.6, 0.3);
  g.restore();
  if (!whole) return;
  g.fillStyle = mix(tone, "#ffd8c0", 0.24);
  g.fillRect(x - half - 3, top - 4, half * 2 + 6, 5);
  g.fillRect(x - half - 6, top - 9, half * 2 + 12, 6);
  g.fillStyle = "rgba(20, 6, 16, 0.5)";
  g.fillRect(x - half - 3, top + 1, half * 2 + 6, 2);
}

/** What is left of an old dragon: ribs, spine and skull. */
function bones(g: Ctx, x: number, base: number, size: number) {
  g.lineCap = "round";
  for (const [dw, tone] of [[2.4, "#2a1420"], [0, "#cdb39c"], [-2.6, "#fbeed6"]] as const) {
    g.strokeStyle = tone;
    for (let i = 0; i < 7; i += 1) {
      const px = x + i * size * 0.26;
      const h = size * (0.94 - Math.abs(i - 2.4) * 0.12);
      g.lineWidth = Math.max(0.8, size * 0.062 + dw);
      g.beginPath();
      g.moveTo(px, base + 4);
      g.bezierCurveTo(px - size * 0.22, base - h * 0.5, px - size * 0.1, base - h, px + size * 0.3, base - h * 0.96);
      g.stroke();
    }
    g.lineWidth = Math.max(0.8, size * 0.08 + dw);
    g.beginPath();
    g.moveTo(x + size * 0.22, base - size * 0.72);
    g.quadraticCurveTo(x + size * 0.9, base - size * 1.1, x + size * 1.9, base - size * 0.34);
    g.quadraticCurveTo(x + size * 2.3, base - size * 0.02, x + size * 2.7, base);
    g.stroke();
  }
  // The skull rests on its jaw.
  const sx = x - size * 0.66;
  g.beginPath();
  g.moveTo(sx + size * 0.4, base - size * 0.2);
  g.quadraticCurveTo(sx + size * 0.36, base - size * 0.5, sx + size * 0.06, base - size * 0.5);
  g.quadraticCurveTo(sx - size * 0.3, base - size * 0.4, sx - size * 0.56, base - size * 0.22);
  g.lineTo(sx - size * 0.52, base - size * 0.08);
  g.lineTo(sx + size * 0.1, base - size * 0.04);
  g.lineTo(sx + size * 0.3, base);
  g.closePath();
  const bone = g.createLinearGradient(0, base - size * 0.5, 0, base);
  bone.addColorStop(0, "#fff2da");
  bone.addColorStop(1, "#a07c70");
  g.fillStyle = bone;
  g.fill();
  g.strokeStyle = "#2a1420";
  g.lineWidth = 1.3;
  g.stroke();
  for (const [dx, dy] of [[0.36, -0.44], [0.24, -0.5]]) {
    g.fillStyle = "#d8c0a4";
    g.beginPath();
    g.moveTo(sx + dx * size, base + dy * size + 4);
    g.quadraticCurveTo(sx + (dx + 0.24) * size, base + (dy - 0.12) * size, sx + (dx + 0.4) * size, base + (dy - 0.36) * size);
    g.quadraticCurveTo(sx + (dx + 0.12) * size, base + (dy - 0.2) * size, sx + (dx - 0.1) * size, base + dy * size + 2);
    g.fill();
    g.stroke();
  }
  g.fillStyle = "#24101c";
  g.beginPath();
  g.ellipse(sx + size * 0.08, base - size * 0.32, size * 0.1, size * 0.07, -0.3, 0, TAU);
  g.ellipse(sx - size * 0.42, base - size * 0.22, size * 0.045, size * 0.03, -0.3, 0, TAU);
  g.fill();
  g.fillStyle = "#fff6e4";
  for (let k = 0; k < 7; k += 1) {
    g.beginPath();
    g.moveTo(sx - size * (0.5 - k * 0.085), base - size * 0.09);
    g.lineTo(sx - size * (0.47 - k * 0.085), base + size * 0.03);
    g.lineTo(sx - size * (0.44 - k * 0.085), base - size * 0.085);
    g.fill();
  }
}

function brazier(g: Ctx, x: number, base: number, size: number) {
  g.strokeStyle = "#1c1018";
  g.lineWidth = size * 0.1;
  g.lineCap = "round";
  g.beginPath();
  for (const k of [-0.4, 0.4]) {
    g.moveTo(x + k * size, base);
    g.lineTo(x - k * size * 0.3, base - size * 0.8);
  }
  g.stroke();
  const bowl = g.createLinearGradient(x - size * 0.5, 0, x + size * 0.5, 0);
  bowl.addColorStop(0, "#2a1620");
  bowl.addColorStop(0.75, "#a05c44");
  bowl.addColorStop(1, "#5c3030");
  g.fillStyle = bowl;
  g.beginPath();
  g.moveTo(x - size * 0.52, base - size);
  g.quadraticCurveTo(x - size * 0.4, base - size * 0.6, x, base - size * 0.6);
  g.quadraticCurveTo(x + size * 0.4, base - size * 0.6, x + size * 0.52, base - size);
  g.fill();
}

function flame(g: Ctx, x: number, y: number, size: number, r: Dice) {
  g.save();
  g.globalCompositeOperation = "lighter";
  glow(g, x, y - size * 0.4, size * 2.6, "#ff7a2c", 0.55);
  g.restore();
  for (const [k, color] of [[1, "#e8401c"], [0.74, "#ff8a28"], [0.48, "#ffd264"], [0.24, "#fffbe0"]] as const)
    for (const [dx, h] of [[-0.24, 0.8], [0.22, 0.95], [0, 1.4]]) {
      const w = size * 0.36 * k;
      const tall = size * h * k;
      const px = x + dx * size * k;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(px - w, y);
      g.bezierCurveTo(px - w * 1.1, y - tall * 0.5, px - w * 0.1, y - tall * 0.5, px + r(-1, 1), y - tall);
      g.bezierCurveTo(px + w * 0.3, y - tall * 0.6, px + w * 1.2, y - tall * 0.5, px + w, y);
      g.quadraticCurveTo(px, y + size * 0.16, px - w, y);
      g.fill();
    }
}

const RIVERS: [number, [number, number][]][] = [
  [7, [[512, 82], [506, 128], [526, 176], [508, 232], [536, 300], [520, 380], [548, 470]]],
  [5, [[498, 84], [474, 140], [482, 196], [446, 256], [440, 330], [396, 420], [388, 480]]],
  [5, [[528, 84], [556, 146], [552, 204], [598, 266], [606, 344], [660, 430], [668, 480]]],
  [3, [[526, 176], [560, 222], [566, 290], [584, 350]]],
  [3, [[482, 196], [496, 262], [480, 340], [492, 410]]],
];

export const dragonPeak: Painted = {
  sky(c, offset, now, animate, place) {
    const shift = animate ? offset : 0;
    const air = EMBER[place];
    const key = "ember";
    const at = { place, air };
    const time = animate ? now : 0;
    heaven(c, key, place, air, shift, time);
    // Ash climbs from the crater, lit red from below.
    const peak = x0(shift * 0.08, 1300, 512);
    if (peak < WIDTH + 190) {
      const plume = picture(`${key}|plume|${place}`, 420, 300, (g) => {
        const r = dice(9);
        for (let i = 0; i < 90; i += 1) {
          const t = r();
          glow(g, 130 + t * t * 230 + r(-1, 1) * (16 + t * 60), 280 - t * 230 + r(-14, 14), 18 + t * 44, mix(air.cloud[1], "#0c060c", 0.2), 0.5);
        }
        for (let i = 0; i < 80; i += 1) {
          const t = r();
          glow(g, 122 + t * t * 220 + r(-1, 1) * (14 + t * 46), 292 - t * 215 + r(-10, 10), 9 + t * 24, mix("#ff6a28", air.cloud[0], Math.min(1, t * 1.6)), 0.4 * (1 - t * 0.6));
        }
      }, 0.75);
      c.drawImage(plume, peak - 124, -96 + Math.sin(time / 2600) * 3, 420, 300);
      c.save();
      c.globalCompositeOperation = "lighter";
      glow(c, peak, 190, 150 + Math.sin(time / 900) * 8, "#ff5c20", 0.7);
      c.restore();
    }
    land(c, { ...at, key: `${key}|far`, w: 1000, y: 230, h: 340, shift: shift * 0.05, scale: 1, mist: [110, 0.9], haze: 0.3, paint(g) {
      const r = dice(16);
      const tops = Array.from({ length: 15 }, (_, i) => [i * 70 + r(-20, 20), r(60, 190)] as const);
      g.beginPath();
      g.moveTo(-10, 350);
      for (const [x, y] of tops) {
        g.lineTo(x - 26, y + 70);
        g.lineTo(x, y);
        g.lineTo(x + 22, y + 50);
      }
      g.lineTo(1020, 350);
      g.closePath();
      rocky(g, 0, 40, 1000, 310, "#5a2a38", r, 0.8);
    } });
    land(c, { ...at, key: `${key}|peak`, w: 1300, y: 100, h: 470, shift: shift * 0.08, scale: 1.5, edge: [2.2, -1.4, "#ff9a6a", 0.65], mist: [260, 0.76], paint(g) {
      const r = dice(45);
      const cone = (cx: number, top: number, crater: number, spread: number) => {
        g.beginPath();
        g.moveTo(cx - spread, 480);
        for (let t = 0; t <= 1.001; t += 0.05) g.lineTo(cx - crater - (spread - crater) * (1 - t) ** 1.55 + Math.sin(t * 40) * 3, 480 - (480 - top) * t);
        g.quadraticCurveTo(cx, top + 14, cx + crater, top - 4);
        for (let t = 1; t >= -0.001; t -= 0.05) g.lineTo(cx + crater + (spread - crater) * (1 - t) ** 1.55 + Math.sin(t * 34) * 3, 480 - (480 - top) * t);
        g.closePath();
        rocky(g, cx - spread, top - 10, spread * 2, 490 - top, "#57303a", r, 1.1);
        // Gullies run down the flanks.
        for (let i = 0; i < 80; i += 1) {
          const a = r(-1, 1);
          const start = r(top + 6, 330);
          const wide = crater + (spread - crater) * ((start - top) / (480 - top)) ** 1.55;
          g.strokeStyle = i % 2 ? "rgba(14, 6, 16, 0.42)" : "rgba(255, 170, 130, 0.16)";
          g.lineWidth = r(1, 4);
          g.beginPath();
          g.moveTo(cx + a * wide * 0.86, start);
          g.quadraticCurveTo(cx + a * wide * 1.0, start + 44, cx + a * wide * 1.45, start + r(70, 130));
          g.stroke();
        }
      };
      cone(1010, 236, 16, 270);
      cone(120, 268, 14, 230);
      cone(512, 84, 28, 330);
    }, shine(g) {
      for (const [w, points] of RIVERS) lava(g, points, w);
      glow(g, 512, 84, 44, "#ffb04c", 0.9, 1.3);
      lava(g, [[1010, 238], [1002, 290], [1024, 350], [1010, 430]], 4);
    } });
    for (let i = 0; i < 3; i += 1) {
      const t = time / 1000 + i * 40;
      dragon(c, wrap(520 - t * (13 + i * 5) - shift * (0.1 + i * 0.03) + i * 260, 800) - 160, 116 + i * 62 + Math.sin(t * 0.7) * 12, 0.34 + (i % 2) * 0.26, t * 3.4, mix(air.stops[0][1], "#0a0408", i % 2 ? 0.55 : 0.2));
    }
    land(c, { ...at, key: `${key}|ruins`, w: 1200, y: 300, h: 270, shift: shift * 0.2, edge: [2, -1.8, "#ffb48c", 0.6], mist: [150, 0.55], paint(g) {
      const r = dice(61);
      g.beginPath();
      g.moveTo(0, 280);
      for (let x = 0; x <= 1200; x += 8) g.lineTo(x, 212 - Math.sin((x / 1200) * TAU * 3 + 1) * 20 - Math.sin((x / 1200) * TAU * 11) * 7);
      g.lineTo(1200, 280);
      g.closePath();
      rocky(g, 0, 170, 1200, 110, "#4a2834", r);
      // The dragon temple: steps, columns, a cracked pediment.
      for (let k = 0; k < 4; k += 1) stones(g, 196 + k * 10, 222 - k * 9, 248 - k * 20, 10, "#7c5a5e", 9, r);
      for (const [x, whole] of [[250, true], [290, true], [330, true], [372, true], [408, false]] as const) column(g, x, 194, whole ? 110 : 64, 10, whole, r);
      stones(g, 232, 64, 158, 13, "#7c5a5e", 12, r);
      g.beginPath();
      g.moveTo(226, 65);
      g.lineTo(308, 24);
      g.lineTo(344, 42);
      g.lineTo(350, 34);
      g.lineTo(396, 62);
      g.closePath();
      rocky(g, 226, 20, 174, 48, "#8a666a", r, 3);
      for (const [x, h, whole] of [[620, 126, true], [668, 58, false], [716, 96, false], [1000, 118, true], [1046, 118, true], [1096, 70, false]] as const) column(g, x, 224, h, 10, whole, r);
      stones(g, 986, 92, 76, 12, "#7c5a5e", 12, r);
      for (const x of [214, 432, 580, 960]) brazier(g, x, 226, 26);
      basalt(g, 780, 240, 9, 104, r, "#3c222e");
      basalt(g, 490, 246, 5, 78, r, "#3c222e");
    }, shine(g) {
      const r = dice(3);
      for (const x of [214, 432, 580, 960]) flame(g, x, 200, 19, r);
    } });
    land(c, { ...at, key: `${key}|near`, w: 1240, y: 400, h: 170, shift: shift * 0.38, edge: [2, -2, "#ff9c70", 0.7], mist: [90, 0.2], paint(g) {
      const r = dice(92);
      const tone = "#2e1a26";
      basalt(g, 24, 176, 10, 130, r, tone);
      basalt(g, 430, 176, 7, 92, r, tone);
      basalt(g, 830, 176, 12, 140, r, tone);
      // Obsidian blades.
      for (let i = 0; i < 34; i += 1) {
        const x = i * 37 + r(-10, 10);
        const h = r(16, 48);
        const lean = r(-12, 12);
        for (const [side, color] of [[-1, "#1a0e1a"], [1, "#6a3c4a"]] as const) {
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(x + lean, 172 - h);
          g.lineTo(x + side * h * 0.2, 176);
          g.lineTo(x + h * 0.03, 176);
          g.fill();
        }
      }
      bones(g, 260, 172, 58);
      bones(g, 1130, 172, 40);
      // A nest with three eggs.
      for (const [x, size, tint] of [[668, 19, "#d85a3c"], [700, 23, "#e8a04c"], [730, 18, "#8a5cb0"]] as const) {
        const egg = g.createRadialGradient(x + size * 0.3, 160 - size * 1.1, 1, x, 164 - size * 0.7, size * 1.3);
        egg.addColorStop(0, mix(tint, "#fff4dc", 0.7));
        egg.addColorStop(0.5, tint);
        egg.addColorStop(1, mix(tint, "#1c0a1c", 0.7));
        g.fillStyle = egg;
        g.save();
        g.beginPath();
        g.ellipse(x, 166 - size * 0.8, size * 0.74, size, 0, 0, TAU);
        g.fill();
        g.clip();
        g.strokeStyle = "rgba(30, 8, 20, 0.4)";
        g.lineWidth = 0.9;
        for (let ry = -2; ry < 8; ry += 1)
          for (let rx = -5; rx < 6; rx += 1) {
            g.beginPath();
            g.arc(x + (rx + (ry % 2) * 0.5) * size * 0.3, 166 - size * 1.8 + ry * size * 0.26, size * 0.17, 0, Math.PI);
            g.stroke();
          }
        g.restore();
      }
      g.lineCap = "round";
      for (let i = 0; i < 70; i += 1) {
        const x = r(640, 758);
        g.strokeStyle = mix("#2a1620", "#9a6448", r(0, 0.8));
        g.lineWidth = r(1.2, 3);
        g.beginPath();
        g.moveTo(x - r(8, 24), 172 - r(0, 10));
        g.quadraticCurveTo(x, 172 - r(4, 20), x + r(8, 24), 172 - r(0, 10));
        g.stroke();
      }
    }, shine(g) {
      for (const x of [560, 1050]) {
        glow(g, x, 170, 60, "#ff6a24", 0.55, 1.4);
        lava(g, [[x - 34, 170], [x, 166], [x + 34, 170]], 6);
      }
    } });
  },
  ground(c, offset, now, animate, place) {
    const air = EMBER[place];
    // Plates of cooled rock drift on fire: the gaps between them glow.
    const plates = (draw: (path: [number, number][], tone: number) => void) => {
      const rows = 4;
      const cols = 24;
      // Corners sit on the seams between rows, two to a plate.
      const at = (i: number, k: number): [number, number] => {
        const q = dice(wrap(i, cols * 2) * 7 + k * 131 + 3);
        return [(i / (cols * 2)) * 960 + q(-5, 5), k === 0 ? -4 : (k / rows) * (DEEP + 6) + q(-4, 4)];
      };
      for (let k = 0; k < rows; k += 1)
        for (let i = 0; i < cols; i += 1) {
          const from = i * 2 + (k % 2);
          const corners = [at(from, k), at(from + 1, k), at(from + 2, k), at(from + 2, k + 1), at(from + 1, k + 1), at(from, k + 1)];
          const cx = corners.reduce((sum, p) => sum + p[0], 0) / 6;
          const cy = corners.reduce((sum, p) => sum + p[1], 0) / 6;
          draw(corners.map(([x, y]) => [cx + (x - cx) * 0.88, cy + (y - cy) * (k ? 0.8 : 0.9)]), rnd(i * 5 + k * 17));
        }
    };
    land(c, { key: "ember|ground", place, air: { ...air, tint: "#ffffff" }, w: 960, y: GROUND, h: DEEP, shift: offset, base(g) {
      const fire = g.createLinearGradient(0, 0, 0, DEEP);
      fire.addColorStop(0, "#ff9a3a");
      fire.addColorStop(0.4, "#ee5418");
      fire.addColorStop(1, "#a01e10");
      g.fillStyle = fire;
      g.fillRect(0, 0, 960, DEEP);
      const r = dice(5);
      for (let i = 0; i < 120; i += 1) glow(g, r(0, 960), r(0, DEEP), r(5, 16), i % 2 ? "#fff0a0" : "#c02a10", 0.5, 1.6);
    }, paint(g) {
      const r = dice(71);
      plates((path, tone) => {
        const ys = path.map((p) => p[1]);
        const xs = path.map((p) => p[0]);
        const [top, low, left, right] = [Math.min(...ys), Math.max(...ys), Math.min(...xs), Math.max(...xs)];
        g.lineJoin = "round";
        g.beginPath();
        for (const p of path) g.lineTo(...p);
        g.closePath();
        g.strokeStyle = "#5a1410";
        g.lineWidth = 1.6;
        g.stroke();
        rocky(g, left, top, right - left, low - top, mix("#3a222c", "#5c3840", tone), r, 5);
        g.save();
        g.beginPath();
        for (const p of path) g.lineTo(...p);
        g.closePath();
        g.clip();
        const light = g.createLinearGradient(0, top, 0, low);
        light.addColorStop(0, "rgba(255, 190, 150, 0.36)");
        light.addColorStop(0.26, "rgba(255, 190, 150, 0)");
        light.addColorStop(0.7, "rgba(10, 2, 10, 0)");
        light.addColorStop(1, "rgba(255, 90, 30, 0.34)");
        g.fillStyle = light;
        g.fillRect(left, top, right - left, low - top);
        g.restore();
      });
      g.fillStyle = "#ffd9a8";
      g.fillRect(0, 0, 960, 2.2);
    } });
    if (!animate) return;
    // Heat pulses through the cracks.
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i += 1) glow(c, wrap(i * 130 - offset + rnd(i) * 60, 620) - 70, GROUND + 38, 62, "#ff5a18", 0.13 + 0.11 * Math.sin(now / 700 + i * 2), 1.5);
    c.restore();
  },
  front(c, now, animate, full, place) {
    const t = animate ? now / 1000 : 3;
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < (full ? 30 : 16); i += 1) {
      const life = wrap(rnd(i) + t * (0.07 + rnd(i + 5) * 0.09), 1);
      const x = wrap(rnd(i + 3) * 540 - t * (20 + rnd(i) * 24) + Math.sin(t * 2 + i) * 14, 540) - 30;
      const y = GROUND - life * (300 + rnd(i + 8) * 260);
      const size = (1.3 + rnd(i + 2) * 2) * (1 - life * 0.5);
      glow(c, x, y, size * 3.6, "#ff7a2a", 0.7 * (1 - life));
      glow(c, x, y, size * 1.3, "#fff0b0", 1 - life);
    }
    c.restore();
    // Flakes of ash.
    c.save();
    c.fillStyle = "#d8b8ac";
    for (let i = 0; i < 16; i += 1) {
      c.globalAlpha = 0.3 + rnd(i) * 0.35;
      c.beginPath();
      c.ellipse(wrap(rnd(i + 31) * 520 - t * (12 + rnd(i) * 12), 520) - 20, wrap(rnd(i + 60) * 580 + t * (12 + rnd(i + 2) * 14), 580), 1.7, 0.9, t + i, 0, TAU);
      c.fill();
    }
    c.restore();
    wash(c, place, { 1: ["#ffcfa0", "#ffac7c", 0.24], 2: ["#a4a8dc", "#c0a4b8", 0.28], 3: ["#aca4a4", "#bca89c", 0.3], 4: ["#bca0e4", "#dca0b8", 0.26] });
    if (place === 3 && animate) {
      rain(c, "#e8d4cc", 1.3, 1, now, full);
      if (full) sheet(c, "#ffd0b0", 1, now);
    }
  },
};

/** Where a point of a repeating layer is on screen now. */
const x0 = (shift: number, w: number, x: number) => wrap(x - shift + 200, w) - 200;

export const LANDS: Record<string, Painted> = { "haunted-manor": hauntedManor, "brass-city": brassCity, blossom: sakura, "dragon-peak": dragonPeak };
