import { Suspense } from "react";
import { GamblingPanel } from "@/components/arcade/leaderboard-view";
import { parseGamblingLeaderboard, type GamblingGame } from "@/lib/gambling-stats";
import type { AuthContext } from "@/lib/supabase/auth";

/**
 * Under each gambling game: who has won the most coins in it, in the same panel as the Leaderboards page. Read when
 * the page loads, so it moves on the next visit.
 */
async function GamblingBoardData({ ctx, game }: { ctx: AuthContext; game: GamblingGame }) {
  const { data, error } = await ctx.supabase.rpc("gambling_leaderboard", { p_game: game, p_limit: 10 });
  if (error) return null;
  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-6 md:px-6">
      <GamblingPanel game={game} data={parseGamblingLeaderboard(data)} compact />
    </div>
  );
}

/** Streams in after the game, so the board never holds the game page up. */
export function GamblingLeaderboard(props: { ctx: AuthContext; game: GamblingGame }) {
  return (
    <Suspense fallback={null}>
      <GamblingBoardData {...props} />
    </Suspense>
  );
}
