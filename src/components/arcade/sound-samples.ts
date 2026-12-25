"use client";

/**
 * Sound effects for the games (public/sfx; sources in LICENSE.txt there). Every effect name a game plays maps to
 * one or more layered clips. Each game has its own material, so the same name can sound different from game to
 * game. Names without a voice keep their synthesized sound.
 *
 * House rules: short, dark and in the background. No ringing metal, glass or bells anywhere; anything musical is a
 * real marimba, harp, guitar or horn, and knocks are damped so they never sound like a plate.
 */

import type { SoundName } from "./sound";
import type { SlotSound } from "./slots/slot-audio";

/** Every clip and how many takes of it exist (files are `<clip>-<take>.mp3`). */
const TAKES = {
  // Recorded small sounds.
  "wood-light": 5, pop: 3, bubble: 3, carpet: 2, "card-place": 3, "card-slide": 3, "card-fan": 1,
  // Instruments: single notes (tuned by the game) and whole phrases.
  marimba: 1, harp: 1,
  "marimba-up": 1, "marimba-win": 1, "marimba-down": 1, "harp-up": 1, "harp-win": 1, "harp-down": 1, "guitar-up": 1,
  // Knocks, cloth and paper.
  block: 4, "block-low": 3, peg: 3, dull: 2, clay: 3, tumble: 2, "tumble-short": 2, draw: 3,
  "paper-lift": 1, "paper-touch": 2, "paper-claim": 3, scissors: 2, "paper-tear": 1, "paper-stamp": 1,
  // The Guess The ... quiz show.
  "quiz-lock": 1, "quiz-great": 1, "quiz-good": 1, "quiz-miss": 1, "quiz-win": 1, "quiz-end": 1,
  // Bodies, fruit and air.
  munch: 4, juicy: 5, slash: 4, swish: 1, splat: 2, "snake-down": 1, bump: 2, gust: 2, "gust-up": 2, dive: 2, "deep-thud": 1,
  // Space and blasts.
  pew: 3, rock: 3, ship: 3, ping: 2, charge: 1, thrust: 2, "space-win": 1, "boom-small": 2, boom: 2, "boom-big": 1, rumble: 1, launch: 1,
  // The daily streak: the flame with its notes (timed to StreakBurst), then its landing on the chip.
  streak: 1, "streak-land": 1,
  // Flutter's pillar, and the Gem Chase cabinet.
  "flutter-point": 1, chomp: 1, "maze-power": 1, "maze-catch": 1, "maze-hit": 1, "maze-win": 1, "maze-over": 1,
  // Front Wars: drums, horns, earth and timber.
  earth: 3, drum: 3, "drums-light": 1, "drums-back": 1, timber: 2, stone: 1, "horn-call": 1, "horn-siren": 1, "horn-take": 1, "horn-loss": 1,
  "war-start": 1, "war-conquest": 1, "war-victory": 1, "war-defeat": 1,
  // Casino.
  reels: 1, "reel-stop": 2, "lose-soft": 1, "win-small": 1, "win-big": 1, "win-mega": 1, jackpot: 1,
  // Reaching the top of Towers: the one loud exception, chosen by hand.
  "towers-summit-short": 1,
  // The interface (Kenney CC0, darkened): real switch clicks, light knocks and clay chips.
  "ui-click": 4, "ui-knock": 5, "ui-chip": 3,
  // Picked by ear (Freesound CC0): adding a task, the cases, and the system sounds of the Vault and admin tools.
  "task-plop": 1, "task-click": 1, "task-check": 1, "case-open": 1, "case-tick": 1, "case-land": 1,
  "sys-select": 1, "sys-confirm": 1, "sys-error": 1, "sys-send": 1, "sys-grant": 1,
} as const;

type Clip = keyof typeof TAKES;
/**
 * `rate` changes speed and pitch; `tuned` snaps the caller's pitch to a pentatonic scale, so rising streaks
 * play as a melody (untuned layers vary slightly every time instead); `fixed` ignores the caller's pitch.
 */
