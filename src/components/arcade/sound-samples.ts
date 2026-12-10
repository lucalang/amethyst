"use client";

/**
 * Recorded sound effects for the games (public/sfx, CC0; see LICENSE.txt there). Every effect name a game
 * plays maps to one or more layered clips. Each game has its own material (wood, glass, cloth, paper, metal),
 * so the same name can sound different from game to game. Names without a voice keep their synthesized sound.
 */

import type { SoundName } from "./sound";
import type { SlotSound } from "./slots/slot-audio";

/** Every clip and how many takes of it exist (files are `<clip>-<take>.mp3`). */
const TAKES = {
  "wood-light": 5, "wood-medium": 4, "wood-heavy": 3, plank: 3, soft: 3, "soft-heavy": 2, pop: 3,
  "glass-light": 4, glass: 2, "glass-heavy": 3, bell: 1, gong: 1, punch: 3, "punch-medium": 2, metal: 3, plate: 2, rubble: 3,
  grass: 2, snow: 3, carpet: 2, step: 3, bubble: 3, click: 3, rise: 1, fall: 1, yes: 1, confirm: 1,
  flap: 3, cloth: 2, leather: 1, slice: 2, blade: 2, chop: 1, squelch: 1, page: 3, book: 3,
  "card-place": 3, "card-slide": 3, "card-fan": 1, shuffle: 1, chip: 5, chips: 2, coins: 1, "coins-short": 1, latch: 1, dice: 2,
  laser: 2, "laser-heavy": 1, clank: 3, explosion: 1, "explosion-long": 2, "explosion-huge": 1, deep: 2, field: 2, thruster: 1,
  "strings-win": 1, "strings-over": 1, "strings-short": 1, "steel-win": 1, "steel-over": 1, "steel-short": 1,
  "drums-win": 1, "drums-over": 1, "drums-short": 1,
} as const;

type Clip = keyof typeof TAKES;
/**
 * `rate` changes speed and pitch; `tuned` snaps the caller's pitch to a pentatonic scale, so rising streaks
 * play as a melody (untuned layers vary slightly every time instead); `fixed` ignores the caller's pitch.
 */
type Layer = { clip: Clip; volume: number; rate?: number; delay?: number; tuned?: boolean; fixed?: boolean; lowpass?: number };
type Voice = readonly Layer[];
type Voices = Partial<Record<SoundName, Voice>>;

const layer = (clip: Clip, volume: number, more: Omit<Layer, "clip" | "volume"> = {}): Layer => ({ clip, volume, ...more });

/** Three rising glass notes. */
const CHIMES: Voice = [layer("glass", 0.2, { tuned: true }), layer("glass", 0.2, { tuned: true, rate: 1.26, delay: 0.07 }), layer("glass", 0.22, { tuned: true, rate: 1.5, delay: 0.14 })];
const BIG_BLAST: Voice = [layer("deep", 0.55), layer("explosion-long", 0.3)];

/** Wood and glass on a table: the logic puzzles use these as they are. */
const SHARED: Voices = {
  tap: [layer("wood-light", 0.2, { rate: 1.45 })],
  tick: [layer("wood-light", 0.12, { rate: 1.9 })],
  move: [layer("wood-light", 0.2, { rate: 0.85 })],
  place: [layer("wood-medium", 0.34)],
  erase: [layer("carpet", 0.22)],
  invalid: [layer("soft", 0.3, { rate: 1.5 }), layer("soft", 0.26, { rate: 1.3, delay: 0.09 })],
  merge: [layer("wood-medium", 0.3), layer("glass-light", 0.16, { tuned: true, rate: 0.75 })],
  point: [layer("glass", 0.36, { tuned: true })],
  combo: CHIMES,
  perfect: [layer("bell", 0.24, { rate: 2, tuned: true }), layer("glass-light", 0.14, { delay: 0.03 })],
  power: [layer("rise", 0.28), layer("glass-light", 0.14, { delay: 0.2, rate: 1.2 })],
  reveal: [layer("card-fan", 0.3, { rate: 1.3 })],
  win: [layer("strings-win", 0.42)],
  over: [layer("strings-over", 0.36)],
  miss: [layer("soft-heavy", 0.36, { rate: 1.3 }), layer("fall", 0.14, { delay: 0.03 })],
  swoosh: [layer("cloth", 0.3, { rate: 1.4 })],
  flap: [layer("flap", 0.3, { rate: 1.25 })],
  eat: [layer("bubble", 0.24, { tuned: true })],
  slice: [layer("slice", 0.26)],
  squish: [layer("snow", 0.28, { rate: 1.3 }), layer("squelch", 0.2)],
  hit: [layer("punch", 0.44)],
  thud: [layer("plank", 0.4)],
  chip: [layer("pop", 0.26)],
  chomp: [layer("glass-light", 0.1, { rate: 1.5 })],
  laser: [layer("laser", 0.14)],
  boom: [layer("explosion", 0.26)],
  bomb: BIG_BLAST,
  penalty: [layer("deep", 0.4, { rate: 1.3 }), layer("fall", 0.16, { delay: 0.05 })],
  coin: [layer("chip", 0.26), layer("coins-short", 0.26, { delay: 0.04 })],
  graze: [layer("flap", 0.16, { rate: 1.8 }), layer("glass-light", 0.2, { tuned: true, rate: 1.5 })],
  stage: [layer("strings-win", 0.34)],
  pickup: [layer("rise", 0.24), layer("glass", 0.2, { delay: 0.16, rate: 1.5 })],
  shield: [layer("glass-heavy", 0.36), layer("punch-medium", 0.3)],
  record: [layer("strings-win", 0.42), layer("bell", 0.16, { rate: 2, delay: 0.5 })],
  wheelTick: [layer("click", 0.2)],
  wheelLand: CHIMES,
};

