import type { Metadata } from "next";
import { ThroneRoom } from "@/components/arcade/throne-room/throne-room";
import { parseCoinLeaderboard } from "@/lib/gambling-stats";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "The Throne Room · Arcade" };

export default async function ThroneRoomPage() {
  const ctx = await requireUser();
  const { data, error } = await ctx.supabase.rpc("coin_leaderboard", { p_limit: 25 });
  if (error) throw new Error("The Throne Room could not be opened.");
  return <ThroneRoom board={parseCoinLeaderboard(data)} />;
}