/** `fade` (seconds) softens both ends of a clip cut out of a longer recording, so its edges never click. */
type Layer = { clip: Clip; volume: number; rate?: number; delay?: number; tuned?: boolean; fixed?: boolean; lowpass?: number; fade?: number };
type Voice = readonly Layer[];
type Voices = Partial<Record<SoundName, Voice>>;

const layer = (clip: Clip, volume: number, more: Omit<Layer, "clip" | "volume"> = {}): Layer => ({ clip, volume, ...more });
/** A finished phrase: always in its own key. */
const phrase = (clip: Clip, volume: number, delay = 0): Layer => layer(clip, volume, { fixed: true, delay });

/** Light wood and marimba: the games without a material of their own use these as they are. */
const SHARED: Voices = {
  tap: [layer("wood-light", 0.2, { rate: 1.45 })],
  tick: [layer("wood-light", 0.12, { rate: 1.9 })],
  move: [layer("wood-light", 0.18, { rate: 0.85 })],
  place: [layer("block", 0.24)],
  erase: [layer("carpet", 0.2)],
  invalid: [layer("dull", 0.24), layer("dull", 0.18, { rate: 0.88, delay: 0.1 })],
  merge: [layer("wood-light", 0.22), layer("marimba", 0.16, { tuned: true })],
  point: [layer("marimba", 0.2, { tuned: true })],
  combo: [layer("marimba", 0.18, { tuned: true }), layer("marimba", 0.18, { tuned: true, rate: 1.5, delay: 0.07 })],
  perfect: [phrase("marimba-up", 0.22)],
  power: [phrase("marimba-up", 0.2)],
  reveal: [layer("card-fan", 0.18, { rate: 1.3 })],
  win: [phrase("marimba-win", 0.26)],
  over: [phrase("marimba-down", 0.22)],
  miss: [layer("dull", 0.26)],
  swoosh: [layer("gust", 0.14)],
  eat: [layer("munch", 0.2)],
  slice: [layer("scissors", 0.18)],
  squish: [layer("juicy", 0.28)],
  flame: [phrase("streak", 0.28)],
  streakLand: [phrase("streak-land", 0.2)],
  hit: [layer("bump", 0.3)],
  thud: [layer("block-low", 0.28)],
  chip: [layer("pop", 0.18)],
  chomp: [layer("pop", 0.08, { rate: 1.3 })],
  laser: [layer("pew", 0.1)],
  boom: [layer("boom-small", 0.2)],
  crumble: [layer("rock", 0.2)],
  bomb: [layer("boom", 0.32)],
  penalty: [layer("splat", 0.24), layer("dull", 0.2, { delay: 0.03 })],
  coin: [phrase("marimba-up", 0.16)],
  record: [phrase("marimba-win", 0.26)],
  wheelTick: [layer("peg", 0.12)],
  wheelLand: [phrase("marimba-win", 0.22)],
};

