/**
 * Plinko, Crash and Mines: shapes and maths shared by the pages, their API routes and the clients.
 * The database settles every round (supabase/migrations/20261222003200_plinko_crash_mines.sql); the
 * formulas here mirror it so the pages can show exact odds and animate what the server decided.
 */
import type { Gift } from "@/lib/overrides";

/** The preset bets every casino game offers. Any whole number from the first to the last is accepted too (the database checks the same range). */
export const CASINO_BETS = [10, 50, 100, 250, 500, 1000, 2500, 5000, 10000] as const;
/** Crash, Mines and Towers also take high-roller bets, up to the last one here (the database checks the same range). */
export const CRASH_BETS = [...CASINO_BETS, 25000, 50000, 100000] as const;
export const MINES_BETS = CRASH_BETS;
/**
 * The most coins a wallet can hold (the size of the database's balance column). Mines and Towers wins are
 * uncapped: only a payout that would pass this fills the wallet up to it instead.
 */
export const WALLET_MAX = 2_147_483_647;
/** Coins a Mines or Towers cash-out pays at `multiplier`. */
export const minesPayout = (bet: number, multiplier: number) => Math.floor(bet * multiplier);
/** Share of coins wagered that comes back over time, in every game. */
export const CASINO_RETURN = 0.97;

/* Plinko */

export const PLINKO_ROWS = [8, 12, 16] as const;
export const PLINKO_RISKS = ["low", "medium", "high"] as const;
export type PlinkoRows = (typeof PLINKO_ROWS)[number];
export type PlinkoRisk = (typeof PLINKO_RISKS)[number];
export type PlinkoBoard = { rows: PlinkoRows; risk: PlinkoRisk; multipliers: number[] };
export type PlinkoDrop = {
  dropId: string;
  bet: number;
  rows: PlinkoRows;
  risk: PlinkoRisk;
  /** One entry per row: false = left, true = right. */
  path: boolean[];
  slot: number;
  multiplier: number;
  payout: number;
  net: number;
  balanceAfter: number;
  createdAt: string;
};
export type PlinkoDropResult = PlinkoDrop & { replay: boolean; balance: number; gift?: Gift | null };

export const boardKey = (rows: number, risk: string) => `${rows}-${risk}`;

/** n choose k, exact for the board sizes used here. */
function choose(n: number, k: number) {
  let result = 1;
  for (let i = 1; i <= k; i++) result = (result * (n - k + i)) / i;
  return result;
}

/** The chance of landing in each slot (binomial: every peg is a fair left/right). */
export function plinkoChances(rows: number) {
  return Array.from({ length: rows + 1 }, (_, k) => choose(rows, k) / 2 ** rows);
}

/** The board's return before rounding payouts down to whole coins. */
export function plinkoReturn(board: PlinkoBoard) {
  const chances = plinkoChances(board.rows);
  return board.multipliers.reduce((sum, m, k) => sum + m * chances[k], 0);
}

/** Validates `plinko_boards` rows; drops anything malformed. */
export function parsePlinkoBoards(rows: { rows: number; risk: string; multipliers: unknown }[]): PlinkoBoard[] {
  return rows.flatMap((row) => {
    const multipliers = Array.isArray(row.multipliers) ? row.multipliers.map(Number) : [];
    const ok =
      (PLINKO_ROWS as readonly number[]).includes(row.rows) &&
      (PLINKO_RISKS as readonly string[]).includes(row.risk) &&
      multipliers.length === row.rows + 1 &&
      multipliers.every((m) => Number.isFinite(m) && m >= 0);
    return ok ? [{ rows: row.rows as PlinkoRows, risk: row.risk as PlinkoRisk, multipliers }] : [];
  });
}

/* Crash */

/** Growth rate of the multiplier per second: m(t) = e^(0.1·t). */
export const CRASH_RATE = 0.1;
export const CRASH_MAX = 1000;
export type CrashStatus = "flying" | "cashed" | "crashed";
export type CrashRound = {
  roundId: string;
  bet: number;
  autoCashout: number | null;
  startedAt: string;
  status: CrashStatus;
  /** Hidden (null) while the round is flying. */
  crashPoint: number | null;
  cashedAt: number | null;
  payout: number;
  net: number;
  balanceAfter: number | null;
  serverNow: string;
  gift?: Gift | null;
};
export type CrashResult = CrashRound & { balance: number; replay?: boolean };
export type CrashState = { balance: number; serverNow: string; round: CrashRound | null };

/** The multiplier shown `seconds` after launch, rounded down to 0.01 like the server. */
export function crashMultiplier(seconds: number) {
  return Math.min(CRASH_MAX, Math.floor(Math.exp(CRASH_RATE * Math.max(0, seconds)) * 100) / 100);
}

