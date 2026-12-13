import type { Metadata } from "next";
import { GamblingLeaderboard } from "@/components/arcade/coin-leaderboards";
import { Mines, type MinesHistoryRow } from "@/components/arcade/casino/mines";
import { CasinoClosed } from "@/components/arcade/casino/casino-closed";
import type { MinesState } from "@/lib/casino";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Mines · Arcade" };

export default async function MinesPage() {
  const ctx = await requireUser();
  const [statusRes, roundsRes] = await Promise.all([
    ctx.supabase.rpc("mines_status"),
    ctx.supabase.from("mines_rounds").select("id, bet, mine_count, revealed, status, multiplier, payout").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(10),
  ]);
  const state = statusRes.data as MinesState | null;
  if (!state) return <CasinoClosed game="Mines" />;

  const history: MinesHistoryRow[] = (roundsRes.data ?? []).map((row) => {
    const lost = row.status === "lost";
    return {
      id: row.id,
      bet: row.bet,
      mineCount: row.mine_count,
      safe: row.revealed.length - (lost ? 1 : 0),
      multiplier: Number(row.multiplier),
      payout: row.payout,
      lost,
    };
  });
  const round = state.round ? { ...state.round, multiplier: Number(state.round.multiplier), nextMultiplier: state.round.nextMultiplier === null ? null : Number(state.round.nextMultiplier) } : null;
  return (
    <>
      <Mines state={{ ...state, round }} history={history} />
      <GamblingLeaderboard ctx={ctx} game="mines" title="Mines" />
    </>
  );
}
