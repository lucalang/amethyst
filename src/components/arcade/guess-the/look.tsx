"use client";

import type { CSSProperties, ReactNode } from "react";
import type { GameLook } from "@/lib/game-cosmetics";
import { lookAttributes } from "../puzzle-looks";
import "./cosmetics.css";
import "./styles.css";

/**
 * Guess The ...'s cosmetics, shared by every mode. Scenes and art styles are CSS keyed on the `data-look-<category>`
 * attributes each mode spreads on its root (see cosmetics.css and styles.css); this file holds the markup of the one-shot effects:
 * the guess effect (when a guess is locked in), the reveal effect (when the real answer arrives) and the result
 * celebration. Effects are overlays that never take pointer events, are hidden with effects off or reduced motion,
 * and never change a flag, chart, size, price, answer or score.
 */

export const GUESS_THE_LOOKS = {
  scene: ["detectives-desk", "retro-diner", "tv-studio", "carnival-midway", "mission-control", "greenhouse", "map-room", "neon-alley", "observatory", "snow-globe"],
  guess: ["rubber-stamp", "dart-throw", "typewriter", "camera-flash", "vault-dial", "buzzer", "lightning", "comet", "magnifier", "hologram-scan"],
  reveal: ["ink-bloom", "split-flap", "stage-curtain", "scratch-card", "polaroid", "clockwork-iris", "sandstorm", "hologram", "envelope", "constellation"],
  celebration: ["mini-fireworks", "ticker-tape", "balloon-drop", "golden-trophy", "paper-cranes", "stadium-wave", "champagne", "northern-lights", "disco-ball", "rocket-launch"],
  style: ["blueprint", "pop-comic", "field-journal", "swiss-poster", "synthwave"],
} as const;

type Looks = typeof GUESS_THE_LOOKS;
export type GuessTheLook = { [K in keyof Looks]: Looks[K][number] | undefined };
export type GuessKind = Looks["guess"][number];
export type RevealKind = Looks["reveal"][number];
export type CelebrationKind = Looks["celebration"][number];

/** The equipped slugs this renderer knows; anything else falls back to the default. */
export function guessTheLook(look: GameLook): GuessTheLook {
  const pick = <K extends keyof Looks>(key: K) => ((GUESS_THE_LOOKS[key] as readonly string[]).includes(look[key] ?? "") ? (look[key] as Looks[K][number]) : undefined);
  return { scene: pick("scene"), guess: pick("guess"), reveal: pick("reveal"), celebration: pick("celebration"), style: pick("style") };
}

/** The attributes a Guess The ... root carries so scenes and styles apply (see cosmetics.css). */
export function guessTheAttributes(look: GuessTheLook): Record<string, string> {
  const equipped: GameLook = {};
  for (const [category, slug] of Object.entries(look)) if (slug) equipped[category] = slug;
  return { "data-gt-look": "", ...lookAttributes(equipped) };
}

