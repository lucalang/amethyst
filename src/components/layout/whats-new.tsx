"use client";

import { useEffect, useSyncExternalStore } from "react";
import { IntentLink as Link } from "./intent-link";
import { Megaphone, Play } from "lucide-react";
import { PREVIEW_INTRO_EVENT } from "@/components/layout/opening-intro";
import { useSettings } from "@/components/layout/settings-context";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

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
function useUnread(latestId: string) {
  return useSyncExternalStore(
    subscribe,
    () => readSeen(latestId) !== latestId,
    () => false,
  );
}

/** The top bar's update log button, dotted while there is something unread. */
export function WhatsNewButton({ latestId }: { latestId: string }) {
  const unread = useUnread(latestId);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="ghost" size="icon" className="relative shrink-0">
          <Link href="/whats-new" aria-label={unread ? "What’s New (new update)" : "What’s New"}>
            <Megaphone aria-hidden />
            {unread ? <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-rose ring-2 ring-background" /> : null}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">What’s New</TooltipContent>
    </Tooltip>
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
