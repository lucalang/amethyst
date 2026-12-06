"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/components/workspace/client-utils";
import { isMac, isTypingTarget } from "@/lib/shortcuts";

export type UndoOffer = {
  /** What just happened, e.g. "Moved “Zelda” to Games". */
  message: string;
  description?: React.ReactNode;
  /** Reverses the action; throws when it can't (the message is shown). */
  undo: () => Promise<unknown>;
  /** Shown once the undo worked. */
  undoneMessage?: string;
};

type Entry = UndoOffer & { id: number; at: number; state: "ready" | "running" | "done" };

/** Undo stays available this long (newest first through Ctrl/⌘+Z), for at most this many actions. */
const KEEP_MS = 10 * 60_000;
const MAX_ENTRIES = 20;
const TOAST_MS = 8_000;
/** One toast at a time: a newer action replaces the offer for the previous one. */
const TOAST_ID = "archive-undo";

let entries: Entry[] = [];
let sequence = 0;

function live(now = Date.now()) {
  entries = entries.filter((entry) => entry.state === "ready" && now - entry.at < KEEP_MS);
  return entries;
}

async function run(entry: Entry) {
  if (entry.state !== "ready") return;
  entry.state = "running";
  entries = entries.filter((other) => other !== entry);
  toast.loading("Undoing…", { id: TOAST_ID, description: entry.message, action: undefined, duration: Infinity });
  try {
    await entry.undo();
    entry.state = "done";
    toast.success(entry.undoneMessage ?? "Undone", { id: TOAST_ID, description: undefined, action: undefined, duration: 4_000 });
  } catch (error) {
    entry.state = "done";
    toast.error("Couldn’t undo that", { id: TOAST_ID, description: errorMessage(error), action: undefined, duration: 8_000 });
  }
}

/** Offer to reverse something that just happened: a toast with Undo, and Ctrl/⌘+Z while it is recent. */
export function offerUndo(offer: UndoOffer) {
  const entry: Entry = { ...offer, id: ++sequence, at: Date.now(), state: "ready" };
  entries = [...live(), entry].slice(-MAX_ENTRIES);
  const shortcut = isMac() ? "⌘Z" : "Ctrl+Z";
  toast.success(offer.message, {
    id: TOAST_ID,
    description: (
      <>
        {offer.description}
        <span className="sr-only"> Choose Undo or press {shortcut} to reverse it.</span>
      </>
    ),
    duration: TOAST_MS,
    action: { label: "Undo", onClick: () => void run(entry) },
  });
}

/** Reverse the most recent action that can still be undone. */
export function undoLatest(): boolean {
  const entry = live().at(-1);
  if (!entry) return false;
  void run(entry);
  return true;
}

/**
 * The key labelled Z in the active layout (QWERTZ, AZERTY, Dvorak…), like the browser's own undo.
 * Layouts without Latin letters fall back to the key in the Z position.
 */
function isUndoKey(event: KeyboardEvent): boolean {
  const key = event.key.length === 1 ? event.key.toLowerCase() : "";
  return /^[a-z]$/.test(key) ? key === "z" : event.code === "KeyZ";
}

/** Ctrl/⌘+Z outside text fields undoes the latest action (text fields keep their own undo). */
export function UndoShortcut() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      if (!isUndoKey(event) || event.shiftKey || event.altKey) return;
      if (!(isMac() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)) return;
      const target = event.target;
      if (isTypingTarget(target)) return;
      if (target instanceof Element && target.closest("[data-arcade-game], [data-shortcut-recorder]")) return;
      // Open dialogs and immersive views own the keyboard.
      if (document.querySelector("[role='dialog'], [role='alertdialog'], [data-immersive]")) return;
      if (!undoLatest()) {
        if (live().length === 0) toast.message("Nothing to undo", { id: TOAST_ID, description: undefined, action: undefined, duration: 2_500 });
        return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  return null;
}
