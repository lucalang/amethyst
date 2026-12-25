import { mix, withAlpha } from "./engine";
import { BOMB_RADIUS, blank, clipRound, fleshColor, isSpecial, leafColor, outerMarks, paintMarks, pictures, rnd, skinColor, skinMarks, sortOf, SPARK, SPECIAL, steps, TAU, type Ctx, type Technique } from "./fruit-kit";
import { blotPath, drawJuice, drawLeftovers, dropPath, type JuiceSplat } from "./fruit-juice";
import { drawBlade, drawBladeGlow, type FruitKind, type FruitTheme } from "./fruit-look";
import { paintScene, sceneMotion } from "./fruit-scenes";

/**
 * Fruit Slice's standard look: painted fruit under one warm lamp at the upper left. The fruit itself turns, but light,
 * shine and cast shadow stay where they are. A cut fruit falls apart into two bowls that tumble and show their inside.
 */

const picture = pictures(220);

/** How a surface takes the light. */
type Material = "juicy" | "wax" | "cloth" | "metal" | "glass" | "glaze" | "wet";
const MATERIALS: Record<string, Material> = { polka: "glaze", glossy: "glaze", frosted: "cloth", faces: "wax", plush: "cloth", golden: "metal", cosmic: "glass", knitted: "cloth", "stained-glass": "glass", disco: "glaze" };
const materialOf = (kind: FruitKind, skin: string): Material => {
  if (kind === SPECIAL.golden) return "metal";
  if (kind === SPECIAL.ice) return "glass";
  const sort = sortOf(kind);
  return MATERIALS[skin] ?? (sort === "peach" ? "cloth" : sort === "plum" || sort === "melon" ? "wax" : "juicy");
};
const LIGHTS: Record<Material, { shade: number; shine: number; soft: number; bounce: number }> = {
  juicy: { shade: 0.62, shine: 0.75, soft: 0.2, bounce: 0.34 },
  wax: { shade: 0.66, shine: 0.85, soft: 0.16, bounce: 0.34 },
  cloth: { shade: 0.56, shine: 0, soft: 0.26, bounce: 0.22 },
  metal: { shade: 0.44, shine: 1, soft: 0.42, bounce: 0.6 },
  glass: { shade: 0.36, shine: 1, soft: 0.2, bounce: 0.55 },
  glaze: { shade: 0.54, shine: 1, soft: 0.24, bounce: 0.4 },
  wet: { shade: 0.6, shine: 0.6, soft: 0.2, bounce: 0.3 },
};

const ramp = (v: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Shade, glow and shine of a ball, to be laid over whatever is painted on it. `reach` canvas px per radius. */
function light(reach: number, material: Material) {
  return picture(`light|${material}|${reach}`, () => {
    const n = Math.ceil(reach * 2.5);
    const [canvas, c] = blank(n, n);
    const image = c.createImageData(n, n);
    const { shade, shine, soft, bounce } = LIGHTS[material];
    for (let y = 0; y < n; y += 1)
      for (let x = 0; x < n; x += 1) {
        const [u, v] = [(x + 0.5 - n / 2) / reach, (y + 0.5 - n / 2) / reach];
        const far = Math.hypot(u, v);
        const z = Math.sqrt(Math.max(0, 1 - Math.min(1, far * far)));
        const [nu, nv] = far > 1 ? [u / far, v / far] : [u, v];
        const lit = -nu * 0.5 - nv * 0.6 + z * 0.62;
        let [r, g, b, a] = [0, 0, 0, 0];
        const lay = (cr: number, cg: number, cb: number, ca: number) => {
          if (ca <= 0) return;
          const all = ca + a * (1 - ca);
          r = (cr * ca + r * a * (1 - ca)) / all;
          g = (cg * ca + g * a * (1 - ca)) / all;
          b = (cb * ca + b * a * (1 - ca)) / all;
          a = all;
        };
        lay(44, 10, 66, ramp(-lit, -0.62, 0.62) * shade + ramp(far, 0.8, 1.02) * 0.2);
        if (material === "metal") {
          // The dark edge of a room, bent around the ball.
          const level = nv * 0.9 + nu * 0.42 + nu * nu * 0.3;
          lay(126, 52, 10, ramp(level, 0.0, 0.1) * (1 - ramp(level, 0.2, 0.52)) * 0.42);
          lay(255, 250, 225, ramp(level, -0.34, -0.1) * (1 - ramp(level, -0.08, 0)) * 0.5);
        }
        if (material === "glass") lay(255, 255, 255, ramp(nu * 0.6 + nv * 0.7, 0.25, 0.85) * (1 - ramp(far, 0.72, 0.95)) * 0.34);
        lay(255, 232, 180, ramp(lit, 0.5, 1) * soft);
        // Light thrown back up from the board.
        lay(255, 164, 104, ramp(nu * 0.55 + nv * 0.8, 0.5, 0.95) * ramp(far, 0.74, 0.95) * bounce);
        if (shine) {
          // A window with its bar, curved with the surface.
          const [su, sv] = [(u + 0.4) * 0.82 - (v + 0.44) * 0.57, (u + 0.4) * 0.57 + (v + 0.44) * 0.82];
          const bend = sv + su * su * 0.55;
          const pane = (1 - ramp(Math.abs(su), 0.2, 0.25)) * (1 - ramp(Math.abs(bend), 0.085, 0.125)) * ramp(Math.abs(su - 0.05), 0.012, 0.03);
          lay(255, 255, 250, pane * shine * 0.92);
          lay(255, 255, 250, (1 - ramp(Math.hypot(u + 0.72, v + 0.06), 0.03, 0.075)) * shine * 0.6);
        }
        image.data.set([r, g, b, a * 255], (y * n + x) * 4);
      }
    c.putImageData(image, 0, 0);
    return canvas;
  });
}

// ---------------------------------------------------------------------------------------------
// The outside
// ---------------------------------------------------------------------------------------------

/** Every fruit has an outline of its own, close enough to a circle that the blade meets what it sees. In radii. */
function outline(kind: FruitKind, c: Ctx) {
  c.beginPath();
  const sort = sortOf(kind);
  const nub = (at: number, long: number, wide: number, a: number) => long * Math.exp(-((Math.abs(((a - at + Math.PI * 3) % TAU) - Math.PI) / wide) ** 2));
  for (let i = 0; i < 96; i += 1) {
    const a = (i / 96) * TAU;
    const [x, y] = [Math.cos(a), Math.sin(a)];
    let d = 1;
    if (sort === "lemon") d = 0.95 + 0.05 * x * x + nub(0, 0.17, 0.2, a) + nub(Math.PI, 0.12, 0.22, a);
    if (sort === "lime") d = 0.99 + nub(0, 0.09, 0.17, a);
    if (sort === "plum") d = 1.01 - 0.05 * x * x - nub(-Math.PI / 2 + 0.06, 0.08, 0.2, a);
    if (sort === "peach") d = 1 + 0.03 * Math.abs(x) - nub(-Math.PI / 2, 0.12, 0.26, a) + nub(Math.PI / 2, 0.05, 0.2, a);
    if (sort === "melon") d = 1 + 0.025 * x * x - 0.015;
    if (sort === "golden") d = 1 + 0.035 * Math.abs(x) - nub(-Math.PI / 2, 0.14, 0.32, a) - nub(Math.PI / 2, 0.06, 0.25, a);
    c.lineTo(x * d, y * d);
  }
  c.closePath();
}

const spot = (c: Ctx, x: number, y: number, r: number, color: string, ry = r, turn = 0) => {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, r, ry, turn, 0, TAU);
  c.fill();
};
const haze = (c: Ctx, x: number, y: number, r: number, color: string, alpha: number) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(0.55, withAlpha(color, alpha * 0.55));
  g.addColorStop(1, withAlpha(color, 0));
  c.fillStyle = g;
  c.fillRect(-1.4, -1.4, 2.8, 2.8);
};

