import { z } from "zod";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import type { CrashResult, CrashState } from "@/lib/casino";

const actionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("launch"),
      /** Made by the client for each launch; a retry reuses it and gets the same round back. */
      roundId: z.uuid(),
      bet: z.number().int().positive().max(1_000_000),
      autoCashout: z.number().min(1.01).max(1000).nullable(),
    })
    .strict(),
  z.object({ action: z.literal("cashout"), roundId: z.uuid() }).strict(),
]);

/** Numeric columns arrive from Postgres as JSON numbers already; this keeps them numbers if they ever don't. */
function clean<T extends { autoCashout: number | null; crashPoint: number | null; cashedAt: number | null }>(round: T): T {
  const num = (v: number | null) => (v === null ? null : Number(v));
  return { ...round, autoCashout: num(round.autoCashout), crashPoint: num(round.crashPoint), cashedAt: num(round.cashedAt) };
}

/** The balance and your flight in the air, if any (settled first when it is already over). */
export async function GET() {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { data, error } = await ctx.supabase.rpc("crash_status");
  if (error) return dbError(error, "Couldn’t reach the launch pad.");
  const state = data as CrashState;
  return jsonResponse({ ...state, round: state.round ? clean(state.round) : null });
}

/** Launch a rocket, or cash out the one in the air. The database clock decides the cash-out multiplier. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, actionSchema);
  if ("response" in parsed) return parsed.response;

  const body = parsed.data;
  const { data, error } =
    body.action === "launch"
      ? await ctx.supabase.rpc("crash_launch", { p_round: body.roundId, p_bet: body.bet, p_auto: body.autoCashout })
      : await ctx.supabase.rpc("crash_cashout", { p_round: body.roundId });
  if (error) {
    return dbError(error, body.action === "launch" ? "The launch didn’t go through, and no coins were taken." : "The cash-out didn’t reach the pad.");
  }
  const result = data as CrashResult | null;
  if (!result?.roundId) return apiError(500, "server_error", "The launch pad didn’t answer.");
  return jsonResponse(clean(result));
}
