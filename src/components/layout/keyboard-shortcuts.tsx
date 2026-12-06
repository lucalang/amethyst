"use client";

import { useEffect, useEffectEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { collectionPath, type LibraryCategory } from "@/lib/collections";
import { SHORTCUT_ACTIONS, type ShortcutAction } from "@/lib/preferences";
import { FOCUS_SEARCH_KEY, OPEN_CAPTURE_EVENT, OPEN_PALETTE_EVENT, WORKSPACE_ACTIONS, WORKSPACE_SHORTCUT_EVENT, isTypingTarget, shortcutFromEvent, worksWhileTyping } from "@/lib/shortcuts";
import { useCurrentCollectionId } from "./current-collection";
import { useSettings } from "./settings-context";

/** Global keyboard shortcuts, as configured in Settings → Shortcuts. */
export function KeyboardShortcuts({ collections }: { collections: LibraryCategory[] }) {
  const { shortcuts } = useSettings();
  const router = useRouter();
  const currentId = useCurrentCollectionId(collections);

  /** The collection being viewed (or the entry's collection), else the first one. */
  function currentCollection() {
    return collections.find((collection) => collection.id === currentId) ?? collections[0];
  }

  function run(action: ShortcutAction) {
    // Tasks is its own workspace: shortcuts search or add tasks there and never create archive files.
    if (document.querySelector("[data-tasks-app]")) {
      const target = document.getElementById(action === "search" ? "tasks-search" : "tasks-quick-add");
      if (action !== "toggleExplorer" && action !== "newFolder" && target instanceof HTMLElement) {
        target.focus();
        if (target instanceof HTMLInputElement) target.select();
      }
      return;
    }
    if (WORKSPACE_ACTIONS.includes(action)) {
      const event = new CustomEvent(WORKSPACE_SHORTCUT_EVENT, { detail: action, cancelable: true });
      if (window.dispatchEvent(event)) toast.info("Open an entry to use this shortcut.");
      return;
    }
    if (action === "search") {
      const input = document.getElementById("library-search");
      if (input instanceof HTMLInputElement) {
        input.focus();
        input.select();
        return;
      }
    }
    const collection = currentCollection();
    if (!collection) {
      toast.info("Create a collection first.");
      return;
    }
    if (action === "search") {
      try {
        sessionStorage.setItem(FOCUS_SEARCH_KEY, "1");
      } catch {}
      router.push(collectionPath(collection));
    } else {
      router.push(`${collectionPath(collection)}/new`);
    }
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.repeat) return;
    if (event.target instanceof Element && event.target.closest("[data-shortcut-recorder]")) return;
    // Showcase and the artwork viewer own the keyboard while they are open.
    if (document.querySelector("[data-immersive]")) return;
    // A focused Arcade game owns the keyboard, so playing never creates files or opens search.
    const target = event.target;
    if (target instanceof Element && target.closest("[data-arcade-game]")) return;
    if ((target === document.body || target === document.documentElement) && document.querySelector("[data-arcade-game]")) return;
    const pressed = shortcutFromEvent(event);
    if (!pressed) return;
    const action = SHORTCUT_ACTIONS.find((candidate) => shortcuts[candidate] === pressed);
    if (!action) return;
    if (isTypingTarget(event.target) && !worksWhileTyping(pressed)) return;
    if (action === "quickCapture") {
      event.preventDefault();
      event.stopPropagation();
      window.dispatchEvent(new CustomEvent(OPEN_CAPTURE_EVENT));
      return;
    }
    if (action === "commandPalette") {
      // Inside the note editor the same keys may be its own (Ctrl/⌘+K inserts a link).
      if (target instanceof Element && target.closest(".cm-editor")) return;
      event.preventDefault();
      event.stopPropagation();
      window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    run(action);
  });

  useEffect(() => {
    // Capture, so a chosen shortcut wins over the editor's own key bindings.
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  return null;
}