/** A fruit's own peel. */
function peelOf(c: Ctx, kind: FruitKind) {
  const base = kind.skin;
  const sort = sortOf(kind);
  const pores = (count: number, r: number) => {
    for (let i = 0; i < count; i += 1) {
      const [a, d] = [i * 2.39996, Math.sqrt((i + 0.5) / count) * 1.05];
      const [x, y] = [Math.cos(a) * d + (rnd(i, 1) - 0.5) * 0.05, Math.sin(a) * d + (rnd(i, 2) - 0.5) * 0.05];
      const size = r * (0.6 + rnd(i, 3) * 0.7) * (1.1 - d * 0.35);
      spot(c, x, y, size, withAlpha(mix(base, "#5a2200", 0.55), 0.5));
      spot(c, x + size * 0.5, y + size * 0.6, size * 0.75, withAlpha(mix(base, "#ffffff", 0.55), 0.55));
    }
  };
  switch (sort) {
    case "plum":
      haze(c, 0.35, 0.5, 0.9, "#4a1a6a", 0.6);
      haze(c, -0.45, 0.1, 0.8, "#c0477a", 0.42);
      // Bloom, wiped away here and there.
      haze(c, -0.1, -0.55, 0.62, "#cdbcf2", 0.5);
      haze(c, 0.5, -0.1, 0.4, "#cdbcf2", 0.26);
      for (let i = 0; i < 34; i += 1) spot(c, (rnd(i, 1) - 0.5) * 1.8, (rnd(i, 2) - 0.5) * 1.8, 0.012 + rnd(i, 3) * 0.014, "rgba(236,214,255,.5)");
      break;
    case "peach":
      haze(c, 0.45, 0.55, 1.15, "#ffc04d", 0.85);
      haze(c, -0.5, -0.3, 0.95, "#e02a4e", 0.6);
      for (let i = 0; i < 50; i += 1) spot(c, (rnd(i, 1) - 0.5) * 1.9, (rnd(i, 2) - 0.5) * 1.9, 0.016, withAlpha("#fff0dc", 0.35), 0.03, rnd(i, 3) * 3);
      break;
    case "melon": {
      const stripe = (i: number, wide: number, color: string) => {
        const side = (t: number, s: number, n: number) => Math.sin(i * 0.52) * Math.sqrt(Math.max(0, 1 - t * t)) * 1.04 + s * (wide * (0.62 + rnd(n, i + 9) * 0.75)) * Math.sqrt(Math.max(0.03, 1 - t * t)) * Math.cos(i * 0.4);
        c.fillStyle = color;
        c.beginPath();
        for (let n = 0; n <= 18; n += 1) c.lineTo(side(n / 9 - 1, -1, n), n / 9 - 1);
        for (let n = 18; n >= 0; n -= 1) c.lineTo(side(n / 9 - 1, 1, n + 40), n / 9 - 1);
        c.fill();
      };
      haze(c, -0.3, -0.3, 1.1, "#8fd45a", 0.5);
      for (let i = -3; i <= 3; i += 1) stripe(i, 0.17, "#17663f");
      for (let i = -3; i <= 3; i += 1) stripe(i, 0.085, "#0c4530");
      for (let i = 0; i < 40; i += 1) spot(c, (rnd(i, 1) - 0.5) * 1.9, (rnd(i, 2) - 0.5) * 1.9, 0.02, "rgba(214,244,150,.28)", 0.05);
      break;
    }
    case "orange":
      haze(c, 0.4, 0.5, 1, "#ef5a10", 0.55);
      pores(150, 0.026);
      spot(c, 0.5, 0.62, 0.07, "#b9550f");
      for (let i = 0; i < 5; i += 1) spot(c, 0.5 + Math.cos(i * 1.26) * 0.09, 0.62 + Math.sin(i * 1.26) * 0.09, 0.05, "#e2881f", 0.022, i * 1.26);
      break;
    case "lime":
      haze(c, 0.4, 0.5, 1, "#2a7d2a", 0.6);
      haze(c, -0.4, -0.2, 0.7, "#c5ea62", 0.45);
      pores(110, 0.022);
      spot(c, 0.96, 0, 0.09, "#8fae4a");
      break;
    case "lemon":
      haze(c, 0.4, 0.55, 1, "#e08a10", 0.45);
      haze(c, 1.05, 0, 0.4, "#9fc23a", 0.6);
      pores(120, 0.024);
      spot(c, -1.02, 0, 0.07, "#a07b2a");
      break;
    case "golden":
      haze(c, 0, -0.95, 0.5, "#a85a08", 0.8);
      paintMarks(c, skinMarks(kind, "default").slice(3));
      break;
    default:
      paintMarks(c, skinMarks(kind, "default"));
  }
  // The groove of a stone fruit runs from the stalk almost all the way down.
  if (sort === "plum" || sort === "peach")
    for (const [dx, wide, color] of [[0, 0.09, withAlpha(mix(base, "#3a0a2a", 0.6), 0.6)], [0.05, 0.035, withAlpha(mix(base, "#ffffff", 0.5), 0.5)]] as const) {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(0.02 + dx, -0.95);
      c.bezierCurveTo(0.44 + dx, -0.5, 0.42 + dx, 0.25, 0.08 + dx, 0.72);
      c.stroke();
    }
}

