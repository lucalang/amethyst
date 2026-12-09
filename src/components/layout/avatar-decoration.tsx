import { useId } from "react";
import type { AvatarDecorationId } from "@/lib/cosmetics";
import { cn } from "@/lib/utils";

const CENTER = 50;

/** Leaves along one side of the wreath: angles in degrees (SVG, y down), growing from the bottom upwards. */
function laurelLeaves(from: number, to: number, side: 1 | -1) {
  const leaves: { x: number; y: number; angle: number }[] = [];
  const steps = 9;
  for (let index = 0; index <= steps; index += 1) {
    const theta = from + ((to - from) * index) / steps;
    const radius = index % 2 === 0 ? 55.5 : 60.5;
    const rad = (theta * Math.PI) / 180;
    const tangent = side === 1 ? theta + 90 : theta - 90;
    leaves.push({
      x: CENTER + radius * Math.cos(rad),
      y: CENTER + radius * Math.sin(rad),
      angle: tangent + (index % 2 === 0 ? 24 : -24) * side,
    });
  }
  return leaves;
}

const LEFT_LEAVES = laurelLeaves(104, 226, 1);
const RIGHT_LEAVES = laurelLeaves(76, -46, -1);
const LEAF = "M0,0 Q5.5,-4.2 12.5,0 Q5.5,4.2 0,0Z";