const GAME_VOICES: Record<string, Voices> = {
  // Special pages keep one fixed sound whatever the sound pack. Cases: the lid, tiles passing (and the strain before), a reel stopping on a plain or a better reward, refunds.
  cases: {
    crack: [phrase("case-open", 0.26)],
    tick: [layer("case-tick", 0.12)],
    reveal: [phrase("case-land", 0.24)],
    place: [layer("card-place", 0.22)],
    coin: [layer("pop", 0.1, { rate: 0.8 })],
    claim: [layer("card-slide", 0.12), phrase("harp-up", 0.17, 0.04)],
  },
  // The Spin Wheel: a peg passing the flapper, then a harp phrase.
  "spin-wheel": {
    wheelTick: [layer("peg", 0.12)],
    wheelLand: [phrase("harp-win", 0.2)],
  },
  // Air and a harp. The flap itself has no clip on purpose: see `flap` in sound.ts.
  flutter: {
    // Passing a pillar: the original chime, quieter (every replacement tried was worse).
    point: [layer("flutter-point", 0.07, { fixed: true })],
    graze: [layer("gust", 0.16, { rate: 1.7 })],
    hit: [layer("bump", 0.28)],
    move: [layer("wood-light", 0.18)],
    stage: [phrase("harp-up", 0.2)],
    pickup: [layer("bubble", 0.18), layer("harp", 0.12, { delay: 0.06, rate: 1.26 })],
    shield: [layer("bubble", 0.26, { rate: 0.7 }), layer("gust", 0.12, { rate: 1.4 })],
    over: [phrase("harp-down", 0.2)],
    record: [phrase("harp-win", 0.24)],
  },
  "2048": {
    move: [layer("wood-light", 0.15, { rate: 0.8 })],
    merge: [layer("wood-light", 0.22, { rate: 0.95 }), layer("marimba", 0.14, { tuned: true, rate: 0.75, delay: 0.015 })],
    // Under a big merge, and when the 2048 tile lands.
    thud: [layer("block-low", 0.2)],
    // A new biggest tile.
    perfect: [phrase("marimba-up", 0.13)],
    // The full board locking up.
    place: [layer("block-low", 0.13)],
  },
  // Real munching, and a hiss when it ends.
  snake: {
    tap: [layer("wood-light", 0.12, { rate: 1.2 })],
    eat: [layer("munch", 0.24)],
    place: [layer("dull", 0.2)],
    over: [layer("snake-down", 0.3, { fixed: true })],
    miss: [layer("bubble", 0.22, { rate: 0.6 })],
  },
  "fruit-slice": {
    // Moving the blade: a real wooden stick swung through the air (CC0), darkened. Picked by ear.
    swoosh: [layer("swish", 0.1)],
    squish: [layer("juicy", 0.38)],
    tap: [layer("pop", 0.1, { rate: 0.8 })],
    miss: [layer("splat", 0.22)],
  },
  // Light toy blocks.
  stacker: {
    thud: [layer("block", 0.28)],
    chip: [layer("tumble-short", 0.18)],
    perfect: [layer("block", 0.24), layer("marimba", 0.18, { tuned: true, delay: 0.015 })],
    over: [layer("tumble", 0.28, { fixed: true }), phrase("marimba-down", 0.18, 0.35)],
  },
  // A maze cabinet with the treble turned down.
  "gem-chase": {
    chomp: [layer("chomp", 0.07)],
    power: [layer("maze-power", 0.17)],
    combo: [layer("maze-catch", 0.18)],
    hit: [layer("maze-hit", 0.2)],
    win: [layer("maze-win", 0.2)],
    over: [layer("maze-over", 0.18, { delay: 0.1 })],
    record: [layer("maze-win", 0.2, { rate: 1.12 })],
  },
  "space-blaster": {
    laser: [layer("pew", 0.035, { lowpass: 3200 })],
    chip: [layer("ping", 0.12)],
    boom: [layer("ship", 0.2)],
    crumble: [layer("rock", 0.2)],
    power: [layer("charge", 0.16)],
    swoosh: [layer("thrust", 0.12)],
    tick: [layer("ping", 0.16, { rate: 1.4 })],
    hit: [layer("boom-small", 0.28)],
    bomb: [layer("boom", 0.3)],
    over: [layer("space-win", 0.18, { rate: 0.5, fixed: true, lowpass: 900 })],
    win: [layer("space-win", 0.2, { fixed: true })],
    record: [layer("space-win", 0.2, { rate: 1.12, fixed: true })],
  },
  "paper-trails": {
    // Real paper: a sheet picked up, one slid into place and pressed flat, scissors, a tear, a rubber stamp.
    tap: [phrase("paper-lift", 0.2)],
    tick: [layer("paper-touch", 0.12, { fixed: true })],
    merge: [layer("paper-claim", 0.26, { fixed: true })],
    slice: [layer("scissors", 0.24)],
    win: [phrase("paper-stamp", 0.32), phrase("marimba-win", 0.2, 0.28)],
    over: [phrase("paper-tear", 0.28)],
  },
  // Light wooden taps that rise along the line; a checkpoint adds a marimba note.
  zip: {
    tap: [layer("wood-light", 0.12, { rate: 1.25 })],
    point: [layer("wood-light", 0.2), layer("marimba", 0.15, { tuned: true, delay: 0.01 })],
    erase: [layer("carpet", 0.14)],
  },
  // Sun and moon are a higher and a lower wooden tap; a finished line adds a marimba note.
  tango: {
    tap: [layer("wood-light", 0.2, { rate: 1.15 })],
    point: [layer("wood-light", 0.2), layer("marimba", 0.15, { tuned: true, delay: 0.01 })],
    erase: [layer("carpet", 0.14)],
    power: [phrase("harp-up", 0.2)],
    win: [phrase("harp-win", 0.24)],
  },
  // A card laid on a wooden board.
  patches: {
    tick: [layer("wood-light", 0.08, { rate: 1.6 })],
    place: [layer("card-place", 0.24, { fixed: true }), layer("wood-light", 0.2, { delay: 0.025 })],
    erase: [layer("card-slide", 0.16, { fixed: true })],
  },
  // The tap for crossing out stays as it was; a queen is set down like a chess piece, a deeper tap that settles.
  queens: {
    place: [layer("wood-light", 0.26, { rate: 0.8 }), layer("wood-light", 0.1, { rate: 1.1, delay: 0.055 })],
  },
  "front-wars": {
    fwSelect: [layer("wood-light", 0.12, { rate: 1.2 })],
    fwSpawn: [layer("drum", 0.24), phrase("horn-call", 0.14, 0.08)],
    fwStart: [phrase("war-start", 0.32)],
    fwExpand: [layer("earth", 0.14)],
    fwAttack: [layer("drum", 0.28), layer("earth", 0.14)],
    fwReinforce: [layer("drums-light", 0.2)],
    fwRetreat: [layer("drums-back", 0.18)],
    fwBuild: [layer("timber", 0.2)],
    fwBuildHeavy: [layer("stone", 0.26)],
    fwLaunch: [layer("launch", 0.24)],
    fwSiren: [phrase("horn-siren", 0.18)],
    fwIntercept: [layer("thrust", 0.14, { rate: 1.3 }), layer("boom-small", 0.18, { delay: 0.16, rate: 1.3 })],
    fwImpact: [layer("boom", 0.3)],
    fwImpactBig: [layer("boom-big", 0.4, { fixed: true })],
    fwRumble: [layer("rumble", 0.2)],
    fwSink: [layer("boom-small", 0.18, { rate: 0.8, lowpass: 700 }), layer("bubble", 0.14, { rate: 0.6, delay: 0.16 }), layer("bubble", 0.1, { rate: 0.75, delay: 0.27 })],
    fwSeize: [layer("pop", 0.14), phrase("guitar-up", 0.18, 0.03)],
    fwDefend: [layer("stone", 0.22)],
    fwAlert: [phrase("horn-call", 0.18)],
    fwCapture: [phrase("horn-take", 0.2)],
    fwLoss: [phrase("horn-loss", 0.2)],
    fwError: [layer("dull", 0.24)],
    fwConquest: [phrase("war-conquest", 0.32)],
    fwConquestSmall: [phrase("horn-take", 0.22)],
    fwVictory: [phrase("war-victory", 0.36)],
    fwDefeat: [phrase("war-defeat", 0.3)],
  },
  // Cards on a parlor table.
  "who-am-i": {
    tap: [layer("card-place", 0.2)],
    erase: [layer("card-slide", 0.18)],
    reveal: [layer("card-fan", 0.26)],
    waiAsk: [layer("card-slide", 0.2)],
    waiYes: [layer("card-place", 0.18), phrase("marimba-up", 0.14, 0.04)],
    waiNo: [layer("card-place", 0.18), layer("dull", 0.2, { delay: 0.05 })],
    waiTurn: [layer("pop", 0.14)],
    waiWrong: [layer("dull", 0.26)],
  },
  // A small quiz show. The final score's drumroll lasts as long as the score ring takes to fill.
  "guess-the": {
    swoosh: [layer("card-slide", 0.16, { fixed: true }), layer("card-place", 0.16, { delay: 0.11, fixed: true })],
    tick: [layer("wood-light", 0.07, { rate: 1.4 })],
    tap: [phrase("quiz-lock", 0.24)],
    perfect: [phrase("quiz-great", 0.28)],
    coin: [phrase("quiz-good", 0.24)],
    miss: [phrase("quiz-miss", 0.2)],
    win: [phrase("quiz-win", 0.3)],
    over: [phrase("quiz-end", 0.26)],
  },
  // The Descent: a dive into deep water.
  "blank-atlas": {
    swoosh: [layer("dive", 0.24)],
    thud: [layer("deep-thud", 0.34)],
    tick: [layer("bubble", 0.14)],
    invalid: [layer("dull", 0.24)],
    miss: [layer("deep-thud", 0.26, { rate: 1.3 })],
    perfect: [phrase("marimba-up", 0.2)],
    combo: [layer("bubble", 0.16), phrase("marimba-up", 0.2, 0.05)],
    // Landing on an answer: the rarer it is, the further the sound carries.
    place: [layer("bubble", 0.18, { rate: 0.7 })],
    chip: [layer("bubble", 0.2)],
    reveal: [layer("bubble", 0.18), layer("marimba", 0.16, { delay: 0.05 })],
    power: [layer("bubble", 0.16), phrase("marimba-up", 0.2, 0.05)],
    boom: [layer("deep-thud", 0.28), phrase("marimba-win", 0.24, 0.08)],
    win: [phrase("marimba-win", 0.26)],
    record: [phrase("marimba-win", 0.26)],
  },
  // The Ascent: wind, and a harp that climbs with you.
  "the-ascent": {
    swoosh: [layer("gust-up", 0.2)],
    tick: [layer("harp", 0.12, { tuned: true, rate: 0.75 })],
    // Landing on an answer: a small leaf to a giant.
    tap: [layer("draw", 0.16)],
    chip: [layer("harp", 0.13, { rate: 0.75 })],
    place: [layer("harp", 0.14), layer("gust", 0.1, { rate: 1.4 })],
    power: [phrase("harp-up", 0.2)],
    invalid: [layer("dull", 0.24)],
    miss: [layer("bump", 0.24)],
    perfect: [phrase("harp-up", 0.2)],
    combo: [phrase("harp-up", 0.2)],
    win: [phrase("harp-win", 0.26)],
    over: [phrase("harp-down", 0.2)],
    record: [phrase("harp-win", 0.26)],
  },
};

