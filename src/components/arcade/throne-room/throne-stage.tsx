"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Coins, Crown } from "lucide-react";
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
            <span className="tr3-plaque-title">{TITLES[royal.rank - 1]}</span>
            <span className="tr3-plaque-name">
              {royal.name}
              {royal.you ? <span className="tr3-plaque-you">you</span> : null}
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
 * The hall itself: a Three.js scene (loaded on demand) with the top three on the throne and pedestals. Screen
 * readers get the same three as a list.
 */
export function ThroneStage({ royals }: { royals: CoinLeader[] }) {
  const motion = useMotionLevel();
  const stage = useRef<HTMLDivElement>(null);
  // Checked in the browser only; the server renders the hall's frame and the scene fills it.
  const webgl = useSyncExternalStore(noSubscription, webglAvailable, () => true);
  const [loaded, setLoaded] = useState<"loading" | "3d" | "flat">("loading");
  const mode = webgl ? loaded : "flat";

  useEffect(() => {
    const container = stage.current;
    if (!container || royals.length === 0 || !webgl) return;
    let scene: ThroneScene | null = null;
    let cancelled = false;
    import("./throne-scene")
      .then(({ createThroneScene }) => {
        if (cancelled) return;
        scene = createThroneScene(container, {
          royals: royals.slice(0, 3).map(({ name, balance, you, rank }) => ({ name, balance, you, rank })),
          motion,
          onFail: () => {
            scene?.destroy();
            scene = null;
            setLoaded("flat");
          },
        });
        setLoaded("3d");
      })
      .catch(() => !cancelled && setLoaded("flat"));
    return () => {
      cancelled = true;
      scene?.destroy();
    };
  }, [royals, motion, webgl]);

  if (royals.length === 0) return <p className="tr3-empty">The hall stands empty. Win coins in the Arcade to take the throne.</p>;

  return (
    <div className="tr3-stage-wrap">
      {mode === "flat" ? (
        <FlatPodium royals={royals} />
      ) : (
        <div ref={stage} className={cn("tr3-stage", mode === "loading" && "tr3-stage-loading")} role="img" aria-label={`The Throne Room. ${royals.slice(0, 3).map((royal) => `${TITLES[royal.rank - 1]}: ${royal.name}, ${fmt(royal.balance)} coins`).join(". ")}.`}>
          {mode === "loading" ? <span className="tr3-loading">Opening the hall…</span> : null}
        </div>
      )}
    </div>
  );
}