/** Threads, hairs and tiles that make an equipped skin feel like its stuff. */
function surface(c: Ctx, kind: FruitKind, skin: string) {
  const base = skinColor(kind, skin);
  if (skin === "plush")
    for (let i = 0; i < 420; i += 1) {
      const [a, d] = [rnd(i, 1) * TAU, Math.sqrt(rnd(i, 2)) * 1.02];
      const turn = a + (rnd(i, 3) - 0.5) * 1.4;
      c.strokeStyle = withAlpha(mix(base, i % 3 ? "#ffffff" : "#2a1030", i % 3 ? 0.4 : 0.3), 0.4);
      c.lineWidth = 0.018;
      c.beginPath();
      c.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      c.lineTo(Math.cos(a) * d + Math.cos(turn) * 0.09, Math.sin(a) * d + Math.sin(turn) * 0.09);
      c.stroke();
    }
  if (skin === "knitted")
    // Fat stitches in rows that bend around the ball, every one with its own shadow.
    for (let row = -6; row <= 6; row += 1) {
      const y = Math.sin(row * 0.235) * 1.02;
      const wide = Math.sqrt(Math.max(0.02, 1 - y * y));
      const [tall, tone] = [0.21 * Math.cos(row * 0.2), Math.abs(row % 6) === 2 ? mix(kind.flesh, "#ffffff", 0.35) : row % 6 === 0 ? mix(base, "#ffffff", 0.4) : base];
      for (let col = -6; col <= 6; col += 1) {
        const x = Math.sin(col * 0.235) * wide * 1.03;
        const w = 0.118 * wide * Math.cos(col * 0.2) + 0.012;
        for (const side of [-1, 1]) {
          spot(c, x + side * w * 0.5 + 0.012, y + 0.02, w * 0.52, mix(base, "#1d0a2a", 0.5), tall * 0.62, side * -0.55);
          spot(c, x + side * w * 0.5, y, w * 0.45, tone, tall * 0.56, side * -0.55);
          spot(c, x + side * w * 0.5 - w * 0.1, y - tall * 0.12, w * 0.14, mix(tone, "#ffffff", 0.45), tall * 0.34, side * -0.55);
        }
      }
    }
  if (skin === "frosted")
    for (let i = 0; i < 260; i += 1) {
      const [a, d] = [rnd(i, 1) * TAU, Math.sqrt(rnd(i, 2)) * 1.02];
      spot(c, Math.cos(a) * d, Math.sin(a) * d, 0.008 + rnd(i, 3) * 0.018, withAlpha("#ffffff", 0.35 + rnd(i, 4) * 0.6));
    }
  if (skin === "cosmic")
    for (let i = 0; i < 70; i += 1) spot(c, (rnd(i, 1) - 0.5) * 2, (rnd(i, 2) - 0.5) * 2, 0.006 + rnd(i, 3) ** 3 * 0.02, withAlpha("#ffffff", 0.4 + rnd(i, 4) * 0.6));
}

