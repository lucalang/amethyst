"use client";

import type { Part, SoundName } from "@/components/arcade/sound";
import type { SoundPackId } from "@/lib/sound-packs";

type Voices = Partial<Record<SoundName, readonly Part[]>>;

/**
 * Interface voices per pack. Any effect a pack leaves out keeps its classic sound, so new
 * interface sounds never go silent. Volumes stay close to the classic set so switching packs
 * doesn't change how loud the app feels; SFX Volume scales all of them.
 */
export const SOUND_PACK_VOICES: Record<SoundPackId, Voices | null> = {
  classic: null,
  crystal: {
    check: [
      { freq: 1568, duration: 0.5, type: "sine", volume: 0.05 },
      { freq: 3136, duration: 0.35, type: "sine", volume: 0.018, delay: 0.004 },
      { freq: 2349, duration: 0.45, type: "sine", volume: 0.03, delay: 0.07 },
    ],
    uncheck: [{ freq: 1175, to: 988, duration: 0.32, type: "sine", volume: 0.04 }],
    add: [
      { freq: 1319, duration: 0.3, type: "sine", volume: 0.045 },
      { freq: 1976, duration: 0.36, type: "sine", volume: 0.03, delay: 0.05 },
    ],
    tick: [{ freq: 2637, duration: 0.08, type: "sine", volume: 0.03 }],
    equip: [
      { freq: 1047, duration: 0.4, type: "sine", volume: 0.05 },
      { freq: 1568, duration: 0.5, type: "sine", volume: 0.04, delay: 0.08 },
    ],
    purchase: [
      { freq: 1760, duration: 0.5, type: "sine", volume: 0.05 },
      { freq: 2217, duration: 0.5, type: "sine", volume: 0.04, delay: 0.07 },
      { freq: 2637, duration: 0.7, type: "sine", volume: 0.035, delay: 0.14 },
    ],
    claim: [
      { freq: 1319, duration: 0.6, type: "sine", volume: 0.05 },
      { freq: 1661, duration: 0.6, type: "sine", volume: 0.045, delay: 0.08 },
      { freq: 1976, duration: 0.7, type: "sine", volume: 0.045, delay: 0.16 },
      { freq: 2637, duration: 0.9, type: "sine", volume: 0.03, delay: 0.24 },
    ],
    reveal: [
      { freq: 880, to: 1760, duration: 0.35, type: "sine", volume: 0.045 },
      { noise: true, duration: 0.3, volume: 0.02, filter: "highpass", freq: 6000, delay: 0.05 },
    ],
    invalid: [{ freq: 740, to: 698, duration: 0.25, type: "sine", volume: 0.035 }],
    crack: [{ noise: true, duration: 0.14, volume: 0.08, filter: "highpass", freq: 4200 }],
  },
  typewriter: {
    check: [
      { noise: true, duration: 0.03, volume: 0.16, filter: "bandpass", freq: 2600, q: 3 },
      { noise: true, duration: 0.04, volume: 0.1, filter: "lowpass", freq: 900, delay: 0.025 },
    ],
    uncheck: [{ noise: true, duration: 0.035, volume: 0.12, filter: "bandpass", freq: 1800, q: 2 }],
    add: [
      { noise: true, duration: 0.03, volume: 0.14, filter: "bandpass", freq: 3000, q: 3 },
      { noise: true, duration: 0.03, volume: 0.12, filter: "bandpass", freq: 2400, q: 3, delay: 0.07 },
    ],
    tick: [{ noise: true, duration: 0.02, volume: 0.1, filter: "bandpass", freq: 3400, q: 4 }],
    equip: [
      { noise: true, duration: 0.18, volume: 0.06, filter: "bandpass", freq: 1200, to: 2400 },
      { noise: true, duration: 0.04, volume: 0.14, filter: "lowpass", freq: 1000, delay: 0.17 },
    ],
    purchase: [
      { noise: true, duration: 0.03, volume: 0.14, filter: "bandpass", freq: 2600, q: 3 },
      { freq: 2093, duration: 0.6, type: "sine", volume: 0.05, delay: 0.05 },
      { freq: 4186, duration: 0.35, type: "sine", volume: 0.012, delay: 0.05 },
    ],
    claim: [
      { noise: true, duration: 0.3, volume: 0.07, filter: "bandpass", freq: 900, to: 2600 },
      { freq: 2093, duration: 0.7, type: "sine", volume: 0.055, delay: 0.3 },
      { freq: 4186, duration: 0.4, type: "sine", volume: 0.014, delay: 0.3 },
    ],
    reveal: [{ noise: true, duration: 0.25, volume: 0.07, filter: "bandpass", freq: 700, to: 2800 }],
    invalid: [
      { noise: true, duration: 0.04, volume: 0.12, filter: "lowpass", freq: 600 },
      { noise: true, duration: 0.04, volume: 0.12, filter: "lowpass", freq: 600, delay: 0.08 },
    ],
    crack: [{ noise: true, duration: 0.06, volume: 0.16, filter: "lowpass", freq: 1400 }],
  },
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
