import { memo, useId } from "react";

/**
 * The drawn ground of the two Queens-only art styles: "Kingdom Map" (`pixel`) and "Jewel Box" (`glass`).
 * One static SVG under the see-through cells, so region borders can join and lands can run across cells.
 * Colors come from the equipped region palette, metal and ink from the equipped board (see queens.css).
 */

type Point = readonly [number, number];
type SceneProps = { size: number; regions: number[]; colors: string[] };

/** Drawing units per cell. */
const U = 100;

/** Same input, same number between 0 and 1: neighbours agree on a shared border and nothing moves on re-render. */
function noise(x: number, y: number, seed = 0) {
  const v = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return v - Math.floor(v);
}
const f = (value: number) => value.toFixed(1);

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
/** `amount` of `other` mixed into `hex`. */
const mix = (hex: string, other: string, amount: number) => {
  const b = channels(other);
  return toHex(channels(hex).map((v, i) => v + (b[i] - v) * amount));
};
/** Darker and richer: scales the light, then pushes the channels apart so pastels do not turn grey. */
const deepen = (hex: string, light: number, rich: number) => {
  const rgb = channels(hex);
  const mean = (rgb[0] + rgb[1] + rgb[2]) / 3;
  return toHex(rgb.map((v) => (mean + (v - mean) * rich) * light));
};

// ---------------------------------------------------------------------------
// Region outlines
// ---------------------------------------------------------------------------

/** Closed outlines of a region in cell coordinates, corners only, with the region always on the right-hand side. */
function outlines(n: number, regions: number[], region: number): Point[][] {
  const inside = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n && regions[r * n + c] === region;
  const next = new Map<string, Point[]>();
  const add = (x: number, y: number, dx: number, dy: number) => next.set(`${x},${y}`, [...(next.get(`${x},${y}`) ?? []), [dx, dy]]);
  for (let r = 0; r < n; r += 1)
    for (let c = 0; c < n; c += 1) {
      if (!inside(r, c)) continue;
      if (!inside(r - 1, c)) add(c, r, 1, 0);
      if (!inside(r, c + 1)) add(c + 1, r, 0, 1);
      if (!inside(r + 1, c)) add(c + 1, r + 1, -1, 0);
      if (!inside(r, c - 1)) add(c, r + 1, 0, -1);
    }
  const loops: Point[][] = [];
  for (const [key, first] of next) {
    while (first.length > 0) {
      const loop: Point[] = [];
      let [x, y] = key.split(",").map(Number);
      let dir: Point | null = null;
      for (;;) {
        const ways: Point[] = next.get(`${x},${y}`) ?? [];
        if (ways.length === 0) break;
        // Where the region touches itself at a corner, turning right stays with the same cell.
        const turn = ways.findIndex((way) => dir !== null && way[0] === -dir[1] && way[1] === dir[0]);
        const [way] = ways.splice(Math.max(0, turn), 1);
        if (dir === null || way[0] !== dir[0] || way[1] !== dir[1]) loop.push([x, y]);
        dir = way;
        x += way[0];
        y += way[1];
      }
      loops.push(loop);
    }
  }
  return loops;
}

/** The outlines pulled `inset` units into the region, with rounded corners. */
function insetPath(loops: Point[][], inset: number, radius: number) {
  return loops
    .map((loop) => {
      const at = (i: number) => loop[(i + loop.length) % loop.length];
      const step = (a: Point, b: Point): Point => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
      return `${loop
        .map((point, i) => {
          const a = step(at(i - 1), point);
          const b = step(point, at(i + 1));
          const x = point[0] * U + inset * (-a[1] - b[1]);
          const y = point[1] * U + inset * (a[0] + b[0]);
          return `${i === 0 ? "M" : "L"}${f(x - a[0] * radius)} ${f(y - a[1] * radius)}Q${f(x)} ${f(y)} ${f(x + b[0] * radius)} ${f(y + b[1] * radius)}`;
        })
        .join("")}Z`;
    })
    .join("");
}

