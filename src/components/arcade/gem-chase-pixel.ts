import { mix, toRgb } from "./engine";
import { depthOf } from "./gem-chase-clay";
import { ANGLE, gates, lettering, MOUTHS, PRISM_STEPS, rnd, sheet, TAU, VEC, wall, type Ctx, type Figure, type MazeColors, type Pose, type SparkShape, type Technique } from "./gem-chase-figures";

/**
 * Pixel art for Gem Chase on one shared grid: 16 dots to a tile. Pieces are built from a few flat tones per color, with
 * a dark outline, light from the top left and clean clusters, never from a smooth picture made coarse.
 */

/** World units per dot. */
const DOT = 1.5;

type Rgb = [number, number, number];
type Plot = (x: number, y: number, color: string) => void;

/** Draws dots on a small picture and enlarges it with hard edges. */
function dotted(g: Ctx, size: number, draw: (plot: Plot) => void) {
  const { canvas, g: s } = sheet(size, size);
  draw((x, y, color) => {
    s.fillStyle = color;
    s.fillRect(x, y, 1, 1);
  });
  g.imageSmoothingEnabled = false;
  g.drawImage(canvas, (-size / 2) * DOT, (-size / 2) * DOT, size * DOT, size * DOT);
}

/** Five tones of one color; shadows lean to violet and lights to yellow. */
const ramp = (color: string) => ({
  line: mix(mix(color, "#1a0b33", 0.72), "#000000", 0.15),
  dark: mix(color, "#2b1158", 0.42),
  base: color,
  light: mix(color, "#fff3c4", 0.42),
  shine: mix(color, "#ffffff", 0.84),
});

/** Half widths of each row, top to bottom, for the four kinds of shade (14 dots wide). */
const BODIES = {
  "": [3, 5, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7],
  slime: [3, 4, 5, 6, 6, 7, 7, 7, 7, 7, 7],
  lantern: [3, 3, 5, 6, 7, 7, 7, 7, 7, 6, 5, 3, 3],
  sheet: [3, 5, 5, 6, 6, 6, 6, 6, 7, 7, 7, 7],
} as const;
const HEMS = {
  "": [["##.###..###.##", "#...##..##...#"], [".####.##.####.", "..##..##..##.."]],
  slime: [["##.###.###.###", "##..##..##..##", ".#..#...##..#.", "....#...#....."], ["##.###.###.###", ".#..##..##..##", ".#..##...#..#.", ".....#...#...."]],
  lantern: [["......##......", "......##......"], [".......#......", "......##......"]],
  sheet: [["##############", "###..####..###"], ["##############", ".####....####."]],
} as const;

function shadePixels(plot: Plot, color: string, pose: Pose, eyesOnly: boolean) {
  const c = ramp(color);
  const kind = pose.shade;
  const top = 4;
  const rows: string[] = [...BODIES[kind].map((n) => ".".repeat(7 - n) + "#".repeat(n * 2) + ".".repeat(7 - n)), ...HEMS[kind][pose.step]];
  const on = (x: number, y: number) => rows[y]?.[x] === "#";
  if (!eyesOnly) {
    rows.forEach((row, y) => {
      for (let x = 0; x < 14; x += 1) {
        if (!on(x, y)) continue;
        const rim = !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1);
        let tone = rim ? c.line : c.base;
        if (!rim) {
          if (!on(x - 2, y) || !on(x, y - 2)) tone = x < 9 ? c.light : c.base;
          if (!on(x + 2, y) || (!on(x + 3, y) && y > 3)) tone = c.dark;
          if (y === 2 && (x === 4 || x === 5)) tone = c.shine;
          if (y === 3 && x === 3) tone = c.shine;
          if (kind === "lantern") {
            if (y < 2 || y > 10) tone = y > 12 ? "#ffd84a" : "#6b3216";
            else if (x === 3 || x === 10) tone = c.dark;
            else if (x > 3 && x < 10 && y > 6) tone = x === 6 || x === 7 ? c.dark : mix(color, "#fff2b0", 0.55);
          } else if (kind === "sheet") {
            if ((x === 3 || x === 10) && y > 7) tone = c.dark;
            if (y === 12) tone = x % 2 ? "#ffffff" : c.light;
          } else if (kind === "slime" && ((x === 4 && y === 8) || (x === 9 && y === 9) || (x === 8 && y === 9))) tone = c.dark;
        } else if (kind === "lantern" && (y < 2 || y > 10)) tone = y > 12 ? "#c98a1c" : "#33150a";
        plot(x + 4, y + top, tone);
      }
    });
  }
  const look = pose.dir ? VEC[pose.dir] : { x: 0, y: 0 };
  const row = top + 4;
  if (pose.frightened) {
    const ink = pose.flashing ? "#e0346a" : "#f6f0ff";
    for (const x of [8, 12]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) plot(x + dx, row + dy, ink);
    for (let x = 0; x < 8; x += 1) plot(x + 7, row + 5 - (x % 2), ink);
    return;
  }
  for (const x of [6, 12]) {
    for (let dy = 0; dy < 4; dy += 1) for (let dx = 0; dx < 4; dx += 1) if (!((dy === 0 || dy === 3) && (dx === 0 || dx === 3))) plot(x + dx, row + dy, "#ffffff");
    const [px, py] = [x + 1 + look.x, row + 1 + look.y];
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) plot(px + dx, py + dy, "#1c2a9c");
  }
}

