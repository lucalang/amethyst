import { mix, withAlpha } from "./engine";
import { PIPE_W, TIP } from "./flutter-base";
import { blade, dice, glow, maze, outline, picture, PILLAR, rnd, rocky, rounded, TAU, textured, type Ctx } from "./flutter-paint";
import { cog, flower } from "./flutter-painted-lands";
import { anemone, branches, brain, broadLeaf, INK, MOONLIGHT, tubes } from "./flutter-painted";

/** Painted pillars. Each works from the point (y 0) away from the gap, already clipped to the pillar's outline. */

const GARDEN = { petal: "#ee8450", heart: "#ffe9a6", stem: "#23604a" };

function gardenPillar(g: Ctx, seed: number, { petal, heart, stem }: typeof GARDEN) {
  const r = dice(seed);
  const round = g.createLinearGradient(0, 0, PIPE_W, 0);
  round.addColorStop(0, mix(stem, "#06151c", 0.72));
  round.addColorStop(0.3, mix(stem, "#0a2027", 0.32));
  round.addColorStop(0.68, stem);
  round.addColorStop(0.9, mix(stem, "#9fd3c8", 0.34));
  round.addColorStop(1, mix(stem, "#0a2027", 0.2));
  g.fillStyle = round;
  g.fillRect(0, 0, PIPE_W, PILLAR);
  // Ribs run the length of the stem, closer together toward its sides.
  for (let i = 1; i < 9; i += 1) {
    const x = 35 - Math.cos((i / 9) * Math.PI) * 35;
    for (const [dx, color] of [[0, "rgba(3, 15, 20, 0.5)"], [1.6, "rgba(160, 222, 205, 0.16)"]] as const) {
      g.strokeStyle = color;
      g.lineWidth = 1.5;
      g.beginPath();
      for (let y = 90; y <= PILLAR; y += 30) g.lineTo(x + dx + Math.sin(y / 70 + seed + i * 0.3) * 1.2, y);
      g.stroke();
    }
  }
  // A thin vine climbs round it; only its front half shows. Leaves hug the stem.
  const leaves: [number, number, number, number][] = [];
  for (let y = 178 + r(0, 30), i = 0; y < PILLAR; y += 104, i += 1) {
    const side = (i + seed) % 2 ? 1 : -1;
    g.strokeStyle = "rgba(3, 14, 18, 0.55)";
    for (const [dy, color, width] of [[3, "rgba(3, 14, 18, 0.5)", 7], [0, mix(stem, "#7dc08e", 0.35), 5], [-1.3, "rgba(214, 244, 220, 0.4)", 1.1]] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(35 - side * 40, y + 30 + dy);
      g.bezierCurveTo(35 - side * 14, y + 26 + dy, 35 + side * 12, y - 6 + dy, 35 + side * 40, y - 12 + dy);
      g.stroke();
    }
    leaves.push([35 - side * 8, y + 16, r(40, 48), side > 0 ? -0.95 + r(-0.15, 0.15) : -2.2 + r(-0.15, 0.15)]);
    leaves.push([35 + side * 10, y - 1, r(26, 32), side > 0 ? 1.9 : 1.2]);
  }
  for (const [x, y, size, angle] of leaves) {
    broadLeaf(g, x - 1.5, y + 4, size * 1.03, angle, "rgba(2, 12, 16, 0.5)", "rgba(0, 0, 0, 0)");
    const tone = r(0, 0.22);
    broadLeaf(g, x, y, size, angle, mix(mix(stem, "#4f9a72", 0.4), "#0d2f33", tone), "rgba(196, 238, 214, 0.42)");
  }

  // The lantern flower: closed petals lit from within, exactly filling the pillar's end.
  g.save();
  g.beginPath();
  g.moveTo(-1, -1);
  g.lineTo(PIPE_W + 1, -1);
  g.lineTo(PIPE_W + 1, 92);
  g.bezierCurveTo(66, 112, 50, 122, 35, 122);
  g.bezierCurveTo(20, 122, 4, 112, -1, 92);
  g.closePath();
  g.shadowColor = "rgba(0, 8, 12, 0.9)";
  g.shadowBlur = 14;
  const lamp = g.createRadialGradient(36, 54, 3, 35, 58, 66);
  lamp.addColorStop(0, mix(heart, "#ffffff", 0.45));
  lamp.addColorStop(0.28, heart);
  lamp.addColorStop(0.62, petal);
  lamp.addColorStop(1, mix(petal, "#4a1c48", 0.58));
  g.fillStyle = lamp;
  g.fill();
  g.shadowBlur = 0;
  g.clip();
  const seam = (k: number, bow = 0) => {
    g.beginPath();
    g.moveTo(35, -1);
    g.bezierCurveTo(35 + k * 30 + bow, 14, 35 + k * 39 + bow, 62, 35 + k * 15, 122);
  };
  // Fine veins, then the seams between petals: a dark fold with a lit lip beside it.
  g.lineWidth = 0.7;
  g.strokeStyle = withAlpha(mix(petal, "#7a2b3e", 0.6), 0.38);
  for (let i = -11; i <= 11; i += 1) {
    seam(i / 11.5);
    g.stroke();
  }
  for (let y = 16; y < 110; y += 7)
    for (let i = -5; i < 5; i += 1) {
      const x = 35 + (i / 5) * 33 + 3 + rnd(y + i) * 3;
      g.beginPath();
      g.moveTo(x - 3, y + rnd(i + y * 3) * 5);
      g.lineTo(x + 3, y + 3 + rnd(i * 7 + y) * 5);
      g.stroke();
    }
  for (const k of [-0.78, -0.3, 0.3, 0.78]) {
    seam(k);
    g.strokeStyle = withAlpha(mix(petal, "#561a3c", 0.75), 0.75);
    g.lineWidth = 2;
    g.stroke();
    seam(k, 1.8);
    g.strokeStyle = withAlpha(mix(heart, "#ffffff", 0.3), 0.6);
    g.lineWidth = 1.1;
    g.stroke();
  }
  g.restore();
  // Sepals hold it from below.
  for (const [x, w, h, tone] of [[2, 17, 46, 0.3], [68, 17, 46, 0], [18, 17, 38, 0.18], [52, 17, 38, 0.06], [35, 17, 50, 0.1]]) {
    g.beginPath();
    g.moveTo(x - w / 2 - 2, 132);
    g.bezierCurveTo(x - w * 0.75, 112, x - w * 0.2, 108, x, 126 - h);
    g.bezierCurveTo(x + w * 0.2, 108, x + w * 0.75, 112, x + w / 2 + 2, 132);
    g.fillStyle = mix(mix(stem, "#58a67c", 0.32), "#0b2a2e", tone * 1.6);
    g.fill();
    g.strokeStyle = "rgba(204, 240, 214, 0.42)";
    g.lineWidth = 0.9;
    g.stroke();
    g.beginPath();
    g.moveTo(x, 131);
    g.lineTo(x, 132 - h);
    g.stroke();
  }
  const collar = g.createLinearGradient(0, 122, 0, 142);
  collar.addColorStop(0, withAlpha(mix(stem, "#58a67c", 0.3), 1));
  collar.addColorStop(1, withAlpha(stem, 0));
  g.fillStyle = collar;
  g.fillRect(0, 124, PIPE_W, 18);

  // The exact edge: moonlight on the right, a cool line on the left, warm light round the flower.
  g.lineWidth = 3.4;
  g.strokeStyle = withAlpha(MOONLIGHT, 0.85);
  g.beginPath();
  g.moveTo(PIPE_W, PILLAR);
  g.lineTo(PIPE_W, 100);
  g.stroke();
  g.strokeStyle = "rgba(118, 178, 182, 0.7)";
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(0, PILLAR);
  g.lineTo(0, 100);
  g.stroke();
  outline(g, 101);
  g.lineWidth = 4.4;
  g.strokeStyle = mix(heart, "#ffffff", 0.4);
  g.stroke();
}


