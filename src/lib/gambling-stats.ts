import { PLINKO_RISKS, PLINKO_ROWS, TOWERS_DIFFICULTIES, type PlinkoRisk, type TowersDifficulty } from "@/lib/casino";

/**
 * Stats → Gambling: totals for the five gambling games, read from their rounds by `gambling_stats` (see
 * supabase/migrations/20261223001300_gambling_stats.sql). Only settled rounds count, and rounds an admin override
 * rigged are left out. `dumped` is coins bet, `made` coins paid out (the bet back included).
 */
type Coins = { plays: number; dumped: number; made: number };
/** One day of running totals (keys like `all_net`, `towers_floors`), for the evolution graphs. */
export type GamblingHistoryDay = { date: string; values: Record<string, number> };
export type GamblingStats = {
  history: GamblingHistoryDay[];
  slots: Coins;
  plinko: Coins & { byRisk: Record<PlinkoRisk, number>; byRows: Record<string, number> };
  crash: Coins & { multipliers: number };
  mines: Coins & { amethysts: number };
  towers: Coins & { byDifficulty: Record<TowersDifficulty, { runs: number; cleared: number; floors: number }> };
};

/** The five games with a leaderboard of net coins won (`gambling_leaderboard`), as the database names them. */
export const GAMBLING_GAMES = ["slots", "plinko", "crash", "mines", "towers"] as const;
export type GamblingGame = (typeof GAMBLING_GAMES)[number];

export type GamblingLeader = { rank: number; name: string; net: number; made: number; plays: number; you: boolean };
export type GamblingLeaderboard = { players: number; top: GamblingLeader[]; you: GamblingLeader | null };

type Raw = Record<string, unknown>;
const obj = (value: unknown): Raw => (value && typeof value === "object" ? (value as Raw) : {});
const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const coins = (raw: Raw): Coins => ({ plays: num(raw.plays), dumped: num(raw.dumped), made: num(raw.made) });

export function parseGamblingStats(value: unknown): GamblingStats {
  const raw = obj(value);
  const plinko = obj(raw.plinko);
  const towers = obj(raw.towers);
  const byDifficulty = obj(towers.byDifficulty);
  const history = (Array.isArray(raw.history) ? raw.history : []).flatMap((entry): GamblingHistoryDay[] => {
    const day = obj(entry);
    return typeof day.date === "string" ? [{ date: day.date, values: Object.fromEntries(Object.entries(obj(day.values)).map(([key, value]) => [key, num(value)])) }] : [];
  });
  return {
    history,
    slots: coins(obj(raw.slots)),
    plinko: {
      ...coins(plinko),
      byRisk: Object.fromEntries(PLINKO_RISKS.map((risk) => [risk, num(obj(plinko.byRisk)[risk])])) as Record<PlinkoRisk, number>,
      byRows: Object.fromEntries(PLINKO_ROWS.map((rows) => [String(rows), num(obj(plinko.byRows)[String(rows)])])),
    },
    crash: { ...coins(obj(raw.crash)), multipliers: num(obj(raw.crash).multipliers) },
    mines: { ...coins(obj(raw.mines)), amethysts: num(obj(raw.mines).amethysts) },
    towers: {
      ...coins(towers),
      byDifficulty: Object.fromEntries(
        TOWERS_DIFFICULTIES.map((difficulty) => {
          const entry = obj(byDifficulty[difficulty]);
          return [difficulty, { runs: num(entry.runs), cleared: num(entry.cleared), floors: num(entry.floors) }];
        }),
      ) as GamblingStats["towers"]["byDifficulty"],
    },
  };
}

function leader(value: unknown): GamblingLeader | null {
  const raw = obj(value);
  if (typeof raw.name !== "string") return null;
  return { rank: num(raw.rank), name: raw.name, net: num(raw.net), made: num(raw.made), plays: num(raw.plays), you: raw.you === true };
}

export function parseGamblingLeaderboard(value: unknown): GamblingLeaderboard {
  const raw = obj(value);
  return {
    players: num(raw.players),
    top: (Array.isArray(raw.top) ? raw.top : []).map(leader).filter((entry): entry is GamblingLeader => entry !== null),
    you: leader(raw.you),
  };
}

/** Most coins: wallet balances right now (`coin_leaderboard`). */
export type CoinLeader = {
  rank: number;
  name: string;
  balance: number;
  you: boolean;
  /** Where the player's profile picture is served, or null when they have none. */
  avatar: string | null;
};
export type CoinLeaderboard = { players: number; top: CoinLeader[]; you: CoinLeader | null };

function coinLeader(value: unknown): CoinLeader | null {
  const raw = obj(value);
  if (typeof raw.name !== "string") return null;
  return { rank: num(raw.rank), name: raw.name, balance: num(raw.balance), you: raw.you === true, avatar: typeof raw.avatar === "string" && /^[0-9a-f-]{36}$/i.test(raw.avatar) ? `/api/profiles/${raw.avatar}/avatar` : null };
}

export function parseCoinLeaderboard(value: unknown): CoinLeaderboard {
  const raw = obj(value);
  return {
    players: num(raw.players),
    top: (Array.isArray(raw.top) ? raw.top : []).map(coinLeader).filter((entry): entry is CoinLeader => entry !== null),
    you: coinLeader(raw.you),
  };
}
