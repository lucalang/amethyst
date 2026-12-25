import type { ReactNode } from "react";

/**
 * Extra drawing for Zip's two built worlds: "pixel" is a circuit board, "glass" a raked sand garden.
 * Decoration only, colored by zip.css from the board's own variables, so every board surface tints it.
 */

type Point = { x: number; y: number };

/** Whether an art style needs the extra layers below. */
export const zipHasArt = (style?: string): style is "pixel" | "glass" => style === "pixel" || style === "glass";

const f = (value: number) => +value.toFixed(3);
const at = (p: Point) => `${f(p.x)} ${f(p.y)}`;
const shift = (p: Point, d: Point, by: number): Point => ({ x: p.x + d.x * by, y: p.y + d.y * by });
const side = (d: Point): Point => ({ x: -d.y, y: d.x });

// ---------------------------------------------------------------------------
// The path
// ---------------------------------------------------------------------------

/**
 * The part of the path inside cell `i`, `off` beside its center line. Corners are cut at 45 degrees on the
 * circuit board and are quarter circles in the sand, so lines beside each other stay parallel.
 */
function cellPath(points: Point[], i: number, bend: "cut" | "round", off = 0, overlap = 0) {
  const c = points[i];
  const before = points[i - 1];
  const after = points[i + 1];
  const din = before && { x: c.x - before.x, y: c.y - before.y };
  const out = after && { x: after.x - c.x, y: after.y - c.y };
  const start = din ? shift(shift(c, din, -0.5), side(din), off) : shift(c, side(out), off);
  const end = out ? shift(shift(c, out, 0.5), side(out), off) : shift(c, side(din), off);
  const lead = din && overlap ? `M${at(shift(start, din, -overlap))}L${at(start)}` : `M${at(start)}`;
  const cross = din && out ? din.x * out.y - din.y * out.x : 0;
  if (!cross) return `${lead}L${at(end)}`;
  if (bend === "cut") return `${lead}L${at(shift(c, din, -0.2))}L${at(shift(c, out, 0.2))}L${at(end)}`;
  const radius = f(cross > 0 ? 0.5 - off : 0.5 + off);
  return `${lead}A${radius} ${radius} 0 0 ${cross > 0 ? 1 : 0} ${at(end)}`;
}

/** The rake's teeth: lines beside each other that close in half circles around both ends. */
function rakeLines(points: Point[]) {
  const first = points[0];
  const last = points[points.length - 1];
  const from = side({ x: points[1].x - first.x, y: points[1].y - first.y });
  const before = points[points.length - 2];
  const to = side({ x: last.x - before.x, y: last.y - before.y });
  const lines = [-0.25, -0.125, 0, 0.125, 0.25].map((off) => points.map((_, i) => cellPath(points, i, "round", off)).join(""));
  const ends = [0.125, 0.25].map(
    (r) =>
      `M${at(shift(first, from, r))}A${r} ${r} 0 0 1 ${at(shift(first, from, -r))}` +
      `M${at(shift(last, to, r))}A${r} ${r} 0 0 0 ${at(shift(last, to, -r))}`,
  );
  return lines.join("") + ends.join("");
}

/** Draws the path; `color(i)` is the trail color of its cell `i`. */
export function ZipArtTrail({ style, points, color }: { style: "pixel" | "glass"; points: Point[]; color: (index: number) => string }) {
  if (points.length < 2) return null;
  const bend = style === "pixel" ? "cut" : "round";
  const whole = `M${at(points[0])}${points.map((_, i) => cellPath(points, i, bend).replace("M", "L")).join("")}`;
  const rakes = style === "glass" ? rakeLines(points) : "";
  return (
    <>
      <path d={whole} className="zip-path-glow" />
      <path d={whole} className="zip-art-shadow" />
      <path d={whole} className="zip-art-edge" />
      {[0, points.length - 1].map((i) => (
        <circle key={`end-${i}`} cx={points[i].x} cy={points[i].y} fill={color(i)} style={{ color: color(i) }} className="zip-art-end" />
      ))}
      {points.map((_, i) => (
        <path key={i} d={cellPath(points, i, bend, 0, 0.03)} stroke={color(i)} style={{ color: color(i) }} className="zip-path" />
      ))}
      {rakes ? (
        <>
          <path d={rakes} className="zip-art-rake" />
          <path d={rakes} className="zip-art-rake zip-art-rake-lit" />
        </>
      ) : (
        <path d={whole} className="zip-art-shine" />
      )}
      <path d={whole} className="zip-path-flow" />
    </>
  );
}

