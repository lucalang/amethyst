import { z } from "zod";
import { GAMBLING_LEADERBOARD_IDS, LEADERBOARD_LIMIT } from "@/lib/leaderboards";
import { parseGamblingLeaderboard } from "@/lib/gambling-stats";
import { apiError, dbError, jsonResponse, requireApiUser } from "@/lib/http";

const querySchema = z
  .object({
    game: z.enum(GAMBLING_LEADERBOARD_IDS as [string, ...string[]]),
    limit: z.coerce.number().int().min(1).max(LEADERBOARD_LIMIT).default(LEADERBOARD_LIMIT),
  })
  .strict();

/** One gambling game's board: net coins won, the top players and the caller's own placement (anonymous names only). */
export async function GET(request: Request) {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return apiError(400, "invalid_request", "Unknown leaderboard.");
  const { data, error } = await ctx.supabase.rpc("gambling_leaderboard", { p_game: parsed.data.game, p_limit: parsed.data.limit });
  if (error) return dbError(error, "Could not load the leaderboard.");
  return jsonResponse(parseGamblingLeaderboard(data));
}
