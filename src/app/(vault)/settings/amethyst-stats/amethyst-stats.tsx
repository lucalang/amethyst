import { BookOpenCheck, Code2, Coins, Component, Crown, Database, Dices, FileCode2, FlaskConical, Gamepad2, Gift, GitCommitHorizontal, HardDrive, KeyRound, Languages, LibraryBig, ListChecks, ListTodo, Package, ScrollText, Sparkles, Swords, Trophy, Type, Wallet } from "lucide-react";
import { formatBytes } from "../stats-format";
import { Bar, day, fmt, Group, Stat } from "../stats-ui";

export type PlatformStats = {
  collections: number;
  entries: number;
  checklistTasks: number;
  todoTasks: number;
  storage: { bytes: number; files: number };
  coins: { total: number; arcade: number; codes: number; achievements: number };
  economy: { circulation: number; in: number; out: number; slotBet: number; slotPayout: number };
  redemptions: { total: number; repeats: number };
  cosmeticsGranted: number;
  play: { runs: number; topGames: { title: string; runs: number }[]; cases: number; tournamentEntries: number; wagers: number; quests: number };
};
type Languages = { typescript: number; javascript: number; css: number; sql: number };
type CodeCounts = { commits: number; files: number; lines: number; characters: number; migrations?: number; components?: number; tests?: number; languages?: Languages };
export type CodeStats = CodeCounts & { generatedAt: string; commit: string; largest?: { path: string; lines: number }; history?: (CodeCounts & { date: string; commit: string })[] };

const LANGUAGE_LABELS: [keyof Languages, string, string][] = [
  ["typescript", "TypeScript", "bg-amethyst"],
  ["css", "CSS", "bg-amethyst/60"],
  ["sql", "SQL", "bg-amethyst/35"],
  ["javascript", "JavaScript", "bg-foreground/40"],
];
const share = (part: number, total: number) => (total > 0 ? `${Math.round((part / total) * 100)}%` : "—");

