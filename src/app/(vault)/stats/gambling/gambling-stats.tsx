import type { ReactNode } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Bomb, Castle, Coins, Crown, Dices, Gem, Layers, Rocket, Triangle, TrendingUp } from "lucide-react";
import { PLINKO_RISKS, PLINKO_ROWS, TOWERS_DIFFICULTIES, TOWERS_SHAPES } from "@/lib/casino";
import type { GamblingStats } from "@/lib/gambling-stats";
import { cn } from "@/lib/utils";
import { fmt, Group, Stat } from "../stats-ui";

type Scope = "mine" | "everyone";
type TowerEntry = GamblingStats["towers"]["byDifficulty"]["easy"];

const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const signed = (value: number) => (value > 0 ? `+${fmt(value)}` : value < 0 ? `−${fmt(-value)}` : "0");
const multiplier = (value: number) => `${value.toLocaleString("en", { maximumFractionDigits: 2 })}×`;

/** A per-difficulty (or per-risk) breakdown under a card's total. */
function Breakdown({ rows, label }: { rows: [string, ReactNode][]; label: string }) {
  return (
    <table className="mt-3 w-full text-xs">
      <caption className="sr-only">{label}</caption>
      <tbody>
        {rows.map(([name, value]) => (
          <tr key={name} className="border-t border-foreground/10 first:border-t-0">
            <th scope="row" className="py-1 text-left font-normal text-muted-foreground">{name}</th>
            <td className="py-1 text-right font-semibold tabular-nums">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Coins dumped and made for one game, the first two cards of every group. */
function CoinCards({ game, dumped, made, scope }: { game: string; dumped: number; made: number; scope: Scope }) {
  return (
    <>
      <Stat icon={ArrowDownToLine} label="Coins dumped in" value={dumped} definition={`Every coin ${scope === "mine" ? "you" : "anyone"} bet on ${game}.`} />
      <Stat
        icon={ArrowUpFromLine}
        label="Coins made"
        value={made}
        definition={<>Every coin {game} paid back, winning bets included · net <span className={cn("font-semibold", made - dumped >= 0 ? "text-emerald-400" : "text-rose-400")}>{signed(made - dumped)}</span>.</>}
      />
    </>
  );
}

function GameGroups({ stats, scope }: { stats: GamblingStats; scope: Scope }) {
  const { slots, plinko, crash, mines, towers } = stats;
  const id = (game: string) => `${scope}-${game}`;
  const meta = scope === "mine" ? "Your totals" : "Totals across every account";
  const towerRows = (pick: (entry: TowerEntry) => number) =>
    TOWERS_DIFFICULTIES.map((difficulty): [string, ReactNode] => [TOWERS_SHAPES[difficulty].label, fmt(pick(towers.byDifficulty[difficulty]))]);
  const towerTotal = (pick: (entry: TowerEntry) => number) => TOWERS_DIFFICULTIES.reduce((sum, difficulty) => sum + pick(towers.byDifficulty[difficulty]), 0);
  return (
    <>
      <Group id={id("slots")} title="Coin Slots" meta={meta} wide>
        <CoinCards game="Coin Slots" dumped={slots.dumped} made={slots.made} scope={scope} />
        <Stat icon={Dices} label="Spins" value={slots.plays} definition="Every spin of the reels." />
      </Group>

      <Group id={id("towers")} title="Towers" meta={meta} wide>
        <CoinCards game="Towers" dumped={towers.dumped} made={towers.made} scope={scope} />
        <Stat icon={Castle} label="Runs" value={towerTotal((entry) => entry.runs)} definition="Climbs that ended, cashed out or lost. Total, then by difficulty.">
          <Breakdown label="Runs by difficulty" rows={towerRows((entry) => entry.runs)} />
        </Stat>
        <Stat icon={Crown} label="Towers cleared" value={towerTotal((entry) => entry.cleared)} definition="Climbs that reached the top floor and cashed out. Total, then by difficulty.">
          <Breakdown label="Towers cleared by difficulty" rows={towerRows((entry) => entry.cleared)} />
        </Stat>
        <Stat icon={Layers} label="Floors cleared" value={towerTotal((entry) => entry.floors)} definition="Floors climbed safely; the floor of a trap doesn't count. Total, then by difficulty.">
          <Breakdown label="Floors cleared by difficulty" rows={towerRows((entry) => entry.floors)} />
        </Stat>
      </Group>

      <Group id={id("mines")} title="Mines" meta={meta} wide>
        <CoinCards game="Mines" dumped={mines.dumped} made={mines.made} scope={scope} />
        <Stat icon={Bomb} label="Runs" value={mines.plays} definition="Rounds that ended, cashed out or lost." />
        <Stat icon={Gem} label="Amethysts uncovered" value={mines.amethysts} definition="Safe tiles revealed; the mine that ends a round doesn't count." />
      </Group>

      <Group id={id("crash")} title="Crash" meta={meta} wide>
        <CoinCards game="Crash" dumped={crash.dumped} made={crash.made} scope={scope} />
        <Stat icon={Rocket} label="Flights" value={crash.plays} definition="Rockets that cashed out or crashed." />
        <Stat icon={TrendingUp} label="Multipliers stacked up" value={multiplier(crash.multipliers)} definition="Every flight's multiplier added together: how high each rocket got, cashed out or not. Flights to 1.5×, 4× and 3.5× stack up to 9×." />
      </Group>

      <Group id={id("plinko")} title="Plinko" meta={meta} wide>
        <CoinCards game="Plinko" dumped={plinko.dumped} made={plinko.made} scope={scope} />
        <Stat icon={Triangle} label="Balls dropped by risk" value={plinko.plays} definition="Every ball dropped. Total, then by the board's risk.">
          <Breakdown label="Balls dropped by risk" rows={PLINKO_RISKS.map((risk): [string, ReactNode] => [cap(risk), fmt(plinko.byRisk[risk])])} />
        </Stat>
        <Stat icon={Triangle} label="Balls dropped by rows" value={plinko.plays} definition="Every ball dropped. Total, then by the board's number of rows.">
          <Breakdown label="Balls dropped by rows" rows={PLINKO_ROWS.map((rows): [string, ReactNode] => [`${rows} rows`, fmt(plinko.byRows[String(rows)] ?? 0)])} />
        </Stat>
      </Group>
    </>
  );
}

/** Coins in and out across all five games, above the per-game groups. */
function Overview({ stats, scope }: { stats: GamblingStats; scope: Scope }) {
  const games = [stats.slots, stats.towers, stats.mines, stats.crash, stats.plinko];
  const dumped = games.reduce((sum, game) => sum + game.dumped, 0);
  const made = games.reduce((sum, game) => sum + game.made, 0);
  return (
    <Group id={`${scope}-all`} title="All gambling" meta="Coin Slots, Towers, Mines, Crash and Plinko" wide>
      <Stat icon={ArrowDownToLine} label="Coins dumped in" value={dumped} definition="Every coin bet across the five games." />
      <Stat icon={ArrowUpFromLine} label="Coins made" value={made} definition="Every coin the five games paid back, winning bets included." />
      <Stat icon={Coins} label="Net" value={signed(made - dumped)} definition={made - dumped >= 0 ? "Ahead: more coins came back than went in." : "Behind: the games kept more than they paid."} />
    </Group>
  );
}

export function GamblingStatsView({ stats, scope, admin }: { stats: GamblingStats; scope: Scope; admin: boolean }) {
  return (
    <>
      <Overview stats={stats} scope={scope} />
      <GameGroups stats={stats} scope={scope} />
      <p className="ui-empty flex items-start gap-2 px-4 py-3.5 text-xs leading-5 text-muted-foreground">
        <Dices aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amethyst" />
        <span>
          Counted from every round on record. Only finished rounds count: a Mines, Towers or Crash round still in play is added when it ends.
          {admin ? " Rounds an admin override decided are left out (only admins see this note)." : ""}
          {scope === "everyone" ? " Everyone shows only totals, never what any one person did." : " Only you can see these."}
        </span>
      </p>
    </>
  );
}