function leafed(c: Ctx, skin: string) {
  const color = leafColor(skin);
  const soft = skin === "plush" || skin === "knitted";
  c.lineCap = "round";
  c.strokeStyle = skin === "golden" ? "#9a6a14" : "#5d3b22";
  c.lineWidth = 0.11;
  c.beginPath();
  c.moveTo(0, -0.8);
  c.quadraticCurveTo(-0.01, -1, 0.06, -1.15);
  c.stroke();
  c.strokeStyle = skin === "golden" ? "#f3d06a" : "#9a6d45";
  c.lineWidth = 0.035;
  c.stroke();
  const side = (bow: number, tone: string) => {
    c.fillStyle = tone;
    c.beginPath();
    c.moveTo(0.02, -0.93);
    c.quadraticCurveTo(0.33 + bow, -1.08 + bow * 0.9, 0.68, -1.15);
    c.quadraticCurveTo(0.34, -1.02, 0.02, -0.93);
    c.fill();
  };
  side(-0.17, mix(color, "#ffffff", 0.22));
  side(0.16, mix(color, "#0f3a3a", 0.28));
  c.strokeStyle = soft ? "#ffffff" : mix(color, "#ffffff", 0.55);
  c.lineWidth = 0.022;
  if (soft) c.setLineDash([0.06, 0.05]);
  c.beginPath();
  c.moveTo(0.04, -0.94);
  c.quadraticCurveTo(0.34, -1.03, 0.62, -1.13);
  c.stroke();
  c.setLineDash([]);
}

/** The whole outside, turned with the fruit; light comes later. */
function skinSprite(kind: FruitKind, skin: string, scale: number) {
  const k = steps(scale) * kind.radius;
  return picture(`skin|${kind.skin}|${skin}|${k}`, () => {
    const [canvas, c] = blank(k * 2.9, k * 2.9);
    c.setTransform(k, 0, 0, k, k * 1.45, k * 1.45);
    c.lineCap = c.lineJoin = "round";
    paintMarks(c, outerMarks(kind));
    if (kind.leaf) leafed(c, skin);
    if (skin === "plush" || skin === "knitted")
      for (let i = 0; i < 90; i += 1) {
        // Loose hairs past the edge.
        const a = (i / 90) * TAU + rnd(i, 5) * 0.06;
        c.strokeStyle = withAlpha(mix(skinColor(kind, skin), "#ffffff", 0.2), 0.7);
        c.lineWidth = 0.022;
        c.beginPath();
        c.moveTo(Math.cos(a) * 0.96, Math.sin(a) * 0.96);
        c.lineTo(Math.cos(a + (rnd(i, 6) - 0.5) * 0.12) * (1.02 + rnd(i, 7) * 0.05), Math.sin(a + (rnd(i, 6) - 0.5) * 0.12) * (1.02 + rnd(i, 7) * 0.05));
        c.stroke();
      }
    outline(kind, c);
    c.save();
    c.clip();
    c.fillStyle = skinColor(kind, skin);
    c.fillRect(-1.45, -1.45, 2.9, 2.9);
    if (skin === "default" || isSpecial(kind)) peelOf(c, kind);
    else {
      if (skin === "faces") peelOf(c, kind);
      if (skin !== "knitted") paintMarks(c, skinMarks(kind, skin));
      surface(c, kind, skin);
    }
    c.restore();
    return canvas;
  });
}

/** Scratch paper for putting a turned fruit together with light that does not turn. */
const scratch: { canvas: HTMLCanvasElement; c: Ctx }[] = [];
function lit(c: Ctx, reach: number, material: Material, paint: (g: Ctx) => void) {
  const m = c.getTransform();
  const n = Math.ceil(reach * 2.9);
  const size = Math.ceil(n / 64) * 64;
  let paper = scratch[size / 64];
  if (!paper) {
    const [canvas, g] = blank(size, size);
    paper = scratch[size / 64] = { canvas, c: g };
  }
  const g = paper.c;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, size, size);
  g.translate(size / 2, size / 2);
  g.rotate(Math.atan2(m.b, m.a));
  g.scale(reach, reach);
  g.save();
  paint(g);
  g.restore();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-atop";
  const shade = light(Math.ceil(reach / 4) * 4, material);
  const wide = (shade.width / (Math.ceil(reach / 4) * 4)) * reach;
  g.drawImage(shade, size / 2 - wide / 2, size / 2 - wide / 2, wide, wide);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(paper.canvas, m.e - size / 2, m.f - size / 2);
  c.restore();
}

const reachOf = (c: Ctx, r: number) => {
  const m = c.getTransform();
  return Math.hypot(m.a, m.b) * r;
};

/** Soft shadow on the board below, always down and to the right. */
function cast(c: Ctx, reach: number, flat = 1, strength = 0.34) {
  const blob = picture("cast", () => {
    const [canvas, g] = blank(128, 128);
    const soft = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    for (const [at, a] of [[0, 1], [0.45, 0.8], [0.75, 0.3], [1, 0]]) soft.addColorStop(at, `rgba(24,6,30,${a})`);
    g.fillStyle = soft;
    g.fillRect(0, 0, 128, 128);
    return canvas;
  });
  const m = c.getTransform();
  c.save();
  c.setTransform(1, 0, 0, 1, m.e + reach * 0.5, m.f + reach * 0.72);
  c.globalAlpha *= strength;
  c.drawImage(blob, -reach * 1.25, -reach * 1.2 * flat, reach * 2.5, reach * 2.4 * flat);
  c.restore();
}

