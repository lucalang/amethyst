import { Suspense, type ReactNode } from "react";
import { Trophy } from "lucide-react";
import { parseGamblingLeaderboard, type GamblingGame } from "@/lib/gambling-stats";
import type { AuthContext } from "@/lib/supabase/auth";
import { cn } from "@/lib/utils";

const fmt = (value: number) => value.toLocaleString("en");
const signed = (value: number) => (value > 0 ? `+${fmt(value)}` : value < 0 ? `−${fmt(-value)}` : "0");

type Row = { rank: number; name: string; you: boolean; detail?: ReactNode; value: ReactNode; tone?: "up" | "down" };

function Board({ id, title, icon, meta, rows, you, empty }: { id: string; title: string; icon: ReactNode; meta: string; rows: Row[]; you: Row | null; empty: string }) {
  const youOutside = you && !rows.some((row) => row.you) ? you : null;
  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${id}-heading`} className="flex items-center gap-2 text-base font-semibold">
          {icon}
          {title}
        </h2>
        <p className="text-xs text-muted-foreground">{meta}</p>
      </div>
      {rows.length ? (
        <ol className="ui-panel divide-y divide-foreground/10 overflow-hidden p-0">
          {[...rows, ...(youOutside ? [youOutside] : [])].map((row) => (
            <li key={row.rank} className={cn("flex items-center gap-3 px-4 py-2.5 text-sm", row.you && "bg-amethyst/10")} aria-current={row.you ? "true" : undefined}>
              <span className={cn("w-8 shrink-0 text-right font-bold tabular-nums", row.rank <= 3 ? "text-amber-300" : "text-muted-foreground")}>{row.rank}</span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {row.name}
                {row.you ? <span className="ml-1.5 text-xs text-amethyst">you</span> : null}
              </span>
              {row.detail ? <span className="hidden text-xs text-muted-foreground sm:inline">{row.detail}</span> : null}
              <span className={cn("w-32 shrink-0 text-right font-bold tabular-nums", row.tone === "up" && "text-emerald-400", row.tone === "down" && "text-rose-400")}>{row.value}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="ui-empty px-4 py-6 text-center text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

const players = (count: number) => `${fmt(count)} ${count === 1 ? "player" : "players"}`;

/**
 * Who has won the most coins in one gambling game: net coins (paid out minus bet) from every finished round. Read
 * when the page loads, so it moves on the next visit.
 */
async function GamblingBoardData({ ctx, game, title }: { ctx: AuthContext; game: GamblingGame; title: string }) {
  const { data, error } = await ctx.supabase.rpc("gambling_leaderboard", { p_game: game, p_limit: 10 });
  if (error) return null;
  const board = parseGamblingLeaderboard(data);
  const row = (entry: (typeof board.top)[number]): Row => ({
    rank: entry.rank,
    name: entry.name,
    you: entry.you,
    detail: `${fmt(entry.plays)} ${entry.plays === 1 ? "play" : "plays"}`,
    value: signed(entry.net),
    tone: entry.net > 0 ? "up" : entry.net < 0 ? "down" : undefined,
  });
  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-6 md:px-6">
      <Board
        id={`${game}-leaderboard`}
        title={`Most coins won in ${title}`}
        icon={<Trophy aria-hidden className="size-4 text-amber-300" />}
        meta={`Net coins (paid out minus bet) · ${players(board.players)}`}
        rows={board.top.map(row)}
        you={board.you ? row(board.you) : null}
        empty={`Nobody has played ${title} yet.`}
      />
    </div>
  );
}

/** Streams in after the game, so the board never holds the game page up. */
export function GamblingLeaderboard(props: { ctx: AuthContext; game: GamblingGame; title: string }) {
  return (
    <Suspense fallback={null}>
      <GamblingBoardData {...props} />
    </Suspense>
  );
}
