import { discoverSchema } from "@/lib/question-index";
import { dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";

/** Marks questions met in a round of The Ascent or The Descent as discovered in that game's Question Index. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, discoverSchema);
  if ("response" in parsed) return parsed.response;

  const { data, error } = await ctx.supabase.rpc("discover_index_questions", { p_game: parsed.data.game, p_questions: parsed.data.questions });
  if (error) return dbError(error, "Could not update the Question Index.");
  return jsonResponse({ discovered: data ?? 0 });
}