/** Casino tables and Coin Slots: clay chips, wooden reels and a marimba. Bigger wins play longer, not louder. The riser before the last reel stays synthesized. */
const CASINO_VOICES: Partial<Record<SlotSound, Voice>> = {
  click: [layer("clay", 0.16)],
  spin: [layer("reels", 0.18)],
  // A ball on a peg (or a reel passing): the note falls with the ball.
  tick: [layer("wood-light", 0.13, { rate: 1.7, fixed: true }), layer("marimba", 0.05, { tuned: true, rate: 1.5 })],
  stop: [layer("reel-stop", 0.26)],
  count: [layer("draw", 0.1, { tuned: true })],
  match: [layer("marimba", 0.2, { tuned: true })],
  ding: [phrase("marimba-up", 0.2)],
  sweep: [layer("gust", 0.18)],
  close: [phrase("marimba-down", 0.18)],
  lose: [phrase("lose-soft", 0.18)],
  small: [phrase("win-small", 0.2)],
  win: [phrase("marimba-win", 0.24)],
  big: [phrase("win-big", 0.28)],
  mega: [phrase("win-mega", 0.32)],
  jackpot: [phrase("jackpot", 0.38)],
  // Towers' last floors get wilder on the way up: drums and wind under the marimba, then a boom and a rumble.
  "tower-high": [layer("marimba", 0.24, { rate: 2, fixed: true }), layer("drum", 0.2, { fixed: true }), layer("gust-up", 0.14)],
  "tower-higher": [phrase("marimba-up", 0.26), layer("drums-light", 0.24, { fixed: true }), layer("boom-small", 0.2, { fixed: true }), layer("rumble", 0.16, { fixed: true, lowpass: 900 })],
  // Cut before the giggle at the end; a new file name, because sounds are cached for a week.
  summit: [layer("towers-summit-short", 0.42, { fixed: true, fade: 0.04 })],
};

