import { sfxLevel } from "@/lib/sfx-volume";
import { playClip, preloadClips, type ClipName } from "@/components/arcade/sound-samples";
import { CARD_STAGGER, SUMMON, TRANSMIT, UNLOCK, type SummonKind } from "./timing";

/**
 * Vault sound: a small synth with a quiet master level and a compressor (like the Coin Slots one),
 * closed when the Vault unmounts. Answers play on user gestures; the summon and the ambience only
 * play once the page has had one (browsers block sound before that), so nothing starts late.
 */
export type VaultSound = "key" | "verify" | "grant" | "already" | "invalid" | "unavailable" | "locked" | "lost";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const MASTER = 0.22;
let lastKey = 0;
/** The summon plays through its own bus so skipping can fade it out. */
let sequence: GainNode | null = null;
let ambience: { gain: GainNode; sources: AudioScheduledSourceNode[] } | null = null;
let ambienceWanted = false;

function out() {
  if (!ctx) {
    ctx = new AudioContext();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.ratio.value = 8;
    master = ctx.createGain();
    master.gain.value = MASTER;
    master.connect(compressor).connect(ctx.destination);
  }
  master!.gain.value = MASTER * sfxLevel();
  if (ctx.state === "suspended") void ctx.resume();
  return { ctx, master: master! };
}

/** True when sound can start right now without waiting for a gesture. */
function allowed() {
  if (ctx?.state === "running") return true;
  return typeof navigator !== "undefined" && navigator.userActivation?.hasBeenActive === true;
}