// ---------------------------------------------------------------------------
// Walls and the ground around the numbers
// ---------------------------------------------------------------------------

/** Steady pseudo-random number for a wall, so its stones never change between renders. */
const noise = (seed: number) => {
  const v = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Corner points of a rough stone. */
function crag(cx: number, cy: number, rx: number, ry: number, seed: number): Point[] {
  const count = 8;
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + (noise(seed + i * 2.3) - 0.5) * 0.7) / count) * Math.PI * 2;
    // Between an ellipse and a box, so stones in a row close the gap between them.
    const r = (0.94 + noise(seed + i * 3.7) * 0.2) / Math.max(0.86, Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
    return { x: cx + Math.cos(angle) * rx * r, y: cy + Math.sin(angle) * ry * r };
  });
}
const outline = (points: Point[]) => `M${points.map(at).join("L")}Z`;

const ROCKS = [
  { along: -0.29, long: 0.22, wide: 0.14 },
  { along: 0.11, long: 0.2, wide: 0.155 },
  { along: 0.38, long: 0.13, wide: 0.115 },
];

/** A wall centered on `x`, `y`: a chip with legs, or a row of mossy rocks. */
export function ZipArtWall({ style, x, y, upright }: { style: "pixel" | "glass"; x: number; y: number; upright: boolean }) {
  if (style === "pixel") {
    return (
      <g transform={`translate(${x} ${y})${upright ? " rotate(90)" : ""}`}>
        <rect x="-0.46" y="-0.07" width="0.96" height="0.2" rx="0.03" className="zip-chip-shadow" />
        {[-0.36, -0.18, 0, 0.18, 0.36].map((leg) => (
          <rect key={leg} x={leg - 0.035} y="-0.145" width="0.07" height="0.29" rx="0.012" className="zip-chip-leg" />
        ))}
        <rect x="-0.48" y="-0.095" width="0.96" height="0.19" rx="0.025" className="zip-chip" />
        <path d="M-0.455 -0.07H0.455" className="zip-chip-lit" />
        <circle cx="-0.41" cy="0.03" r="0.025" className="zip-chip-dot" />
      </g>
    );
  }
  const seed = x * 7.3 + y * 31.9;
  return (
    <g>
      {ROCKS.map((rock, i) => {
        const s = seed + i * 5.1;
        // Every other wall is mirrored, so rows of them don't repeat.
        const along = rock.along * (noise(seed) > 0.5 ? 1 : -1);
        const across = (noise(s + 2) - 0.5) * 0.04;
        const cx = x + (upright ? across : along);
        const cy = y + (upright ? along : across);
        const rx = upright ? rock.wide : rock.long;
        const ry = upright ? rock.long : rock.wide;
        const foot = crag(cx, cy, rx, ry, s);
        const crown = crag(cx - rx * 0.12, cy - ry * 0.2, rx * 0.62, ry * 0.56, s);
        // Moss grows in small tufts down one side.
        const tufts = Array.from({ length: 6 }, (_, k) => {
          const angle = noise(s + 6) * 6 + k * 0.42;
          const out = 0.5 + noise(s + k * 1.9) * 0.4;
          return { x: cx + Math.cos(angle) * rx * out, y: cy + Math.sin(angle) * ry * out, r: 0.026 + noise(s + k * 4.1) * 0.022 };
        });
        return (
          <g key={i}>
            <path d={outline(foot)} transform="translate(0.03 0.05)" className="zip-rock-shadow" />
            <path d={outline(foot)} className="zip-rock" />
            <path d={outline(crown)} className="zip-rock-crown" />
            <path d={crown.map((p, k) => `M${at(p)}L${at(foot[k])}`).join("")} className="zip-rock-crack" />
            {tufts.map((tuft, k) => (
              <circle key={k} cx={f(tuft.x)} cy={f(tuft.y)} r={f(tuft.r)} className="zip-moss" />
            ))}
            {tufts.map((tuft, k) => (
              <circle key={k} cx={f(tuft.x - 0.008)} cy={f(tuft.y - 0.012)} r={f(tuft.r * 0.5)} className="zip-moss-lit" />
            ))}
          </g>
        );
      })}
    </g>
  );
}

