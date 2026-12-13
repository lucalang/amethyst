import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, ChevronRight, Coins, Crown, Gamepad2, House, Medal, Store, Swords, Trophy } from "lucide-react";
import { ArcadeGames } from "@/components/arcade/arcade-games";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { EntranceScope } from "@/components/layout/entrance-scope";
import { Button } from "@/components/ui/button";
import { dailyDate } from "@/lib/arcade-daily";
import { loadArcadeRecords, loadArcadeStreaks } from "@/lib/data/arcade";
import { loadCoinBalance } from "@/lib/data/shop";
import { requireUser } from "@/lib/supabase/auth";
import "@/components/arcade/throne-room/throne-entry.css";

export const metadata: Metadata = { title: "Arcade" };

export default async function ArcadePage({ searchParams }: { searchParams: Promise<{ shelf?: string | string[] }> }) {
  const ctx = await requireUser();
  const { shelf } = await searchParams;
  const [records, balance, streaks] = await Promise.all([
    loadArcadeRecords(ctx),
    loadCoinBalance(ctx).catch(() => null),
    loadArcadeStreaks(ctx).catch(() => null),
  ]);

  return (
    <EntranceScope>
      <PageContainer>
        <PageHeader
          title="Arcade"
          icon={Gamepad2}
          description="Full Games for a longer session, Minigames for a quick break and Gambling for your coins. Your personal records and Sudoku progress are saved to your account."
          actions={
            <div className="flex items-center gap-2">
              <Link href="/achievements" className="arcade-trophy-door">
                <span aria-hidden className="arcade-trophy-door-sweep" />
                <span aria-hidden className="arcade-trophy-door-medal">
                  <Trophy className="size-3" />
                </span>
                Achievements
                <ChevronRight aria-hidden className="arcade-trophy-door-arrow size-3.5" />
              </Link>
              <Button asChild variant="outline" size="sm" className="h-9 px-3">
                <Link href="/"><House aria-hidden />Home</Link>
              </Button>
            </div>
          }
        />
        <div className="mb-8 grid gap-3 md:grid-cols-2">
          <Link href="/shop" prefetch={false} className="ui-card enter flex flex-col gap-3 p-4" style={{ "--enter-index": 1, "--tone": "#fbbf24" } as CSSProperties}>
            <span className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="ui-icon">
                <Coins className="size-4.5" />
              </span>
              <span className="block min-w-0 text-sm font-semibold text-foreground">
                {balance === null ? "Prize counter" : <>
                  <span className="coin-ink tabular-nums">{balance.toLocaleString("en")}</span> coin{balance === 1 ? "" : "s"} to spend
                </>}
              </span>
            </span>
            <span className="arcade-counter-cta mt-auto self-start">
              <Store aria-hidden className="size-4" />
              <span className="hidden sm:inline">Visit the shop</span>
              <span className="sm:hidden">Shop</span>
              <ArrowRight aria-hidden className="size-3.5" />
            </span>
          </Link>
          <Link href="/arcade/leaderboards" prefetch={false} className="ui-card enter flex flex-col gap-3 p-4" style={{ "--enter-index": 2, "--tone": "#38bdf8" } as CSSProperties}>
            <span className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="ui-icon">
                <Medal className="size-4.5" />
              </span>
              <span className="block text-sm font-semibold text-foreground">Leaderboards</span>
            </span>
            <span className="block text-xs text-pretty text-muted-foreground">See how your best runs rank against other players in every game.</span>
            <span className="arcade-counter-cta mt-auto self-start">
              View
              <ArrowRight aria-hidden className="size-3.5" />
            </span>
          </Link>
        </div>
        <div className="mb-8 grid gap-3 md:grid-cols-2">
          <Link href="/arcade/tournaments" prefetch={false} className="ui-card enter flex flex-col gap-3 p-4" style={{ "--enter-index": 3, "--tone": "#a78bfa" } as CSSProperties}>
            <span className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="ui-icon">
                <Crown className="size-4.5" />
              </span>
              <span className="block text-sm font-semibold text-foreground">Daily Tournament</span>
            </span>
            <span className="block text-xs text-pretty text-muted-foreground">One game a day, free to enter. Post your best run before midnight UTC for Coins and exclusive flair.</span>
            <span className="arcade-counter-cta mt-auto self-start">
              Compete
              <ArrowRight aria-hidden className="size-3.5" />
            </span>
          </Link>
          <Link href="/arcade/wagers" prefetch={false} className="ui-card enter flex flex-col gap-3 p-4" style={{ "--enter-index": 4, "--tone": "#34d399" } as CSSProperties}>
            <span className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="ui-icon">
                <Swords className="size-4.5" />
              </span>
              <span className="block text-sm font-semibold text-foreground">Wagers</span>
            </span>
            <span className="block text-xs text-pretty text-muted-foreground">Stake Coins on a best-of-five against another player. Winner takes the pot.</span>
            <span className="arcade-counter-cta mt-auto self-start">
              Challenge
              <ArrowRight aria-hidden className="size-3.5" />
            </span>
          </Link>
        </div>
        <Link href="/arcade/throne-room" prefetch={false} className="tr-entry enter group mb-8" style={{ "--enter-index": 5 } as CSSProperties}>
          <span aria-hidden className="tr-entry-icon"><Crown className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-[#fff1cf]">The Throne Room</span>
            <span className="block text-sm text-pretty text-[#e9d9b8]/75">A hall of treasure for the richest players. See who sits on the throne, and how close you are.</span>
          </span>
          <span className="arcade-counter-cta shrink-0 text-[#ffe08a]">
            Enter
            <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-1" />
          </span>
        </Link>
        <ArcadeGames records={records} streaks={streaks ? { date: dailyDate(), streaks } : null} initialShelf={typeof shelf === "string" ? shelf : undefined} />
      </PageContainer>
    </EntranceScope>
  );
}
