import type { Metadata } from "next";
import { Suspense } from "react";
import { isAdmin } from "@/lib/admin";
import { parseGamblingStats } from "@/lib/gambling-stats";
import { requireUser } from "@/lib/supabase/auth";
import { SettingsHeader } from "../../settings/settings-ui";
import { ScopeToggle } from "../scope-toggle";
import { StatsLoading } from "../stats-ui";
import { GamblingStatsView } from "./gambling-stats";

export const metadata: Metadata = { title: "Gambling · Stats" };

export default function GamblingStatsPage() {
  return (
    <>
      <SettingsHeader title="Gambling" description="Coins in and out of Coin Slots, Towers, Mines, Crash and Plinko, and each game's own numbers. Each game's page has a board of who has won the most in it." />
      <Suspense fallback={<StatsLoading />}>
        <GamblingStatsData />
      </Suspense>
    </>
  );
}

async function GamblingStatsData() {
  const ctx = await requireUser();
  const [mine, everyone, admin] = await Promise.all([
    ctx.supabase.rpc("gambling_stats", { p_mine: true }),
    ctx.supabase.rpc("gambling_stats", { p_mine: false }),
    isAdmin(ctx),
  ]);
  if (mine.error || everyone.error) throw new Error("Gambling stats could not be loaded.");

  return (
    <ScopeToggle
      mine={<GamblingStatsView stats={parseGamblingStats(mine.data)} scope="mine" admin={admin} />}
      everyone={<GamblingStatsView stats={parseGamblingStats(everyone.data)} scope="everyone" admin={admin} />}
    />
  );
}
