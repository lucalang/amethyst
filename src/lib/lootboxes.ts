import * as z from "zod";
import { NO_BOOST, boostSchema } from "@/lib/boosters";
import { frameCaseId } from "@/lib/frames";
import { INVENTORY_TYPES, INVENTORY_TYPE_LABELS, type InventoryType } from "@/lib/inventory";
import { giftSchema } from "@/lib/overrides";
import { RARITY_IDS } from "@/lib/rarities";

/**
 * Lootboxes: cases bought with coins and opened for cosmetics. The database owns prices, drop tables,
 * quantities and results (`loot_cases`, `loot_case_rarities`, `loot_case_items`); this file describes how
 * cases look (`trim` is the metal of its fittings). A new case needs rows there and an entry in LOOT_CASES. `model` is its rendered case in public/cases:
 * a still (.webp) and the opening movement (.bin). The folder is versioned, since its files are cached for good.
 */
export const LOOT_CASES: Record<string, { name: string; tagline: string; hue: string; glow: string; trim: string; model?: string }> = {
  release: {
    name: "Release Case",
    tagline: "The first case: frames, decorations, banners, profile frames, game cosmetics and three secret Vault rewards.",
    hue: "#8b5cf6",
    glow: "#f0abfc",
    trim: "#bd9bff",
    model: "/cases/v6/release",
  },
  observatory: {
    name: "Star Case",
    tagline: "Brass, starlight and orbit rings: ornamented frames, decorations, banners, profile frames, badges, titles and two app themes.",
    hue: "#c8922a",
    glow: "#9ecbff",
    trim: "#f0bf5a",
    model: "/cases/v6/observatory",
  },
  thornrose: {
    name: "Rose Case",
    tagline: "Roses, thorns and stained glass: ornamented frames, decorations, banners, profile frames, badges, titles and two app themes.",
    hue: "#9f1239",
    glow: "#fda4af",
    trim: "#e3aeb2",
    model: "/cases/v6/thornrose",
  },
  atelier: {
    name: "Atelier Case",
    tagline: "Artwork frames only: ten sculpted gallery frames in walnut, pewter, bronze, silver, giltwood, ebony, copper, ivory and blued steel.",
    hue: "#7a5a32",
    glow: "#e9d3a4",
    trim: "#f0c96e",
    model: "/cases/v6/atelier",
  },
};
export const lootCaseInfo = (id: string): (typeof LOOT_CASES)[string] => LOOT_CASES[id] ?? { name: "Case", tagline: "", hue: "#8b5cf6", glow: "#f0abfc", trim: "#bd9bff" };
/** Search text naming the case a case-only frame comes from ("Atelier Case atelier"), so searching a case finds its frames. */
export const frameCaseSearchText = (frameId: string) => {
  const caseId = frameCaseId(frameId);
  return caseId ? `${lootCaseInfo(caseId).name} ${caseId}` : undefined;
};

/** Cases opened per batch (enforced by the database too). */
export const OPEN_BATCH = 10;
/** Cases bought per purchase (enforced by the database too). */
export const MAX_CASE_PURCHASE = 1000;
/** Most cases one administrator bulk-open step handles (matches admin_open_loot_cases). */
export const BULK_STEP = 200;
export const OPEN_PRESETS = [1, 3, 5, 10] as const;

const rarity = z.enum(RARITY_IDS);
const kind = z.string().transform((value): InventoryType | null => (INVENTORY_TYPES.includes(value as InventoryType) ? (value as InventoryType) : null));

const resultSchema = z.object({ item: z.string(), kind, rarity, duplicate: z.boolean(), refund: z.number().int().nonnegative().default(0), luck: z.number().int().min(1).default(1) });
export const claimSchema = z.object({
  claimed: z.number().int(),
  newItems: z.number().int(),
  duplicates: z.number().int(),
  refund: z.number().int(),
  balance: z.number().int(),
});
export const openingSchema = z.object({
  id: z.string(),
  case: z.string(),
  quantity: z.number().int(),
  createdAt: z.string(),
  claimed: z.boolean(),
  results: z.array(resultSchema),
  remaining: z.number().int().optional(),
  /** Booster state after the opening (open responses only). */
  boost: boostSchema.optional(),
  /** The note sent along with a gifted pull (open responses only). */
  gift: giftSchema.nullish(),
  /** What claiming the opening credited (open responses only); missing when the rewards are still pending. */
  claim: claimSchema.optional(),
});
const tierSchema = z.object({
  rarity,
  weight: z.number().int().positive(),
  /** Weight multiplier at luck L is L ^ luckPower (0 for Common). */
  luckPower: z.coerce.number().min(0).default(1),
  items: z.array(z.object({ id: z.string().nullable(), kind, owned: z.boolean() })),
});
const caseSchema = z.object({ id: z.string(), price: z.number().int(), available: z.boolean(), quantity: z.number().int(), tiers: z.array(tierSchema) });
export const lootStateSchema = z.object({
  balance: z.number().int(),
  // Duplicate refund percentage by rarity, from the database's loot_refund_rates.
  refundRates: z.record(z.string(), z.number().int()).default({}),
  cases: z.array(caseSchema),
  pending: z.array(openingSchema),
  boost: boostSchema.default(NO_BOOST),
});
export const bulkStepSchema = claimSchema.omit({ claimed: true }).extend({
  opened: z.number().int(),
  remaining: z.number().int(),
  // Pull count by rarity, plus every Secret-or-higher pull of the step, best first.
  rarities: z.record(z.string(), z.number().int()).default({}),
  pulls: z.array(resultSchema.omit({ refund: true })).default([]),
});

export type LootResult = z.infer<typeof resultSchema>;
export type LootOpening = z.infer<typeof openingSchema>;
export type LootTier = z.infer<typeof tierSchema>;
export type LootCase = z.infer<typeof caseSchema>;
export type LootState = z.infer<typeof lootStateSchema>;
export type LootClaim = z.infer<typeof claimSchema>;
export type LootBulkStep = z.infer<typeof bulkStepSchema>;
export type RefundRates = LootState["refundRates"];

/** The refund a duplicate would give at a unit price; the server computes the credited amount. */
export const refundFor = (rates: RefundRates, rarity: string, unitPrice: number) => Math.floor((unitPrice * (rates[rarity] ?? 0)) / 100);

/**
 * Exact chances from the drop table, by the database's rule (`_loot_weights`): at luck L each rarity's weight
 * is multiplied by L ^ luckPower (rounded, at least 1); a rarity's chance is its weight over the total of
 * rarities that have items, split equally between its items.
 */
export function caseOdds(tiers: readonly LootTier[], luck = 1) {
  const live = tiers.filter((tier) => tier.items.length > 0);
  const weightOf = (tier: LootTier) => Math.max(1, Math.round(tier.weight * Math.max(1, luck) ** tier.luckPower));
  const total = live.reduce((sum, tier) => sum + weightOf(tier), 0);
  return live.map((tier) => ({ ...tier, chance: weightOf(tier) / total, itemChance: weightOf(tier) / total / tier.items.length }));
}

/** A probability as a percentage with three significant digits ("45%", "1.5%", "0.167%"). */
export const formatChance = (chance: number) => `${(chance * 100).toLocaleString("en", { maximumSignificantDigits: 3 })}%`;

export const typeLabel = (kind: InventoryType | null) => (kind ? INVENTORY_TYPE_LABELS[kind].one : "Cosmetic");
