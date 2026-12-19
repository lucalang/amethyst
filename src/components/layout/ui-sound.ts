"use client";

import { useCallback } from "react";
import { useOptionalArcade } from "@/components/arcade/arcade-context";
import { playInterfaceSound, playSound, type SoundName } from "@/components/arcade/sound";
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

/** A special page's own sounds (cases, the Spin Wheel): the same whatever the sound pack, silent while Sound effects is off. */
export function useFixedSound(scene: string) {
  const { arcadeSound } = useSettings();
  return useCallback(
    (name: SoundName, pitch?: number) => {
      if (arcadeSound) playSound(name, pitch, scene);
    },
    [arcadeSound, scene],
  );
}
