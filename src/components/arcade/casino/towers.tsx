"use client";

import { useState, type CSSProperties } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { ArcadeProvider } from "@/components/arcade/game-shell";
import { Button } from "@/components/ui/button";
import { showGift } from "@/components/arcade/gift-note";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  CASINO_BETS,
  fmtCoins,
  fmtMultiplier,
  isTowersTrap,
  WALLET_MAX,
  oneIn,
  TOWERS_BETS,
  TOWERS_DIFFICULTIES,
  TOWERS_FLOORS,
  TOWERS_SHAPES,
  towersChance,
  towersMultiplier,
  towersPayout,
  type TowersDifficulty,
  type TowersResult,
  type TowersRound,
  type TowersState,
} from "@/lib/casino";
import { announceBalance, BetPicker, CasinoHeader, CasinoLayout, coins, RecentList, SessionStats, signed, useCasinoSession, useCasinoSound, type RecentRow } from "./casino-ui";

export type TowersHistoryRow = { id: string; bet: number; difficulty: TowersDifficulty; floors: number; multiplier: number; payout: number; lost: boolean };
type Props = { state: TowersState; history: TowersHistoryRow[] };
type Pending = { id: string; bet: number; difficulty: TowersDifficulty };

const MAX_HISTORY = 10;
/** Floors top to bottom, the way the tower is drawn. */
const FLOORS_DOWN = Array.from({ length: TOWERS_FLOORS }, (_, i) => TOWERS_FLOORS - 1 - i);

export function Towers(props: Props) {
  return (
    <ArcadeProvider>
      <TowersGame {...props} />
    </ArcadeProvider>
  );
}

