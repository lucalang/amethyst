import { mix, withAlpha } from "./engine";
import { gates, rnd, TAU, wall, wallDecor, wallLoops, type Ctx, type Figure, type MazeColors, type Part, type Point, type Technique } from "./gem-chase-figures";

/**
 * Art Deco for Gem Chase: enamel and black lacquer between inlaid gold lines, with fans, sunbursts and stepped corners.
 * The equipped maze colors the enamel and tints the gold.
 */

const GOLD = "#e0b45c";

/** Wall outline pulled in by `inset`, its outer corners cut in one square step. */
function steppedPath(grid: string[][], tile: number, inset: number, step: number) {
  const path = new Path2D();
  for (const loop of wallLoops(grid)) {
    const n = loop.length;
    const points: Point[] = [];
    loop.forEach((p, i) => {
      const a = loop[(i + n - 1) % n];
      const b = loop[(i + 1) % n];
      const u = { x: Math.sign(p.x - a.x), y: Math.sign(p.y - a.y) };
      const v = { x: Math.sign(b.x - p.x), y: Math.sign(b.y - p.y) };
      const c = { x: p.x * tile + inset * (-u.y - v.y), y: p.y * tile + inset * (u.x + v.x) };
      const convex = u.x * v.y - u.y * v.x > 0;
      if (!convex || !step) return points.push(c);
      points.push({ x: c.x - u.x * step, y: c.y - u.y * step }, { x: c.x - u.x * step + v.x * step, y: c.y - u.y * step + v.y * step }, { x: c.x + v.x * step, y: c.y + v.y * step });
    });
    points.forEach((p, i) => path[i ? "lineTo" : "moveTo"](p.x, p.y));
    path.closePath();
  }
  return path;
}