/**
 * The interface outside the games (to-dos, shop, Season Pass, cases, spin wheel, achievements), per recorded sound
 * pack. Classic is tactile: switch clicks, knocks, cards and clay chips, with a quiet harp only for rewards. Marimba
 * puts a real marimba note on everything. Names a pack leaves out use the shared game voice, then the synth.
 */
export type RecordedPack = "classic" | "marimba";
const INTERFACE_VOICES: Record<RecordedPack, Voices> = {
  classic: {
    check: [layer("task-check", 0.24)],
    uncheck: [layer("ui-click", 0.18, { rate: 0.8 })],
    add: [layer("task-plop", 0.24), layer("task-click", 0.1, { delay: 0.008 })],
    tick: [layer("wood-light", 0.1, { rate: 1.9 })],
    coin: [layer("ui-chip", 0.2)],
    purchase: [layer("ui-chip", 0.22), layer("ui-chip", 0.15, { rate: 0.9, delay: 0.07 }), phrase("harp-up", 0.13, 0.1)],
    equip: [layer("card-place", 0.22), layer("ui-click", 0.12, { delay: 0.03 })],
    claim: [layer("card-slide", 0.12), phrase("harp-up", 0.17, 0.04)],
    reveal: [layer("card-fan", 0.18, { rate: 1.3 })],
    unlock: [layer("ui-click", 0.16, { rate: 0.7 }), phrase("harp-win", 0.17, 0.05)],
    crack: [layer("clay", 0.22)],
    invalid: [layer("dull", 0.22), layer("dull", 0.16, { rate: 0.88, delay: 0.1 })],
    power: [phrase("harp-up", 0.17)],
    record: [phrase("harp-win", 0.22)],
    wheelTick: [layer("peg", 0.12)],
    wheelLand: [phrase("harp-win", 0.2)],
  },
  marimba: {
    check: [layer("ui-click", 0.12), layer("marimba", 0.18, { tuned: true })],
    uncheck: [layer("marimba", 0.13, { tuned: true, rate: 0.75 })],
    add: [layer("marimba", 0.16, { tuned: true, rate: 1.5 }), layer("ui-knock", 0.1)],
    tick: [layer("wood-light", 0.1, { rate: 1.9 })],
    coin: [phrase("marimba-up", 0.15)],
    purchase: [layer("ui-chip", 0.13), phrase("marimba-up", 0.19, 0.03)],
    equip: [layer("card-place", 0.12), layer("marimba", 0.17, { tuned: true })],
    claim: [phrase("marimba-win", 0.2)],
    reveal: [layer("card-fan", 0.14, { rate: 1.3 }), layer("marimba", 0.1, { tuned: true, rate: 2, delay: 0.04 })],
    unlock: [phrase("marimba-win", 0.2)],
    crack: [layer("clay", 0.2)],
    invalid: [layer("dull", 0.18), layer("marimba", 0.12, { fixed: true, rate: 0.6, delay: 0.05 })],
    power: [phrase("marimba-up", 0.18)],
    record: [phrase("marimba-win", 0.22)],
    wheelTick: [layer("peg", 0.12)],
    wheelLand: [phrase("marimba-win", 0.2)],
  },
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
  const clips = new Set([...voices].flatMap((voice) => voice?.map(({ clip }) => clip) ?? []));
  // One take of everything first, so every effect can play as early as possible.
  for (let take = 1; take <= 5; take += 1) for (const clip of clips) if (take <= TAKES[clip]) void load(`${clip}-${take}`);
}

