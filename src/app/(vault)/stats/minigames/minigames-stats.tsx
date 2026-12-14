import { Apple, Crown, Dices, Gamepad2, Info, Merge, Milestone, Play, Sigma, Swords, Trophy, Wand2, Zap } from "lucide-react";
import type { MinigameStats, MinigameStatKey, MinigameTracking } from "@/lib/minigame-stats";
import { share } from "../stats-format";
import { StatsHistoryProvider, type StatsSnapshot } from "../stats-history";
import { Bar, day, fmt, Group, Stat } from "../stats-ui";

export type PlatformMinigameStats = {
  runs: number;
  topGames: { title: string; runs: number }[];
  slotBet: number;
  slotPayout: number;
  tournamentEntries: number;
  wagers: number;
  /** Admins only: overrides that took effect, the rigged plays they covered, and their running totals by day. */
  overrides: { activated: number; plays: number; history: StatsSnapshot[] } | null;
};

type Scope = "mine" | "everyone";

/** How a stat is counted: from this date, or including the finished rounds already on record. */
function counting(key: MinigameStatKey, tracking: MinigameTracking, detail: string) {
  const since = tracking[key];
  return (
    <>
      {detail} {since ? <>Counted from <time dateTime={since}>{day.format(new Date(since))}</time>, when this stat was added.</> : "Includes the finished rounds already on record."}
    </>
  );
}

/** The three games' totals for one scope. */
function GameTotals({ totals, tracking, scope }: { totals: MinigameStats; tracking: MinigameTracking; scope: Scope }) {
  const meta = scope === "mine" ? "Your lifetime totals" : "Totals across every account";
  return (
    <>
      <Group id={`${scope}-2048`} title="2048" meta={meta} wide>
        <Stat historyKey="2048_merges" icon={Merge} label="Merges" value={totals["2048_merges"]} definition={counting("2048_merges", tracking, "Every time two equal tiles combined, in every board size and the Daily.")} />
        <Stat historyKey="2048_score" icon={Sigma} label="Score earned" value={totals["2048_score"]} definition={counting("2048_score", tracking, "All the points merges added, across every game.")} />
        <Stat historyKey="2048_games" icon={Gamepad2} label="Games played" value={totals["2048_games"]} definition={counting("2048_games", tracking, "A game counts from its first move, and once, however many times it is left and come back to.")} />
      </Group>
      <Group id={`${scope}-flutter`} title="Flutter" meta={meta} wide>
        <Stat historyKey="flutter_pillars" icon={Milestone} label="Pillars passed" value={totals.flutter_pillars} definition={counting("flutter_pillars", tracking, "Every pillar flown through, in Classic and the Daily.")} />
        <Stat historyKey="flutter_games" icon={Gamepad2} label="Games played" value={totals.flutter_games} definition={counting("flutter_games", tracking, "Every flight, from the first flap to the crash.")} />
        <Stat historyKey="flutter_powerups" icon={Zap} label="Power-ups collected" value={totals.flutter_powerups} definition={counting("flutter_powerups", tracking, "Shield, Slow and Tiny pickups flown into.")} />
      </Group>
      <Group id={`${scope}-snake`} title="Snake" meta={meta} wide>
        <Stat historyKey="snake_fruit" icon={Apple} label="Fruit collected" value={totals.snake_fruit} definition={counting("snake_fruit", tracking, "Fruit eaten in every mode and setup. A rival's fruit never counts.")} />
        <Stat historyKey="snake_runs" icon={Play} label="Runs played" value={totals.snake_runs} definition={counting("snake_runs", tracking, "Every snake steered, until it crashed, finished or was restarted.")} />
      </Group>
    </>
  );
}

const RULES = (
  <p className="ui-empty flex items-start gap-2 px-4 py-3.5 text-xs leading-5 text-muted-foreground">
    <Info aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amethyst" />
    <span>
      Wagers and Tournaments count like any other round. A round that is left or restarted counts up to that point; a round that never reported
      (for example, the tab was closed) or that the server rejected counts nothing.
    </span>
  </p>
);

/** Your lifetime totals for 2048, Flutter and Snake. */
export function YourMinigameStats({ totals, tracking }: { totals: MinigameStats; tracking: MinigameTracking }) {
  return (
    <>
      <GameTotals totals={totals} tracking={tracking} scope="mine" />
      {RULES}
    </>
  );
}

/** The same totals across every account, then the other minigame totals across Amethyst. Aggregates only. */
export function EveryoneMinigameStats({ totals, tracking, platform, computedAt }: { totals: MinigameStats; tracking: MinigameTracking; platform: PlatformMinigameStats; computedAt: string }) {
  const [topGame, ...runnersUp] = platform.topGames;
  const slotReturn = share(platform.slotPayout, platform.slotBet);
  return (
    <>
      <GameTotals totals={totals} tracking={tracking} scope="everyone" />
      <Group id="across" title="Across the Arcade" wide meta={<>Live totals across every account · <time dateTime={computedAt}>as of {day.format(new Date(computedAt))}</time></>}>
        <Stat historyKey="arcade_runs" icon={Gamepad2} label="Arcade rounds played" value={platform.runs} definition="Finished rounds of every Arcade game. Sudoku completions are included." />
        <Stat
          historyKey="top_game_runs"
          icon={Crown}
          label="Most played game"
          value={topGame?.title ?? "—"}
          definition={topGame ? <>{fmt(topGame.runs)} finished rounds.{runnersUp.length ? <> Next: {runnersUp.map((game) => `${game.title} (${fmt(game.runs)})`).join(", ")}.</> : null} The history follows whichever game led on each day.</> : "No finished rounds yet."}
        />
        <Stat
          historyKey={["slot_payout"]}
          totalKey="slot_bet" percent
          icon={Dices}
          label="Slots return"
          value={slotReturn}
          definition={platform.slotBet ? <>{fmt(platform.slotPayout)} coins paid out for {fmt(platform.slotBet)} bet. Under 100% means the machines keep more than they pay.</> : "Nobody has spun the Slots yet."}
        >
          {platform.slotBet ? <Bar label={`${slotReturn} returned`} parts={[{ value: Math.min(platform.slotPayout, platform.slotBet), className: "bg-amethyst" }, { value: Math.max(platform.slotBet - platform.slotPayout, 0), className: "bg-transparent" }]} /> : null}
        </Stat>
        <Stat historyKey="tournament_entries" icon={Trophy} label="Tournament entries" value={platform.tournamentEntries} definition="Times anyone joined a Daily Tournament." />
        <Stat historyKey="wagers_played" icon={Swords} label="Wagers played" value={platform.wagers} definition="Accepted wagers that have finished, whatever the result." />
        {platform.overrides ? (
          // Its own history: override counts never go into the shared snapshots every account can read.
          <StatsHistoryProvider history={[]} reconstructed={platform.overrides.history}>
          <Stat
            historyKey="overrides_activated"
            icon={Wand2}
            label="Overrides activated"
            value={platform.overrides.activated}
            definition={<>Admin overrides that took effect at least once, across every gambling game and player, covering {fmt(platform.overrides.plays)} rigged {platform.overrides.plays === 1 ? "play" : "plays"}. Queued, cancelled and expired ones aren&rsquo;t counted. Only admins see this.</>}
          />
          </StatsHistoryProvider>
        ) : null}
      </Group>
      {RULES}
      <p className="ui-empty mt-3 flex items-start gap-2 px-4 py-3.5 text-xs leading-5 text-muted-foreground">
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amethyst" />
        Everyone shows only totals: never accounts, emails or what any one person did. Data removed with a deleted account is no longer counted.
      </p>
    </>
  );
}