/** Every cell side as [x, y, across], split into sides between two regions and sides inside one. */
function cellSides(n: number, regions: number[]) {
  const borders: [number, number, boolean][] = [];
  const seams: [number, number, boolean][] = [];
  for (let r = 0; r < n; r += 1)
    for (let c = 0; c < n; c += 1) {
      if (r > 0) (regions[r * n + c] === regions[(r - 1) * n + c] ? seams : borders).push([c, r, true]);
      if (c > 0) (regions[r * n + c] === regions[r * n + c - 1] ? seams : borders).push([c, r, false]);
    }
  return { borders, seams };
}
const straight = (sides: [number, number, boolean][], short = 0) =>
  sides.map(([x, y, across]) => `M${x * U + (across ? short : 0)} ${y * U + (across ? 0 : short)}${across ? "h" : "v"}${U - short * 2}`).join("");

// ---------------------------------------------------------------------------
// Kingdom Map
// ---------------------------------------------------------------------------

/** A border point nudged like a pen line; the outer edge of the map stays straight. */
function penned(x: number, y: number, n: number): Point {
  return [x * U + (x === 0 || x === n ? 0 : (noise(x, y, 1) - 0.5) * 9), y * U + (y === 0 || y === n ? 0 : (noise(x, y, 2) - 0.5) * 9)];
}
/** One soft pen stroke per cell side. The curve is the same drawn from either end, so neighbours share it exactly. */
function pennedLine(from: Point, to: Point, n: number) {
  const dx = Math.sign(to[0] - from[0]);
  const dy = Math.sign(to[1] - from[1]);
  const cells = Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);
  let path = "";
  for (let i = 0; i < cells; i += 1) {
    const at = (t: number) => penned(from[0] + dx * (i + t), from[1] + dy * (i + t), n);
    const bends = [0.25, 0.5, 0.75].map(at);
    bends.forEach((bend, k) => {
      const end = k === 2 ? at(1) : [(bend[0] + bends[k + 1][0]) / 2, (bend[1] + bends[k + 1][1]) / 2];
      path += `Q${f(bend[0])} ${f(bend[1])} ${f(end[0])} ${f(end[1])}`;
    });
  }
  return path;
}
const pennedStart = (x: number, y: number, n: number) => `M${penned(x, y, n).map(f).join(" ")}`;

/** One map symbol: filled shape, its shaded side and the pen lines. `x` is the middle, `y` the ground. */
type Drawing = { body?: string; shade?: string; ink: string };
type Land = {
  /** Space one symbol needs, and the distance to the next one. */
  box: Point;
  step: Point;
  /** How far symbols wander from their row; planted lands stay in line. */
  loose: number;
  body: (color: string) => string;
  /** Mixed into the region color of the ground, `#fff1d0` at 16% unless set. */
  ground?: readonly [string, number];
  draw: (x: number, y: number, pick: number) => Drawing;
};

