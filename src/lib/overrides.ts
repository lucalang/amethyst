/**
 * Admin overrides: the fixed result an admin can set for a player's next run of each game, and how to say
 * it. The player still picks their own bet and settings. The rules are checked and applied by the database
 * (supabase/migrations/20261223000200_overrides_every_game.sql), which knows a few more than these.
 */
import { z } from "zod";
import { MINES_TILES, TOWERS_FLOORS } from "@/lib/casino";

export const OVERRIDE_GAMES = ["loot", "slots", "plinko", "crash", "mines", "towers"] as const;
export type OverrideGame = (typeof OVERRIDE_GAMES)[number];
export type GamblingGame = Exclude<OverrideGame, "loot">;
export const GAMBLING_GAMES: readonly GamblingGame[] = ["slots", "plinko", "crash", "mines", "towers"];

/** `play`: one run of the game, for "next spin". */
export const GAME_INFO: Record<OverrideGame, { label: string; play: string }> = {
  loot: { label: "Lootbox", play: "case" },
  slots: { label: "Coin Slots", play: "spin" },
  plinko: { label: "Plinko", play: "drop" },
  crash: { label: "Crash", play: "flight" },
  mines: { label: "Mines", play: "round" },
  towers: { label: "Towers", play: "climb" },
};
export const NOTE_MAX = 120;
export const nextText = (game: OverrideGame) => `next ${GAME_INFO[game].play}`;

/** Where a rigged Plinko ball lands. Players choose the board, so slots are counted from its edge. */
export const PLINKO_SPOTS = [
  { mode: "best", label: "Edge slot", hint: "The top prize of whatever board they play." },
  { mode: "near", label: "Next to the edge", hint: "One slot away from the top prize. On risky boards that still pays well." },
  { mode: "worst", label: "Middle slot", hint: "The lowest multiplier on the board." },
  { mode: "min", label: "By multiplier", hint: "Pays this much or more, or the edge slot if the board has nothing that high." },
] as const;
export type PlinkoSpot = (typeof PLINKO_SPOTS)[number]["mode"];
export const MAX_SAFE = { mines: MINES_TILES - 1, towers: TOWERS_FLOORS } as const;

const id = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
const safePicks = (max: number) => z.object({ mode: z.literal("safe"), safe: z.number().int().min(0).max(max), then: z.enum(["normal", "lose"]) }).strict();
/** What the dashboard may queue, per game. */
export const ruleInputs = {
  loot: z.union([
    z.object({ mode: z.literal("item"), case: id, item: id }).strict(),
    z.object({ mode: z.literal("rarity"), case: id.nullable(), rarity: id }).strict(),
    z.object({ mode: z.literal("lose"), case: id.nullable() }).strict(),
  ]),
  slots: z.object({ mode: z.literal("stops"), stops: z.array(z.number().int().min(0).max(999)).length(3) }).strict(),
  plinko: z.union([z.object({ mode: z.enum(["best", "near", "worst"]) }).strict(), z.object({ mode: z.literal("min"), min: z.number().min(0.1).max(1000) }).strict()]),
  crash: z.object({ mode: z.literal("point"), point: z.number().min(1).max(1000) }).strict(),
  mines: safePicks(MAX_SAFE.mines),
  towers: safePicks(MAX_SAFE.towers),
} as const;
export type RuleInput = { [G in OverrideGame]: { game: G; rule: z.infer<(typeof ruleInputs)[G]> } }[OverrideGame];

/** A stored rule; which fields are there depends on its mode. */
export const ruleSchema = z.object({
  mode: z.string(),
  case: z.string().nullish(),
  item: z.string().optional(),
  rarity: z.string().optional(),
  symbols: z.array(z.string()).optional(),
  multiplier: z.number().optional(),
  min: z.number().optional(),
  point: z.number().optional(),
  safe: z.number().optional(),
  then: z.string().optional(),
});
export type OverrideRule = z.infer<typeof ruleSchema>;

const multiplier = (value: number | undefined) => `×${(value ?? 0).toLocaleString("en", { maximumFractionDigits: 2 })}`;

/** A gambling rule in a few words: "Edge slot", "Crashes at ×3.5", "5 safe tiles, then a mine". */
export function outcomeText(game: GamblingGame, rule: OverrideRule) {
  if (rule.mode === "stops") return multiplier(rule.multiplier);
  if (rule.mode === "min") return `At least ${multiplier(rule.min)}`;
  if (rule.mode === "point") return `Crashes at ${multiplier(rule.point)}`;
  if (rule.mode === "safe" && (game === "mines" || game === "towers")) {
    const [spot, trap] = game === "mines" ? ["tile", "mine"] : ["floor", "trap"];
    const safe = rule.safe ?? 0;
    if (safe >= MAX_SAFE[game]) return `Every ${spot} safe`;
    return `${safe ? `${safe} safe ${spot}${safe === 1 ? "" : "s"}` : `No safe ${spot}s`}, then ${rule.then === "lose" ? `a ${trap}` : "normal luck"}`;
  }
  return PLINKO_SPOTS.find((spot) => spot.mode === rule.mode)?.label ?? rule.mode;
}

/** Rules that never end in a win have nothing to announce. */
export const canGift = (mode: string) => mode !== "lose" && mode !== "worst";

/** The note a player sees after a rigged win, sent along with that play's result. */
export type Gift = { from: string | null; note: string | null };
export const giftSchema = z.object({ from: z.string().nullable(), note: z.string().nullable() });