/** A fan opening from its base point: rays and two rims. */
function fan(g: Ctx, x: number, y: number, r: number, from: number, to: number, rays: number, inner = 0.24) {
  g.beginPath();
  for (let i = 0; i <= rays; i += 1) {
    const a = from + ((to - from) * i) / rays;
    g.moveTo(x + Math.cos(a) * r * inner, y + Math.sin(a) * r * inner);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  for (const s of [1, inner]) {
    g.moveTo(x + Math.cos(from) * r * s, y + Math.sin(from) * r * s);
    g.arc(x, y, r * s, from, to);
  }
  g.stroke();
}

/** Metal: light where it turns to the lamp at the top left. */
function goldLeaf(g: Ctx, x: number, y: number, w: number, h: number, gold: string) {
  const shine = g.createLinearGradient(x, y, x + w, y + h);
  for (const [at, white, black] of [[0, 0.55, 0], [0.3, 0.1, 0], [0.5, 0.45, 0], [0.75, 0, 0.18], [1, 0.25, 0]] as const) shine.addColorStop(at, white ? mix(gold, "#fff6d8", white) : mix(gold, "#3a1f08", black));
  return shine;
}

export function deco(maze: MazeColors): Technique {
  const gold = mix(GOLD, maze.wall, 0.36);
  const lacquer = mix(maze.background, "#050407", 0.45);
  const enamel = mix(maze.surface, "#000000", 0.12);
  return {
    id: "deco",
    background: mix(lacquer, "#000000", 0.35),
    foreground: mix(maze.foreground, GOLD, 0.18),
    muted: gold,
    font: "'Futura', 'Futura PT', 'Josefin Sans', 'Century Gothic', 'Avenir Next', sans-serif",
    paint(g, grid, tile) {
      const [width, height] = [grid[0].length * tile, grid.length * tile];
      const floor = g.createLinearGradient(0, 0, width * 0.4, height);
      floor.addColorStop(0, mix(lacquer, maze.floor, 0.1));
      floor.addColorStop(0.5, lacquer);
      floor.addColorStop(1, mix(lacquer, maze.floor, 0.07));
      g.fillStyle = floor;
      g.fillRect(0, 0, width, height);
      // Overlapping scallops inlaid in the floor, faint enough to stay behind the glimmers.
      g.strokeStyle = withAlpha(mix(gold, maze.floor, 0.4), 0.13);
      g.lineWidth = 0.7;
      g.beginPath();
      for (let y = 0; y <= grid.length * 2; y += 1)
        for (let x = 0; x <= grid[0].length; x += 1) {
          const [cx, cy] = [(x + (y % 2 ? 0.5 : 0)) * tile, (y * tile) / 2];
          for (const r of [tile / 2, tile / 3, tile / 6]) {
            g.moveTo(cx - r, cy);
            g.arc(cx, cy, r, Math.PI, TAU);
          }
        }
      g.stroke();
      const outer = steppedPath(grid, tile, 2, 3.4);
      const k = g.getTransform().a;
      g.save();
      g.shadowColor = "rgba(0, 0, 0, 0.8)";
      g.shadowBlur = 6 * k;
      g.shadowOffsetY = 3 * k;
      g.shadowOffsetX = 1.5 * k;
      const body = g.createLinearGradient(0, 0, 0, height);
      for (let i = 0; i <= 6; i += 1) body.addColorStop(i / 6, i % 2 ? mix(enamel, "#000000", 0.2) : mix(enamel, maze.wall, 0.1));
      g.fillStyle = body;
      g.fill(outer);
      g.restore();
      g.save();
      g.clip(outer);
      // Lacquer throws back the light of the room in slanted bands.
      for (let i = -4; i < 14; i += 1) {
        const x = i * 62;
        const band = g.createLinearGradient(x, 0, x + 34, 12);
        band.addColorStop(0, "rgba(255, 255, 255, 0)");
        band.addColorStop(0.5, `rgba(255, 255, 255, ${0.04 + rnd(i + 9) * 0.06})`);
        band.addColorStop(1, "rgba(255, 255, 255, 0)");
        g.fillStyle = band;
        g.beginPath();
        g.moveTo(x + 160, 0);
        g.lineTo(x + 194, 0);
        g.lineTo(x + 34 - 100, height);
        g.lineTo(x - 100, height);
        g.fill();
      }
      const metal = goldLeaf(g, 0, 0, width * 0.7, height * 0.7, gold);
      g.lineCap = "butt";
      g.lineJoin = "miter";
      const decor = wallDecor(grid, tile, maze.texture);
      if (decor.length) {
        g.save();
        g.clip(steppedPath(grid, tile, 5.8, 1.6));
        for (const part of decor) {
          g.fillStyle = mix(part.color, enamel, 0.12);
          g.strokeStyle = part.line ? withAlpha(mix(part.color, "#1c0d02", 0.3), 0.9) : withAlpha(mix(gold, "#fff2c8", 0.3), 0.75);
          g.lineWidth = part.line ?? 0.6;
          if (!part.line) g.fill(part.path);
          g.stroke(part.path);
        }
        g.restore();
      }
      ornaments(g, grid, tile, metal, decor.length > 0);
      g.restore();
      // The gold line the player steers by, with a hairline inside it.
      g.strokeStyle = "rgba(0, 0, 0, 0.55)";
      g.lineWidth = 3;
      g.stroke(outer);
      g.strokeStyle = metal;
      g.lineWidth = 2;
      g.stroke(outer);
      g.globalAlpha = 0.75;
      g.lineWidth = 0.75;
      g.stroke(steppedPath(grid, tile, 5, 2.4));
      g.globalAlpha = 1;
      g.strokeStyle = metal;
      for (const p of gates(grid, tile)) {
        g.lineWidth = 1.2;
        g.beginPath();
        for (const dy of [-2.6, 0, 2.6]) {
          g.moveTo(p.x - tile / 2, p.y + dy);
          g.lineTo(p.x + tile / 2, p.y + dy);
        }
        g.stroke();
      }
    },
    figure: (g, _k, figure) => decoFigure(g, figure, gold),
  };
}

/** Sunbursts on wide blocks, a fan at every wall end, and lozenges along straight runs that carry nothing else (`busy`). */
function ornaments(g: Ctx, grid: string[][], tile: number, metal: CanvasGradient, busy: boolean) {
  g.strokeStyle = g.fillStyle = metal;
  g.lineWidth = 0.8;
  const taken = new Set<string>();
  grid.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c !== "#" || taken.has(`${x},${y}`)) return;
      if (wall(grid, x + 1, y) && wall(grid, x, y + 1) && wall(grid, x + 1, y + 1)) {
        for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) taken.add(`${x + i},${y + j}`);
        const [cx, cy] = [(x + 1) * tile, (y + 1) * tile];
        fan(g, cx, cy, tile * 0.62, 0, TAU, 20, 0.3);
        g.beginPath();
        g.arc(cx, cy, tile * 0.12, 0, TAU);
        g.fill();
      }
    }),
  );
  grid.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c !== "#" || taken.has(`${x},${y}`)) return;
      const [cx, cy] = [(x + 0.5) * tile, (y + 0.5) * tile];
      const [l, r, u, d] = [wall(grid, x - 1, y), wall(grid, x + 1, y), wall(grid, x, y - 1), wall(grid, x, y + 1)];
      const ends = [l, r, u, d].filter(Boolean).length;
      if (ends === 1) {
        // The fan opens towards the wall it closes.
        const a = l ? Math.PI : r ? 0 : u ? -Math.PI / 2 : Math.PI / 2;
        fan(g, cx - Math.cos(a) * 5, cy - Math.sin(a) * 5, tile * 0.62, a - 0.72, a + 0.72, 6);
      } else if (busy) return;
      else if (ends === 2 && l === r) {
        const flat = l;
        g.beginPath();
        for (const s of [-1, 1]) {
          const [ox, oy] = flat ? [s * tile * 0.25, 0] : [0, s * tile * 0.25];
          g.moveTo(cx + ox - (flat ? 4.6 : 1.7), cy + oy);
          g.lineTo(cx + ox, cy + oy - (flat ? 1.7 : 4.6));
          g.lineTo(cx + ox + (flat ? 4.6 : 1.7), cy + oy);
          g.lineTo(cx + ox, cy + oy + (flat ? 1.7 : 4.6));
          g.closePath();
        }
        g.globalAlpha = 0.85;
        g.fill();
        g.globalAlpha = 1;
      } else fan(g, cx, cy, tile * 0.27, 0, TAU, 8, 0.45);
    }),
  );
}

