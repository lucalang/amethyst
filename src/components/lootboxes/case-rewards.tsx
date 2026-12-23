"use client";

import dynamic from "next/dynamic";
import { ItemArt, toneOf, toneStyle, type ArtProfile, type ArtSamples } from "@/components/inventory/item-art";
import { useMotionLevel } from "@/components/showcase/motion";
import { Skeleton } from "@/components/ui/skeleton";
import type { InventoryType } from "@/lib/inventory";
import { typeLabel, type LootResult } from "@/lib/lootboxes";
import { isCutsceneRarity, rarityRank, type RarityId } from "@/lib/rarities";
import { RarityTag, TypeIcon, rarityStyle, rewardItem } from "./parts";

const CosmeticPreview = dynamic(() => import("@/components/arcade/shop/preview").then((mod) => mod.CosmeticPreview), {
  ssr: false,
  loading: () => <Skeleton className="mx-auto aspect-[4/3] w-full max-w-[24rem] rounded-xl" />,
});

/** How big a moment a pull gets: 0 plain, 1 Epic, 2 Legendary and Mythic, 3 Secret or higher. */
export const pullTier = (rarity: RarityId) => (isCutsceneRarity(rarity) ? 3 : rarityRank(rarity) >= rarityRank("legendary") ? 2 : rarityRank(rarity) >= rarityRank("epic") ? 1 : 0);

/** How wide each type's artwork really is, so it can fill a card. */
const ART_WIDTHS: Partial<Record<InventoryType, number>> = { frame: 6.6, avatar_decoration: 6, badge: 5.2, game: 5.6 };
export const artWidth = (kind: InventoryType | null) => `${(kind && ART_WIDTHS[kind]) || 10}rem`;

export const pullName = (result: LootResult) => rewardItem(result)?.name ?? result.item;

/** The reward in use: a frame around artwork, a decoration on the player's picture, a game's own preview. */
export function RewardArt({ result, profile, samples, large = false }: { result: Pick<LootResult, "item" | "kind" | "rarity">; profile: ArtProfile; samples: ArtSamples; large?: boolean }) {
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
      <ItemArt item={item} profile={profile} samples={samples} large={large} eager />
    </span>
  );
}

export function PullStatus({ result }: { result: LootResult }) {
  if (!result.duplicate) return <span className="co-new">New</span>;
  return <span className="co-owned">{result.refund > 0 ? <span className="co-coins">+{result.refund.toLocaleString("en")} Coins</span> : "Already owned"}</span>;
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