function tone(freq: number, start: number, length: number, type: OscillatorType, level: number, glideTo?: number, into?: AudioNode) {
  const { ctx, master } = out();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + length);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(level, t + Math.min(0.02, length / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(into ?? master);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

/** Filtered noise sweeping from one frequency to another: hiss, rumble or a rising scan. */
function noise(start: number, length: number, from: number, to: number, level: number, type: BiquadFilterType = "bandpass", into?: AudioNode, attack = 0.3) {
  const { ctx, master } = out();
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const t = ctx.currentTime + start;
  filter.type = type;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(level, t + length * attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  source.connect(filter).connect(gain).connect(into ?? master);
  source.start(t);
}

/** A recorded clip (public/sfx) on the Vault's own bus; volumes are on the games' scale. */
function clip(name: ClipName, start: number, volume: number, rate = 1, into?: AudioNode) {
  const { ctx, master } = out();
  playClip(ctx, name, into ?? master, { at: start, volume, rate, boost: 1 / MASTER });
}

/** Pentatonic steps, so a run of rewards climbs as a melody. */
const STEPS = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2];

// Everything the cues below use, fetched once the page is idle (a few dozen kilobytes, cached for a week).
if (typeof window !== "undefined") {
  const warm = () =>
    preloadClips(["ui-click", "ui-chip", "block-low", "stone", "deep-thud", "dull", "harp", "harp-up", "harp-win", "harp-down", "card-slide", "card-place", "paper-touch", "paper-lift", "wood-light", "clay", "rock", "gust-up", "reels", "reel-stop", "win-small"]);
  if ("requestIdleCallback" in window) window.requestIdleCallback(warm, { timeout: 4000 });
  else setTimeout(warm, 2000);
}

/** A heavy mechanical lock: a low thud and a stone clank. */
function clank(start: number, weight: number, into?: AudioNode) {
  tone(70, start, 0.5, "sine", 0.5 * weight, 34, into);
  clip("block-low", start, 0.3 * weight, 0.8, into);
  clip("stone", start + 0.01, 0.2 * weight, 1, into);
}

/** `pace` shortens the timed sequences (the transmission and the unlock) for subtle motion, in step with the scene. */
export function playVaultSound(name: VaultSound, pace = 1) {
  switch (name) {
    case "key": {
      const now = performance.now();
      if (now - lastKey < 45) return;
      lastKey = now;
      clip("ui-click", 0, 0.1, 1.3 + Math.random() * 0.2);
      break;
    }
    case "verify": {
      // In step with the transmission: the glyphs lift off, the packet launches, runs the link and strikes the seal.
      const at = (ms: number) => (ms * pace) / 1000;
      const travel = at(TRANSMIT.impact - TRANSMIT.depart);
      [0, 0.04, 0.08].forEach((offset, i) => clip("ui-click", offset, 0.1, 1.1 + i * 0.15));
      noise(at(TRANSMIT.depart) - 0.05, travel + 0.05, 400, 2600, 0.16, "bandpass", undefined, 0.85);
      tone(220, at(TRANSMIT.depart), travel, "sine", 0.05, 660);
      tone(64, at(TRANSMIT.impact), 0.55, "sine", 0.45, 38);
      clip("deep-thud", at(TRANSMIT.impact), 0.26);
      clip("stone", at(TRANSMIT.impact), 0.16, 0.9);
      tone(110, at(TRANSMIT.impact) + 0.05, 1.1, "sine", 0.12, 165);
      break;
    }
    case "grant": {
      // In step with the scene: the core answers, the rings and the dial lock one by one, the bolts retract,
      // pressure hisses out, the door groans open and the light breaks out.
      const at = (ms: number) => (ms * pace) / 1000;
      tone(64, 0, 0.5, "sine", 0.45, 40);
      clip("harp", 0.02, 0.12, 1.5);
      UNLOCK.locks.forEach((start, i) => clank(at(start + UNLOCK.lockTime * 0.6), 0.4 + i * 0.12));
      for (let i = 0; i < 8; i++) clip("ui-click", at(UNLOCK.retract + i * UNLOCK.retractStep + UNLOCK.retractTime * 0.8), 0.09, 0.8 + i * 0.03);
      noise(at(UNLOCK.vent), 0.9, 3200, 1200, 0.14, "bandpass", undefined, 0.05);
      noise(at(UNLOCK.open), at(UNLOCK.openTime) + 0.3, 1400, 120, 0.26, "lowpass", undefined, 0.4);
      tone(48, at(UNLOCK.open), at(UNLOCK.openTime) + 0.4, "sine", 0.45, 30);
      tone(92, at(UNLOCK.open), at(UNLOCK.openTime), "sawtooth", 0.025, 68);
      tone(40, at(UNLOCK.burst), 1.6, "sine", 0.6, 26);
      noise(at(UNLOCK.burst), 1.1, 2400, 90, 0.3, "lowpass", undefined, 0.03);
      clip("harp-win", at(UNLOCK.burst) + 0.05, 0.26);
      break;
    }
    case "already":
      clip("harp-up", 0, 0.2);
      break;
    case "invalid":
      clip("dull", 0, 0.26);
      clip("dull", 0.14, 0.2, 0.88);
      break;
    case "unavailable":
      clip("harp-down", 0, 0.2);
      break;
    case "locked":
      tone(50, 0, 0.6, "sine", 0.5, 32);
      clip("deep-thud", 0, 0.3);
      clip("stone", 0.02, 0.2, 0.8);
      break;
    case "lost":
      clip("dull", 0, 0.22);
      clip("dull", 0.16, 0.18, 0.8);
      break;
  }
  startAmbience();
}

/** One frame piece seating itself: a small thump and a click. */
function seat(start: number, into: AudioNode) {
  tone(150, start, 0.09, "sine", 0.14, 95, into);
  clip("ui-click", start, 0.08, 1.1, into);
}

/**
 * The summon: the Admin panel's ignition, played to the vault's opening (same timeline shape). Silent
 * before any gesture.
 */
export function playVaultSummon(kind: SummonKind) {
  playSanctumIntro(SUMMON[kind], kind === "full");
}

/** One card and a climbing harp note per reward as it leaves the vault, starting `at` seconds from now. */
export function playVaultReveal(count: number, at = 0) {
  if (!allowed()) return;
  for (let i = 0; i < Math.min(count, 8); i++) {
    const start = at + (i * CARD_STAGGER) / 1000;
    clip("card-slide", start, 0.1);
    clip("harp", start + 0.02, 0.1, STEPS[i]);
  }
}

export type SanctumSound =
  | "hover"
  | "select"
  | "confirm"
  | "flight"
  | "token"
  | "eject"
  | "error"
  | "draft"
  | "copy"
  | "tick";

let lastHover = 0;

/**
 * Crimson Sanctum (admin) cues, kept apart from the Vault's answers so publishing a code never sounds
 * like finding one. `delay` is in ms. Hover ticks are throttled so sweeping across cards stays quiet.
 */
export function playSanctumSound(name: SanctumSound, delay = 0) {
  if (!allowed()) return;
  const at = delay / 1000;
  switch (name) {
    case "hover": {
      const now = performance.now();
      if (now - lastHover < 70) return;
      lastHover = now;
      clip("ui-click", at, 0.05, 1.6 + Math.random() * 0.2);
      break;
    }
    case "tick":
      clip("wood-light", at, 0.08, 1.9);
      break;
    case "select":
      clip("ui-click", at, 0.14);
      break;
    case "confirm":
      clip("block-low", at, 0.18);
      clip("harp-up", at + 0.05, 0.13);
      break;
    case "flight":
      noise(at, 1.2, 180, 2400, 0.09, "bandpass", undefined, 0.55);
      tone(42, at, 1.2, "sine", 0.22, 70);
      break;
    case "token":
      noise(at, 0.4, 600, 2600, 0.05, "bandpass", undefined, 0.7);
      clip("card-place", at + 0.32, 0.16);
      clip("harp", at + 0.34, 0.1, 1.5);
      break;
    case "eject":
      noise(at, 0.35, 2600, 500, 0.06, "bandpass", undefined, 0.15);
      clip("card-slide", at, 0.14);
      break;
    case "error":
      clip("dull", at, 0.24);
      clip("dull", at + 0.12, 0.18, 0.85);
      break;
    case "draft":
      clip("paper-touch", at, 0.16);
      break;
    case "copy":
      clip("ui-click", at, 0.12);
      clip("paper-touch", at + 0.03, 0.08);
      break;
  }
}

export type GeodeSound = "hover" | "select" | "flight" | "confirm" | "error" | "gem" | GeodeMomentSound;
/** One cue per Geode moment (see admin-dashboard-moments), timed to its animation. */
export type GeodeMomentSound = "coins" | "drain" | "crown" | "gift" | "surge" | "reels" | "key" | "fracture";

/**
 * The Admin Dashboard's Flashy design ("Geode") and the Inbox: real cards, clay chips, knocks and a quiet harp,
 * lighter than the Sanctum's drones, so the two admin tools never sound alike. Hover ticks share the Sanctum's throttle.
 */
export function playGeodeSound(name: GeodeSound) {
  if (!allowed()) return;
  switch (name) {
    case "hover": {
      const now = performance.now();
      if (now - lastHover < 70) return;
      lastHover = now;
      clip("ui-click", 0, 0.05, 1.7 + Math.random() * 0.2);
      break;
    }
    case "select":
      clip("ui-click", 0, 0.14);
      clip("harp", 0.01, 0.06, 1.5);
      break;
    case "flight":
      clip("gust-up", 0, 0.1);
      clip("harp-up", 0.02, 0.12);
      break;
    case "confirm":
      clip("harp-win", 0, 0.2);
      break;
    case "error":
      clip("dull", 0, 0.22);
      clip("dull", 0.1, 0.16, 0.85);
      break;
    case "gem":
      clip("ui-click", 0, 0.08);
      clip("harp", 0.01, 0.1, 1.5);
      break;
    case "coins":
      // Clay chips landing on the stack.
      for (let i = 0; i < 7; i += 1) clip("ui-chip", 0.35 + i * 0.08 + Math.random() * 0.03, 0.16 - i * 0.012, 0.9 + Math.random() * 0.25);
      break;
    case "drain":
      for (let i = 0; i < 6; i += 1) clip("ui-chip", i * 0.08, 0.15 - i * 0.015, 1.1 - i * 0.06);
      clip("deep-thud", 0.65, 0.16);
      break;
    case "crown":
      clip("card-place", 0.4, 0.14);
      clip("harp-win", 0.42, 0.24);
      break;
    case "gift":
      clip("paper-lift", 0, 0.14);
      clip("harp-up", 0.62, 0.2);
      break;
    case "surge":
      clip("gust-up", 0, 0.14);
      clip("harp-up", 0.8, 0.18);
      break;
    case "reels":
      // Rolling reels, three stops (in step with the CSS: 0.75 s, 0.95 s, 1.15 s), then a small win.
      clip("reels", 0, 0.14);
      [0.75, 0.95, 1.15].forEach((at) => clip("reel-stop", at, 0.22));
      clip("win-small", 1.3, 0.18);
      break;
    case "key":
      // Six pieces seat (one per shard), the lock turns, a harp run.
      for (let i = 0; i < 6; i += 1) clip("ui-click", 0.18 + i * 0.07, 0.1, 0.9 + i * 0.06);
      clip("block-low", 0.68, 0.22);
      clip("harp-win", 0.82, 0.2);
      break;
    case "fracture":
      tone(82, 0, 0.5, "sine", 0.12, 38);
      clip("clay", 0, 0.24);
      clip("rock", 0.08, 0.18);
      break;
  }
}

/**
 * The Sanctum's ignition, in step with the scene: a low drone as the sigil traces, a rising rush as the
 * ring spins up, a bright strike at the bloom flash and soft seats as the panels assemble. Silent before
 * any gesture; skipping fades it out.
 */
export function playSanctumIntro(timing: { trace: readonly [number, number]; spin: readonly [number, number]; flash: number; assemble: readonly [number, number] }, full: boolean) {
  if (!allowed()) return;
  hushVault();
  const { ctx, master } = out();
  const bus = ctx.createGain();
  bus.connect(master);
  sequence = bus;
  const s = (ms: number) => ms / 1000;
  if (full) tone(38, s(timing.trace[0]), s(timing.flash - timing.trace[0]) + 0.6, "sine", 0.4, 58, bus);
  noise(s(timing.trace[0]), s(timing.trace[1] - timing.trace[0]), 200, 900, full ? 0.08 : 0.05, "bandpass", bus, 0.8);
  noise(s(timing.spin[0]), s(timing.flash - timing.spin[0]) + 0.05, 300, 4800, full ? 0.14 : 0.08, "bandpass", bus, 0.92);
  tone(55, s(timing.flash), 1.4, "sine", full ? 0.55 : 0.3, 30, bus);
  noise(s(timing.flash), 0.9, 3000, 140, full ? 0.25 : 0.12, "lowpass", bus, 0.03);
  for (let i = 0; i < (full ? 5 : 3); i++) seat(s(timing.assemble[0] + i * ((timing.assemble[1] - timing.assemble[0]) / 6)), bus);
  clip("harp", s(timing.assemble[1]), 0.08, 1.5, bus);
}

/**
 * The publish charge: a rising drone whose pitch follows `set(level)` (0–1) while the button is held.
 * `stop(true)` lets it swell into the implosion, `stop(false)` sinks it (released early).
 */
export function startSanctumCharge() {
  if (!allowed()) return null;
  const { ctx, master } = out();
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 0.15);
  gain.connect(master);
  const oscillators = [55, 82.5, 110.6].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i === 1 ? "sawtooth" : "sine";
    osc.frequency.value = freq;
    const level = ctx.createGain();
    level.gain.value = i === 1 ? 0.18 : 0.5;
    osc.connect(level).connect(gain);
    osc.start();
    return { osc, base: freq };
  });
  let stopped = false;
  return {
    set(level: number) {
      if (stopped) return;
      const t = ctx.currentTime;
      for (const { osc, base } of oscillators) osc.frequency.setTargetAtTime(base * (1 + level * 2.2), t, 0.05);
      gain.gain.setTargetAtTime(0.12 + level * 0.18, t, 0.05);
    },
    stop(done: boolean) {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      if (!done) for (const { osc, base } of oscillators) osc.frequency.setTargetAtTime(base * 0.7, t, 0.12);
      gain.gain.setTargetAtTime(0, t, done ? 0.08 : 0.12);
      for (const { osc } of oscillators) osc.stop(t + 0.8);
    },
  };
}

