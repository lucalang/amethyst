"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, Dices, ListChecks, RotateCcw, Shuffle, Tag } from "lucide-react";
import { useLibrary } from "@/components/media/library-view";
import { useQuickProgress } from "@/components/media/quick-progress";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { readLocal, writeLocal } from "@/components/workspace/client-utils";
import type { Category } from "@/lib/categories";
import { entryPath } from "@/lib/collections";
import { entryProgress, entryState, type LibraryEntry, type LibraryState } from "@/lib/progress/library";
import { cn } from "@/lib/utils";
import { MediaImage } from "./media-image";
import { ProgressMeter } from "./progress-meter";

const STATUS: Record<LibraryState, string> = { not_started: "Not started", in_progress: "In progress", completed: "Completed" };
const STATES: LibraryState[] = ["not_started", "in_progress", "completed"];

/** What a random pick may choose from; remembered per collection on this device. */
type PickRules = {
  /** "filters": only what the library shows right now; "all": the whole collection. */
  source: "filters" | "all";
  states: LibraryState[];
  /** Only entries with at least one of these labels (empty = any). */
  include: string[];
  /** Never entries with any of these labels. */
  exclude: string[];
  artworkOnly: boolean;
  skipPinned: boolean;
};
const DEFAULT_RULES: PickRules = { source: "filters", states: ["not_started", "in_progress"], include: [], exclude: [], artworkOnly: false, skipPinned: false };
const rulesKey = (collectionId: string) => `archive:random-pick:${collectionId}`;

function readRules(collectionId: string): PickRules {
  try {
    const saved = JSON.parse(readLocal(rulesKey(collectionId)) ?? "null") as Partial<PickRules> | null;
    if (!saved || typeof saved !== "object") return DEFAULT_RULES;
    const ids = (value: unknown) => (Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : []);
    return {
      source: saved.source === "all" ? "all" : "filters",
      states: Array.isArray(saved.states) ? STATES.filter((state) => saved.states!.includes(state)) : DEFAULT_RULES.states,
      include: ids(saved.include),
      exclude: ids(saved.exclude),
      artworkOnly: saved.artworkOnly === true,
      skipPinned: saved.skipPinned === true,
    };
  } catch {
    return DEFAULT_RULES;
  }
}

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

function matches(entry: LibraryEntry, rules: PickRules): boolean {
  if (!rules.states.includes(entryState(entry.summary))) return false;
  if (rules.include.length && !entry.categoryIds.some((id) => rules.include.includes(id))) return false;
  if (rules.exclude.some((id) => entry.categoryIds.includes(id))) return false;
  if (rules.artworkOnly && !entry.coverUrl) return false;
  if (rules.skipPinned && entry.pinned) return false;
  return true;
}

/**
 * Picks a random entry. What can be picked (the current filters or the whole collection, which
 * progress, which labels, artwork, pinned) is set in the dialog and remembered per collection.
 * Another goes through every candidate once before repeating.
 */
