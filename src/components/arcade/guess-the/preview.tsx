"use client";

import "./guess-the.css";
import { useEffect, useState } from "react";
import { Check, Flag, Send, Trophy } from "lucide-react";
import type { GameLook } from "@/lib/game-cosmetics";
import type { MotionLevel } from "@/lib/preferences";
import { CelebrationFx, GuessFx, RevealFx, guessTheAttributes, guessTheLook } from "./look";

/**
 * Guess The ...'s shop preview: a small Guess the Flag round built from the game's own classes, on the equipped
 * scene and art style. It loops through a typed guess, the lock-in (guess effect), the answer (reveal effect) and the
 * result card (celebration), so every category shows as it does in play. With effects off it holds on the answer
 * and the result.
 */

/** prompt, lock-in, answer, answer, result, result, result */
const CYCLE = 7;
const GUESS_BEAT = 1;
const REVEAL_BEAT = 2;
const RESULT_BEAT = 4;

/** France's flag, drawn to its official proportions and colours. */
function Tricolour() {
  return (
    <svg viewBox="0 0 3 2" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="1" height="2" fill="#002654" />
      <rect x="1" width="1" height="2" fill="#ffffff" />
      <rect x="2" width="1" height="2" fill="#ce1126" />
    </svg>
  );
}

function MiniRing({ score }: { score: number }) {
  const r = 34;
  const length = 2 * Math.PI * r;
  return (
    <div className="relative grid size-16 shrink-0 place-items-center">
      <svg viewBox="0 0 84 84" className="gt-ring absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="42" cy="42" r={r} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="8" className="text-foreground" />
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--gt-a)" strokeWidth="8" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - score / 100)} />
      </svg>
      <span className="relative text-lg font-extrabold tabular-nums">{score}</span>
    </div>
  );
}

export function GuessThePreview({ look: equipped, effects }: { look: GameLook; effects: MotionLevel }) {
  const look = guessTheLook(equipped);
  const still = effects === "off";
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (still) return;
    const id = window.setInterval(() => setTick((current) => current + 1), 1100);
    return () => window.clearInterval(id);
  }, [still]);

  const beat = tick % CYCLE;
  const loop = Math.floor(tick / CYCLE);
  // Each effect replays once per loop, from its beat on (a new key every loop).
  const pulseFrom = (start: number) => (beat >= start ? loop + 1 : 0);
  const pulses = { guess: pulseFrom(GUESS_BEAT), reveal: pulseFrom(REVEAL_BEAT), result: pulseFrom(RESULT_BEAT) };
  const step = still ? RESULT_BEAT : beat;
  const revealed = step >= REVEAL_BEAT;
  const result = step >= RESULT_BEAT;
  const pips = ["good", "good", "bad", revealed ? "good" : "current", "todo", "todo"];

  return (
    <div data-game-skin="guess-the" className="gtp mx-auto w-full max-w-[26rem] rounded-xl p-3" role="img" aria-label="Live preview of the selected look">
      <div data-motion={effects} data-gt-mode="flag" {...guessTheAttributes(look)} className="relative isolate flex flex-col gap-2.5">
        <div className="gt-hud">
          <span className="gt-mode-badge">
            <span aria-hidden>
              <Flag className="size-3.5" />
            </span>
            Guess the Flag
          </span>
          <ol className="gt-pips">
            {pips.map((state, k) => (
              <li key={k} className="gt-pip" data-state={state} />
            ))}
          </ol>
        </div>

        <div className="relative">
          <section className="gt-card gt-card-hero flex flex-col items-center gap-3 px-4 pt-4 pb-4">
            <p className="gt-display text-center text-xl">
              Whose flag <span className="gt-gradient-text">is this?</span>
            </p>
            <div className="gt-flag-frame mx-auto">
              <span aria-hidden className="gt-flag-pole" />
              <div className="gt-flag gtp-flag">
                <Tricolour />
              </div>
            </div>
            {revealed ? (
              <div key={`answer-${pulses.reveal}`} data-tone="good" className="gt-answer gt-reveal-target gt-pop flex flex-col items-center gap-1">
                <span className="gt-verdict">
                  <Check aria-hidden className="size-3.5" />
                  +10 Correct!
                </span>
                <p className="gt-display text-2xl">France</p>
              </div>
            ) : (
              <div className="flex w-full items-center gap-2">
                <span className="gt-field flex-1 text-center text-sm">{step === 0 ? "Fra" : "France"}</span>
                <span className="gt-go inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold">
                  <Send aria-hidden className="size-3.5" />
                  Lock it in
                </span>
              </div>
            )}
          </section>
          <GuessFx kind={look.guess} pulse={still ? 0 : pulses.guess} />
          <RevealFx kind={look.reveal} pulse={still ? 0 : pulses.reveal} />
        </div>

        <section className="gt-card gt-card-hero relative flex items-center gap-3 overflow-hidden p-3" data-dim={result ? undefined : ""}>
          {result && look.celebration && !still ? <CelebrationFx key={pulses.result} kind={look.celebration} /> : null}
          <MiniRing score={result ? 82 : 0} />
          <div className="min-w-0 flex-1">
            <p className="gt-kicker">Round complete</p>
            <p className="gt-display text-xl">
              <span className="gt-gradient-text">{result ? "Globetrotter!" : "…"}</span>
            </p>
          </div>
          <span className="gt-chip">
            <Trophy aria-hidden className="size-3" />
            Best 82
          </span>
        </section>
      </div>
    </div>
  );
}
