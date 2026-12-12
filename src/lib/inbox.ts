import * as z from "zod";
import { boosterLook } from "@/lib/boosters";
import { describeItem, inventoryItemLabel } from "@/lib/inventory";
import { GAME_INFO, OVERRIDE_GAMES, outcomeText, ruleSchema, type GamblingGame } from "@/lib/overrides";
import { RARITIES, isRarity } from "@/lib/rarities";

/**
 * The Inbox: gifts an admin sends (coins, Season Pass Premium, a cosmetic, boosted openings or a rigged run).
 * Nothing lands until the player claims it (`claim_gift`). Shapes match `_gift_json` in the inbox migration.
 */
export const GIFT_KINDS = ["coins", "premium", "cosmetic", "booster", "override"] as const;
export type GiftKind = (typeof GIFT_KINDS)[number];

export const giftSchema = z.object({
  id: z.string(),
  kind: z.enum(GIFT_KINDS),
  payload: z.object({
    amount: z.number().int().optional(),
    season: z.string().optional(),
    item: z.string().optional(),
    booster: z.string().optional(),
    charges: z.number().int().optional(),
    game: z.string().optional(),
  }),
  note: z.string().nullable(),
  from: z.string().nullable(),
  createdAt: z.string(),
  claimedAt: z.string().nullable(),
  rarity: z.string().nullable(),
  override: z.object({ game: z.enum(OVERRIDE_GAMES), rule: ruleSchema, plays: z.number().int(), status: z.string() }).nullable(),
});
export type Gift = z.infer<typeof giftSchema>;

export const inboxSchema = z.object({ waiting: z.array(giftSchema), claimed: z.array(giftSchema) });
export type InboxState = z.infer<typeof inboxSchema>;

export const claimSchema = z.object({
  status: z.enum(["done", "repeat"]),
  gift: giftSchema,
  balance: z.number().int().optional(),
  already: z.boolean().optional(),
});
export type ClaimResult = z.infer<typeof claimSchema>;

/** Fired on window after a claim (and when the count is refetched) so every badge agrees. */
export const INBOX_EVENT = "amethyst:inbox";

/** What a gift is, in a title and a line: "500 coins", "Season Pass Premium", "Prismatic Banner · Banner". */
export function giftText(gift: Gift): { title: string; detail: string; color: string } {
  const { payload } = gift;
  switch (gift.kind) {
    case "coins":
      return { title: `${(payload.amount ?? 0).toLocaleString("en")} coins`, detail: "Straight into your wallet", color: "#f5c451" };
    case "premium":
      return { title: "Season Pass Premium", detail: "Every premium reward this season", color: "#fbbf24" };
    case "cosmetic": {
      const item = payload.item ? describeItem(payload.item) : null;
      const color = gift.rarity && isRarity(gift.rarity) ? RARITIES[gift.rarity].color : "#c9a2ff";
      const rarity = gift.rarity && isRarity(gift.rarity) ? `${RARITIES[gift.rarity].label} · ` : "";
      return { title: item?.name ?? payload.item ?? "A cosmetic", detail: `${rarity}${item ? inventoryItemLabel(item) : "Cosmetic"}`, color };
    }
    case "booster": {
      const look = boosterLook(payload.booster ?? "", 0);
      const charges = payload.charges ?? 0;
      return { title: `${charges.toLocaleString("en")} × ${look.name}`, detail: `Boosted Lootbox ${charges === 1 ? "opening" : "openings"}`, color: look.color };
    }
    case "override": {
      const game = gift.override?.game ?? "loot";
      const info = GAME_INFO[game];
      const plays = gift.override?.plays ?? 1;
      const outcome = !gift.override
        ? ""
        : game === "loot"
          ? gift.override.rule.item
            ? (describeItem(gift.override.rule.item)?.name ?? "A chosen item")
            : "A rigged opening"
          : outcomeText(game as GamblingGame, gift.override.rule);
      return { title: `A rigged ${info.label} ${plays > 1 ? `${info.play} × ${plays}` : info.play}`, detail: outcome, color: "#ff6ad5" };
    }
  }
}
