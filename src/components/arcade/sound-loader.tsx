"use client";

import { useEffect } from "react";
import { useSettings } from "@/components/layout/settings-context";
import { restAudio, warmAudio } from "./sound";
import { preloadAllSounds } from "./sound-samples";

/** Gets sound ready before a game opens: clips load while the Arcade is idle, the audio device opens on a click towards a game. */
export function ArcadeSoundLoader() {
  const { arcadeSound } = useSettings();
  useEffect(() => {
    if (!arcadeSound) return;
    const onPress = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.('a[href^="/arcade/"]')) {
        warmAudio();
        restAudio(); // a game keeps it open once it mounts
      }
    };
    document.addEventListener("click", onPress, true);
    const idle = window.requestIdleCallback?.(preloadAllSounds, { timeout: 1500 });
    const timer = idle === undefined ? window.setTimeout(preloadAllSounds, 800) : undefined;
    return () => {
      document.removeEventListener("click", onPress, true);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, [arcadeSound]);
  return null;
}
