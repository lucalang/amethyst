import type { Metadata } from "next";
import { Suspense } from "react";
import { ACHIEVEMENTS } from "@/lib/achievements";
import { ARCADE_GAMES } from "@/lib/arcade";
import { requireUser } from "@/lib/supabase/auth";
import { SettingsHeader } from "../../settings/settings-ui";
import { StatsHistoryProvider, type StatsSnapshot } from "../stats-history";
import { StatsLoading } from "../stats-ui";
import { MyStatsView, type MyStats } from "./my-stats";

export const metadata: Metadata = { title: "User · Stats" };

type Raw = Record<string, unknown>;

export default function MyStatsPage() {
  return <><SettingsHeader title="User" description="Your own numbers across the archive, To Do and the Arcade." /><Suspense fallback={<StatsLoading />}><MyStatsData /></Suspense></>;
}

async function MyStatsData() {
  const ctx = await requireUser();
  const [{ data, error }, recorded] = await Promise.all([
    ctx.supabase.rpc("stats_history", { p_scope: "personal" }),
    ctx.supabase.rpc("stats_recorded_history", { p_scope: "personal" }),
  ]);
  if (error || recorded.error) throw new Error("Your stats could not be loaded.");
  const result = data as { current: Raw; history: StatsSnapshot[] };
  const raw = result.current;
  const n = (key: string) => Number(raw[key] ?? 0);
  const favorite = typeof raw.favorite_game === "string" ? raw.favorite_game : null;

  const stats: MyStats = {
    memberSince: typeof raw.member_since === "string" ? raw.member_since : null,
    library: {
      collections: n("collections"),
      entries: n("entries"),
      added30d: n("entries_30d"),
      completed: n("entries_completed"),
      inProgress: n("entries_in_progress"),
      pinned: n("pinned"),
      progressDone: n("progress_done"),
      progressTotal: n("progress_total"),
    },
    workspace: {
      notes: n("notes"),
      checklists: n("checklists"),
      quickNotes: n("quick_notes"),
      items: n("checklist_items"),
      itemsDone: n("checklist_done"),
      starredOpen: n("checklist_starred_open"),
    },
    todo: { total: n("todo_total"), completed: n("todo_completed"), completed7d: n("todo_completed_7d"), importantOpen: n("todo_important_open"), steps: n("steps_total"), stepsDone: n("steps_done") },
    tools: { storageBytes: n("storage_bytes"), storageFiles: n("storage_files"), paletteUses: n("palette_uses"), paletteUses7d: n("palette_uses_7d") },
    arcade: {
      balance: n("coins_balance"),
      coinsIn: n("coins_in"),
      coinsOut: n("coins_out"),
      runs: n("runs"),
      seconds: n("arcade_seconds"),
      favoriteGame: favorite ? (ARCADE_GAMES.find((game) => game.id === favorite)?.title ?? favorite) : null,
      records: n("records"),
      slotSpins: n("slot_spins"),
      slotBest: n("slot_best"),
      slotBet: n("slot_bet"),
      slotPayout: n("slot_payout"),
      slotNet: n("slot_net"),
    },
    rewards: { achievements: n("achievements"), achievementsTotal: ACHIEVEMENTS.length, cosmetics: n("cosmetics"), codes: n("codes") },
    play: {
      arcadeDays: n("arcade_days"),
      streakBest: n("streak_best"),
      streakActive: n("streak_active"),
      streakRestores: n("streak_restores"),
      casesOpened: n("cases_opened"),
      tournaments: n("tournaments_joined"),
      podiums: n("tournament_podiums"),
      wagers: n("wagers_played"),
      wagersWon: n("wagers_won"),
      quests: n("quests_claimed"),
    },
  };

  return (
    <StatsHistoryProvider history={result.history} reconstructed={recorded.data as StatsSnapshot[]}>
      <MyStatsView stats={stats} />
    </StatsHistoryProvider>
  );
}