function gemPixels(plot: Plot, pose: Pose) {
  const colors = pose.colors!;
  const size = Math.max(9, Math.round((pose.r * 2) / DOT));
  const start = Math.round((22 - size) / 2);
  const mid = size / 2;
  const angle = ANGLE[pose.dir ?? "right"];
  const gap = MOUTHS[pose.mouth];
  const [c, e] = [ramp(colors.mid), ramp(colors.edge)];
  // A dark stone gets its outline from its own glow, or it would sink into a dark floor.
  if (colors.pattern === "molten" || colors.pattern === "galaxy") e.line = mix(colors.edge, colors.glow, 0.42);
  const inside = (x: number, y: number) => {
    const [dx, dy] = [x + 0.5 - mid, y + 0.5 - mid];
    if (Math.hypot(dx, dy) > mid - 0.05) return false;
    const u = dx * Math.cos(angle) + dy * Math.sin(angle);
    const v = -dx * Math.sin(angle) + dy * Math.cos(angle);
    return !(u > 0.4 && Math.abs(v) < (u + 0.8) * Math.tan(gap));
  };
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      if (!inside(x, y)) continue;
      const [dx, dy] = [x + 0.5 - mid, y + 0.5 - mid];
      const rim = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      const d = Math.max(Math.abs(dx), Math.abs(dy), (Math.abs(dx) + Math.abs(dy)) * 0.74) / mid;
      const lit = -(dx + dy * 1.2);
      // Cut stone: a dark outline, a ring of facets that turn from light to dark, and a flat table.
      let tone = rim ? e.line : d > 0.62 ? (lit > mid * 0.75 ? c.light : lit > -mid * 0.35 ? colors.edge : e.dark) : colors.mid;
      if (!rim && d <= 0.62 && lit < -mid * 0.45) tone = mix(colors.mid, colors.edge, 0.4);
      if (!rim && !colors.pattern && ((x === Math.floor(mid) - 3 && y > mid - 4 && y < mid - 1) || (y === Math.floor(mid) - 3 && x > mid - 4 && x < mid))) tone = colors.light;
      if (!rim && colors.pattern) {
        const u = dx * Math.cos(angle) + dy * Math.sin(angle);
        const v = -dx * Math.sin(angle) + dy * Math.cos(angle);
        if (colors.pattern === "molten") {
          const heat = [0, 0.5, 1, 0.5][pose.step % 4];
          const near = Math.min(Math.abs(v + u * 0.55 + 0.4) + (u > 1 ? 2 : 0), Math.abs(u + 1.4 - v * 0.25) + (v < -0.5 ? 2 : 0), Math.abs(u - v * 0.5 - 0.4) + (v > -1 ? 2 : 0));
          if (near < 0.55) tone = mix("#ffb02e", "#fff0a0", heat);
          else if (near < 1.15) tone = mix("#c2340c", "#ff6a1e", heat);
        } else if (colors.pattern === "galaxy") {
          const spin = (pose.step / 8) * Math.PI;
          const far = Math.hypot(dx, dy) / mid;
          const turn = Math.cos((Math.atan2(dy, dx) - spin - far * 3.4) * 2);
          if (far < 0.16) tone = "#ffe6ff";
          else if (turn > 0.62) tone = "#d58cf2";
          if (rnd(Math.floor(Math.cos(-spin) * dx - Math.sin(-spin) * dy) * 7 + Math.floor(Math.sin(-spin) * dx + Math.cos(-spin) * dy) * 31) > 0.88) tone = "#ffffff";
        } else if ((x * 3 + y * 5 + pose.step * 2) % 8 === 0) tone = "#ffffff";
        else if ((x * 5 + y * 3) % 7 === 0) tone = c.light;
      }
      plot(x + start, y + start, tone);
    }
}

