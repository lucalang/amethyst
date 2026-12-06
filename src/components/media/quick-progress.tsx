"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, use, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CheckCheck, ListChecks, Loader2, NotebookText, RotateCw, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RoundCheck } from "@/components/workspace/round-check";
import { errorMessage } from "@/components/workspace/client-utils";
import { apiFetch } from "@/lib/api-client";
import { entryPath } from "@/lib/collections";
import { progressLabel } from "@/lib/progress/label";
import { quickTotals, type QuickProgress } from "@/lib/progress/quick";
import { cn } from "@/lib/utils";
import { ProgressMeter } from "./progress-meter";

type Target = { entryId: string; title: string };
type QuickProgressContext = { open: (target: Target) => void };

const Context = createContext<QuickProgressContext | null>(null);

/** Opens quick progress for an entry; null outside a library that offers it. */
export function useQuickProgress(): QuickProgressContext | null {
  return use(Context);
}

/**
 * Quick progress for a library: one dialog for all cards that ticks off what counts toward an
 * entry's card progress without opening it. `onTotals` keeps the card in step right away.
 */
export function QuickProgressProvider({ children, onTotals }: { children: ReactNode; onTotals?: (entryId: string, totals: { done: number; total: number }) => void }) {
  const router = useRouter();
  const [target, setTarget] = useState<Target | null>(null);
  const changed = useRef(false);
  const value = useMemo<QuickProgressContext>(() => ({ open: (next) => setTarget(next) }), []);
  return (
    <Context value={value}>
      {children}
      <Dialog
        open={target !== null}
        onOpenChange={(open) => {
          if (open) return;
          setTarget(null);
          // Sorting by activity and other server-side details catch up once the dialog closes.
          if (changed.current) router.refresh();
          changed.current = false;
        }}
      >
        <DialogContent className="flex max-h-[min(40rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          {target ? (
            <QuickProgressBody
              key={target.entryId}
              target={target}
              onChanged={(totals) => {
                changed.current = true;
                onTotals?.(target.entryId, totals);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Context>
  );
}

function QuickProgressBody({ target, onChanged }: { target: Target; onChanged: (totals: { done: number; total: number }) => void }) {
  const query = useQuery({
    queryKey: ["quick-progress", target.entryId],
    queryFn: () => apiFetch<QuickProgress>(`/api/entries/${target.entryId}/progress`),
    staleTime: 0,
    gcTime: 0,
    retry: 1,
  });
  // Ticks made here, layered over what the server sent.
  const [edited, setData] = useState<QuickProgress | null>(null);
  const data = edited ?? query.data ?? null;
  const error = query.error ? errorMessage(query.error) : null;
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const [showDone, setShowDone] = useState(false);
  const [celebrate, setCelebrate] = useState<string | null>(null);
  const chain = useRef<Promise<unknown>>(Promise.resolve());

  function apply(current: QuickProgress, itemId: string, checked: boolean): QuickProgress {
    const item = current.items.find((candidate) => candidate.id === itemId);
    if (!item || item.checked === checked) return current;
    return {
      ...current,
      items: current.items.map((candidate) => (candidate.id === itemId ? { ...candidate, checked } : candidate)),
      files: current.files.map((file) => (file.id === item.fileId ? { ...file, checked: file.checked + (checked ? 1 : -1) } : file)),
    };
  }

  function toggle(itemId: string, checked: boolean) {
    if (!data || pending.has(itemId)) return;
    const next = apply(data, itemId, checked);
    setData(next);
    setPending((current) => new Set(current).add(itemId));
    if (checked) setCelebrate(itemId);
    // One request at a time, in order, so quick taps can't arrive out of order.
    const request = chain.current.then(() => apiFetch(`/api/items/${itemId}`, { method: "PATCH", json: { checked } }));
    chain.current = request.catch(() => undefined);
    request
      .then(() => onChanged(quickTotals(next)))
      .catch((saveError: unknown) => {
        setData((current) => (current ? apply(current, itemId, !checked) : current));
        const label = data.items.find((item) => item.id === itemId)?.label ?? "Task";
        toast.error(`“${label}” not saved`, { description: errorMessage(saveError) });
      })
      .finally(() =>
        setPending((current) => {
          const rest = new Set(current);
          rest.delete(itemId);
          return rest;
        }),
      );
  }

  const href = data ? entryPath({ id: data.entry.id, slug: data.entry.slug }) : null;
  const label = progressLabel(data?.entry.progressLabel);
  const totals = data ? quickTotals(data) : null;
  const checklists = data?.files.filter((file) => file.kind === "checklist") ?? [];
  const notes = data?.files.filter((file) => file.kind === "note" && file.total > 0) ?? [];
  const open = data?.items.filter((item) => !item.checked) ?? [];
  const doneCount = (data?.items.length ?? 0) - open.length;
  const next = open[0];

  return (
    <>
      <DialogHeader className="border-b border-white/[0.07] p-4 pr-12 text-left">
        <DialogTitle className="truncate">{target.title}</DialogTitle>
        <DialogDescription>Tick off what counts toward this entry’s progress.</DialogDescription>
        {totals ? (
          <div className="pt-2" aria-live="polite">
            <ProgressMeter done={totals.done} total={totals.total || null} label={label} />
          </div>
        ) : null}
      </DialogHeader>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {error ? (
          <div role="alert" className="flex flex-col items-center gap-3 py-6 text-center">
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 px-3" disabled={query.isFetching} onClick={() => void query.refetch()}>
              <RotateCw aria-hidden /> Try again
            </Button>
          </div>
        ) : !data ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground" role="status">
            <Loader2 aria-hidden className="size-4 animate-spin" /> Loading progress…
          </div>
        ) : data.files.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <ListChecks aria-hidden className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Nothing counts toward progress yet</p>
            <p className="max-w-xs text-sm text-muted-foreground">Add a checklist to this entry, or let a note’s tasks count, to track progress here.</p>
          </div>
        ) : (
          <div className="space-y-5">
            {checklists.length ? (
              open.length === 0 && doneCount > 0 && !showDone ? (
                <p className="flex items-center gap-2 rounded-md border border-amethyst/30 bg-amethyst/[0.08] px-3 py-2.5 text-sm">
                  <CheckCheck aria-hidden className="size-4 text-amethyst" /> Every checklist task is done.
                </p>
              ) : (
                checklists.map((file) => {
                  const fileItems = data.items.filter((item) => item.fileId === file.id && (showDone || !item.checked || pending.has(item.id) || celebrate === item.id));
                  if (!fileItems.length) return null;
                  return (
                    <section key={file.id} aria-label={file.name} className="space-y-1">
                      {checklists.length > 1 ? (
                        <h3 className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                          <span className="truncate">{file.name}</span>
                          <span className="shrink-0 tabular-nums">{file.checked}/{file.total}</span>
                        </h3>
                      ) : null}
                      <ul className="divide-y divide-white/[0.05]">
                        {fileItems.map((item) => (
                          <li key={item.id} className="flex min-h-11 items-center gap-3 py-1.5">
                            <RoundCheck
                              checked={item.checked}
                              onCheckedChange={(checked) => toggle(item.id, checked)}
                              label={item.checked ? `Mark “${item.label}” as not done` : `Mark “${item.label}” as done`}
                              celebrate={celebrate === item.id && item.checked}
                            />
                            <span className={cn("min-w-0 flex-1 text-sm break-words", item.checked && "text-muted-foreground line-through decoration-white/30")}>{item.label}</span>
                            {item.starred ? <Star aria-label="Important" className="size-3.5 shrink-0 fill-current text-amber-300" /> : null}
                            {pending.has(item.id) ? <Loader2 aria-label="Saving" className="size-3.5 shrink-0 animate-spin text-muted-foreground" /> : null}
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })
              )
            ) : null}
            {data.truncated ? <p className="text-xs text-muted-foreground">Only the first tasks are shown here. Open the entry to see all of them.</p> : null}
            {notes.length ? (
              <section aria-label="Tasks in notes" className="space-y-1.5">
                <h3 className="text-xs font-medium text-muted-foreground">Tasks in notes</h3>
                <ul className="grid gap-1">
                  {notes.map((note) => (
                    <li key={note.id}>
                      <Link
                        href={`${href}?file=${note.id}`}
                        className="flex min-h-10 items-center gap-2.5 rounded-md px-2 text-sm transition-colors outline-none hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <NotebookText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">{note.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{note.checked}/{note.total}</span>
                        <ArrowUpRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </div>

      {data ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] p-3">
          {doneCount > 0 ? (
            <Button variant="ghost" size="sm" className="h-9 px-2.5 text-muted-foreground" aria-pressed={showDone} onClick={() => setShowDone((value) => !value)}>
              {showDone ? "Hide done" : `Show done (${doneCount})`}
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {href ? (
              <Button asChild variant="outline" className="h-9 gap-1.5 px-3">
                <Link href={href}>
                  <ArrowUpRight aria-hidden /> Open entry
                </Link>
              </Button>
            ) : null}
            {next ? (
              <Button className="h-9 max-w-[14rem] gap-1.5 px-3" disabled={pending.has(next.id)} onClick={() => toggle(next.id, true)} title={`Mark “${next.label}” as done`}>
                <CheckCheck aria-hidden /> <span className="truncate">Tick next</span>
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Opens quick progress from a cover; shown on hover (always on touch screens). */
export function QuickProgressButton({ entryId, title }: { entryId: string; title: string }) {
  const quick = useQuickProgress();
  if (!quick) return null;
  return (
    <button
      type="button"
      aria-label={`Update progress: ${title}`}
      title="Update progress"
      onClick={() => quick.open({ entryId, title })}
      className="quick-progress-button poster-pin absolute top-2 right-2 z-[3] grid size-8 place-items-center rounded-md border border-white/15 bg-black/65 text-white/85 opacity-0 backdrop-blur-sm transition-[opacity,color,border-color,scale] duration-200 outline-none group-hover:opacity-100 hover:border-amethyst/60 hover:text-amethyst focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-amethyst active:scale-90 pointer-coarse:size-9 pointer-coarse:opacity-100"
    >
      <ListChecks aria-hidden className="size-4" />
    </button>
  );
}
