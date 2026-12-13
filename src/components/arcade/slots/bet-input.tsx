"use client";

import { useId, useState, type KeyboardEvent } from "react";

/**
 * Exact bets for Coin Slots and the casino games. The listed bets stay as presets for the − / + steppers and the
 * Min chip; any whole number from the smallest to the largest listed bet can also be typed (the database accepts
 * the same range).
 */
export const betRange = (bets: readonly number[]) => ({ min: bets[0], max: bets[bets.length - 1] });

export const clampBet = (value: number, bets: readonly number[]) => {
  const { min, max } = betRange(bets);
  return Math.min(max, Math.max(min, Math.floor(value)));
};

/** The next preset above (`1`) or below (`-1`) the current bet, which may itself be an exact amount between presets. */
export function stepBet(bets: readonly number[], bet: number, direction: 1 | -1) {
  return direction > 0 ? (bets.find((value) => value > bet) ?? bet) : (bets.findLast((value) => value < bet) ?? bet);
}

/** The largest bet the balance covers, up to the top of the range (the smallest bet when even that isn't covered). */
export function maxBet(bets: readonly number[], balance: number) {
  const { min, max } = betRange(bets);
  return Math.max(min, Math.min(max, Math.floor(balance)));
}

/** A field for an exact amount. It applies on Enter or when it loses focus, clamped to the accepted range. */
export function ExactBet({ bet, bets, onChange }: { bet: number; bets: readonly number[]; onChange: (bet: number) => void }) {
  const id = useId();
  const { min, max } = betRange(bets);
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft === null) return;
    const value = Number(draft.replace(/\D/g, ""));
    setDraft(null);
    if (draft.trim() && Number.isFinite(value) && value > 0) {
      const next = clampBet(value, bets);
      if (next !== bet) onChange(next);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape" && draft !== null) {
      event.stopPropagation();
      setDraft(null);
    }
  }

  return (
    <div className="slots-exact">
      <label htmlFor={id}>Exact bet</label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={draft ?? bet.toLocaleString("en")}
        onFocus={(event) => {
          setDraft(String(bet));
          requestAnimationFrame(() => event.target.select());
        }}
        onChange={(event) => setDraft(event.target.value.replace(/[^\d,]/g, "").slice(0, 12))}
        onBlur={commit}
        onKeyDown={onKeyDown}
        aria-describedby={`${id}-range`}
      />
      <span id={`${id}-range`} className="sr-only">
        From {min.toLocaleString("en")} to {max.toLocaleString("en")} coins.
      </span>
    </div>
  );
}