const p = (strings: TemplateStringsArray, ...values: number[]) => strings.reduce((out, part, i) => out + part + (i < values.length ? f(values[i]) : ""), "");
const dot = (x: number, y: number, r: number) => p`M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

/** A leafy crown made of bumps around a middle point. */
function canopy(x: number, y: number, r: number, bumps: number) {
  const at = (i: number) => {
    const a = (i / bumps) * Math.PI * 2 - Math.PI / 2;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.92] as const;
  };
  const arc = r * Math.sin(Math.PI / bumps) * 1.12;
  return `${p`M${at(0)[0]} ${at(0)[1]}`}${Array.from({ length: bumps }, (_, i) => p`A${arc} ${arc} 0 0 1 ${at(i + 1)[0]} ${at(i + 1)[1]}`).join("")}Z`;
}
function leafTree(x: number, y: number, r: number): Drawing {
  const cy = y - r * 1.5;
  return {
    body: canopy(x, cy, r, 7),
    shade: p`M${x + r * 0.35} ${cy - r}Q${x + r * 0.7} ${cy + r * 0.3} ${x - r * 0.5} ${cy + r * 0.95}Q${x + r * 0.9} ${cy + r * 1.2} ${x + r * 1.08} ${cy + r * 0.2}Q${x + r} ${cy - r * 0.7} ${x + r * 0.35} ${cy - r}Z`,
    ink: `${canopy(x, cy, r, 7)}${p`M${x - 1.5} ${cy + r}V${y}M${x + 2} ${cy + r}V${y}M${x - r * 0.45} ${cy - r * 0.1}q${r * 0.2} ${r * 0.35} ${r * 0.5} ${r * 0.1}`}`,
  };
}
function firTree(x: number, y: number, h: number): Drawing {
  const w = h * 0.36;
  const top = y - h;
  const right = p`L${x + w * 0.62} ${top + h * 0.36}L${x + w * 0.32} ${top + h * 0.33}L${x + w * 0.86} ${top + h * 0.63}L${x + w * 0.42} ${top + h * 0.59}L${x + w} ${top + h * 0.88}`;
  const left = p`L${x - w} ${top + h * 0.88}L${x - w * 0.42} ${top + h * 0.59}L${x - w * 0.86} ${top + h * 0.63}L${x - w * 0.32} ${top + h * 0.33}L${x - w * 0.62} ${top + h * 0.36}Z`;
  const shape = `${p`M${x} ${top}`}${right}${left}`;
  return { body: shape, shade: `${p`M${x} ${top}`}${right}${p`L${x + w * 0.1} ${top + h * 0.88}Z`}`, ink: `${shape}${p`M${x} ${top + h * 0.88}V${y}`}` };
}

/** Lands in palette order (violet, coral, mint, yellow, sky, pink, sand, aqua, lilac, olive). */
const LANDS: Land[] = [
  // Moor: heather tufts and a few standing stones.
  {
    box: [30, 30],
    step: [40, 36],
    loose: 9,
    body: (color) => deepen(color, 0.86, 1.25),
    draw: (x, y, pick) => {
      if (pick > 0.84)
        return {
          body: p`M${x - 9} ${y}L${x - 7} ${y - 25}Q${x} ${y - 32} ${x + 6} ${y - 27}L${x + 9} ${y}Z`,
          shade: p`M${x + 1} ${y - 29}L${x + 3} ${y}H${x + 9}L${x + 6} ${y - 27}Z`,
          ink: p`M${x - 9} ${y}L${x - 7} ${y - 25}Q${x} ${y - 32} ${x + 6} ${y - 27}L${x + 9} ${y}M${x - 15} ${y}H${x + 16}M${x - 4} ${y - 18}l4 3`,
        };
      const heads = [-12, -6, 0, 6, 12].map((dx, i) => [x + dx * 1.05, y - 14 - (i % 2) * 5 - (2 - Math.abs(i - 2)) * 2] as const);
      return { body: heads.map(([hx, hy]) => dot(hx, hy, 3.6)).join(""), ink: `${heads.map(([hx, hy], i) => p`M${x + (i - 2) * 2} ${y}Q${x + (i - 2) * 3} ${y - 8} ${hx} ${hy + 3}`).join("")}${p`M${x - 13} ${y + 1}h26`}` };
    },
  },
  // Hills with hatched slopes.
  {
    box: [50, 28],
    step: [56, 37],
    loose: 8,
    body: (color) => mix(color, "#fff6e6", 0.42),
    draw: (x, y, pick) => {
      const h = 22 + pick * 6;
      return {
        body: p`M${x - 25} ${y}Q${x - 13} ${y - h} ${x} ${y - h}Q${x + 13} ${y - h} ${x + 25} ${y}Z`,
        shade: p`M${x + 1} ${y - h}Q${x + 13} ${y - h} ${x + 25} ${y}H${x + 7}Q${x + 11} ${y - h * 0.6} ${x + 1} ${y - h}Z`,
        ink: p`M${x - 25} ${y}Q${x - 13} ${y - h} ${x} ${y - h}Q${x + 13} ${y - h} ${x + 25} ${y}M${x + 7} ${y - h + 6}q5 5 6 10M${x + 1} ${y - h + 6}q6 6 7 14M${x - 5} ${y - h + 7}q4 4 5 8M${x - 17} ${y - 2}h7`,
      };
    },
  },
  // Woods: leafy trees with firs between them.
  {
    box: [30, 38],
    step: [34, 31],
    loose: 7,
    body: (color) => deepen(color, 0.8, 1.35),
    draw: (x, y, pick) => (pick > 0.62 ? firTree(x, y, 38) : leafTree(x, y, 12.5 + pick * 3)),
  },
  // Wheat, planted in rows.
  {
    box: [28, 32],
    step: [33, 33],
    loose: 2,
    body: (color) => deepen(color, 0.72, 1.9),
    draw: (x, y) => {
      const ears = [-9, 0, 9].map((dx) => [x + dx * 1.15, y - (dx === 0 ? 20 : 15), dx * 0.18] as const);
      const grain = (gx: number, gy: number, side: number) => p`M${gx} ${gy}q${side * 8} 0 ${side * 6.5} -8.5q${-side * 6} 1 ${-side * 6.5} 8.5Z`;
      return {
        body: ears.map(([ex, ey, lean]) => [0, 5, 10].map((up) => grain(ex + (lean * up) / 8, ey - up + 5, 1) + grain(ex + (lean * up) / 8, ey - up + 5, -1)).join("")).join(""),
        ink: `${ears.map(([ex, ey, lean]) => p`M${x + lean * 2} ${y}Q${x + lean * 3} ${y - 8} ${ex} ${ey + 5}L${ex + lean * 1.6} ${ey - 11}`).join("")}${p`M${x - 14} ${y + 1}h28`}`,
      };
    },
  },
  // Lake: waves and small sails; the shore lines are added in `KingdomMap`.
  {
    box: [34, 30],
    step: [50, 31],
    loose: 5,
    body: () => "#fff8ea",
    draw: (x, y, pick) =>
      pick > 0.93
        ? {
            body: p`M${x - 1} ${y - 30}Q${x - 16} ${y - 18} ${x - 14} ${y - 9}H${x - 1}ZM${x + 2} ${y - 26}Q${x + 13} ${y - 17} ${x + 12} ${y - 9}H${x + 2}Z`,
            shade: p`M${x - 16} ${y - 6}H${x + 16}Q${x + 12} ${y + 2} ${x + 8} ${y + 2}H${x - 9}Q${x - 14} ${y + 1} ${x - 16} ${y - 6}Z`,
            ink: p`M${x - 1} ${y - 30}Q${x - 16} ${y - 18} ${x - 14} ${y - 9}H${x - 1}ZM${x + 2} ${y - 26}Q${x + 13} ${y - 17} ${x + 12} ${y - 9}H${x + 2}ZM${x - 16} ${y - 6}H${x + 16}Q${x + 12} ${y + 2} ${x + 8} ${y + 2}H${x - 9}Q${x - 14} ${y + 1} ${x - 16} ${y - 6}Z`,
          }
        : { ink: p`M${x - 17} ${y - 10}q5.6 -7 11.3 0t11.3 0t11.3 0M${x - 6} ${y - 1}q4 -5 8 0t8 0` },
  },
  // Blossom orchard in straight rows.
  {
    box: [28, 32],
    step: [33.3, 33.3],
    loose: 0,
    body: (color) => deepen(color, 0.93, 1.35),
    draw: (x, y, pick) => {
      const tree = leafTree(x, y, 11.5);
      const petals = [-5, 3, -1].map((dx, i) => dot(x + dx, y - 21 + i * 5.5 + pick * 2, 1.2)).join("");
      return { ...tree, ink: tree.ink + petals };
    },
  },
  // Dunes: crescents with a shaded lee side and blown sand.
  {
    box: [54, 26],
    step: [60, 35],
    loose: 9,
    body: (color) => mix(color, "#fff3d6", 0.55),
    draw: (x, y, pick) => {
      const h = 17 + pick * 6;
      return {
        body: p`M${x - 27} ${y}Q${x - 10} ${y - 4} ${x + 3} ${y - h}Q${x + 9} ${y - 5} ${x + 27} ${y}Z`,
        shade: p`M${x + 3} ${y - h}Q${x + 9} ${y - 5} ${x + 27} ${y}H${x - 3}Q${x + 8} ${y - 6} ${x + 3} ${y - h}Z`,
        ink: `${p`M${x - 27} ${y}Q${x - 10} ${y - 4} ${x + 3} ${y - h}Q${x + 9} ${y - 5} ${x + 27} ${y}M${x + 3} ${y - h}Q${x + 8} ${y - 6} ${x - 3} ${y}`}${[-17, -10, -4].map((dx, i) => p`M${x + dx} ${y - 14 - i * 3}h.1M${x + dx + 26} ${y - 15 + i * 2}h.1`).join("")}`,
      };
    },
  },
  // Snow: white firs between drifts.
  {
    box: [32, 38],
    step: [40, 36],
    loose: 9,
    body: () => "#ffffff",
    ground: ["#ffffff", 0.34],
    draw: (x, y, pick) => (pick > 0.36 ? firTree(x, y, 34 + pick * 5) : { body: p`M${x - 16} ${y}Q${x - 6} ${y - 13} ${x + 2} ${y - 9}Q${x + 10} ${y - 9} ${x + 16} ${y}Z`, ink: p`M${x - 16} ${y}Q${x - 6} ${y - 13} ${x + 2} ${y - 9}Q${x + 10} ${y - 9} ${x + 16} ${y}M${x - 4} ${y - 4}h9` }),
  },
  // Mountains.
  {
    box: [54, 46],
    step: [58, 43],
    loose: 8,
    body: (color) => mix(color, "#fffaf2", 0.66),
    draw: (x, y, pick) => {
      const h = 36 + pick * 8;
      return {
        body: p`M${x - 26} ${y}L${x - 13} ${y - h * 0.55}L${x - 9} ${y - h * 0.5}L${x} ${y - h}L${x + 10} ${y - h * 0.6}L${x + 14} ${y - h * 0.62}L${x + 26} ${y}Z`,
        shade: p`M${x} ${y - h}L${x + 10} ${y - h * 0.6}L${x + 14} ${y - h * 0.62}L${x + 26} ${y}H${x + 5}L${x + 8} ${y - h * 0.24}L${x + 1} ${y - h * 0.42}L${x + 5} ${y - h * 0.66}Z`,
        ink: p`M${x - 26} ${y}L${x - 13} ${y - h * 0.55}L${x - 9} ${y - h * 0.5}L${x} ${y - h}L${x + 10} ${y - h * 0.6}L${x + 14} ${y - h * 0.62}L${x + 26} ${y}M${x - 13} ${y - h * 0.5}L${x - 11} ${y - h * 0.24}L${x - 16} ${y - 3}M${x - 4} ${y - h * 0.62}L${x - 5} ${y - h * 0.36}`,
      };
    },
  },
  // Marsh: reeds and cattails over still water.
  {
    box: [32, 34],
    step: [42, 35],
    loose: 9,
    body: (color) => deepen(color, 0.62, 1.5),
    draw: (x, y, pick) => {
      const blades = [-13, -7, 0, 6, 13].map((dx, i) => p`M${x + dx * 0.25} ${y - 2}Q${x + dx * 0.45} ${y - 14} ${x + dx} ${y - 17 - (i % 2) * 5}`).join("");
      const tail = (tx: number, ty: number) => p`M${tx - 2.4} ${ty}v-8a2.4 2.4 0 0 1 4.8 0v8a2.4 2.4 0 0 1 -4.8 0Z`;
      const side = pick > 0.5 ? 1 : -1;
      return { body: tail(x - 3 * side, y - 20) + tail(x + 8 * side, y - 15), ink: `${blades}${p`M${x} ${y - 2}L${x - 3 * side} ${y - 18}M${x + 1} ${y - 2}L${x + 8 * side} ${y - 13}M${x - 16} ${y}h12M${x} ${y + 1}h15M${x - 9} ${y + 5}h13`}` };
    },
  },
];

/** Symbols of one region in rows from back to front; a row never overlaps itself, so it can share three paths. */
function landRows(n: number, regions: number[], region: number, land: Land) {
  const [w, h] = land.box;
  const margin = 9;
  const fits = (x: number, y: number) => {
    const cells = [x - w / 2 - margin, x, x + w / 2 + margin].flatMap((px) => [y - h - margin, y - h / 2, y + margin].map((py) => [Math.floor(px / U), Math.floor(py / U)]));
    return cells.every(([c, r]) => c >= 0 && r >= 0 && c < n && r < n && regions[r * n + c] === region);
  };
  const rows: { body: string; shade: string; ink: string }[] = [];
  const [dx, dy] = land.step;
  for (let row = 0; row * dy < n * U + dy; row += 1) {
    const out = { body: "", shade: "", ink: "" };
    // Free stretches of this row, each filled evenly; every other row is shifted so symbols do not stack up.
    let start = -1;
    for (let x = 0; x <= n * U; x += 4) {
      const free = x < n * U && fits(x, row * dy);
      if (free && start < 0) start = x;
      if (free || start < 0) continue;
      const length = x - 4 - start;
      let count = Math.floor(length / dx) + 1;
      if (land.loose > 0 && row % 2 && count > 1 && length - (count - 1) * dx < dx * 0.4) count -= 1;
      const spare = length - (count - 1) * dx;
      for (let i = 0; i < count; i += 1) {
        const sx = start + i * dx + spare * (land.loose > 0 ? noise(start, row, region) * 0.6 + 0.2 : 0.5) + (noise(x + i, row, region + 3) - 0.5) * Math.min(land.loose, spare);
        const drawing = land.draw(sx, row * dy + (noise(x + i, row, region + 11) - 0.5) * land.loose, noise(x + i, row, region + 23));
        out.body += drawing.body ?? "";
        out.shade += drawing.shade ?? "";
        out.ink += drawing.ink;
      }
      start = -1;
    }
    if (out.ink) rows.push(out);
  }
  return rows;
}

const KingdomMap = memo(function KingdomMap({ size: n, regions, colors }: SceneProps) {
  const id = useId().replace(/\W/g, "");
  const { borders, seams } = cellSides(n, regions);
  const border = borders.map(([x, y, across]) => `${pennedStart(x, y, n)}${pennedLine([x, y], across ? [x + 1, y] : [x, y + 1], n)}`).join("");
  return (
    <svg aria-hidden viewBox={`0 0 ${n * U} ${n * U}`} preserveAspectRatio="none" className="queens-scene queens-map">
      <defs>
        <pattern id={`${id}paper`} width={400} height={400} patternUnits="userSpaceOnUse">
          <image href="/cosmetics/queens/paper-1.webp" width={400} height={400} preserveAspectRatio="none" />
        </pattern>
      </defs>
      {[...new Set(regions)].map((region) => {
        const color = colors[region % colors.length];
        const land = LANDS[region % LANDS.length];
        const loops = outlines(n, regions, region);
        const path = loops.map((loop) => `${pennedStart(loop[0][0], loop[0][1], n)}${loop.map((point, i) => pennedLine(point, loop[(i + 1) % loop.length], n)).join("")}Z`).join("");
        const ink = mix(deepen(color, 0.36, 1.5), "#2e1c12", 0.4);
        const deep = deepen(color, 0.7, 1.6);
        const lake = land === LANDS[4];
        return (
          <g key={region}>
            <clipPath id={`${id}r${region}`}>
              <path d={path} />
            </clipPath>
            <path d={path} fill={mix(color, ...(land.ground ?? (["#fff1d0", 0.16] as const)))} />
            <g clipPath={`url(#${id}r${region})`} fill="none" stroke={deep} strokeLinejoin="round">
              <path d={path} strokeWidth={42} opacity={0.2} />
              <path d={path} strokeWidth={22} opacity={0.62} />
            </g>
            {lake ? [18, 25, 32].map((inset, i) => <path key={inset} d={insetPath(loops, inset, 12)} fill="none" stroke={ink} strokeWidth={1.8} opacity={0.6 - i * 0.16} />) : null}
            {landRows(n, regions, region, land).map((row, i) => (
              <g key={i} strokeLinecap="round" strokeLinejoin="round">
                <path d={row.body} fill={land.body(color)} />
                <path d={row.shade} fill={deep} opacity={0.75} />
                <path d={row.ink} fill="none" stroke={ink} strokeWidth={2.5} opacity={0.85} />
              </g>
            ))}
          </g>
        );
      })}
      <path d={straight(seams)} className="queens-map-grid" />
      <path d={border} className="queens-map-border" />
      <rect width={n * U} height={n * U} fill={`url(#${id}paper)`} style={{ mixBlendMode: "multiply" }} />
    </svg>
  );
});