function fruit(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const reach = reachOf(c, kind.radius);
  cast(c, reach);
  const skin = skinSprite(kind, theme.skin, scale);
  lit(c, reach, materialOf(kind, theme.skin), (g) => g.drawImage(skin, -1.45, -1.45, 2.9, 2.9));
}

// ---------------------------------------------------------------------------------------------
// The inside
// ---------------------------------------------------------------------------------------------

const pip = (c: Ctx, a: number, d: number, r: number, color: string) => {
  c.save();
  c.translate(Math.cos(a) * d, Math.sin(a) * d);
  c.rotate(a);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-r * 1.7, 0);
  c.quadraticCurveTo(-r * 0.2, -r * 1.05, r, -r * 0.35);
  c.quadraticCurveTo(r * 1.35, 0, r, r * 0.35);
  c.quadraticCurveTo(-r * 0.2, r * 1.05, -r * 1.7, 0);
  c.fill();
  spot(c, r * 0.35, -r * 0.24, r * 0.4, "rgba(255,255,255,.55)", r * 0.13);
  c.restore();
};

/** The cut through a fruit, seen straight on, one radius wide. `stone` tells which half kept it. */
function cutFace(c: Ctx, kind: FruitKind, skin: string, stone: boolean) {
  const flesh = fleshColor(kind, skin);
  const rind = skinColor(kind, skin);
  const sort = sortOf(kind);
  spot(c, 0, 0, 1, mix(rind, "#2a0a30", 0.18));
  if (skin === "plush" || skin === "knitted") {
    // Toys are full of cotton wool.
    spot(c, 0, 0, 0.9, "#fbf3e4");
    for (let i = 0; i < 46; i += 1) {
      const [a, d] = [i * 2.4, Math.sqrt(i / 46) * 0.76];
      spot(c, Math.cos(a) * d + 0.02, Math.sin(a) * d + 0.03, 0.15, "rgba(176,150,140,.35)");
      spot(c, Math.cos(a) * d, Math.sin(a) * d, 0.14, i % 3 ? "#fffaf0" : "#f3e6d4");
    }
    for (let i = 0; i < 22; i += 1) spot(c, Math.cos((i / 22) * TAU) * 0.93, Math.sin((i / 22) * TAU) * 0.93, 0.055, "#ffffff", 0.022, (i / 22) * TAU);
    return;
  }
  if (skin === "polka" || skin === "disco") {
    // Porcelain and mirror balls are hollow.
    const wall = skin === "polka" ? "#fdf9f0" : "#b9bfd0";
    spot(c, 0, 0, 0.97, wall);
    spot(c, 0, 0, 0.84, mix(wall, "#2b2350", 0.45));
    haze(c, 0.28, 0.34, 0.8, mix(kind.skin, "#ffffff", 0.35), 0.85);
    haze(c, -0.4, -0.45, 0.75, "#1a1030", 0.75);
    return;
  }
  if (skin === "glossy") {
    // A boiled sweet has its color running all the way through.
    spot(c, 0, 0, 0.95, mix(kind.skin, "#ffffff", 0.75));
    for (let i = 0; i < 8; i += 1) {
      c.fillStyle = i % 2 ? mix(kind.skin, "#ffffff", 0.1) : mix(kind.flesh, "#ffffff", 0.35);
      c.beginPath();
      c.moveTo(0, 0);
      for (const [from, to, step] of [[0, 10, 1], [10, 0, -1]])
        for (let n = from; step > 0 ? n <= to : n >= to; n += step) {
          const a = (i / 8) * TAU + n * 0.13 + (step < 0 ? TAU / 8 : 0);
          c.lineTo(Math.cos(a) * n * 0.088, Math.sin(a) * n * 0.088);
        }
      c.fill();
    }
    return;
  }
  if (sort === "orange" || sort === "lime" || sort === "lemon") {
    const [juice, deep] = [mix(flesh, kind.skin, 0.5), mix(flesh, kind.skin, 0.85)];
    spot(c, 0, 0, 0.93, mix(flesh, "#fffdf2", 0.72));
    const count = sort === "orange" ? 10 : 9;
    for (let i = 0; i < count; i += 1) {
      const [a, half] = [(i / count) * TAU + 0.1, (Math.PI / count) * 0.88];
      const wedge = () => {
        c.beginPath();
        c.moveTo(Math.cos(a) * 0.12, Math.sin(a) * 0.12);
        c.lineTo(Math.cos(a - half) * 0.76, Math.sin(a - half) * 0.76);
        c.quadraticCurveTo(Math.cos(a) * 0.93, Math.sin(a) * 0.93, Math.cos(a + half) * 0.76, Math.sin(a + half) * 0.76);
        c.closePath();
      };
      wedge();
      const glow = c.createRadialGradient(0, 0, 0.1, 0, 0, 0.86);
      glow.addColorStop(0, mix(juice, "#ffffff", 0.3));
      glow.addColorStop(0.6, juice);
      glow.addColorStop(1, deep);
      c.fillStyle = glow;
      c.fill();
      c.save();
      c.clip();
      // Little sacs of juice, all pointing at the middle.
      for (let n = 0; n < 16; n += 1) {
        const [b, d] = [a + (rnd(n, i) - 0.5) * half * 1.9, 0.22 + rnd(n, i + 20) * 0.56];
        spot(c, Math.cos(b) * d, Math.sin(b) * d, 0.085, withAlpha(n % 3 ? "#ffffff" : deep, n % 3 ? 0.3 : 0.5), 0.02, b);
      }
      c.restore();
      if (sort !== "lime" && i % 3 === 1) pip(c, a, 0.3, 0.05, "#f7ecc6");
    }
    spot(c, 0, 0, 0.09, mix(flesh, "#fffdf2", 0.8));
  } else if (sort === "melon") {
    spot(c, 0, 0, 0.955, "#a9dc83");
    spot(c, 0, 0, 0.9, "#f3f6d2");
    const heart = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.86);
    heart.addColorStop(0, mix(flesh, "#ff9a86", 0.5));
    heart.addColorStop(0.7, mix(flesh, "#e8213f", 0.45));
    heart.addColorStop(0.93, mix(flesh, "#ff7a78", 0.4));
    heart.addColorStop(1, "#ffd9c4");
    c.fillStyle = heart;
    c.beginPath();
    c.arc(0, 0, 0.85, 0, TAU);
    c.fill();
    for (let i = 0; i < 90; i += 1) spot(c, Math.cos(i * 2.4) * Math.sqrt(i / 90) * 0.8, Math.sin(i * 2.4) * Math.sqrt(i / 90) * 0.8, 0.012 + rnd(i) * 0.02, i % 2 ? "rgba(255,226,214,.45)" : "rgba(160,8,40,.25)");
    for (let i = 0; i < 13; i += 1) pip(c, (i / 13) * TAU + rnd(i, 4) * 0.2, 0.56 + (i % 2) * 0.09, 0.052, "#2a1016");
    for (let i = 0; i < 6; i += 1) pip(c, (i / 6) * TAU + 0.4, 0.3, 0.044, i % 3 ? "#2a1016" : "#f4d9b8");
  } else if (sort === "pomegranate") {
    spot(c, 0, 0, 0.94, "#ffe6c2");
    spot(c, 0, 0, 0.86, "#f4c79c");
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU;
      for (let n = 0; n < 26; n += 1) {
        const d = 0.17 + Math.sqrt(n / 26) * 0.66;
        const b = a + (((n * 0.618) % 1) - 0.5) * 0.83 * Math.min(1, d * 1.7);
        const [x, y, tone] = [Math.cos(b) * d, Math.sin(b) * d, rnd(n, i)];
        spot(c, x + 0.012, y + 0.018, 0.076, "#7a0a24", 0.062, b);
        spot(c, x, y, 0.072, mix("#f0244a", "#a80a2c", tone * 0.7), 0.057, b);
        spot(c, x - 0.02, y - 0.022, 0.024, "rgba(255,214,220,.85)", 0.014, 0.6);
      }
    }
  } else if (sort === "ice") {
    spot(c, 0, 0, 0.96, "#d9f3ff");
    haze(c, 0.3, 0.3, 1, "#6fb9ea", 0.8);
    for (let i = 0; i < 9; i += 1) {
      const a = i * 0.7 + rnd(i) * 0.4;
      c.strokeStyle = "rgba(255,255,255,.85)";
      c.lineWidth = 0.025;
      c.beginPath();
      c.moveTo(Math.cos(a) * 0.93, Math.sin(a) * 0.93);
      c.lineTo(Math.cos(a + 0.12) * 0.74, Math.sin(a + 0.12) * 0.74);
      c.lineTo(Math.cos(a - 0.05) * 0.58, Math.sin(a - 0.05) * 0.58);
      c.stroke();
    }
    c.save();
    c.scale(0.5, 0.5);
    cutFace(c, { skin: "#ff8a1f", flesh: "#ffd08a", radius: 32, leaf: false }, "default", stone);
    c.restore();
  } else {
    // Stone fruit and the golden apple: fibres run out from the middle.
    const golden = sort === "golden";
    const blush = golden ? "#fff6d2" : mix(kind.skin, "#ff3a4a", 0.35);
    spot(c, 0, 0, 0.93, flesh);
    haze(c, 0, 0, 0.62, blush, golden ? 0.9 : 0.85);
    for (let i = 0; i < 70; i += 1) {
      const [a, d] = [(i / 70) * TAU + rnd(i) * 0.05, 0.38 + rnd(i, 2) * 0.2];
      c.strokeStyle = withAlpha(i % 2 ? "#ffffff" : mix(flesh, kind.skin, 0.6), 0.3);
      c.lineWidth = 0.016;
      c.beginPath();
      c.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      c.lineTo(Math.cos(a) * (d + 0.32), Math.sin(a) * (d + 0.32));
      c.stroke();
    }
    if (golden) for (let i = 0; i < 5; i += 1) pip(c, (i / 5) * TAU - Math.PI / 2, 0.24, 0.085, "#8a4a12");
    else {
      spot(c, 0, 0.02, 0.36, mix(kind.skin, "#5a1020", 0.55), 0.42);
      if (stone) {
        spot(c, 0, 0, 0.31, "#a5683a", 0.38);
        for (let i = 0; i < 12; i += 1) spot(c, (rnd(i, 8) - 0.5) * 0.42, (rnd(i, 9) - 0.5) * 0.56, 0.05, i % 2 ? "#7a4526" : "#c98d56", 0.02, 1 + rnd(i) * 0.9);
      } else haze(c, 0.08, 0.12, 0.34, mix(flesh, kind.skin, 0.3), 0.8);
    }
  }
  if (skin === "cosmic") {
    haze(c, 0, 0, 0.95, "#241254", 0.75);
    for (let i = 0; i < 40; i += 1) spot(c, (rnd(i, 1) - 0.5) * 1.6, (rnd(i, 2) - 0.5) * 1.6, 0.008 + rnd(i, 3) ** 3 * 0.03, "#ffffff");
  }
  if (skin === "frosted") for (let i = 0; i < 110; i += 1) spot(c, Math.cos(i * 2.4) * Math.sqrt(i / 110) * 0.9, Math.sin(i * 2.4) * Math.sqrt(i / 110) * 0.9, 0.018, withAlpha("#ffffff", 0.3 + rnd(i) * 0.6));
  if (skin === "stained-glass") {
    c.strokeStyle = "#231a2c";
    c.lineWidth = 0.05;
    for (const d of [0.93, 0.46]) {
      c.beginPath();
      c.arc(0, 0, d, 0, TAU);
      c.stroke();
    }
  }
}

