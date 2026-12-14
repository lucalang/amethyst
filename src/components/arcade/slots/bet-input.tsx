"use client";

import { useState, type KeyboardEvent } from "react";
import { Coins } from "lucide-react";

/**
 * Bets for Coin Slots and the casino games. The listed bets are presets for the − / + steppers and the Min chip;
 * any whole number from the smallest to the largest listed bet can also be typed into the bet itself (the
 * database accepts the same range).
 */
export const betRange = (bets: readonly number[]) => ({ min: bets[0], max: bets[bets.length - 1] });

export const clampBet = (value: number, bets: readonly number[]) => {
  const { min, max } = betRange(bets);
  return Math.min(max, Math.max(min, Math.floor(value)));
};

/** The next preset above (`1`) or below (`-1`) the current bet, which may itself be a typed amount between presets. */
export function stepBet(bets: readonly number[], bet: number, direction: 1 | -1) {
  return direction > 0 ? (bets.find((value) => value > bet) ?? bet) : (bets.findLast((value) => value < bet) ?? bet);
}

/** The largest bet the balance covers, up to the top of the range (the smallest bet when even that isn't covered). */
export function maxBet(bets: readonly number[], balance: number) {
  const { min, max } = betRange(bets);
  return Math.max(min, Math.min(max, Math.floor(balance)));
}

/**
 * The bet between − and +, which is also where you type an amount. A typed amount applies on Enter or when the
 * field loses focus, kept inside the accepted range; Escape puts the current bet back.
 */
export function BetField({ bet, bets, onChange }: { bet: number; bets: readonly number[]; onChange: (bet: number) => void }) {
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
      event.currentTarget.blur();
    } else if (event.key === "Escape" && draft !== null) {
      event.stopPropagation();
      setDraft(null);
    }
  }

  return (
    <label className="slots-bet-value slots-bet-field">
      <Coins aria-hidden />
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={`Bet, ${min.toLocaleString("en")} to ${max.toLocaleString("en")} coins`}
        value={draft ?? bet.toLocaleString("en")}
        onFocus={(event) => {
          setDraft(String(bet));
          const field = event.target;
          requestAnimationFrame(() => field.select());
        }}
        onChange={(event) => setDraft(event.target.value.replace(/[^\d,]/g, "").slice(0, 12))}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
    </label>
  );
}