/** Pickup sparks as small icons; `o` is the color, `w` a light and `d` a dark dot. */
const ICONS: Record<SparkShape, string[]> = {
  square: ["oo", "oo"],
  star: ["..o..", ".owo.", "owwwo", ".owo.", "..o.."],
  ring: [".oo.", "ow.o", "o..o", ".oo."],
  petal: ["..oo", "owoo", "ooo.", "oo.."],
  heart: ["oo.oo", "owooo", "ooooo", ".ooo.", "..o.."],
  flake: ["o.o.o", ".ooo.", "oowoo", ".ooo.", "o.o.o"],
  confetti: ["oow", "ooo"],
  coin: [".ooo.", "owodo", "owodo", "owodo", ".ooo."],
  note: ["..oo.", "..o.o", "..o..", "ooo..", "oo..."],
  leaf: ["..ooo", ".owdo", "owdoo", "odoo.", "doo.."],
};

export function pixel(maze: MazeColors): Technique {
  const w = ramp(maze.wall);
  const body = mix(maze.surface, maze.wall, 0.06);
  const s = ramp(body);
  const floor = maze.background;
  return {
    id: "pixel",
    background: maze.background,
    foreground: maze.foreground,
    muted: mix(maze.foreground, maze.background, 0.35),
    font: "'Courier New', monospace",
    grid: DOT,
    hems: 2,
    paint(g, grid, tile) {
      const n = Math.round(tile / DOT);
      const [cols, rows] = [grid[0].length, grid.length];
      const [width, height] = [cols * n, rows * n];
      const { canvas, g: p } = sheet(width, height, true);
      const solid = (x: number, y: number) => {
        const [tx, ty] = [Math.floor(x / n), Math.floor(y / n)];
        if (x < 0 || y < 0 || !wall(grid, tx, ty)) return false;
        const [u, v] = [x - tx * n, y - ty * n];
        const [l, r, t, b] = [wall(grid, tx - 1, ty), wall(grid, tx + 1, ty), wall(grid, tx, ty - 1), wall(grid, tx, ty + 1)];
        // One dot of floor shows around each block, and corners step off.
        if ((!l && u < 1) || (!r && u > n - 2) || (!t && v < 1) || (!b && v > n - 2)) return false;
        const cut = (a: boolean, c: boolean, du: number, dv: number) => !a && !c && du + dv < 5;
        return !(cut(l, t, u, v) || cut(r, t, n - 1 - u, v) || cut(l, b, u, n - 1 - v) || cut(r, b, n - 1 - u, n - 1 - v));
      };
      const mask = new Uint8Array(width * height);
      for (let i = 0; i < mask.length; i += 1) mask[i] = solid(i % width, Math.floor(i / width)) ? 1 : 0;
      const depth = depthOf((i) => mask[i] === 1, width, height);
      const at = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : mask[y * width + x]);
      const image = p.createImageData(width, height);
      const put = (i: number, color: string) => {
        const [r, gg, b]: Rgb = toRgb(color);
        image.data.set([r, gg, b, 255], i * 4);
      };
      const tones = { floor, tile: mix(floor, maze.floor, 0.09), fleck: mix(floor, maze.floor, 0.2), cast: mix(floor, "#000000", 0.5), void: mix(floor, "#000000", 0.3) };
      const deep = mix(body, "#12082a", 0.5);
      for (let y = 0; y < height; y += 1)
        for (let x = 0; x < width; x += 1) {
          const i = y * width + x;
          const [tx, ty, u, v] = [Math.floor(x / n), Math.floor(y / n), x % n, y % n];
          if (!mask[i]) {
            const out = grid[ty][tx] === " ";
            const shadowed = at(x, y - 1) || at(x - 1, y - 1) || at(x, y - 2);
            // Paving: a light and a dark tile in turn, with a few dots of wear.
            const paved = (tx + ty) % 2 ? tones.tile : tones.floor;
            put(i, out ? tones.void : shadowed ? tones.cast : rnd(x * 3 + y * 401) > 0.985 && u > 1 && v > 1 ? tones.fleck : paved);
            continue;
          }
          const d = depth[i];
          const front = !at(x, y + 1) || !at(x, y + 2) || !at(x, y + 3);
          let tone: string;
          if (d < 1.5) tone = front && !at(x, y + 1) ? w.dark : !at(x, y - 1) || !at(x - 1, y) ? w.light : maze.wall;
          else if (front) tone = deep;
          else if (d < 2.6) tone = mix(w.dark, body, 0.55);
          else tone = material(maze, s, body, x, y, u, v, tx, ty, n);
          put(i, tone);
        }
      p.putImageData(image, 0, 0);
      for (const gate of gates(grid, tile)) {
        const [x, y] = [Math.round(gate.x / DOT) - n / 2, Math.round(gate.y / DOT) - 2];
        for (let i = 0; i < n; i += 1) {
          p.fillStyle = i % 4 === 3 ? tones.cast : maze.foreground;
          p.fillRect(x + i, y, 1, 1);
          p.fillStyle = i % 4 === 3 ? tones.cast : mix(maze.foreground, maze.wall, 0.55);
          p.fillRect(x + i, y + 1, 1, 2);
        }
      }
      g.imageSmoothingEnabled = false;
      g.drawImage(canvas, 0, 0, cols * tile, rows * tile);
      g.imageSmoothingEnabled = true;
    },
    figure(g, _k, { kind, body: shape, color, pose }: Figure) {
      if (kind === "shade") dotted(g, 22, (plot) => shadePixels(plot, color, pose, !shape));
      else if (kind === "gem") dotted(g, 22, (plot) => gemPixels(plot, pose));
      else if (kind === "glimmer")
        dotted(g, 10, (plot) => {
          const c = ramp(color);
          for (const [x, y, tone] of [[4, 3, c.light], [5, 3, c.light], [3, 4, c.light], [4, 4, c.shine], [5, 4, color], [6, 4, color], [3, 5, color], [4, 5, color], [5, 5, color], [6, 5, c.dark], [4, 6, c.dark], [5, 6, c.dark]] as const) plot(x, y, tone);
          if (pose.step) for (const [x, y] of [[4, 1], [4, 2], [1, 4], [2, 4], [7, 4], [8, 4], [4, 7], [4, 8]]) plot(x, y, "#ffffff");
        });
      else if (kind === "prism")
        dotted(g, 16, (plot) => {
          const turn = (pose.step / PRISM_STEPS) * TAU;
          const tones = ["#ffffff", maze.glimmer, maze.wall, maze.foreground].map((c) => ramp(c));
          const reach = pose.r / DOT;
          const side = (x: number, y: number) => {
            const [dx, dy] = [x - 7.5, y - 7.5];
            const [a, b] = [dx * Math.cos(turn) + dy * Math.sin(turn), -dx * Math.sin(turn) + dy * Math.cos(turn)];
            return Math.abs(a) + Math.abs(b) > reach ? -1 : Math.floor((((Math.atan2(b, a) + TAU) % TAU) / TAU) * 4);
          };
          for (let y = 0; y < 16; y += 1)
            for (let x = 0; x < 16; x += 1) {
              const facet = side(x, y);
              if (facet < 0) {
                if (side(x - 1, y) >= 0 || side(x + 1, y) >= 0 || side(x, y - 1) >= 0 || side(x, y + 1) >= 0) plot(x, y, ramp(maze.glimmer).line);
              } else plot(x, y, x + y < 13 ? tones[facet].light : x + y > 18 ? tones[facet].dark : tones[facet].base);
            }
        });
      else {
        const icon = ICONS[pose.shape ?? "square"];
        const c = ramp(color);
        const side = Math.max(icon.length, icon[0].length);
        dotted(g, side + (side % 2), (plot) => icon.forEach((row, y) => [...row].forEach((dot, x) => dot !== "." && plot(x, y, dot === "w" ? c.shine : dot === "d" ? c.dark : color))));
      }
    },
    label(ctx, text, x, y, size, color, align) {
      const dots = Math.round(size / DOT);
      // Hard letters: each dot is on or off, with a dark dot below and to the right.
      lettering(ctx, "pixel", `700 ${dots * DOT}px 'Courier New', monospace`, text, x, y, size, color, align, (g, letter) => {
        const n = dots * 2;
        const t = sheet(n, n, true).g;
        t.font = `700 ${dots}px 'Courier New', monospace`;
        t.textBaseline = "middle";
        t.textAlign = "center";
        t.fillText(letter, dots, dots);
        const ink = t.getImageData(0, 0, n, n).data;
        const lit = (i: number) => ink[i * 4 + 3] > 96;
        dotted(g, n, (plot) => {
          for (let i = 0; i < n * n; i += 1) if (lit(i)) plot(i % n, Math.floor(i / n), color);
          else if (i > n && lit(i - n - 1)) plot(i % n, Math.floor(i / n), "#0a0418");
        });
      });
    },
  };
}