type Vars = CSSProperties & Record<`--${string}`, string | number>;
const range = (count: number) => Array.from({ length: count }, (_, k) => k);
/** A cheap, stable pseudo-random number in [0, 1) for particle k. */
const rand = (k: number, salt = 1) => {
  const x = Math.sin(k * 12.9898 * salt + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
/** Particles past the first `keep` are dropped at the subtle effects level (data-extra). */
const extra = (k: number, keep: number) => (k >= keep ? { "data-extra": "" } : {});

function Overlay({ type, kind, children }: { type: "guess" | "reveal" | "celebrate"; kind: string; children: ReactNode }) {
  return (
    <span aria-hidden className="gtx" data-gtx={type} data-kind={kind}>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------------------------------ Guess effects */

function guessMarkup(kind: GuessKind): ReactNode {
  switch (kind) {
    case "rubber-stamp":
      return (
        <span className="gtx-c">
          <b className="gtx-stamp">Locked in</b>
          {range(8).map((k) => (
            <i key={k} className="gtx-ink" style={{ "--a": `${k * 45 + rand(k) * 30}deg`, "--d": `${60 + rand(k, 2) * 50}px`, "--s": `${4 + rand(k, 3) * 7}px` } as Vars} />
          ))}
        </span>
      );
    case "dart-throw":
      return (
        <span className="gtx-c">
          <span className="gtx-board" />
          <span className="gtx-dart-path">
            <span className="gtx-dart" />
          </span>
        </span>
      );
    case "typewriter":
      return (
        <span className="gtx-c">
          <span className="gtx-paper">
            <span className="gtx-type">Guess filed.</span>
          </span>
          <span className="gtx-carriage" />
        </span>
      );
    case "camera-flash":
      return (
        <>
          <span className="gtx-flash" />
          <span className="gtx-c">
            <span className="gtx-shutter">
              {range(6).map((k) => (
                <i key={k} style={{ "--k": k } as Vars} />
              ))}
            </span>
          </span>
        </>
      );
    case "vault-dial":
      return (
        <span className="gtx-c">
          <span className="gtx-dial">
            <span className="gtx-dial-face" />
            <span className="gtx-dial-knob" />
          </span>
          <span className="gtx-dial-bolt" />
          <span className="gtx-dial-click">click</span>
        </span>
      );
    case "buzzer":
      return (
        <span className="gtx-c">
          {range(3).map((k) => (
            <i key={k} className="gtx-buzz-ring" style={{ "--k": k } as Vars} />
          ))}
          <span className="gtx-buzzer">
            <span className="gtx-buzzer-cap" />
            <span className="gtx-buzzer-base" />
          </span>
        </span>
      );
    case "lightning":
      return (
        <>
          <span className="gtx-flash gtx-flash-cold" />
          <svg className="gtx-bolt" viewBox="0 0 100 200" preserveAspectRatio="none">
            <path d="M58 0 L40 70 L60 72 L34 140 L52 142 L30 200" pathLength={1} />
            <path d="M40 70 L22 96 M60 72 L76 104" pathLength={1} className="gtx-bolt-fork" />
          </svg>
        </>
      );
    case "comet":
      return (
        <>
          <span className="gtx-comet" />
          {range(14).map((k) => (
            <i key={k} className="gtx-glitter" {...extra(k, 7)} style={{ "--x": `${8 + k * 6.4}%`, "--y": `${78 - k * 4.6 + rand(k) * 8}%`, "--t": `${0.08 + k * 0.035}s` } as Vars} />
          ))}
        </>
      );
    case "magnifier":
      return (
        <span className="gtx-c">
          <span className="gtx-lens">
            <span className="gtx-lens-glass" />
            <span className="gtx-lens-handle" />
          </span>
        </span>
      );
    case "hologram-scan":
      return (
        <>
          <span className="gtx-grid" />
          <span className="gtx-laser" />
          <span className="gtx-c">
            <span className="gtx-readout">Guess verified ✓</span>
          </span>
        </>
      );
  }
}

/** Plays once each time `pulse` changes (a guess was locked in). */
export function GuessFx({ kind, pulse }: { kind: GuessKind | undefined; pulse: number }) {
  if (!kind || pulse === 0) return null;
  return (
    <Overlay key={pulse} type="guess" kind={kind}>
      {guessMarkup(kind)}
    </Overlay>
  );
}

/* ------------------------------------------------------------------------------------------ Reveal effects */

const STARS = [
  [14, 30],
  [30, 18],
  [47, 34],
  [62, 16],
  [78, 28],
  [88, 52],
  [70, 70],
] as const;

function revealMarkup(kind: RevealKind): ReactNode {
  switch (kind) {
    case "ink-bloom":
      return range(6).map((k) => (
        <i key={k} className="gtx-blot" {...extra(k, 4)} style={{ "--x": `${20 + rand(k) * 60}%`, "--y": `${22 + rand(k, 2) * 56}%`, "--s": `${38 + rand(k, 3) * 40}%`, "--t": `${k * 0.06}s` } as Vars} />
      ));
    case "split-flap":
      return (
        <span className="gtx-flaps">
          {range(8).map((k) => (
            <i key={k} style={{ "--k": k } as Vars}>
              <b />
            </i>
          ))}
        </span>
      );
    case "stage-curtain":
      return (
        <>
          <span className="gtx-curtain gtx-curtain-l" />
          <span className="gtx-curtain gtx-curtain-r" />
          <span className="gtx-valance" />
        </>
      );
    case "scratch-card":
      return (
        <>
          {range(6).map((k) => (
            <i key={k} className="gtx-foil" style={{ "--k": k, "--top": `${(k * 100) / 6}%` } as Vars} />
          ))}
          <span className="gtx-coin" />
        </>
      );
    case "polaroid":
      return (
        <>
          <span className="gtx-flash" />
          <span className="gtx-frame" />
        </>
      );
    case "clockwork-iris":
      return (
        <>
          <span className="gtx-iris" />
          <span className="gtx-gear gtx-gear-a" />
          <span className="gtx-gear gtx-gear-b" />
        </>
      );
    case "sandstorm":
      return (
        <>
          <span className="gtx-haze" />
          {range(22).map((k) => (
            <i key={k} className="gtx-grain" {...extra(k, 11)} style={{ "--y": `${rand(k) * 100}%`, "--t": `${rand(k, 2) * 0.5}s`, "--s": `${2 + rand(k, 3) * 3}px` } as Vars} />
          ))}
        </>
      );
    case "hologram":
      return (
        <>
          <span className="gtx-scanlines" />
          <span className="gtx-holo-sweep" />
        </>
      );
    case "envelope":
      return (
        <span className="gtx-envelope">
          <span className="gtx-env-card" />
          <span className="gtx-env-body" />
          <span className="gtx-env-flap" />
        </span>
      );
    case "constellation":
      return (
        <>
          <svg className="gtx-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline points={STARS.map(([x, y]) => `${x},${y}`).join(" ")} pathLength={1} vectorEffect="non-scaling-stroke" />
          </svg>
          {STARS.map(([x, y], k) => (
            <i key={k} className="gtx-star" style={{ "--x": `${x}%`, "--y": `${y}%`, "--t": `${k * 0.09}s` } as Vars} />
          ))}
        </>
      );
  }
}

/** Plays once each time `pulse` changes (an answer was revealed). The answer itself also enters in the effect's way. */
export function RevealFx({ kind, pulse }: { kind: RevealKind | undefined; pulse: number }) {
  if (!kind || pulse === 0) return null;
  return (
    <Overlay key={pulse} type="reveal" kind={kind}>
      {revealMarkup(kind)}
    </Overlay>
  );
}

/* ------------------------------------------------------------------------------------------ Celebrations */

const PARTY = ["#fbbf24", "#f472b6", "#38bdf8", "#34d399", "#a78bfa", "#fb7185"];

function Crane() {
  return (
    <svg viewBox="0 0 60 40" className="gtx-crane-art">
      <path d="M2 24 L22 20 L30 26 L58 8 L36 28 L30 34 Z" fill="#fff7ed" />
      <path className="gtx-wing" d="M22 20 L30 2 L36 24 Z" fill="#fde68a" />
      <path d="M30 26 L36 28 L30 34 Z" fill="#fcd34d" />
    </svg>
  );
}

function celebrationMarkup(kind: CelebrationKind): ReactNode {
  switch (kind) {
    case "mini-fireworks":
      return range(3).map((b) => (
        <span key={b} className="gtx-firework" {...extra(b, 2)} style={{ "--x": `${22 + b * 28}%`, "--y": `${30 + (b % 2) * 14}%`, "--t": `${b * 0.45}s`, "--c": PARTY[b * 2] } as Vars}>
          <b className="gtx-trail" />
          {range(12).map((k) => (
            <i key={k} style={{ "--a": `${k * 30}deg` } as Vars} />
          ))}
        </span>
      ));
    case "ticker-tape":
      return range(18).map((k) => (
        <i key={k} className="gtx-tape" {...extra(k, 10)} style={{ "--x": `${rand(k) * 96}%`, "--t": `${rand(k, 2) * 0.9}s`, "--c": PARTY[k % PARTY.length], "--r": `${-40 + rand(k, 3) * 80}deg`, "--h": `${26 + rand(k, 4) * 30}px` } as Vars} />
      ));
    case "balloon-drop":
      return range(10).map((k) => (
        <i key={k} className="gtx-balloon" {...extra(k, 6)} style={{ "--x": `${6 + k * 9.4 + rand(k) * 4}%`, "--t": `${rand(k, 2) * 0.7}s`, "--c": PARTY[k % PARTY.length], "--s": `${0.8 + rand(k, 3) * 0.45}` } as Vars} />
      ));
    case "golden-trophy":
      return (
        <span className="gtx-c">
          <span className="gtx-rays" />
          <svg viewBox="0 0 64 72" className="gtx-trophy">
            <defs>
              <linearGradient id="gtx-gold" x1="0" x2="1">
                <stop offset="0" stopColor="#b45309" />
                <stop offset="0.45" stopColor="#fde68a" />
                <stop offset="1" stopColor="#d97706" />
              </linearGradient>
            </defs>
            <path d="M14 6 H50 V22 Q50 42 32 46 Q14 42 14 22 Z" fill="url(#gtx-gold)" />
            <path d="M14 12 H4 Q4 30 16 32 M50 12 H60 Q60 30 48 32" fill="none" stroke="url(#gtx-gold)" strokeWidth="4" />
            <rect x="28" y="46" width="8" height="10" fill="#d97706" />
            <rect x="18" y="56" width="28" height="10" rx="2" fill="url(#gtx-gold)" />
            <path d="M32 14 L34.5 20 L41 20.5 L36 24.5 L37.5 31 L32 27.5 L26.5 31 L28 24.5 L23 20.5 L29.5 20 Z" fill="#fff7ed" opacity="0.9" />
          </svg>
        </span>
      );
    case "paper-cranes":
      return range(6).map((k) => (
        <span key={k} className="gtx-crane" {...extra(k, 4)} style={{ "--y": `${12 + k * 12 + rand(k) * 6}%`, "--t": `${k * 0.18}s`, "--s": `${0.7 + rand(k, 2) * 0.6}` } as Vars}>
          <Crane />
        </span>
      ));
    case "stadium-wave":
      return (
        <>
          <span className="gtx-crowd">
            {range(26).map((k) => (
              <i key={k} style={{ "--k": k, "--c": PARTY[k % PARTY.length] } as Vars} />
            ))}
          </span>
          {range(7).map((k) => (
            <b key={k} className="gtx-camflash" {...extra(k, 4)} style={{ "--x": `${8 + rand(k) * 84}%`, "--y": `${62 + rand(k, 2) * 22}%`, "--t": `${0.3 + rand(k, 3) * 1.6}s` } as Vars} />
          ))}
        </>
      );
    case "champagne":
      return (
        <>
          <b className="gtx-cork" />
          {range(22).map((k) => (
            <i key={k} className="gtx-bubble" {...extra(k, 12)} style={{ "--x": `${44 + (rand(k) - 0.5) * 34}%`, "--t": `${0.2 + rand(k, 2) * 1.2}s`, "--s": `${4 + rand(k, 3) * 8}px`, "--w": `${(rand(k, 4) - 0.5) * 40}px` } as Vars} />
          ))}
        </>
      );
    case "northern-lights":
      return (
        <>
          {range(3).map((k) => (
            <i key={k} className="gtx-aurora" style={{ "--k": k } as Vars} />
          ))}
          {range(12).map((k) => (
            <b key={k} className="gtx-sparkle" {...extra(k, 6)} style={{ "--x": `${rand(k) * 100}%`, "--y": `${rand(k, 2) * 60}%`, "--t": `${0.4 + rand(k, 3) * 1.4}s` } as Vars} />
          ))}
        </>
      );
    case "disco-ball":
      return (
        <>
          <span className="gtx-spots">
            {range(12).map((k) => (
              <i key={k} {...extra(k, 6)} style={{ "--a": `${k * 30}deg`, "--d": `${80 + (k % 3) * 45}px`, "--c": PARTY[k % PARTY.length] } as Vars} />
            ))}
          </span>
          <span className="gtx-disco" />
        </>
      );
    case "rocket-launch":
      return (
        <>
          {range(8).map((k) => (
            <i key={k} className="gtx-smoke" {...extra(k, 5)} style={{ "--x": `${50 + (k - 3.5) * 5}%`, "--t": `${0.1 + k * 0.05}s`, "--w": `${(k - 3.5) * 14}px` } as Vars} />
          ))}
          <span className="gtx-rocket">
            <svg viewBox="0 0 30 60">
              <path d="M15 2 Q26 16 24 40 H6 Q4 16 15 2 Z" fill="#e2e8f0" />
              <circle cx="15" cy="22" r="5" fill="#38bdf8" stroke="#334155" strokeWidth="2" />
              <path d="M6 32 L0 46 L6 44 Z M24 32 L30 46 L24 44 Z" fill="#f43f5e" />
              <path className="gtx-flame" d="M9 40 Q15 62 21 40 Z" fill="#fbbf24" />
            </svg>
          </span>
          <span className="gtx-starburst">
            {range(10).map((k) => (
              <i key={k} style={{ "--a": `${k * 36}deg`, "--c": PARTY[k % PARTY.length] } as Vars} />
            ))}
          </span>
        </>
      );
  }
}

/** The equipped result celebration; plays once when mounted. */
export function CelebrationFx({ kind }: { kind: CelebrationKind }) {
  return (
    <Overlay type="celebrate" kind={kind}>
      {celebrationMarkup(kind)}
    </Overlay>
  );
}
