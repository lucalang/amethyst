import { claimSchema, type ClaimResult } from "@/lib/question-index";
import { dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";

/** Pays the one-time coin reward for discovered questions (all unclaimed ones when no questions are named). */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, claimSchema);
  if ("response" in parsed) return parsed.response;

  const { data, error } = await ctx.supabase.rpc("claim_index_rewards", { p_game: parsed.data.game, p_questions: parsed.data.questions ?? null });
  if (error) return dbError(error, "Could not claim the reward.");
  return jsonResponse(data as ClaimResult);
}
