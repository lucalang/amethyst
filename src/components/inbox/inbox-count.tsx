"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/**
 * The number of unclaimed Inbox gifts, shared by every badge. The layout passes the first value; after that
 * one poller (every 60 s while the tab is visible, and on focus) keeps it fresh, and a claim updates it at once.
 */
let count: number | null = null;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function set(next: number) {
  if (next === count) return;
  count = next;
  for (const listener of listeners) listener();
}

export async function refreshInboxCount() {
  try {
    const response = await fetch("/api/inbox/count", { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) return;
    const body = (await response.json()) as { count?: unknown };
    if (typeof body.count === "number") set(body.count);
  } catch {
    // Offline or signed out: keep the last count.
  }
}

/** After a claim, or when the Inbox page loads the full list. */
export const setInboxCount = (next: number) => set(Math.max(0, next));

const onWake = () => {
  if (document.visibilityState === "visible") void refreshInboxCount();
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    timer = setInterval(onWake, 60_000);
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    }
  };
}
const noSubscribe = () => () => {};

/** `initial` is the layout's count; guests (`enabled` false) always read 0. */
export function useInboxCount(initial: number, enabled = true) {
  return useSyncExternalStore(
    enabled ? subscribe : noSubscribe,
    () => (enabled ? (count ?? initial) : 0),
    () => (enabled ? initial : 0),
  );
}

/** The red count: "1", "2" … "9+". Nothing at zero. */
export function InboxBadge({ count: value, className }: { count: number; className?: string }) {
  if (value <= 0) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[11px] leading-none font-bold text-white tabular-nums shadow-[0_0_0_2px_rgb(0_0_0/0.85)]",
        className,
      )}
    >
      {value > 9 ? "9+" : value}
    </span>
  );
}
