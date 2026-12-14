import type { ReactNode } from "react";
import { Coins, Crown, ScrollText } from "lucide-react";
import type { CoinLeader, CoinLeaderboard } from "@/lib/gambling-stats";
import { ThroneStage } from "./throne-stage";
import "./throne-room.css";

const fmt = (value: number) => value.toLocaleString("en");

function LedgerRow({ entry, top }: { entry: CoinLeader; top: number }) {
  const share = top > 0 ? Math.max(1.5, (entry.balance / top) * 100) : 0;
  return (
    <li className="tr3-row" data-you={entry.you || undefined} aria-current={entry.you ? "true" : undefined}>
      <span className="tr3-row-rank">{entry.rank}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate font-semibold">{entry.name}</span>
          {entry.you ? <span className="tr3-plaque-you">you</span> : null}
        </span>
        <span className="tr3-row-bar" aria-hidden>
          <span style={{ width: `${share}%` }} />
        </span>
      </span>
      <span className="tr3-row-coins">
        <Coins aria-hidden className="size-3.5" />
        {fmt(entry.balance)}
      </span>
    </li>
  );
}

function YourHoard({ board }: { board: CoinLeaderboard }) {
  const you = board.you;
  let line: ReactNode;
  if (!you) line = "You have no coins yet. Win some in the Arcade to claim a place in the hall.";
  else if (you.rank === 1) line = "The throne is yours.";
  else {
    const above = board.top.find((entry) => entry.rank === you.rank - 1);
    line = above ? (
      <>
        {fmt(above.balance - you.balance + 1)} more coins to overtake <strong>{above.name}</strong> for rank {above.rank}.
      </>
    ) : (
      "Keep collecting to climb the ranks."
    );
  }
  return (
    <section aria-labelledby="tr3-yours" className="tr3-card tr3-yours">
      <span aria-hidden className="tr3-yours-icon">
        <Crown className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="tr3-yours" className="tr3-eyebrow">Your hoard</h2>
        <p className="tr3-yours-amount">
          {you ? fmt(you.balance) : "0"} <span>coins</span>
          {you ? <span className="tr3-yours-rank">rank {you.rank} of {fmt(board.players)}</span> : null}
        </p>
        <p className="tr3-yours-line">{line}</p>
      </div>
    </section>
  );
}

/** The Throne Room: the richest players by the coins in their wallet right now. */
export function ThroneRoom({ board }: { board: CoinLeaderboard }) {
  const top = board.top[0]?.balance ?? 0;
  const rest = board.top.slice(3);
  const youOutside = board.you && !board.top.some((entry) => entry.you) ? board.you : null;

  return (
    <div className="tr3">
      <header className="tr3-header">
        <p className="tr3-eyebrow">
          <Crown aria-hidden className="size-3.5" />
          The Throne Room
        </p>
        <h1 className="tr3-title">Who holds the most coins?</h1>
        <p className="tr3-sub">Ranked by the coins in each wallet right now, however they were won.</p>
      </header>

      <ThroneStage royals={board.top.slice(0, 3)} />

      <div className="tr3-lower">
        <YourHoard board={board} />
        {rest.length || youOutside ? (
          <section aria-labelledby="tr3-ledger" className="tr3-card">
            <h2 id="tr3-ledger" className="tr3-eyebrow tr3-ledger-title">
              <ScrollText aria-hidden className="size-4" />
              The Royal Ledger
            </h2>
            <ol className="tr3-ledger">
              {rest.map((entry) => <LedgerRow key={entry.rank} entry={entry} top={top} />)}
              {youOutside ? (
                <>
                  <li aria-hidden className="tr3-gap">⋯</li>
                  <LedgerRow entry={youOutside} top={top} />
                </>
              ) : null}
            </ol>
          </section>
        ) : null}
        <p className="tr3-footnote">
          {fmt(board.players)} {board.players === 1 ? "player holds" : "players hold"} coins. Balances are live: spend or win, and your place moves.
        </p>
      </div>
    </div>
  );
}