function faceSprite(kind: FruitKind, skin: string, stone: boolean, scale: number) {
  const k = steps(scale) * kind.radius;
  return picture(`face|${kind.skin}|${skin}|${stone}|${k}`, () => {
    const [canvas, c] = blank(k * 2.1, k * 2.1);
    c.setTransform(k, 0, 0, k, k * 1.05, k * 1.05);
    c.lineCap = c.lineJoin = "round";
    c.save();
    clipRound(c, 1);
    cutFace(c, kind, skin, stone);
    // The wet surface: a sheen across it and a bright rim where the knife came through.
    const sheen = c.createLinearGradient(-0.8, -0.9, 0.7, 0.9);
    for (const [at, a] of [[0, 0.32], [0.38, 0.05], [0.44, 0.2], [0.56, 0.2], [0.6, 0]]) sheen.addColorStop(at, `rgba(255,255,255,${a})`);
    c.fillStyle = sheen;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
    return canvas;
  });
}

/** `tilt` is how far the cut has turned toward the player: 0 is edge on, a quarter turn is straight at them. */
function half(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number, tilt = 0.75, upper = false) {
  const reach = reachOf(c, kind.radius);
  const open = Math.sin(tilt);
  cast(c, reach, 0.8, 0.3);
  const skin = skinSprite(kind, theme.skin, scale);
  lit(c, reach, materialOf(kind, theme.skin), (g) => {
    g.beginPath();
    g.arc(0, 0, 1.4, 0, Math.PI);
    g.closePath();
    // From behind, the bowl's round back also covers the far side of the cut.
    if (open < 0) g.ellipse(0, 0, 1, -open, 0, Math.PI, TAU);
    g.clip();
    g.rotate(upper ? Math.PI : 0);
    g.drawImage(skin, -1.45, -1.45, 2.9, 2.9);
  });
  if (open <= 0.02) return;
  const face = faceSprite(kind, theme.skin, upper, scale);
  c.save();
  c.scale(kind.radius, kind.radius);
  c.scale(1, open);
  c.drawImage(face, -1.05, -1.05, 2.1, 2.1);
  c.restore();
}

