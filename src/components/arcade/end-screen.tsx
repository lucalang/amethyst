"use client";

import "./end-screen.css";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CoinReward, type CoinState } from "./coin-reward";
import { useArcade } from "./arcade-context";

const COUNT_MS = 850;
const plain = (value: number) => value.toLocaleString("en");

/** Counts from 0 to `value`, easing out; shows it at once when motion is off. */
function useCountUp(value: number, animate: boolean) {
  const [progress, setProgress] = useState(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) return;
    let frame = 0;
    const began = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - began) / COUNT_MS);
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate]);
  return animate ? Math.round(value * progress) : value;
}

export type EndFact = { label: string; value: ReactNode };

/**
 * The result of a finished run, shared by the games: the score counts up, a bar shows how it compares with the
 * best before this run, then a few facts, the coins and one clear next step. It wears the game's own colors.
 * Taps outside its buttons reach the game underneath, so "tap to play again" still works.
 */
export function EndScreen({
  title,
  score,
  label = "Score",
  format = plain,
  before,
  improved,
  lowerIsBetter = false,
  facts = [],
  note,
  coins,
  actions,
  placement = "cover",
}: {
  title: ReactNode;
  score: number;
  label?: string;
  format?: (value: number) => string;
  /** The best before this run; null when there is none to compare with. */
  before: number | null;
  /** Whether this run set a new best, when the game decides it itself. */
  improved?: boolean;
  lowerIsBetter?: boolean;
  facts?: EndFact[];
  note?: ReactNode;
  coins?: CoinState;
  actions?: ReactNode;
  /** Over the playfield, along its bottom edge (keeps the board visible), or below the board. */
  placement?: "cover" | "dock" | "inline";
}) {
  const { effects, play } = useArcade();
  const animate = effects !== "off";
  const shown = useCountUp(score, animate);
  const previous = before !== null && before > 0 ? before : null;
  const isBest = improved ?? (score > 0 && (previous === null || (lowerIsBetter ? score < previous : score > previous)));

  // The fanfare lands with the "New best" badge, after the game's own ending sound.
  useEffect(() => {
    if (!isBest) return;
    const id = window.setTimeout(() => play("record"), animate ? COUNT_MS : 400);
    return () => window.clearTimeout(id);
  }, [isBest, animate, play]);

  const gap = previous === null ? 0 : Math.abs(score - previous);
  const close = previous !== null && gap > 0 && gap <= Math.max(1, previous * 0.1);
  const comparison =
    previous === null
      ? isBest
        ? "Your first best. Now beat it."
        : null
      : isBest
        ? `${format(gap)} ${lowerIsBetter ? "faster" : "more"} than your old best, ${format(previous)}`
        : gap === 0
          ? `Level with your best, ${format(previous)}`
          : `${close ? "So close! " : ""}${format(gap)} ${lowerIsBetter ? "slower than" : "short of"} your best, ${format(previous)}`;
  const race = previous !== null && !lowerIsBetter;

  return (
    <div className="end-screen" data-placement={placement} data-best={isBest || undefined} data-still={animate ? undefined : ""}>
      <section className="end-card" role="status">
        {isBest && effects === "full" ? (
          <span aria-hidden className="end-sparks">
            {Array.from({ length: 16 }, (_, i) => (
              <i key={i} style={{ "--turn": `${i * 22.5 + (i % 3) * 5}deg`, "--reach": `${6.5 + (i % 4) * 1.6}rem`, "--wait": `${(i % 5) * 25}ms` } as CSSProperties} />
            ))}
          </span>
        ) : null}
        <p className="end-title">{title}</p>
        <p className="end-score">
          <span aria-hidden>{format(shown)}</span>
          <span className="sr-only">{`${label} ${format(score)}`}</span>
        </p>
        <p aria-hidden className="end-label">{label}</p>
        {isBest ? <p className="end-badge">New best</p> : null}
        {race ? (
          <span aria-hidden className="end-race">
            <i style={{ "--fill": isBest ? 1 : score / previous } as CSSProperties} />
            {isBest ? <b style={{ "--at": previous / score } as CSSProperties} /> : null}
          </span>
        ) : null}
        {comparison ? <p className="end-compare">{comparison}</p> : null}
        {facts.length ? (
          <dl className="end-facts">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {note ? <p className="end-note">{note}</p> : null}
        {coins ? <CoinReward state={coins} className="end-coins" /> : null}
        {actions ? <div className="end-actions">{actions}</div> : null}
      </section>
    </div>
  );
}
