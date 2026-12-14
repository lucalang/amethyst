"use client";

import { useState, type CSSProperties } from "react";
import { Loader2, Minus, Plus, RotateCcw } from "lucide-react";
import { ArcadeProvider } from "@/components/arcade/game-shell";
import { Button } from "@/components/ui/button";
import { showGift } from "@/components/arcade/gift-note";
import { ApiError, apiFetch } from "@/lib/api-client";
import { CASINO_BETS, fmtCoins, fmtMultiplier, MINES_BETS, MINES_TILES, WALLET_MAX, minesChance, minesMultiplier, minesPayout, oneIn, type MinesResult, type MinesRound, type MinesState } from "@/lib/casino";
import { announceBalance, BetPicker, CasinoHeader, CasinoLayout, coins, RecentList, SessionStats, signed, useCasinoSession, useCasinoSound, type RecentRow } from "./casino-ui";

export type MinesHistoryRow = { id: string; bet: number; mineCount: number; safe: number; multiplier: number; payout: number; lost: boolean };
type Props = { state: MinesState; history: MinesHistoryRow[] };
type Pending = { id: string; bet: number; mines: number };

const MAX_HISTORY = 10;
const MINE_PRESETS = [1, 3, 5, 10, 24];

export function Mines(props: Props) {
  return (
    <ArcadeProvider>
      <MinesGame {...props} />
    </ArcadeProvider>
  );
}

