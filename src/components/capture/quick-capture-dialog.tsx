"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Loader2, PenLine } from "lucide-react";
import { useSettings } from "@/components/layout/settings-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { OPEN_CAPTURE_EVENT, shortcutParts } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { readCaptureMode, type CaptureMode } from "./capture-mode";

// The form (editor helpers, task lists, image paste) only downloads once quick capture is opened.
const QuickCaptureForm = dynamic(() => import("./quick-capture").then((module) => module.QuickCaptureForm), {
  ssr: false,
  loading: () => (
    <div className="flex h-32 items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
      <Loader2 aria-hidden className="size-4 animate-spin" /> Opening…
    </div>
  ),
});

export function openQuickCapture(mode?: CaptureMode) {
  window.dispatchEvent(new CustomEvent(OPEN_CAPTURE_EVENT, { detail: mode }));
}

/** Quick capture from anywhere: the shortcut, the top bar, the account menu or the command palette open it. */
export function QuickCaptureDialog() {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<{ key: number; mode: CaptureMode }>({ key: 0, mode: "note" });

  useEffect(() => {
    const onOpen = (event: Event) => {
      const wanted = (event as CustomEvent<CaptureMode | undefined>).detail;
      setSession((current) => ({ key: current.key + 1, mode: wanted === "note" || wanted === "task" ? wanted : readCaptureMode() }));
      setOpen(true);
    };
    window.addEventListener(OPEN_CAPTURE_EVENT, onOpen);
    // Fetch the form once the page is idle, so opening is instant without slowing the first load.
    const idle = window.requestIdleCallback?.(() => void import("./quick-capture"), { timeout: 8000 });
    return () => {
      window.removeEventListener(OPEN_CAPTURE_EVENT, onOpen);
      if (idle !== undefined) window.cancelIdleCallback?.(idle);
    };
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="top-3 translate-y-0 gap-3 rounded-xl p-4 sm:top-[14vh] sm:max-w-lg sm:p-5">
        <DialogHeader className="text-left">
          <DialogTitle>Quick capture</DialogTitle>
          <DialogDescription>Write it down now, sort it out later. Unsaved text stays here if you close this.</DialogDescription>
        </DialogHeader>
        {open ? <QuickCaptureForm key={session.key} place="dialog" initialMode={session.mode} autoFocus onSaved={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

/** The top bar's quick capture button. */
export function QuickCaptureButton({ className }: { className?: string }) {
  const { shortcuts } = useSettings();
  const keys = shortcutParts(shortcuts.quickCapture).join(" ");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("shrink-0", className)}
          aria-label="Quick capture"
          aria-keyshortcuts={shortcuts.quickCapture ? shortcuts.quickCapture.replace("Mod", "Control") : undefined}
          onClick={() => openQuickCapture()}
        >
          <PenLine aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">Quick capture{keys ? ` (${keys})` : ""}</TooltipContent>
    </Tooltip>
  );
}
