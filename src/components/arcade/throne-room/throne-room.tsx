"use client";

import { useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProfileAvatar } from "@/components/layout/profile-avatar";
import type { CoinLeader, CoinLeaderboard } from "@/lib/gambling-stats";
import type { ThroneScene } from "./throne-scene";
import { ThroneStage } from "./throne-stage";
import "./throne-room.css";

const fmt = (value: number) => value.toLocaleString("en");

/** What it takes to climb, under your own name. */
function climb({ you, top }: CoinLeaderboard) {
  if (!you) return null;
  const above = top.find((entry) => entry.rank === you.rank - 1);
  const next = top.find((entry) => entry.rank === you.rank + 1);
  if (you.rank === 1) return next ? `${fmt(you.balance - next.balance)} ahead of ${next.name}` : "The throne is yours";
  if (above) return `${fmt(above.balance - you.balance + 1)} more to overtake ${above.name}`;
  return `${fmt((top.at(-1)?.balance ?? 0) - you.balance + 1)} more to reach this list`;
}

function Place({ entry, goal, onVisit }: { entry: CoinLeader; goal: string | null; onVisit?: (rank: number) => void }) {
  return (
    <li className="tr3-place" data-rank={entry.rank} data-you={entry.you || undefined} aria-current={entry.you ? "true" : undefined}>
      <span className="tr3-place-rank">{fmt(entry.rank)}</span>
      <ProfileAvatar name={entry.name} src={null} imageSrc={entry.avatar} decoration={null} className="tr3-place-face" />
      <span className="tr3-place-name">
        <span className="truncate">{entry.name}</span>
        {entry.you ? <span className="tr3-you">You</span> : null}
      </span>
      <span className="tr3-place-coins">{fmt(entry.balance)}</span>
      {entry.you && goal ? <span className="tr3-place-goal">{goal}</span> : null}
      {onVisit ? <button type="button" className="tr3-visit" title={`Go to ${entry.name}`} aria-label={`Go to ${entry.name} in the hall`} onClick={() => onVisit(entry.rank)} /> : null}
    </li>
  );
}

/** The Throne Room: the coins leaderboard, set in a treasure hall that fills the page. */
export function ThroneRoom({ board }: { board: CoinLeaderboard }) {
  const goal = climb(board);
  const { you } = board;
  const royals = useMemo(() => board.top.slice(0, 10), [board.top]);
  const scene = useRef<ThroneScene | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const onScene = useCallback((next: ThroneScene | null) => {
    scene.current = next;
  }, []);
  const visit = (rank: number) => {
    if (!scene.current) return;
    scene.current.visit(rank);
    // On phones the hall is above the list.
    page.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  return (
    <div ref={page} className="tr3 scroll-mt-14 -mb-24 md:-mb-10">
      <ThroneStage royals={royals} onScene={onScene} />
      <aside className="tr3-board" aria-labelledby="tr3-title">
        <header className="tr3-header">
          <Link href="/arcade" className="tr3-back">
            <ArrowLeft aria-hidden className="size-4" />
            Arcade
          </Link>
          <h1 id="tr3-title" className="tr3-title">The richest players</h1>
          <p className="tr3-sub">
            {fmt(board.players)} {board.players === 1 ? "player" : "players"}, ranked by the coins they hold right now.
          </p>
        </header>
        {board.top.length ? (
          <ol className="tr3-ranking" tabIndex={0} aria-label="Ranking">
            {board.top.map((entry) => <Place key={entry.rank} entry={entry} goal={goal} onVisit={entry.rank <= 10 ? visit : undefined} />)}
            {you && !board.top.some((entry) => entry.you) ? <Place entry={{ ...you, you: true }} goal={goal} /> : null}
          </ol>
        ) : null}
        {you ? null : <p className="tr3-newcomer">You have no coins yet. Win some in the Arcade to claim a place.</p>}
      </aside>
    </div>
  );
}
