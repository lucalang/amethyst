import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Crown, Medal } from "lucide-react";
import { LeaderboardView } from "@/components/arcade/leaderboard-view";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { EntranceScope } from "@/components/layout/entrance-scope";
import { Button } from "@/components/ui/button";
import { LEADERBOARD_GAMES, LEADERBOARD_GAME_IDS, isGamblingLeaderboard, isLeaderboardBoard, type AnyLeaderboardGame } from "@/lib/leaderboards";
import { requireUser } from "@/lib/supabase/auth";
import "@/components/arcade/throne-room/throne-entry.css";

export const metadata: Metadata = { title: "Leaderboards" };

/** The game and board a link asks for, or the first board when it asks for something unknown. */
function pickBoard(asked: string, askedBoard: string): { game: AnyLeaderboardGame; board: string } {
  // Gambling games have one board each.
  if (isGamblingLeaderboard(asked)) return { game: asked, board: "" };
  const game = LEADERBOARD_GAME_IDS.find((id) => id === asked) ?? LEADERBOARD_GAME_IDS[0];
  // Single-puzzle boards only exist for Wagers; the page lists the ranked boards.
  const hidden = LEADERBOARD_GAMES[game].matchBoards?.some((option) => option.id === askedBoard) ?? false;
  return { game, board: isLeaderboardBoard(game, askedBoard) && !hidden ? askedBoard : LEADERBOARD_GAMES[game].boards[0].id };
}

export default async function LeaderboardsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const params = await searchParams;
  const asked = typeof params.game === "string" ? params.game : "";
  const askedBoard = typeof params.board === "string" ? params.board : "";
  const { game, board } = pickBoard(asked, askedBoard);

  return (
    <EntranceScope>
      <PageContainer>
        <PageHeader
          title="Leaderboards"
          description="The best verified runs in every Arcade game, top scores in The Descent and The Ascent, most wins in Front Wars, and the most coins won in each gambling game."
          icon={Medal}
          tone="#38bdf8"
          actions={
            <Button asChild variant="outline" size="sm" className="h-9 px-3">
              <Link href="/arcade"><ArrowLeft aria-hidden />Arcade</Link>
            </Button>
          }
        />
        <div className="space-y-8">
          <LeaderboardView key={`${game}|${board}`} game={game} board={board} />
          <Link href="/arcade/throne-room" className="tr-entry group">
            <span aria-hidden className="tr-entry-icon"><Crown className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-[#fff1cf]">Who has the most coins?</span>
              <span className="block text-sm text-[#e9d9b8]/75">The richest players, crowned in the Throne Room.</span>
            </span>
            <ArrowRight aria-hidden className="size-4 text-[#ffe08a] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </PageContainer>
    </EntranceScope>
  );
}
