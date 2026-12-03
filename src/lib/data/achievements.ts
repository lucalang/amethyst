import "server-only";
import { ACHIEVEMENTS, type AchievementEvent, type AchievementNotice } from "@/lib/achievements";
import type { AuthContext } from "@/lib/supabase/auth";

export type AchievementCardData = {
  id: string;
  progress: number;
  earnedAt: string | null;
  rewardGrantedAt: string | null;
  coinsGranted: number;
  itemsGranted: string[];
  itemsAlreadyOwned: string[];
};

const eventPayload = (event: AchievementEvent): { event: string; payload: Record<string, string | number> } => {
  switch (event.type) {
    case "game_started":
      return { event: "game_started", payload: { game: event.game } };
    case "run_finished":
    case "run_progress": {
      const { type, ...payload } = event;
      return { event: type, payload };
    }
    case "gallery_open":
      return { event: "gallery_open", payload: {} };
    case "manual_rotation":
      return { event: "manual_rotation", payload: {} };
  }
};

export async function claimAchievementNotifications(ctx: AuthContext): Promise<AchievementNotice[]> {
  const { data, error } = await ctx.supabase.rpc("claim_achievement_notifications");
  if (error) return [];
  return Array.isArray(data) ? (data as AchievementNotice[]) : [];
}

/** Re-counts the account milestones (entries, to-dos, runs, coins…); throttled on the server. */
async function refreshMilestones(ctx: AuthContext) {
  await ctx.supabase.rpc("refresh_milestone_achievements");
}

export async function recordAchievementEvent(ctx: AuthContext, event: AchievementEvent): Promise<AchievementNotice[]> {
  const input = eventPayload(event);
  const { error } = await ctx.supabase.rpc("record_achievement_event", { p_event: input.event, p_payload: input.payload });
  if (error) return [];
  if (event.type === "run_finished") await refreshMilestones(ctx);
  return claimAchievementNotifications(ctx);
}

export async function refreshArchiveAchievements(ctx: AuthContext): Promise<AchievementNotice[]> {
  const { error } = await ctx.supabase.rpc("record_achievement_event", { p_event: "archive_snapshot", p_payload: {} });
  if (error) return [];
  await refreshMilestones(ctx);
  return claimAchievementNotifications(ctx);
}

/** For changes outside the archive (e.g. completing a to-do) that only move milestone achievements. */
export async function refreshMilestoneAchievements(ctx: AuthContext): Promise<AchievementNotice[]> {
  const { error } = await ctx.supabase.rpc("refresh_milestone_achievements");
  if (error) return [];
  return claimAchievementNotifications(ctx);
}

export async function recordVerifiedSudokuCompletion(ctx: AuthContext, difficulty: "easy" | "medium" | "hard"): Promise<AchievementNotice[]> {
  const { error } = await ctx.supabase.rpc("record_achievement_event", { p_event: "sudoku_completed", p_payload: { difficulty } });
  if (error) return [];
  return claimAchievementNotifications(ctx);
}

export async function loadAchievementCards(ctx: AuthContext): Promise<AchievementCardData[]> {
  const [progressResult, awardResult, rewardResult] = await Promise.all([
    ctx.supabase.from("user_achievement_progress").select("achievement_id, progress").eq("user_id", ctx.userId),
    ctx.supabase.from("user_achievements").select("achievement_id, earned_at").eq("user_id", ctx.userId),
    ctx.supabase
      .from("user_achievement_rewards")
      .select("achievement_id, granted_at, coins_granted, items_granted, items_already_owned")
      .eq("user_id", ctx.userId),
  ]);
  if (progressResult.error || awardResult.error) throw new Error("Could not load achievements.");
  const progress = new Map((progressResult.data ?? []).map((row) => [row.achievement_id, row.progress]));
  const earned = new Map((awardResult.data ?? []).map((row) => [row.achievement_id, row.earned_at]));
  const rewards = new Map((rewardResult.data ?? []).map((row) => [row.achievement_id, row]));
  return ACHIEVEMENTS.map(({ id }) => {
    const grant = rewards.get(id);
    return {
      id,
      progress: progress.get(id) ?? 0,
      earnedAt: earned.get(id) ?? null,
      rewardGrantedAt: grant?.granted_at ?? null,
      coinsGranted: grant?.coins_granted ?? 0,
      itemsGranted: grant?.items_granted ?? [],
      itemsAlreadyOwned: grant?.items_already_owned ?? [],
    };
  });
}