type ForgeCues = {
  gather: readonly [number, number];
  flight: number;
  fuse: readonly [number, number];
  strike: number;
  settle: number;
  fail: number;
};
export type ForgeAudio = { strike: (quick: boolean) => void; fail: () => void; stop: () => void };

/**
 * The Forge's publish sequence, in step with the scene (timings in ms from now): a swelling rumble, one
 * rising chime per reward token as it reaches the core (`arrivals`), hammer blows while the seal is beaten,
 * then a drone that holds until the answer. `strike` plays the stamp and the quench (success only),
 * `fail` the seal cracking apart, `stop` fades everything out.
 */
export function playSanctumForge(timing: ForgeCues, arrivals: readonly number[]): ForgeAudio | null {
  if (!allowed()) return null;
  const { ctx, master } = out();
  const bus = ctx.createGain();
  bus.connect(master);
  const s = (ms: number) => ms / 1000;
  // The build-up cues share a gain so a skip or a failure can silence the ones still pending.
  const cues = ctx.createGain();
  cues.connect(bus);
  const fuse = timing.fuse.map(s);
  // Without motion there's nothing to follow: just the drone, then the answer.
  if (fuse[1] > 0) {
    const gather = s(timing.gather[1]);
    noise(0, gather + 0.25, 120, 900, 0.13, "lowpass", cues, 0.9);
    tone(40, 0, gather + 0.4, "sine", 0.32, 64, cues);

    arrivals.forEach((ms, i) => {
      noise(Math.max(0, s(ms - timing.flight)), s(timing.flight), 600, 3600, 0.04, "bandpass", cues, 0.85);
      clip("harp", s(ms), 0.09, STEPS[i % STEPS.length], cues);
      tone(110, s(ms), 0.2, "sine", 0.18, 70, cues);
    });
    for (let i = 0; i < 3; i++) clank(fuse[0] + (i * (fuse[1] - fuse[0])) / 3, 0.45 + i * 0.15, cues);
  }
  const hush = (at: number) => cues.gain.setTargetAtTime(0, at, 0.03);

  // The held drone: a low D chord through a closing filter, until the answer.
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  const drone = ctx.createGain();
  const t0 = ctx.currentTime;
  drone.gain.setValueAtTime(0, t0);
  drone.gain.setValueAtTime(0, t0 + fuse[0]);
  drone.gain.linearRampToValueAtTime(0.09, t0 + fuse[1] + 0.05);
  filter.connect(drone).connect(bus);
  const oscillators = [73.42, 110, 146.83].map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i === 1 ? "sawtooth" : "triangle";
    osc.frequency.value = freq;
    osc.connect(filter);
    osc.start(t0);
    return osc;
  });
  let ended = false;
  const endDrone = (at: number, fall: number) => {
    for (const osc of oscillators) {
      osc.frequency.setTargetAtTime(osc.frequency.value * fall, at, 0.15);
      osc.stop(at + 0.9);
    }
    drone.gain.cancelScheduledValues(at);
    drone.gain.setTargetAtTime(0, at, fall < 1 ? 0.2 : 0.05);
  };

  return {
    strike(quick) {
      if (ended) return;
      ended = true;
      const now = ctx.currentTime;
      if (quick) hush(now);
      const at = quick ? 0 : s(timing.strike);
      if (at > 0) {
        noise(0, at, 300, 5200, 0.12, "bandpass", bus, 0.95);
        filter.frequency.setTargetAtTime(2400, now, at / 3);
      }
      endDrone(now + at, 1.5);
      tone(48, at, 2.2, "sine", 0.9, 26, bus);
      noise(at, 1.6, 2400, 90, 0.45, "lowpass", bus, 0.03);
      clank(at, 1.1, bus);
      clip("harp-win", at + 0.25, 0.26, 1, bus);
      // The quench as the seal cools, then one soft settling chime.
      noise(at + 0.3, Math.max(0.4, s(timing.settle)), 7000, 1600, 0.07, "highpass", bus, 0.1);
      clip("harp", at + Math.max(0.3, s(timing.settle) * 0.85), 0.07, 1, bus);
    },
    fail() {
      if (ended) return;
      ended = true;
      const now = ctx.currentTime;
      hush(now);
      endDrone(now, 0.5);
      [0, 0.11, 0.26].forEach((at, i) => noise(at, 0.14, 5200 - i * 900, 1800, 0.12, "highpass", bus, 0.05));
      clip("dull", 0.02, 0.24, 1, bus);
      clip("dull", 0.14, 0.18, 0.85, bus);
      tone(58, 0.3, Math.max(0.5, s(timing.fail) * 0.6), "sine", 0.5, 34, bus);
      noise(0.3, Math.max(0.5, s(timing.fail) * 0.6), 900, 90, 0.18, "lowpass", bus, 0.05);
    },
    stop() {
      if (ctx.state === "closed") return;
      const now = ctx.currentTime;
      if (!ended) endDrone(now, 1);
      ended = true;
      bus.gain.setTargetAtTime(0, now, 0.06);
      setTimeout(() => bus.disconnect(), 500);
    },
  };
}