const GAME_VOICES: Record<string, Voices> = {
  flutter: {
    point: [layer("glass", 0.4, { tuned: true, rate: 0.94 })],
    hit: [layer("punch", 0.46), layer("flap", 0.26, { delay: 0.06 })],
    move: [layer("wood-light", 0.28)],
  },
  // Wooden tiles: slides tap softly, merges ring higher the bigger the tile.
  "2048": {
    move: [layer("wood-light", 0.17, { rate: 0.8 })],
    merge: [layer("wood-medium", 0.32), layer("wood-light", 0.26, { tuned: true, rate: 1.1, delay: 0.015 })],
    win: [layer("strings-win", 0.44), layer("bell", 0.18, { rate: 2, delay: 0.45 })],
  },
  snake: {
    tap: [layer("grass", 0.14)],
    eat: [layer("bubble", 0.3, { tuned: true })],
    place: [layer("cloth", 0.26, { rate: 1.5 })],
    over: [layer("punch-medium", 0.4), layer("strings-over", 0.32, { delay: 0.22 })],
  },
  // Crunch, juice and a steel drum.
  "fruit-slice": {
    swoosh: [layer("blade", 0.16, { rate: 1.15 })],
    squish: [layer("snow", 0.3, { rate: 1.35 }), layer("squelch", 0.24), layer("soft", 0.2, { rate: 1.6 })],
    tap: [layer("cloth", 0.2, { rate: 1.6 })],
    miss: [layer("soft", 0.36)],
    win: [layer("steel-win", 0.4)],
    over: [layer("steel-over", 0.36)],
    record: [layer("steel-win", 0.42)],
  },
  stacker: {
    thud: [layer("plank", 0.4), layer("wood-heavy", 0.3)],
    chip: [layer("wood-light", 0.24), layer("wood-light", 0.16, { rate: 1.2, delay: 0.09 }), layer("wood-light", 0.1, { rate: 1.4, delay: 0.16 })],
    perfect: [layer("wood-heavy", 0.36), layer("bell", 0.26, { rate: 1.5, tuned: true })],
    over: [layer("rubble", 0.42), layer("strings-over", 0.32, { delay: 0.35 })],
  },
  "gem-chase": {
    power: [layer("field", 0.18, { rate: 1.4 }), layer("glass", 0.2, { delay: 0.05, rate: 1.5 })],
    win: [layer("steel-win", 0.4)],
    over: [layer("steel-over", 0.36)],
    record: [layer("steel-win", 0.42)],
  },
  "space-blaster": {
    chip: [layer("clank", 0.2)],
    power: [layer("rise", 0.24), layer("field", 0.12, { rate: 1.6 })],
    swoosh: [layer("thruster", 0.2, { rate: 1.8 })],
    tick: [layer("click", 0.22)],
    hit: [layer("metal", 0.32), layer("explosion", 0.26)],
    over: [layer("explosion-long", 0.36), layer("drums-over", 0.34, { delay: 0.5 })],
    win: [layer("drums-win", 0.36)],
    record: [layer("confirm", 0.3)],
  },
  // Everything here is paper.
  "paper-trails": {
    tap: [layer("card-slide", 0.12, { rate: 1.3 })],
    tick: [layer("card-slide", 0.1, { rate: 1.7 })],
    merge: [layer("page", 0.3), layer("book", 0.3, { delay: 0.12 })],
    slice: [layer("slice", 0.28)],
  },
  // Fabric patches, buttoned down.
  patches: { place: [layer("leather", 0.36), layer("wood-light", 0.16, { delay: 0.02 })], erase: [layer("cloth", 0.2, { rate: 1.6 })] },
  queens: { place: [layer("wood-heavy", 0.36), layer("wood-medium", 0.16)] },
  "front-wars": {
    fwSelect: [layer("click", 0.22)],
    fwSpawn: [layer("bell", 0.2, { rate: 1.2 }), layer("wood-heavy", 0.28)],
    fwStart: [layer("gong", 0.24, { rate: 0.6 }), layer("drums-win", 0.36)],
    fwExpand: [layer("grass", 0.18), layer("soft", 0.12)],
    fwAttack: [layer("punch", 0.34, { rate: 0.85 }), layer("metal", 0.1)],
    fwReinforce: [layer("step", 0.24), layer("step", 0.22, { delay: 0.12 }), layer("step", 0.2, { delay: 0.24 })],
    fwRetreat: [layer("cloth", 0.26), layer("step", 0.14, { delay: 0.14 }), layer("step", 0.1, { delay: 0.25 })],
    fwBuild: [layer("plank", 0.28), layer("wood-medium", 0.24, { delay: 0.13 })],
    fwBuildHeavy: [layer("metal", 0.26), layer("plate", 0.24, { delay: 0.12 })],
    fwLaunch: [layer("thruster", 0.42)],
    fwIntercept: [layer("laser-heavy", 0.16, { rate: 1.3 }), layer("explosion", 0.2, { delay: 0.16, rate: 1.3 })],
    fwImpact: BIG_BLAST,
    fwImpactBig: [layer("deep", 0.6, { rate: 0.8 }), layer("explosion-huge", 0.4)],
    fwRumble: [layer("deep", 0.3, { rate: 0.6, lowpass: 400 })],
    fwSink: [layer("explosion", 0.2, { rate: 0.7, lowpass: 900 }), layer("squelch", 0.14, { rate: 0.6, delay: 0.1 })],
    fwSeize: [layer("coins-short", 0.32), layer("latch", 0.14)],
    fwDefend: [layer("plate", 0.28)],
    fwAlert: [layer("gong", 0.26), layer("gong", 0.24, { delay: 0.28 })],
    fwCapture: [layer("drums-short", 0.3)],
    fwLoss: [layer("soft-heavy", 0.36), layer("fall", 0.14, { delay: 0.05 })],
    fwError: [layer("soft", 0.26, { rate: 1.4 })],
    fwConquest: [layer("drums-win", 0.38), layer("gong", 0.2, { rate: 0.75, delay: 0.55 })],
    fwConquestSmall: [layer("drums-short", 0.34)],
    fwVictory: [layer("drums-win", 0.42), layer("gong", 0.26, { rate: 0.6, delay: 0.6 })],
    fwDefeat: [layer("drums-over", 0.4), layer("deep", 0.3, { rate: 0.6, delay: 0.45 })],
  },
  // Cards on a parlor table.
  "who-am-i": {
    tap: [layer("card-place", 0.28)],
    erase: [layer("card-slide", 0.24)],
    reveal: [layer("card-fan", 0.36)],
    waiAsk: [layer("card-slide", 0.28)],
    waiYes: [layer("card-place", 0.24), layer("yes", 0.16, { delay: 0.04 })],
    waiNo: [layer("card-place", 0.24), layer("soft", 0.3, { rate: 1.3, delay: 0.05 })],
    waiTurn: [layer("bell", 0.12, { rate: 2 })],
    waiWrong: [layer("soft-heavy", 0.32, { rate: 1.3 }), layer("fall", 0.12, { delay: 0.04 })],
  },
  // An atlas being leafed through, with dives.
  "blank-atlas": {
    swoosh: [layer("page", 0.32)],
    thud: [layer("soft-heavy", 0.46)],
    tick: [layer("wood-light", 0.16, { rate: 1.3 })],
  },
  "the-ascent": { swoosh: [layer("cloth", 0.26, { rate: 1.3 }), layer("grass", 0.14, { delay: 0.06 })] },
  "guess-the": { reveal: [layer("card-fan", 0.3, { rate: 1.3 }), layer("glass", 0.14, { delay: 0.3 })] },
};