function MinesGame({ state, history: initialHistory }: Props) {
  const play = useCasinoSound();
  const [balance, setBalance] = useState(state.balance);
  const [history, setHistory] = useState(initialHistory);
  const { session, record, reset: resetSession } = useCasinoSession();
  const [bet, setBet] = useState<number>(state.round?.bet ?? CASINO_BETS[2]);
  const [mineCount, setMineCount] = useState(state.round?.mineCount ?? 3);
  const [round, setRound] = useState<MinesRound | null>(state.round);
  const [busyTile, setBusyTile] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  /** The tile picked last, so the reveal animates only there. */
  const [picked, setPicked] = useState<number | null>(null);

  const active = round?.status === "active";
  const reason = !active && bet > balance ? "Not enough coins for that bet." : null;

  function apply(result: MinesResult) {
    setRound(result);
    setBalance(result.balance);
    if (result.status !== "active") {
      announceBalance(result.balance);
      record(result.roundId, result.net, result.status === "cashed" ? result.multiplier : 0);
      showGift(result.gift);
      setHistory((h) =>
        [
          { id: result.roundId, bet: result.bet, mineCount: result.mineCount, safe: result.revealed.length - (result.status === "lost" ? 1 : 0), multiplier: result.multiplier, payout: result.payout, lost: result.status === "lost" },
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
      const result = await apiFetch<MinesResult>("/api/arcade/mines", { method: "POST", json: { action: "start", roundId: next.id, bet: next.bet, mines: next.mines } });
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
        setMessage("Connection lost while starting. Check it; a round is never charged twice.");
      }
    } finally {
      setSending(false);
    }
  }

  async function reveal(tile: number) {
    if (!round || !active || sending || busyTile !== null || round.revealed.includes(tile)) return;
    setBusyTile(tile);
    setMessage(null);
    play("click");
    try {
      // Repeating a reveal is safe: the server returns the round as it stands.
      const result = await apiFetch<MinesResult>("/api/arcade/mines", { method: "POST", json: { action: "reveal", roundId: round.roundId, tile } });
      setPicked(tile);
      if (result.status === "lost") play("lose");
      else if (result.status === "cashed") play(result.multiplier >= 10 ? "mega" : "big");
      else play("match", Math.min(4, result.revealed.length / 3));
      apply(result);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "That pick didn’t reach the field. Try again; it is safe to repeat.");
    } finally {
      setBusyTile(null);
    }
  }

  async function cashout() {
    if (!round || !active || sending || busyTile !== null) return;
    setSending(true);
    setMessage(null);
    try {
      const result = await apiFetch<MinesResult>("/api/arcade/mines", { method: "POST", json: { action: "cashout", roundId: round.roundId } });
      play(result.multiplier >= 10 ? "big" : result.multiplier >= 2 ? "win" : "small");
      apply(result);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "The cash-out didn’t reach the field. Try again; it is safe to repeat.");
    } finally {
      setSending(false);
    }
  }

  function begin() {
    if (reason || pending || sending || active) return;
    void start({ id: crypto.randomUUID(), bet, mines: mineCount });
  }

  const safeFound = round ? round.revealed.filter((t) => !round.mines?.includes(t)).length : 0;
  const cashValue = round && active ? minesPayout(round.bet, round.multiplier) : 0;
  const nextValue = round && active && round.nextMultiplier ? minesPayout(round.bet, round.nextMultiplier) : null;
  const riskNext = round && active ? round.mineCount / (MINES_TILES - round.revealed.length) : mineCount / MINES_TILES;
  // A finished round keeps its board on screen, but the controls show the next round's setting.
  const shownMines = active ? round.mineCount : mineCount;
  const title = !round ? "Mines" : round.status === "lost" ? "Boom" : round.status === "cashed" ? fmtMultiplier(round.multiplier) : round.revealed.length ? fmtMultiplier(round.multiplier) : "Pick a tile";

  const recent: RecentRow[] = history.map((row) => ({
    id: row.id,
    label: (
      <>
        <span className={row.lost ? undefined : "text-amber-200"}>{row.lost ? "Mine" : fmtMultiplier(row.multiplier)}</span>
        <small>
          {row.safe} safe · {row.mineCount} {row.mineCount === 1 ? "mine" : "mines"}
        </small>
      </>
    ),
    description: row.lost ? `Hit a mine after ${row.safe} safe tiles with ${row.mineCount} mines` : `Cashed out at ${fmtMultiplier(row.multiplier)} after ${row.safe} safe tiles with ${row.mineCount} mines`,
    bet: row.bet,
    net: row.payout - row.bet,
  }));

  const safeTiles = MINES_TILES - shownMines;
  const oddsRows = Array.from({ length: Math.min(safeTiles, 12) }, (_, i) => i + 1);
  if (safeTiles > 12 && !oddsRows.includes(safeTiles)) oddsRows.push(safeTiles);

  return (
    <CasinoLayout
      header={<CasinoHeader title="Mines" balance={balance} />}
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
                    : `${safeFound} of ${MINES_TILES - round.mineCount} safe · ${round.mineCount} ${round.mineCount === 1 ? "mine" : "mines"}`}
              </span>
            ) : (
              <span className="slots-sub">Find gems, dodge mines</span>
            )}
          </div>
          <div className="casino-screen">
            <div className="mines-grid" role="group" aria-label="Minefield, 5 by 5">
              {Array.from({ length: MINES_TILES }, (_, tile) => {
                const isRevealed = round?.revealed.includes(tile) ?? false;
                const isMine = round?.mines?.includes(tile) ?? false;
                const ended = round && round.status !== "active";
                const face = isRevealed ? (isMine ? "mine" : "gem") : ended && round.mines ? (isMine ? "mine" : "gem") : undefined;
                const label = face ? `Tile ${tile + 1}: ${face === "mine" ? "mine" : "gem"}${isRevealed ? "" : " (not picked)"}` : `Tile ${tile + 1}: hidden`;
                return (
                  <button
                    key={tile}
                    type="button"
                    className="mines-tile"
                    data-face={face}
                    data-picked={(isRevealed && (tile === picked || face === "mine")) || undefined}
                    data-ghost={(face && !isRevealed) || undefined}
                    data-busy={busyTile === tile || undefined}
                    disabled={!active || isRevealed || busyTile !== null || sending}
                    onClick={() => void reveal(tile)}
                    aria-label={label}
                    style={{ "--i": tile } as CSSProperties}
                  >
                    {face === "gem" ? <GemIcon /> : face === "mine" ? <MineIcon /> : null}
                  </button>
                );
              })}
            </div>
          </div>
          <p role="status" aria-live="polite" className="sr-only">
            {round?.status === "lost" ? `Mine. Lost ${coins(round.bet)}.` : round?.status === "cashed" ? `Cashed out at ${fmtMultiplier(round.multiplier)}, won ${coins(round.payout)}.` : round && active && round.revealed.length ? `Gem. ${fmtMultiplier(round.multiplier)}.` : ""}
          </p>
        </div>
      }
      console={
        <>
          <BetPicker bet={active ? round.bet : bet} onChange={setBet} balance={balance} disabled={active || sending} bets={MINES_BETS} />
          <fieldset disabled={active || sending}>
            <legend className="slots-label">Mines</legend>
            <div className="slots-bet">
              <button type="button" className="slots-step" onClick={() => setMineCount((n) => Math.max(1, n - 1))} disabled={shownMines <= 1} aria-label="Fewer mines">
                <Minus aria-hidden />
              </button>
              <output className="slots-bet-value" aria-live="polite">
                <MineIcon />
                {shownMines}
              </output>
              <button type="button" className="slots-step" onClick={() => setMineCount((n) => Math.min(24, n + 1))} disabled={shownMines >= 24} aria-label="More mines">
                <Plus aria-hidden />
              </button>
            </div>
            <div className="casino-seg">
              {MINE_PRESETS.map((n) => (
                <button key={n} type="button" className="slots-chip" data-on={shownMines === n || undefined} aria-pressed={shownMines === n} onClick={() => {
                    play("click");
                    setMineCount(n);
                  }}>
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <dl className="casino-stats">
            <div>
              <dt>Next gem</dt>
              <dd data-good>{fmtMultiplier(active && round.nextMultiplier ? round.nextMultiplier : minesMultiplier(shownMines, (active ? round.revealed.length : 0) + 1))}</dd>
            </div>
            <div>
              <dt>Mine chance</dt>
              <dd>{(riskNext * 100).toFixed(1)}%</dd>
            </div>
            {active ? (
              <div>
                <dt>Next pays</dt>
                <dd>{nextValue === null ? "–" : fmtCoins(nextValue)}</dd>
              </div>
            ) : null}
          </dl>
          <SessionStats session={session} onReset={resetSession} noun="Rounds" />
          {active ? (
            <button type="button" className="slots-spin" onClick={() => void cashout()} disabled={sending || busyTile !== null || round.revealed.length === 0}>
              {sending ? (
                <Loader2 aria-hidden className="size-6 animate-spin" />
              ) : (
                <span className="flex flex-col items-center leading-tight">
                  Cash out
                  <small className="text-sm font-bold opacity-80">{round.revealed.length ? fmtCoins(cashValue) : "pick a tile first"}</small>
                </span>
              )}
            </button>
          ) : (
            <button type="button" className="slots-spin" onClick={begin} disabled={Boolean(reason) || Boolean(pending) || sending} aria-describedby={reason ? "mines-reason" : undefined}>
              {sending ? <Loader2 aria-hidden className="size-6 animate-spin" /> : round ? "Play again" : "Start"}
            </button>
          )}
          {reason ? (
            <p id="mines-reason" className="slots-note">
              {reason}
            </p>
          ) : null}
          {pending ? (
            <Button variant="outline" size="sm" className="w-full" onClick={() => void start(pending)}>
              <RotateCcw aria-hidden />
              Check the round
            </Button>
          ) : null}
          {message ? <p className="slots-note">{message}</p> : null}
          <p className="slots-fine">A round waits for you if you leave · coins only</p>
        </>
      }
      panels={
        <>
          <section aria-labelledby="mines-odds" className="slots-panel">
            <h2 id="mines-odds" className="slots-heading">
              Payouts · {shownMines} {shownMines === 1 ? "mine" : "mines"}
            </h2>
            <table className="casino-odds">
              <thead>
                <tr>
                  <th scope="col">Gems</th>
                  <th scope="col">Pays</th>
                  <th scope="col">Coins</th>
                  <th scope="col">Chance</th>
                </tr>
              </thead>
              <tbody>
                {oddsRows.map((k) => {
                  const m = minesMultiplier(shownMines, k);
                  return (
                    <tr key={k} data-on={(active && round.revealed.length === k) || undefined}>
                      <td>{k}</td>
                      <td className="casino-mult">{fmtMultiplier(m)}</td>
                      <td>{fmtCoins(minesPayout(active ? round.bet : bet, m))}</td>
                      <td>{oneIn(minesChance(shownMines, k))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <details className="slots-details">
              <summary>Odds and rules</summary>
              <p className="mt-2">
                The server hides the mines securely when the round starts and keeps them secret until it ends. Each gem raises the multiplier to 97% of the fair odds of
                surviving that many picks, rounded down, so every way of playing returns about 97% of coins wagered over time.
              </p>
              <p className="mt-1">Cash out any time after your first gem. Finding every gem cashes out for you. Wins are uncapped; a wallet holds at most {fmtCoins(WALLET_MAX)} coins. One round at a time, up to 60 rounds a minute.</p>
            </details>
          </section>
          <RecentList title="Recent rounds" rows={recent} empty="No rounds yet." />
        </>
      }
    />
  );
}

function GemIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="mines-gem" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f5d0fe" />
          <stop offset="0.5" stopColor="#a855f7" />
          <stop offset="1" stopColor="#4c1d95" />
        </linearGradient>
      </defs>
      <path d="M9 5h14l6 8-13 15L3 13z" fill="url(#mines-gem)" />
      <path d="M3 13h26M9 5l4 8 3 15 3-15 4-8M13 13l3-8 3 8" fill="none" stroke="rgb(255 255 255 / 0.45)" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M10 7l2.5 5H6.5z" fill="rgb(255 255 255 / 0.6)" />
    </svg>
  );
}

function MineIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className="size-4.5">
      <defs>
        <radialGradient id="mines-bomb" cx="0.35" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fda4af" />
          <stop offset="0.35" stopColor="#e11d48" />
          <stop offset="1" stopColor="#3b0613" />
        </radialGradient>
      </defs>
      <g stroke="#fb7185" strokeWidth="2.2" strokeLinecap="round">
        <path d="M16 3v5M16 24v5M3 16h5M24 16h5M6.8 6.8l3.5 3.5M21.7 21.7l3.5 3.5M6.8 25.2l3.5-3.5M21.7 10.3l3.5-3.5" />
      </g>
      <circle cx="16" cy="16" r="8.5" fill="url(#mines-bomb)" />
      <circle cx="13" cy="13" r="2" fill="rgb(255 255 255 / 0.7)" />
    </svg>
  );
}