function reefPillar(g: Ctx, seed: number, colors: string[]) {
  const r = dice(seed + 40);
  const pick = () => colors[Math.floor(r(0, colors.length - 0.01))];
  g.lineCap = "round";
  g.fillStyle = textured(g, maze("rock", 5, "#251c50", "#574a86"), 0.7, seed * 20, 0);
  g.fillRect(0, 0, PIPE_W, PILLAR);
  // Colonies overlap like roof tiles, painted from the far end toward the gap.
  let kind = seed;
  for (let y = PILLAR; y > 108; y -= 31) {
    const side = Math.round(y / 31) % 2 ? 1 : -1;
    const x = 35 + side * r(12, 20);
    kind += 1;
    const color = pick();
    if (kind % 4 === 0) brain(g, x, y, r(24, 32), r(20, 25), color);
    else if (kind % 4 === 1) {
      brain(g, 35 - side * 22, y + 8, 19, 16, pick());
      tubes(g, x, y + 14, r(27, 32), color, r);
    } else if (kind % 4 === 2) {
      glow(g, x, y, 34, "#0b1238", 0.7);
      for (const a of [-2.05, -1.57, -1.1]) branches(g, x + (a + 1.57) * 12, y + 22, 15, a, 6.4, 2, color, r);
    } else {
      brain(g, 35 - side * 18, y + 4, 23, 18, pick());
      glow(g, x, y, 30, "#0b1238", 0.7);
      anemone(g, x, y + 12, r(25, 30), color, r);
    }
    for (let i = 0; i < 7; i += 1) {
      g.fillStyle = mix(pick(), "#fff4e0", 0.35);
      g.beginPath();
      g.arc(r(2, 68), y + r(-14, 16), r(1, 2.2), 0, TAU);
      g.fill();
    }
  }
  // Deeper water swallows the tower's color away from the gap.
  const depth = g.createLinearGradient(0, 80, 0, 420);
  depth.addColorStop(0, "rgba(24, 72, 128, 0)");
  depth.addColorStop(1, "rgba(18, 62, 122, 0.52)");
  g.fillStyle = depth;
  g.fillRect(0, 0, PIPE_W, PILLAR);
  // One big coral head fills the end exactly, sitting in a ring of anemones.
  g.save();
  g.beginPath();
  g.moveTo(-1, -1);
  g.lineTo(PIPE_W + 1, -1);
  g.lineTo(PIPE_W + 1, 70);
  g.bezierCurveTo(60, 96, 10, 96, -1, 70);
  g.closePath();
  g.shadowColor = "rgba(8, 8, 50, 0.95)";
  g.shadowBlur = 20;
  g.fillStyle = colors[0];
  g.fill();
  g.shadowBlur = 0;
  g.clip();
  g.fillStyle = textured(g, maze("head", 12, mix(colors[0], "#6a1040", 0.55), mix(colors[0], colors[1], 0.55)), 0.62, seed * 13, seed * 29);
  g.fillRect(0, 0, PIPE_W, 100);
  const light = g.createRadialGradient(46, 24, 4, 36, 34, 62);
  light.addColorStop(0, "rgba(255, 250, 220, 0.5)");
  light.addColorStop(0.45, "rgba(255, 240, 220, 0.05)");
  light.addColorStop(1, "rgba(42, 12, 84, 0.72)");
  g.fillStyle = light;
  g.fillRect(0, 0, PIPE_W, 100);
  g.restore();
  for (const x of [6, 64, 24, 46]) anemone(g, x, 104, 19, colors[x % 2 ? 1 : 2], r);

  outline(g);
  g.lineWidth = 5;
  g.strokeStyle = "rgba(20, 16, 66, 0.75)";
  g.stroke();
  outline(g, 84);
  g.lineWidth = 4.2;
  g.strokeStyle = mix(colors[1], "#fffbe6", 0.62);
  g.stroke();
  g.strokeStyle = "rgba(190, 236, 244, 0.6)";
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(PIPE_W, 84);
  g.lineTo(PIPE_W, PILLAR);
  g.moveTo(0, 84);
  g.lineTo(0, PILLAR);
  g.stroke();
}


const BAMBOO = { wash: "#93a07a", cord: "#b93a22" };

