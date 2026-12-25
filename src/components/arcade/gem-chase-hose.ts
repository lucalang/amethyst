import { mix } from "./engine";
import { ANGLE, FEAR, gemFigure, MOUTHS, rnd, shadeBody, shadeFigure, sparkFigure, sprite, scaleOf, stamp, TAU, VEC, wallDecor, wallPath, type Ctx, type Dir, type GemColors, type GemScene, type MazeColors, type Point, type ShadeKind, type WorldShade } from "./gem-chase-figures";
import { bloom, fillAt, mouthPath, worriedMouth } from "./gem-chase-worlds";

/**
 * Rubber Hose for Gem Chase: a hand-inked cartoon of the thirties. Whoever is equipped gets gloves, pie eyes and
 * bouncing legs; the paint underneath is the equipped gem, maze, shades and pickup effect.
 */

const INK = "#1d1512";
const GLOVE = "#fffaf0";

function pieEye(ctx: Ctx, x: number, y: number, rx: number, ry: number, look: Point) {
  ctx.fillStyle = GLOVE;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // The classic pupil with a slice cut out, turned towards where it looks.
  const a = Math.atan2(look.y, look.x) + Math.PI;
  ctx.fillStyle = INK;
  ctx.beginPath();
  const px = x + look.x * rx * 0.25;
  const py = y + look.y * ry * 0.25 + ry * 0.12;
  ctx.moveTo(px, py);
  ctx.ellipse(px, py, rx * 0.68, ry * 0.7, 0, a + 0.35, a + TAU - 0.35);
  ctx.closePath();
  ctx.fill();
}