// ---------------------------------------------------------------------------
// Jewel Box
// ---------------------------------------------------------------------------

const JewelBox = memo(function JewelBox({ size: n, regions, colors }: SceneProps) {
  const id = useId().replace(/\W/g, "");
  const { borders, seams } = cellSides(n, regions);
  const bars = straight(borders);
  const at = (r: number, c: number) => regions[r * n + c];
  const buttons: [number, number, number][] = [];
  const studs: Point[] = [];
  for (let y = 0; y <= n; y += 1)
    for (let x = 0; x <= n; x += 1) {
      const inner = x > 0 && y > 0 && x < n && y < n;
      if (inner && at(y, x) === at(y - 1, x) && at(y, x) === at(y, x - 1) && at(y, x) === at(y - 1, x - 1)) buttons.push([x * U, y * U, at(y, x)]);
      // Studs hold the frame together wherever three or more dividers meet.
      const arms = inner ? [at(y - 1, x - 1) !== at(y - 1, x), at(y, x - 1) !== at(y, x), at(y - 1, x - 1) !== at(y, x - 1), at(y - 1, x) !== at(y, x)].filter(Boolean).length : 0;
      if (arms >= 3) studs.push([x * U, y * U]);
    }
  const velvet = (region: number) => deepen(colors[region % colors.length], 0.74, 1.5);
  const all = n * U;
  return (
    <svg aria-hidden viewBox={`0 0 ${all} ${all}`} preserveAspectRatio="none" className="queens-scene queens-jewel">
      <defs>
        <pattern id={`${id}velvet`} width={400} height={400} patternUnits="userSpaceOnUse">
          <image href="/cosmetics/queens/velvet-1.webp" width={400} height={400} preserveAspectRatio="none" />
        </pattern>
        <linearGradient id={`${id}gold`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={170} y2={110} spreadMethod="reflect">
          <stop offset={0} className="queens-gold-mid" />
          <stop offset={0.42} className="queens-gold-light" />
          <stop offset={0.58} className="queens-gold-mid" />
          <stop offset={1} className="queens-gold-deep" />
        </linearGradient>
        <radialGradient id={`${id}dome`} cx={0.36} cy={0.3} r={0.75}>
          <stop offset={0} stopColor="#fff" stopOpacity={0.75} />
          <stop offset={0.35} stopColor="#fff" stopOpacity={0.12} />
          <stop offset={0.65} stopColor="#000" stopOpacity={0.12} />
          <stop offset={1} stopColor="#000" stopOpacity={0.5} />
        </radialGradient>
        <filter id={`${id}soft`} filterUnits="userSpaceOnUse" x={0} y={0} width={all} height={all}>
          <feGaussianBlur stdDeviation={7} />
        </filter>
      </defs>
      {[...new Set(regions)].map((region) => (
        <path key={region} d={insetPath(outlines(n, regions, region), 0, 0)} fill={velvet(region)} />
      ))}
      <rect width={all} height={all} fill={`url(#${id}velvet)`} style={{ mixBlendMode: "hard-light" }} />
      <g fill="none" strokeLinecap="round">
        <path d={straight(seams, 10)} className="queens-jewel-stitch-shade" transform="translate(1 1.6)" />
        <path d={straight(seams, 10)} className="queens-jewel-stitch" />
      </g>
      {buttons.map(([x, y, region]) => (
        <g key={`${x},${y}`}>
          <circle cx={x + 0.6} cy={y + 1.2} r={9.6} opacity={0.4} />
          <circle cx={x} cy={y} r={8} fill={velvet(region)} />
          <circle cx={x} cy={y} r={8} fill={`url(#${id}dome)`} opacity={0.7} />
        </g>
      ))}
      {/* The compartments are sunk: dividers and rim throw a soft shadow, longer away from the light at the top left. */}
      <g fill="none" stroke="#12040c" strokeLinecap="round" filter={`url(#${id}soft)`}>
        <path d={bars} strokeWidth={24} opacity={0.5} transform="translate(5 7)" />
        <path d={`M0 0H${all}M0 0V${all}`} strokeWidth={40} opacity={0.5} />
        <path d={`M${all} 0V${all}H0`} strokeWidth={22} opacity={0.5} />
      </g>
      <g fill="none" strokeLinecap="round">
        <path d={bars} className="queens-gold-edge" strokeWidth={14} />
        <path d={bars} stroke={`url(#${id}gold)`} strokeWidth={10.5} />
        <path d={bars} className="queens-gold-low" strokeWidth={2.6} transform="translate(3.2 3.2)" />
        <path d={bars} className="queens-gold-shine" strokeWidth={2.6} transform="translate(-2.6 -2.6)" />
      </g>
      {studs.map(([x, y]) => (
        <g key={`${x},${y}`}>
          <circle cx={x} cy={y} r={11.5} className="queens-gold-ring" />
          <circle cx={x} cy={y} r={9.5} className="queens-gold-stud" />
          <circle cx={x} cy={y} r={9.5} fill={`url(#${id}dome)`} />
          <circle cx={x - 3} cy={y - 3.4} r={2.2} fill="#fffdf0" />
        </g>
      ))}
    </svg>
  );
});

/** Drawn as the first child of the board, so the cells (crowns, marks, errors) always lie on top. */
export function QueensScene({ design, ...scene }: SceneProps & { design?: string }) {
  if (design === "pixel") return <KingdomMap {...scene} />;
  if (design === "glass") return <JewelBox {...scene} />;
  return null;
}