function inkPillar(g: Ctx, seed: number, { wash, cord }: typeof BAMBOO, up: boolean) {
  const r = dice(seed + 90);
  g.fillStyle = mix(INK, wash, 0.12);
  g.fillRect(0, 0, PIPE_W, PILLAR);
  // Three stalks tied together; their slanted cuts follow the pillar's point.
  for (const [x, w, cut] of [[0, 22.6, -1], [47.4, 22.6, 1], [23.4, 23.2, 0]]) {
    g.save();
    g.beginPath();
    g.rect(x, 0, w, PILLAR);
    g.clip();
    const tone = mix(wash, "#f2e9cf", cut === 0 ? 0.3 : 0.1);
    const round = g.createLinearGradient(x, 0, x + w, 0);
    round.addColorStop(0, mix(tone, INK, 0.62));
    round.addColorStop(0.22, mix(tone, INK, 0.18));
    round.addColorStop(0.5, mix(tone, "#fbf3dc", 0.4));
    round.addColorStop(0.76, mix(tone, INK, 0.16));
    round.addColorStop(1, mix(tone, INK, 0.7));
    g.fillStyle = round;
    g.fillRect(x, 0, w, PILLAR);
    // Joints: ink pools beside them, a sliver of bare paper, then one hooked stroke.
    for (let y = 100 + (cut + 1) * 34 + r(0, 14); y < PILLAR; y += 92 + r(0, 16)) {
      for (const [dy, tall, dark] of [[-34, 34, true], [4, 30, false]] as const) {
        const pool = g.createLinearGradient(0, y + dy, 0, y + dy + tall);
        pool.addColorStop(dark ? 0 : 1, withAlpha(INK, 0));
        pool.addColorStop(dark ? 1 : 0, withAlpha(INK, 0.5));
        g.fillStyle = pool;
        g.fillRect(x, y + dy, w, tall);
      }
      g.fillStyle = "#f3e9d0";
      g.fillRect(x + 1, y, w - 2, 3.6);
      g.strokeStyle = INK;
      g.lineCap = "round";
      g.lineWidth = 2.8;
      g.beginPath();
      g.moveTo(x + 1.5, y + 1.5);
      g.quadraticCurveTo(x + 3, y + 5.4, x + w / 2, y + 4.6);
      g.quadraticCurveTo(x + w - 3, y + 5.4, x + w - 1.5, y + 1);
      g.stroke();
    }
    // The hairs of a drying brush.
    for (let i = 0; i < 46; i += 1) {
      const sx = x + r(1, w - 1);
      const sy = r(26, PILLAR);
      g.strokeStyle = i % 3 ? withAlpha(INK, r(0.08, 0.3)) : withAlpha("#fdf6e2", r(0.15, 0.5));
      g.lineWidth = r(0.4, 1.3);
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx + r(-0.6, 0.6), sy + r(20, 80));
      g.stroke();
    }
    g.strokeStyle = withAlpha(INK, 0.85);
    g.lineWidth = 1.6;
    g.strokeRect(x, -4, w, PILLAR + 8);
    g.restore();
  }
  // Pale cut faces just inside the edge make the end of the pillar plain to see.
  g.beginPath();
  g.moveTo(0, TIP);
  g.lineTo(35, 0);
  g.lineTo(PIPE_W, TIP);
  g.lineTo(PIPE_W, TIP + 9);
  g.lineTo(35, 9);
  g.lineTo(0, TIP + 9);
  g.fillStyle = "#fbf2da";
  g.fill();
  g.strokeStyle = withAlpha(INK, 0.8);
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(0, TIP + 9);
  g.lineTo(35, 9);
  g.lineTo(PIPE_W, TIP + 9);
  for (const x of [23, 47]) {
    g.moveTo(x, 0);
    g.lineTo(x, 18);
  }
  g.stroke();
  // Leaves in single pressed strokes, dark over pale. They hang down on both halves.
  for (let y = 150 + r(0, 40), i = 0; y < PILLAR; y += 118 + r(0, 30), i += 1) {
    const side = (i + seed) % 2 ? 1 : -1;
    const x = 35 - side * r(10, 18);
    const down = up ? 1 : -1;
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(35 - side * 36, y - down * 14);
    g.quadraticCurveTo(x - side * 4, y - down * 8, x + side * 12, y);
    g.stroke();
    for (const [ink, count] of [[mix(wash, INK, 0.42), 3], [INK, 4]] as const)
      for (let k = 0; k < count; k += 1) {
        blade(g, x + side * (k * 4 - 3), y - down * (7 - k * 1.6), r(28, 46), r(3.6, 5.4), down * (Math.PI / 2 - side * (0.08 + k * 0.3 + r(0, 0.16))), r(-4, 4));
        g.fillStyle = withAlpha(ink, 0.92);
        g.fill();
      }
  }
  // The cord: the scroll's one red.
  for (let i = 0; i < 4; i += 1) {
    const y = 50 + i * 5.4;
    for (const [dy, color, width] of [[1.4, withAlpha(INK, 0.7), 5.6], [0, cord, 4.4], [-1.1, mix(cord, "#ffd9b0", 0.5), 0.9]] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(-2, y + dy + 1);
      for (const x of [0, 23.5, 47]) g.quadraticCurveTo(x + 11.7, y + dy + 3.4, x + 23.4, y + dy + (i % 2 ? -0.4 : 0.6));
      g.stroke();
    }
  }
  outline(g);
  g.lineJoin = "round";
  g.lineWidth = 5.2;
  g.strokeStyle = INK;
  g.stroke();
}


/** Things that stand or hang keep their feet down on both halves. */
function upright(g: Ctx, up: boolean, y: number, draw: () => void) {
  g.save();
  g.translate(35, y);
  if (!up) g.scale(1, -1);
  draw();
  g.restore();
}

/** Two lines of light down the sides and a bright cut round the point. */
function lip(g: Ctx, dark: string, bright: string, side: string) {
  outline(g);
  g.lineJoin = "round";
  g.lineWidth = 5.4;
  g.strokeStyle = dark;
  g.stroke();
  outline(g, 120);
  g.lineWidth = 3.6;
  const light = g.createLinearGradient(0, 0, 0, 120);
  light.addColorStop(0, bright);
  light.addColorStop(1, withAlpha(side, 0.75));
  g.strokeStyle = light;
  g.stroke();
  g.strokeStyle = withAlpha(side, 0.75);
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(PIPE_W, 118);
  g.lineTo(PIPE_W, PILLAR);
  g.moveTo(0, 118);
  g.lineTo(0, PILLAR);
  g.stroke();
}

function arch(g: Ctx, w: number, top: number, bottom: number) {
  g.beginPath();
  g.moveTo(-w, bottom);
  g.lineTo(-w, top + w * 1.2);
  g.quadraticCurveTo(-w * 0.9, top + w * 0.3, 0, top);
  g.quadraticCurveTo(w * 0.9, top + w * 0.3, w, top + w * 1.2);
  g.lineTo(w, bottom);
  g.closePath();
}