// ---------------------------------------------------------------------------------------------
// Bomb, blade and juice
// ---------------------------------------------------------------------------------------------

function bomb(c: Ctx, _theme: FruitTheme, now: number, animate: boolean, scale: number) {
  const r = BOMB_RADIUS;
  const reach = reachOf(c, r);
  cast(c, reach);
  const halo = picture("halo", () => {
    const [canvas, g] = blank(160, 160);
    const soft = g.createRadialGradient(80, 80, 34, 80, 80, 80);
    for (const [at, a] of [[0, 0.95], [0.35, 0.5], [1, 0]]) soft.addColorStop(at, `rgba(255,42,42,${a})`);
    g.fillStyle = soft;
    g.fillRect(0, 0, 160, 160);
    return canvas;
  });
  const beat = animate ? 0.5 + Math.sin(now / 120) * 0.5 : 0.5;
  c.save();
  c.globalAlpha = 0.6 + beat * 0.4;
  const wide = r * (1.72 + beat * 0.14);
  c.drawImage(halo, -wide, -wide, wide * 2, wide * 2);
  c.restore();
  const k = steps(scale) * r;
  const body = picture(`bomb|${k}`, () => {
    const [canvas, g] = blank(k * 2.9, k * 2.9);
    g.setTransform(k, 0, 0, k, k * 1.45, k * 1.45);
    g.lineCap = g.lineJoin = "round";
    // Twisted rope.
    for (const [color, wideness, dash] of [["#6b4a28", 0.15, []], ["#e2c48c", 0.1, [0.07, 0.09]]] as const) {
      g.strokeStyle = color;
      g.lineWidth = wideness;
      g.setLineDash([...dash]);
      g.beginPath();
      g.moveTo(0, -1.1);
      g.quadraticCurveTo(0.24, -1.6, 0.5, -1.42);
      g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = "#6d6580";
    g.fillRect(-0.26, -1.2, 0.52, 0.32);
    g.fillStyle = "#a49cb8";
    g.fillRect(-0.26, -1.2, 0.52, 0.08);
    spot(g, 0, 0, 1, "#3a3346");
    for (let i = 0; i < 70; i += 1) spot(g, Math.cos(i * 2.4) * Math.sqrt(i / 70), Math.sin(i * 2.4) * Math.sqrt(i / 70), 0.03 + rnd(i) * 0.03, i % 2 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.16)");
    // Red enamel: the ring and the cross say "don't".
    for (const [color, w, d] of [["#1a1020", 0.2, 0.03], ["#f0302e", 0.15, 0]] as const) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      g.arc(d, d, 0.8, 0, TAU);
      g.stroke();
      g.lineWidth = w * 1.55;
      g.beginPath();
      for (const s of [-1, 1]) {
        g.moveTo(-0.32 + d, -0.32 * s + d);
        g.lineTo(0.32 + d, 0.32 * s + d);
      }
      g.stroke();
    }
    return canvas;
  });
  lit(c, reach, "wax", (g) => g.drawImage(body, -1.45, -1.45, 2.9, 2.9));
  // The burning end, spitting sparks.
  const [x, y] = [SPARK[0] * r, (SPARK[1] + 0.07) * r];
  const step = animate ? Math.floor(now / 55) : 0;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.drawImage(halo, x - 17, y - 17, 34, 34);
  c.restore();
  c.lineCap = "round";
  for (let i = 0; i < 7; i += 1) {
    const [a, long] = [i * 0.9 + rnd(i, step) * 0.9, 6 + rnd(i, step + 3) * 9];
    c.strokeStyle = i % 2 ? "#ffd75a" : "#ff8a2a";
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3);
    c.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
    c.stroke();
  }
  spot(c, x, y, 3.6 + rnd(step) * 1.4, "#fffbe0");
}

