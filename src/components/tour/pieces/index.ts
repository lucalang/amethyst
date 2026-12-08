import type { PieceId } from "../chapters";
import { arcade, game2048, gameFlutter, gameFruitSlice, gameSnake, gameStacker, gameSudoku, slots } from "./arcade";
import { archive, closing, opening, todo } from "./core";
import { cases, homeStats, inventory, powerTools, profiles, season, spinWheel, timeMachine, tournaments, versionHistory } from "./features";
import {
  gameAscent,
  gameDescent,
  gameFrontWars,
  gameGemChase,
  gameGuessThe,
  gamePaperTrails,
  gamePatches,
  gameQueens,
  gameSpaceBlaster,
  gameSumbreak,
  gameTango,
  gameWhoAmI,
  gameZip,
} from "./games";
import type { PieceBuilder } from "./kit";
import { adminDashboard, lab, sanctum, vault } from "./secrets";
import { achievements, customization } from "./style";

/** One 3D set piece per piece id; a new piece needs an entry here and in `chapters.ts`. */
export const PIECES: Record<PieceId, PieceBuilder> = {
  opening,
  archive,
  "power-tools": powerTools,
  "time-machine": timeMachine,
  todo,
  "home-stats": homeStats,
  arcade,
  tournaments,
  "spin-wheel": spinWheel,
  slots,
  cases,
  inventory,
  season,
  vault,
  lab,
  profiles,
  customization,
  achievements,
  "version-history": versionHistory,
  "admin-dashboard": adminDashboard,
  sanctum,
  closing,
  "game-2048": game2048,
  "game-flutter": gameFlutter,
  "game-snake": gameSnake,
  "game-sudoku": gameSudoku,
  "game-fruit-slice": gameFruitSlice,
  "game-stacker": gameStacker,
  "game-gem-chase": gameGemChase,
  "game-paper-trails": gamePaperTrails,
  "game-zip": gameZip,
  "game-patches": gamePatches,
  "game-tango": gameTango,
  "game-queens": gameQueens,
  "game-sumbreak": gameSumbreak,
  "game-guess-the": gameGuessThe,
  "game-who-am-i": gameWhoAmI,
  "game-descent": gameDescent,
  "game-ascent": gameAscent,
  "game-front-wars": gameFrontWars,
  "game-space-blaster": gameSpaceBlaster,
};
