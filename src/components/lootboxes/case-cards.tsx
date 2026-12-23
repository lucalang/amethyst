"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { ItemArt, toneOf, toneStyle, type ArtProfile, type ArtSamples } from "@/components/inventory/item-art";
import { useMotionLevel } from "@/components/showcase/motion";
import { Skeleton } from "@/components/ui/skeleton";
import { typeLabel, type LootResult } from "@/lib/lootboxes";
import { RARITIES, isCutsceneRarity, rarityRank, type RarityId } from "@/lib/rarities";
import { RarityTag, TypeIcon, rarityStyle, rewardItem } from "./parts";

const CosmeticPreview = dynamic(() => import("@/components/arcade/shop/preview").then((mod) => mod.CosmeticPreview), {
  ssr: false,
  loading: () => <Skeleton className="mx-auto aspect-[4/3] w-full max-w-[24rem] rounded-xl" />,
});

/** How big a moment a pull gets: 0 plain, 1 Epic, 2 Legendary and Mythic, 3 Secret or higher. */
export const pullTier = (rarity: RarityId) => (isCutsceneRarity(rarity) ? 3 : rarityRank(rarity) >= rarityRank("legendary") ? 2 : rarityRank(rarity) >= rarityRank("epic") ? 1 : 0);

export const pullName = (result: LootResult) => rewardItem(result)?.name ?? result.item;

/** The reward in use: a frame around artwork, a decoration on the player's picture, a game's own preview. */
export function RewardArt({ result, profile, samples, large = false }: { result: LootResult; profile: ArtProfile; samples: ArtSamples; large?: boolean }) {
  const effects = useMotionLevel();
  const item = rewardItem(result);
  if (!item) return <TypeIcon kind={result.kind} className={large ? "size-20 text-(--rarity)" : "size-10 text-(--rarity)"} />;
  if (large && item.type === "game") {
    return (
      <span className="block w-full max-w-[24rem]">
        <CosmeticPreview game={item.game} look={{ [item.category]: item.slug }} focus={item.category} effects={effects} />
      </span>
    );
  }
  return (
    <span className="grid max-w-full place-items-center" style={toneStyle(toneOf(item))}>
      <ItemArt item={item} profile={profile} samples={samples} large={large} />
    </span>
  );
}

export function PullStatus({ result }: { result: LootResult }) {
  if (!result.duplicate) return <span className="co-new">New</span>;
  return <span className="co-owned">{result.refund > 0 ? <span className="co-coins">+{result.refund.toLocaleString("en")} Coins</span> : "Already owned"}</span>;
}

function CardBack() {
  return (
    <svg viewBox="0 0 100 140" className="co-back-art" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="0.9">
        <path d="M14 7H86V14H93V126H86V133H14V126H7V14H14Z" />
        <path d="M18 12H82V18H88V122H82V128H18V122H12V18H18Z" strokeWidth="0.4" opacity="0.7" />
        <path d="M50 30 72 70 50 110 28 70Z" strokeWidth="0.5" />
        <path d="M50 38 67 70 50 102 33 70Z" strokeWidth="0.35" opacity="0.7" />
        {[0, 90, 180, 270].map((turn) => (
          <path key={turn} d="M50 22c-4 5-10 5-12 1 4-1 5 3 2 5M50 22c4 5 10 5 12 1-4-1-5 3-2 5" strokeWidth="0.5" transform={turn % 180 ? `rotate(${turn} 50 70) translate(0 22)` : `rotate(${turn} 50 70)`} />
        ))}
      </g>
      <g className="co-back-gem">
        <path d="M50 52 62 63 62 77 50 88 38 77 38 63Z" fill="var(--case)" />
        <path d="M50 52 62 63 50 66 38 63Z" fill="var(--case-glow)" opacity="0.85" />
        <path d="M38 63 50 66 50 88 38 77Z" fill="var(--case-glow)" opacity="0.35" />
        <path d="M50 66 62 63 62 77 50 88Z" fill="#000" opacity="0.28" />
        <path d="M50 52 62 63 62 77 50 88 38 77 38 63Z" fill="none" stroke="currentColor" strokeWidth="1.1" />
      </g>
    </svg>
  );
}

const columns = (count: number) => (count <= 5 ? count : 5);
const narrowColumns = (count: number) => (count === 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4);

