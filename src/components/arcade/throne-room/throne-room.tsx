"use client";

import { useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, Coins } from "lucide-react";
import { ProfileAvatar } from "@/components/layout/profile-avatar";
import type { CoinLeader, CoinLeaderboard } from "@/lib/gambling-stats";
import type { ThroneScene } from "./throne-scene";
import { ThroneStage } from "./throne-stage";
import "./throne-room.css";

const fmt = (value: number) => value.toLocaleString("en");

function Place({ entry, top, onVisit }: { entry: CoinLeader; top: number; onVisit?: (rank: number) => void }) {
  return (
    <li className="tr3-place" data-rank={entry.rank} data-you={entry.you || undefined} aria-current={entry.you ? "true" : undefined}>
      <span className="tr3-place-rank">{entry.rank}</span>
      <ProfileAvatar name={entry.name} src={null} imageSrc={entry.avatar} decoration={null} className="tr3-place-face" />
      <span className="tr3-place-name">
        <span className="truncate">{entry.name}</span>
        {entry.you ? <span className="tr3-you">you</span> : null}
      </span>
      <span className="tr3-place-coins">{fmt(entry.balance)}</span>
      <span aria-hidden className="tr3-place-bar">
        <span style={{ width: `${top > 0 ? Math.max(0.8, (entry.balance / top) * 100) : 0}%` }} />
      </span>
      {onVisit ? <button type="button" className="tr3-visit" title={`Go to ${entry.name}`} aria-label={`Go to ${entry.name} in the hall`} onClick={() => onVisit(entry.rank)} /> : null}
    </li>
  );
}

/** What it takes to climb: always in view under the ranking. */
function YourPlace({ board }: { board: CoinLeaderboard }) {
  const { you, top } = board;
  const above = you && top.find((entry) => entry.rank === you.rank - 1);
  const next = you && top.find((entry) => entry.rank === you.rank + 1);
  return (
    <section aria-label="Your place" className="tr3-yours">
      <p className="tr3-yours-place">
        {you ? `You are number ${fmt(you.rank)}` : "You have no coins yet"}
        {you ? (
          <span>
            <Coins aria-hidden className="size-4" />
            {fmt(you.balance)}
          </span>
        ) : null}
      </p>
      <p className="tr3-yours-line">
        {!you ? (
          "Win some in the Arcade to claim a place in the hall."
        ) : you.rank === 1 ? (
          next ? <>The throne is yours. <strong>{next.name}</strong> is {fmt(you.balance - next.balance)} coins behind you.</> : "The throne is yours."
        ) : above ? (
          <><strong>{fmt(above.balance - you.balance + 1)}</strong> more coins to overtake <strong>{above.name}</strong>.</>
        ) : (
          <>You are {fmt((top.at(-1)?.balance ?? 0) - you.balance + 1)} coins away from this list.</>
        )}
      </p>
    </section>
  );
}

/** The Throne Room: the coins leaderboard, set in a treasure hall that fills the page. */
export function ThroneRoom({ board }: { board: CoinLeaderboard }) {
  const top = board.top[0]?.balance ?? 0;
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
            {board.top.map((entry) => <Place key={entry.rank} entry={entry} top={top} onVisit={entry.rank <= 10 ? visit : undefined} />)}
          </ol>
        ) : null}
        <YourPlace board={board} />
      </aside>
    </div>
  );
}
