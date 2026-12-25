import { mix, withAlpha } from "./engine";
import { gates, lettering, rnd, sheet, TAU, wallDecor, wallPath, type Ctx, type Figure, type MazeColors, type Technique } from "./gem-chase-figures";

/**
 * Chalkboard for Gem Chase: everything is a line or a rubbed patch of chalk. The grain of the slate breaks every stroke,
 * dust settles beside it, and older drawings still show where they were wiped away.
 */

const SLATE = "#22362c";
const CHALK = "#f1f3ea";
const HAND = "'Chalkboard SE', 'Chalkduster', 'Comic Sans MS', 'Segoe Print', cursive";
const GRAIN = 384;
const grains: Partial<Record<"line" | "rub", HTMLCanvasElement>> = {};

/** The tooth of the slate: where the chalk caught (opaque) and where it skipped (clear). */
function grain(kind: "line" | "rub") {
  const done = grains[kind];
  if (done) return done;
  const { canvas, g } = sheet(GRAIN, GRAIN);
  const image = g.createImageData(GRAIN, GRAIN);
  const soft = (x: number, y: number, size: number, seed: number) => {
    const n = GRAIN / size;
    const at = (i: number, j: number) => rnd((i % n) + (j % n) * 211 + seed);
    const [cx, cy] = [Math.floor(x / size), Math.floor(y / size)];
    const [u, v] = [x / size - cx, y / size - cy];
    return (at(cx, cy) * (1 - u) + at(cx + 1, cy) * u) * (1 - v) + (at(cx, cy + 1) * (1 - u) + at(cx + 1, cy + 1) * u) * v;
  };
  for (let y = 0; y < GRAIN; y += 1)
    for (let x = 0; x < GRAIN; x += 1) {
      const v = soft(x, y, 2, 7) * 0.48 + rnd(x + y * 397) * 0.42 + soft(x, y, 12, 90) * 0.1;
      const [low, high] = kind === "line" ? [0.27, 0.46] : [0.42, 0.72];
      const a = Math.max(0, Math.min(1, (v - low) / (high - low)));
      image.data[(y * GRAIN + x) * 4 + 3] = 255 * (kind === "line" ? 0.12 + a * 0.88 : a);
    }
  g.putImageData(image, 0, 0);
  grains[kind] = canvas;
  return canvas;
}