function limb(ctx: Ctx, from: Point, bend: Point, to: Point, end: "glove" | "shoe", facing: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(bend.x, bend.y, to.x, to.y);
  ctx.stroke();
  ctx.fillStyle = end === "glove" ? GLOVE : "#8c3b22";
  ctx.beginPath();
  if (end === "glove") ctx.arc(to.x, to.y, 2.2, 0, TAU);
  else ctx.ellipse(to.x + facing * 1.2, to.y, 3.1, 1.9, 0, 0, TAU);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** A ghost in a bowler hat, bouncing in time with the music. */
function ghost(ctx: Ctx, s: WorldShade, kind: ShadeKind, beat: number) {
  const { r } = s;
  const look = s.dir ? VEC[s.dir] : { x: 0, y: 0 };
  const color = s.frightened ? (s.flashing ? "#fff6e4" : mix(FEAR, "#e8cfa0", 0.1)) : mix(s.color, "#e8cfa0", 0.12);
  ctx.save();
  ctx.translate(s.x, s.y + 1);
  if (s.eyesOnly) {
    for (const k of [-1, 1]) pieEye(ctx, k * 3.4, -r * 0.18, 2.9, 3.9, s.dir ? look : { x: 0, y: -1 });
    ctx.restore();
    return;
  }
  ctx.fillStyle = "rgba(78, 48, 26, 0.4)";
  ctx.beginPath();
  ctx.ellipse(1, r * 1.08, r * 0.95, 2.2, 0, 0, TAU);
  ctx.fill();
  ctx.translate(0, r);
  ctx.scale(1 + beat * 0.05, 1 - beat * 0.07);
  ctx.translate(0, -r);
  for (const k of [-1, 1]) limb(ctx, { x: k * r * 0.8, y: r * 0.1 }, { x: k * (r + 3.5), y: r * 0.3 }, { x: k * (r + 2.2), y: s.frightened ? -r * 0.5 + beat * k : -r * 0.15 + beat * k * 2.2 }, "glove", k);
  const wave = Math.round(beat);
  const body = shadeBody(r, kind, wave);
  const { parts } = shadeFigure(r, color, kind, null, wave, true, s.flashing);
  ctx.fillStyle = color;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = mix(color, "#2a1410", 0.45, 0.5);
  ctx.fillRect(r * 0.55, -r * 1.3, r, r * 3.4);
  ctx.lineCap = "round";
  // What the equipped shades are made of: ribs, folds, drips and trim.
  for (const part of parts) {
    if (part.role !== "mark" && (part.role !== "tone" || !kind)) continue;
    ctx.fillStyle = ctx.strokeStyle = part.color;
    ctx.lineWidth = part.line ?? 1;
    if (part.line) ctx.stroke(part.path);
    else ctx.fill(part.path);
  }
  ctx.strokeStyle = "rgba(255, 252, 240, 0.8)";
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-r * 0.7, r * 0.35);
  ctx.quadraticCurveTo(-r * 0.8, -r * 0.2, -r * 0.62, -r * 0.5);
  ctx.stroke();
  ctx.restore();
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke(body);
  for (const part of parts) {
    if (part.role !== "trim") continue;
    ctx.lineWidth = 1.4;
    ctx.stroke(part.path);
    ctx.fillStyle = part.color;
    ctx.fill(part.path);
  }
  for (const k of [-1, 1]) pieEye(ctx, k * 3.1 + look.x * 1.3, -r * 0.18 + look.y, 2.5, 3.6, s.frightened ? { x: k * 0.6, y: 0.8 } : look.x || look.y ? look : { x: 0, y: -1 });
  if (s.frightened) {
    ctx.save();
    ctx.translate(0, r * 0.24);
    worriedMouth(ctx, r, s.flashing ? "#c22a4a" : INK, 1.4);
    ctx.restore();
  } else {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(look.x * 1.3, r * 0.28, r * 0.34, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  // The hat jumps off a frightened head.
  ctx.translate(-look.x * 0.8, -r * 1.02 - (s.frightened ? 3.5 + beat * 1.5 : Math.max(0, beat) * 0.8));
  ctx.rotate(-0.1 + look.x * 0.08);
  ctx.fillStyle = "#2c211d";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0.4, r * 0.54, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = mix(s.color, "#ffffff", 0.1);
  ctx.fillRect(-r * 0.52, -1.7, r * 1.04, 1.7);
  ctx.fillStyle = "#2c211d";
  ctx.beginPath();
  ctx.ellipse(0, 0.6, r * 0.86, 1.5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** The body of the gem: flat paint with one shadow, the equipped gem's pattern and an ink line. */
function gemPaint(ctx: Ctx, r: number, dir: Dir, open: number, colors: GemColors, turn: number) {
  if (dir === "left") ctx.scale(-1, 1);
  else ctx.rotate(ANGLE[dir]);
  const mouth = Math.max(0.2, open * 1.1);
  const figure = gemFigure(r, "right", 0, colors, turn);
  mouthPath(ctx, r, mouth);
  ctx.fillStyle = mix(figure.parts[0].color, "#8a5a2a", 0.08);
  ctx.fill();
  ctx.save();
  mouthPath(ctx, r, mouth);
  ctx.clip();
  ctx.fillStyle = mix(figure.color, "#3a1a10", 0.2, 0.75);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.4, 0, TAU);
  ctx.arc(-r * 0.22, -r * 0.24, r * 1.02, 0, TAU, true);
  ctx.fill();
  for (const part of figure.parts) {
    if (part.role !== "mark") continue;
    ctx.fillStyle = ctx.strokeStyle = part.color;
    ctx.lineWidth = part.line ?? 1;
    ctx.lineCap = ctx.lineJoin = "round";
    if (part.line) ctx.stroke(part.path);
    else ctx.fill(part.path);
  }
  ctx.strokeStyle = mix(colors.light, "#ffffff", 0.4);
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, Math.PI * 1.02, Math.PI * 1.32);
  ctx.stroke();
  ctx.restore();
  mouthPath(ctx, r, mouth);
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export const rubberHose = (maze: MazeColors, kind: ShadeKind): GemScene => ({
  background: mix(maze.background, "#33241a", 0.55),
  foreground: mix(maze.foreground, "#fbe6bd", 0.6),
  muted: mix(maze.foreground, "#a88a62", 0.7),
  font: "'Cooper Black', 'Hoefler Text', Georgia, serif",
  paint(g, grid, tile) {
    const width = grid[0].length * tile;
    const height = grid.length * tile;
    // Boards painted in the maze's floor color, warmed by the old film stock.
    const board = mix("#e3cda4", maze.floor, 0.2);
    const outside = mix(maze.background, "#241a14", 0.55);
    g.fillStyle = board;
    g.fillRect(0, 0, width, height);
    // Painted stage boards, with uneven washes of colour.
    for (let i = 0; i < height / 12; i += 1) {
      g.fillStyle = mix(board, i % 2 ? "#fff3d6" : "#a88458", rnd(i * 3) * 0.24);
      g.fillRect(0, i * 12, width, 12);
      g.fillStyle = "rgba(104, 70, 40, 0.24)";
      g.fillRect(0, i * 12 + 11.2, width, 0.8);
      for (let k = 0; k < 4; k += 1) g.fillRect(rnd(i * 7 + k) * width, i * 12, 0.8, 12);
    }
    for (let i = 0; i < 40; i += 1) {
      const r = 26 + rnd(i) * 50;
      bloom(g, rnd(i + 90) * width, rnd(i + 170) * height, r, i % 2 ? "#a9824f" : "#fff6dc", 0.16);
    }
    // The dark wings beside the stage: out of bounds.
    grid.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c !== " ") return;
        g.fillStyle = outside;
        g.fillRect(x * tile - 0.5, y * tile - 0.5, tile + 1, tile + 1);
      }),
    );
    const color = mix(mix(maze.surface, maze.wall, 0.12), "#a08a72", 0.12);
    const trim = mix(maze.wall, "#fff0c8", 0.18);
    const path = wallPath(grid, tile, 2.6, 8);
    // Ink wash shadow, then the block: dark side, painted top, brush light, wobbly ink line.
    g.save();
    g.translate(3, 7);
    g.fillStyle = "rgba(78, 48, 26, 0.42)";
    g.fill(path);
    g.restore();
    for (let k = 4; k >= -2; k -= 1) fillAt(g, path, k, mix(color, "#14100e", 0.55));
    g.save();
    g.translate(0, 4);
    g.strokeStyle = INK;
    g.lineWidth = 2.2;
    g.stroke(path);
    g.restore();
    for (let k = 4; k >= -2; k -= 1) fillAt(g, path, k, mix(color, "#14100e", 0.5));
    g.save();
    g.translate(0, -3);
    g.fillStyle = color;
    g.fill(path);
    g.save();
    g.clip(path);
    for (let i = 0; i < 150; i += 1) {
      const light = rnd(i + 11) > 0.5;
      bloom(g, rnd(i * 3 + 1) * width, rnd(i * 5 + 2) * height, 10 + rnd(i) * 22, light ? mix(color, "#fff2cf", 0.6) : mix(color, "#101820", 0.5), 0.35);
    }
    // Dry brush strokes.
    g.strokeStyle = mix(color, "#fff2cf", 0.55, 0.35);
    g.lineWidth = 1;
    g.lineCap = "round";
    g.beginPath();
    for (let i = 0; i < 170; i += 1) {
      const x = rnd(i * 2 + 5) * width;
      const y = rnd(i * 9 + 4) * height;
      g.moveTo(x, y);
      g.lineTo(x + 5 + rnd(i) * 9, y - 1.5);
    }
    g.stroke();
    g.restore();
    // The equipped material, painted flat and inked by hand.
    for (const part of wallDecor(grid, tile, maze.texture)) {
      g.save();
      g.clip(wallPath(grid, tile, 6.4, 5));
      g.fillStyle = mix(part.color, "#a08a72", 0.08);
      g.strokeStyle = part.line ? mix(part.color, INK, 0.4) : INK;
      g.lineWidth = part.line ? part.line * 1.2 : 0.7;
      if (!part.line) g.fill(part.path);
      g.globalAlpha = part.line ? 0.9 : 0.6;
      g.stroke(part.path);
      g.restore();
    }
    const shine = wallPath(grid, tile, 5, 5.4);
    // A brushed border in the wall color, heavier on the side the lamp hits.
    g.save();
    g.clip(path);
    g.strokeStyle = trim;
    g.lineWidth = 2.3;
    g.stroke(shine);
    g.strokeStyle = mix(trim, "#fffbe8", 0.6);
    g.lineWidth = 0.9;
    g.translate(-0.7, -0.7);
    g.stroke(shine);
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = 2.6;
    g.stroke(path);
    // A second, slightly offset pass gives the line its hand-inked swell.
    g.translate(0.5, 0.6);
    g.lineWidth = 1.6;
    g.stroke(path);
    g.restore();
    const lamp = g.createRadialGradient(width / 2, height / 2, height * 0.3, width / 2, height / 2, height * 0.74);
    lamp.addColorStop(0, "rgba(40, 20, 6, 0)");
    lamp.addColorStop(1, "rgba(40, 20, 6, 0.36)");
    g.fillStyle = lamp;
    g.fillRect(0, 0, width, height);
  },
  glimmer(ctx, x, y, now, animate) {
    const hop = animate ? Math.round(Math.max(0, Math.sin(now / 240 + (x + y) * 0.05)) * 3) : 0;
    stamp(ctx, sprite(`hose|glimmer|${maze.glimmer}|${hop}`, 6, scaleOf(ctx), (g) => {
      g.fillStyle = "rgba(78, 48, 26, 0.35)";
      g.beginPath();
      g.ellipse(0.6, 3, 3, 1.4, 0, 0, TAU);
      g.fill();
      g.translate(0, hop * -0.4);
      g.fillStyle = mix(maze.glimmer, "#d89a2a", 0.15);
      g.strokeStyle = INK;
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(0, 0, 3, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = GLOVE;
      g.beginPath();
      g.arc(-1, -1, 0.9, 0, TAU);
      g.fill();
    }), x, y);
  },
  prism(ctx, x, y, now, animate) {
    // A dancing star with a face.
    const beat = animate ? Math.sin(now / 170) : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(beat * 0.16);
    ctx.scale(1 + beat * 0.05, 1 - beat * 0.05);
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const d = i % 2 ? 5.4 : 10.4;
      ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.fillStyle = mix(maze.glimmer, "#d89a2a", 0.15);
    ctx.fill();
    ctx.strokeStyle = maze.wall;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    for (const k of [-1, 1]) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(k * 1.8, -0.8, 0.9, 1.7, 0, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 1.2, 2.3, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.restore();
  },
  gem(ctx, gem, now, animate) {
    const { r, colors } = gem;
    const step = animate && gem.moving ? now / 75 : 0.6;
    const face = gem.dir === "left" ? -1 : 1;
    const bounce = animate && gem.moving ? Math.abs(Math.sin(step)) * 1.4 : 0;
    ctx.save();
    ctx.translate(gem.x, gem.y - 2 - bounce);
    ctx.fillStyle = "rgba(78, 48, 26, 0.4)";
    ctx.beginPath();
    ctx.ellipse(1, r + 3.5 + bounce, r * 0.9, 2.2, 0, 0, TAU);
    ctx.fill();
    for (const k of [0, Math.PI]) {
      const swing = Math.sin(step + k);
      limb(ctx, { x: swing * 1.5, y: r * 0.7 }, { x: swing * 4, y: r }, { x: swing * 5, y: r + 3.5 - Math.max(0, Math.cos(step + k)) * 2.4 }, "shoe", face);
    }
    // One arm behind, one in front, swinging against the legs.
    const arm = Math.sin(step);
    limb(ctx, { x: -face * r * 0.7, y: r * 0.2 }, { x: -face * (r + 3), y: r * 0.7 }, { x: -face * (r + 2.5), y: r * 0.1 - arm * 3.4 }, "glove", face);
    let mouth = 0;
    MOUTHS.forEach((m, i) => Math.abs(m - gem.open) < Math.abs(MOUTHS[mouth] - gem.open) && (mouth = i));
    const turn = !animate ? 0 : colors.shimmer ? 1 + (Math.floor(now / 360) % 12) : Math.floor(now / (colors.pattern === "galaxy" ? 520 : 200)) % 8;
    const skin = `${colors.mid}${colors.edge}${colors.pattern ?? ""}|${colors.pattern || colors.shimmer ? turn : 0}`;
    stamp(ctx, sprite(`hose|gem|${r}|${gem.dir}|${mouth}|${skin}`, r + 2, scaleOf(ctx), (g) => gemPaint(g, r, gem.dir, MOUTHS[mouth], colors, turn)), 0, 0);
    const v = VEC[gem.dir];
    // The eye always sits above the mouth, whichever way he runs.
    const eye = v.x ? { x: v.x * r * 0.18, y: -r * 0.52 } : { x: r * 0.5, y: v.y * r * 0.12 };
    pieEye(ctx, eye.x, eye.y, 2.5, 3.5, v);
    limb(ctx, { x: face * r * 0.1, y: r * 0.45 }, { x: face * r * 0.4, y: r * 1.1 }, { x: face * r * 0.75, y: r * 0.75 + arm * 3 }, "glove", face);
    ctx.restore();
  },
  shade(ctx, s, now, animate) {
    // One bounce is a loop of twelve drawings, as on a real cel stand.
    const cel = animate && !s.eyesOnly ? Math.floor(((now / 120 + s.id * 0.8) / TAU) * 12) % 12 : 0;
    const pose = `${kind}|${s.color}|${s.dir}|${s.frightened}|${s.flashing}|${s.eyesOnly}|${cel}`;
    stamp(ctx, sprite(`hose|shade|${pose}`, 23, scaleOf(ctx), (g) => ghost(g, { ...s, x: 0, y: 0 }, kind, Math.sin((cel / 12) * TAU))), s.x, s.y);
  },
  over(ctx, { grid, tile }, now, animate) {
    // Old film: dust and a rare scratch. Kept light so the maze stays clear.
    const width = grid[0].length * tile;
    const height = grid.length * tile;
    const frame = animate ? Math.floor(now / 83) : 3;
    ctx.save();
    for (let i = 0; i < 26; i += 1) {
      ctx.fillStyle = i % 3 ? "rgba(255, 250, 232, 0.35)" : "rgba(30, 16, 8, 0.4)";
      const s = 0.6 + rnd(frame + i * 3.3) * 1;
      ctx.fillRect(rnd(frame * 1.3 + i) * width, rnd(frame * 2.1 + i * 7) * height, s, s);
    }
    if (rnd(Math.floor(frame / 5)) > 0.8) {
      ctx.fillStyle = "rgba(255, 250, 232, 0.16)";
      ctx.fillRect(rnd(Math.floor(frame / 5) + 2) * width, 0, 0.8, height);
    }
    ctx.restore();
  },
  spark(ctx, shape, x, y, size, color, t, spin) {
    // Flat paint with an ink line, like everything else on the cel.
    const k = scaleOf(ctx);
    const pic = sprite(`hose|spark|${shape}|${color}`, 8, k, (g) => {
      const { body, bodyLine, parts } = sparkFigure(shape, shape === "square" ? 3.4 : 4.2, color);
      if (!body) return;
      g.strokeStyle = INK;
      g.lineWidth = (bodyLine ?? 0) + 2;
      g.stroke(body);
      g.fillStyle = g.strokeStyle = mix(color, "#d8b070", 0.08);
      g.lineWidth = bodyLine ?? 1;
      if (bodyLine) g.stroke(body);
      else g.fill(body);
      for (const p of parts) {
        g.fillStyle = g.strokeStyle = p.color;
        g.lineWidth = p.line ?? 1;
        if (p.line) g.stroke(p.path);
        else g.fill(p.path);
      }
    });
    const half = (pic.half / k) * Math.min(1.15, 0.55 + size * 0.16);
    ctx.save();
    ctx.globalAlpha *= Math.min(1, (1 - t) * 1.8);
    ctx.translate(x, y);
    if (shape !== "heart" && shape !== "note" && shape !== "coin") ctx.rotate(spin + t * 3);
    else if (shape === "coin") ctx.scale(Math.max(0.15, Math.abs(Math.cos(t * 14 + spin))), 1);
    ctx.drawImage(pic.canvas, -half, -half, half * 2, half * 2);
    ctx.restore();
  },
});
