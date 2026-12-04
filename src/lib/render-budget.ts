const MAX_RENDER_PIXELS = 5_000_000;
const MIN_RENDER_PIXEL_RATIO = 0.75;

/** Limit oversized WebGL buffers while preserving the renderer's normal DPR cap. */
export function renderPixelRatio(width: number, height: number, devicePixelRatio: number, maxRatio: number) {
  const ratio = Math.min(devicePixelRatio || 1, maxRatio);
  if (width <= 0 || height <= 0 || width * height * ratio * ratio <= MAX_RENDER_PIXELS) return ratio;
  return Math.min(ratio, Math.max(MIN_RENDER_PIXEL_RATIO, Math.sqrt(MAX_RENDER_PIXELS / (width * height))));
}

const SCALES = [1, 0.85, 0.72, 0.6];
const LOWEST = SCALES.length - 1;
const STALL_MS = 250;
/** Consecutive stalled frames that mean the device cannot keep up, rather than a one-off pause. */
const STALLS_IN_A_ROW = 3;
/** Median frame time (under ~20 fps) that is still too slow at the lowest scale. */
const GIVE_UP_MS = 50;
const SLOW_WINDOWS_TO_GIVE_UP = 2;

/**
 * Lowers a scene's render scale only while its frames run slow (median under ~45 fps) and restores it
 * once they are fast again, so capable devices keep full resolution. Call `tick` on every rAF callback.
 *
 * If frames stay too slow even at the lowest scale (a weak GPU, or the browser rendering WebGL in
 * software), `onGiveUp` is called once, after the current frame, so the scene can fall back to its
 * flat layout instead of blocking the page and delaying every click.
 */
export function createFrameGovernor(onChange: () => void, onGiveUp?: () => void) {
  let step = 0;
  let prev = 0;
  let windowStart = 0;
  let upAt = 0;
  let raisedAt = -Infinity;
  let backoff = 8000;
  let stalls = 0;
  let slowWindows = 0;
  let gaveUp = false;
  const gaps: number[] = [];
  const lower = (now: number, to = step + 1) => {
    // Slow right after going back up: wait longer before the next try.
    backoff = now - raisedAt < 4000 ? Math.min(backoff * 2, 120_000) : 8000;
    step = to;
    upAt = now + backoff;
    onChange();
  };
  const giveUp = () => {
    if (gaveUp || !onGiveUp) return;
    gaveUp = true;
    setTimeout(onGiveUp, 0);
  };
  return {
    get scale() {
      return SCALES[step];
    },
    tick(now: number) {
      const gap = prev ? now - prev : 0;
      prev = now;
      if (!gap || gap > STALL_MS) {
        windowStart = 0;
        gaps.length = 0;
        // A single pause (sleeping loop, hidden tab) or stall (shader compile) says nothing about steady
        // speed, but several in a row is a scene running at a few frames per second: stepping down one
        // notch at a time would keep the page blocked for many seconds, so go straight to the lowest scale.
        if (!gap || ++stalls < STALLS_IN_A_ROW) return;
        stalls = 0;
        if (step < LOWEST) lower(now, LOWEST);
        else giveUp();
        return;
      }
      stalls = 0;
      if (!windowStart) windowStart = now;
      gaps.push(gap);
      if (now - windowStart < 1500 || gaps.length < 20) return;
      gaps.sort((a, b) => a - b);
      const median = gaps[gaps.length >> 1];
      gaps.length = 0;
      windowStart = now;
      slowWindows = step === LOWEST && median > GIVE_UP_MS ? slowWindows + 1 : 0;
      if (slowWindows >= SLOW_WINDOWS_TO_GIVE_UP) giveUp();
      else if (median > 22 && step < LOWEST) lower(now);
      else if (median < 18 && step > 0 && now >= upAt) {
        step--;
        raisedAt = now;
        upAt = now + 4000;
        onChange();
      }
    },
  };
}
const WATCH_WINDOW_MS = 1500;
const WATCH_PAUSE_MS = 1000;

/**
 * For decorative CSS motion: calls `onSlow` once when frames stay slower than `slowMs` (default under
 * ~30 fps) for two windows in a row, e.g. a browser compositing without the GPU. Call `tick` on every
 * rAF callback; gaps over a second (hidden tab, paused loop) are ignored.
 */
export function createSlowFrameWatch(onSlow: () => void, slowMs = 33) {
  let prev = 0;
  let windowStart = 0;
  let slowWindows = 0;
  let fastWindows = 0;
  let done = false;
  const gaps: number[] = [];
  return {
    /** Whole windows measured so far that were fast enough. */
    get fastWindows() {
      return fastWindows;
    },
    tick(now: number) {
      if (done) return;
      const gap = prev ? now - prev : 0;
      prev = now;
      if (!gap || gap > WATCH_PAUSE_MS) {
        windowStart = 0;
        gaps.length = 0;
        return;
      }
      if (!windowStart) windowStart = now - gap;
      gaps.push(gap);
      if (now - windowStart < WATCH_WINDOW_MS) return;
      gaps.sort((a, b) => a - b);
      const median = gaps[gaps.length >> 1];
      gaps.length = 0;
      windowStart = now;
      if (median > slowMs) slowWindows++;
      else {
        slowWindows = 0;
        fastWindows++;
      }
      if (slowWindows >= 2) {
        done = true;
        onSlow();
      }
    },
  };
}