/** Fetches every clip (about half a megabyte in all) while the player is still choosing a game. */
export function preloadAllSounds() {
  preload((Object.keys(TAKES) as Clip[]).map((clip) => [{ clip, volume: 0 }]));
}

/** The shared effects each game plays, fetched with its own ones when it opens. */
const PUZZLE: SoundName[] = ["tap", "tick", "erase", "invalid", "power", "win"];
const SHARED_USES: Record<string, SoundName[]> = {
  "2048": ["over", "win", "record"],
  snake: ["combo", "bomb", "chip", "win", "record"],
  "fruit-slice": ["combo", "bomb", "penalty", "tick", "over", "record"],
  stacker: ["combo", "record"],
  sudoku: ["tap", "chip", "erase", "place", "win", "record"],
  zip: PUZZLE,
  tango: PUZZLE,
  patches: PUZZLE,
  queens: PUZZLE,
  sumbreak: [...PUZZLE, "merge", "combo", "miss"],
  "who-am-i": ["invalid", "win", "over"],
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
  // While clips are still arriving, use one that is already here.
  for (let i = 0; i < count && !(buffers.get(`${clip}-${take}`) instanceof AudioBuffer); i += 1) take = (take % count) + 1;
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

/** Narrows the span between small sounds (taps, points) and big ones a little, and keeps all of them in the background. */
const loudness = (volume: number) => 0.45 * volume ** 0.7;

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
      const at = ctx.currentTime + (part.delay ?? 0);
      if (part.fade) {
        const full = gain.gain.value;
        const end = at + audio.duration / source.playbackRate.value;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(full, at + part.fade);
        gain.gain.setValueAtTime(full, end - part.fade);
        gain.gain.linearRampToValueAtTime(0, end);
      }
      source.start(at);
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

/** Plays an interface effect in a recorded pack; false when the pack has no recording for it (or it can't load). */
export function playInterfaceSampled(ctx: AudioContext, name: SoundName, pack: RecordedPack, pitch: number, level: number) {
  const voice = INTERFACE_VOICES[pack][name] ?? SHARED[name];
  return voice ? playVoice(ctx, voice, pitch, level) : false;
}

/** Fetches a recorded pack's interface clips (a few dozen kilobytes), so the first click already has its sound. */
export function preloadInterfaceSounds(pack: RecordedPack) {
  preload(Object.values(INTERFACE_VOICES[pack]));
}

export type ClipName = Clip;

/**
 * One take of a clip, for the scored scenes with their own audio graph (the Vault, the admin tools, the Inbox):
 * starts `at` seconds from now into `into`. `boost` makes up for a quieter master than the games'. Silent when the
 * clip isn't there in time.
 */
export function playClip(ctx: AudioContext, clip: Clip, into: AudioNode, { at = 0, volume = 0.2, rate = 1, boost = 1 } = {}) {
  const buffer = load(pickTake(clip));
  if (buffer === null) return;
  const asked = performance.now();
  const start = (audio: AudioBuffer | null) => {
    if (!audio || ctx.state === "closed" || performance.now() - asked > LATE_MS) return;
    const source = ctx.createBufferSource();
    source.buffer = audio;
    source.playbackRate.value = Math.min(4, Math.max(0.25, rate * (0.98 + Math.random() * 0.04)));
    const gain = ctx.createGain();
    gain.gain.value = loudness(volume) * boost;
    source.connect(gain).connect(into);
    source.start(ctx.currentTime + at);
    source.onended = () => gain.disconnect();
  };
  if (buffer instanceof Promise) void buffer.then(start);
  else start(buffer);
}

/** Fetches the given clips ahead of time. */
export function preloadClips(clips: readonly Clip[]) {
  preload([clips.map((clip) => ({ clip, volume: 0 }))]);
}

/** The same for the casino games. */
export function playCasinoSampled(ctx: AudioContext, name: SlotSound, pitch: number, level: number) {
  const voice = CASINO_VOICES[name];
  return voice ? playVoice(ctx, voice, pitch, level) : false;
}