/** Manor: cut stone with candles behind iron bars. */
function manorPillar(g: Ctx, seed: number, up: boolean) {
  const r = dice(seed + 12);
  const wall = "#6e6288";
  g.fillStyle = "#1c142c";
  g.fillRect(0, 0, PIPE_W, PILLAR);
  for (let y = -6, row = 0; y < PILLAR; y += 25, row += 1) {
    const cut = row % 2 ? 22 + r(-3, 3) : 46 + r(-3, 3);
    for (const [x, w] of [[1, cut - 2], [cut + 1, 68 - cut]]) {
      g.beginPath();
      g.roundRect(x, y, w, 23.4, 2.6);
      const tone = mix(wall, r() > 0.5 ? "#a89cc0" : "#3c3052", r(0, 0.4));
      rocky(g, x, y, w, 23.4, tone, r, 7);
      g.fillStyle = "rgba(255, 246, 255, 0.3)";
      g.fillRect(x + 2, y + (up ? 0.4 : 21.6), w - 4, 1.4);
      g.fillStyle = "rgba(10, 4, 24, 0.5)";
      g.fillRect(x + 1, y + (up ? 21 : 0), w - 2, 2.6);
    }
  }
  rounded(g, 0, 0, PIPE_W, PILLAR, 0.62, 0.24);
  for (let y = 74 + (seed % 3) * 6; y < PILLAR; y += 148) {
    upright(g, up, y, () => {
      glow(g, 0, 0, 54, "#ffb04e", 0.5);
      // A carved frame round a deep niche.
      for (const [w, top, bottom, tone] of [[24, -44, 42, "#2a2040"], [22, -41, 40, "#a296bc"], [18.6, -36, 38, "#4a3e64"]] as const) {
        arch(g, w, top, bottom);
        g.fillStyle = tone;
        g.fill();
      }
      arch(g, 16.4, -32, 36);
      g.save();
      g.clip();
      const deep = g.createRadialGradient(0, 4, 2, 0, 6, 42);
      deep.addColorStop(0, "#fff0a8");
      deep.addColorStop(0.24, "#ffb648");
      deep.addColorStop(0.6, "#b4502a");
      deep.addColorStop(1, "#2c1026");
      g.fillStyle = deep;
      g.fillRect(-20, -36, 40, 76);
      g.strokeStyle = "rgba(60, 16, 20, 0.4)";
      g.lineWidth = 1;
      for (let ly = -30; ly < 36; ly += 9) g.strokeRect(-20 + ((ly / 9) % 2) * 6, ly, 13, 9);
      // Three candles, wax run down their sides.
      for (const [cx, h, w] of [[-8.6, 15, 6], [8.4, 11, 5.6], [0, 24, 7.6]]) {
        const wax = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
        wax.addColorStop(0, "#b88c74");
        wax.addColorStop(0.6, "#fff4dc");
        wax.addColorStop(1, "#d8b494");
        g.fillStyle = wax;
        g.beginPath();
        g.moveTo(cx - w / 2, 36);
        g.lineTo(cx - w / 2, 34 - h);
        g.quadraticCurveTo(cx, 31.5 - h, cx + w / 2, 34 - h);
        g.lineTo(cx + w / 2, 36);
        g.fill();
        g.beginPath();
        g.ellipse(cx - w * 0.3, 36 - h * 0.62, 1.4, 4.6, 0, 0, TAU);
        g.ellipse(cx + w * 0.34, 36 - h * 0.44, 1.2, 3.6, 0, 0, TAU);
        g.fill();
        g.strokeStyle = "#3a1a18";
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(cx, 33 - h);
        g.lineTo(cx, 30 - h);
        g.stroke();
        glow(g, cx, 26 - h, 13, "#ffd070", 0.9);
        for (const [k, color] of [[1, "#ff8a2c"], [0.68, "#ffe48c"], [0.36, "#ffffff"]] as const) {
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(cx, 20 - h + (1 - k) * 9);
          g.bezierCurveTo(cx + 5 * k, 27 - h, cx + 3 * k, 32 - h, cx, 32 - h);
          g.bezierCurveTo(cx - 3 * k, 32 - h, cx - 5 * k, 27 - h, cx, 20 - h + (1 - k) * 9);
          g.fill();
        }
      }
      g.restore();
      // Wrought bars with a scroll in the middle.
      for (const [o, color, width] of [[0, "#120b1e", 2.8], [0.7, "#7c7092", 0.8]] as const) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        for (const bx of [-10.4, 10.4]) {
          g.moveTo(bx + o, 37);
          g.lineTo(bx + o, -22);
        }
        g.moveTo(-17, -10 - o);
        g.lineTo(17, -10 - o);
        g.stroke();
        g.beginPath();
        for (const side of [-1, 1]) {
          g.moveTo(o, -10);
          g.bezierCurveTo(side * 4 + o, -24, side * 12 + o, -20, side * 6 + o, -14);
        }
        g.stroke();
      }
      // Keystone and sill.
      g.fillStyle = "#b8acd0";
      g.beginPath();
      g.moveTo(-5, -47);
      g.lineTo(5, -47);
      g.lineTo(3.4, -33);
      g.lineTo(-3.4, -33);
      g.fill();
      g.fillRect(-26, 38, 52, 5);
      g.fillStyle = "#2a2040";
      g.fillRect(-26, 43, 52, 2.6);
      for (const dx of [-14, -4, 9, 16]) {
        g.fillStyle = "#e8d0b0";
        g.fillRect(dx, 41, 2.2, 3 + ((dx + 20) % 5));
      }
    });
    // An iron band between the niches: a skull boss on riveted metal.
    const by = y + 74;
    const iron = g.createLinearGradient(0, by - 12, 0, by + 12);
    iron.addColorStop(0, "#6c6284");
    iron.addColorStop(0.24, "#352b48");
    iron.addColorStop(1, "#140d20");
    g.fillStyle = iron;
    g.fillRect(0, by - 12, PIPE_W, 24);
    g.fillStyle = "rgba(230, 220, 255, 0.55)";
    g.fillRect(0, by - 12, PIPE_W, 1.3);
    for (const x of [7, 17, 53, 63]) {
      g.fillStyle = "#0e0818";
      g.beginPath();
      g.arc(x, by + 0.6, 3.2, 0, TAU);
      g.fill();
      g.fillStyle = "#a89cc0";
      g.beginPath();
      g.arc(x + 0.5, by - 0.6, 1.9, 0, TAU);
      g.fill();
    }
    upright(g, up, by, () => {
      glow(g, 0, 2, 17, "#0a0414", 0.9);
      const bone = g.createRadialGradient(3, -5, 1, 0, 0, 13);
      bone.addColorStop(0, "#f6ecf4");
      bone.addColorStop(1, "#74668a");
      g.fillStyle = bone;
      g.beginPath();
      g.arc(0, -2, 8.6, 0, TAU);
      g.roundRect(-5, 3, 10, 8, 2);
      g.fill();
      g.fillStyle = "#160c22";
      g.beginPath();
      g.ellipse(-3.4, -1, 2.5, 2.9, 0.2, 0, TAU);
      g.ellipse(3.4, -1, 2.5, 2.9, -0.2, 0, TAU);
      g.moveTo(0, 2);
      g.lineTo(1.6, 5);
      g.lineTo(-1.6, 5);
      g.fill();
      g.fillRect(-2.4, 7, 0.9, 4);
      g.fillRect(0, 7, 0.9, 4);
      g.fillRect(2.2, 7, 0.9, 4);
    });
  }
  // Moss and ivy hold on in the shade.
  for (let i = 0; i < 60; i += 1) glow(g, r() > 0.6 ? r(0, 12) : r(58, 70), r(30, PILLAR), r(2, 6), i % 2 ? "#6f8a58" : "#34503e", 0.55);
  // The carved cap.
  g.beginPath();
  g.moveTo(0, TIP);
  g.lineTo(35, 0);
  g.lineTo(PIPE_W, TIP);
  g.lineTo(PIPE_W, TIP + 9);
  g.lineTo(35, 10);
  g.lineTo(0, TIP + 9);
  rocky(g, 0, 0, PIPE_W, 30, "#9c90b4", r, 6);
  g.strokeStyle = "rgba(20, 10, 36, 0.7)";
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, TIP + 9);
  g.lineTo(35, 10);
  g.lineTo(PIPE_W, TIP + 9);
  g.stroke();
  lip(g, "#1c1230", "#fbf4ff", "#b4a8d0");
}