function Laurel({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-leaf`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbe6a6" />
          <stop offset="0.55" stopColor="#d9a845" />
          <stop offset="1" stopColor="#8f6420" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="#a4772a" strokeWidth="1.6" strokeLinecap="round">
        <path d="M36,106.3 A58,58 0 0 1 9.7,8.3" />
        <path d="M64,106.3 A58,58 0 0 0 90.3,8.3" />
      </g>
      <g fill={`url(#${id}-leaf)`} stroke="#7a531a" strokeWidth="0.6">
        {[...LEFT_LEAVES, ...RIGHT_LEAVES].map((leaf, index) => (
          <path key={index} d={LEAF} transform={`translate(${leaf.x.toFixed(2)} ${leaf.y.toFixed(2)}) rotate(${leaf.angle.toFixed(1)})`} />
        ))}
      </g>
      <circle cx="50" cy="109" r="4.6" fill="#7c4dd6" stroke="#f3dc95" strokeWidth="1.4" />
      <circle cx="48.6" cy="107.6" r="1.3" fill="#fff" opacity="0.7" />
    </>
  );
}

function Orbit({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7fe7ff" />
          <stop offset="0.5" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#f0abfc" />
        </linearGradient>
        <radialGradient id={`${id}-planet`} cx="0.35" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fff7d6" />
          <stop offset="0.45" stopColor="#f5b8ff" />
          <stop offset="1" stopColor="#6d3fd1" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="64.5" fill="none" stroke="#c4b5fd" strokeOpacity="0.45" strokeWidth="1.3" strokeDasharray="0.5 5" strokeLinecap="round" />
      <circle cx="50" cy="50" r="58.5" fill="none" stroke={`url(#${id}-ring)`} strokeWidth="2.4" />
      <g transform="translate(95.2 12.1)">
        <circle r="10" fill="#c4b5fd" opacity="0.18" />
        <circle r="6.4" fill={`url(#${id}-planet)`} />
        <ellipse rx="10.5" ry="2.6" fill="none" stroke="#fde68a" strokeWidth="1.1" transform="rotate(-24)" />
      </g>
      <circle cx="-1.1" cy="79.5" r="3.4" fill="#7fe7ff" stroke="#0e1530" strokeWidth="0.8" />
      <circle cx="16" cy="-1" r="1.2" fill="#fff" opacity="0.8" />
      <circle cx="104" cy="74" r="1" fill="#fff" opacity="0.7" />
    </>
  );
}

function Crown({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1b8" />
          <stop offset="0.5" stopColor="#e8b84a" />
          <stop offset="1" stopColor="#9a6a1c" />
        </linearGradient>
      </defs>
      <g transform="rotate(18 50 50)" strokeLinejoin="round">
        <path d="M28,5 L23,-16 L38,-5 L50,-25 L62,-5 L77,-16 L72,5 Z" fill={`url(#${id}-gold)`} stroke="#6f4a12" strokeWidth="1.3" />
        <rect x="27.5" y="-2" width="45" height="7" rx="1.5" fill="#b9862c" stroke="#6f4a12" strokeWidth="1" />
        <circle cx="23" cy="-16" r="2.6" fill="#fff1b8" stroke="#6f4a12" strokeWidth="0.8" />
        <circle cx="50" cy="-25" r="2.8" fill="#fff1b8" stroke="#6f4a12" strokeWidth="0.8" />
        <circle cx="77" cy="-16" r="2.6" fill="#fff1b8" stroke="#6f4a12" strokeWidth="0.8" />
        <path d="M50,-4.5 L54,1.5 L50,7 L46,1.5 Z" fill="#8b5cf6" stroke="#3b1d7a" strokeWidth="0.8" />
        <circle cx="37.5" cy="1.5" r="2.3" fill="#fb7185" stroke="#7f1d3a" strokeWidth="0.7" />
        <circle cx="62.5" cy="1.5" r="2.3" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="0.7" />
        <path d="M49,-2.5 L50.5,-0.5" stroke="#fff" strokeWidth="0.9" strokeLinecap="round" opacity="0.8" />
      </g>
    </>
  );
}

/** Small rune marks (original shapes) set around the Vault sigil, skipping the keyhole at the top. */
const SIGIL_RUNES = ["M0,-2.6 V2.6 M0,-0.9 L1.8,-2.4", "M-1.7,2.6 L0,-2.6 L1.7,2.6", "M0,-2.6 V2.6 M0,-0.4 L1.7,0.9 L0,2.2", "M-1.6,-2.4 H1.6 M0,-2.4 V2.6 M-1.2,0.6 H1.2"];
const SIGIL_MARKS = Array.from({ length: 14 }, (_, index) => ({ angle: 33 + index * 21.8, d: SIGIL_RUNES[(index * 3) % SIGIL_RUNES.length] }));

function VaultSigil({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sigil`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f5d0fe" />
          <stop offset="0.5" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff7d6" />
          <stop offset="0.5" stopColor="#ffd36b" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffd36b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="64" fill="none" stroke={`url(#${id}-sigil)`} strokeWidth="1.6" />
      <circle cx="50" cy="50" r="55.5" fill="none" stroke="#c4b5fd" strokeOpacity="0.5" strokeWidth="0.9" strokeDasharray="1 3.2" strokeLinecap="round" />
      <g fill="none" stroke="#e9d5ff" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
        {SIGIL_MARKS.map((mark, index) => (
          <path key={index} d={mark.d} transform={`rotate(${mark.angle.toFixed(1)} 50 50) translate(50 -9.8)`} />
        ))}
      </g>
      <circle cx="50" cy="-14" r="13" fill={`url(#${id}-glow)`} />
      <circle cx="50" cy="-14" r="7.6" fill="#1d1236" stroke="#f3dc95" strokeWidth="1.4" />
      <path d="M50,-18.6 a2.3,2.3 0 0 0 -1.3,4.2 L48,-9.6 H52 L51.3,-14.4 a2.3,2.3 0 0 0 -1.3,-4.2 Z" fill="#ffd36b" />
      <path d="M66,-22 l1.1,3 3,1.1 -3,1.1 -1.1,3 -1.1,-3 -3,-1.1 3,-1.1 Z" fill="#fff" opacity="0.85" />
    </>
  );
}

function ArchivistQuill({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-quill-arc`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="0.5" stopColor="#c084fc" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient id={`${id}-plume`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="0.55" stopColor="#e9d5ff" />
          <stop offset="1" stopColor="#fff7d6" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="59" fill="none" stroke={`url(#${id}-quill-arc)`} strokeWidth="2" />
      <circle cx="50" cy="50" r="63.5" fill="none" stroke="#fde68a" strokeOpacity="0.45" strokeWidth="0.9" strokeDasharray="3 4" />
      <g transform="translate(86 14) rotate(28)">
        <path d="M0,26 C-8,10 -5,-12 8,-24 C14,-10 10,8 0,26 Z" fill={`url(#${id}-plume)`} stroke="#4c1d95" strokeWidth="1.1" />
        <path d="M-2,34 L8,-24" stroke="#fef08a" strokeWidth="1.5" strokeLinecap="round" />
        <polygon points="-2,34 -5,28 1,28" fill="#fbbf24" stroke="#78350f" strokeWidth="0.7" />
      </g>
      <polygon points="14,88 19,82 24,88 19,94" fill="#c084fc" stroke="#fff1b8" strokeWidth="1" />
      <circle cx="11" cy="22" r="2.2" fill="#fde68a" />
      <circle cx="88" cy="86" r="1.8" fill="#e9d5ff" />
    </>
  );
}

const HALO_STARS = [0, 45, 90, 135, 180, 225, 270, 315];

function ChampionHalo({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-halo`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff7d6" />
          <stop offset="0.45" stopColor="#f59e0b" />
          <stop offset="0.8" stopColor="#a855f7" />
          <stop offset="1" stopColor="#fde68a" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="59" fill="none" stroke={`url(#${id}-halo)`} strokeWidth="2.4" />
      <circle cx="50" cy="50" r="64" fill="none" stroke="#fde68a" strokeOpacity="0.4" strokeWidth="1" />
      {HALO_STARS.map((deg, idx) => (
        <g key={deg} transform={`rotate(${deg} 50 50) translate(50 -10.5)`}>
          {idx % 2 === 0 ? (
            <path d="M0,-5.5 L1.5,-1.5 L5.5,0 L1.5,1.5 L0,5.5 L-1.5,1.5 L-5.5,0 L-1.5,-1.5 Z" fill="#fef08a" stroke="#92400e" strokeWidth="0.7" />
          ) : (
            <polygon points="0,-4 4,0 0,4 -4,0" fill="#c084fc" stroke="#f5d0fe" strokeWidth="0.7" />
          )}
        </g>
      ))}
    </>
  );
}

/* ---- Gilded Observatory and Thornrose Cathedral case decorations ---- */

/** A point on a circle around the avatar's centre; degrees, SVG orientation (y down). */
const at = (r: number, deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return [+(CENTER + r * Math.cos(rad)).toFixed(2), +(CENTER + r * Math.sin(rad)).toFixed(2)] as const;
};
const sparkle = (x: number, y: number, s: number) => `M${x},${y - s} L${x + s * 0.3},${y - s * 0.3} L${x + s},${y} L${x + s * 0.3},${y + s * 0.3} L${x},${y + s} L${x - s * 0.3},${y + s * 0.3} L${x - s},${y} L${x - s * 0.3},${y - s * 0.3} Z`;
const ROSE_PETALS = [0, 72, 144, 216, 288];

/** A rose head of radius r: five petals, a darker heart and a spiral. */
function Rose({ x, y, r, id }: { x: number; y: number; r: number; id: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {ROSE_PETALS.map((deg) => (
        <ellipse key={deg} cx="0" cy={-r * 0.5} rx={r * 0.55} ry={r * 0.6} transform={`rotate(${deg})`} fill={`url(#${id}-rose)`} stroke="#4a0414" strokeWidth="0.5" />
      ))}
      <circle r={r * 0.5} fill="#8a0a2a" />
      <path d={`M${-r * 0.1},0 a${r * 0.15},${r * 0.15} 0 1 1 ${r * 0.25},0 a${r * 0.3},${r * 0.3} 0 1 1 ${-r * 0.5},${r * 0.05}`} fill="none" stroke="#ffb3c4" strokeWidth="0.6" strokeLinecap="round" />
    </g>
  );
}

function RoseGradient({ id }: { id: string }) {
  return (
    <radialGradient id={`${id}-rose`} cx="0.5" cy="0.35" r="0.7">
      <stop offset="0" stopColor="#ff8aa4" />
      <stop offset="1" stopColor="#9f1239" />
    </radialGradient>
  );
}

function GoldGradient({ id, name = "gold" }: { id: string; name?: string }) {
  return (
    <linearGradient id={`${id}-${name}`} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#fff1b8" />
      <stop offset="0.5" stopColor="#e8b84a" />
      <stop offset="1" stopColor="#8a5a14" />
    </linearGradient>
  );
}

const DIAL_TICKS = Array.from({ length: 36 }, (_, index) => index * 10);

function ArmillarySphere({ id }: { id: string }) {
  return (
    <>
      <defs>
        <GoldGradient id={id} />
        <radialGradient id={`${id}-sun`} cx="0.4" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#fffbe0" />
          <stop offset="1" stopColor="#f0a020" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="58.5" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="2.6" />
      <circle cx="50" cy="50" r="64" fill="none" stroke="#e8b84a" strokeOpacity="0.55" strokeWidth="0.9" />
      <g stroke="#e8b84a" strokeOpacity="0.7" strokeWidth="0.8">
        {DIAL_TICKS.map((deg) => {
          const [x1, y1] = at(61, deg);
          const [x2, y2] = at(deg % 30 === 0 ? 64 : 62.6, deg);
          return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
      </g>
      <g transform="translate(96 8)" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.3">
        <circle r="13" fill="#0e1636" fillOpacity="0.55" />
        <ellipse rx="13" ry="4.2" transform="rotate(-28)" />
        <ellipse rx="13" ry="4.2" transform="rotate(32)" />
        <ellipse rx="4.4" ry="13" />
        <line x1="-16" y1="11" x2="16" y2="-11" stroke="#fff1b8" strokeWidth="0.9" />
        <circle r="3.4" fill={`url(#${id}-sun)`} stroke="#8a5a14" strokeWidth="0.6" />
      </g>
      <path d={sparkle(4, 88, 4)} fill="#fff1b8" />
      <circle cx="-4" cy="30" r="1.3" fill="#dbeafe" />
    </>
  );
}

function CrescentVeil({ id }: { id: string }) {
  const chains: [number, number, number][] = [
    [205, 12, 2.6],
    [170, 16, 3.2],
    [135, 10, 2.4],
  ];
  return (
    <>
      <defs>
        <linearGradient id={`${id}-moon`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#d6dceb" />
          <stop offset="1" stopColor="#8a96b0" />
        </linearGradient>
      </defs>
      <path d="M50,-16 A66,66 0 0,0 50,116 A67.9,67.9 0 0,1 50,-16 Z" fill={`url(#${id}-moon)`} stroke="#4a5570" strokeWidth="1" />
      <path d="M44,-10 A60,60 0 0,0 18,100" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="0.9" strokeLinecap="round" />
      {chains.map(([deg, length, size]) => {
        const [x, y] = at(59, deg);
        const [hx, hy] = [x - length * 0.35, y + length];
        return (
          <g key={deg}>
            <line x1={x} y1={y} x2={hx} y2={hy - size} stroke="#c8d0e0" strokeWidth="0.6" strokeDasharray="1 1" />
            <path d={sparkle(hx, hy, size)} fill="#fff6d0" stroke="#b8862e" strokeWidth="0.4" />
          </g>
        );
      })}
      <path d={sparkle(100, -6, 3.6)} fill="#fff" opacity="0.85" />
      <circle cx="112" cy="40" r="1.2" fill="#fff" opacity="0.7" />
      <circle cx="86" cy="112" r="1" fill="#fff" opacity="0.6" />
    </>
  );
}

const CORONA_RAYS = Array.from({ length: 24 }, (_, index) => ({ deg: index * 15 - 90, long: index % 2 === 0 }));
const ZODIAC_MARKS = Array.from({ length: 12 }, (_, index) => index * 30 - 75);

function SunCorona({ id }: { id: string }) {
  return (
    <>
      <defs>
        <GoldGradient id={id} />
        <radialGradient id={`${id}-flare`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.72" stopColor="#ffd36b" stopOpacity="0" />
          <stop offset="0.82" stopColor="#ffd36b" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffd36b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="76" fill={`url(#${id}-flare)`} />
      {CORONA_RAYS.map(({ deg, long }) => {
        const [x1, y1] = at(55, deg - 4.5);
        const [x2, y2] = at(long ? 74 : 65, deg);
        const [x3, y3] = at(55, deg + 4.5);
        return <path key={deg} d={`M${x1},${y1} L${x2},${y2} L${x3},${y3} Z`} fill={`url(#${id}-gold)`} stroke="#8a5a14" strokeWidth="0.6" strokeLinejoin="round" />;
      })}
      <circle cx="50" cy="50" r="56" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="3.2" />
      <circle cx="50" cy="50" r="56" fill="none" stroke="#6a440c" strokeWidth="0.5" strokeDasharray="0.6 2.4" />
      {ZODIAC_MARKS.map((deg) => {
        const [x, y] = at(56, deg);
        return <circle key={deg} cx={x} cy={y} r="1.1" fill="#fffbe0" stroke="#8a5a14" strokeWidth="0.4" />;
      })}
    </>
  );
}

/** Points along a briar winding round the avatar, wobbling in and out of radius r. */
const BRIAR = Array.from({ length: 73 }, (_, index) => at(58 + Math.sin(index * 0.9) * 2.4, index * 5));
const BRIAR_PATH = `M${BRIAR.map(([x, y]) => `${x},${y}`).join(" L")}`;
const THORN_SPOTS = Array.from({ length: 22 }, (_, index) => ({ deg: index * (360 / 22) + 4, out: index % 2 === 0 }));

function ThornCirclet({ id }: { id: string }) {
  return (
    <>
      <defs>
        <RoseGradient id={id} />
      </defs>
      <path d={BRIAR_PATH} fill="none" stroke="#1f3a1c" strokeWidth="2.8" strokeLinejoin="round" />
      <path d={BRIAR_PATH} fill="none" stroke="#6f9a5e" strokeWidth="1" strokeLinejoin="round" transform="rotate(7 50 50)" />
      {THORN_SPOTS.map(({ deg, out }) => {
        const [bx1, by1] = at(58, deg - 2.4);
        const [bx2, by2] = at(58, deg + 2.4);
        const [tx, ty] = at(out ? 65 : 53.5, deg + 1.5);
        return <path key={deg} d={`M${bx1},${by1} L${tx},${ty} L${bx2},${by2} Z`} fill="#2a4a24" stroke="#0e1a0c" strokeWidth="0.4" />;
      })}
      {([
        [-130, 7.5],
        [-102, 5.2],
        [40, 6.5],
      ] as const).map(([deg, size]) => {
        const [x, y] = at(59, deg);
        return <Rose key={deg} x={x} y={y} r={size} id={id} />;
      })}
    </>
  );
}

const GARLAND = [-165, -142, -118, -90, -62, -38, -15];

function RoseHalo({ id }: { id: string }) {
  return (
    <>
      <defs>
        <GoldGradient id={id} />
        <RoseGradient id={id} />
      </defs>
      <circle cx="50" cy="50" r="60" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="3" />
      <circle cx="50" cy="50" r="64.5" fill="none" stroke="#e8b84a" strokeOpacity="0.45" strokeWidth="0.8" />
      {GARLAND.slice(0, -1).map((deg, index) => {
        const [x, y] = at(61, (deg + GARLAND[index + 1]) / 2);
        const turn = (deg + GARLAND[index + 1]) / 2 + 90;
        return (
          <g key={deg} transform={`translate(${x} ${y}) rotate(${turn})`}>
            <path d="M-5,0 Q-2.5,-3.4 0,0 Q-2.5,3.4 -5,0 Z M5,0 Q2.5,-3.4 0,0 Q2.5,3.4 5,0 Z" fill="#4f7a3e" stroke="#1f3a1c" strokeWidth="0.4" />
          </g>
        );
      })}
      {GARLAND.map((deg, index) => {
        const [x, y] = at(61, deg);
        return <Rose key={deg} x={x} y={y} r={index === 3 ? 7.4 : 5.6} id={id} />;
      })}
      <path d={sparkle(50, 118, 3)} fill="#fff1b8" />
    </>
  );
}

const WINDOW_PANES = Array.from({ length: 16 }, (_, index) => ({ from: index * 22.5 + 1.5, to: index * 22.5 + 21, tone: index % 3 }));
const PANE_TONES = ["#e11d48", "#3b6fd8", "#f5b83a"];

function CathedralHalo({ id }: { id: string }) {
  return (
    <>
      <defs>
        <GoldGradient id={id} />
      </defs>
      <circle cx="50" cy="50" r="61" fill="none" stroke="#2a1a10" strokeWidth="12.5" />
      {WINDOW_PANES.map(({ from, to, tone }) => {
        const [a1, b1] = at(56, from);
        const [a2, b2] = at(66, from);
        const [a3, b3] = at(66, to);
        const [a4, b4] = at(56, to);
        return (
          <path
            key={from}
            d={`M${a1},${b1} L${a2},${b2} A66,66 0 0,1 ${a3},${b3} L${a4},${b4} A56,56 0 0,0 ${a1},${b1} Z`}
            fill={PANE_TONES[tone]}
            fillOpacity="0.88"
          />
        );
      })}
      <circle cx="50" cy="50" r="55.5" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.6" />
      <circle cx="50" cy="50" r="66.5" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.8" />
      <circle cx="50" cy="50" r="61" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="0.5" />
      <g transform="translate(50 -16)">
        {[0, 90, 180, 270].map((deg) => (
          <circle key={deg} cx={Math.cos((deg * Math.PI) / 180) * 3.6} cy={Math.sin((deg * Math.PI) / 180) * 3.6} r="3.8" fill={`url(#${id}-gold)`} stroke="#6a440c" strokeWidth="0.6" />
        ))}
        <circle r="3" fill="#e11d48" stroke="#fff1b8" strokeWidth="0.6" />
      </g>
    </>
  );
}

// Season 2: Deep Current.
const BUBBLES = [
  [200, 62, 5.2], [214, 66, 3], [226, 60, 2.2], [236, 64, 4], [250, 61, 2.6], [262, 66, 3.4],
  [-20, 63, 4.4], [-34, 59, 2.4], [-44, 65, 3.2], [-58, 61, 2], [-70, 66, 2.8], [-84, 60, 1.8], [-150, 64, 2.2], [160, 62, 3],
] as const;

function BubbleRing({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}-bubble`} cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#c8f4ff" stopOpacity="0.35" />
          <stop offset="0.85" stopColor="#5ac8e0" stopOpacity="0.15" />
          <stop offset="1" stopColor="#bff4ff" stopOpacity="0.9" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="57" fill="none" stroke="#7ad8e8" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="2 5" />
      {BUBBLES.map(([deg, r, size]) => {
        const [x, y] = at(r, deg);
        return (
          <g key={`${deg}-${r}`}>
            <circle cx={x} cy={y} r={size} fill={`url(#${id}-bubble)`} stroke="#e8fbff" strokeOpacity="0.8" strokeWidth="0.5" />
            <path d={`M${x - size * 0.45},${y - size * 0.1} a${size * 0.5},${size * 0.5} 0 0 1 ${size * 0.4},${-size * 0.38}`} fill="none" stroke="#fff" strokeWidth="0.5" strokeLinecap="round" />
          </g>
        );
      })}
    </>
  );
}

/** One kelp frond: a stipe curving up from the bottom with blades and air bladders, mirrored for the other side. */
function KelpFrond({ id, side }: { id: string; side: 1 | -1 }) {
  return (
    <g transform={side === 1 ? undefined : "translate(100 0) scale(-1 1)"}>
      <path d="M38,112 C14,100 2,76 6,46 C8,30 16,14 26,4" fill="none" stroke="#6a6a1c" strokeWidth="1.8" strokeLinecap="round" />
      {[
        [20, 104, 210], [8, 84, 245], [4, 62, 262], [8, 40, 285], [18, 18, 300],
      ].map(([x, y, rot]) => (
        <g key={y} transform={`translate(${x} ${y}) rotate(${rot})`}>
          <path d="M0,0 C4,-4 12,-5 18,-1 C12,2 5,3 0,0 Z" fill={`url(#${id}-kelp)`} stroke="#3a4210" strokeWidth="0.4" />
          <path d="M1,0 C6,-1.5 11,-1.6 16,-0.8" fill="none" stroke="#f0e88a" strokeOpacity="0.5" strokeWidth="0.4" />
          <circle r="2" fill="#e8dc6a" stroke="#6a6010" strokeWidth="0.4" />
        </g>
      ))}
    </g>
  );
}

function KelpCrown({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-kelp`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#b8b040" />
          <stop offset="1" stopColor="#6a7a20" />
        </linearGradient>
      </defs>
      <KelpFrond id={id} side={1} />
      <KelpFrond id={id} side={-1} />
    </>
  );
}

/** A coral branch: a thick base forking into rounded tips. */
function CoralBranch({ x, y, rot, scale, color, tip }: { x: number; y: number; rot: number; scale: number; color: string; tip: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} strokeLinecap="round" fill="none">
      <path d="M0,0 C0,-6 -1,-10 -4,-14 M-1,-7 C2,-10 5,-11 7,-15 M-3,-11 C-6,-13 -8,-14 -10,-17 M4,-12 C3,-15 3,-17 4,-20" stroke={color} strokeWidth="3" />
      {[[-4, -14], [7, -15], [-10, -17], [4, -20]].map(([cx, cy]) => (
        <circle key={`${cx}`} cx={cx} cy={cy} r="1.5" fill={tip} />
      ))}
    </g>
  );
}

function CoralWreath() {
  return (
    <>
      <path d={`M${at(60, 160).join(",")} A60,60 0 0 0 ${at(60, 20).join(",")}`} fill="none" stroke="#2a8a9a" strokeOpacity="0.55" strokeWidth="2" />
      <CoralBranch x={at(60, 150)[0]} y={at(60, 150)[1]} rot={-60} scale={1.1} color="#ff8a9a" tip="#ffe4ea" />
      <CoralBranch x={at(61, 125)[0]} y={at(61, 125)[1]} rot={-30} scale={0.9} color="#ffa86a" tip="#fff0d8" />
      <CoralBranch x={at(60, 30)[0]} y={at(60, 30)[1]} rot={60} scale={1.1} color="#ff8a9a" tip="#ffe4ea" />
      <CoralBranch x={at(61, 55)[0]} y={at(61, 55)[1]} rot={30} scale={0.9} color="#ffa86a" tip="#fff0d8" />
      <g transform="translate(50 112)">
        <path d="M0,4 L-9,-5 A3,3 0 0 1 -5,-8 A3,3 0 0 1 0,-9 A3,3 0 0 1 5,-8 A3,3 0 0 1 9,-5 Z" fill="#ffe0d0" stroke="#c0604e" strokeWidth="0.7" />
        <path d="M0,3 L-6,-6 M0,3 L-2.4,-8.4 M0,3 L2.4,-8.4 M0,3 L6,-6" stroke="#c0604e" strokeWidth="0.5" />
        <circle cx="0" cy="-3.6" r="2.6" fill="#fffaf2" stroke="#c8beb0" strokeWidth="0.4" />
      </g>
    </>
  );
}

const PEARLS_OUTER = Array.from({ length: 23 }, (_, index) => 20 + index * (140 / 22));
const PEARLS_INNER = Array.from({ length: 17 }, (_, index) => 36 + index * (108 / 16));

function PearlStrand({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}-pearl`} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#ece4f4" />
          <stop offset="1" stopColor="#a89cb8" />
        </radialGradient>
        <GoldGradient id={id} />
      </defs>
      <path d={`M${at(63, 20).join(",")} A63,63 0 0 1 ${at(63, 160).join(",")}`} fill="none" stroke={`url(#${id}-gold)`} strokeWidth="0.5" />
      {PEARLS_OUTER.map((deg, index) => {
        const [x, y] = at(63, deg);
        const size = 2.1 + Math.sin((index / (PEARLS_OUTER.length - 1)) * Math.PI) * 1.3;
        return <circle key={deg} cx={x} cy={y} r={size} fill={`url(#${id}-pearl)`} stroke="#9a8eaa" strokeWidth="0.25" />;
      })}
      {PEARLS_INNER.map((deg) => {
        const [x, y] = at(57.5, deg);
        return <circle key={deg} cx={x} cy={y} r="1.6" fill={`url(#${id}-pearl)`} stroke="#9a8eaa" strokeWidth="0.2" />;
      })}
      <g transform={`translate(${at(61, -90).join(" ")})`}>
        <path d="M-3.6,0 L0,-4.4 L3.6,0 L0,4.4 Z" fill={`url(#${id}-gold)`} stroke="#6a440c" strokeWidth="0.5" />
        <circle r="2" fill="#2a4aa8" stroke="#a8c8ff" strokeWidth="0.5" />
      </g>
      <path d={`M${at(61, 20).join(",")} A61,61 0 0 0 ${at(61, -86).join(",")} M${at(61, -94).join(",")} A61,61 0 0 0 ${at(61, 160).join(",")}`} fill="none" stroke={`url(#${id}-gold)`} strokeWidth="0.8" />
    </>
  );
}

const WHEEL_SPOKES = Array.from({ length: 8 }, (_, index) => index * 45 + 22.5);

function ShipWheel({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-teak`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c88a4a" />
          <stop offset="0.5" stopColor="#8a5428" />
          <stop offset="1" stopColor="#5a3418" />
        </linearGradient>
        <GoldGradient id={id} />
      </defs>
      {WHEEL_SPOKES.map((deg) => {
        const [x1, y1] = at(52, deg);
        const [x2, y2] = at(72, deg);
        const [hx, hy] = at(75, deg);
        return (
          <g key={deg}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={`url(#${id}-teak)`} strokeWidth="3.4" strokeLinecap="round" />
            <ellipse cx={hx} cy={hy} rx="2.6" ry="4.4" transform={`rotate(${deg + 90} ${hx} ${hy})`} fill={`url(#${id}-teak)`} stroke="#3a2010" strokeWidth="0.5" />
          </g>
        );
      })}
      <circle cx="50" cy="50" r="58" fill="none" stroke="#3a2010" strokeWidth="7.5" />
      <circle cx="50" cy="50" r="58" fill="none" stroke={`url(#${id}-teak)`} strokeWidth="6" />
      <circle cx="50" cy="50" r="55.4" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1" />
      <circle cx="50" cy="50" r="60.6" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1" />
      {WHEEL_SPOKES.map((deg) => {
        const [x, y] = at(58, deg);
        return <circle key={deg} cx={x} cy={y} r="1.3" fill="#fff1b8" stroke="#6a440c" strokeWidth="0.4" />;
      })}
    </>
  );
}

const JELLIES = [
  { x: 14, y: -6, s: 0.8, turn: -18 },
  { x: 50, y: -20, s: 1.05, turn: 0 },
  { x: 86, y: -6, s: 0.8, turn: 18 },
];

function JellyfishHalo({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}-jelly`} cx="0.5" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="#e4d4ff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#8a7ad8" stopOpacity="0.55" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="60" fill="none" stroke="#8af0ff" strokeOpacity="0.25" strokeWidth="5" />
      {JELLIES.map(({ x, y, s, turn }) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`} style={{ filter: "drop-shadow(0 0 3px #a8f4ff)" }}>
          <path d="M-5,6 C-6,12 -3,16 -5,22 M-1.6,7 C-1,13 -3,18 -1.4,24 M1.6,7 C1,13 3,18 1.4,24 M5,6 C6,12 3,16 5,22" fill="none" stroke="#c8f4ff" strokeOpacity="0.8" strokeWidth="0.7" strokeLinecap="round" />
          <path d="M-9,6 C-9,-3 -5,-8 0,-8 C5,-8 9,-3 9,6 C6,7.4 3,6 0,7.2 C-3,6 -6,7.4 -9,6 Z" fill={`url(#${id}-jelly)`} stroke="#f4ecff" strokeWidth="0.5" />
          <path d="M-4,1 C-3,-3 3,-3 4,1" fill="none" stroke="#c49cff" strokeOpacity="0.7" strokeWidth="0.8" />
        </g>
      ))}
    </>
  );
}

