"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type PointerEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bot, Ghost, Layers, Pause, Play, RotateCcw, Settings2, Shuffle, Trophy } from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/components/layout/settings-context";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { apiFetch } from "@/lib/api-client";
import { formatDuration } from "@/lib/arcade";
import { dailyVariant } from "@/lib/arcade-daily";
import { parseSnakeBoard } from "@/lib/leaderboards";
import { DEFAULT_SNAKE_SETUP, SNAKE_MODES, SNAKE_SIZES, dailySnakeSetup, snakeVariant, type SnakeMode, type SnakeSetup } from "@/lib/snake";
import { swipeDirection } from "./engine";
import { GameOverlay, GameShell, Stat, keyDirection, sendAchievementEvent, useArcade, useAway, useGameAchievementTracking, useGameKeys, useRecords } from "./game-shell";
import { useArcadeRun } from "./coin-reward";
import { EndScreen } from "./end-screen";
import { useCompetitionBoard } from "./competition";
import { DailyCountdown, formatDailyDate, useDailyDate } from "./daily";
import { LAYER_HUES, START_LENGTH, createSnake, sameSetup, type Direction, type OverReason, type Phase, type SnakeGame, type SnakeStatus } from "./snake-engine";
import { ModeIcon, SnakeSetupPanel, describeSetup, modeColor, setupTitle } from "./snake-setup";
import { snakeTheme } from "./snake-look";

const OVER_TITLES: Record<OverReason, string> = { crash: "Game over", time: "Time's up!", cleared: "Board cleared!", boom: "Kaboom!", starved: "Starved!" };
const ARROWS: Record<Direction, typeof ArrowUp> = { up: ArrowUp, right: ArrowRight, down: ArrowDown, left: ArrowLeft };
const NO_STATUS: SnakeStatus = { layer: null, scrambled: null, ghost: null, rival: null };

function Kbd({ children }: { children: string }) {
  return <kbd className="rounded border border-white/15 bg-white/[0.07] px-1 py-px font-sans text-[0.7rem] font-semibold text-foreground">{children}</kbd>;
}

/** A competitive board id (as on the leaderboards) as a setup. */
function competitiveSnakeSetup(board: string): SnakeSetup {
  const { key, size, count, speed } = parseSnakeBoard(board);
  return { ...DEFAULT_SNAKE_SETUP, mode: key as SnakeMode, size, fruitCount: count, speed };
}

