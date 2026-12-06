"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ArrowRight, FileText } from "lucide-react";
import { QuickCaptureForm, readCaptureMode } from "@/components/capture/quick-capture";
import { useHydrated } from "@/components/workspace/client-utils";
import type { QuickNoteSummary } from "@/lib/validation/quick-notes";

const stamp = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Home's Quick Notes: capture a thought (or To Do tasks) and jump back into recent notes. */
export function QuickNotesPanel({ notes }: { notes: QuickNoteSummary[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Capture reads unsaved text from this device, so it starts once the page is in the browser.
  const hydrated = useHydrated();

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-6">
      <div className="flex min-w-0 flex-col rounded-xl border border-white/[0.08] bg-surface/40 p-3 shadow-[inset_0_1px_0_rgb(var(--ink-rgb)/0.04)] focus-within:border-amethyst/45 focus-within:shadow-[0_18px_44px_-30px_rgb(var(--accent-rgb)/0.9)]">
        {hydrated ? (
          <QuickCaptureForm
            place="home"
            initialMode={readCaptureMode()}
            className="flex-1"
            onSaved={(saved) => {
              if (saved === "note") startTransition(() => router.refresh());
            }}
          />
        ) : (
          <div aria-hidden className="min-h-52 flex-1" />
        )}
      </div>

      <div className="flex min-w-0 flex-col">
        <h3 className="mb-1.5 px-1 text-xs font-semibold tracking-[0.14em] text-muted-foreground">Recent notes</h3>
        {notes.length ? (
          <ul aria-label="Recent quick notes" className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
            {notes.map((note) => (
              <li key={note.id}>
                <Link
                  href={`/notes/${note.id}`}
                  className="group/note flex min-w-0 items-center gap-3 px-2 py-2.5 transition-colors outline-none hover:bg-foreground/[0.035] focus-visible:bg-foreground/[0.045] focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <FileText aria-hidden className="size-4 shrink-0 text-amethyst/80" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm transition-colors group-hover/note:text-amethyst">{note.name}</span>
                    {note.snippet ? <span className="block truncate text-xs text-muted-foreground">{note.snippet}</span> : null}
                  </span>
                  <time dateTime={note.updatedAt} suppressHydrationWarning className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                    {stamp.format(new Date(note.updatedAt))}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed border-white/[0.1] px-4 py-3.5 text-sm text-muted-foreground">No quick notes yet. Anything you capture lands here.</p>
        )}
        <Link
          href="/notes"
          className="mt-3 inline-flex items-center gap-1.5 self-start rounded-md px-1 text-sm font-medium text-foreground/85 outline-none hover:text-amethyst focus-visible:ring-2 focus-visible:ring-ring"
        >
          Open Quick Notes <ArrowRight aria-hidden className="size-4 text-amethyst" />
        </Link>
      </div>
    </div>
  );
}
