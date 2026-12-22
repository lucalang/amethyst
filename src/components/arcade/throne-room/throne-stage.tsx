"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Coins, Crown } from "lucide-react";
import { ProfileAvatar } from "@/components/layout/profile-avatar";
import { useMotionLevel, webglAvailable } from "@/components/showcase/motion";
import type { CoinLeader } from "@/lib/gambling-stats";
import { cn } from "@/lib/utils";
import type { ThroneScene } from "./throne-scene";

const fmt = (value: number) => value.toLocaleString("en");
const noSubscription = () => () => {};
const TITLES = ["The Sovereign", "Second", "Third"];

/** Without WebGL (or on a device too slow for the hall): the same three, on a plain podium. */
function FlatPodium({ royals }: { royals: CoinLeader[] }) {
  const order = [royals[1], royals[0], royals[2]];
  return (
    <ol className="tr3-flat" aria-label="The three richest players">
      {order.map((royal, slot) =>
        royal ? (
          <li key={royal.rank} className="tr3-flat-step" data-rank={royal.rank} data-you={royal.you || undefined} style={{ order: slot }}>
            {royal.rank === 1 ? <Crown aria-hidden className="tr3-flat-crown" /> : null}
            <ProfileAvatar name={royal.name} src={null} imageSrc={royal.avatar} decoration={null} className="tr3-flat-face" />
            <span className="tr3-plaque-title">{TITLES[royal.rank - 1]}</span>
            <span className="tr3-plaque-name">
              {royal.name}
              {royal.you ? <span className="tr3-you">you</span> : null}
            </span>
            <span className="tr3-plaque-coins">
              <Coins aria-hidden className="size-4" />
              {fmt(royal.balance)}
            </span>
            <span aria-hidden className="tr3-flat-block">{royal.rank}</span>
          </li>
        ) : (
          <li key={`empty-${slot}`} aria-hidden className="tr3-flat-step" style={{ order: slot }} />
        ),
      )}
    </ol>
  );
}

/**
 * The hall itself: a Three.js scene (loaded on demand, behind a still of the same view) with the top three at the
 * throne and the plinths. Screen readers get the same three as text.
 */
export function ThroneStage({ royals, onScene }: { royals: CoinLeader[]; onScene: (scene: ThroneScene | null) => void }) {
  const motion = useMotionLevel();
  const stage = useRef<HTMLDivElement>(null);
  // Checked in the browser only; the server renders the hall's frame and the scene fills it.
  const webgl = useSyncExternalStore(noSubscription, webglAvailable, () => true);
  const [loaded, setLoaded] = useState<"loading" | "3d" | "flat">("loading");
  const mode = webgl ? loaded : "flat";
  const [away, setAway] = useState(false);
  const hall = useRef<ThroneScene | null>(null);

  useEffect(() => {
    const container = stage.current;
    if (!container || royals.length === 0 || !webgl) return;
    let scene: ThroneScene | null = null;
    let cancelled = false;
    import("./throne-scene")
      .then(({ createThroneScene }) => {
        if (cancelled) return;
        scene = createThroneScene(container, {
          royals: royals.slice(0, 10).map(({ name, balance, you, rank, avatar }) => ({ name, balance, you, rank, avatar })),
          motion,
          covered: () => {
            const board = container.closest(".tr3")?.querySelector<HTMLElement>(".tr3-board");
            return board && getComputedStyle(board).position === "absolute" ? board.offsetWidth : 0;
          },
          onAway: (value) => !cancelled && setAway(value),
          onReady: () => {
            if (cancelled) return;
            hall.current = scene;
            onScene(scene);
            setLoaded("3d");
          },
          onFail: () => {
            scene?.destroy();
            scene = null;
            hall.current = null;
            onScene(null);
            setLoaded("flat");
          },
        });
      })
      .catch(() => !cancelled && setLoaded("flat"));
    return () => {
      cancelled = true;
      hall.current = null;
      onScene(null);
      scene?.destroy();
    };
  }, [royals, motion, webgl, onScene]);

  if (royals.length === 0) return <p className="tr3-empty">The hall stands empty. Win coins in the Arcade to take the throne.</p>;

  return (
    <div className="tr3-stage-wrap">
      {mode === "flat" ? (
        <FlatPodium royals={royals} />
      ) : (
        <>
        <div ref={stage} className={cn("tr3-stage", mode === "loading" && "tr3-stage-loading")} role="img" aria-label={`The Throne Room. ${royals.slice(0, 3).map((royal) => `${TITLES[royal.rank - 1]}: ${royal.name}, ${fmt(royal.balance)} coins`).join(". ")}.`}>
          {mode === "loading" ? <span className="tr3-loading">Opening the hall…</span> : null}
        </div>
        {mode === "3d" ? (
          <div className="tr3-guide">
            {away ? <button type="button" className="tr3-home" onClick={() => hall.current?.home()}>Back to the podium</button> : null}
            <span className="tr3-guide-mouse">Drag to look around, scroll to zoom, click a player to fly to them</span>
            <span className="tr3-guide-touch">Swipe sideways to look around, tap a player to fly to them</span>
          </div>
        ) : null}
        </>
      )}
    </div>
  );
}
