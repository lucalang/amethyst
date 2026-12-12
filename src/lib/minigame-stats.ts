/**
 * Personal lifetime minigame stats (Stats → Minigames). These eight are the only game metrics tracked; the
 * database adds a finished run to them once, when the server accepts it (see
 * supabase/migrations/20261223000900_minigame_stats.sql), so reloads and retries never count twice.
 */
export const MINIGAME_STAT_KEYS = [
  "2048_merges",
  "2048_score",
  "2048_games",
  "flutter_pillars",
  "flutter_games",
  "flutter_powerups",
  "snake_fruit",
  "snake_runs",
] as const;

export type MinigameStatKey = (typeof MINIGAME_STAT_KEYS)[number];
export type MinigameStats = Record<MinigameStatKey, number>;

/** When a stat started counting, for the ones with no history to backfill from. Absent: counted from every run on record. */
export type MinigameTracking = Partial<Record<MinigameStatKey, string>>;

const isKey = (value: string): value is MinigameStatKey => (MINIGAME_STAT_KEYS as readonly string[]).includes(value);


/** The eight totals out of a stats_history `current` object (yours, or everyone's, depending on its scope). */
export function parseMinigameStats(raw: Record<string, unknown>): MinigameStats {
  return Object.fromEntries(MINIGAME_STAT_KEYS.map((key) => [key, Number(raw[key] ?? 0)])) as MinigameStats;
}

export function parseMinigameTracking(rows: readonly { stat: string; tracked_since: string }[]): MinigameTracking {
  const since: MinigameTracking = {};
  for (const row of rows) if (isKey(row.stat)) since[row.stat] = row.tracked_since;
  return since;
}
