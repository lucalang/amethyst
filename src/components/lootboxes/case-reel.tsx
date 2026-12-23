"use client";

import "./case-reel.css";
import { memo, useEffect, useEffectEvent, useRef, type CSSProperties, type RefObject } from "react";
import { Lock } from "lucide-react";
import type { ArtProfile, ArtSamples } from "@/components/inventory/item-art";
import { useMotionLevel } from "@/components/showcase/motion";
import type { InventoryType } from "@/lib/inventory";
import { caseOdds, type LootCase, type LootResult } from "@/lib/lootboxes";
import { RARITIES, type RarityId } from "@/lib/rarities";
import { PullStatus, RewardArt, artWidth, pullName, pullTier } from "./case-rewards";
import { rarityStyle, rewardItem } from "./parts";

type Tile = { item: string | null; kind: InventoryType | null; rarity: RarityId };
/** One case's strip: what rushes past, where the stored result sits, and how far off centre it first stops. */
export type Lane = { tiles: Tile[]; win: number; jitter: number };

/** Tiles on each side of the marker, so a reel is filled from its first to its last moment. */
const LEAD = 6;
const LEAD_ROWS = 5;

/** A strip of rewards drawn from the case's own odds (at the result's luck), with the stored result near its end. */
export function buildLane(result: LootResult, lootCase: LootCase | undefined, single: boolean): Lane {
  const odds = lootCase ? caseOdds(lootCase.tiers, result.luck) : [];
  const decoy = (): Tile => {
    let roll = Math.random();
    const tier = odds.find((entry) => (roll -= entry.chance) < 0) ?? odds[0];
    if (!tier) return result;
    const entry = tier.items[Math.floor(Math.random() * tier.items.length)];
    return { item: entry.id, kind: entry.kind, rarity: tier.rarity };
  };
  // With several rows each strip is shorter: ten of them hold real artwork at once.
  const win = single ? 44 : 20;
  const tiles = Array.from({ length: win + (single ? LEAD : LEAD_ROWS) + 1 }, (_, index) => (index === win ? result : decoy()));
  return { tiles, win, jitter: (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.26) };
}

const Strip = memo(function Strip({ lane, profile, samples }: { lane: Lane; profile: ArtProfile; samples: ArtSamples }) {
  return (
    <div className="cr-strip">
      {lane.tiles.map((tile, index) => (
        <span key={index} className="cr-tile" data-win={index === lane.win || undefined} style={{ ...rarityStyle(tile.rarity), "--w": artWidth(tile.kind) } as CSSProperties}>
          <span className="cr-art">
            <span className="cr-scale">{tile.item ? <RewardArt result={{ ...tile, item: tile.item }} profile={profile} samples={samples} /> : <Lock className="size-9 text-(--rarity)" />}</span>
          </span>
          <span className="cr-name">{tile.item ? (rewardItem({ item: tile.item, rarity: tile.rarity })?.name ?? tile.item) : "Secret item"}</span>
          <span className="cr-rarity">{RARITIES[tile.rarity].label}</span>
        </span>
      ))}
    </div>
  );
});

const columns = (count: number) => (count <= 5 ? count : 5);
const narrowColumns = (count: number) => (count === 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4);

/**
 * The reels, always sideways. One case spins a wide band past a marker; several cases spin in rows and stop one after another.
 * The results are stored before this mounts: the strips only land on them. Once landed, every reward can be looked at.
 */
