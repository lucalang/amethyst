"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { ArcadeGameId, SudokuDailyResult, SudokuSave } from "@/lib/arcade";
import type { SudokuSize } from "@/lib/sudoku";
import type { GameLook } from "@/lib/game-cosmetics";
import { ArcadeProvider } from "./game-shell";
import type { WhoAmIMode } from "./game-who-am-i";

function Loading() {
  return (
    <div role="status" className="mx-auto grid min-h-[60dvh] max-w-6xl place-items-center px-4 text-sm text-muted-foreground">
      <span className="flex items-center gap-2">
        <span aria-hidden className="size-2 animate-pulse rounded-full bg-amethyst" />
        Loading game…
      </span>
    </div>
  );
}

/** Each game (and its engine) is its own chunk, downloaded only when that game's page opens. `id` picks its sounds. */
function wrap<P extends object>(id: ArcadeGameId, Game: ComponentType<P>) {
  return function ArcadeGame({ look, ...props }: P & { look?: GameLook }) {
    return (
      <ArcadeProvider look={look} game={id}>
        <Game {...(props as P)} />
      </ArcadeProvider>
    );
  };
}

type RecordProps = { records: Record<string, number> };

export const Lazy2048 = wrap("2048", dynamic<{ records: Record<string, number>; userId: string }>(() => import("./game-2048"), { ssr: false, loading: Loading }));
export const LazyFlutter = wrap("flutter", dynamic<{ records: Record<string, number> }>(() => import("./game-flutter"), { ssr: false, loading: Loading }));
export const LazySnake = wrap("snake", dynamic<{ records: Record<string, number> }>(() => import("./game-snake"), { ssr: false, loading: Loading }));
export const LazyFruit = wrap("fruit-slice", dynamic<RecordProps>(() => import("./game-fruit"), { ssr: false, loading: Loading }));
export const LazyStacker = wrap("stacker", dynamic<RecordProps>(() => import("./game-stacker"), { ssr: false, loading: Loading }));
export const LazyGemChase = wrap("gem-chase", dynamic<RecordProps>(() => import("./game-gem-chase"), { ssr: false, loading: Loading }));
export const LazySpaceBlaster = wrap("space-blaster", dynamic<RecordProps>(() => import("./game-space-blaster"), { ssr: false, loading: Loading }));
export const LazyPaperTrails = wrap("paper-trails", dynamic<RecordProps>(() => import("./game-paper-trails"), { ssr: false, loading: Loading }));
export const LazyFrontWars = wrap("front-wars", dynamic<RecordProps>(() => import("./game-front-wars"), { ssr: false, loading: Loading }));
export const LazyBlankAtlas = wrap("blank-atlas", dynamic<RecordProps>(() => import("./game-blank-atlas"), { ssr: false, loading: Loading }));
export const LazyTheAscent = wrap("the-ascent", dynamic<RecordProps>(() => import("./game-the-ascent"), { ssr: false, loading: Loading }));
export const LazyZip = wrap("zip", dynamic<RecordProps & { userId: string }>(() => import("./game-zip"), { ssr: false, loading: Loading }));
export const LazyPatches = wrap("patches", dynamic<RecordProps & { userId: string }>(() => import("./game-patches"), { ssr: false, loading: Loading }));
export const LazyTango = wrap("tango", dynamic<RecordProps & { userId: string }>(() => import("./game-tango"), { ssr: false, loading: Loading }));
export const LazyQueens = wrap("queens", dynamic<RecordProps & { userId: string }>(() => import("./game-queens"), { ssr: false, loading: Loading }));
export const LazySumbreak = wrap("sumbreak", dynamic<RecordProps & { userId: string }>(() => import("./game-sumbreak"), { ssr: false, loading: Loading }));
export const LazyGuessThe = wrap("guess-the", dynamic<RecordProps>(() => import("./game-guess-the"), { ssr: false, loading: Loading }));
export const LazyGuessTheChart = wrap("guess-the", dynamic<{ best: number | null }>(() => import("./guess-the/chart-game"), { ssr: false, loading: Loading }));
export const LazyGuessTheFlag = wrap("guess-the", dynamic<{ best: number | null }>(() => import("./guess-the/flag-game"), { ssr: false, loading: Loading }));
export const LazyGuessTheSize = wrap("guess-the", dynamic<{ best: number | null }>(() => import("./guess-the/size-game"), { ssr: false, loading: Loading }));
export const LazyGuessThePrice = wrap("guess-the", dynamic<{ best: number | null }>(() => import("./guess-the/price-game"), { ssr: false, loading: Loading }));
export const LazyWhoAmI = wrap("who-am-i", dynamic<{ mode: WhoAmIMode }>(() => import("./game-who-am-i"), { ssr: false, loading: Loading }));
export const LazySudoku = wrap(
  "sudoku",
  dynamic<{
    regular: Partial<Record<SudokuSize, SudokuSave | null>>;
    daily: SudokuSave | null;
    dailyResult: SudokuDailyResult | null;
    records: Partial<Record<string, number>>;
    wager?: SudokuSave | null;
    onSettled?: () => void;
  }>(() => import("./game-sudoku"), {
    ssr: false,
    loading: Loading,
  }),
);