/** Where the wheels of a clockwork pillar sit: x, distance from the point, size, teeth, way. */
const WHEELS: [number, number, number, number, number][] = [
  [27, 74, 20, 18, 1], [50, 104, 14, 12, -1.5], [22, 134, 16, 12, 1.4], [47, 196, 21, 18, -1], [22, 228, 14, 12, 1.5], [46, 258, 15, 12, -1.4],
  [26, 322, 20, 18, 1], [50, 352, 14, 12, -1.5], [22, 382, 16, 12, 1.4], [46, 440, 20, 18, -1],
];
const METALS = ["#d9a44c", "#b8623e", "#e6bc68", "#8f9c94"];

function brassPillar(g: Ctx, seed: number, up: boolean) {
  const r = dice(seed + 31);
  // Behind the wheels: a dark plate engraved with rings.
  g.fillStyle = "#2a1512";
  g.fillRect(0, 0, PIPE_W, PILLAR);
  for (const [, y, size] of WHEELS)
    for (let k = 1; k < 5; k += 1) {
      g.strokeStyle = k % 2 ? "rgba(214, 150, 84, 0.2)" : "rgba(0, 0, 0, 0.4)";
      g.lineWidth = 1;
      g.beginPath();
      g.arc(35, y, size * 0.55 * k, 0, TAU);
      g.stroke();
    }
  for (let i = 0; i < 90; i += 1) {
    g.fillStyle = i % 2 ? "rgba(230, 164, 96, 0.14)" : "rgba(0, 0, 0, 0.3)";
    g.fillRect(r(8, 60), r(20, PILLAR), r(0.6, 1.4), r(6, 30));
  }
  // A glowing tube warms the works from one side.
  for (const [w, color] of [[15, "rgba(255, 130, 40, 0.16)"], [7, "#4a2018"], [5, "#ff8a34"], [2, "#fff0b0"]] as const) {
    g.fillStyle = color;
    g.fillRect(35 - w / 2, 30, w, PILLAR);
  }
  // Side rails with rivets.
  for (const [x, flip] of [[0, 1], [58, -1]]) {
    const rail = g.createLinearGradient(x, 0, x + 12, 0);
    const stops = ["#5c3018", "#c98c44", "#ffe9a8", "#d49a4a", "#6a3a1c"];
    stops.forEach((color, i) => rail.addColorStop(i / 4, color));
    g.fillStyle = rail;
    g.fillRect(x, 0, 12, PILLAR);
    g.fillStyle = "rgba(20, 6, 4, 0.6)";
    g.fillRect(flip > 0 ? 12 : 55.4, 0, 2.6, PILLAR);
    for (let y = 40; y < PILLAR; y += 19) {
      g.fillStyle = "#4a2412";
      g.beginPath();
      g.arc(x + 6, y, 2.8, 0, TAU);
      g.fill();
      g.fillStyle = "#fff0bc";
      g.beginPath();
      g.arc(x + 6.6, y - 0.6, 1.5, 0, TAU);
      g.fill();
    }
    // Scratches and verdigris from long use.
    for (let i = 0; i < 26; i += 1) {
      const y = r(20, PILLAR);
      if (i % 3 === 0) glow(g, x + r(0, 12), y, r(3, 7), "#5aa890", 0.36, 0.6);
      g.fillStyle = "rgba(255, 250, 220, 0.4)";
      g.fillRect(x + r(1, 10), y, 0.6, r(3, 12));
    }
  }
  // Cross plates carry a gauge each.
  for (let y = 165; y < PILLAR; y += 124) {
    const plate = g.createLinearGradient(0, y - 15, 0, y + 15);
    ["#fff0b4", "#d49a4a", "#a86a30", "#5c3018"].forEach((color, i) => plate.addColorStop([0, 0.18, 0.7, 1][i], color));
    glow(g, 35, y + 12, 30, "#0c0404", 0.8, 1.3);
    g.fillStyle = plate;
    g.fillRect(0, y - 14, PIPE_W, 28);
    g.fillStyle = "rgba(60, 26, 10, 0.55)";
    for (let i = 0; i < 9; i += 1) {
      const sx = 4 + i * 1.6;
      for (const px of [sx, 66 - sx]) g.fillRect(px, y - 9 + (i % 3) * 2, 0.8, 16 - (i % 3) * 4);
    }
    upright(g, up, y, () => {
      g.fillStyle = "#4a2412";
      g.beginPath();
      g.arc(0, 0, 13, 0, TAU);
      g.fill();
      g.fillStyle = "#f0c468";
      g.beginPath();
      g.arc(0, 0, 11.8, 0, TAU);
      g.fill();
      const face = g.createRadialGradient(3, -4, 0, 0, 0, 10);
      face.addColorStop(0, "#fffdf0");
      face.addColorStop(1, "#e8cf9c");
      g.fillStyle = face;
      g.beginPath();
      g.arc(0, 0, 9.4, 0, TAU);
      g.fill();
      g.lineWidth = 1;
      for (let i = 0; i < 9; i += 1) {
        const a = Math.PI * 0.8 + (i / 8) * Math.PI * 1.4;
        g.strokeStyle = i > 6 ? "#c0301c" : "#4a2412";
        g.beginPath();
        g.moveTo(Math.cos(a) * 6.6, Math.sin(a) * 6.6);
        g.lineTo(Math.cos(a) * 8.6, Math.sin(a) * 8.6);
        g.stroke();
      }
      const a = Math.PI * (1.1 + rnd(seed + y) * 0.8);
      g.strokeStyle = "#a8281a";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-Math.cos(a) * 2, -Math.sin(a) * 2);
      g.lineTo(Math.cos(a) * 7, Math.sin(a) * 7);
      g.stroke();
      g.fillStyle = "#4a2412";
      g.beginPath();
      g.arc(0, 0, 1.7, 0, TAU);
      g.fill();
      g.fillStyle = "rgba(255, 255, 255, 0.5)";
      g.beginPath();
      g.ellipse(2.5, -5, 4.4, 2, -0.4, 0, TAU);
      g.fill();
    });
  }
  // The cap: one heavy casting with a warm lamp.
  g.beginPath();
  g.moveTo(-1, TIP - 1);
  g.lineTo(35, -1);
  g.lineTo(71, TIP - 1);
  g.lineTo(71, 44);
  g.lineTo(-1, 44);
  g.closePath();
  const cast = g.createLinearGradient(0, 0, PIPE_W, 0);
  ["#6a3a1c", "#d49a4a", "#ffe6a0", "#e0a850", "#7a4420"].forEach((color, i) => cast.addColorStop([0, 0.3, 0.62, 0.8, 1][i], color));
  g.fillStyle = cast;
  g.fill();
  g.fillStyle = "rgba(40, 14, 6, 0.55)";
  g.fillRect(0, 41, PIPE_W, 3);
  g.fillStyle = "rgba(255, 250, 214, 0.7)";
  g.fillRect(0, 38, PIPE_W, 1.2);
  for (const x of [8, 62]) {
    g.fillStyle = "#4a2412";
    g.beginPath();
    g.arc(x, 30, 3.6, 0, TAU);
    g.fill();
    g.fillStyle = "#fff0bc";
    g.beginPath();
    g.arc(x + 0.6, 29.2, 2, 0, TAU);
    g.fill();
  }
  g.fillStyle = "#4a2412";
  g.beginPath();
  g.arc(35, 23, 11, 0, TAU);
  g.fill();
  const lens = g.createRadialGradient(37, 20, 0, 35, 23, 9);
  lens.addColorStop(0, "#ffffff");
  lens.addColorStop(0.4, "#ffe08a");
  lens.addColorStop(1, "#d8641c");
  g.fillStyle = lens;
  g.beginPath();
  g.arc(35, 23, 8.6, 0, TAU);
  g.fill();
  lip(g, "#3a1a10", "#fffdf0", "#f0c674");
}