export function CaseReel({
  lanes,
  results,
  landed,
  locked,
  profile,
  samples,
  onTick,
  onStop,
  onLanded,
  onPick,
  refs,
}: {
  lanes: Lane[];
  results: LootResult[];
  landed: boolean;
  locked: boolean;
  profile: ArtProfile;
  samples: ArtSamples;
  onTick: () => void;
  /** A reel came to rest. */
  onStop: (index: number) => void;
  onLanded: () => void;
  onPick: (index: number) => void;
  refs: RefObject<(HTMLButtonElement | null)[]>;
}) {
  const motion = useMotionLevel();
  const root = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const single = lanes.length === 1;
  const tick = useEffectEvent(onTick);
  const stopped = useEffectEvent(onStop);
  const finished = useEffectEvent(onLanded);

  useEffect(() => {
    const box = root.current;
    if (!box || landed) return;
    const reels = Array.from(box.querySelectorAll<HTMLElement>(".cr-reel"));
    const strips = reels.map((reel) => reel.querySelector<HTMLElement>(".cr-strip")!);
    const full = motion === "full";
    let frame = 0;
    let ticked = 0;
    let gone = false;
    const lead = single ? LEAD : LEAD_ROWS;
    const passed: number[] = strips.map(() => lead);

    // Layout sizes, unaffected by the entrance's scaling.
    const along = (el: HTMLElement) => el.offsetLeft + el.offsetWidth / 2;
    const pitches = strips.map((strip) => along(strip.children[1] as HTMLElement) - along(strip.children[0] as HTMLElement));
    const starts = strips.map((strip) => along(strip.children[0] as HTMLElement));
    const middles = reels.map((reel) => reel.clientWidth / 2);
    const shift = (value: number) => `translate3d(${value}px, 0, 0)`;

    const spins = strips.map((strip, index) => {
      const { win, jitter } = lanes[index];
      const centre = middles[index] - along(strip.children[win] as HTMLElement);
      const off = centre - jitter * pitches[index];
      const time = (single ? 5600 : 2800 + index * 240) * (full ? 1 : 0.55);
      // A long run-out, a stop somewhere on the winning tile, then it slides to the middle.
      return strip.animate(
        [
          { transform: shift(middles[index] - starts[index] - lead * pitches[index]), easing: "cubic-bezier(0.12, 0.62, 0.08, 1)" },
          { transform: shift(off), offset: 0.93, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
          { transform: shift(centre) },
        ],
        { duration: time, delay: 90, fill: "both" },
      );
    });

    const watch = (now: number) => {
      frame = requestAnimationFrame(watch);
      // Reading a position makes the browser recalculate, so several reels tick by the next one to stop.
      const next = spins.findIndex((spin) => spin.playState === "running");
      strips.forEach((strip, index) => {
        if (index !== next) return;
        const matrix = new DOMMatrixReadOnly(getComputedStyle(strip).transform);
        const travelled = (middles[index] - matrix.m41 - starts[index]) / pitches[index];
        const at = Math.floor(travelled + 0.5);
        if (at > passed[index]) {
          passed[index] = at;
          // The light behind the middle takes the colour of whatever passes.
          const under = lanes[index].tiles[at];
          if (single && under) box.style.setProperty("--now", RARITIES[under.rarity].color);
          // Fast stretches would blur into noise, so ticks keep a small distance.
          if (now - ticked > 48) {
            ticked = now;
            tick();
            if (single) marker.current?.animate([{ transform: "rotate(-13deg)" }, { transform: "none" }], { duration: 150, easing: "ease-out" });
          }
        }
        if (single && full) {
          // Tiles swell while they pass the marker.
          for (let i = Math.max(0, at - 2); i <= at + 2; i++) {
            const tile = strip.children[i] as HTMLElement | undefined;
            if (tile) tile.style.scale = String(0.88 + 0.26 * Math.max(0, 1 - Math.abs(i - travelled) / 1.5));
          }
        }
      });
    };
    frame = requestAnimationFrame(watch);

    spins.forEach((spin, index) =>
      spin.finished.then(
        () => {
          if (gone) return;
          reels[index].dataset.stopped = "";
          if (single) box.dataset.won = String(pullTier(lanes[index].tiles[lanes[index].win].rarity));
          stopped(index);
        },
        () => undefined,
      ),
    );
    let timer = 0;
    Promise.all(spins.map((spin) => spin.finished)).then(
      () => {
        cancelAnimationFrame(frame);
        if (!gone) timer = window.setTimeout(() => finished(), single ? 750 : 500);
      },
      () => undefined,
    );
    return () => {
      gone = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      spins.forEach((spin) => spin.cancel());
    };
  }, [lanes, landed, motion, single]);

  const count = lanes.length;
  const style = { "--cols": columns(count), "--rows": Math.ceil(count / columns(count)), "--cols-s": narrowColumns(count), "--rows-s": Math.ceil(count / narrowColumns(count)) } as CSSProperties;
  if (!landed) {
    return (
      <div ref={root} className={single ? "cr-band" : "cr-rows"} style={{ ...style, "--n": count, "--half": Math.ceil(count / 2) } as CSSProperties} data-count={count <= 5 ? "few" : "many"} aria-hidden>
        {single ? <span className="cr-glow" /> : null}
        {lanes.map((lane, index) => (
          <div key={index} className="cr-reel" style={{ "--won": RARITIES[lane.tiles[lane.win].rarity].color } as CSSProperties}>
            <Strip lane={lane} profile={profile} samples={samples} />
          </div>
        ))}
        {single ? (
          <>
            <span ref={marker} className="cr-marker" />
            <span className="cr-marker" data-below />
            <span className="cr-burst" />
          </>
        ) : null}
      </div>
    );
  }
  if (single) return null;
  return (
    <ul className="cr-grid" style={style} data-count={count <= 5 ? "few" : "many"} data-landed aria-label="Rewards">
      {results.map((result, index) => (
        <li key={index} className="cr-reel" style={{ ...rarityStyle(result.rarity), "--i": index, "--w": artWidth(result.kind) } as CSSProperties} data-tier={pullTier(result.rarity)}>
          <button
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            className="cr-tile cr-won"
            disabled={locked}
            onClick={() => onPick(index)}
            aria-label={`${pullName(result)}, ${RARITIES[result.rarity].label}, ${result.duplicate ? "already owned" : "new"}. Look closer`}
          >
            <span className="cr-art">
              <span className="cr-scale">
                <RewardArt result={result} profile={profile} samples={samples} />
              </span>
            </span>
            <span className="cr-name">{pullName(result)}</span>
            <span className="cr-foot">
              <PullStatus result={result} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