/** One batch as cards: dealt out of the case face down, each turned over by the player. */
export function CaseCards({
  results,
  flipped,
  locked,
  profile,
  samples,
  onPick,
  onDealt,
  refs,
}: {
  results: LootResult[];
  flipped: readonly boolean[];
  locked: boolean;
  profile: ArtProfile;
  samples: ArtSamples;
  /** A face-down card is turned, a face-up one is looked at. */
  onPick: (index: number) => void;
  onDealt: (index: number) => void;
  refs: RefObject<(HTMLButtonElement | null)[]>;
}) {
  const motion = useMotionLevel();
  const root = useRef<HTMLUListElement>(null);
  const [dealt, setDealt] = useState(false);
  const count = results.length;
  const deal = useRef(onDealt);
  useEffect(() => {
    deal.current = onDealt;
  }, [onDealt]);

  // Every card rises out of the open case, which stands at the bottom centre.
  useEffect(() => {
    const cards = Array.from(root.current?.children ?? []) as HTMLElement[];
    const gap = count > 1 ? 75 : 0;
    const timers = cards.map((_, index) => window.setTimeout(() => deal.current(index), index * gap + 60));
    const flights = cards.map((card, index) => {
      const box = card.getBoundingClientRect();
      const x = window.innerWidth / 2 - (box.left + box.width / 2);
      const y = window.innerHeight * 0.8 - (box.top + box.height / 2);
      return card.animate(
        [
          { transform: `translate(${x}px, ${y}px) scale(0.18) rotate(${(index % 2 ? 1 : -1) * 14}deg)`, opacity: 0, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
          { opacity: 1, offset: 0.25 },
          { transform: "translate(0, -14px) scale(1.03)", opacity: 1, offset: 0.78, easing: "ease-in-out" },
          { transform: "none", opacity: 1 },
        ],
        { duration: motion === "full" ? 820 : 420, delay: index * gap, fill: "backwards" },
      );
    });
    Promise.all(flights.map((flight) => flight.finished)).then(
      () => setDealt(true),
      () => undefined,
    );
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      flights.forEach((flight) => flight.cancel());
    };
  }, [count, motion]);

  const style = { "--cols": columns(count), "--rows": Math.ceil(count / columns(count)), "--cols-s": narrowColumns(count), "--rows-s": Math.ceil(count / narrowColumns(count)) } as CSSProperties;
  return (
    <ul ref={root} className="co-cards" style={style} data-count={count === 1 ? "one" : count <= 5 ? "few" : "many"} aria-label="Rewards">
      {results.map((result, index) => {
        const up = flipped[index];
        const tier = pullTier(result.rarity);
        return (
          // Secret or higher only shows that it is special; which one stays hidden until the card turns.
          <li key={index} className="co-slot" data-tier={tier} data-up={up || undefined} data-dealt={dealt || undefined} style={{ ...rarityStyle(up || tier < 3 ? result.rarity : "exalted"), "--i": index } as CSSProperties}>
            <button
              ref={(node) => {
                refs.current[index] = node;
              }}
              type="button"
              className="co-card"
              disabled={locked}
              onClick={() => onPick(index)}
              aria-label={up ? `${pullName(result)}, ${RARITIES[result.rarity].label}, ${result.duplicate ? "already owned" : "new"}. Look closer` : `Turn card ${index + 1} of ${count}`}
            >
              <span className="co-card-in">
                <span className="co-face co-back">
                  <CardBack />
                </span>
                <span className="co-face co-front" aria-hidden={!up}>
                  {up ? (
                    <>
                      <span className="co-front-art">
                        <span className="co-front-scale">
                          <RewardArt result={result} profile={profile} samples={samples} />
                        </span>
                      </span>
                      <span className="co-front-text">
                        <span className="co-front-name">{pullName(result)}</span>
                        <span className="co-front-rarity">{RARITIES[result.rarity].label}</span>
                        <PullStatus result={result} />
                      </span>
                    </>
                  ) : null}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** One reward filling the stage, standing in the light of the case. */
export function Spotlight({ result, profile, samples, onClose }: { result: LootResult; profile: ArtProfile; samples: ArtSamples; onClose?: () => void }) {
  const tier = pullTier(result.rarity);
  return (
    <div className="co-spot" data-tier={tier} style={rarityStyle(result.rarity)} onClick={onClose}>
      {tier >= 2 ? <span aria-hidden className="co-rings" /> : null}
      <div className="co-spot-in">
        <div className="co-spot-art" aria-hidden>
          <RewardArt result={result} profile={profile} samples={samples} large />
        </div>
        <div className="co-spot-text" aria-live="polite">
          <p className="co-spot-name">{pullName(result)}</p>
          <p className="co-spot-line">
            <RarityTag rarity={result.rarity} />
            <span>{typeLabel(result.kind)}</span>
            <PullStatus result={result} />
          </p>
          {result.duplicate ? <p className="co-spot-note">You already own this one, so it turned into Coins.</p> : null}
        </div>
      </div>
    </div>
  );
}

/** Coins that burst out of a duplicate and fly to the balance. */
export function flyCoins(layer: HTMLElement, from: DOMRect, to: DOMRect, amount: number) {
  const count = Math.min(14, 4 + Math.round(Math.log2(amount + 1)));
  for (let i = 0; i < count; i++) {
    const coin = document.createElement("span");
    coin.className = "co-coin";
    layer.append(coin);
    const x = from.left + from.width / 2;
    const y = from.top + from.height / 2;
    const angle = (i / count) * Math.PI * 2 + Math.random();
    const reach = 36 + Math.random() * 46;
    const flight = coin.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(0.3)`, opacity: 0, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)" },
        { transform: `translate(${x + Math.cos(angle) * reach}px, ${y + Math.sin(angle) * reach}px) scale(1)`, opacity: 1, offset: 0.35, easing: "cubic-bezier(0.6, 0, 0.8, 0.6)" },
        { transform: `translate(${to.left + 12}px, ${to.top + to.height / 2}px) scale(0.55)`, opacity: 1 },
      ],
      { duration: 850 + Math.random() * 150, delay: i * 28, fill: "both" },
    );
    flight.finished.then(
      () => coin.remove(),
      () => coin.remove(),
    );
  }
}
