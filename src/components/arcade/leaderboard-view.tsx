"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { AlertTriangle, Coins, Crown, Loader2, Play, RotateCcw, Trophy } from "lucide-react";
import { ARCADE_CABINETS } from "@/components/arcade/previews";
import { useSettings } from "@/components/layout/settings-context";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-client";
import { ARCADE_GAMES, formatDuration, type ArcadeGameId } from "@/lib/arcade";
import { GAMBLING_LEADERBOARDS, GAMBLING_LEADERBOARD_IDS, LEADERBOARD_GAMES, LEADERBOARD_GAME_IDS, isGamblingLeaderboard, type AnyLeaderboardGame, boardLabel, boardMetric, dailyBoards, isLevelsBoard, leaderboardHref, parseSnakeBoard, snakeBoardLabel, snakeBoardOf, type Leaderboard, type LeaderboardGameId, type LeaderboardRow, type SnakeBoardParts } from "@/lib/leaderboards";
import type { GamblingGame, GamblingLeaderboard, GamblingLeader } from "@/lib/gambling-stats";
import { FRUIT_COUNT, SNAKE_MODES, SNAKE_MODE_IDS, SNAKE_SIZES, SNAKE_SIZE_IDS, SNAKE_SPEEDS, SNAKE_SPEED_IDS, snakeVariant, isSnakeLeaderboardVariant, type SnakeSize, type SnakeSpeed } from "@/lib/snake";

type Load = { key: string } & ({ status: "ready"; data: Leaderboard } | { status: "error"; unavailable: boolean });

const titleOf = (game: ArcadeGameId) => ARCADE_GAMES.find((entry) => entry.id === game)?.title ?? game;
const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

function Score({ row, fast, levels, unit }: { row: LeaderboardRow; fast: boolean; levels: boolean; unit?: { one: string; many: string } }) {
  const number = row.score.toLocaleString("en");
  return <span className="lb-score">{fast ? formatDuration(row.score) : levels ? `Level ${number}` : unit ? `${number} ${row.score === 1 ? unit.one : unit.many}` : number}</span>;
}

function Row({ row, fast, levels, unit, index = 0 }: { row: LeaderboardRow; fast: boolean; levels: boolean; unit?: { one: string; many: string }; index?: number }) {
  return (
    <li className="lb-row enter enter-soft" style={{ "--enter-index": index } as CSSProperties} data-you={row.you ? "" : undefined} data-podium={row.rank <= 3 ? row.rank : undefined}>
      <span className="lb-rank" aria-label={`Rank ${row.rank}`}>
        {row.rank === 1 ? <Crown aria-hidden className="size-3.5" /> : null}
        {row.rank}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium">{row.name}</span>
          {row.you ? <span className="ui-pill lb-you" data-tone>You</span> : null}
        </span>
        <span className="block text-xs text-muted-foreground">
          {dateFormat.format(new Date(row.achievedAt))}
          {row.hints ? ` · ${row.hints} hint${row.hints === 1 ? "" : "s"}` : ""}
        </span>
      </span>
      <Score row={row} fast={fast} levels={levels} unit={unit} />
    </li>
  );
}

const hueOf = (game: AnyLeaderboardGame) => (isGamblingLeaderboard(game) ? GAMBLING_LEADERBOARDS[game].hue : ARCADE_CABINETS[game].hue);

