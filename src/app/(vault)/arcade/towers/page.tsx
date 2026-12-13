import type { Metadata } from "next";
import { GamblingLeaderboard } from "@/components/arcade/coin-leaderboards";
import { CasinoClosed } from "@/components/arcade/casino/casino-closed";
import { Towers, type TowersHistoryRow } from "@/components/arcade/casino/towers";
import { isTowersDifficulty, type TowersState } from "@/lib/casino";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Towers · Arcade" };

export default async function TowersPage() {
  const ctx = await requireUser();
  const [statusRes, roundsRes] = await Promise.all([
    ctx.supabase.rpc("towers_status"),
    ctx.supabase.from("towers_rounds").select("id, bet, difficulty, picks, status, multiplier, payout").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(10),
  ]);
  const state = statusRes.data as TowersState | null;
  if (!state) return <CasinoClosed game="Towers" />;

  const history: TowersHistoryRow[] = (roundsRes.data ?? []).flatMap((row) => {
    if (!isTowersDifficulty(row.difficulty)) return [];
    const lost = row.status === "lost";
    return [{ id: row.id, bet: row.bet, difficulty: row.difficulty, floors: row.picks.length - (lost ? 1 : 0), multiplier: Number(row.multiplier), payout: row.payout, lost }];
  });
  const round = state.round ? { ...state.round, multiplier: Number(state.round.multiplier), nextMultiplier: state.round.nextMultiplier === null ? null : Number(state.round.nextMultiplier) } : null;
  return (
    <>
      <Towers state={{ ...state, round }} history={history} />
      <GamblingLeaderboard ctx={ctx} game="towers" title="Towers" />
    </>
  );
}
