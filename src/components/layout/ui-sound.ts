"use client";

import { useCallback } from "react";
import { useOptionalArcade } from "@/components/arcade/arcade-context";
import { playInterfaceSound, type SoundName } from "@/components/arcade/sound";
import { useSettings } from "./settings-context";

/** Interface sound effects in the chosen sound pack; silent while the Sound effects setting (or a game's sound toggle) is off. */
export function useUiSound() {
  const { arcadeSound } = useSettings();
  const arcade = useOptionalArcade();
  const play = arcade?.play;
  return useCallback(
    (name: SoundName, pitch?: number) => {
      if (play) play(name, pitch);
      else if (arcadeSound) playInterfaceSound(name, pitch);
    },
    [arcadeSound, play],
  );
}
