"use client";

import { useEffect, useSyncExternalStore } from "react";
import { IntentLink as Link } from "./intent-link";
import { Megaphone, Play } from "lucide-react";
import { PREVIEW_INTRO_EVENT } from "@/components/layout/opening-intro";
import { useSettings } from "@/components/layout/settings-context";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

const SEEN_KEY = "archive:whats-new-seen";
const SEEN_EVENT = "archive:whats-new-seen";

function readSeen(latestId: string): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return latestId;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SEEN_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SEEN_EVENT, onChange);
  };
}

/** True when this device hasn't opened the latest update yet. False during server rendering. */
export function useUnread(latestId: string) {
  return useSyncExternalStore(
    subscribe,
    () => readSeen(latestId) !== latestId,
    () => false,
  );
}

/** Account menu entry for the update log, marked while there is something unread. */
export function WhatsNewItem({ unread }: { unread: boolean }) {
  return (
    <DropdownMenuItem asChild>
      <Link href="/whats-new">
        <Megaphone aria-hidden /> What’s New
        {unread ? <span className="ml-auto rounded-full bg-rose/15 px-2 text-[11px] leading-5 font-semibold text-rose">New</span> : null}
      </Link>
    </DropdownMenuItem>
  );
}

/** Marks the latest update as seen on this device once the log has been opened. */
export function MarkUpdatesSeen({ latestId }: { latestId: string }) {
  useEffect(() => {
    try {
      localStorage.setItem(SEEN_KEY, latestId);
    } catch {
      return;
    }
    window.dispatchEvent(new Event(SEEN_EVENT));
  }, [latestId]);
  return null;
}

/** Plays the opening animation once, without changing the frequency or counting as today's showing. */
export function PreviewIntroButton() {
  const { motion } = useSettings();
  const off = motion === "off";
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={off}
      title={off ? "Animations are turned off in Customization → Appearance" : undefined}
      onClick={() => window.dispatchEvent(new Event(PREVIEW_INTRO_EVENT))}
      className="h-8 gap-1.5"
    >
      <Play aria-hidden className="size-3.5" />
      Preview animation
    </Button>
  );
}