/** Fades out the summon (on skip). */
export function hushVault() {
  if (!sequence || !ctx) return;
  const bus = sequence;
  sequence = null;
  bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  setTimeout(() => bus.disconnect(), 400);
}

/** A very quiet low bed under the chamber while it is on screen and sound is on. */
export function setVaultAmbience(on: boolean) {
  ambienceWanted = on;
  if (on) startAmbience();
  else if (ambience && ctx) {
    const { gain, sources } = ambience;
    ambience = null;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    for (const source of sources) source.stop(ctx.currentTime + 1.2);
  }
}

function startAmbience() {
  if (!ambienceWanted || ambience || !allowed()) return;
  const { ctx, master } = out();
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0.07, ctx.currentTime + 2.5);
  gain.connect(master);
  const sources: AudioScheduledSourceNode[] = [55, 55.35, 82.4].map((freq, i) => {
    const osc = ctx.createOscillator();
    const level = ctx.createGain();
    osc.frequency.value = freq;
    level.gain.value = i === 2 ? 0.25 : 0.5;
    osc.connect(level).connect(gain);
    osc.start();
    return osc;
  });
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const air = ctx.createBufferSource();
  air.buffer = buffer;
  air.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 220;
  const airLevel = ctx.createGain();
  airLevel.gain.value = 0.35;
  air.connect(filter).connect(airLevel).connect(gain);
  air.start();
  sources.push(air);
  ambience = { gain, sources };
}

export function closeVaultAudio() {
  ambience = null;
  ambienceWanted = false;
  sequence = null;
  void ctx?.close();
  ctx = null;
  master = null;
}