/** The wheels, laid over the finished pillar so they can turn. `tip` is the point, `s` the way it runs from there. */
function wheels(c: Ctx, tip: number, s: number, seed: number, now: number, shade: string, weight: number) {
  WHEELS.forEach(([x, d, size, teeth, way], i) => {
    const y = tip + s * d;
    if (y < -30 || y > 600) return;
    const metal = METALS[(i + seed) % METALS.length];
    const canvas = picture(`wheel|${size}|${teeth}|${metal}|${shade}`, size * 2 + 8, size * 2 + 8, (g) => {
      cog(g, size + 4, size + 4, size, teeth, metal);
      g.globalCompositeOperation = "source-atop";
      g.fillStyle = withAlpha(shade, 0.3);
      if (weight) g.fillRect(0, 0, 99, 99);
    }, 3);
    glow(c, x - 2, y + 3, size * 1.15, "#0a0304", 0.75);
    c.save();
    c.translate(x, y);
    c.rotate((now / 1900) * way + i);
    c.drawImage(canvas, -size - 4, -size - 4, size * 2 + 8, size * 2 + 8);
    c.restore();
    // The gleam stays where the light is while the wheel turns under it.
    glow(c, x + size * 0.35, y - size * 0.4, size * 0.6, "#fff6d0", 0.3);
  });
}

