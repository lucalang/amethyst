import type { Metadata } from "next";
import { Suspense } from "react";
import { ARCADE_GAMES } from "@/lib/arcade";
import codeStats from "@/lib/code-stats.json";
import { requireUser } from "@/lib/supabase/auth";
import { SettingsHeader } from "../settings-ui";
import { StatsHistoryProvider, type StatsSnapshot } from "../stats-history";
import { StatsLoading } from "../stats-ui";
import { AmethystStatsView, type CodeStats } from "./amethyst-stats";

export const metadata: Metadata = { title: "Amethyst Stats · Settings" };

type Raw = Record<string, unknown>;

export default function AmethystStatsPage() {
  return <><SettingsHeader title="Amethyst Stats" description="Totals across everyone using Amethyst. Only aggregate counts are shown; nothing here identifies a person or their content." /><Suspense fallback={<StatsLoading />}><AmethystStatsData /></Suspense></>;
}

async function AmethystStatsData() {
  const ctx = await requireUser();
  const [{ data, error }, recorded] = await Promise.all([
    ctx.supabase.rpc("stats_history", { p_scope: "amethyst" }),
    ctx.supabase.rpc("stats_recorded_history", { p_scope: "amethyst" }),
  ]);
  if (error || recorded.error) throw new Error("Amethyst Stats could not be loaded.");
  const result = data as { current: Raw; history: StatsSnapshot[] };
  const raw = result.current;
  const n = (key: string) => Number(raw[key] ?? 0);
  const coins = { arcade: n("coins_arcade"), codes: n("coins_codes"), achievements: n("coins_achievements") };
  const topGames = (Array.isArray(raw.top_games) ? raw.top_games as { game: string; runs: number }[] : [])
    .map(({ game, runs }) => ({ title: ARCADE_GAMES.find((entry) => entry.id === game)?.title ?? game, runs: Number(runs) }));

  return (
    <StatsHistoryProvider history={result.history} reconstructed={recorded.data as StatsSnapshot[]}>
      <AmethystStatsView
        computedAt={new Date().toISOString()}
        platform={{
          collections: n("collections"),
          entries: n("entries"),
          checklistTasks: n("checklist_tasks"),
          todoTasks: n("todo_tasks"),
          storage: { bytes: n("storage_bytes"), files: n("storage_files") },
          coins: { ...coins, total: coins.arcade + coins.codes + coins.achievements },
          economy: { circulation: n("coins_circulation"), in: n("coins_in_total"), out: n("coins_out_total"), slotBet: n("slot_bet"), slotPayout: n("slot_payout") },
          redemptions: { total: n("redemptions"), repeats: n("redemptions") - n("redemption_pairs") },
          cosmeticsGranted: n("cosmetics_granted"),
          play: {
            runs: n("arcade_runs"),
            topGames,
            cases: n("cases_opened"),
            tournamentEntries: n("tournament_entries"),
            wagers: n("wagers_played"),
            quests: n("quests_claimed"),
          },
        }}
        code={codeStats as CodeStats}
      />
    </StatsHistoryProvider>
  );
}
