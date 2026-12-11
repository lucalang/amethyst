"use client";

import { useCallback, useRef } from "react";
import { useOptionalArcade } from "../arcade-context";

/** Fast drags skip ticks rather than stack them (ms). */
const GAP_MS = 38;

/**
 * Soft ratchet ticks while a guess is dragged: call it with the notch the guess is on and where that sits in its
 * range (0–1). Ticks once per new notch; higher in the range sounds higher.
 */
export function useDragTicks(initial: number | null = null) {
  const play = useOptionalArcade()?.play;
  const last = useRef({ notch: initial, at: 0 });
  return useCallback(
    (notch: number, share: number) => {
      const now = performance.now();
      if (notch === last.current.notch || now - last.current.at < GAP_MS) return;
      last.current = { notch, at: now };
      play?.("tick", 0.8 + 0.7 * Math.min(1, Math.max(0, share)));
    },
    [play],
  );
}
