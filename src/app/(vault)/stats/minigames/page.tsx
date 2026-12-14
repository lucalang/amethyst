import type { Metadata } from "next";
import { Suspense } from "react";
import { isAdmin } from "@/lib/admin";
import { ARCADE_GAMES } from "@/lib/arcade";
import { parseMinigameStats, parseMinigameTracking } from "@/lib/minigame-stats";
import { requireUser } from "@/lib/supabase/auth";
import { SettingsHeader } from "../../settings/settings-ui";
import { StatsHistoryProvider, type StatsSnapshot } from "../stats-history";
import { StatsLoading } from "../stats-ui";
import { ScopeToggle } from "../scope-toggle";
import { EveryoneMinigameStats, YourMinigameStats } from "./minigames-stats";

export const metadata: Metadata = { title: "Minigames · Stats" };

type Raw = Record<string, unknown>;

export default function MinigameStatsPage() {
  return (
    <>
      <SettingsHeader title="Minigames" description="Lifetime totals for 2048, Flutter and Snake: yours, or everyone's together, plus how everyone plays across the Arcade." />
      <Suspense fallback={<StatsLoading />}>
        <MinigameStatsData />
      </Suspense>
    </>
  );
}

async function MinigameStatsData() {
  const ctx = await requireUser();
  const [{ data, error }, recorded, personal, personalRecorded, mine, tracking, admin] = await Promise.all([
    ctx.supabase.rpc("stats_history", { p_scope: "amethyst" }),
    ctx.supabase.rpc("stats_recorded_history", { p_scope: "amethyst" }),
    ctx.supabase.rpc("stats_history", { p_scope: "personal" }),
    ctx.supabase.rpc("stats_recorded_history", { p_scope: "personal" }),
    ctx.supabase.from("minigame_stats").select("stat, value").eq("user_id", ctx.userId),
    ctx.supabase.from("minigame_stat_tracking").select("stat, tracked_since"),
    isAdmin(ctx),
  ]);
  if (error || recorded.error || personal.error || personalRecorded.error || mine.error || tracking.error) throw new Error("Minigame stats could not be loaded.");
  const overrideStats = admin ? await ctx.supabase.rpc("admin_override_stats") : null;
  const rawOverrides = overrideStats && !overrideStats.error ? (overrideStats.data as { activated?: unknown; plays?: unknown; history?: unknown }) : null;
  const overrideHistory = (Array.isArray(rawOverrides?.history) ? (rawOverrides.history as { date: string; activated: unknown }[]) : []).map(
    (row): StatsSnapshot => ({ date: row.date, values: { overrides_activated: Number(row.activated ?? 0) } }),
  );
  const overrides = rawOverrides ? { activated: Number(rawOverrides.activated ?? 0), plays: Number(rawOverrides.plays ?? 0), history: overrideHistory } : null;
  const result = data as { current: Raw; history: StatsSnapshot[] };
  const raw = result.current;
  const n = (key: string) => Number(raw[key] ?? 0);
  const topGames = (Array.isArray(raw.top_games) ? (raw.top_games as { game: string; runs: number }[]) : []).map(({ game, runs }) => ({
    title: ARCADE_GAMES.find((entry) => entry.id === game)?.title ?? game,
    runs: Number(runs),
  }));
  const since = parseMinigameTracking(tracking.data);

  return (
    <StatsHistoryProvider history={result.history} reconstructed={recorded.data as StatsSnapshot[]}>
      <ScopeToggle
        mine={
          // The Yours tab graphs your own snapshots (and older totals rebuilt from your finished runs).
          <StatsHistoryProvider history={(personal.data as { history: StatsSnapshot[] }).history} reconstructed={personalRecorded.data as StatsSnapshot[]}>
            <YourMinigameStats totals={parseMinigameStats(Object.fromEntries(mine.data.map((row) => [row.stat, row.value])))} tracking={since} />
          </StatsHistoryProvider>
        }
        everyone={
          <EveryoneMinigameStats
            computedAt={new Date().toISOString()}
            totals={parseMinigameStats(raw)}
            tracking={since}
            platform={{ runs: n("arcade_runs"), topGames, slotBet: n("slot_bet"), slotPayout: n("slot_payout"), tournamentEntries: n("tournament_entries"), wagers: n("wagers_played"), overrides }}
          />
        }
      />
    </StatsHistoryProvider>
  );
}