function decoFigure(g: Ctx, { kind, body, bodyLine, color, parts, pose }: Figure, gold: string) {
  const { r } = pose;
  const metal = goldLeaf(g, -r, -r, r * 2, r * 2, mix(gold, GOLD, 0.8));
  const outline = (p: Path2D, width: number) => {
    g.lineJoin = "miter";
    g.strokeStyle = "rgba(4, 2, 6, 0.85)";
    g.lineWidth = width + 1.6;
    g.stroke(p);
    g.strokeStyle = metal;
    g.lineWidth = width;
    g.stroke(p);
  };
  if (body && bodyLine) {
    g.strokeStyle = "rgba(4, 2, 6, 0.7)";
    g.lineWidth = bodyLine + 1;
    g.stroke(body);
    g.strokeStyle = color;
    g.lineWidth = bodyLine;
    g.stroke(body);
  } else if (body && (kind === "gem" || kind === "shade")) {
    outline(body, 1.5);
    g.save();
    g.clip(body);
    if (kind === "gem") gemEnamel(g, parts, color, r, metal, pose.colors?.pattern ?? "");
    else shadeEnamel(g, parts, color, r, metal, pose.frightened);
    g.restore();
    g.strokeStyle = metal;
    g.lineWidth = 1.3;
    g.stroke(body);
  } else if (body) {
    outline(body, kind === "prism" ? 1.2 : 0.5);
    g.fillStyle = color;
    g.fill(body);
  }
  for (const p of parts) {
    if (kind === "gem" || (kind === "shade" && (p.role === "tone" || p.role === "mark"))) continue;
    g.fillStyle = g.strokeStyle = p.color;
    if (p.role === "trim") {
      outline(p.path, 0.5);
      g.fillStyle = p.color;
      g.fill(p.path);
    } else if (p.role === "eye") {
      // Heavy lids: a poster face of the twenties.
      outline(p.path, 0.5);
      g.fillStyle = "#fffaf0";
      g.fill(p.path);
      g.save();
      g.clip(p.path);
      g.fillStyle = mix(color, "#10060c", 0.55);
      g.fillRect(-r, -r * 0.6, r * 2, r * 0.17);
      g.restore();
    } else if (p.line) {
      g.lineJoin = "miter";
      g.lineWidth = p.line;
      g.stroke(p.path);
    } else {
      g.fill(p.path);
      if (kind === "prism") {
        g.strokeStyle = metal;
        g.lineWidth = 0.7;
        g.stroke(p.path);
      }
    }
  }
}