/** Casino tables and Coin Slots: chips, coins, cards and dice. The riser before the last reel stays synthesized. */
const CASINO_VOICES: Partial<Record<SlotSound, Voice>> = {
  click: [layer("chip", 0.26)],
  spin: [layer("latch", 0.22), layer("shuffle", 0.36, { delay: 0.04, rate: 1.15 })],
  tick: [layer("wood-light", 0.16, { rate: 1.7 })],
  stop: [layer("plank", 0.32), layer("latch", 0.12)],
  count: [layer("chip", 0.16, { rate: 1.1 })],
  match: [layer("glass", 0.26, { tuned: true })],
  ding: [layer("bell", 0.28, { rate: 2 })],
  sweep: [layer("card-fan", 0.36)],
  close: [layer("soft", 0.3), layer("fall", 0.18, { delay: 0.08 })],
  lose: [layer("soft-heavy", 0.32, { rate: 1.2 }), layer("chips", 0.16, { delay: 0.1 })],
  small: [layer("coins-short", 0.4), layer("glass", 0.16, { delay: 0.04 })],
  win: [layer("steel-short", 0.34), layer("coins-short", 0.36, { delay: 0.22 })],
  big: [layer("steel-win", 0.38), layer("coins", 0.4, { delay: 0.3 }), layer("coins", 0.3, { delay: 0.75, rate: 1.1 })],
  mega: [layer("drums-short", 0.34), layer("steel-win", 0.42, { delay: 0.2 }), ...[0.5, 0.9, 1.3].map((delay, i) => layer("coins", 0.42, { delay, rate: 1 + i * 0.08 })), layer("bell", 0.22, { rate: 2, delay: 1 })],
  jackpot: [
    layer("drums-win", 0.42),
    layer("gong", 0.3, { rate: 0.75, delay: 0.6 }),
    layer("steel-win", 0.46, { delay: 0.7 }),
    layer("bell", 0.24, { rate: 2, delay: 1.5 }),
    ...[0.9, 1.3, 1.7, 2.1, 2.6, 3.1].map((delay, i) => layer("coins", 0.44 - i * 0.04, { delay, rate: 1 + (i % 3) * 0.08 })),
  ],
};