const COMPASS_TICKS = Array.from({ length: 64 }, (_, index) => index * 5.625);

function CompassDial({ id }: { id: string }) {
  return (
    <>
      <defs>
        <GoldGradient id={id} />
      </defs>
      <circle cx="50" cy="50" r="61" fill="none" stroke="#1a2a48" strokeWidth="10" />
      <circle cx="50" cy="50" r="56" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.4" />
      <circle cx="50" cy="50" r="66" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.6" />
      {COMPASS_TICKS.map((deg, index) => {
        const long = index % 4 === 0;
        const [x1, y1] = at(long ? 57 : 59.5, deg);
        const [x2, y2] = at(65, deg);
        return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e8c870" strokeWidth={long ? 0.9 : 0.4} />;
      })}
      {[0, 90, 180, 270].map((deg) => {
        const [x, y] = at(61, deg);
        return <path key={deg} d={`M${x},${y} m0,-3.2 l1.2,3.2 -1.2,3.2 -1.2,-3.2 Z`} transform={`rotate(${deg} ${x} ${y})`} fill="#fff1b8" />;
      })}
      <g transform="translate(50 -16)">
        <path d="M0,-6 C2.6,-3 3,0 0,3 C-3,0 -2.6,-3 0,-6 Z M0,3 C3,1 6,2 6.4,4.6 C4.6,3.6 2.4,4 0,5 C-2.4,4 -4.6,3.6 -6.4,4.6 C-6,2 -3,1 0,3 Z" fill={`url(#${id}-gold)`} stroke="#6a440c" strokeWidth="0.5" />
        <rect x="-4" y="4.6" width="8" height="1.6" rx="0.6" fill={`url(#${id}-gold)`} stroke="#6a440c" strokeWidth="0.4" />
      </g>
    </>
  );
}

