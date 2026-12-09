import { z } from "zod";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { TOWERS_DIFFICULTIES, TOWERS_FLOORS, type TowersResult, type TowersState } from "@/lib/casino";

const actionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("start"),
      /** Made by the client for each round; a retry reuses it and gets the same round back. */
      roundId: z.uuid(),
      bet: z.number().int().positive().max(1_000_000),
      difficulty: z.enum(TOWERS_DIFFICULTIES),
    })
    .strict(),
  z
    .object({
      action: z.literal("pick"),
      roundId: z.uuid(),
      /** 0 is the bottom floor; only the next floor up counts, so a retry is harmless. */
      floor: z.number().int().min(0).max(TOWERS_FLOORS - 1),
      tile: z.number().int().min(0).max(3),
    })
    .strict(),
  z.object({ action: z.literal("cashout"), roundId: z.uuid() }).strict(),
]);

function clean<T extends { multiplier: number; nextMultiplier: number | null }>(round: T): T {
  return { ...round, multiplier: Number(round.multiplier), nextMultiplier: round.nextMultiplier === null ? null : Number(round.nextMultiplier) };
}

/** The balance and your climb in progress, if any (never its traps). */
export async function GET() {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { data, error } = await ctx.supabase.rpc("towers_status");
  if (error) return dbError(error, "Couldn’t reach the tower.");
  const state = data as TowersState;
  return jsonResponse({ ...state, round: state.round ? clean(state.round) : null });
}

/** Start a climb, pick a tile, or cash out. The database holds the traps and settles every step. */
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
      ? await ctx.supabase.rpc("towers_start", { p_round: body.roundId, p_bet: body.bet, p_difficulty: body.difficulty })
      : body.action === "pick"
        ? await ctx.supabase.rpc("towers_pick", { p_round: body.roundId, p_floor: body.floor, p_tile: body.tile })
        : await ctx.supabase.rpc("towers_cashout", { p_round: body.roundId });
  if (error) return dbError(error, body.action === "start" ? "The climb didn’t start, and no coins were taken." : "That move didn’t reach the tower.");
  const result = data as TowersResult | null;
  if (!result?.roundId) return apiError(500, "server_error", "The tower didn’t answer.");
  return jsonResponse(clean(result));
}
