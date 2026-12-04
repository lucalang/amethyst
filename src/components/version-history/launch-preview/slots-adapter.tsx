import { CoinSlots } from "historical/components/arcade/slots/coin-slots";
import { lineMultiplier, parseSlotMachine, slotOdds } from "historical/lib/slots";
import { ApiError, handleDemoApi, readDemoState, writeDemoState } from "./focus-api";

/**
 * Coin Slots for a focused demo: the commit's own page render, odds and payline rules, with that
 * era's `spin_slots` and `slot_status` ported to browser-local demo coins. Stops are drawn uniformly
 * with rejection sampling, as the database did. The reels and paytable never changed between eras.
 */

/** The `amethyst` machine row seeded by 20261113000200_coin_slots.sql. */
const MACHINE_ROW = {
  id: "amethyst",
  reels: [
    ["gem", "berry", "coin", "moon", "berry", "star", "coin", "crown", "berry", "moon", "coin", "star", "berry", "moon", "coin", "crown", "berry", "star", "moon", "coin"],
    ["moon", "coin", "berry", "star", "gem", "berry", "coin", "moon", "crown", "berry", "coin", "star", "moon", "berry", "coin", "crown", "star", "berry", "moon", "coin"],
    ["coin", "star", "berry", "moon", "coin", "crown", "berry", "moon", "star", "coin", "berry", "gem", "moon", "berry", "coin", "star", "crown", "berry", "moon", "coin"],
  ],
  paytable: [
    { symbol: "gem", count: 3, pays: 100 },
    { symbol: "crown", count: 3, pays: 40 },
    { symbol: "star", count: 3, pays: 20 },
    { symbol: "moon", count: 3, pays: 16 },
    { symbol: "coin", count: 3, pays: 10 },
    { symbol: "berry", count: 3, pays: 8 },
    { symbol: "berry", count: 2, pays: 3 },
  ],
  bets: [1, 2, 3, 5],
  daily_wager_limit: 300,
  max_spins_per_minute: 30,
};
const DAILY_EARN_LIMIT = 600;
const DAY = 86_400_000;

type Spin = { spinId: string; bet: number; stops: number[]; symbols: string[]; multiplier: number; payout: number; net: number; balanceAfter: number; createdAt: string };

/**
 * The server rules of one Coin Slots era:
 * - `capped` (20261113000200_coin_slots.sql): bets 1–5, 300 coins of wagers per 24 hours and net
 *   winnings inside the 600-coin daily earning limit.
 * - `uncapped` (20261214000100_slots_uncapped.sql): bets 10–10,000 and only the balance limits a bet.
 */
export type SlotRules = "capped" | "uncapped";

/** Registers the local spin API for one era and returns its page. */
export function slotsAdapter(rules: SlotRules) {
  const capped = rules === "capped";
  const machine = parseSlotMachine(capped ? MACHINE_ROW : { ...MACHINE_ROW, bets: [10, 50, 100, 250, 500, 1000, 2500, 5000, 10000] })!;
  const odds = slotOdds(machine);
  /** Demo-only balance, sized to the era's bets; real accounts earned their coins in the Arcade. */
  const demoCoins = capped ? 300 : 25_000;

  const spins = () => readDemoState<Spin[]>("slots", []);
  const balance = () => spins()[0]?.balanceAfter ?? demoCoins;
  const today = (list: Spin[]) => list.filter((spin) => Date.parse(spin.createdAt) > Date.now() - DAY);
  const wagered = (list: Spin[]) => today(list).reduce((sum, spin) => sum + spin.bet, 0);
  const room = (list: Spin[]) => Math.max(0, DAILY_EARN_LIMIT - Math.max(0, today(list).reduce((sum, spin) => sum + spin.net, 0)));
  const limits = (list: Spin[]) => (capped ? { wagered: wagered(list), room: room(list) } : {});

  function status() {
    if (!capped) return { balance: balance() };
    const list = spins();
    const oldest = today(list).at(-1);
    return { balance: balance(), wagered: wagered(list), room: room(list), wagerFreesAt: oldest ? new Date(Date.parse(oldest.createdAt) + DAY).toISOString() : null };
  }

  function spin(spinId: unknown, bet: unknown) {
    if (typeof spinId !== "string" || !/^[0-9a-f-]{36}$/i.test(spinId) || typeof bet !== "number" || !Number.isInteger(bet) || bet <= 0 || bet > (capped ? 1000 : 10_000)) {
      throw new ApiError("Check the bet and try again.", 422, "invalid_input");
    }
    const list = spins();
    const existing = list.find((candidate) => candidate.spinId === spinId);
    if (existing) return { ...existing, replay: true, balance: balance(), ...limits(list) };
    if (!machine.bets.includes(bet)) throw new ApiError("Choose one of the listed bets.", 422, "rejected");
    if (list.filter((candidate) => Date.parse(candidate.createdAt) > Date.now() - 60_000).length >= machine.maxSpinsPerMinute) {
      throw new ApiError("The reels need a short rest. Try again in a minute.", 429, "rate_limited");
    }
    if (capped && wagered(list) + bet > MACHINE_ROW.daily_wager_limit) {
      throw new ApiError(`That bet would go past the ${MACHINE_ROW.daily_wager_limit} coins you can wager in 24 hours.`, 409, "slots_limit");
    }
    if (balance() < bet) throw new ApiError("Not enough coins for that bet.", 409, "insufficient_funds");
    if (capped && bet * (odds.topPays - 1) > room(list)) throw new ApiError("The top prize for that bet wouldn't fit in today's coin limit.", 409, "slots_limit");

    const stops = machine.reels.map((reel) => draw(reel.length));
    const symbols = stops.map((stop, reel) => machine.reels[reel][stop]);
    const multiplier = lineMultiplier(machine.paytable, symbols);
    const payout = bet * multiplier;
    const settled: Spin = { spinId, bet, stops, symbols, multiplier, payout, net: payout - bet, balanceAfter: balance() + payout - bet, createdAt: new Date().toISOString() };
    const next = [settled, ...list].slice(0, 200);
    writeDemoState("slots", next);
    return { ...settled, replay: false, balance: settled.balanceAfter, ...limits(next) };
  }

  handleDemoApi(({ url, method, body }) => {
    if (url.pathname !== "/api/arcade/slots") return undefined;
    if (method === "POST") return spin(body.spinId, body.bet);
    const found = spins().find((candidate) => candidate.spinId === url.searchParams.get("spin"));
    if (!found) throw new ApiError("That spin never reached the machine, so nothing was charged.", 404, "not_found");
    return found;
  });

  return function DemoCoinSlots() {
    const history = spins().slice(0, 10).map((row) => ({ id: row.spinId, bet: row.bet, symbols: row.symbols, payout: row.payout, createdAt: row.createdAt }));
    return <CoinSlots machine={machine} odds={odds} status={status()} history={history} />;
  };
}

function draw(length: number) {
  const limit = 2 ** 32 - (2 ** 32 % length);
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value);
  while (value[0] >= limit);
  return value[0] % length;
}

