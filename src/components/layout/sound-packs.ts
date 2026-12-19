"use client";

import type { Part, SoundName } from "@/components/arcade/sound";
import type { SoundPackId } from "@/lib/sound-packs";

type Voices = Partial<Record<SoundName, readonly Part[]>>;

/**
 * Synthesized interface voices per pack. 8-bit lives here for good; Classic and Marimba play
 * recordings (INTERFACE_VOICES in components/arcade/sound-samples.ts) and only fall back to these
 * while a clip is still downloading. Any effect a pack leaves out keeps its classic sound, so new
 * interface sounds never go silent. Volumes stay close to the classic set so switching packs
 * doesn't change how loud the app feels; SFX Volume scales all of them.
 */
export const SOUND_PACK_VOICES: Record<SoundPackId, Voices | null> = {
  classic: null,
  chiptune: {
    check: [
      { freq: 784, duration: 0.05, type: "square", volume: 0.035 },
      { freq: 1047, duration: 0.05, type: "square", volume: 0.035, delay: 0.05 },
      { freq: 1568, duration: 0.08, type: "square", volume: 0.035, delay: 0.1 },
    ],
    uncheck: [
      { freq: 784, duration: 0.05, type: "square", volume: 0.03 },
      { freq: 523, duration: 0.07, type: "square", volume: 0.03, delay: 0.05 },
    ],
    add: [{ freq: 523, to: 1047, duration: 0.08, type: "square", volume: 0.03 }],
    tick: [{ freq: 1568, duration: 0.025, type: "square", volume: 0.025 }],
    equip: [
      { freq: 659, duration: 0.05, type: "square", volume: 0.035 },
      { freq: 988, duration: 0.09, type: "square", volume: 0.035, delay: 0.05 },
    ],
    purchase: [
      { freq: 988, duration: 0.05, type: "square", volume: 0.03 },
      { freq: 1319, duration: 0.05, type: "square", volume: 0.03, delay: 0.05 },
      { freq: 1976, duration: 0.14, type: "square", volume: 0.03, delay: 0.1 },
    ],
    claim: [
      { freq: 523, duration: 0.06, type: "square", volume: 0.035 },
      { freq: 659, duration: 0.06, type: "square", volume: 0.035, delay: 0.06 },
      { freq: 784, duration: 0.06, type: "square", volume: 0.035, delay: 0.12 },
      { freq: 1047, duration: 0.06, type: "square", volume: 0.035, delay: 0.18 },
      { freq: 1319, duration: 0.18, type: "square", volume: 0.035, delay: 0.24 },
    ],
    reveal: [{ freq: 220, to: 1760, duration: 0.18, type: "square", volume: 0.03 }],
    invalid: [
      { freq: 196, duration: 0.07, type: "square", volume: 0.03 },
      { freq: 147, duration: 0.12, type: "square", volume: 0.03, delay: 0.08 },
    ],
    crack: [{ noise: true, duration: 0.08, volume: 0.1, filter: "lowpass", freq: 3000 }],
  },
  marimba: {
    check: [
      { freq: 784, duration: 0.22, type: "triangle", volume: 0.08, filter: 2200 },
      { freq: 1175, duration: 0.28, type: "triangle", volume: 0.06, filter: 2200, delay: 0.07 },
    ],
    uncheck: [{ freq: 587, duration: 0.2, type: "triangle", volume: 0.06, filter: 1600 }],
    add: [{ freq: 659, duration: 0.22, type: "triangle", volume: 0.07, filter: 2000 }],
    tick: [{ freq: 1047, duration: 0.07, type: "triangle", volume: 0.05, filter: 2400 }],
    equip: [
      { freq: 523, duration: 0.2, type: "triangle", volume: 0.07, filter: 1800 },
      { freq: 784, duration: 0.26, type: "triangle", volume: 0.07, filter: 1800, delay: 0.08 },
    ],
    purchase: [
      { freq: 659, duration: 0.2, type: "triangle", volume: 0.07, filter: 2000 },
      { freq: 880, duration: 0.2, type: "triangle", volume: 0.07, filter: 2000, delay: 0.08 },
      { freq: 1319, duration: 0.35, type: "triangle", volume: 0.065, filter: 2400, delay: 0.16 },
    ],
    claim: [
      { freq: 523, duration: 0.22, type: "triangle", volume: 0.07, filter: 2000 },
      { freq: 659, duration: 0.22, type: "triangle", volume: 0.07, filter: 2000, delay: 0.09 },
      { freq: 784, duration: 0.22, type: "triangle", volume: 0.07, filter: 2000, delay: 0.18 },
      { freq: 1047, duration: 0.45, type: "triangle", volume: 0.07, filter: 2400, delay: 0.27 },
    ],
    reveal: [
      { freq: 392, duration: 0.25, type: "triangle", volume: 0.07, filter: 1400 },
      { freq: 784, duration: 0.3, type: "triangle", volume: 0.05, filter: 2000, delay: 0.06 },
    ],
    invalid: [{ freq: 220, duration: 0.25, type: "triangle", volume: 0.07, filter: 900 }],
    crack: [{ freq: 196, duration: 0.12, type: "triangle", volume: 0.09, filter: 900 }],
  },
};

/** The effects a pack preview plays in order, each after one click. */
export const SOUND_PACK_PREVIEW: readonly SoundName[] = ["check", "add", "purchase", "claim"];