/** Every game's leaderboard behind one picker: the Arcade games first, then the gambling games. */
export function LeaderboardView({ game: initialGame, board: initialBoard }: { game: AnyLeaderboardGame; board: string }) {
  const [game, setGame] = useState(initialGame);
  const hue = hueOf(game);
  return (
    <div className="flex flex-col gap-4" style={{ "--cab": hue, "--tone": hue } as CSSProperties}>
      <nav aria-label="Games" className="lb-games enter" style={{ "--enter-index": 1 } as CSSProperties}>
        {LEADERBOARD_GAME_IDS.map((id) => (
          <button key={id} type="button" className="lb-game" aria-current={id === game ? "page" : undefined} style={{ "--tone": ARCADE_CABINETS[id].hue } as CSSProperties} onClick={() => setGame(id)}>
            <span aria-hidden className="ui-dot" />
            {titleOf(id)}
          </button>
        ))}
        <span className="lb-games-label" aria-hidden>
          <Coins className="size-3.5" />
          Gambling
        </span>
        {GAMBLING_LEADERBOARD_IDS.map((id) => (
          <button key={id} type="button" className="lb-game" aria-current={id === game ? "page" : undefined} aria-label={`${GAMBLING_LEADERBOARDS[id].title} (gambling)`} style={{ "--tone": GAMBLING_LEADERBOARDS[id].hue } as CSSProperties} onClick={() => setGame(id)}>
            <span aria-hidden className="ui-dot" />
            {GAMBLING_LEADERBOARDS[id].title}
          </button>
        ))}
      </nav>
      {isGamblingLeaderboard(game) ? <GamblingBoardView key={game} game={game} /> : <ArcadeBoardView key={game} game={game} board={game === initialGame ? initialBoard : undefined} />}
    </div>
  );
}

