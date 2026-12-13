import type { Metadata } from "next";
import { GamblingLeaderboard } from "@/components/arcade/coin-leaderboards";
import { Plinko, type PlinkoHistoryRow } from "@/components/arcade/casino/plinko";
import { CasinoClosed } from "@/components/arcade/casino/casino-closed";
import { parsePlinkoBoards } from "@/lib/casino";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Plinko · Arcade" };

export default async function PlinkoPage() {
  const ctx = await requireUser();
  const [boardsRes, statusRes, dropsRes] = await Promise.all([
    ctx.supabase.from("plinko_boards").select("rows, risk, multipliers"),
    ctx.supabase.rpc("slot_status"),
    ctx.supabase.from("plinko_drops").select("id, bet, rows, risk, multiplier, payout").eq("user_id", ctx.userId).order("created_at", { ascending: false }).limit(10),
  ]);
  const boards = parsePlinkoBoards(boardsRes.data ?? []);
  const status = statusRes.data as { balance: number } | null;
  if (boards.length === 0 || !status) return <CasinoClosed game="Plinko" />;

  const history: PlinkoHistoryRow[] = (dropsRes.data ?? []).map((row) => ({ ...row, multiplier: Number(row.multiplier) }));
  return (
    <>
      <Plinko boards={boards} balance={status.balance} history={history} />
      <GamblingLeaderboard ctx={ctx} game="plinko" title="Plinko" />
    </>
  );
}