/** Festival: red lacquer over old wood, gold fittings, a plaited rope. */
function shrinePillar(g: Ctx, seed: number, up: boolean) {
  const r = dice(seed + 55);
  const round = g.createLinearGradient(0, 0, PIPE_W, 0);
  [[0, "#5a0e1c"], [0.2, "#a81f26"], [0.52, "#dc3a2c"], [0.72, "#ff7a58"], [0.82, "#e84a34"], [1, "#7c1622"]].forEach(([at, color]) => round.addColorStop(at as number, color as string));
  g.fillStyle = round;
  g.fillRect(0, 0, PIPE_W, PILLAR);
  // The grain shows through the lacquer.
  for (let i = 0; i < 120; i += 1) {
    const x = r(1, 69);
    const y = r(-20, PILLAR);
    const long = r(30, 130);
    g.strokeStyle = i % 3 ? `rgba(70, 6, 18, ${r(0.1, 0.34)})` : `rgba(255, 190, 150, ${r(0.06, 0.2)})`;
    g.lineWidth = r(0.5, 1.5);
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + r(-2.4, 2.4), y + long * 0.3, x + r(-2.4, 2.4), y + long * 0.7, x + r(-1, 1), y + long);
    g.stroke();
  }
  for (let i = 0; i < 5; i += 1) {
    // Knots, and chips where the wood is bare.
    const x = r(14, 56);
    const y = 60 + i * 86 + r(-20, 20);
    for (let k = 4; k > 0; k -= 1) {
      g.strokeStyle = `rgba(70, 6, 18, ${0.16 + k * 0.05})`;
      g.lineWidth = 0.9;
      g.beginPath();
      g.ellipse(x, y, k * 1.6, k * 3.4, 0, 0, TAU);
      g.stroke();
    }
  }
  g.fillStyle = "rgba(255, 236, 220, 0.4)";
  g.fillRect(50, 26, 2.2, PILLAR);
  g.fillStyle = "rgba(255, 236, 220, 0.18)";
  g.fillRect(54.4, 26, 1, PILLAR);

  const fitting = (y: number, h: number) => {
    glow(g, 35, y + h / 2 + 4, 34, "#2a0410", 0.6, 1.2);
    const black = g.createLinearGradient(0, 0, PIPE_W, 0);
    ["#0e0814", "#2c2034", "#5c4c68", "#1c1226"].forEach((color, i) => black.addColorStop([0, 0.4, 0.74, 1][i], color));
    g.fillStyle = black;
    g.fillRect(0, y - h / 2, PIPE_W, h);
    for (const side of [-1, 1]) {
      const gold = g.createLinearGradient(0, 0, PIPE_W, 0);
      ["#7a4a1c", "#e0a848", "#fff2b8", "#c08430"].forEach((color, i) => gold.addColorStop([0, 0.4, 0.74, 1][i], color));
      g.fillStyle = gold;
      g.fillRect(0, y + (side * h) / 2 - 2.6, PIPE_W, 5.2);
      g.fillStyle = "rgba(70, 30, 10, 0.55)";
      for (let x = 3; x < PIPE_W; x += 6) g.fillRect(x, y + (side * h) / 2 - 1, 2.4, 2);
    }
  };
  for (let y = 176 + (seed % 3) * 5; y < PILLAR; y += 156) {
    fitting(y, 42);
    // A gold blossom between two scrolls.
    for (const [o, color] of [[1.4, "#4a2410"], [0, "#f0c468"]] as const) {
      g.strokeStyle = color;
      g.lineWidth = 1.7;
      g.beginPath();
      for (const side of [-1, 1]) {
        g.moveTo(35 + side * 12, y + o);
        g.bezierCurveTo(35 + side * 20, y - 14 + o, 35 + side * 32, y - 8 + o, 35 + side * 27, y + o);
        g.bezierCurveTo(35 + side * 24, y + 4 + o, 35 + side * 20, y + o, 35 + side * 23, y - 3 + o);
        g.moveTo(35 + side * 12, y + o);
        g.bezierCurveTo(35 + side * 19, y + 12 + o, 35 + side * 28, y + 11 + o, 35 + side * 30, y + 6 + o);
      }
      g.stroke();
      flower(g, 35, y + o, 12, color, -Math.PI / 2);
    }
    flower(g, 34.4, y - 0.8, 6.6, "#fff2c0", -Math.PI / 2);
  }

  // The rope: three strands laid round each other.
  for (let y = 84; y < PILLAR; y += 156) {
    glow(g, 35, y + 6, 36, "#2a0410", 0.65, 1.2);
    for (const [dy, tone] of [[-9, "#d8b878"], [0, "#ecd298"], [9, "#d0ac6a"]] as const) {
      g.fillStyle = mix(tone, "#4a2818", 0.62);
      g.fillRect(-2, y + dy - 6, 74, 12);
      for (let x = -12; x < 80; x += 7) {
        const strand = g.createLinearGradient(x, y + dy - 5, x + 8, y + dy + 5);
        strand.addColorStop(0, mix(tone, "#fffbe4", 0.55));
        strand.addColorStop(0.6, tone);
        strand.addColorStop(1, mix(tone, "#6a4020", 0.6));
        g.fillStyle = strand;
        g.beginPath();
        g.moveTo(x, y + dy - 5.6);
        g.bezierCurveTo(x + 5, y + dy - 6.4, x + 9, y + dy + 1, x + 13, y + dy + 5.6);
        g.lineTo(x + 7, y + dy + 5.6);
        g.bezierCurveTo(x + 3, y + dy + 2, x + 2, y + dy - 3, x - 5, y + dy - 5.6);
        g.fill();
        g.strokeStyle = "rgba(90, 54, 24, 0.5)";
        g.lineWidth = 0.6;
        g.beginPath();
        for (const o of [-1.4, 1.4]) {
          g.moveTo(x + o, y + dy - 4.6);
          g.quadraticCurveTo(x + 5 + o, y + dy - 2, x + 9 + o, y + dy + 4.8);
        }
        g.stroke();
      }
    }
    for (let i = 0; i < 26; i += 1) {
      const x = r(0, 70);
      const side = r() > 0.5 ? 1 : -1;
      g.strokeStyle = "rgba(240, 214, 158, 0.8)";
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x, y + side * 13);
      g.lineTo(x + r(-4, 4), y + side * r(16, 20));
      g.stroke();
    }
    upright(g, up, y, () => {
      // Folded paper on both sides of a bell with a tassel.
      for (const x of [-22, 22]) {
        for (const [o, color] of [[1.8, "rgba(50, 4, 16, 0.5)"], [0, "#fffaf2"]] as const) {
          g.fillStyle = color;
          g.beginPath();
          for (const [px, py] of [[-6, 12], [5, 12], [2, 22], [9, 22], [5, 33], [11, 33], [1, 49], [2, 38], [-4, 38], [-1, 27], [-7, 27]]) g.lineTo(x + px + o, py + o);
          g.fill();
        }
        g.fillStyle = "rgba(176, 150, 170, 0.5)";
        g.beginPath();
        for (const [px, py] of [[-6, 12], [-1, 12], [-3, 22], [2, 22], [-1, 27], [-7, 27]]) g.lineTo(x + px, py);
        g.fill();
      }
      g.strokeStyle = "#b8283c";
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(0, 10);
      g.lineTo(0, 20);
      g.stroke();
      const bell = g.createRadialGradient(3.4, 22, 0, 0, 26, 11);
      bell.addColorStop(0, "#fffbe0");
      bell.addColorStop(0.4, "#f0bc50");
      bell.addColorStop(1, "#7c4614");
      g.fillStyle = bell;
      g.beginPath();
      g.arc(0, 26, 8.6, 0, TAU);
      g.fill();
      g.strokeStyle = "#5a2e10";
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-8.4, 27);
      g.lineTo(8.4, 27);
      g.moveTo(0, 28);
      g.lineTo(0, 33);
      g.stroke();
      for (let k = -4; k <= 4; k += 1) {
        g.strokeStyle = k % 2 ? "#d8384c" : "#8c1a30";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(k * 0.7, 35);
        g.quadraticCurveTo(k * 1.2, 44, k * 1.4, 56);
        g.stroke();
      }
      g.fillStyle = "#f0c468";
      g.fillRect(-4, 34, 8, 3.4);
    });
  }
  // The cap: black lacquer edged with gold.
  g.beginPath();
  g.moveTo(-1, TIP - 1);
  g.lineTo(35, -1);
  g.lineTo(71, TIP - 1);
  g.lineTo(71, 50);
  g.lineTo(35, 34);
  g.lineTo(-1, 50);
  g.closePath();
  const cap = g.createLinearGradient(0, 0, PIPE_W, 0);
  ["#0e0814", "#2c2034", "#6c5a78", "#1c1226"].forEach((color, i) => cap.addColorStop([0, 0.4, 0.74, 1][i], color));
  g.fillStyle = cap;
  g.fill();
  for (const [o, color, width] of [[1.6, "#5a2e10", 4], [0, "#f0c468", 3.2], [-0.8, "#fff6cc", 1]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(-1, 50 + o);
    g.lineTo(35, 34 + o);
    g.lineTo(71, 50 + o);
    g.stroke();
  }
  flower(g, 35, 20.8, 9.6, "#5a2e10", -Math.PI / 2);
  flower(g, 35, 20, 9, "#ffdc88", -Math.PI / 2);
  lip(g, "#2a0c18", "#fff8e0", "#f0b478");
}

