import { Award, BookOpenCheck, CalendarCheck, CalendarDays, Coins, Command, Dices, Flame, FolderOpen, Gamepad2, Gem, HardDrive, LibraryBig, ListChecks, ListTodo, ListTree, Package, ScrollText, Swords, Target, Timer, TrendingUp, Trophy } from "lucide-react";
import { formatBytes, formatDuration } from "../stats-format";
import { Bar, day, fmt, Group, Stat } from "../stats-ui";

export type MyStats = {
  memberSince: string | null;
  library: { collections: number; entries: number; added30d: number; completed: number; inProgress: number; pinned: number; progressDone: number; progressTotal: number };
  workspace: { notes: number; checklists: number; quickNotes: number; items: number; itemsDone: number; starredOpen: number };
  todo: { total: number; completed: number; completed7d: number; importantOpen: number; steps: number; stepsDone: number };
  tools: { storageBytes: number; storageFiles: number; paletteUses: number; paletteUses7d: number };
  arcade: { balance: number; coinsIn: number; coinsOut: number; runs: number; seconds: number; favoriteGame: string | null; records: number; slotSpins: number; slotBest: number; slotBet: number; slotPayout: number; slotNet: number };
  rewards: { achievements: number; achievementsTotal: number; cosmetics: number; codes: number };
  play: {
    arcadeDays: number;
    streakBest: number;
    streakActive: number;
    streakRestores: number;
    casesOpened: number;
    tournaments: number;
    podiums: number;
    wagers: number;
    wagersWon: number;
    quests: number;
  };
};

const percent = (done: number, total: number) => (total > 0 ? `${Math.round((done / total) * 100)}%` : "—");
const plural = (count: number, one: string, many = `${one}s`) => `${fmt(count)} ${count === 1 ? one : many}`;
const signed = (value: number) => (value > 0 ? `+${fmt(value)}` : value < 0 ? `−${fmt(-value)}` : "0");
const FILL = "bg-[var(--ca,var(--amethyst))]";
const SOFT = "bg-[var(--ca,var(--amethyst))] opacity-45";
const REST = "bg-transparent";