/** The gem as a deco brooch: a ring of enamel rays around a stepped eight-sided table. */
function gemEnamel(g: Ctx, parts: Part[], edge: string, r: number, metal: CanvasGradient, pattern: string) {
  const [table] = parts;
  g.fillStyle = edge;
  g.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
  const rays = 16;
  for (let i = 0; i < rays; i += 1) {
    const a = (i / rays) * TAU;
    const facing = (Math.cos(a + 0.17 - Math.PI * 1.25) + 1) / 2;
    g.fillStyle = i % 2 ? mix(table.color, "#ffffff", facing * (pattern ? 0.12 : 0.42)) : mix(edge, table.color, 0.25 + facing * 0.4);
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, r * 1.1, a, a + TAU / rays);
    g.fill();
  }
  for (const [size, tone] of [[0.68, mix(table.color, edge, 0.35)], [0.54, table.color], [0.32, mix(table.color, "#ffffff", pattern ? 0.1 : 0.3)]] as const) {
    g.beginPath();
    for (let i = 0; i < 8; i += 1) g.lineTo(Math.cos((i + 0.5) * (TAU / 8)) * r * size, Math.sin((i + 0.5) * (TAU / 8)) * r * size);
    g.closePath();
    g.fillStyle = tone;
    g.fill();
    if (size < 0.6) continue;
    g.strokeStyle = metal;
    g.lineWidth = 0.7;
    g.stroke();
  }
  for (const p of parts.slice(1)) {
    g.fillStyle = g.strokeStyle = p.color;
    g.lineJoin = "miter";
    g.lineWidth = p.line ?? 1;
    if (p.role === "tone") g.globalAlpha = 0.85;
    if (p.line) g.stroke(p.path);
    else g.fill(p.path);
    g.globalAlpha = 1;
  }
}

/** A shade as a fluted column: enamel flutes rising to a fan above the brow. */
function shadeEnamel(g: Ctx, parts: Part[], color: string, r: number, metal: CanvasGradient, frightened: boolean) {
  g.fillStyle = color;
  g.fillRect(-r * 1.4, -r * 1.4, r * 2.8, r * 3);
  const flutes = 8;
  for (let i = 0; i < flutes; i += 1) {
    const x = -r * 1.12 + (i * r * 2.24) / flutes;
    const w = (r * 2.24) / flutes;
    const side = 1 - Math.abs((i + 0.5) / flutes - 0.4) * 1.7;
    const tone = g.createLinearGradient(x, 0, x + w, 0);
    tone.addColorStop(0, mix(color, "#ffffff", Math.max(0, side) * 0.45));
    tone.addColorStop(0.6, color);
    tone.addColorStop(1, mix(color, "#12040e", 0.5 - Math.max(0, side) * 0.2));
    g.fillStyle = tone;
    g.fillRect(x, -r * 0.2, w + 0.1, r * 2);
  }
  g.strokeStyle = frightened ? "rgba(255, 255, 255, 0.55)" : metal;
  g.lineWidth = 0.6;
  // The crown: a fan that spreads from between the eyes.
  g.fillStyle = mix(color, "#12040e", 0.42);
  g.beginPath();
  g.moveTo(-r * 1.2, -r * 0.5);
  g.lineTo(-r * 1.2, -r * 1.4);
  g.lineTo(r * 1.2, -r * 1.4);
  g.lineTo(r * 1.2, -r * 0.5);
  g.quadraticCurveTo(0, -r * 0.86, -r * 1.2, -r * 0.5);
  g.fill();
  fan(g, 0, -r * 0.1, r * 1.3, Math.PI * 1.12, Math.PI * 1.88, 8, 0.52);
  for (const p of parts) {
    if (p.role !== "tone" && p.role !== "mark") continue;
    // The plain shade's light cap is what the fan already shows.
    if (parts[0] === p && parts.length < 6 && p.role === "tone") continue;
    g.fillStyle = g.strokeStyle = p.color;
    g.lineWidth = p.line ?? 1;
    if (p.line) g.stroke(p.path);
    else {
      g.globalAlpha = p.role === "tone" ? 0.8 : 1;
      g.fill(p.path);
      g.globalAlpha = 1;
    }
  }
}
