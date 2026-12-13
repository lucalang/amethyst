"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Coins, Minus, Plus, Volume2, VolumeX } from "lucide-react";
import { useArcade } from "@/components/arcade/game-shell";
import { ExactBet, maxBet, stepBet } from "@/components/arcade/slots/bet-input";
import { playSlotSound, type SlotSound } from "@/components/arcade/slots/slot-audio";
import { preloadCasinoSounds } from "@/components/arcade/sound-samples";
import { Button } from "@/components/ui/button";
import { CASINO_BETS, fmtCoins, fmtMultiplier } from "@/lib/casino";
import "@/components/arcade/slots/slots.css";
import "./casino.css";

export const signed = (value: number) => (value > 0 ? `+${fmtCoins(value)}` : value < 0 ? `−${fmtCoins(Math.abs(value))}` : "±0");
export const coins = (value: number) => `${fmtCoins(value)} coin${value === 1 ? "" : "s"}`;
export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

/** The Coin Slots synth, silent when the player has sound off. */
export function useCasinoSound() {
  const { sound } = useArcade();
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);
  useEffect(() => {
    preloadCasinoSounds();
  }, []);
  return useCallback((name: SlotSound, value?: number) => {
    if (soundRef.current) playSlotSound(name, value);
  }, []);
}

/** Tells the rest of the app (the coin pill in the header) about a new balance. */
export function announceBalance(balance: number) {
  window.dispatchEvent(new CustomEvent("archive:coins", { detail: balance }));
}

export function CasinoHeader({ title, balance }: { title: string; balance: number }) {
  const { sound, toggleSound } = useArcade();
  return (
    <div className="flex items-center gap-2">
      <Button asChild variant="outline" size="sm" className="h-8 px-2.5">
        <Link href="/arcade">
          <ArrowLeft aria-hidden />
          Arcade
        </Link>
      </Button>
      <h1 className="sr-only">{title}</h1>
      <span className="slots-balance ml-auto" aria-label={`Balance: ${coins(balance)}`}>
        <Coins aria-hidden className="size-4" />
        <span className="coin-ink tabular-nums">{fmtCoins(balance)}</span>
      </span>
      <Button
        variant="outline"
        size="icon-sm"
        className="size-8"
        onClick={toggleSound}
        aria-pressed={sound}
        aria-label={sound ? "Mute sound effects" : "Turn on sound effects"}
        title={sound ? "Sound on" : "Sound off"}
      >
        {sound ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
      </Button>
    </div>
  );
}

/**
 * Bet stepper with Min / Max chips over the game's listed bets, plus an exact amount anywhere in their range.
 * Max is the largest bet the balance covers.
 */
export function BetPicker({
  bet,
  onChange,
  balance,
  disabled,
  bets = CASINO_BETS,
}: {
  bet: number;
  onChange: (bet: number) => void;
  balance: number;
  disabled?: boolean;
  bets?: readonly number[];
}) {
  const play = useCasinoSound();
  const max = maxBet(bets, balance);
  const set = (value: number) => {
    play("click");
    onChange(value);
  };
  return (
    <fieldset disabled={disabled}>
      <legend className="slots-label">Bet</legend>
      <div className="slots-bet">
        <button type="button" className="slots-step" onClick={() => set(stepBet(bets, bet, -1))} disabled={bet <= bets[0]} aria-label="Lower bet">
          <Minus aria-hidden />
        </button>
        <output className="slots-bet-value" aria-live="polite">
          <Coins aria-hidden />
          {fmtCoins(bet)}
        </output>
        <button type="button" className="slots-step" onClick={() => set(stepBet(bets, bet, 1))} disabled={bet >= bets[bets.length - 1]} aria-label="Raise bet">
          <Plus aria-hidden />
        </button>
      </div>
      <div className="slots-quick">
        <button type="button" className="slots-chip" data-on={bet === bets[0] || undefined} onClick={() => set(bets[0])}>
          Min
        </button>
        <button type="button" className="slots-chip" data-on={bet === max || undefined} onClick={() => set(max)}>
          Max
        </button>
      </div>
      <ExactBet bet={bet} bets={bets} onChange={set} />
    </fieldset>
  );
}

export type CasinoSession = { net: number; plays: number; won: number; best: number };
const EMPTY_SESSION: CasinoSession = { net: 0, plays: 0, won: 0, best: 0 };

/**
 * Profit and loss since this page was opened (or last reset). `record` counts each settled round once,
 * so a result that arrives twice (a retry, a poll racing a cash-out) never double-counts.
 */
export function useCasinoSession() {
  const [session, setSession] = useState<CasinoSession>(EMPTY_SESSION);
  const counted = useRef(new Set<string>());
  const record = useCallback((id: string, net: number, multiplier: number) => {
    if (counted.current.has(id)) return;
    counted.current.add(id);
    setSession((s) => ({ net: s.net + net, plays: s.plays + 1, won: s.won + (net > 0 ? 1 : 0), best: Math.max(s.best, multiplier) }));
  }, []);
  const reset = useCallback(() => setSession(EMPTY_SESSION), []);
  return { session, record, reset };
}

/** The console's session box: net profit or loss, rounds played and won, best multiplier. */
export function SessionStats({ session, onReset, noun }: { session: CasinoSession; onReset: () => void; noun: string }) {
  return (
    <dl aria-label="This session" className="casino-stats">
      <div>
        <dt className="flex items-center gap-1.5">
          Session profit
          {session.plays > 0 ? (
            <button type="button" className="casino-reset" onClick={onReset} aria-label="Reset the session counter">
              Reset
            </button>
          ) : null}
        </dt>
        <dd data-good={session.net > 0 || undefined} data-bad={session.net < 0 || undefined}>
          {signed(session.net)}
        </dd>
      </div>
      <div>
        <dt>{noun}</dt>
        <dd>
          {fmtCoins(session.plays)}
          {session.plays ? <span className="font-medium text-muted-foreground"> · {fmtCoins(session.won)} won</span> : null}
        </dd>
      </div>
      <div>
        <dt>Best hit</dt>
        <dd>{session.best > 0 ? fmtMultiplier(session.best) : "–"}</dd>
      </div>
    </dl>
  );
}

export type RecentRow ={ id: string; label: ReactNode; description: string; bet: number; net: number };

export function RecentList({ title, rows, empty }: { title: string; rows: RecentRow[]; empty: string }) {
  const id = `recent-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="slots-panel">
      <h2 id={id} className="slots-heading">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="mt-3 grid gap-1.5">
          {rows.map((row) => (
            <li key={row.id} className="slots-past" data-win={row.net > 0 || undefined}>
              <span className="casino-past-label" aria-label={row.description}>
                {row.label}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums" aria-label={`Bet ${coins(row.bet)}`}>
                {fmtCoins(row.bet)}
              </span>
              <span className="slots-past-net">{signed(row.net)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The page's grid: the game on the left, its console on the right, panels below. */
export function CasinoLayout({ header, stage, console: side, panels }: { header: ReactNode; stage: ReactNode; console: ReactNode; panels: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 px-3 py-4 md:px-6 md:py-6">
      {header}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
        {stage}
        <div className="slots-console">{side}</div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">{panels}</div>
    </div>
  );
}