/** The signed-in account's own totals, computed from what is saved now. */
export function MyStatsView({ stats }: { stats: MyStats }) {
  const { library, workspace, todo, tools, arcade, rewards, play } = stats;
  const notStarted = library.entries - library.completed - library.inProgress;
  return (
    <>
      <Group id="archive" title="Your archive" meta={stats.memberSince ? `Member since ${day.format(new Date(stats.memberSince))}` : undefined}>
        <Stat
          icon={BookOpenCheck}
          historyKey="entries"
          label="Entries"
          value={library.entries}
          definition={<>{fmt(library.completed)} completed · {fmt(library.inProgress)} in progress · {fmt(notStarted)} not started. {plural(library.added30d, "entry", "entries")} added in the last 30 days.</>}
        >
          <Bar
            label={`${library.completed} completed, ${library.inProgress} in progress, ${notStarted} not started`}
            parts={[{ value: library.completed, className: FILL }, { value: library.inProgress, className: SOFT }, { value: notStarted, className: REST }]}
          />
        </Stat>
        <Stat
          icon={Target}
          historyKey="progress_done" totalKey="progress_total" percent
          label="Overall progress"
          value={percent(library.progressDone, library.progressTotal)}
          definition={library.progressTotal ? `${fmt(library.progressDone)} of ${fmt(library.progressTotal)} items that count toward entry progress are done.` : "Nothing counts toward entry progress yet."}
        >
          <Bar label={`${library.progressDone} of ${library.progressTotal} done`} parts={[{ value: library.progressDone, className: FILL }, { value: library.progressTotal - library.progressDone, className: REST }]} />
        </Stat>
        <Stat historyKey="collections" icon={LibraryBig} label="Collections" value={library.collections} definition={`${plural(library.pinned, "entry", "entries")} pinned to Home.`} />
        <Stat
          icon={FolderOpen}
          historyKey={["notes", "checklists", "quick_notes"]}
          label="Notes & checklists"
          value={workspace.notes + workspace.checklists + workspace.quickNotes}
          definition={`${plural(workspace.notes, "note")} and ${plural(workspace.checklists, "checklist")} in entry workspaces, plus ${plural(workspace.quickNotes, "quick note")}. Folders aren't counted.`}
        />
      </Group>

      <Group id="tasks" title="Tasks" wide>
        <Stat
          icon={ListChecks}
          historyKey="checklist_done" totalKey="checklist_items"
          label="Checklist tasks done"
          value={workspace.items ? `${fmt(workspace.itemsDone)}/${fmt(workspace.items)}` : 0}
          definition={`Tasks in your entry checklists, whether or not they count toward progress. ${plural(workspace.starredOpen, "starred task")} still open.`}
        >
          <Bar label={`${workspace.itemsDone} of ${workspace.items} done`} parts={[{ value: workspace.itemsDone, className: FILL }, { value: workspace.items - workspace.itemsDone, className: REST }]} />
        </Stat>
        <Stat
          icon={ListTodo}
          historyKey="todo_completed" totalKey="todo_total"
          label="To Do tasks completed"
          value={todo.total ? `${fmt(todo.completed)}/${fmt(todo.total)}` : 0}
          definition={`${plural(todo.completed7d, "task")} completed in the last 7 days · ${fmt(todo.importantOpen)} important and still open. Deleted tasks aren't counted.`}
        >
          <Bar label={`${todo.completed} of ${todo.total} completed`} parts={[{ value: todo.completed, className: FILL }, { value: todo.total - todo.completed, className: REST }]} />
        </Stat>
        <Stat
          icon={ListTree}
          historyKey="steps_done" totalKey="steps_total"
          label="To Do steps done"
          value={todo.steps ? `${fmt(todo.stepsDone)}/${fmt(todo.steps)}` : 0}
          definition={todo.steps ? `Steps inside your To Do tasks · ${percent(todo.stepsDone, todo.steps)} ticked off. Deleted tasks take their steps with them.` : "Break a To Do task into steps and they appear here."}
        >
          <Bar label={`${todo.stepsDone} of ${todo.steps} done`} parts={[{ value: todo.stepsDone, className: FILL }, { value: todo.steps - todo.stepsDone, className: REST }]} />
        </Stat>
      </Group>

      <Group id="tools" title="Storage & shortcuts">
        <Stat
          historyKey="storage_bytes"
          unit="bytes"
          icon={HardDrive}
          label="Storage used"
          value={formatBytes(tools.storageBytes)}
          definition={`${plural(tools.storageFiles, "image")} you uploaded for artwork and notes. Uploaded images stay stored after you remove them from an entry or note.`}
        />
        <Stat
          historyKey="palette_uses"
          icon={Command}
          label="Command palette uses"
          value={tools.paletteUses}
          definition={`Results and commands you opened from the command palette · ${fmt(tools.paletteUses7d)} in the last 7 days. Counted since this stat was added.`}
        />
      </Group>

      <Group id="arcade" title="Arcade & rewards" wide>
        <Stat historyKey="coins_balance" icon={Coins} label="Coin balance" value={arcade.balance} definition={`${fmt(arcade.coinsIn)} coins received and ${fmt(arcade.coinsOut)} spent in total, including Slots.`} />
        <Stat
          icon={Gamepad2}
          historyKey="runs"
          label="Arcade games played"
          value={arcade.runs}
          definition={<>{arcade.favoriteGame ? <>Most played: {arcade.favoriteGame}. </> : null}{plural(arcade.records, "personal record")} across games and modes. Sudoku completions are included.</>}
        />
        <Stat
          historyKey="arcade_seconds"
          unit="duration"
          icon={Timer}
          label="Time played"
          value={formatDuration(arcade.seconds)}
          definition="Across every finished Arcade round. Sudoku counts its in-game timer; other rounds count from start to finish, at most 6 hours each."
        />
        <Stat historyKey="slot_spins" icon={Dices} label="Slot spins" value={arcade.slotSpins} definition={arcade.slotBest ? `Biggest single payout: ${plural(arcade.slotBest, "coin")}.` : "No winning spin yet."} />
        <Stat
          historyKey="slot_net"
          icon={TrendingUp}
          label="Slots result"
          value={signed(arcade.slotNet)}
          definition={arcade.slotSpins ? `${plural(arcade.slotBet, "coin")} bet and ${fmt(arcade.slotPayout)} paid back · ${percent(arcade.slotPayout, arcade.slotBet)} returned.` : "Coins won minus coins bet on Slots."}
        />
        <Stat historyKey="achievements" icon={Award} label="Achievements earned" value={`${fmt(rewards.achievements)}/${fmt(rewards.achievementsTotal)}`} definition="Earned achievements out of all achievements, including hidden ones." />
        <Stat historyKey="cosmetics" icon={Gem} label="Cosmetics owned" value={rewards.cosmetics} definition={`Frames, decorations, badges, titles and game looks you own. ${plural(rewards.codes, "Vault code")} redeemed.`} />
        <Stat historyKey="cases_opened" icon={Package} label="Cases opened" value={play.casesOpened} definition="Every case you opened, counting each case in a multi-open." />
      </Group>

      <Group id="streaks" title="Streaks & competition" wide>
        <Stat
          historyKey="streak_best"
          icon={Flame}
          label="Best streak"
          value={plural(play.streakBest, "day")}
          definition={`Your longest run of days in a row in a single game. ${plural(play.streakActive, "streak")} still alive today${play.streakRestores ? ` · ${fmt(play.streakRestores)} restored` : ""}.`}
        />
        <Stat historyKey="arcade_days" icon={CalendarDays} label="Days in the Arcade" value={play.arcadeDays} definition="Days (UTC) on which you started at least one round of any game. Restored days are not counted." />
        <Stat
          historyKey="tournaments_joined"
          icon={Trophy}
          label="Tournaments joined"
          value={play.tournaments}
          definition={play.podiums ? `${plural(play.podiums, "podium finish", "podium finishes")} (top 3).` : "No podium finish yet."}
        />
        <Stat
          historyKey={["wagers_played"]}
          icon={Swords}
          label="Wagers played"
          value={play.wagers}
          definition={play.wagers ? `${fmt(play.wagersWon)} won · ${percent(play.wagersWon, play.wagers)} win rate. Only finished wagers count.` : "Finished wagers against other players appear here."}
        >
          {play.wagers ? <Bar label={`${play.wagersWon} of ${play.wagers} won`} parts={[{ value: play.wagersWon, className: FILL }, { value: play.wagers - play.wagersWon, className: REST }]} /> : null}
        </Stat>
        <Stat historyKey="quests_claimed" icon={ScrollText} label="Season quests completed" value={play.quests} definition="Season Pass quests you finished and claimed, across all seasons." />
      </Group>

      <p className="ui-empty flex items-start gap-2 px-4 py-3.5 text-xs leading-5 text-muted-foreground">
        <CalendarCheck aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amethyst" />
        Only you can see these numbers. They&rsquo;re counted from what&rsquo;s saved right now, so deleting something removes it from your stats.
      </p>
    </>
  );
}