/** Seconds after launch when the multiplier reaches `multiplier`. */
export function crashSeconds(multiplier: number) {
  return Math.log(multiplier) / CRASH_RATE;
}

/** Chance that a round reaches `target` before crashing: 0.97 / target. */
export function crashChance(target: number) {
  return Math.min(1, CASINO_RETURN / target);
}

/* Mines */

export const MINES_TILES = 25;
export type MinesStatus = "active" | "cashed" | "lost";
export type MinesRound = {
  roundId: string;
  bet: number;
  mineCount: number;
  revealed: number[];
  status: MinesStatus;
  multiplier: number;
  nextMultiplier: number | null;
  /** Hidden (null) while the round is active. */
  mines: number[] | null;
  payout: number;
  net: number;
  balanceAfter: number | null;
  createdAt: string;
};
export type MinesResult = MinesRound & { balance: number; replay?: boolean; gift?: Gift | null };
export type MinesState = { balance: number; round: MinesRound | null };

/** The multiplier after `safe` safe picks with `mines` mines, rounded down to 0.01 like the server. */
export function minesMultiplier(mines: number, safe: number) {
  if (safe <= 0) return 1;
  let value = CASINO_RETURN;
  for (let i = 0; i < safe; i++) value = (value * (MINES_TILES - i)) / (MINES_TILES - mines - i);
  // A hair of slack so float error never rounds an exact cent down.
  return Math.floor(value * 100 + 1e-9) / 100;
}

/** Chance of `safe` safe picks in a row with `mines` mines. */
export function minesChance(mines: number, safe: number) {
  let value = 1;
  for (let i = 0; i < safe; i++) value = (value * (MINES_TILES - mines - i)) / (MINES_TILES - i);
  return value;
}

/* Towers (supabase/migrations/20261222003800_towers.sql) */

export const TOWERS_FLOORS = 8;
export const TOWERS_BETS = MINES_BETS;
export const TOWERS_DIFFICULTIES = ["easy", "medium", "hard", "expert", "master"] as const;
export type TowersDifficulty = (typeof TOWERS_DIFFICULTIES)[number];
/** Tiles on each floor and how many of them are traps. */
export const TOWERS_SHAPES: Record<TowersDifficulty, { label: string; tiles: number; traps: number }> = {
  easy: { label: "Easy", tiles: 4, traps: 1 },
  medium: { label: "Medium", tiles: 3, traps: 1 },
  hard: { label: "Hard", tiles: 2, traps: 1 },
  expert: { label: "Expert", tiles: 3, traps: 2 },
  master: { label: "Master", tiles: 4, traps: 3 },
};
export const isTowersDifficulty = (value: string): value is TowersDifficulty => (TOWERS_DIFFICULTIES as readonly string[]).includes(value);
export type TowersRound = {
  roundId: string;
  bet: number;
  difficulty: TowersDifficulty;
  /** The tile picked on each floor climbed, bottom first; a lost round ends on its trap. */
  picks: number[];
  status: MinesStatus;
  multiplier: number;
  nextMultiplier: number | null;
  /** One bitmask per floor, bottom first (bit i = tile i is a trap). Hidden (null) while the round is active. */
  traps: number[] | null;
  payout: number;
  net: number;
  balanceAfter: number | null;
  createdAt: string;
};
export type TowersResult = TowersRound & { balance: number; replay?: boolean; gift?: Gift | null };
export type TowersState = { balance: number; round: TowersRound | null };

/** The multiplier after climbing `floors` floors, rounded down to 0.01 like the server. */
export function towersMultiplier(difficulty: TowersDifficulty, floors: number) {
  if (floors <= 0) return 1;
  const { tiles, traps } = TOWERS_SHAPES[difficulty];
  let value = CASINO_RETURN;
  for (let i = 0; i < floors; i++) value = (value * tiles) / (tiles - traps);
  return Math.floor(value * 100 + 1e-9) / 100;
}
/** Chance of climbing `floors` floors in a row. */
export const towersChance = (difficulty: TowersDifficulty, floors: number) => {
  const { tiles, traps } = TOWERS_SHAPES[difficulty];
  return ((tiles - traps) / tiles) ** floors;
};
export const towersPayout = minesPayout;
export const isTowersTrap = (traps: readonly number[] | null, floor: number, tile: number) => Boolean(traps && (traps[floor] >> tile) & 1);

/* Shared formatting */

export const fmtCoins = (value: number) => value.toLocaleString("en");
export const fmtMultiplier = (value: number) => `${value >= 100 ? Math.round(value).toLocaleString("en") : value.toFixed(2)}×`;
export const oneIn = (chance: number) => (chance <= 0 ? "never" : chance >= 0.5 ? `${(chance * 100).toFixed(1)}%` : `1 in ${Math.round(1 / chance).toLocaleString("en")}`);