const buffers = new Map<string, AudioBuffer | Promise<AudioBuffer | null> | null>();

/** A clip's decoded audio: ready, on its way, or null when it can't be loaded. Decoding needs no player action. */
function load(file: string) {
  const known = buffers.get(file);
  if (known !== undefined) return known;
  const pending = fetch(`/sfx/${file}.mp3`)
    .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
    .then((data) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(data))
    .catch(() => null)
    .then((buffer) => {
      buffers.set(file, buffer);
      return buffer;
    });
  buffers.set(file, pending);
  return pending;
}

const voiceOf = (name: SoundName, game: string | null) => (game ? GAME_VOICES[game]?.[name] : undefined) ?? SHARED[name];

function preload(voices: Iterable<Voice | undefined>) {
  if (typeof window === "undefined" || !("OfflineAudioContext" in window)) return;
  for (const voice of voices) for (const { clip } of voice ?? []) for (let take = 1; take <= TAKES[clip]; take += 1) void load(`${clip}-${take}`);
}

/** The shared effects each game plays, fetched with its own ones when it opens. */
const PUZZLE: SoundName[] = ["tap", "tick", "erase", "invalid", "power", "win"];
const SHARED_USES: Record<string, SoundName[]> = {
  flutter: ["flap", "over", "graze", "stage", "pickup", "shield", "record"],
  "2048": ["over", "record"],
  snake: ["combo", "bomb", "chip", "miss", "win", "record"],
  "fruit-slice": ["combo", "bomb", "penalty", "tick"],
  stacker: ["combo", "record"],
  "gem-chase": ["chomp", "combo", "hit"],
  "space-blaster": ["laser", "boom", "bomb"],
  "paper-trails": ["win", "over", "record"],
  sudoku: ["tap", "chip", "erase", "place", "win", "record"],
  zip: [...PUZZLE, "point"],
  tango: [...PUZZLE, "point"],
  patches: PUZZLE,
  queens: PUZZLE,
  sumbreak: [...PUZZLE, "merge", "combo", "miss"],
  "who-am-i": ["invalid", "win", "over"],
  "blank-atlas": ["miss", "invalid", "perfect", "combo", "win"],
  "the-ascent": ["tick", "miss", "invalid", "perfect", "win"],
  "guess-the": ["tap", "win", "perfect", "coin", "miss"],
};

