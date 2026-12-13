import type { Metadata } from "next";
import { GamblingLeaderboard } from "@/components/arcade/coin-leaderboards";
import { Crash, type CrashHistoryRow } from "@/components/arcade/casino/crash";
import { CasinoClosed } from "@/components/arcade/casino/casino-closed";
import type { CrashState } from "@/lib/casino";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Crash · Arcade" };

export default async function CrashPage() {
  const ctx = await requireUser();
  // Status first: it settles a flight that ended while you were away, so the history below includes it.
  const statusRes = await ctx.supabase.rpc("crash_status");
  const state = statusRes.data as CrashState | null;
  if (!state) return <CasinoClosed game="Crash" />;
  const roundsRes = await ctx.supabase
    .from("crash_rounds")
    .select("id, bet, crash_point, cashed_at, payout")
    .eq("user_id", ctx.userId)
    .order("started_at", { ascending: false })
    .limit(10);

  const history: CrashHistoryRow[] = (roundsRes.data ?? []).map((row) => ({
    id: row.id,
    bet: row.bet,
    crashPoint: Number(row.crash_point),
    cashedAt: row.cashed_at === null ? null : Number(row.cashed_at),
    payout: row.payout,
  }));
  return (
    <>
      <Crash state={state} history={history} />
      <GamblingLeaderboard ctx={ctx} game="crash" title="Crash" />
    </>
  );
}