/** Platform-wide totals (aggregates only) and a reproducible snapshot of the codebase. */
export function AmethystStatsView({ platform, code, computedAt }: { platform: PlatformStats; code: CodeStats; computedAt: string }) {
  const codeHistory = (key: "lines" | "characters" | "commits" | "migrations" | "components" | "tests") => (code.history ?? [{ date: code.generatedAt.slice(0, 10), ...code }])
    .flatMap((snapshot) => (typeof snapshot[key] === "number" ? [{ date: snapshot.date, value: snapshot[key] }] : []));
  const [topGame, ...runnersUp] = platform.play.topGames;
  const slotReturn = share(platform.economy.slotPayout, platform.economy.slotBet);
  return (
    <>
      <Group id="library" title="Across Amethyst" wide meta={<>Live totals across every account · <time dateTime={computedAt}>as of {day.format(new Date(computedAt))}</time></>}>
        <Stat historyKey="collections" icon={LibraryBig} label="Collections" value={platform.collections} definition="Collections that currently exist." />
        <Stat historyKey="entries" icon={BookOpenCheck} label="Entries" value={platform.entries} definition="Entries in all collections that currently exist." />
        <Stat historyKey="checklist_tasks" icon={ListChecks} label="Archive checklist tasks" value={platform.checklistTasks} definition="Tasks in entry checklists, open and done. Markdown task lines in notes are not included." />
        <Stat historyKey="todo_tasks" icon={ListTodo} label="To Do tasks" value={platform.todoTasks} definition="Tasks in To Do lists, open and completed. Steps are not counted." />
        <Stat
          historyKey="storage_bytes"
          unit="bytes"
          icon={HardDrive}
          label="Total storage"
          value={formatBytes(platform.storage.bytes)}
          definition={`${fmt(platform.storage.files)} uploaded images for artwork and notes. Unfinished uploads aren't counted.`}
        />
      </Group>
      <Group id="economy" title="Coins & rewards" meta="Live ledger totals" wide>
        <Stat
          icon={Coins}
          historyKey={["coins_arcade", "coins_codes", "coins_achievements"]}
          label="Coins awarded"
          value={platform.coins.total}
          definition={<>Sum of reward ledger entries: {fmt(platform.coins.arcade)} from Arcade runs, {fmt(platform.coins.codes)} from Vault codes, {fmt(platform.coins.achievements)} from achievements. Excludes Slots payouts, purchases and balances.</>}
        />
        <Stat
          icon={KeyRound}
          historyKey="redemptions"
          label="Successful code redemptions"
          value={platform.redemptions.total}
          definition={<>Every successful Vault redemption. {platform.redemptions.repeats ? <>{fmt(platform.redemptions.repeats)} of them are repeat uses a code allowed for the same account.</> : "None are repeats of the same code by the same account."}</>}
        />
        <Stat
          historyKey="coins_circulation"
          icon={Wallet}
          label="Coins in circulation"
          value={platform.economy.circulation}
          definition={<>Coins sitting in wallets right now. {fmt(platform.economy.in)} have come in through every source, including Slots payouts, and {fmt(platform.economy.out)} have been spent or bet.</>}
        />
        <Stat
          historyKey={["slot_payout"]}
          totalKey="slot_bet" percent
          icon={Dices}
          label="Slots return"
          value={slotReturn}
          definition={platform.economy.slotBet ? <>{fmt(platform.economy.slotPayout)} coins paid out for {fmt(platform.economy.slotBet)} bet. Under 100% means the machines keep more than they pay.</> : "Nobody has spun the Slots yet."}
        >
          {platform.economy.slotBet ? <Bar label={`${slotReturn} returned`} parts={[{ value: Math.min(platform.economy.slotPayout, platform.economy.slotBet), className: "bg-amethyst" }, { value: Math.max(platform.economy.slotBet - platform.economy.slotPayout, 0), className: "bg-transparent" }]} /> : null}
        </Stat>
        <Stat historyKey="cosmetics_granted" icon={Gift} label="Cosmetics granted" value={platform.cosmeticsGranted} definition="All unique account–cosmetic ownerships, including shop purchases and grants from codes or achievements." />
      </Group>
      <Group id="play" title="Arcade & play" meta="Live totals" wide>
        <Stat historyKey="arcade_runs" icon={Gamepad2} label="Arcade rounds played" value={platform.play.runs} definition="Finished rounds of every Arcade game. Sudoku completions are included." />
        <Stat
          historyKey="top_game_runs"
          icon={Crown}
          label="Most played game"
          value={topGame?.title ?? "—"}
          definition={topGame ? <>{fmt(topGame.runs)} finished rounds.{runnersUp.length ? <> Next: {runnersUp.map((game) => `${game.title} (${fmt(game.runs)})`).join(", ")}.</> : null} The history follows whichever game led on each day.</> : "No finished rounds yet."}
        />
        <Stat historyKey="cases_opened" icon={Package} label="Cases opened" value={platform.play.cases} definition="Every case opened, counting each case in a multi-open." />
        <Stat historyKey="tournament_entries" icon={Trophy} label="Tournament entries" value={platform.play.tournamentEntries} definition="Times anyone joined a Daily Tournament." />
        <Stat historyKey="wagers_played" icon={Swords} label="Wagers played" value={platform.play.wagers} definition="Accepted wagers that have finished, whatever the result." />
        <Stat historyKey="quests_claimed" icon={ScrollText} label="Season quests completed" value={platform.play.quests} definition="Season Pass quests finished and claimed." />
      </Group>
      <Group
        id="code"
        title="The codebase"
        wide
        meta={<>Snapshot of commit <code className="font-mono">{code.commit}</code> · last updated <time dateTime={code.generatedAt}>{day.format(new Date(code.generatedAt))}</time></>}
      >
        <Stat historyKey="lines" history={codeHistory("lines")} icon={Code2} label="Lines of code" value={code.lines} definition={<>Lines in {fmt(code.files)} tracked source files (TypeScript, CSS, SQL, scripts). Excludes dependencies, lockfiles, generated files and data.</>} />
        <Stat historyKey="characters" history={codeHistory("characters")} icon={Type} label="Characters of source code" value={code.characters} definition="Characters in the same files at the snapshot. Not the number of characters contributors typed, which Git does not record." />
        <Stat historyKey="commits" history={codeHistory("commits")} icon={GitCommitHorizontal} label="Commits" value={code.commits} definition="Commits in the history leading up to the snapshot commit." />
        {code.languages ? (
          <Stat
            icon={Languages}
            label="Lines by language"
            value={`${share(code.languages.typescript, code.lines)} TypeScript`}
            definition={LANGUAGE_LABELS.map(([key, label]) => `${label} ${fmt(code.languages![key])} (${share(code.languages![key], code.lines)})`).join(" · ")}
          >
            <Bar label={LANGUAGE_LABELS.map(([key, label]) => `${label} ${share(code.languages![key], code.lines)}`).join(", ")} parts={LANGUAGE_LABELS.map(([key, , className]) => ({ value: code.languages![key], className }))} />
          </Stat>
        ) : null}
        {code.largest ? (
          <Stat
            icon={FileCode2}
            label="Largest file"
            value={code.largest.path.split("/").pop() ?? code.largest.path}
            definition={<><code className="font-mono break-all">{code.largest.path}</code> · {fmt(code.largest.lines)} lines, the most of any counted source file.</>}
          />
        ) : null}
        {code.migrations !== undefined ? <Stat historyKey="migrations" history={codeHistory("migrations")} icon={Database} label="Database migrations" value={code.migrations} definition="SQL migrations in supabase/migrations, each one a step in how the database grew." /> : null}
        {code.components !== undefined ? <Stat historyKey="components" history={codeHistory("components")} icon={Component} label="Components" value={code.components} definition="React files (.tsx) in src: pages, layouts and components. Tests aren't counted." /> : null}
        {code.tests !== undefined ? <Stat historyKey="tests" history={codeHistory("tests")} icon={FlaskConical} label="Test files" value={code.tests} definition="Unit, integration, end-to-end and database test files (*.test.* and *.spec.*)." /> : null}
      </Group>
      <p className="ui-empty flex items-start gap-2 px-4 py-3.5 text-xs leading-5 text-muted-foreground">
        <Sparkles aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amethyst" />
        Only totals are shown: never accounts, emails, codes or what any one person did. Data removed with a deleted account is no longer counted.
      </p>
    </>
  );
}