/** Fetches a game's clips ahead of its first sound. Anything not listed loads when it's first needed. */
export function preloadGameSounds(game: string) {
  preload([...(SHARED_USES[game] ?? []).map((name) => voiceOf(name, game)), ...Object.values(GAME_VOICES[game] ?? {})]);
}

export function preloadCasinoSounds() {
  preload(Object.values(CASINO_VOICES));
}

/** Semitones of a major pentatonic scale: any run of these sounds in tune. */
const SCALE = [0, 2, 4, 7, 9, 12];
function inTune(pitch: number) {
  const semitones = 12 * Math.log2(Math.max(0.05, pitch));
  const octave = Math.floor(semitones / 12) * 12;
  const step = SCALE.reduce((best, note) => (Math.abs(note + octave - semitones) < Math.abs(best + octave - semitones) ? note : best), 0);
  return 2 ** ((octave + step) / 12);
}

/** The take played last, so the same recording never plays twice in a row. */
const lastTake = new Map<Clip, number>();
function pickTake(clip: Clip) {
  const count = TAKES[clip];
  let take = 1 + Math.floor(Math.random() * count);
  if (count > 1 && take === lastTake.get(clip)) take = (take % count) + 1;
  lastTake.set(clip, take);
  return `${clip}-${take}`;
}

/** A sound still downloading plays if it arrives within this time; later it would only confuse. */
const LATE_MS = 250;

const buses = new WeakMap<AudioContext, AudioNode>();
/** One gentle compressor per audio context keeps stacked sounds from getting harsh. */
function busFor(ctx: AudioContext) {
  const known = buses.get(ctx);
  if (known) return known;
  const squeeze = ctx.createDynamicsCompressor();
  squeeze.threshold.value = -10;
  squeeze.knee.value = 8;
  squeeze.ratio.value = 4;
  squeeze.attack.value = 0.003;
  squeeze.release.value = 0.15;
  squeeze.connect(ctx.destination);
  buses.set(ctx, squeeze);
  return squeeze;
}

/** Narrows the span between small sounds (taps, points) and big ones, so the quiet ones are still heard. 0.45 stays 0.45. */
const loudness = (volume: number) => 0.7 * volume ** 0.55;

function playVoice(ctx: AudioContext, voice: Voice, pitch: number, level: number) {
  const takes = voice.map((part) => ({ part, buffer: load(pickTake(part.clip)) }));
  if (takes.some(({ buffer }) => buffer === null)) return false;
  const asked = performance.now();
  for (const { part, buffer } of takes) {
    const start = (audio: AudioBuffer | null) => {
      if (!audio || ctx.state === "closed" || performance.now() - asked > LATE_MS) return;
      const source = ctx.createBufferSource();
      source.buffer = audio;
      const bend = part.fixed ? 1 : part.tuned ? inTune(pitch) : pitch * (0.96 + Math.random() * 0.08);
      source.playbackRate.value = Math.min(4, Math.max(0.25, (part.rate ?? 1) * bend));
      const gain = ctx.createGain();
      gain.gain.value = loudness(part.volume) * level * (part.tuned ? 1 : 0.9 + Math.random() * 0.2);
      let out: AudioNode = source;
      if (part.lowpass) {
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = part.lowpass;
        out = out.connect(filter);
      }
      out.connect(gain).connect(busFor(ctx));
      source.start(ctx.currentTime + (part.delay ?? 0));
      source.onended = () => gain.disconnect();
    };
    if (buffer instanceof Promise) void buffer.then(start);
    else start(buffer);
  }
  return true;
}

/** Plays the recorded version of a game effect; false when there is none (the caller then synthesizes it). */
export function playSampled(ctx: AudioContext, name: SoundName, game: string | null, pitch: number, level: number) {
  const voice = voiceOf(name, game);
  return voice ? playVoice(ctx, voice, pitch, level) : false;
}

/** The same for the casino games. */
export function playCasinoSampled(ctx: AudioContext, name: SlotSound, pitch: number, level: number) {
  const voice = CASINO_VOICES[name];
  return voice ? playVoice(ctx, voice, pitch, level) : false;
}
