"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { integratedGpu, useMotionLevel, webglAvailable } from "@/components/showcase/motion";
import { createSlowFrameWatch } from "@/lib/render-budget";

const CALM_KEY = "archive:flashy-calm";
// Hydration and first image decodes are not steady-state speed.
const WATCH_DELAY_MS = 1500;
const WATCH_FAST_WINDOWS = 4;
// Integrated GPUs stutter visibly before they fall under 30 fps, so they are held to ~45 fps.
const SLOW_FRAME_MS = 33;
const SLOW_FRAME_MS_INTEGRATED = 22;

/*
 * "Calm" holds the hero's looping animations still for the rest of the browser session. Without GPU
 * compositing (no hardware WebGL is the telltale) or with frames measured under ~30 fps, those
 * full-screen layers are repainted on the CPU every frame and make the whole page lag.
 */
let calmNow: boolean | undefined;
const calmListeners = new Set<() => void>();
function subscribeCalm(listener: () => void) {
  calmListeners.add(listener);
  return () => calmListeners.delete(listener);
}
function readCalm() {
  if (calmNow === undefined) {
    let stored = false;
    try {
      stored = sessionStorage.getItem(CALM_KEY) === "1";
    } catch {}
    calmNow = stored || !webglAvailable();
  }
  return calmNow;
}
function becomeCalm() {
  calmNow = true;
  try {
    sessionStorage.setItem(CALM_KEY, "1");
  } catch {}
  for (const listener of calmListeners) listener();
}

/** The Flashy hero's frame: feeds pointer position to CSS (`--mx`/`--my`, -1..1) for parallax when full motion is on. */
export function FlashyStage({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const motion = useMotionLevel();
  const calm = useSyncExternalStore(subscribeCalm, readCalm, () => false);

  useEffect(() => {
    const stage = ref.current;
    if (!stage) return;
    let visible = true;
    let watching = false;
    let frame = 0;
    let delay: ReturnType<typeof setTimeout> | undefined;
    const watch = createSlowFrameWatch(becomeCalm, integratedGpu() ? SLOW_FRAME_MS_INTEGRATED : SLOW_FRAME_MS);
    const sample = (now: number) => {
      frame = 0;
      watch.tick(now);
      if (calmNow || watch.fastWindows >= WATCH_FAST_WINDOWS) {
        watching = false;
        return;
      }
      if (visible && !document.hidden) frame = requestAnimationFrame(sample);
    };
    const update = () => {
      const paused = calm || !visible || document.hidden;
      stage.toggleAttribute("data-fh-paused", paused);
      if (!paused && watching && !frame && !delay) frame = requestAnimationFrame(sample);
    };
    if (!calm && motion !== "off") {
      watching = true;
      delay = setTimeout(() => {
        delay = undefined;
        update();
      }, WATCH_DELAY_MS);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      update();
    });
    observer.observe(stage);
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      clearTimeout(delay);
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      stage.removeAttribute("data-fh-paused");
    };
  }, [calm, motion]);

  const parallax = motion === "full" && !calm;
  useEffect(() => {
    const stage = ref.current;
    if (!stage || !parallax || !window.matchMedia("(pointer: fine)").matches) return;
    let frame = 0;
    let x = 0;
    let y = 0;
    let inside = false;
    const layers = [...stage.querySelectorAll<HTMLElement>(".fh-wall, .fh-fan > .home-fan")];
    const apply = () => {
      frame = 0;
      const rect = inside ? stage.getBoundingClientRect() : null;
      const mx = rect?.width ? Math.max(-1, Math.min(1, ((x - rect.left) / rect.width) * 2 - 1)) : 0;
      const my = rect?.height ? Math.max(-1, Math.min(1, ((y - rect.top) / rect.height) * 2 - 1)) : 0;
      for (const layer of layers) {
        layer.style.setProperty("--fh-mx", mx.toFixed(3));
        layer.style.setProperty("--fh-my", my.toFixed(3));
      }
    };
    const onMove = (event: PointerEvent) => {
      inside = true;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const onLeave = () => {
      inside = false;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
      for (const layer of layers) {
        layer.style.removeProperty("--fh-mx");
        layer.style.removeProperty("--fh-my");
      }
    };
  }, [parallax]);

  return (
    <div ref={ref} className={className} data-parallax={parallax || undefined}>
      {children}
    </div>
  );
}

const REACTIVE = '.home-section :is(.poster-card, [class~="group/collection"])';

/**
 * Home's wrapper. In Flashy mode with full motion, the card under the pointer gets `--tx`/`--ty`
 * (-1..1) for its tilt and `--gx`/`--gy` (px) for its light; one listener serves every section.
 */
export function FlashyScope({ flashy, style, children }: { flashy: boolean; style: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const motion = useMotionLevel();

  useEffect(() => {
    const root = ref.current;
    if (!root || !flashy || motion !== "full" || !window.matchMedia("(pointer: fine)").matches) return;
    let active: HTMLElement | null = null;
    let frame = 0;
    let point = { x: 0, y: 0 };
    const release = () => {
      if (!active) return;
      for (const name of ["--tx", "--ty", "--gx", "--gy"]) active.style.removeProperty(name);
      delete active.dataset.spot;
      active = null;
    };
    const apply = () => {
      frame = 0;
      if (!active) return;
      // The rect includes the current tilt, which is small enough not to matter.
      const rect = active.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (point.x - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (point.y - rect.top) / rect.height));
      active.style.setProperty("--tx", (x * 2 - 1).toFixed(3));
      active.style.setProperty("--ty", (y * 2 - 1).toFixed(3));
      active.style.setProperty("--gx", `${(x * rect.width).toFixed(1)}px`);
      active.style.setProperty("--gy", `${(y * rect.height).toFixed(1)}px`);
    };
    const onMove = (event: PointerEvent) => {
      const card = event.target instanceof Element ? event.target.closest<HTMLElement>(REACTIVE) : null;
      if (card !== active) {
        release();
        active = card;
        if (active) active.dataset.spot = "";
      }
      point = { x: event.clientX, y: event.clientY };
      if (active && !frame) frame = requestAnimationFrame(apply);
    };
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerleave", release);
    return () => {
      cancelAnimationFrame(frame);
      release();
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", release);
    };
  }, [flashy, motion]);

  return (
    <div ref={ref} className={flashy ? "flashy-home" : undefined} data-home-style={style}>
      {children}
    </div>
  );
}
