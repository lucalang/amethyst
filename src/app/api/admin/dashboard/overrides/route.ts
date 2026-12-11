import { z } from "zod";
import { requireAdminApi } from "@/lib/admin";
import { dbError, jsonResponse, parseJson, rejectCrossOrigin } from "@/lib/http";
import { NOTE_MAX, ruleInputs } from "@/lib/overrides";

const shared = {
  /** Chosen by the client per request; a retry with the same id never queues twice. */
  id: z.uuid(),
  /** The account it applies to; without one it's the calling admin. */
  player: z.uuid().optional(),
  /** Tell the player who sent the luck if they win, with an optional message. */
  gift: z.boolean(),
  note: z.string().trim().max(NOTE_MAX).optional(),
};
const schema = z.discriminatedUnion("game", [
  z.object({ game: z.literal("loot"), rule: ruleInputs.loot, ...shared }).strict(),
  z.object({ game: z.literal("slots"), rule: ruleInputs.slots, ...shared }).strict(),
  z.object({ game: z.literal("plinko"), rule: ruleInputs.plinko, ...shared }).strict(),
  z.object({ game: z.literal("crash"), rule: ruleInputs.crash, ...shared }).strict(),
  z.object({ game: z.literal("mines"), rule: ruleInputs.mines, ...shared }).strict(),
  z.object({ game: z.literal("towers"), rule: ruleInputs.towers, ...shared }).strict(),
]);

/** Queue a fixed result for a player's next run of one game. The database checks the rule itself. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireAdminApi();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, schema);
  if ("response" in parsed) return parsed.response;

  const { id, game, rule, player, gift, note } = parsed.data;
  const { data, error } = await ctx.supabase.rpc("admin_queue_override", { p_id: id, p_game: game, p_rule: rule, p_plays: 1, p_user: player, p_gift: gift, p_note: note });
  if (error) return dbError(error, "The override couldn’t be queued. Nothing was queued.");
  return jsonResponse(data);
}