/** A stain as the board shows it: soaked dark at its rim, wet and shining in the middle, slowly running down. */
function stain(c: Ctx, s: JuiceSplat, scale: number, reach: number) {
  const seed = Math.floor(s.blobs[0].rot * 7) % 6;
  const k = Math.min(2, steps(scale));
  const ink = s.shape === "ink";
  const wet = picture(`stain|${s.color}|${seed}|${ink}|${k}`, () => {
    const [canvas, g] = blank(190 * k, 190 * k);
    g.setTransform(k, 0, 0, k, 95 * k, 95 * k);
    const body = () => {
      g.beginPath();
      blotPath(g, 0, 0, 44, seed);
    };
    body();
    g.fillStyle = withAlpha(s.color, ink ? 0.92 : 0.74);
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = withAlpha(mix(s.color, "#4a0a20", 0.5), 0.5);
    g.lineWidth = 4;
    body();
    g.stroke();
    for (const blob of [0, 1, 2]) spot(g, (rnd(blob, seed) - 0.6) * 34, (rnd(blob, seed + 2) - 0.7) * 26, 5 + rnd(blob, seed + 4) * 6, "rgba(255,255,255,.34)", 2.6, -0.5);
    g.restore();
    return canvas;
  });
  const grown = 0.7 + 0.3 * (1 - (1 - Math.min(1, (1 - s.life) * 12)) ** 3);
  const fade = Math.min(1, s.life * 2.2);
  c.save();
  c.globalAlpha = fade;
  // Runs start late and get longer.
  const run = Math.max(0, 0.8 - s.life) * 46;
  if (run > 1)
    for (const i of [0, 1, 2]) {
      const [x, long] = [s.x + (rnd(i, seed + 1) - 0.5) * 44 * reach, run * (0.45 + rnd(i, seed + 5) * 0.8)];
      c.fillStyle = withAlpha(s.color, ink ? 0.9 : 0.66);
      c.beginPath();
      c.moveTo(x - 2.4, s.y + 12);
      c.lineTo(x - 1.6, s.y + 16 + long);
      c.arc(x, s.y + 16 + long, 3, Math.PI, 0, true);
      c.lineTo(x + 2.4, s.y + 12);
      c.fill();
    }
  c.translate(s.x, s.y);
  c.scale(grown * reach, grown * reach);
  c.drawImage(wet, -95, -95, 190, 190);
  c.restore();
  c.save();
  drawLeftovers(c, s, fade);
  c.restore();
}

const GLOWS: Record<string, string> = { default: "#ff4a3a", flame: "#ff6a1a", frost: "#7fdcff", starlight: "#6f7dff", lightning: "#56d6ff", laser: "#ff3fd4", shadow: "#7a4bff" };

export const studio: Technique = {
  backdrop: paintScene,
  motion: sceneMotion,
  fruit,
  half,
  bomb,
  blade(c, points, now, ms, theme) {
    const glow = GLOWS[theme.blade];
    if (glow) {
      // The board lights up along the swipe.
      c.save();
      c.globalCompositeOperation = "lighter";
      drawBladeGlow(c, points, now, ms, glow);
      c.restore();
    }
    drawBlade(c, points, now, ms, theme);
  },
  juice(c, particles) {
    c.save();
    c.translate(5, 8);
    c.fillStyle = "rgba(24,6,30,.2)";
    for (const p of particles) {
      if (p.shape !== "drop" && p.shape !== "default" && p.shape !== "ink") continue;
      dropPath(c, p, p.size * (0.45 + p.life * 0.6));
      c.fill();
    }
    c.restore();
    drawJuice(c, particles);
  },
  splats(c, splats, _theme, scale) {
    for (const s of splats) stain(c, s, scale, 1);
  },
};