/** Under a number: the bare ring around a solder pad, or rake ripples around a stone. */
export function ZipArtSeat({ style, x, y }: { style: "pixel" | "glass"; x: number; y: number }) {
  return style === "pixel" ? (
    <circle cx={x} cy={y} r="0.43" className="zip-seat" />
  ) : (
    <>
      <circle cx={x} cy={y} r="0.465" className="zip-seat" />
      {[0.455, 0.385].map((r) => (
        <g key={r}>
          <circle cx={x} cy={y} r={r} className="zip-ripple" />
          <circle cx={x + 0.012} cy={y + 0.018} r={r} className="zip-ripple zip-ripple-lit" />
        </g>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// The ground and its frame (1000 units = the board, the frame lies outside it)
// ---------------------------------------------------------------------------

/** `points` moved sideways by `off`, corners kept sharp. */
function beside(points: number[][], off: number) {
  return points
    .map(([x, y], i) => {
      const unit = (a: number[], b: number[]) => {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return side({ x: (b[0] - a[0]) / length, y: (b[1] - a[1]) / length });
      };
      const n1 = unit(points[Math.max(0, i - 1)], points[Math.max(1, i)]);
      const n2 = unit(points[Math.min(points.length - 2, i)], points[Math.min(points.length - 1, i + 1)]);
      const scale = off / (1 + n1.x * n2.x + n1.y * n2.y);
      return { x: x + (n1.x + n2.x) * scale, y: y + (n1.y + n2.y) * scale };
    });
}

/** Etched lines that run side by side: corner points and how many. */
const BUSES: [number[][], number][] = [
  [[[-24, 120], [190, 120], [330, 260], [330, 420], [450, 540], [690, 540], [830, 680], [830, 1024]], 5],
  [[[540, -24], [540, 90], [680, 230], [1024, 230]], 4],
  [[[-24, 640], [110, 640], [250, 780], [500, 780], [620, 900], [620, 1024]], 4],
  [[[1024, 440], [720, 440], [600, 320], [460, 320]], 3],
  [[[-24, 330], [90, 330], [190, 430], [190, 560]], 3],
  [[[340, 1024], [340, 950], [280, 890], [120, 890]], 3],
  [[[1024, 780], [960, 780], [930, 810], [930, 940]], 2],
  [[[330, -24], [330, 50], [410, 130], [410, 210]], 2],
];
const ETCHED = BUSES.flatMap(([points, count]) => Array.from({ length: count }, (_, i) => beside(points, (i - (count - 1) / 2) * 15)));
const ETCHED_PATH = ETCHED.map((line) => `M${line.map(at).join("L")}`).join("");
const VIAS = ETCHED.flatMap((line) => [line[0], line[line.length - 1]]).filter((p) => p.x > 0 && p.y > 0 && p.x < 1000 && p.y < 1000);

/** A surface-mounted part on the frame. */
function Part({ x, y, upright, kind }: { x: number; y: number; upright?: boolean; kind: "resistor" | "capacitor" | "lamp" }) {
  return (
    <g transform={`translate(${x} ${y})${upright ? " rotate(90)" : ""}`}>
      <rect x="-24" y="-10" width="48" height="20" rx="3" className="zip-part-pad" />
      <rect x="-17" y="-6" width="38" height="17" rx="2" fill="rgb(0 0 0 / 0.4)" />
      <rect x="-19" y="-8" width="38" height="16" rx="2" fill="#d9dde0" />
      <rect x="-11" y="-8" width="22" height="16" fill={kind === "resistor" ? "#17191c" : kind === "capacitor" ? "#b58a5c" : "#f4efe2"} />
      {kind === "lamp" ? <circle r="5.5" fill="#e8574a" /> : null}
      <path d="M-18 -6H18" stroke="rgb(255 255 255 / 0.4)" strokeWidth="2" />
    </g>
  );
}

function CircuitGround() {
  return (
    <>
      {/* Hollow, so the grid area keeps the board surface and its pattern. */}
      <path fillRule="evenodd" d="M-34 -10A24 24 0 0 1 -10 -34H1010A24 24 0 0 1 1034 -10V1010A24 24 0 0 1 1010 1034H-10A24 24 0 0 1 -34 1010ZM0 0V1000H1000V0Z" className="zip-pcb-edge" />
      <path fillRule="evenodd" d="M-30 -10A20 20 0 0 1 -10 -30H1010A20 20 0 0 1 1030 -10V1010A20 20 0 0 1 1010 1030H-10A20 20 0 0 1 -30 1010ZM0 0V1000H1000V0Z" className="zip-pcb-rim" />
      <path d={ETCHED_PATH} className="zip-etched zip-etched-dark" />
      <path d={ETCHED_PATH} className="zip-etched" />
      {VIAS.map((via, i) => (
        <circle key={i} cx={f(via.x)} cy={f(via.y)} r="6" className="zip-via" />
      ))}
      <path d="M-2 -2H1002V1002H-2Z" className="zip-silk" />
      {[-15, 1015].map((x) => [-15, 1015].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="8.5" className="zip-hole" />))}
      <Part x={90} y={-16} kind="resistor" />
      <Part x={155} y={-16} kind="resistor" />
      <Part x={245} y={-16} kind="capacitor" />
      <Part x={760} y={-16} kind="capacitor" />
      <Part x={900} y={-16} kind="lamp" />
      <Part x={-16} y={215} kind="capacitor" upright />
      <Part x={-16} y={760} kind="resistor" upright />
      <Part x={-16} y={825} kind="resistor" upright />
      <Part x={1016} y={330} kind="resistor" upright />
      <Part x={1016} y={620} kind="capacitor" upright />
      <Part x={1016} y={685} kind="capacitor" upright />
      {/* Gold contacts, as on a plug-in card. */}
      {Array.from({ length: 22 }, (_, i) => (
        <rect key={i} x={269 + i * 21} y="1007" width="14" height="25" rx="2" fill="url(#zip-gold)" />
      ))}
    </>
  );
}

/** Long rake strokes across the whole garden, bowing gently together. */
const RAKED = Array.from({ length: 50 }, (_, i) => {
  const y = i * 20 + 10;
  const bow = Math.sin(i * 0.13) * 13;
  return `M0 ${f(y)}C250 ${f(y - 16 - bow)} 330 ${f(y + 15)} 500 ${f(y + 3)}S800 ${f(y - 17 + bow)} 1000 ${f(y)}`;
}).join("");

/** One bamboo pole along the top; the other three are turned copies. */
function Pole({ turn, joints }: { turn: number; joints: number[] }) {
  return (
    <g transform={`rotate(${turn} 500 500)`}>
      <rect x="-34" y="-33" width="1068" height="31" rx="8" fill={turn === 180 || turn === 90 ? "url(#zip-bamboo-far)" : "url(#zip-bamboo)"} />
      {joints.map((x) => (
        <g key={x}>
          <rect x={x - 3} y="-34" width="6" height="33" rx="3" className="zip-joint" />
          <path d={`M${x + 5} -31V-4`} className="zip-joint-lit" />
        </g>
      ))}
    </g>
  );
}

function SandGround() {
  return (
    <>
      <path d={RAKED} className="zip-raked" />
      <path d={RAKED} transform="translate(0 5)" className="zip-raked zip-raked-lit" />
      <path d="M0 1000V0H1000" className="zip-sand-shade" />
      <Pole turn={270} joints={[170, 420, 655, 880]} />
      <Pole turn={90} joints={[120, 350, 610, 850]} />
      <Pole turn={0} joints={[150, 395, 640, 860]} />
      <Pole turn={180} joints={[190, 430, 690, 890]} />
      {[-17, 1017].map((x) =>
        [-17, 1017].map((y) => (
          <g key={`${x}${y}`} transform={`translate(${x} ${y}) rotate(${x * y > 0 ? 45 : -45})`} className="zip-lashing">
            {[-9, 0, 9].map((k) => (
              <path key={k} d={`M${k} -21V21`} />
            ))}
          </g>
        )),
      )}
    </>
  );
}

function Fade({ id, stops, flat, round }: { id: string; stops: [number, string][]; flat?: boolean; round?: boolean }): ReactNode {
  const inner = stops.map(([offset, color]) => <stop key={offset} offset={offset} stopColor={color} />);
  return round ? (
    <radialGradient id={id} cx="0.36" cy="0.3" r="0.78">
      {inner}
    </radialGradient>
  ) : (
    <linearGradient id={id} x1="0" y1="0" x2={flat ? 0 : 1} y2="1">
      {inner}
    </linearGradient>
  );
}

/** Everything under the grid, plus the gradients the other layers use. */
export function ZipArtGround({ style }: { style: "pixel" | "glass" }) {
  return (
    <>
      <div aria-hidden className="zip-art-ground" />
      <svg aria-hidden viewBox="-34 -34 1068 1068" className="zip-art-scene">
        <defs>
          {style === "pixel" ? (
            <>
              <Fade id="zip-gold" stops={[[0, "#fff0b8"], [0.35, "#eabb52"], [0.7, "#c18a26"], [1, "#f0cd76"]]} />
              <Fade id="zip-solder" round stops={[[0, "#ffffff"], [0.45, "#dfe5ea"], [1, "#98a3ad"]]} />
              <Fade id="zip-drill" round stops={[[0, "#060908"], [0.7, "#101614"], [1, "#2b3430"]]} />
              <Fade id="zip-chip" flat stops={[[0, "#3a3f45"], [0.3, "#1c1f23"], [1, "#0b0d0f"]]} />
            </>
          ) : (
            <>
              <Fade id="zip-basalt" round stops={[[0, "#77808a"], [0.4, "#444c55"], [1, "#20252b"]]} />
              <Fade id="zip-marble" round stops={[[0, "#ffffff"], [0.5, "#f3eee4"], [1, "#b9ae9c"]]} />
              <Fade id="zip-rock" round stops={[[0, "#7d8078"], [0.5, "#4a4e49"], [1, "#22261f"]]} />
              <Fade id="zip-bamboo" flat stops={[[0, "#8b7434"], [0.25, "#e6d08a"], [0.5, "#c3a558"], [1, "#6d5724"]]} />
              <Fade id="zip-bamboo-far" flat stops={[[0, "#6d5724"], [0.5, "#c3a558"], [0.75, "#e6d08a"], [1, "#8b7434"]]} />
            </>
          )}
        </defs>
        {style === "pixel" ? <CircuitGround /> : <SandGround />}
      </svg>
    </>
  );
}
