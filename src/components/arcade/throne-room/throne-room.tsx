import type { CSSProperties, ReactNode } from "react";
import { Coins, Crown, ScrollText } from "lucide-react";
import type { CoinLeader, CoinLeaderboard } from "@/lib/gambling-stats";
import { cn } from "@/lib/utils";
import "./throne-room.css";

const fmt = (value: number) => value.toLocaleString("en");
/** 33,570,640 → "33.6M"; under 100,000 stays exact. */
function short(value: number) {
  if (value >= 1_000_000_000) return `${Number((value / 1_000_000_000).toFixed(value >= 10_000_000_000 ? 1 : 2))}B`;
  if (value >= 1_000_000) return `${Number((value / 1_000_000).toFixed(value >= 10_000_000 ? 1 : 2))}M`;
  if (value >= 100_000) return `${Math.round(value / 1_000)}K`;
  return fmt(value);
}

/** Deterministic 0–1 noise, so the room looks the same on the server and in the browser. */
const noise = (seed: number) => {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// --- Coin hoards ---------------------------------------------------------------------------------------

/**
 * A heap of coins: rows of coins seen edge-on, widest at the bottom. `size` (0–1) sets how tall the heap is, so a
 * bigger fortune gets a bigger pile.
 */
function CoinHeap({ size, seed, className }: { size: number; seed: number; className?: string }) {
  const rows = Math.max(2, Math.round(3 + size * 9));
  const coins: { x: number; y: number; tilt: number; shade: number }[] = [];
  for (let row = 0; row < rows; row += 1) {
    const span = 92 - (row / rows) * 74;
    const count = Math.max(1, Math.round(span / 9));
    for (let i = 0; i < count; i += 1) {
      const n = noise(seed * 97 + row * 13 + i);
      coins.push({
        x: 100 - span + (i + 0.5) * ((span * 2) / count) + (n - 0.5) * 5,
        y: 92 - row * 6.2 - noise(seed + row * 7 + i * 3) * 2.4,
        tilt: (n - 0.5) * 24,
        shade: noise(seed * 3 + row + i * 11),
      });
    }
  }
  return (
    <svg viewBox="0 0 200 100" className={cn("tr-heap", className)} aria-hidden preserveAspectRatio="xMidYMax meet">
      <defs>
        <linearGradient id={`tr-coin-${seed}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff2b0" />
          <stop offset="45%" stopColor="#ffcf4a" />
          <stop offset="100%" stopColor="#a8650a" />
        </linearGradient>
        <radialGradient id={`tr-heap-glow-${seed}`} cx="50%" cy="100%" r="60%">
          <stop offset="0%" stopColor="#ffcf4a" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffcf4a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="94" rx="98" ry="14" fill={`url(#tr-heap-glow-${seed})`} />
      {coins.map((coin, index) => (
        <g key={index} transform={`translate(${coin.x.toFixed(1)} ${coin.y.toFixed(1)}) rotate(${coin.tilt.toFixed(1)})`}>
          <ellipse rx="8" ry="3.4" cy="1.2" fill="#6b3a05" />
          <ellipse rx="8" ry="3.4" fill={`url(#tr-coin-${seed})`} opacity={0.82 + coin.shade * 0.18} />
          <ellipse rx="5" ry="1.9" fill="none" stroke="#fff6cc" strokeOpacity="0.55" strokeWidth="0.6" />
        </g>
      ))}
      {/* A few gems scattered in the gold. */}
      {[0, 1, 2].map((gem) => {
        const x = 40 + noise(seed + gem * 5) * 120;
        const y = 92 - noise(seed * 2 + gem) * rows * 4.5;
        const color = ["#ff4d6d", "#4c8dff", "#34d399"][gem];
        return <path key={gem} d={`M${x} ${y - 4} l3.5 4 -3.5 4.5 -3.5 -4.5 z`} fill={color} stroke="#fff" strokeOpacity="0.7" strokeWidth="0.6" className="tr-gem" style={{ "--d": `${gem * 1.3}s` } as CSSProperties} />;
      })}
    </svg>
  );
}

// --- The throne ------------------------------------------------------------------------------------------

function Throne() {
  return (
    <svg viewBox="0 0 240 300" className="tr-throne-art" aria-hidden>
      <defs>
        <linearGradient id="tr-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff1a8" />
          <stop offset="35%" stopColor="#f6c445" />
          <stop offset="70%" stopColor="#b97a12" />
          <stop offset="100%" stopColor="#ffe08a" />
        </linearGradient>
        <linearGradient id="tr-gold-dark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d99a22" />
          <stop offset="100%" stopColor="#6e3f06" />
        </linearGradient>
        <linearGradient id="tr-velvet" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b0173f" />
          <stop offset="100%" stopColor="#4a0619" />
        </linearGradient>
      </defs>
      {/* Back: a tall arch with spires. */}
      <path d="M44 150 L44 70 Q44 18 120 10 Q196 18 196 70 L196 150 Z" fill="url(#tr-gold)" />
      <path d="M58 150 L58 76 Q60 34 120 26 Q180 34 182 76 L182 150 Z" fill="url(#tr-velvet)" />
      <path d="M120 26 L120 150" stroke="#ffd36b" strokeOpacity="0.18" strokeWidth="2" />
      {[70, 95, 120, 145, 170].map((x) => <circle key={x} cx={x} cy={x === 120 ? 44 : 60 + Math.abs(120 - x) * 0.2} r="2.2" fill="#ffe08a" opacity="0.7" />)}
      {/* Spires and finials. */}
      <path d="M36 88 L44 40 L52 88 Z M188 88 L196 40 L204 88 Z" fill="url(#tr-gold-dark)" />
      <circle cx="44" cy="36" r="6" fill="url(#tr-gold)" />
      <circle cx="196" cy="36" r="6" fill="url(#tr-gold)" />
      {/* Crest with the great ruby. */}
      <path d="M104 18 L120 -2 L136 18 L130 30 L110 30 Z" fill="url(#tr-gold)" />
      <path d="M120 6 L129 17 L120 28 L111 17 Z" fill="#ff2e5a" stroke="#fff" strokeWidth="1.2" className="tr-gem" />
      {/* Seat and cushion. */}
      <path d="M30 150 Q30 140 40 140 L200 140 Q210 140 210 150 L210 176 L30 176 Z" fill="url(#tr-gold)" />
      <path d="M48 138 Q120 122 192 138 L192 152 Q120 140 48 152 Z" fill="url(#tr-velvet)" />
      {/* Armrests with lion-paw ends. */}
      <path d="M18 120 Q16 106 30 104 L52 104 L52 176 L22 176 Q14 176 14 166 Z" fill="url(#tr-gold-dark)" />
      <path d="M222 120 Q224 106 210 104 L188 104 L188 176 L218 176 Q226 176 226 166 Z" fill="url(#tr-gold-dark)" />
      <circle cx="26" cy="112" r="9" fill="url(#tr-gold)" />
      <circle cx="214" cy="112" r="9" fill="url(#tr-gold)" />
      <path d="M26 106 l5 6 -5 6.5 -5 -6.5 z M214 106 l5 6 -5 6.5 -5 -6.5 z" fill="#4c8dff" stroke="#fff" strokeWidth="0.8" />
      {/* Front apron and legs. */}
      <path d="M30 176 L210 176 L200 212 L40 212 Z" fill="url(#tr-gold-dark)" />
      <path d="M60 186 Q120 204 180 186" stroke="#ffe08a" strokeOpacity="0.6" strokeWidth="2" fill="none" />
      {[80, 120, 160].map((x, i) => <path key={x} d={`M${x} 184 l5 6 -5 6.5 -5 -6.5 z`} fill={["#34d399", "#ff2e5a", "#b384ff"][i]} stroke="#fff" strokeWidth="0.8" />)}
      <path d="M40 212 L34 262 L56 262 L60 212 Z M200 212 L206 262 L184 262 L180 212 Z" fill="url(#tr-gold)" />
      {/* Steps of the dais. */}
      <path d="M8 262 L232 262 L240 280 L0 280 Z" fill="#3a1a3d" />
      <path d="M8 262 L232 262" stroke="#ffd36b" strokeOpacity="0.5" strokeWidth="2" />
      <path d="M0 280 L240 280 L240 300 L0 300 Z" fill="#26102a" />
      <path d="M90 262 L150 262 L156 300 L84 300 Z" fill="url(#tr-velvet)" opacity="0.9" />
    </svg>
  );
}

function FloatingCrown() {
  return (
    <svg viewBox="0 0 80 52" className="tr-crown" aria-hidden>
      <defs>
        <linearGradient id="tr-crown-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff4b8" />
          <stop offset="55%" stopColor="#f6c445" />
          <stop offset="100%" stopColor="#a8650a" />
        </linearGradient>
      </defs>
      <path d="M6 40 L2 12 L22 26 L40 4 L58 26 L78 12 L74 40 Z" fill="url(#tr-crown-gold)" stroke="#fff3c4" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="6" y="40" width="68" height="9" rx="2" fill="url(#tr-crown-gold)" stroke="#fff3c4" strokeWidth="1" />
      {[[2, 12], [40, 4], [78, 12]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.6" fill="#ffe9a0" stroke="#fff" strokeWidth="0.8" />)}
      <path d="M40 30 l5 6 -5 6 -5 -6 z" fill="#ff2e5a" stroke="#fff" strokeWidth="0.8" />
      <circle cx="22" cy="44.5" r="2.4" fill="#4c8dff" />
      <circle cx="58" cy="44.5" r="2.4" fill="#34d399" />
    </svg>
  );
}

// --- The room --------------------------------------------------------------------------------------------

/** Falling coins and gold dust: fixed positions from `noise`, so the room renders the same everywhere. */
function Atmosphere() {
  return (
    <div aria-hidden className="tr-atmosphere">
      {Array.from({ length: 16 }, (_, i) => (
        <span
          key={`coin-${i}`}
          className="tr-falling-coin"
          style={{ "--x": `${(noise(i + 1) * 96 + 2).toFixed(1)}%`, "--delay": `${(noise(i + 40) * -14).toFixed(2)}s`, "--dur": `${(9 + noise(i + 80) * 7).toFixed(2)}s`, "--spin": `${(1.2 + noise(i + 7) * 1.6).toFixed(2)}s`, "--scale": (0.55 + noise(i + 3) * 0.7).toFixed(2) } as CSSProperties}
        />
      ))}
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={`dust-${i}`}
          className="tr-dust"
          style={{ "--x": `${(noise(i + 200) * 100).toFixed(1)}%`, "--y": `${(noise(i + 300) * 100).toFixed(1)}%`, "--delay": `${(noise(i + 400) * -6).toFixed(2)}s`, "--dur": `${(3 + noise(i + 500) * 4).toFixed(2)}s` } as CSSProperties}
        />
      ))}
    </div>
  );
}

function Torch({ side }: { side: "left" | "right" }) {
  return (
    <div aria-hidden className="tr-torch" data-side={side}>
      <span className="tr-torch-glow" />
      <span className="tr-flame" />
      <span className="tr-flame tr-flame-inner" />
      <span className="tr-torch-stem" />
    </div>
  );
}

function Banner({ side }: { side: "left" | "right" }) {
  return (
    <svg viewBox="0 0 60 150" aria-hidden className="tr-banner" data-side={side}>
      <rect x="2" y="0" width="56" height="6" rx="3" fill="#f6c445" />
      <path d="M6 6 L54 6 L54 140 L30 124 L6 140 Z" fill={side === "left" ? "#7a1030" : "#3b1a6b"} />
      <path d="M10 6 L10 132 M50 6 L50 132" stroke="#f6c445" strokeOpacity="0.7" strokeWidth="1.5" />
      <path d="M18 54 L22 34 L30 44 L38 34 L42 54 Z" fill="#f6c445" />
      <circle cx="30" cy="74" r="9" fill="none" stroke="#f6c445" strokeWidth="1.5" />
      <path d="M30 68 l4 6 -4 6 -4 -6 z" fill="#f6c445" />
    </svg>
  );
}

// --- Royals and the ledger ----------------------------------------------------------------------------------

const TITLES = ["The Sovereign", "The Grand Duke", "The High Treasurer"];
const METALS = ["gold", "silver", "bronze"] as const;

function Royal({ entry, place, top }: { entry: CoinLeader; place: 0 | 1 | 2; top: number }) {
  const king = place === 0;
  return (
    <figure className="tr-royal" data-place={place + 1} data-metal={METALS[place]} data-you={entry.you || undefined}>
      {king ? (
        <div className="tr-throne">
          <FloatingCrown />
          <Throne />
          <figcaption className="tr-plaque tr-plaque-king">
            <span className="tr-title">{TITLES[0]}</span>
            <span className="tr-name">{entry.name}{entry.you ? <span className="tr-you">you</span> : null}</span>
            <span className="tr-fortune" title={`${fmt(entry.balance)} coins`}>
              <Coins aria-hidden className="size-5" />
              {fmt(entry.balance)}
            </span>
          </figcaption>
        </div>
      ) : (
        <div className="tr-pedestal-wrap">
          <CoinHeap size={top > 0 ? Math.min(1, entry.balance / top) * 0.8 : 0.2} seed={place + 3} className="tr-pedestal-heap" />
          <div className="tr-pedestal">
            <span className="tr-rank">{place + 1}</span>
          </div>
          <figcaption className="tr-plaque">
            <span className="tr-title">{TITLES[place]}</span>
            <span className="tr-name">{entry.name}{entry.you ? <span className="tr-you">you</span> : null}</span>
            <span className="tr-fortune" title={`${fmt(entry.balance)} coins`}>
              <Coins aria-hidden className="size-4" />
              {short(entry.balance)}
            </span>
          </figcaption>
        </div>
      )}
    </figure>
  );
}

function LedgerRow({ entry, top }: { entry: CoinLeader; top: number }) {
  const share = top > 0 ? Math.max(2, (entry.balance / top) * 100) : 0;
  return (
    <li className="tr-ledger-row" data-you={entry.you || undefined} aria-current={entry.you ? "true" : undefined}>
      <span className="tr-ledger-rank">{entry.rank}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate font-semibold text-[#fff1cf]">{entry.name}</span>
          {entry.you ? <span className="tr-you">you</span> : null}
        </span>
        <span className="tr-ledger-bar" aria-hidden><span style={{ width: `${share}%` }} /></span>
      </span>
      <span className="tr-ledger-coins">
        <Coins aria-hidden className="size-3.5" />
        {fmt(entry.balance)}
      </span>
    </li>
  );
}

function YourHoard({ board }: { board: CoinLeaderboard }) {
  const you = board.you;
  let line: ReactNode;
  if (!you) line = "You have no coins yet. Win some in the Arcade and claim your place in the hall.";
  else if (you.rank === 1) line = "The throne is yours. Guard your hoard well.";
  else {
    const above = board.top.find((entry) => entry.rank === you.rank - 1);
    line = above ? <>{fmt(above.balance - you.balance + 1)} more coins and you overtake <strong className="text-[#ffe08a]">{above.name}</strong> for rank {above.rank}.</> : <>Keep collecting to climb the ranks.</>;
  }
  return (
    <section aria-labelledby="tr-yours" className="tr-yours">
      <span aria-hidden className="tr-yours-icon"><Crown className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <h2 id="tr-yours" className="text-xs font-bold tracking-[0.2em] text-[#e8c77a] uppercase">Your hoard</h2>
        <p className="mt-0.5 text-2xl font-black tabular-nums text-[#fff1cf]">
          {you ? fmt(you.balance) : "0"} <span className="text-sm font-semibold text-[#e8c77a]">coins</span>
          {you ? <span className="ml-2 align-middle text-sm font-bold text-[#e8c77a]">· rank {you.rank} of {fmt(board.players)}</span> : null}
        </p>
        <p className="mt-1 text-sm text-[#e9d9b8]/80">{line}</p>
      </div>
    </section>
  );
}

/** The Throne Room: the richest players by the coins in their wallet right now. */
export function ThroneRoom({ board }: { board: CoinLeaderboard }) {
  const [first, second, third] = board.top;
  const top = first?.balance ?? 0;
  const rest = board.top.slice(3);
  const youOutside = board.you && !board.top.some((entry) => entry.you) ? board.you : null;
  const treasury = board.top.reduce((sum, entry) => sum + entry.balance, 0);

  return (
    <div className="tr-room">
      <div aria-hidden className="tr-vault" />
      <Atmosphere />

      <header className="tr-hero">
        <Banner side="left" />
        <div className="tr-hero-text">
          <p className="tr-kicker"><Crown aria-hidden className="size-3.5" />The Throne Room</p>
          <h1 className="tr-heading">Who holds the most coins?</h1>
          <p className="tr-sub">The richest players in Amethyst, ranked by the coins in their wallet right now. Every coin counts, however it was won.</p>
        </div>
        <Banner side="right" />
      </header>

      {first ? (
        <section aria-label="The three richest players" className="tr-dais">
          <Torch side="left" />
          <div className="tr-court">
            {second ? <Royal entry={second} place={1} top={top} /> : <div />}
            <Royal entry={first} place={0} top={top} />
            {third ? <Royal entry={third} place={2} top={top} /> : <div />}
          </div>
          <Torch side="right" />
          <div aria-hidden className="tr-floor">
            <CoinHeap size={1} seed={11} className="tr-floor-heap tr-floor-left" />
            <CoinHeap size={0.75} seed={12} className="tr-floor-heap tr-floor-right" />
            <CoinHeap size={0.5} seed={13} className="tr-floor-heap tr-floor-mid" />
          </div>
        </section>
      ) : (
        <p className="tr-empty">The hall stands empty. Win coins in the Arcade to take the throne.</p>
      )}

      <div className="tr-lower">
        <YourHoard board={board} />

        {rest.length || youOutside ? (
          <section aria-labelledby="tr-ledger" className="tr-ledger">
            <h2 id="tr-ledger" className="tr-ledger-title"><ScrollText aria-hidden className="size-4" />The Royal Ledger</h2>
            <ol className="tr-ledger-list">
              {rest.map((entry) => <LedgerRow key={entry.rank} entry={entry} top={top} />)}
              {youOutside ? (
                <>
                  <li aria-hidden className="tr-ledger-gap">⋯</li>
                  <LedgerRow entry={youOutside} top={top} />
                </>
              ) : null}
            </ol>
          </section>
        ) : null}

        <p className="tr-footnote">
          {fmt(board.players)} {board.players === 1 ? "player holds" : "players hold"} coins · the top {board.top.length} hold {fmt(treasury)} between them. Balances are live: spend or win, and your place moves.
        </p>
      </div>
    </div>
  );
}
