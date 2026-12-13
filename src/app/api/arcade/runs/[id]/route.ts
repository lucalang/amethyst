import { z } from "zod";
import { MATCH_PUZZLES, finishRunSchema, toRunReward } from "@/lib/arcade";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { isLevelsVariant } from "@/lib/minigames/levels";
import { SUMBREAK_GAME, sumbreakBoardOf, verifySumbreakProof } from "@/lib/minigames/sumbreak";

/** A Wager round's proofs: one per puzzle, each for a different puzzle (seed). Null when the shape is wrong. */
function matchProofs(proof: unknown): unknown[] | null {
  const puzzles = proof && typeof proof === "object" ? (proof as { puzzles?: unknown }).puzzles : undefined;
  if (!Array.isArray(puzzles) || puzzles.length !== MATCH_PUZZLES) return null;
  const seeds = new Set(puzzles.map((entry) => (entry && typeof entry === "object" ? (entry as { seed?: unknown }).seed : undefined)));
  return seeds.size === MATCH_PUZZLES ? puzzles : null;
}

/** Finish a run. Repeating the request (retries, reloads, other tabs) returns the same result without paying again. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "run_not_found", "That run was not found.");
  const parsed = await parseJson(request, finishRunSchema);
  if ("response" in parsed) return parsed.response;

  // Sumbreak runs only score for a solve the server has replayed: the puzzle is rebuilt from its seed and every
  // merge checked. Without one the run stays open (and expires) rather than paying or ranking. A Wager round (any
  // board other than Levels or a Daily) is MATCH_PUZZLES puzzles, so it needs that many different verified solves.
  if (parsed.data.score > 0) {
    const { data: run, error: runError } = await ctx.supabase.from("arcade_runs").select("game, board").eq("id", id).maybeSingle();
    if (runError) return dbError(runError, "Could not count the coins for this run.");
    if (run?.game === SUMBREAK_GAME) {
      const board = sumbreakBoardOf(run.board, parsed.data.score);
      const match = board !== null && board.date === null && !isLevelsVariant(run.board);
      const proofs = match ? matchProofs(parsed.data.proof) : [parsed.data.proof];
      if (!board || !proofs || !proofs.every((proof) => verifySumbreakProof(proof, board))) return apiError(422, "unverified", "That solve could not be verified.");
    }
  }

  const { data, error } = await ctx.supabase.rpc("finish_arcade_run", { p_run: id, p_score: parsed.data.score, p_metrics: parsed.data.metrics });
  if (error) return dbError(error, "Could not count the coins for this run.");
  return jsonResponse({ reward: toRunReward(data) });
}
