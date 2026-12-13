import { z } from "zod";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { PLINKO_RISKS, PLINKO_ROWS, type PlinkoDropResult } from "@/lib/casino";

const dropSchema = z
  .object({
    /** Made by the client for each drop; a retry reuses it and gets the same result back. */
    dropId: z.uuid(),
    // The database only accepts bets from the smallest to the largest listed bet; this just rejects absurd input early.
    bet: z.number().int().positive().max(1_000_000),
    rows: z.union(PLINKO_ROWS.map((n) => z.literal(n)) as [z.ZodLiteral<8>, z.ZodLiteral<12>, z.ZodLiteral<16>]),
    risk: z.enum(PLINKO_RISKS),
  })
  .strict();

/** Drop one gem. The database checks the bet, draws the path, settles and records it in one transaction. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, dropSchema);
  if ("response" in parsed) return parsed.response;

  const { dropId, bet, rows, risk } = parsed.data;
  const { data, error } = await ctx.supabase.rpc("plinko_drop", { p_drop: dropId, p_bet: bet, p_rows: rows, p_risk: risk });
  if (error) return dbError(error, "The drop didn’t go through, and no coins were taken.");
  const result = data as PlinkoDropResult | null;
  if (!result?.dropId) return apiError(500, "server_error", "The drop didn’t go through.");
  return jsonResponse({ ...result, multiplier: Number(result.multiplier) });
}
