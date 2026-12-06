"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { useSettings } from "@/components/layout/settings-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { LibraryCategory } from "@/lib/collections";
import { OPEN_PALETTE_EVENT, shortcutParts } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

// The index of places (every game, shop and section) only loads once the palette is opened.
const PaletteBody = dynamic(() => import("./command-palette-body"), {
  ssr: false,
  loading: () => (
    <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
      <Loader2 aria-hidden className="size-4 animate-spin" /> Opening…
    </div>
  ),
});

/** Opens the command palette (search button in the top bar). */
export function CommandPaletteButton({ className }: { className?: string }) {
  const { shortcuts } = useSettings();
  const keys = shortcutParts(shortcuts.commandPalette).join(" ");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("shrink-0", className)}
          aria-label="Search and commands"
          aria-keyshortcuts={shortcuts.commandPalette ? shortcuts.commandPalette.replace("Mod", "Control") : undefined}
          onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
        >
          <Search aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">Search and commands{keys ? ` (${keys})` : ""}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The command palette: one search box for entries, collections, every place in the app, quick
 * notes, To Do lists and tasks, settings and commands. What it lists is set in Settings →
 * Command palette; it opens with the shortcut from Settings → Shortcuts.
 */
export function CommandPalette({ collections, admin }: { collections: LibraryCategory[]; admin: boolean }) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);

  useEffect(() => {
    const onOpen = () => {
      setSession((value) => value + 1);
      setOpen(true);
    };
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton={false}
        className="top-3 flex max-h-[min(36rem,calc(100dvh-1.5rem))] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:top-[12vh] sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        <DialogDescription className="sr-only">Type to find entries, collections, places, notes, lists, tasks and settings. Use the arrow keys to choose and Enter to open.</DialogDescription>
        {open ? <PaletteBody key={session} collections={collections} admin={admin} onClose={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
