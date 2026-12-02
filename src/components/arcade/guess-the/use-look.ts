"use client";

import { useArcade } from "../game-shell";
import { guessTheAttributes, guessTheLook } from "./look";

/** The equipped Guess The ... look of the game being played, and the attributes for its root. */
export function useGuessTheLook() {
  const look = guessTheLook(useArcade().look);
  return { look, attributes: guessTheAttributes(look) };
}
