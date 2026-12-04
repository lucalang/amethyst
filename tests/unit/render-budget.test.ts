import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFrameGovernor } from "@/lib/render-budget";

/** Ticks the governor at a fixed frame time and returns the time after the last frame. */
function run(governor: ReturnType<typeof createFrameGovernor>, start: number, frameMs: number, frames: number) {
  let now = start;
  for (let i = 0; i < frames; i++) governor.tick((now += frameMs));
  return now;
}

describe("createFrameGovernor", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("drops straight to the lowest scale when frames are consistently slower than 250 ms", () => {
    const onChange = vi.fn();
    const governor = createFrameGovernor(onChange);
    run(governor, 0, 900, 4);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(governor.scale).toBe(0.6);
  });

  it("ignores isolated stalls such as a paused loop or a shader compile", () => {
    const onChange = vi.fn();
    const onGiveUp = vi.fn();
    const governor = createFrameGovernor(onChange, onGiveUp);
    let now = 0;
    for (let i = 0; i < 10; i++) {
      now = run(governor, now, 2000, 2);
      now = run(governor, now, 16, 3);
    }
    vi.runAllTimers();
    expect(onChange).not.toHaveBeenCalled();
    expect(onGiveUp).not.toHaveBeenCalled();
    expect(governor.scale).toBe(1);
  });

  it("gives up once, after the frame, when even the lowest scale stalls", () => {
    const onGiveUp = vi.fn();
    const governor = createFrameGovernor(() => {}, onGiveUp);
    run(governor, 0, 900, 7);
    expect(onGiveUp).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    run(governor, 7 * 900, 900, 20);
    vi.runAllTimers();
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });

  it("gives up when the lowest scale stays under ~20 fps", () => {
    const onGiveUp = vi.fn();
    const governor = createFrameGovernor(() => {}, onGiveUp);
    run(governor, 0, 70, 400);
    vi.runAllTimers();
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });

  it("keeps a merely slowish scene running at a lower scale", () => {
    const onGiveUp = vi.fn();
    const governor = createFrameGovernor(() => {}, onGiveUp);
    run(governor, 0, 30, 1000);
    vi.runAllTimers();
    expect(governor.scale).toBeLessThan(1);
    expect(onGiveUp).not.toHaveBeenCalled();
  });
});