export function RandomPickButton({ collectionId, categories, className }: { collectionId: string; categories: Category[]; className?: string }) {
  const { all, visible, total } = useLibrary();
  const quick = useQuickProgress();
  const rulesId = useId();
  const [open, setOpen] = useState(false);
  const [rules, setRulesState] = useState<PickRules>(DEFAULT_RULES);
  const [showRules, setShowRules] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [position, setPosition] = useState(0);

  const known = useMemo(() => new Set(categories.map((category) => category.id)), [categories]);
  const labelNames = useMemo(() => Object.fromEntries(categories.map((category) => [category.id, category.name])), [categories]);
  // Labels deleted since the rules were saved are ignored.
  const effective = useMemo<PickRules>(
    () => ({ ...rules, include: rules.include.filter((id) => known.has(id)), exclude: rules.exclude.filter((id) => known.has(id)) }),
    [rules, known],
  );
  const pool = useMemo(() => (effective.source === "filters" ? visible : all).filter((entry) => matches(entry, effective)), [effective, visible, all]);
  if (total === 0) return null;

  const byId = new Map(pool.map((entry) => [entry.id, entry]));
  const remaining = order.slice(position).filter((id) => byId.has(id));
  const entry = remaining.length ? byId.get(remaining[0]) : undefined;
  const filtered = visible.length < total;

  function reshuffle(candidates: LibraryEntry[], avoid?: string) {
    const fresh = shuffled(candidates.map((item) => item.id));
    if (fresh.length > 1 && fresh[0] === avoid) [fresh[0], fresh[1]] = [fresh[1], fresh[0]];
    setOrder(fresh);
    setPosition(0);
  }

  function setRules(next: PickRules) {
    setRulesState(next);
    writeLocal(rulesKey(collectionId), JSON.stringify(next));
    const source = next.source === "filters" ? visible : all;
    reshuffle(source.filter((item) => matches(item, { ...next, include: next.include.filter((id) => known.has(id)), exclude: next.exclude.filter((id) => known.has(id)) })));
  }

  function start() {
    const saved = readRules(collectionId);
    setRulesState(saved);
    const source = saved.source === "filters" ? visible : all;
    reshuffle(source.filter((item) => matches(item, { ...saved, include: saved.include.filter((id) => known.has(id)), exclude: saved.exclude.filter((id) => known.has(id)) })));
    setOpen(true);
  }

  function another() {
    const next = order.findIndex((id, index) => index > position && byId.has(id));
    if (next >= 0) setPosition(next);
    else reshuffle(pool, entry?.id);
  }

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  const changed = JSON.stringify(rules) !== JSON.stringify(DEFAULT_RULES);
  const progress = entry ? entryProgress(entry) : null;
  const labels = entry ? entry.categoryIds.flatMap((id) => labelNames[id] ?? []) : [];
  const labelSummary = (ids: string[], none: string) =>
    ids.length === 0 ? none : ids.length <= 2 ? ids.map((id) => labelNames[id]).join(", ") : `${ids.length} labels`;

  return (
    <>
      <Button variant="outline" className={cn("h-10 gap-2 px-3.5", className)} onClick={start} title="Let Amethyst pick an entry for you">
        <Dices aria-hidden /> Random
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Random pick</DialogTitle>
            <DialogDescription aria-live="polite">
              {pool.length === 0
                ? "Nothing can be picked with these settings."
                : `From ${pool.length.toLocaleString("en")} ${pool.length === 1 ? "entry" : "entries"}${effective.source === "filters" && filtered ? " matching your filters" : ""}.`}
            </DialogDescription>
          </DialogHeader>

          {entry && progress ? (
            <div key={entry.id} className="enter flex gap-4">
              <div className={cn("relative w-24 shrink-0 overflow-hidden rounded-md border border-border bg-surface sm:w-28", entry.coverShape === "square" ? "aspect-square" : "aspect-[2/3]")}>
                <MediaImage src={entry.coverUrl} alt="" sizes="112px" fallbackLabel={entry.title} />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-lg leading-snug font-semibold break-words">{entry.title}</p>
                {labels.length ? <p className="text-xs font-medium text-amethyst/85">{labels.join(" · ")}</p> : null}
                <p className="text-xs text-muted-foreground">{STATUS[entryState(entry.summary)]}</p>
                {progress.total ? <ProgressMeter done={progress.done} total={progress.total} label={progress.label} /> : <p className="text-xs text-muted-foreground">No {progress.label} yet</p>}
              </div>
            </div>
          ) : (
            <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No entry fits. Loosen what can be picked below.
            </p>
          )}

          <div className="rounded-md border border-border">
            <button
              type="button"
              aria-expanded={showRules || pool.length === 0}
              aria-controls={rulesId}
              onClick={() => setShowRules((value) => !value)}
              className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <span>
                What can be picked
                {changed ? <span className="ml-2 text-xs font-normal text-amethyst">customized</span> : null}
              </span>
              <ChevronDown aria-hidden className={cn("size-4 text-muted-foreground transition-transform", (showRules || pool.length === 0) && "rotate-180")} />
            </button>
            {showRules || pool.length === 0 ? (
              <div id={rulesId} className="space-y-4 border-t border-border p-3">
                <fieldset className="space-y-1.5">
                  <legend className="mb-1 text-xs font-medium text-muted-foreground">Pick from</legend>
                  {(["filters", "all"] as const).map((source) => (
                    <label key={source} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                      <input
                        type="radio"
                        name={`${rulesId}-source`}
                        className="size-4 accent-[var(--amethyst)]"
                        checked={rules.source === source}
                        onChange={() => setRules({ ...rules, source })}
                      />
                      {source === "filters" ? "What the library shows (search and filters)" : "The whole collection"}
                    </label>
                  ))}
                </fieldset>

                <fieldset>
                  <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Progress</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {STATES.map((state) => {
                      const on = rules.states.includes(state);
                      return (
                        <button
                          key={state}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setRules({ ...rules, states: STATES.filter((item) => (item === state ? !on : rules.states.includes(item))) })}
                          className={cn(
                            "inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
                            on ? "border-amethyst/50 bg-amethyst/[0.15] text-foreground" : "border-border text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {STATUS[state]}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {categories.length ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(["include", "exclude"] as const).map((kind) => (
                      <div key={kind} className="min-w-0 space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">{kind === "include" ? "Only with label" : "Never with label"}</p>
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="h-9 w-full justify-between gap-2 px-3 font-normal">
                              <span className="flex min-w-0 items-center gap-1.5">
                                <Tag aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                                <span className="truncate">{labelSummary(effective[kind], kind === "include" ? "Any label" : "None")}</span>
                              </span>
                              <ChevronDown aria-hidden className="opacity-60" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="max-h-64 w-56 overflow-y-auto">
                            <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                              {kind === "include" ? "Entries with any of these" : "Leave out entries with"}
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {categories.map((category) => (
                              <DropdownMenuCheckboxItem
                                key={category.id}
                                checked={effective[kind].includes(category.id)}
                                onSelect={(event) => event.preventDefault()}
                                onCheckedChange={() => {
                                  const other = kind === "include" ? "exclude" : "include";
                                  // A label can't be required and excluded at once.
                                  setRules({ ...rules, [kind]: toggle(rules[kind], category.id), [other]: rules[other].filter((id) => id !== category.id) });
                                }}
                              >
                                <span className="truncate">{category.name}</span>
                              </DropdownMenuCheckboxItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="space-y-2">
                  <label className="flex items-center justify-between gap-3 text-sm">
                    Only entries with artwork
                    <Switch checked={rules.artworkOnly} onCheckedChange={(artworkOnly) => setRules({ ...rules, artworkOnly })} />
                  </label>
                  <label className="flex items-center justify-between gap-3 text-sm">
                    Skip entries pinned to Home
                    <Switch checked={rules.skipPinned} onCheckedChange={(skipPinned) => setRules({ ...rules, skipPinned })} />
                  </label>
                </div>

                {changed ? (
                  <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-xs text-muted-foreground" onClick={() => setRules(DEFAULT_RULES)}>
                    <RotateCcw aria-hidden /> Back to defaults
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button variant="ghost" className="h-10 gap-2 px-3" onClick={another} disabled={pool.length < 2}>
              <Shuffle aria-hidden /> Another
            </Button>
            <div className="flex flex-wrap gap-2">
              {entry && quick ? (
                <Button
                  variant="outline"
                  className="h-10 gap-2 px-3"
                  onClick={() => {
                    setOpen(false);
                    quick.open({ entryId: entry.id, title: entry.title });
                  }}
                >
                  <ListChecks aria-hidden /> Progress
                </Button>
              ) : null}
              {entry ? (
                <Button asChild className="h-10 gap-2 px-4">
                  <Link href={entryPath(entry)} onClick={() => setOpen(false)}>
                    Open <ArrowUpRight aria-hidden />
                  </Link>
                </Button>
              ) : null}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