/** Dragon Peak: slabs of cooling rock with fire between them. */
function emberPillar(g: Ctx, seed: number) {
  const r = dice(seed + 77);
  const fire = g.createLinearGradient(0, 0, PIPE_W, 0);
  ["#b4240e", "#ff7a22", "#ffc850", "#ff8a28", "#b4240e"].forEach((color, i) => fire.addColorStop(i / 4, color));
  g.fillStyle = fire;
  g.fillRect(0, 0, PIPE_W, PILLAR);
  for (let i = 0; i < 130; i += 1) glow(g, r(0, 70), r(0, PILLAR), r(5, 16), i % 2 ? "#fff2a0" : "#d8300e", 0.55);
  // Corners on shared seams, so slabs fit each other like broken ice.
  const row = 31;
  const at = (i: number, k: number): [number, number] => {
    const q = dice(i * 13 + k * 71 + seed * 5);
    return [i <= 0 ? -8 : i >= 6 ? 78 : (i / 6) * 70 + q(-6, 6), k * row - 10 + q(-7, 7)];
  };
  for (let k = 0; k < PILLAR / row + 1; k += 1) {
    const cuts = k % 2 ? [0, 2, 5, 6] : [0, 3, 6];
    for (let n = 0; n < cuts.length - 1; n += 1) {
      const [a, b] = [cuts[n], cuts[n + 1]];
      const path: [number, number][] = [];
      for (let i = a; i <= b; i += 1) path.push(at(i, k));
      for (let i = b; i >= a; i -= 1) path.push(at(i, k + 1));
      const cx = path.reduce((sum, p) => sum + p[0], 0) / path.length;
      const cy = path.reduce((sum, p) => sum + p[1], 0) / path.length;
      const gap = r(0.8, 0.88);
      const slab = path.map(([x, y]): [number, number] => [cx + (x - cx) * (gap + 0.05), cy + (y - cy) * gap]);
      const trace = (dx = 0, dy = 0) => {
        g.beginPath();
        slab.forEach(([x, y], i) => {
          const [nx, ny] = slab[(i + 1) % slab.length];
          if (!i) g.moveTo((x + nx) / 2 + dx, (y + ny) / 2 + dy);
          else g.quadraticCurveTo(x + dx, y + dy, (x + nx) / 2 + dx, (y + ny) / 2 + dy);
        });
        g.quadraticCurveTo(slab[0][0] + dx, slab[0][1] + dy, (slab[0][0] + slab[1][0]) / 2 + dx, (slab[0][1] + slab[1][1]) / 2 + dy);
        g.closePath();
      };
      trace();
      g.strokeStyle = "#8c1c0c";
      g.lineWidth = 4.4;
      g.stroke();
      trace();
      rocky(g, cx - 50, cy - 30, 100, 60, mix("#2e1a24", "#55333c", r()), r, 3.4);
      g.save();
      trace();
      g.clip();
      // Heat reddens the rims, daylight catches the upper right.
      g.lineWidth = 6;
      g.strokeStyle = "rgba(255, 92, 30, 0.42)";
      trace();
      g.stroke();
      g.lineWidth = 2;
      g.strokeStyle = "rgba(255, 196, 150, 0.5)";
      trace(-1.6, 1.6);
      g.stroke();
      const face = g.createLinearGradient(cx + 20, cy - 16, cx - 20, cy + 16);
      face.addColorStop(0, "rgba(255, 210, 190, 0.26)");
      face.addColorStop(0.5, "rgba(255, 210, 190, 0)");
      face.addColorStop(1, "rgba(8, 2, 10, 0.5)");
      g.fillStyle = face;
      g.fillRect(cx - 50, cy - 30, 100, 60);
      g.restore();
      if (r() > 0.62) {
        // Molten drops run over the edge of a slab.
        const x = cx + r(-12, 12);
        const y = cy + r(-4, 8);
        for (const [w, color] of [[5.4, "#b4240e"], [3.6, "#ff7a22"], [1.4, "#fff0a0"]] as const) {
          g.strokeStyle = color;
          g.lineWidth = w;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + 2, y + 9, x - 1, y + 19);
          g.stroke();
        }
      }
    }
  }
  rounded(g, 0, 0, PIPE_W, PILLAR, 0.5, 0.1);
  for (let i = 0; i < 20; i += 1) glow(g, r(6, 64), r(26, 300), r(5, 11), "#ff9a3c", 0.4);
  // The point is red hot.
  const hot = g.createLinearGradient(0, 0, 0, 90);
  hot.addColorStop(0, "rgba(255, 150, 60, 0.6)");
  hot.addColorStop(1, "rgba(255, 90, 30, 0)");
  g.save();
  g.globalCompositeOperation = "lighter";
  g.fillStyle = hot;
  g.fillRect(0, 0, PIPE_W, 90);
  g.restore();
  lip(g, "#3a0e10", "#fff4c8", "#ff9a54");
}

/** Pillar skins with a painting of their own; the others are drawn in flutter-skins.ts. */
export const PAINTED_PILLARS: Record<string, (g: Ctx, seed: number, up: boolean) => void> = {
  "lantern-flower": (g, seed) => gardenPillar(g, seed, GARDEN),
  coral: (g, seed) => reefPillar(g, seed, ["#f0705c", "#f7b356", "#d05a9c", "#8d74cf", "#d9c95c"]),
  "ink-bamboo": (g, seed, up) => inkPillar(g, seed, BAMBOO, up),
  "iron-gate": manorPillar,
  clockwork: brassPillar,
  shrine: shrinePillar,
  magma: emberPillar,
};

/** Parts that move, drawn over the finished picture of a half. */
export const LIVE_PILLARS: Record<string, (c: Ctx, tip: number, s: number, seed: number, now: number, shade: string, weight: number) => void> = { clockwork: wheels };