/** The inside of a wall, one dot at a time: stone courses, or the equipped maze's own material. */
function material(maze: MazeColors, s: ReturnType<typeof ramp>, body: string, x: number, y: number, u: number, v: number, tx: number, ty: number, n: number) {
  if (maze.texture === "hedge") {
    // Small leaves lying over each other, every other row shifted, each in one of three greens.
    const cy = Math.floor(y / 3);
    const shifted = x + (cy % 2) * 2 + Math.floor(rnd(cy * 3) * 2);
    const leaf = [".ab.", "abbc", ".cc."][y % 3][shifted % 4];
    if (leaf === ".") return "#1d4a1a";
    const greens = [["#8fd05a", "#4a9a3a", "#2c6a26"], ["#6fb24a", "#3f8a32", "#24561f"], ["#4a9a3a", "#2f7a2a", "#24561f"]][Math.floor(rnd(Math.floor(shifted / 4) * 7 + cy * 53) * 3)];
    return greens["abc".indexOf(leaf)];
  }
  if (maze.texture === "icing") {
    const [a, b] = [Math.abs(u - n / 2 + 0.5), Math.abs(v - n / 2 + 0.5)];
    if (a < 2 && b < 2 && a + b < 3) return (tx + ty) % 2 === 0 ? "#fff6ee" : u < n / 2 && v < n / 2 ? "#ffd0e4" : "#ff6fa8";
    return rnd(x * 5 + y * 77) > 0.9 ? mix(body, "#5a2c0e", 0.35) : body;
  }
  if (maze.texture === "sandstone") {
    if ((tx * 5 + ty * 3) % 5 === 0) {
      const eye = ["..dddd..", ".d....d.", "d..dd..d", ".d....d.", "..dddd.."][v - 5]?.[u - 4];
      if (eye === "d") return "#4a2a0c";
    }
    const half = n / 2;
    const off = Math.floor(v / half) % 2 ? half : 0;
    if (v % half === half - 1 || (u + off + (ty % 2) * 4) % n === n - 1) return "#8a5a2a";
    if (v % half === 0) return "#ecc98c";
    return rnd(x * 3 + y * 61) > 0.93 ? "#b0824a" : body;
  }
  // Cut stone: courses of blocks with a lit upper edge and a few chipped corners.
  const course = Math.floor(y / 5);
  const joint = (x + (course % 2) * 5) % 10;
  if (y % 5 === 4 || joint === 9) return s.dark;
  if (y % 5 === 0 && joint < 8) return mix(body, s.light, 0.38);
  return rnd(Math.floor((x + (course % 2) * 5) / 10) * 17 + course * 5) > 0.7 ? mix(body, maze.wall, 0.12) : body;
}
