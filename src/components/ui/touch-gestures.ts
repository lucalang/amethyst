"use client";

import { useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** A short buzz where the device supports it (Android); silently nothing elsewhere. */
export function haptic(ms = 10) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Some browsers throw when vibration isn't allowed.
  }
}

const MOVE_TOLERANCE = 10;

/**
 * Long-press on touch screens. Moving the finger cancels it; once it fires, the click that
 * follows (which would open a link) is swallowed. Mouse and keyboard are never affected.
 */
export function useLongPress(onLongPress: () => void, { delay = 450, enabled = true }: { delay?: number; enabled?: boolean } = {}) {
  const timer = useRef<number | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const cancel = () => {
    window.clearTimeout(timer.current);
    start.current = null;
  };

  return {
    onPointerDown: (event: PointerEvent) => {
      if (!enabled || event.pointerType !== "touch" || event.isPrimary === false) return;
      fired.current = false;
      start.current = { x: event.clientX, y: event.clientY };
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        fired.current = true;
        start.current = null;
        haptic();
        onLongPress();
      }, delay);
    },
    onPointerMove: (event: PointerEvent) => {
      if (!start.current) return;
      if (Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > MOVE_TOLERANCE) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (event: MouseEvent) => {
      // Android's own long-press menu (copy link, open in new tab) would cover ours.
      if (enabled && (fired.current || start.current)) event.preventDefault();
    },
    onClickCapture: (event: MouseEvent) => {
      if (!fired.current) return;
      fired.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

/**
 * Horizontal swipe on touch screens with an action past `threshold` pixels in each direction.
 * Vertical scrolling stays with the browser (`touch-action: pan-y` on the element).
 */
export function useSwipe({
  onSwipeLeft,
  onSwipeRight,
  threshold = 88,
  enabled = true,
}: {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  threshold?: number;
  enabled?: boolean;
}) {
  const [offset, setOffset] = useState(0);
  const gesture = useRef<{ x: number; y: number; swiping: boolean; armed: boolean } | null>(null);
  const swallowClick = useRef(false);

  const reset = () => {
    gesture.current = null;
    setOffset(0);
  };

  const bind = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!enabled || event.pointerType !== "touch" || !event.isPrimary) return;
      // Dragging to reorder (and other gestures) keep their own handles.
      if ((event.target as Element).closest("[data-drag-handle], [data-no-swipe]")) return;
      gesture.current = { x: event.clientX, y: event.clientY, swiping: false, armed: false };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const current = gesture.current;
      if (!current) return;
      const dx = event.clientX - current.x;
      const dy = event.clientY - current.y;
      if (!current.swiping) {
        if (Math.abs(dy) > MOVE_TOLERANCE && Math.abs(dy) > Math.abs(dx)) {
          gesture.current = null;
          return;
        }
        if (Math.abs(dx) < MOVE_TOLERANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        current.swiping = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      const allowed = (dx > 0 && onSwipeRight) || (dx < 0 && onSwipeLeft) ? dx : dx / 6;
      const next = Math.max(-threshold * 1.6, Math.min(threshold * 1.6, allowed));
      const armed = Math.abs(next) >= threshold;
      if (armed !== current.armed) {
        current.armed = armed;
        if (armed) haptic(8);
      }
      setOffset(next);
    },
    onPointerUp: () => {
      const current = gesture.current;
      if (current?.swiping) {
        swallowClick.current = true;
        if (offset >= threshold) onSwipeRight?.();
        else if (offset <= -threshold) onSwipeLeft?.();
      }
      reset();
    },
    onPointerCancel: reset,
    onClickCapture: (event: MouseEvent) => {
      if (!swallowClick.current) return;
      swallowClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };

  return { offset, armed: Math.abs(offset) >= threshold, progress: Math.min(1, Math.abs(offset) / threshold), bind };
}