/** One Arcade game's boards. Snake boards offer the player's current setup first. */
function ArcadeBoardView({ game, board: initialBoard }: { game: LeaderboardGameId; board?: string }) {
  const snakeSetup = useSettings().arcadeSnake;
  const snakeBoard = snakeSetup.mode === "blender" ? "" : snakeVariant(snakeSetup);
  const [board, setBoard] = useState(initialBoard ?? (game === "snake" ? snakeBoard : LEADERBOARD_GAMES[game].boards[0].id));
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const [snakeBoards, setSnakeBoards] = useState<{ board: string; players: number }[]>([]);
  const key = `${game}|${board}|${attempt}`;
  const config = LEADERBOARD_GAMES[game];
  const fast = config.order === "fast";
  const daily = board.startsWith("daily-");
  const levels = isLevelsBoard(game, board);
  const days = config.daily ? dailyBoards() : [];
  const snakeParts = config.setups && !daily ? parseSnakeBoard(board) : null;
  const pickSnake = (change: Partial<SnakeBoardParts>) => snakeParts && setBoard(snakeBoardOf({ ...snakeParts, ...change }));

  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ game, board });
    window.history.replaceState(window.history.state, "", leaderboardHref(game, board));
    apiFetch<Leaderboard>(`/api/arcade/leaderboards?${params}`)
      .then((data) => {
        if (!live) return;
        setLoad({ key, status: "ready", data });
        if (data.boards) setSnakeBoards(data.boards.filter(entry => isSnakeLeaderboardVariant(entry.board)));
      })
      .catch((error: unknown) => live && setLoad({ key, status: "error", unavailable: error instanceof ApiError && error.status === 503 }));
    return () => {
      live = false;
    };
  }, [game, board, key]);

  const current = load?.key === key ? load : null;
  const data = current?.status === "ready" ? current.data : null;
  const youOutside = data?.you && !data.top.some((row) => row.you) ? data.you : null;
  const href = ARCADE_GAMES.find((entry) => entry.id === game)?.href ?? "/arcade";

  return (
    <>
      {snakeParts ? (
        <div className="ui-panel enter flex flex-wrap items-end gap-x-3 gap-y-2 p-3 text-sm text-muted-foreground" style={{ "--enter-index": 2 } as CSSProperties}>
          <label className="flex flex-col gap-1">
            Mode
            <select className="lb-select" value={snakeParts.key} onChange={(event) => pickSnake({ key: event.target.value })}>
              {SNAKE_MODE_IDS.filter((mode) => mode !== "blender").map((mode) => (
                <option key={mode} value={mode}>
                  {SNAKE_MODES[mode].label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Size
            <select className="lb-select" value={snakeParts.size} onChange={(event) => pickSnake({ size: event.target.value as SnakeSize })}>
              {SNAKE_SIZE_IDS.map((size) => (
                <option key={size} value={size}>
                  {SNAKE_SIZES[size].label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Fruit
            <select className="lb-select" value={snakeParts.count} onChange={(event) => pickSnake({ count: Number(event.target.value) })}>
              {Array.from({ length: FRUIT_COUNT.max - FRUIT_COUNT.min + 1 }, (_, index) => FRUIT_COUNT.min + index).map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Speed
            <select className="lb-select" value={snakeParts.speed} onChange={(event) => pickSnake({ speed: event.target.value as SnakeSpeed })}>
              {SNAKE_SPEED_IDS.map((speed) => (
                <option key={speed} value={speed}>
                  {SNAKE_SPEEDS[speed].label}
                </option>
              ))}
            </select>
          </label>
          {board !== snakeBoard ? (
            <Button size="sm" variant="outline" className="h-9 rounded-xl" onClick={() => setBoard(snakeBoard)}>
              Your setup
            </Button>
          ) : null}
          <button type="button" className="lb-board-pick" aria-pressed={false} onClick={() => setBoard(days[0].id)}>
            Daily
          </button>
          {snakeBoards.length > 0 ? (
            <label className="flex flex-col gap-1">
              Ranked setups
              <select className="lb-select max-w-full" value={snakeBoards.some((entry) => entry.board === board) ? board : "\u0000"} onChange={(event) => setBoard(event.target.value)}>
                <option value={"\u0000"} disabled>
                  {snakeBoards.length} with players
                </option>
                {snakeBoards.map((entry) => (
                  <option key={entry.board || "main"} value={entry.board}>
                    {snakeBoardLabel(entry.board)} · {entry.players}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      ) : (
        <div className="enter flex flex-wrap items-center gap-x-4 gap-y-2" style={{ "--enter-index": 2 } as CSSProperties}>
          <div role="group" aria-label="Board" className="lb-boards">
            {(config.setups ? [{ id: snakeBoard, label: "Your setup" }] : config.boards).map((option) => (
              <button key={option.id || "main"} type="button" className="lb-board-pick" aria-pressed={board === option.id} onClick={() => setBoard(option.id)}>
                {option.label}
              </button>
            ))}
            {config.daily ? (
              <button type="button" className="lb-board-pick" aria-pressed={daily} onClick={() => setBoard(days[0].id)}>
                Daily
              </button>
            ) : null}
          </div>
          {daily ? (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Day
              <select className="lb-select" value={board} onChange={(event) => setBoard(event.target.value)}>
                {days.map((day) => (
                  <option key={day.id} value={day.id}>
                    {day.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      )}

      <section className="lb-panel enter" style={{ "--enter-index": 3 } as CSSProperties} aria-labelledby="lb-title" aria-busy={current === null}>
        <header className="lb-marquee">
          <span className="flex min-w-0 items-center gap-3">
            <span aria-hidden className="ui-icon">
              <Trophy className="size-4" />
            </span>
            <h2 id="lb-title" className="lb-title">
              {titleOf(game)}
              <span className="sr-only"> leaderboard,</span> <span className="lb-variant">{boardLabel(game, board)}</span>
            </h2>
          </span>
          <span className="ui-pill lb-meta tabular-nums">{data ? `${data.players.toLocaleString("en")} player${data.players === 1 ? "" : "s"}` : boardMetric(game, board)}</span>
        </header>

        {current === null ? (
          <p className="lb-state" role="status">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Loading rankings…
          </p>
        ) : current.status === "error" ? (
          <div className="lb-state" role="alert">
            <AlertTriangle aria-hidden className="size-4 text-rose" />
            {current.unavailable ? "Leaderboards are unavailable right now. Your records are safe." : "The rankings couldn’t be loaded."}
            <Button size="sm" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
              <RotateCcw aria-hidden />
              Try again
            </Button>
          </div>
        ) : data && data.top.length === 0 ? (
          <div className="lb-state ui-empty">
            <span aria-hidden className="ui-icon">
              <Trophy className="size-4" />
            </span>
            {config.unit ? "Nobody has a win here yet." : "No ranked runs on this board yet."}
            <Button asChild size="sm">
              <Link href={href}>
                <Play aria-hidden />
                {levels ? "Climb the first levels" : config.unit ? "Win the first match" : "Set the first score"}
              </Link>
            </Button>
          </div>
        ) : data ? (
          <>
            <ol className="lb-list" aria-label={`Top ${data.top.length}`}>
              {data.top.map((row, index) => (
                <Row key={`${row.rank}-${index}`} row={row} fast={fast} levels={levels} unit={config.unit} index={index} />
              ))}
            </ol>
            <footer className="lb-footer">
              {youOutside ? (
                <ol className="lb-list" aria-label="Your placement">
                  <Row row={youOutside} fast={fast} levels={levels} unit={config.unit} />
                </ol>
              ) : data.you ? null : (
                <p className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-muted-foreground">
                  {config.unit ? "You don’t have a win yet." : "You don’t have a ranked run on this board yet."}
                  <Button asChild size="sm" variant="outline">
                    <Link href={href}>
                      <Play aria-hidden />
                      Play {titleOf(game)}
                    </Link>
                  </Button>
                </p>
              )}
            </footer>
          </>
        ) : null}
      </section>

      <p className="px-1 text-xs text-pretty text-muted-foreground">
        {fast
          ? "Fastest solve first; fewer hints break a tie, then the earlier solve."
          : levels
            ? "Highest level first. Players on the same level share a rank, listed in a fixed order."
            : "Highest score first; on a tie, whoever reached it first ranks higher."}{" "}
        Only runs the server timed and checked are ranked, one best per player. Players appear under their display name, or an anonymous arcade name if they haven’t set one.
      </p>
    </>
  );
}

// --- Gambling boards ---------------------------------------------------------------------------------------

const signedCoins = (value: number) => (value > 0 ? `+${value.toLocaleString("en")}` : value < 0 ? `−${(-value).toLocaleString("en")}` : "0");

function GamblingRow({ row, index = 0 }: { row: GamblingLeader; index?: number }) {
  return (
    <li className="lb-row enter enter-soft" style={{ "--enter-index": index } as CSSProperties} data-you={row.you ? "" : undefined} data-podium={row.rank <= 3 ? row.rank : undefined}>
      <span className="lb-rank" aria-label={`Rank ${row.rank}`}>
        {row.rank === 1 ? <Crown aria-hidden className="size-3.5" /> : null}
        {row.rank}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium">{row.name}</span>
          {row.you ? <span className="ui-pill lb-you" data-tone>You</span> : null}
        </span>
        <span className="block text-xs text-muted-foreground">
          {row.plays.toLocaleString("en")} {row.plays === 1 ? "play" : "plays"} · {row.made.toLocaleString("en")} paid out
        </span>
      </span>
      <span className={row.net < 0 ? "lb-score text-rose" : "lb-score"} aria-label={`Net ${signedCoins(row.net)} coins`}>
        {signedCoins(row.net)}
      </span>
    </li>
  );
}

/**
 * A gambling game's board in the same panel as every other leaderboard: net coins won in that game. Used on the
 * Leaderboards page and, with `compact`, under the game itself.
 */
export function GamblingPanel({ game, data, compact = false }: { game: GamblingGame; data: GamblingLeaderboard; compact?: boolean }) {
  const info = GAMBLING_LEADERBOARDS[game];
  const youOutside = data.you && !data.top.some((row) => row.you) ? data.you : null;
  return (
    <section className="lb-panel enter" style={{ "--enter-index": 3, "--cab": info.hue, "--tone": info.hue } as CSSProperties} aria-labelledby={`lb-title-${game}`}>
      <header className="lb-marquee">
        <span className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="ui-icon">
            <Trophy className="size-4" />
          </span>
          <h2 id={`lb-title-${game}`} className="lb-title">
            {info.title}
            <span className="sr-only"> leaderboard,</span> <span className="lb-variant">Most coins won</span>
          </h2>
        </span>
        <span className="ui-pill lb-meta tabular-nums">
          {data.players.toLocaleString("en")} player{data.players === 1 ? "" : "s"}
        </span>
      </header>
      {data.top.length === 0 ? (
        <div className="lb-state ui-empty">
          <span aria-hidden className="ui-icon">
            <Coins className="size-4" />
          </span>
          Nobody has played {info.title} yet.
          {compact ? null : (
            <Button asChild size="sm">
              <Link href={info.href}>
                <Play aria-hidden />
                Play {info.title}
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <>
          <ol className="lb-list" aria-label={`Top ${data.top.length}`}>
            {data.top.map((row, index) => <GamblingRow key={`${row.rank}-${index}`} row={row} index={index} />)}
          </ol>
          <footer className="lb-footer">
            {youOutside ? (
              <ol className="lb-list" aria-label="Your placement">
                <GamblingRow row={youOutside} />
              </ol>
            ) : data.you ? null : (
              <p className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-muted-foreground">
                You haven’t played {info.title} yet.
                {compact ? null : (
                  <Button asChild size="sm" variant="outline">
                    <Link href={info.href}>
                      <Play aria-hidden />
                      Play {info.title}
                    </Link>
                  </Button>
                )}
              </p>
            )}
            {compact ? (
              <p className="px-1 pt-1 text-xs">
                <Link href={leaderboardHref(game)} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  All leaderboards
                </Link>
              </p>
            ) : null}
          </footer>
        </>
      )}
    </section>
  );
}

const GAMBLING_NOTE =
  "Net coins won in this game: everything it paid out minus everything bet. Every finished round counts, one line per player; on a tie, more coins paid out ranks higher. Players appear under their display name, or an anonymous arcade name if they haven’t set one.";

type GamblingLoad = { key: string } & ({ status: "ready"; data: GamblingLeaderboard } | { status: "error" });

function GamblingBoardView({ game }: { game: GamblingGame }) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<GamblingLoad | null>(null);
  const key = `${game}|${attempt}`;

  useEffect(() => {
    let live = true;
    window.history.replaceState(window.history.state, "", leaderboardHref(game));
    apiFetch<GamblingLeaderboard>(`/api/arcade/leaderboards/gambling?${new URLSearchParams({ game })}`)
      .then((data) => live && setLoad({ key, status: "ready", data }))
      .catch(() => live && setLoad({ key, status: "error" }));
    return () => {
      live = false;
    };
  }, [game, key]);

  const current = load?.key === key ? load : null;
  return (
    <>
      {current?.status === "ready" ? (
        <GamblingPanel game={game} data={current.data} />
      ) : (
        <section className="lb-panel enter" style={{ "--enter-index": 3 } as CSSProperties} aria-busy={current === null}>
          <header className="lb-marquee">
            <span className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="ui-icon">
                <Trophy className="size-4" />
              </span>
              <h2 className="lb-title">
                {GAMBLING_LEADERBOARDS[game].title} <span className="lb-variant">Most coins won</span>
              </h2>
            </span>
          </header>
          {current === null ? (
            <p className="lb-state" role="status">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Loading rankings…
            </p>
          ) : (
            <div className="lb-state" role="alert">
              <AlertTriangle aria-hidden className="size-4 text-rose" />
              The rankings couldn’t be loaded.
              <Button size="sm" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
                <RotateCcw aria-hidden />
                Try again
              </Button>
            </div>
          )}
        </section>
      )}
      <p className="px-1 text-xs text-pretty text-muted-foreground">{GAMBLING_NOTE}</p>
    </>
  );
}