const TENTACLES = [
  { d: "M14,112 C-8,96 -16,62 -4,36 C2,24 12,22 14,30 C15,36 9,38 7,34", suckers: [[2, 88], [-5, 70], [-6, 52], [-1, 38]] },
  { d: "M86,112 C108,96 116,62 104,36 C98,24 88,22 86,30 C85,36 91,38 93,34", suckers: [[98, 88], [105, 70], [106, 52], [101, 38]] },
  { d: "M30,120 C20,124 10,122 6,114 C4,110 8,106 11,109", suckers: [[20, 123], [10, 119]] },
] as const;

function KrakenGrasp({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-kraken`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9a6aba" />
          <stop offset="1" stopColor="#3a1450" />
        </linearGradient>
      </defs>
      {TENTACLES.map(({ d, suckers }) => (
        <g key={d}>
          <path d={d} fill="none" stroke="#14061e" strokeWidth="9" strokeLinecap="round" />
          <path d={d} fill="none" stroke={`url(#${id}-kraken)`} strokeWidth="7.4" strokeLinecap="round" />
          <path d={d} fill="none" stroke="#d8a8f0" strokeOpacity="0.35" strokeWidth="1.2" strokeLinecap="round" transform="translate(-1 -1)" />
          {suckers.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" fill="#f4d4f4" stroke="#a05aa8" strokeWidth="0.5" style={{ filter: "drop-shadow(0 0 1.5px #ffb8ff)" }} />
          ))}
        </g>
      ))}
    </>
  );
}

