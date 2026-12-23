"use client";

import "./case-fan.css";
import { useState, type CSSProperties } from "react";
import { Lock } from "lucide-react";
import type { ArtProfile, ArtSamples } from "@/components/inventory/item-art";
import type { InventoryType } from "@/lib/inventory";
import type { LootCase } from "@/lib/lootboxes";
import { RARITIES, rarityRank, type RarityId } from "@/lib/rarities";
import { RewardArt, artWidth } from "./case-rewards";
import { rarityStyle, rewardItem } from "./parts";

type Card = { item: string | null; kind: InventoryType | null; rarity: RarityId };

/** Places on the arc in degrees from the top, the best rewards first. */
const PLACES = [-15, 15, -48, 48, -82, 82];

/** A mixed handful of what the case can hold: every rarity in turn, as many different types as possible. */
function pickCards(lootCase: LootCase): Card[] {
  const tiers = [...lootCase.tiers].filter((tier) => tier.items.length).sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity));
  const cards: Card[] = [];
  // Game items are only an icon at this size and titles only text, so real artwork goes first.
  const used = (kind: InventoryType | null) => cards.filter((card) => card.kind === kind).length + (kind === "game" || kind === "title" ? 5 : 0);
  for (let round = 0; round < PLACES.length && cards.length < PLACES.length; round++) {
    for (const tier of tiers) {
      if (cards.length === PLACES.length) break;
      const known = tier.items.filter((entry) => entry.id && !cards.some((card) => card.item === entry.id));
      // Rewards still secret to the player get one locked card.
      if (!known.length && (round > 0 || tier.items.some((entry) => entry.id))) continue;
      const pool = known.length ? known : tier.items;
      const entry = pool.map((candidate) => ({ candidate, order: used(candidate.kind) + Math.random() })).sort((a, b) => a.order - b.order)[0].candidate;
      cards.push({ item: entry.id, kind: entry.kind, rarity: tier.rarity });
    }
  }
  return cards.sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity));
}

/** What the case can hold, fanned out behind it. Opening pulls the cards in. */
export function CaseFan({ lootCase, inside, profile, samples }: { lootCase: LootCase; inside: boolean; profile: ArtProfile; samples: ArtSamples }) {
  const [cards] = useState(() => pickCards(lootCase));
  return (
    <div className="cf" data-inside={inside || undefined} aria-hidden>
      {cards.map((card, index) => {
        const angle = (PLACES[index] * Math.PI) / 180;
        const place = { "--x": Math.sin(angle).toFixed(3), "--y": (-Math.cos(angle)).toFixed(3), "--a": `${PLACES[index] * 0.24}deg`, "--i": index } as CSSProperties;
        return (
          <div key={index} className="cf-card" style={place}>
            <div className="cf-tile" style={{ ...rarityStyle(card.rarity), "--w": artWidth(card.kind) } as CSSProperties}>
              <span className="cf-art">
                <span className="cf-scale">
                  {card.item && card.kind ? <RewardArt result={{ ...card, item: card.item, kind: card.kind }} profile={profile} samples={samples} /> : <Lock className="size-14 text-(--rarity)" />}
                </span>
              </span>
              <span className="cf-name">{card.item ? (rewardItem({ item: card.item, rarity: card.rarity })?.name ?? card.item) : "Secret item"}</span>
              <span className="cf-rarity">{RARITIES[card.rarity].label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