/** Draws with chalk: `draw` works on a clean layer, which the slate's grain then breaks up. */
function withChalk(g: Ctx, kind: "line" | "rub", draw: (c: Ctx) => void, dust = 0) {
  const { width, height } = g.canvas;
  const m = g.getTransform();
  const { canvas, g: c } = sheet(width, height);
  c.setTransform(m);
  c.lineCap = c.lineJoin = "round";
  draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (dust) {
    // Dust: a soft, faint copy around the line.
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = dust;
    const far = width * 3;
    g.shadowColor = "rgba(236, 240, 228, 0.9)";
    g.shadowBlur = 3.4 * m.a;
    g.shadowOffsetX = far;
    g.drawImage(canvas, -far, 0);
    g.restore();
  }
  c.globalCompositeOperation = "destination-in";
  const pattern = c.createPattern(grain(kind), "repeat");
  if (pattern) {
    // The grain keeps its size on sharper screens.
    pattern.setTransform(new DOMMatrix().scale(Math.max(1, m.a / 1.7)));
    c.fillStyle = pattern;
    c.fillRect(0, 0, width, height);
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(canvas, 0, 0);
  g.restore();
}

function hatch(c: Ctx, x: number, y: number, w: number, h: number, gap: number, width: number, seed: number, lean = 0.75) {
  c.lineWidth = width;
  c.beginPath();
  for (let k = -h * Math.abs(lean), i = 0; k < w + h * Math.abs(lean); k += gap * (0.75 + rnd(seed + i) * 0.5), i += 1) {
    const off = (rnd(seed + i * 3) - 0.5) * gap * 0.8;
    c.moveTo(x + k + off, y + h);
    c.lineTo(x + k + h * lean - off, y);
  }
  c.stroke();
}

export function chalk(maze: MazeColors): Technique {
  const slate = mix(SLATE, maze.background, 0.28);
  const line = mix(maze.wall, CHALK, 0.34);
  const fill = mix(mix(maze.surface, maze.wall, 0.4), CHALK, 0.12);
  return {
    id: "chalk",
    background: slate,
    foreground: CHALK,
    muted: mix(CHALK, slate, 0.3),
    font: HAND,
    paint(g, grid, tile) {
      const [width, height] = [grid[0].length * tile, grid.length * tile];
      const k = g.getTransform().a;
      const { canvas, g: b } = sheet(width * k, height * k);
      b.setTransform(k, 0, 0, k, 0, 0);
      b.lineCap = b.lineJoin = "round";
      b.fillStyle = slate;
      b.fillRect(0, 0, width, height);
      // Years of wiping: broad pale arcs from the sponge.
      for (let i = 0; i < 26; i += 1) {
        const [x, y, r] = [rnd(i) * width, rnd(i + 30) * height, 60 + rnd(i + 60) * 130];
        b.strokeStyle = withAlpha(i % 3 ? CHALK : "#0c1812", 0.022 + rnd(i + 90) * 0.028);
        for (let n = 0; n < 7; n += 1) {
          b.lineWidth = 3 + rnd(i * 7 + n) * 6;
          b.beginPath();
          b.arc(x, y, r + n * 6, i, i + 0.9 + rnd(i + 5) * 0.8);
          b.stroke();
        }
      }
      // An older maze that never quite came off.
      const ghost = wallPath(grid, tile, 6, 5, 1.6);
      withChalk(b, "rub", (c) => {
        c.strokeStyle = withAlpha(CHALK, 0.13);
        c.lineWidth = 2;
        c.translate(9, -8);
        c.stroke(ghost);
        c.translate(-9, 8);
        for (let i = 0; i < 7; i += 1) {
          c.beginPath();
          const [x, y] = [rnd(i + 210) * width, rnd(i + 230) * height];
          if (i % 2) c.arc(x, y, 13 + rnd(i) * 12, 0.4, TAU);
          else for (let n = 0; n <= 8; n += 1) c.lineTo(x + n * 5, y + (n % 2 ? 5 : -5));
          c.stroke();
        }
      });
      const path = wallPath(grid, tile, 2.4, 4, 1);
      // Wall fill: a smudge rubbed in with the finger, then hatching over it.
      withChalk(b, "rub", (c) => {
        c.fillStyle = withAlpha(fill, 0.5);
        c.fill(path);
      });
      withChalk(b, "line", (c) => {
        c.clip(path);
        c.strokeStyle = withAlpha(mix(fill, line, 0.3), 0.72);
        grid.forEach((row, y) => {
          for (let x = 0; x < row.length; x += 1) {
            if (row[x] !== "#") continue;
            const from = x;
            while (row[x + 1] === "#") x += 1;
            hatch(c, from * tile, y * tile - 1, (x - from + 1) * tile, tile + 2, 4.1, 1.5, y * 31 + from);
          }
        });
      });
      const decor = wallDecor(grid, tile, maze.texture);
      if (decor.length)
        withChalk(b, "line", (c) => {
          c.clip(wallPath(grid, tile, 4.6, 3));
          for (const part of decor) {
            c.fillStyle = withAlpha(mix(part.color, CHALK, 0.16), 0.9);
            c.strokeStyle = mix(part.color, CHALK, part.line ? 0.55 : 0.4);
            c.lineWidth = part.line ? 1.5 : 0.9;
            if (!part.line) c.fill(part.path);
            c.stroke(part.path);
          }
        });
      withChalk(b, "line", (c) => {
        c.strokeStyle = line;
        c.lineWidth = 2.7;
        c.stroke(path);
        // The hand goes over it a second time and never quite hits the first line.
        c.globalAlpha = 0.65;
        c.lineWidth = 1.3;
        c.translate(0.7, -0.6);
        c.stroke(wallPath(grid, tile, 2, 3, 1.9));
        c.translate(-0.7, 0.6);
        c.globalAlpha = 1;
        c.strokeStyle = CHALK;
        c.lineWidth = 3;
        c.beginPath();
        for (const p of gates(grid, tile)) {
          c.moveTo(p.x - tile / 2 + 2, p.y + 0.6);
          c.lineTo(p.x + tile / 2 - 2, p.y - 0.6);
        }
        c.stroke();
      }, 0.3);
      // Crumbs that fell off the stick.
      for (let i = 0; i < 90; i += 1) {
        b.fillStyle = withAlpha(CHALK, 0.1 + rnd(i + 4) * 0.22);
        b.fillRect(rnd(i + 500) * width, rnd(i + 700) * height, 0.7, 0.7);
      }
      g.drawImage(canvas, 0, 0, width, height);
    },
    figure: (g, _k, figure) => chalkFigure(g, figure, slate),
    label(ctx, text, x, y, size, color, align) {
      const font = `700 ${size}px ${HAND}`;
      lettering(ctx, "chalk", font, text, x, y, size, color, align, (g, letter) =>
        withChalk(g, "line", (c) => {
          c.font = font;
          c.textBaseline = "middle";
          c.textAlign = "center";
          c.fillStyle = color;
          c.fillText(letter, 0, 0);
        }, 0.2),
      );
    },
  };
}

function chalkFigure(g: Ctx, { kind, body, bodyLine, color, parts, pose }: Figure, slate: string) {
  const { r } = pose;
  const stick = mix(color, CHALK, 0.1);
  const big = kind === "gem" || kind === "shade";
  if (body && big) {
    // Rubbed in with a finger first, so the drawing stands clear of the board behind it.
    g.fillStyle = mix(slate, stick, pose.frightened ? 0.62 : 0.52);
    g.fill(body);
    withChalk(g, "line", (c) => {
      c.save();
      c.clip(body);
      c.strokeStyle = mix(color, CHALK, 0.14);
      hatch(c, -r * 1.3, -r * 1.3, r * 2.6, r * 2.9, r * 0.36, r * 0.19, kind === "gem" ? 3 : 8);
      for (const p of parts) {
        if (p.role !== "tone" && p.role !== "mark") continue;
        c.fillStyle = c.strokeStyle = mix(p.color, CHALK, 0.08);
        if (kind === "gem" && p === parts[0]) {
          // The table of the gem is hatched the other way in its own color.
          c.save();
          c.clip(p.path);
          c.globalAlpha = 0.5;
          c.fill(p.path);
          c.globalAlpha = 1;
          hatch(c, -r, -r, r * 2, r * 2, r * 0.3, r * 0.19, 5, -0.7);
          c.restore();
          continue;
        }
        c.lineWidth = Math.max(1.1, p.line ?? 0);
        if (p.line) c.stroke(p.path);
        else c.fill(p.path);
      }
      c.restore();
      c.strokeStyle = mix(color, CHALK, 0.55);
      c.lineWidth = r * 0.17;
      c.stroke(body);
      c.globalAlpha = 0.55;
      c.lineWidth = r * 0.08;
      c.translate(r * 0.06, -r * 0.05);
      c.stroke(body);
    }, 0.1);
  } else if (body) {
    withChalk(g, "line", (c) => {
      c.strokeStyle = c.fillStyle = mix(color, CHALK, 0.12);
      c.lineWidth = bodyLine ?? 0.9;
      if (!bodyLine) c.fill(body);
      c.stroke(body);
      for (const p of parts) {
        c.fillStyle = c.strokeStyle = mix(p.color, CHALK, 0.1);
        c.lineWidth = Math.max(0.8, p.line ?? 0);
        if (p.line) c.stroke(p.path);
        else c.fill(p.path);
        if (kind !== "prism") continue;
        c.strokeStyle = slate;
        c.lineWidth = 0.7;
        c.stroke(p.path);
      }
    }, 0.1);
  }
  if (kind !== "shade") return;
  for (const p of parts) {
    if (p.role === "pupil" && !pose.frightened) {
      // Pupils are wiped out with a fingertip.
      g.fillStyle = mix(slate, "#000000", 0.45);
      g.fill(p.path);
      continue;
    }
    if (p.role === "tone" || p.role === "mark") continue;
    g.fillStyle = g.strokeStyle = mix(slate, "#000000", 0.2);
    g.lineWidth = (p.line ?? 0) + 1.2;
    g.stroke(p.path);
    withChalk(g, "line", (c) => {
      c.fillStyle = c.strokeStyle = p.color;
      c.lineWidth = p.line ?? 0.5;
      if (!p.line) c.fill(p.path);
      c.stroke(p.path);
      if (p.role !== "eye") return;
      c.globalAlpha = 0.9;
      c.fill(p.path);
    });
  }
}
