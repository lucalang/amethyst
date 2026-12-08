import { z } from "zod";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import type { MinesResult, MinesState } from "@/lib/casino";

const actionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("start"),
      /** Made by the client for each round; a retry reuses it and gets the same round back. */
      roundId: z.uuid(),
      bet: z.number().int().positive().max(1_000_000),
      mines: z.number().int().min(1).max(24),
    })
    .strict(),
  z.object({ action: z.literal("reveal"), roundId: z.uuid(), tile: z.number().int().min(0).max(24) }).strict(),
  z.object({ action: z.literal("cashout"), roundId: z.uuid() }).strict(),
]);

function clean<T extends { multiplier: number; nextMultiplier: number | null }>(round: T): T {
  return { ...round, multiplier: Number(round.multiplier), nextMultiplier: round.nextMultiplier === null ? null : Number(round.nextMultiplier) };
}

/** The balance and your round in progress, if any (never its mines). */
export async function GET() {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { data, error } = await ctx.supabase.rpc("mines_status");
  if (error) return dbError(error, "Couldn’t reach the field.");
  const state = data as MinesState;
  return jsonResponse({ ...state, round: state.round ? clean(state.round) : null });
}

/** Start a round, reveal a tile, or cash out. The database holds the mines and settles every step. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, actionSchema);
  if ("response" in parsed) return parsed.response;

  const body = parsed.data;
  const { data, error } =
    body.action === "start"
      ? await ctx.supabase.rpc("mines_start", { p_round: body.roundId, p_bet: body.bet, p_mines: body.mines })
      : body.action === "reveal"
        ? await ctx.supabase.rpc("mines_reveal", { p_round: body.roundId, p_tile: body.tile })
        : await ctx.supabase.rpc("mines_cashout", { p_round: body.roundId });
  if (error) return dbError(error, body.action === "start" ? "The round didn’t start, and no coins were taken." : "That move didn’t reach the field.");
  const result = data as MinesResult | null;
  if (!result?.roundId) return apiError(500, "server_error", "The field didn’t answer.");
  return jsonResponse(clean(result));
}