export default function GameSnake({ records: initialRecords }: { records: Record<string, number> }) {
  const { play, effects, look } = useArcade();
  const theme = useMemo(() => snakeTheme(look), [look]);
  const settings = useSettings();
  const router = useRouter();
  const { records, before, submit } = useRecords("snake", initialRecords);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sheet, setSheet] = useState(false);
  const gameRef = useRef<SnakeGame | null>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const live = useRef({ play, effects, theme });
  const lockedBoard = useCompetitionBoard("snake");
  const [setup, setSetup] = useState<SnakeSetup>(() => (lockedBoard === null ? settings.arcadeSnake : competitiveSnakeSetup(lockedBoard)));
  const initialSetup = useRef(setup);
  const pendingSave = useRef<{ timer: number; setup: SnakeSetup } | null>(null);
  const [round, setRound] = useState<SnakeSetup>(setup);
  const [mode, setMode] = useState<"regular" | "daily">("regular");
  const [roundDate, setRoundDate] = useState<string | null>(null);
  const today = useDailyDate();
  const [phase, setPhase] = useState<Phase>("ready");
  const [score, setScore] = useState(0);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [status, setStatus] = useState<SnakeStatus>(NO_STATUS);
  const [reason, setReason] = useState<OverReason>("crash");
  const [finalLength, setFinalLength] = useState(START_LENGTH);
  const { begin: beginRun, finish: finishRun, coins } = useArcadeRun("snake");

  useGameAchievementTracking("snake", phase);

  const changePhase = useEffectEvent((next: Phase) => {
    setPhase(next);
    if (next === "playing" && gameRef.current) {
      const game = gameRef.current;
      beginRun(game.setup.mode === "blender" && !game.date ? undefined : game.variant);
    }
  });

  useEffect(() => {
    live.current = { play, effects, theme };
  });

  const finish = useEffectEvent((final: number, why: OverReason) => {
    setReason(why);
    submit(final, { variant: gameRef.current?.variant ?? (roundDate ? dailyVariant(roundDate) : snakeVariant(round)) });
    const length = gameRef.current?.length ?? final + START_LENGTH;
    setFinalLength(length);
    finishRun(final, { length });
    sendAchievementEvent({ type: "run_finished", game: "snake", length });
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = createSnake(canvas, initialSetup.current, {
      onPhase: (next) => changePhase(next),
      onScore: setScore,
      onTime: setSeconds,
      onRound: (next, date) => {
        setRound(next);
        setRoundDate(date);
      },
      onStatus: setStatus,
      onOver: (final, why) => finish(final, why),
      live: () => live.current,
    });
    gameRef.current = game;
    return () => {
      submit(game.score, { keepalive: true, variant: game.variant });
      finishRun(game.score, { length: game.length }, { keepalive: true });
      if (game.score > 0) sendAchievementEvent({ type: "run_progress", game: "snake", length: game.length });
      game.destroy();
      gameRef.current = null;
    };
  }, [submit, finishRun]);

  useEffect(() => {
    gameRef.current?.configure(mode === "daily" ? dailySnakeSetup(today) : setup, mode === "daily" ? today : null);
  }, [setup, mode, today]);

  // A setup change made just before leaving is still saved.
  useEffect(() => {
    return () => {
      const pending = pendingSave.current;
      if (!pending) return;
      window.clearTimeout(pending.timer);
      void apiFetch("/api/preferences", { method: "PATCH", json: { settings: { arcadeSnake: pending.setup } }, keepalive: true }).catch(() => {});
    };
  }, []);

  useAway(() => gameRef.current?.pause());

  // Stable, so the memoized setup panel doesn't re-render with every score or timer tick.
  const changeSetup = useCallback(
    (next: SnakeSetup) => {
      setSetup(next);
      if (pendingSave.current) window.clearTimeout(pendingSave.current.timer);
      const timer = window.setTimeout(() => {
        pendingSave.current = null;
        apiFetch("/api/preferences", { method: "PATCH", json: { settings: { arcadeSnake: next } } })
          .then(() => router.refresh())
          .catch(() => toast.error("Could not save your Snake setup. It applies until you leave this page."));
      }, 600);
      pendingSave.current = { timer, setup: next };
    },
    [router],
  );

  function restart() {
    const game = gameRef.current;
    if (!game) return;
    if (game.phase === "playing" || game.phase === "paused") {
      // A round abandoned by restarting still counts toward records and coins.
      const final = game.score;
      submit(final, { variant: game.variant });
      finishRun(final, { length: game.length }, { announce: true });
      if (final > 0) sendAchievementEvent({ type: "run_progress", game: "snake", length: game.length });
    }
    game.restart();
    canvasRef.current?.focus({ preventScroll: true });
  }

  function togglePause() {
    const game = gameRef.current;
    if (!game) return;
    if (game.phase === "playing") game.pause();
    else game.start();
    canvasRef.current?.focus({ preventScroll: true });
  }

  function switchMode(next: "regular" | "daily") {
    const game = gameRef.current;
    if (!game || next === mode || game.phase === "playing" || game.phase === "paused") return;
    setMode(next);
    game.configure(next === "daily" ? dailySnakeSetup(today) : setup, next === "daily" ? today : null);
    game.restart();
  }

  useGameKeys((event) => {
    const game = gameRef.current;
    if (!game) return false;
    const direction = keyDirection(event);
    if (direction) {
      game.turn(direction);
      return true;
    }
    if (event.key === " " || event.key === "Enter") {
      if (game.phase === "over") {
        if (game.canRestart()) restart();
      } else togglePause();
      return true;
    }
    if (event.key === "p" || event.key === "P" || event.key === "Escape") {
      if (game.phase === "playing" || game.phase === "paused") togglePause();
      return game.phase !== "over";
    }
    if ((event.key === "r" || event.key === "R") && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (game.phase === "paused" || game.canRestart()) {
        restart();
        return true;
      }
    }
    return false;
  });

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  // Swipes are read continuously, so one gesture can turn more than once.
  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const start = swipe.current;
    if (!start || start.id !== event.pointerId) return;
    const direction = swipeDirection(event.clientX - start.x, event.clientY - start.y, 22);
    if (!direction) return;
    gameRef.current?.turn(direction);
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function onPointerUp() {
    swipe.current = null;
  }

  const dpad = (direction: Direction, label: string, area: string) => {
    const Icon = ARROWS[direction];
    return (
      <button
        type="button"
        aria-label={label}
        className={`${area} grid size-16 place-items-center rounded-2xl border-2 border-white/[0.14] bg-surface/80 text-foreground shadow-[0_4px_0_rgb(0_0_0/0.4)] transition-[background-color,border-color,translate,scale,box-shadow] duration-150 hover:border-amethyst/60 hover:bg-surface active:translate-y-0.5 active:scale-95 active:bg-amethyst/25 active:shadow-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none motion-reduce:active:scale-100`}
        onPointerDown={(event) => {
          event.preventDefault();
          gameRef.current?.turn(direction);
        }}
        onClick={(event) => {
          // Keyboard activation; pointer presses already turned on pointerdown.
          if (event.detail === 0) gameRef.current?.turn(direction);
        }}
      >
        <Icon aria-hidden className="size-6" />
      </button>
    );
  };

  const title = setupTitle(round);
  const variant = roundDate ? dailyVariant(roundDate) : snakeVariant(round);
  const best = records[variant] ?? 0;
  const shownBest = Math.max(best, score);
  const inRound = phase === "playing" || phase === "paused";
  const changed = !roundDate && !sameSetup(setup, round);
  // The result card waits for the crash animation before appearing.
  const overlayMotion = effects === "off" ? undefined : { animationDelay: phase === "over" ? "260ms" : "0ms", animationFillMode: "both" as const };
  const card =
    "flex flex-col gap-3 rounded-2xl border border-white/[0.09] bg-[linear-gradient(180deg,rgb(255_255_255/0.045),rgb(255_255_255/0.015))] p-3.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_18px_40px_-24px_rgb(0_0_0/0.8)]";
  const ruleHead = (
    <div className="flex items-center gap-3">
      <span
        className="grid size-12 shrink-0 place-items-center rounded-xl border shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]"
        style={{ borderColor: `color-mix(in oklab, ${modeColor(round.mode)} 50%, transparent)`, backgroundColor: `color-mix(in oklab, ${modeColor(round.mode)} 22%, rgb(0 0 0 / 0.35))` }}
      >
        <ModeIcon mode={round.mode} className="size-6" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-base font-bold tracking-tight">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{describeSetup(round).split(" · ").slice(1).join(" · ")}</p>
      </div>
    </div>
  );
  // Setup (or the fixed rules of a Daily or a match): beside the board on wide screens, in a sheet on phones.
  const side = roundDate ? (
    <section aria-labelledby="snake-daily-title" className={card}>
      <h2 id="snake-daily-title" className="text-xs font-semibold text-[#ffd54a]">
        Daily challenge · {formatDailyDate(roundDate)}
      </h2>
      {ruleHead}
      <p className="text-sm text-pretty text-muted-foreground">{SNAKE_MODES[round.mode].tip}. Each fruit scores one point and increases your speed.</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-black/25 px-3 py-2">
          <p className="text-[0.7rem] text-muted-foreground">Daily best</p>
          <p className="text-lg font-bold text-amber-300 tabular-nums">{shownBest}</p>
        </div>
        <div className="rounded-xl bg-black/25 px-3 py-2">
          <p className="text-[0.7rem] text-muted-foreground">New challenge in</p>
          <p className="text-lg font-bold tabular-nums">
            <DailyCountdown />
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Regular best · {setupTitle(setup)}: <span className="tabular-nums">{records[snakeVariant(setup)] ?? 0}</span>
      </p>
      {roundDate !== today ? <p className="text-xs text-muted-foreground">This run counts for {roundDate}. Your next run uses today&apos;s challenge.</p> : null}
    </section>
  ) : lockedBoard !== null ? (
    <section aria-labelledby="snake-locked-title" className={card}>
      <h2 id="snake-locked-title" className="text-xs font-semibold text-[#ffd54a]">
        Match setup
      </h2>
      {ruleHead}
      <p className="text-sm text-pretty text-muted-foreground">{SNAKE_MODES[round.mode].tip}. The setup is fixed for this competition.</p>
    </section>
  ) : (
    <SnakeSetupPanel setup={setup} onChange={changeSetup} locked={inRound} waiting={phase === "over"} records={records} />
  );
  const chip = "inline-flex h-7 items-center gap-1.5 rounded-full border-2 bg-black/60 px-2.5 text-xs font-semibold tabular-nums shadow-[0_4px_12px_-4px_rgb(0_0_0/0.6)] backdrop-blur-sm";

  return (
    <GameShell
      game="snake"
      wide
      title="Snake"
      leaderboard={round.mode === "blender" && !roundDate ? null : variant}
      active={inRound}
      stats={
        <>
          <Stat label="Score" value={score} className="lg:hidden" />
          <Stat label={roundDate ? "Daily best" : "Regular best"} value={shownBest} highlight={score > 0 && score >= best} className="lg:hidden" />
          {seconds !== null ? <Stat label="Time" value={formatDuration(seconds)} highlight={inRound && seconds <= 10} className="lg:hidden" /> : null}
          <Stat
            label="Mode"
            className="min-w-0 lg:hidden"
            value={
              <span className="flex min-w-0 items-center gap-1.5">
                <ModeIcon mode={round.mode} className="size-4 shrink-0" />
                <span className="truncate">{title}</span>
              </span>
            }
          />
        </>
      }
      actions={
        <>
          {lockedBoard === null ? (
            <div role="group" aria-label="Snake play mode" className="flex h-8 items-center gap-0.5 rounded-lg border border-border bg-surface/60 p-0.5">
              {(["regular", "daily"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  className="h-full rounded-md px-2.5 text-xs font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 aria-pressed:bg-[#ffd54a] aria-pressed:text-black motion-reduce:transition-none"
                  aria-pressed={mode === option}
                  disabled={inRound}
                  onClick={() => switchMode(option)}
                >
                  {option === "daily" ? "Daily" : "Regular"}
                </button>
              ))}
            </div>
          ) : null}
          {!inRound ? (
            <Button variant="outline" size="sm" className="h-8 lg:hidden" onClick={() => setSheet(true)}>
              <Settings2 aria-hidden />
              <span className="sr-only sm:not-sr-only">{roundDate || lockedBoard !== null ? "Rules" : "Setup"}</span>
            </Button>
          ) : null}
          {inRound ? (
            <Button variant="outline" size="sm" className="h-8" onClick={togglePause}>
              {phase === "paused" ? <Play aria-hidden /> : <Pause aria-hidden />}
              {phase === "paused" ? "Resume" : "Pause"}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col items-center gap-3">
          <div className="arcade-stage [--stage-h:100dvh] [--stage-ratio:1] pointer-coarse:[--stage-below:10.75rem]">
          {/* Status chips float over the board's top edge, so they never take room or move it. */}
          <div className="pointer-events-none absolute inset-x-0 top-2 z-20 flex flex-wrap justify-center gap-2 px-2" aria-live="polite">
              {status.layer !== null ? (
                <span className={chip} style={{ borderColor: LAYER_HUES[status.layer], color: LAYER_HUES[status.layer] }}>
                  <Layers aria-hidden className="size-3.5" />
                  Layer {status.layer === 0 ? "A" : "B"}
                </span>
              ) : null}
              {status.scrambled ? (
                <span className={`${chip} border-[#9a6bff] text-[#b58cff]`} aria-label={`Controls scrambled for ${status.scrambled.seconds} seconds`}>
                  <Shuffle aria-hidden className="size-3.5" />
                  {status.scrambled.seconds}s
                  <span aria-hidden className="ml-0.5 flex items-center gap-1 text-foreground/80">
                    {(Object.keys(ARROWS) as Direction[]).map((key) => {
                      const From = ARROWS[key];
                      const To = ARROWS[status.scrambled?.map[key] ?? key];
                      return (
                        <span key={key} className="flex items-center rounded bg-white/[0.08] px-0.5">
                          <From className="size-3" />
                          <To className="size-3 text-[#b58cff]" />
                        </span>
                      );
                    })}
                  </span>
                </span>
              ) : null}
              {status.ghost ? (
                <span className={`${chip} border-sky-300/70 text-sky-200`}>
                  <Ghost aria-hidden className="size-3.5" />
                  {status.ghost}s
                </span>
              ) : null}
              {status.rival ? (
                <span className={`${chip} border-red-400/70 text-red-300`}>
                  <Bot aria-hidden className="size-3.5" />
                  Rival back in {status.rival}s
                </span>
              ) : null}
          </div>
            <canvas
              ref={canvasRef}
              tabIndex={-1}
              aria-label={`Snake board, ${title}, ${SNAKE_SIZES[round.size].grid} by ${SNAKE_SIZES[round.size].grid}, score ${score}`}
              className="absolute inset-0 size-full touch-none rounded-xl outline-none select-none"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />
            {phase !== "playing" ? (
              <div key={phase} className="pointer-events-none absolute inset-0 z-10 animate-in duration-300 fade-in-0 zoom-in-95" style={overlayMotion}>
                {phase === "ready" ? (
                  <GameOverlay
                    tone="quiet"
                    title={
                      <span className="inline-flex items-center gap-2">
                        <ModeIcon mode={round.mode} className="size-5" />
                        {title}
                      </span>
                    }
                    actions={
                      <>
                        <Button className="px-5" onClick={() => gameRef.current?.start()}>
                          <Play aria-hidden />
                          Start
                        </Button>
                        <Button variant="outline" className="lg:hidden" onClick={() => setSheet(true)}>
                          <Settings2 aria-hidden />
                          {roundDate ? "Rules" : "Setup"}
                        </Button>
                      </>
                    }
                  >
                    {round.mode !== "blender" ? <p className="text-pretty">{SNAKE_MODES[round.mode].tip}.</p> : null}
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-400/12 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                      <Trophy aria-hidden className="size-3.5" />
                      {best > 0 ? (
                        <>
                          Your best here: <span className="tabular-nums">{best}</span>
                        </>
                      ) : (
                        "No score on this setup yet"
                      )}
                    </p>
                    <p className="mt-2 text-xs pointer-coarse:hidden">
                      <Kbd>Arrows</Kbd> or <Kbd>WASD</Kbd> to steer · <Kbd>Space</Kbd> to pause
                    </p>
                    <p className="mt-2 hidden text-xs pointer-coarse:block">Swipe on the board or use the pad to steer</p>
                  </GameOverlay>
                ) : phase === "paused" ? (
                  <GameOverlay
                    title="Paused"
                    actions={
                      <>
                        <Button size="sm" onClick={togglePause} autoFocus>
                          <Play aria-hidden />
                          Resume
                        </Button>
                        <Button size="sm" variant="outline" onClick={restart}>
                          <RotateCcw aria-hidden />
                          Restart
                        </Button>
                      </>
                    }
                  >
                    <p>
                      Score <span className="font-semibold text-foreground tabular-nums">{score}</span>
                      {seconds !== null ? ` · ${formatDuration(seconds)} left` : ""}
                      {best > 0 ? ` · Best ${best}` : ""}
                    </p>
                    <p className="mt-2 text-xs pointer-coarse:hidden">
                      <Kbd>Space</Kbd> resume · <Kbd>R</Kbd> restart
                    </p>
                  </GameOverlay>
                ) : (
                  <EndScreen
                    title={OVER_TITLES[reason]}
                    score={score}
                    before={before[variant] ?? null}
                    facts={[
                      { label: "Final length", value: finalLength },
                      { label: "Mode", value: SNAKE_MODES[round.mode].label },
                    ]}
                    note={changed ? `Next: ${describeSetup(setup)}` : null}
                    coins={coins}
                    actions={
                      <Button onClick={restart}>
                        <RotateCcw aria-hidden />
                        Play again
                      </Button>
                    }
                  />
                )}
              </div>
            ) : null}
          </div>
          <div className="hidden grid-cols-3 grid-rows-2 gap-2 rounded-3xl border-2 border-white/[0.08] bg-black/20 p-2.5 pointer-coarse:grid" role="group" aria-label="Direction pad">
            {dpad("up", "Up", "col-start-2")}
            {dpad("left", "Left", "col-start-1 row-start-2")}
            {dpad("down", "Down", "col-start-2 row-start-2")}
            {dpad("right", "Right", "col-start-3 row-start-2")}
          </div>
        </div>
        <div className="hidden flex-col gap-3 lg:flex">
          {/* On wide screens the score sits here instead of above the board, so the board gets that height. */}
          <div className="grid grid-cols-[1.4fr_1fr] gap-2 rounded-2xl border border-white/[0.09] bg-black/15 p-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]" aria-live="off">
            <div className="rounded-xl bg-black/20 px-3 py-2">
              <p className="text-xs font-medium text-muted-foreground">Score</p>
              <p className="text-3xl leading-tight font-bold tabular-nums">{score}</p>
            </div>
            <div className="flex flex-col justify-center gap-1 px-1">
              <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                {roundDate ? "Daily best" : "Best"}
                <span className={`text-sm font-semibold tabular-nums ${score > 0 && score >= best ? "text-amethyst" : "text-amber-300"}`}>{shownBest}</span>
              </p>
              {seconds !== null ? (
                <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  Time
                  <span className={`text-sm font-semibold tabular-nums ${inRound && seconds <= 10 ? "text-rose" : "text-foreground"}`}>{formatDuration(seconds)}</span>
                </p>
              ) : null}
            </div>
          </div>
          {side}
        </div>
      </div>
      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          data-game-skin="snake"
          className="max-h-[88dvh] gap-3 overflow-y-auto rounded-t-2xl border-white/10 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden"
        >
          <SheetTitle className="sr-only">{roundDate || lockedBoard !== null ? "Rules" : "Setup"}</SheetTitle>
          <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-white/20" />
          {side}
          {!inRound ? (
            <Button
              className="h-11 w-full shrink-0"
              onClick={() => {
                setSheet(false);
                if (phase === "ready") gameRef.current?.start();
                else if (gameRef.current?.canRestart()) restart();
              }}
            >
              <Play aria-hidden />
              Play
            </Button>
          ) : null}
        </SheetContent>
      </Sheet>
    </GameShell>
  );
}