/**
 * A decoration drawn around (never over the middle of) a round avatar. The box extends 30% past
 * the avatar on every side; the avatar image itself is untouched.
 */
export function AvatarDecoration({ decoration, className }: { decoration: AvatarDecorationId; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg
      aria-hidden
      viewBox="-30 -30 160 160"
      className={cn("pointer-events-none absolute -inset-[30%] size-[160%] overflow-visible drop-shadow-[0_2px_3px_rgb(0_0_0/0.45)]", className)}
      data-decoration={decoration}
    >
      {decoration === "laurel-wreath" ? (
        <Laurel id={id} />
      ) : decoration === "orbit-ring" ? (
        <Orbit id={id} />
      ) : decoration === "vault-sigil" ? (
        <VaultSigil id={id} />
      ) : decoration === "archivist-quill" ? (
        <ArchivistQuill id={id} />
      ) : decoration === "champion-halo" ? (
        <ChampionHalo id={id} />
      ) : decoration === "armillary-sphere" ? (
        <ArmillarySphere id={id} />
      ) : decoration === "crescent-veil" ? (
        <CrescentVeil id={id} />
      ) : decoration === "sun-corona" ? (
        <SunCorona id={id} />
      ) : decoration === "thorn-circlet" ? (
        <ThornCirclet id={id} />
      ) : decoration === "rose-halo" ? (
        <RoseHalo id={id} />
      ) : decoration === "cathedral-halo" ? (
        <CathedralHalo id={id} />
      ) : decoration === "bubble-ring" ? (
        <BubbleRing id={id} />
      ) : decoration === "kelp-crown" ? (
        <KelpCrown id={id} />
      ) : decoration === "coral-wreath" ? (
        <CoralWreath />
      ) : decoration === "pearl-strand" ? (
        <PearlStrand id={id} />
      ) : decoration === "ship-wheel" ? (
        <ShipWheel id={id} />
      ) : decoration === "jellyfish-halo" ? (
        <JellyfishHalo id={id} />
      ) : decoration === "compass-dial" ? (
        <CompassDial id={id} />
      ) : decoration === "kraken-grasp" ? (
        <KrakenGrasp id={id} />
      ) : (
        <Crown id={id} />
      )}
    </svg>
  );
}