function TowersGame({ state, history: initialHistory }: Props) {
  const play = useCasinoSound();
  const [balance, setBalance] = useState(state.balance);
  const [history, setHistory] = useState(initialHistory);
  const { session, record, reset: resetSession } = useCasinoSession();
  const [bet, setBet] = useState<number>(state.round?.bet ?? CASINO_BETS[2]);
  const [difficulty, setDifficulty] = useState<TowersDifficulty>(state.round?.difficulty ?? "medium");
  const [round, setRound] = useState<TowersRound | null>(state.round);
  const [busy, setBusy] = useState<{ floor: number; tile: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  /** The floor picked last, so the reveal animates only there. */
  const [picked, setPicked] = useState<number | null>(null);

  const active = round?.status === "active";
  const reason = !active && bet > balance ? "Not enough coins for that bet." : null;
  const shown = round?.difficulty ?? difficulty;
  const shape = TOWERS_SHAPES[shown];
  /** Floors climbed safely. */
  const climbed = round ? round.picks.length - (round.status === "lost" ? 1 : 0) : 0;

  function apply(result: TowersResult) {
    setRound(result);
    setBalance(result.balance);
    if (result.status !== "active") {
      announceBalance(result.balance);
      record(result.roundId, result.net, result.status === "cashed" ? result.multiplier : 0);
      showGift(result.gift);
      const floors = result.picks.length - (result.status === "lost" ? 1 : 0);
      setHistory((h) =>
        [
          { id: result.roundId, bet: result.bet, difficulty: result.difficulty, floors, multiplier: result.multiplier, payout: result.payout, lost: result.status === "lost" },
          ...h.filter((r) => r.id !== result.roundId),
        ].slice(0, MAX_HISTORY),
      );
    }
  }

  async function start(next: Pending) {
    setSending(true);
    setMessage(null);
    setPicked(null);
    try {
      const result = await apiFetch<TowersResult>("/api/arcade/towers", { method: "POST", json: { action: "start", roundId: next.id, bet: next.bet, difficulty: next.difficulty } });
      setPending(null);
      announceBalance(result.balance);
      play("spin");
      apply(result);
    } catch (error) {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        setMessage(error.message);
        setPending(null);
      } else {
        setPending(next);
        setMessage("Connection lost while starting. Check it; a climb is never charged twice.");
      }
    } finally {
      setSending(false);
    }
  }

  async function pick(floor: number, tile: number) {
    if (!round || !active || sending || busy || floor !== round.picks.length) return;
    setBusy({ floor, tile });
    setMessage(null);
    play("click");
    try {
      // Repeating a pick is safe: the server only counts the next floor up.
      const result = await apiFetch<TowersResult>("/api/arcade/towers", { method: "POST", json: { action: "pick", roundId: round.roundId, floor, tile } });
      setPicked(floor);
      if (result.status === "lost") play("lose");
      // The last three floors get louder and wilder; reaching the top (which cashes out) has its own sound.
      else if (result.status === "cashed") play(result.picks.length >= TOWERS_FLOORS ? "summit" : result.multiplier >= 10 ? "mega" : "big");
      else if (result.picks.length === TOWERS_FLOORS - 1) play("tower-higher");
      else if (result.picks.length === TOWERS_FLOORS - 2) play("tower-high");
      else play("match", Math.min(4, result.picks.length / 2));
      apply(result);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "That pick didn’t reach the tower. Try again; it is safe to repeat.");
    } finally {
      setBusy(null);
    }
  }

  async function cashout() {
    if (!round || !active || sending || busy) return;
    setSending(true);
    setMessage(null);
    try {
      const result = await apiFetch<TowersResult>("/api/arcade/towers", { method: "POST", json: { action: "cashout", roundId: round.roundId } });
      play(result.multiplier >= 10 ? "big" : result.multiplier >= 2 ? "win" : "small");
      apply(result);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "The cash-out didn’t reach the tower. Try again; it is safe to repeat.");
    } finally {
      setSending(false);
    }
  }

  function begin() {
    if (reason || pending || sending || active) return;
    void start({ id: crypto.randomUUID(), bet, difficulty });
  }

  const cashValue = round && active ? towersPayout(round.bet, round.multiplier) : 0;
  const nextValue = round && active && round.nextMultiplier ? towersPayout(round.bet, round.nextMultiplier) : null;
  const title = !round ? "Towers" : round.status === "lost" ? "Trapped" : round.status === "cashed" ? fmtMultiplier(round.multiplier) : climbed ? fmtMultiplier(round.multiplier) : "Pick a tile";
  const ended = round && round.status !== "active";

  const recent: RecentRow[] = history.map((row) => ({
    id: row.id,
    label: (
      <>
        <span className={row.lost ? undefined : "text-amber-200"}>{row.lost ? "Trap" : fmtMultiplier(row.multiplier)}</span>
        <small>
          {row.floors} {row.floors === 1 ? "floor" : "floors"} · {TOWERS_SHAPES[row.difficulty].label}
        </small>
      </>
    ),
    description: row.lost
      ? `Hit a trap after ${row.floors} floors on ${TOWERS_SHAPES[row.difficulty].label}`
      : `Cashed out at ${fmtMultiplier(row.multiplier)} after ${row.floors} floors on ${TOWERS_SHAPES[row.difficulty].label}`,
    bet: row.bet,
    net: row.payout - row.bet,
  }));

  return (
    <CasinoLayout
      header={<CasinoHeader title="Towers" balance={balance} />}
      stage={
        <div className="slots-cabinet" data-tier={round?.status === "cashed" ? (round.multiplier >= 10 ? "big" : "win") : undefined}>
          <div className="slots-marquee" data-result={!round ? undefined : round.status === "lost" ? "lose" : round.status === "cashed" ? "win" : undefined} style={{ minHeight: "5rem" }}>
            <span key={`${round?.roundId}-${round?.status}`} className="slots-title">
              {title}
            </span>
            {round ? (
              <span className="slots-sub">
                {round.status === "lost"
                  ? `−${fmtCoins(round.bet)}`
                  : round.status === "cashed"
                    ? `${signed(round.net)} coins`
                    : `Floor ${climbed + 1} of ${TOWERS_FLOORS} · ${shape.label}`}
              </span>
            ) : (
              <span className="slots-sub">Climb the tower, dodge the traps</span>
            )}
          </div>
          <div className="casino-screen">
            <div className="towers" data-status={round?.status} role="group" aria-label={`Tower, ${TOWERS_FLOORS} floors of ${shape.tiles} tiles`}>
              <div className="towers-battlements" aria-hidden />
              {FLOORS_DOWN.map((floor) => {
                const current = Boolean(active && round && floor === round.picks.length);
                const done = round ? floor < climbed : false;
                const pickedTile = round && floor < round.picks.length ? round.picks[floor] : null;
                return (
                  <div key={floor} className="towers-floor" data-current={current || undefined} data-done={done || undefined} data-lost={(round?.status === "lost" && floor === round.picks.length - 1) || undefined}>
                    <span className="towers-mult" aria-hidden>
                      {fmtMultiplier(towersMultiplier(shown, floor + 1))}
                    </span>
                    <div className="towers-row" style={{ "--tiles": shape.tiles } as CSSProperties}>
                      {Array.from({ length: shape.tiles }, (_, tile) => {
                        const isPick = pickedTile === tile;
                        const trap = round?.traps ? isTowersTrap(round.traps, floor, tile) : false;
                        const face = isPick ? (round?.status === "lost" && floor === round.picks.length - 1 ? "trap" : "gem") : ended && round?.traps ? (trap ? "trap" : "gem") : undefined;
                        const label = face ? `Floor ${floor + 1}, tile ${tile + 1}: ${face === "trap" ? "trap" : "safe"}${isPick ? "" : " (not picked)"}` : current ? `Floor ${floor + 1}, tile ${tile + 1}` : `Floor ${floor + 1}, tile ${tile + 1}: locked`;
                        return (
                          <button
                            key={tile}
                            type="button"
                            className="towers-tile"
                            data-face={face}
                            data-picked={(isPick && (floor === picked || face === "trap")) || undefined}
                            data-ghost={(face && !isPick) || undefined}
                            data-busy={(busy?.floor === floor && busy.tile === tile) || undefined}
                            disabled={!current || Boolean(busy) || sending}
                            onClick={() => void pick(floor, tile)}
                            aria-label={label}
                            style={{ "--i": tile } as CSSProperties}
                          >
                            {face === "gem" ? <GemIcon /> : face === "trap" ? <SkullIcon /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <div className="towers-base" aria-hidden />
            </div>
          </div>
          <p role="status" aria-live="polite" className="sr-only">
            {round?.status === "lost" ? `Trap. Lost ${coins(round.bet)}.` : round?.status === "cashed" ? `Cashed out at ${fmtMultiplier(round.multiplier)}, won ${coins(round.payout)}.` : round && active && climbed ? `Safe. Floor ${climbed + 1}, ${fmtMultiplier(round.multiplier)}.` : ""}
          </p>
        </div>
      }
      console={
        <>
          <BetPicker bet={active ? round.bet : bet} onChange={setBet} balance={balance} disabled={active || sending} bets={TOWERS_BETS} />
          <fieldset disabled={active || sending}>
            <legend className="slots-label">Difficulty</legend>
            <div className="casino-seg" data-wrap>
              {TOWERS_DIFFICULTIES.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="slots-chip"
                  data-on={shown === id || undefined}
                  aria-pressed={shown === id}
                  onClick={() => {
                    play("click");
                    setDifficulty(id);
                    // A finished climb's tower has the old shape: clear it for the new one.
                    if (round && round.difficulty !== id) setRound(null);
                  }}
                >
                  {TOWERS_SHAPES[id].label}
                </button>
              ))}
            </div>
            <p className="slots-fine mt-1.5">
              {shape.tiles} tiles a floor, {shape.traps} {shape.traps === 1 ? "trap" : "traps"}
            </p>
          </fieldset>
          <dl className="casino-stats">
            <div>
              <dt>Next floor</dt>
              <dd data-good>{fmtMultiplier(active && round.nextMultiplier ? round.nextMultiplier : towersMultiplier(shown, (active ? climbed : 0) + 1))}</dd>
            </div>
            <div>
              <dt>Trap chance</dt>
              <dd>{((shape.traps / shape.tiles) * 100).toFixed(1)}%</dd>
            </div>
            {active ? (
              <div>
                <dt>Next pays</dt>
                <dd>{nextValue === null ? "–" : fmtCoins(nextValue)}</dd>
              </div>
            ) : null}
          </dl>
          <SessionStats session={session} onReset={resetSession} noun="Climbs" />
          {active ? (
            <button type="button" className="slots-spin" onClick={() => void cashout()} disabled={sending || Boolean(busy) || climbed === 0}>
              {sending ? (
                <Loader2 aria-hidden className="size-6 animate-spin" />
              ) : (
                <span className="flex flex-col items-center leading-tight">
                  Cash out
                  <small className="text-sm font-bold opacity-80">{climbed ? fmtCoins(cashValue) : "climb a floor first"}</small>
                </span>
              )}
            </button>
          ) : (
            <button type="button" className="slots-spin" onClick={begin} disabled={Boolean(reason) || Boolean(pending) || sending} aria-describedby={reason ? "towers-reason" : undefined}>
              {sending ? <Loader2 aria-hidden className="size-6 animate-spin" /> : round ? "Climb again" : "Start"}
            </button>
          )}
          {reason ? (
            <p id="towers-reason" className="slots-note">
              {reason}
            </p>
          ) : null}
          {pending ? (
            <Button variant="outline" size="sm" className="w-full" onClick={() => void start(pending)}>
              <RotateCcw aria-hidden />
              Check the climb
            </Button>
          ) : null}
          {message ? <p className="slots-note">{message}</p> : null}
          <p className="slots-fine">A climb waits for you if you leave · coins only</p>
        </>
      }
      panels={
        <>
          <section aria-labelledby="towers-odds" className="slots-panel">
            <h2 id="towers-odds" className="slots-heading">
              Payouts · {shape.label}
            </h2>
            <table className="casino-odds">
              <thead>
                <tr>
                  <th scope="col">Floor</th>
                  <th scope="col">Pays</th>
                  <th scope="col">Coins</th>
                  <th scope="col">Chance</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: TOWERS_FLOORS }, (_, i) => i + 1).map((k) => {
                  const m = towersMultiplier(shown, k);
                  return (
                    <tr key={k} data-on={(active && climbed === k) || undefined}>
                      <td>{k}</td>
                      <td className="casino-mult">{fmtMultiplier(m)}</td>
                      <td>{fmtCoins(towersPayout(active ? round.bet : bet, m))}</td>
                      <td>{oneIn(towersChance(shown, k))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <details className="slots-details">
              <summary>Odds and rules</summary>
              <p className="mt-2">
                Each floor hides its traps among its tiles. The server places every trap securely when the climb starts and keeps them secret until it ends. Each
                floor raises the multiplier to 97% of the fair odds of getting that high, rounded down, so every difficulty returns about 97% of coins wagered over time.
              </p>
              <p className="mt-1">
                Cash out any time after your first floor. Reaching the top cashes out for you. Wins are uncapped; a wallet holds at most {fmtCoins(WALLET_MAX)} coins. One climb at a time, up to 60
                a minute.
              </p>
            </details>
          </section>
          <RecentList title="Recent climbs" rows={recent} empty="No climbs yet." />
        </>
      }
    />
  );
}

function GemIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="towers-gem" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d1fae5" />
          <stop offset="0.5" stopColor="#10b981" />
          <stop offset="1" stopColor="#064e3b" />
        </linearGradient>
      </defs>
      <path d="M16 3l10 7v12l-10 7-10-7V10z" fill="url(#towers-gem)" />
      <path d="M6 10l10 6 10-6M16 16v13" fill="none" stroke="rgb(255 255 255 / 0.45)" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M16 5l6 4.2-6 3.6-6-3.6z" fill="rgb(255 255 255 / 0.45)" />
    </svg>
  );
}

function SkullIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <defs>
        <radialGradient id="towers-skull" cx="0.4" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#fff7ed" />
          <stop offset="0.6" stopColor="#fecdd3" />
          <stop offset="1" stopColor="#9f1239" />
        </radialGradient>
      </defs>
      <path d="M16 4C9.4 4 5 8.6 5 14.2c0 3.6 1.8 6.2 4.5 7.6V26a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-4.2c2.7-1.4 4.5-4 4.5-7.6C27 8.6 22.6 4 16 4z" fill="url(#towers-skull)" />
      <path d="M8.6 14.4c0-2 1.6-3 3.4-3s3 1.4 3 3.2-1.4 3-3.2 3-3.2-1.2-3.2-3.2zM17 14.6c0-1.8 1.2-3.2 3-3.2s3.4 1 3.4 3-1.4 3.2-3.2 3.2-3.2-1.2-3.2-3z" fill="#4c0519" />
      <path d="M14.6 21.4l1.4-2.6 1.4 2.6z" fill="#4c0519" />
      <path d="M13 24.2v3M16 24.2v3.4M19 24.2v3" stroke="#9f1239" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}
