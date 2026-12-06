"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Download, FileJson, FileSpreadsheet, FileUp, Loader2, RotateCcw, Undo2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/components/workspace/client-utils";
import { apiFetch } from "@/lib/api-client";
import { csvToEntries } from "@/lib/transfer/csv";
import {
  batchEntries,
  MAX_BATCH_BYTES,
  MAX_IMPORT_FILE_BYTES,
  readExportFile,
  type ExportCollection,
  type ExportEntry,
  type ExportQuickNote,
  type ExportTaskList,
} from "@/lib/transfer/format";
import { cn } from "@/lib/utils";

type CollectionOption = { id: string; name: string; slug: string };

const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en")} ${count === 1 ? one : many}`;

/** Split items into requests that stay under the size limit. */
function bySize<T>(items: T[], maxCount: number): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let size = 0;
  for (const item of items) {
    const bytes = JSON.stringify(item).length;
    if (current.length && (size + bytes > MAX_BATCH_BYTES || current.length >= maxCount)) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += bytes;
  }
  if (current.length) batches.push(current);
  return batches;
}

// ---------------------------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------------------------

export function ExportPanel({ collections, initialCollection }: { collections: CollectionOption[]; initialCollection: string | null }) {
  const selectId = useId();
  const [collection, setCollection] = useState(initialCollection ?? collections[0]?.id ?? "");
  const one = (format: "json" | "csv") => `/api/export?collection=${encodeURIComponent(collection)}&format=${format}`;
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm font-medium">Everything</p>
        <p className="max-w-2xl text-xs leading-5 text-muted-foreground">
          All collections with their entries, labels, saved filters and workspaces (folders, notes, checklists), plus quick notes and To Do lists with their tasks, in one JSON file you can import again.
        </p>
        <Button asChild className="h-10 gap-2 px-4">
          <a href="/api/export" download>
            <Download aria-hidden /> Download everything
          </a>
        </Button>
      </div>
      <div className="space-y-2 border-t border-border pt-6">
        <Label htmlFor={selectId}>One collection</Label>
        <p className="max-w-2xl text-xs leading-5 text-muted-foreground">
          JSON keeps everything and can be imported again; a spreadsheet lists the entries with their labels, status and progress.
        </p>
        {collections.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={collection} onValueChange={setCollection}>
              <SelectTrigger id={selectId} className="h-10 w-full sm:w-64">
                <SelectValue placeholder="Choose a collection" />
              </SelectTrigger>
              <SelectContent>
                {collections.map((item) => (
                  <SelectItem key={item.id} value={item.id} className="break-all">
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button asChild variant="outline" className="h-10 gap-2 px-3" aria-disabled={!collection}>
              <a href={one("json")} download>
                <FileJson aria-hidden /> JSON
              </a>
            </Button>
            <Button asChild variant="outline" className="h-10 gap-2 px-3" aria-disabled={!collection}>
              <a href={one("csv")} download>
                <FileSpreadsheet aria-hidden /> Spreadsheet (CSV)
              </a>
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">You don’t have any collections yet.</p>
        )}
      </div>
      <p className="max-w-2xl rounded-md border border-border bg-foreground/[0.02] px-3 py-2.5 text-xs leading-5 text-muted-foreground">
        Not included: uploaded image files (exports link to them; they keep working when you import into this account), templates, cosmetics, coins, Arcade progress and Recently deleted.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------------------------

type Preview =
  | { kind: "json"; fileName: string; collections: ExportCollection[]; notes: ExportQuickNote[]; lists: ExportTaskList[]; problems: string[]; single: boolean }
  | { kind: "csv"; fileName: string; entries: ExportEntry[]; problems: string[]; rows: number; columns: string[] };

type Created = {
  collections: { id: string; slug: string; name: string; entries: number }[];
  entries: { collectionId: string; ids: string[] }[];
  notes: string[];
  lists: { id: string; tasks: number }[];
  skipped: number;
};
const EMPTY_CREATED: Created = { collections: [], entries: [], notes: [], lists: [], skipped: 0 };

type Phase =
  | { step: "choose"; error?: string }
  | { step: "preview"; preview: Preview }
  | { step: "importing"; done: number; total: number; label: string }
  | { step: "done"; created: Created; failures: string[]; undone?: boolean };

export function ImportPanel({ collections, initialCollection }: { collections: CollectionOption[]; initialCollection: string | null }) {
  const router = useRouter();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ step: "choose" });
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  // Choices on the preview.
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [withNotes, setWithNotes] = useState(true);
  const [withLists, setWithLists] = useState(true);
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [target, setTarget] = useState(initialCollection ?? collections[0]?.id ?? "");
  const [skipExisting, setSkipExisting] = useState(true);
  const [undoing, setUndoing] = useState(false);

  // Leaving mid-import would stop it between batches; ask first.
  useEffect(() => {
    if (phase.step !== "importing") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase.step]);

  async function read(file: File) {
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setPhase({ step: "choose", error: `That file is ${(file.size / 1024 / 1024).toFixed(0)} MB. Files up to ${MAX_IMPORT_FILE_BYTES / 1024 / 1024} MB can be imported.` });
      return;
    }
    setReading(true);
    try {
      const text = await file.text();
      const looksJson = /\.json$/i.test(file.name) || /^\s*\{/.test(text.slice(0, 64));
      if (looksJson) {
        let raw: unknown;
        try {
          raw = JSON.parse(text);
        } catch {
          throw new Error("This file isn’t valid JSON. Export it from Amethyst again and retry.");
        }
        const { file: data, problems } = readExportFile(raw);
        const total = data.collections.length + data.quickNotes.length + data.todo.lists.length;
        if (total === 0) throw new Error(problems.length ? `Nothing in this file can be imported. ${problems[0]}` : "This export is empty.");
        setChosen(new Set(data.collections.map((_, index) => index)));
        setWithNotes(data.quickNotes.length > 0);
        setWithLists(data.todo.lists.length > 0);
        setMode("new");
        setPhase({
          step: "preview",
          preview: { kind: "json", fileName: file.name, collections: data.collections, notes: data.quickNotes, lists: data.todo.lists, problems, single: data.collections.length === 1 },
        });
      } else if (/\.(csv|txt)$/i.test(file.name) || file.type.includes("csv") || file.type.startsWith("text/")) {
        const result = csvToEntries(text, window.location.origin);
        if (!result.entries.length) throw new Error(result.problems.length ? `No rows can be imported. ${result.problems[0]}` : "The file has no entries.");
        setMode("existing");
        setSkipExisting(true);
        setPhase({ step: "preview", preview: { kind: "csv", fileName: file.name, ...result } });
      } else {
        throw new Error("Choose an Amethyst export (.json) or a spreadsheet saved as CSV.");
      }
    } catch (error) {
      setPhase({ step: "choose", error: errorMessage(error) });
    } finally {
      setReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) void read(file);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void read(file);
  }

  async function run(preview: Preview) {
    const created: Created = structuredClone(EMPTY_CREATED);
    const failures: string[] = [];
    type Step = { label: string; work: () => Promise<void> };
    const steps: Step[] = [];

    const addEntries = (collectionId: string, name: string, entries: ExportEntry[], skip: boolean) => {
      for (const [index, batch] of batchEntries(entries).entries()) {
        steps.push({
          label: `Adding entries to “${name}”${entries.length > batch.length ? ` (part ${index + 1})` : ""}`,
          work: async () => {
            const { result } = await apiFetch<{ result: { created: number; skipped: number; entryIds: string[] } }>("/api/import/entries", {
              method: "POST",
              json: { collectionId, skipExisting: skip, entries: batch },
            });
            created.entries.push({ collectionId, ids: result.entryIds });
            created.skipped += result.skipped;
          },
        });
      }
    };

    if (preview.kind === "csv") {
      const name = collections.find((item) => item.id === target)?.name ?? "the collection";
      addEntries(target, name, preview.entries, skipExisting);
    } else {
      const selected = preview.collections.filter((_, index) => chosen.has(index));
      for (const collection of selected) {
        if (preview.single && mode === "existing") {
          const name = collections.find((item) => item.id === target)?.name ?? "the collection";
          addEntries(target, name, collection.entries, skipExisting);
          continue;
        }
        const [first = [], ...rest] = batchEntries(collection.entries);
        steps.push({
          label: `Creating “${collection.name}”`,
          work: async () => {
            const { result } = await apiFetch<{ result: { collectionId: string; collectionSlug: string; name: string; created: number } }>("/api/import/collection", {
              method: "POST",
              json: { ...collection, entries: first },
            });
            const record = { id: result.collectionId, slug: result.collectionSlug, name: result.name, entries: result.created };
            created.collections.push(record);
            // Large collections continue in further requests into the collection just made.
            for (const batch of rest) {
              try {
                const more = await apiFetch<{ result: { created: number } }>("/api/import/entries", {
                  method: "POST",
                  json: { collectionId: result.collectionId, skipExisting: false, entries: batch },
                });
                record.entries += more.result.created;
              } catch (error) {
                throw new Error(`only ${plural(record.entries, "entry", "entries")} of ${collection.entries.length.toLocaleString("en")} were added (${errorMessage(error)})`);
              }
            }
          },
        });
      }
      if (withNotes && preview.notes.length) {
        for (const batch of bySize(preview.notes, 1000)) {
          steps.push({
            label: "Adding quick notes",
            work: async () => {
              const { ids } = await apiFetch<{ ids: string[] }>("/api/import/notes", { method: "POST", json: { notes: batch } });
              created.notes.push(...ids);
            },
          });
        }
      }
      if (withLists && preview.lists.length) {
        for (const batch of bySize(preview.lists, 500)) {
          steps.push({
            label: "Adding To Do lists",
            work: async () => {
              const { ids } = await apiFetch<{ ids: string[] }>("/api/import/lists", { method: "POST", json: { lists: batch } });
              ids.forEach((id, index) => created.lists.push({ id, tasks: batch[index]?.tasks.length ?? 0 }));
            },
          });
        }
      }
    }

    for (const [index, current] of steps.entries()) {
      setPhase({ step: "importing", done: index, total: steps.length, label: current.label });
      try {
        await current.work();
      } catch (error) {
        failures.push(`${current.label}: ${errorMessage(error)}`);
      }
    }
    setPhase({ step: "done", created, failures });
    router.refresh();
  }

  async function undo(created: Created, failures: string[]) {
    setUndoing(true);
    const problems: string[] = [];
    try {
      for (const collection of created.collections) {
        try {
          await apiFetch(`/api/collections/${collection.id}`, { method: "DELETE", json: { expectedEntries: collection.entries } });
        } catch (error) {
          problems.push(`“${collection.name}”: ${errorMessage(error)}`);
        }
      }
      for (const group of created.entries) {
        for (let start = 0; start < group.ids.length; start += 500) {
          try {
            await apiFetch("/api/entries/bulk", { method: "POST", json: { action: "delete", entryIds: group.ids.slice(start, start + 500) } });
          } catch (error) {
            problems.push(`Entries: ${errorMessage(error)}`);
          }
        }
      }
      for (const id of created.notes) {
        try {
          await apiFetch(`/api/quick-notes/${id}`, { method: "DELETE" });
        } catch (error) {
          problems.push(`Quick note: ${errorMessage(error)}`);
        }
      }
      for (const list of created.lists) {
        try {
          await apiFetch(`/api/task-lists/${list.id}`, { method: "DELETE", json: { expectedTasks: list.tasks } });
        } catch (error) {
          problems.push(`To Do list: ${errorMessage(error)}`);
        }
      }
    } finally {
      setUndoing(false);
      router.refresh();
    }
    if (problems.length) toast.error("Some imported items weren’t removed", { description: `${problems[0]} They were probably changed since. Remove them yourself if needed.` });
    else toast.success("Import undone", { description: "Everything it added is in Recently deleted for 30 days." });
    setPhase({ step: "done", created, failures, undone: true });
  }

  if (phase.step === "importing") {
    const percent = Math.round((phase.done / Math.max(1, phase.total)) * 100);
    return (
      <div className="space-y-3" aria-live="polite">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Loader2 aria-hidden className="size-4 animate-spin text-amethyst" /> Importing… step {phase.done + 1} of {phase.total}
        </p>
        <Progress value={percent} aria-label="Import progress" />
        <p className="text-xs text-muted-foreground">{phase.label}. Keep this page open until it finishes.</p>
      </div>
    );
  }

  if (phase.step === "done") {
    const { created, failures, undone } = phase;
    const entryCount = created.collections.reduce((sum, item) => sum + item.entries, 0) + created.entries.reduce((sum, group) => sum + group.ids.length, 0);
    const anything = created.collections.length + created.entries.length + created.notes.length + created.lists.length > 0;
    const parts = [
      created.collections.length ? plural(created.collections.length, "collection") : null,
      entryCount ? plural(entryCount, "entry", "entries") : null,
      created.notes.length ? plural(created.notes.length, "quick note") : null,
      created.lists.length ? plural(created.lists.length, "To Do list") : null,
    ].filter(Boolean);
    return (
      <div className="space-y-4">
        <div className={cn("flex items-start gap-3 rounded-md border px-3.5 py-3", failures.length ? "border-amber-300/30 bg-amber-300/[0.06]" : "border-amethyst/30 bg-amethyst/[0.07]")}>
          {failures.length ? <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-300" /> : <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-amethyst" />}
          <div className="min-w-0 space-y-1 text-sm" role="status">
            <p className="font-medium">
              {undone ? "The import was undone." : anything ? `Imported ${parts.join(", ")}.` : "Nothing was imported."}
              {!undone && created.skipped ? ` ${plural(created.skipped, "entry", "entries")} already existed and were skipped.` : ""}
            </p>
            {failures.length ? (
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                {failures.map((failure) => (
                  <li key={failure}>{failure}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
        {!undone && created.collections.length ? (
          <ul className="flex flex-wrap gap-2">
            {created.collections.map((collection) => (
              <li key={collection.id}>
                <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 px-3">
                  <Link href={`/collections/${encodeURIComponent(collection.slug)}`}>
                    {collection.name} <ArrowUpRight aria-hidden />
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-10 gap-2 px-4" onClick={() => setPhase({ step: "choose" })} disabled={undoing}>
            <FileUp aria-hidden /> Import another file
          </Button>
          {anything && !undone ? (
            <Button variant="ghost" className="h-10 gap-2 px-4" onClick={() => void undo(created, failures)} disabled={undoing}>
              {undoing ? <Loader2 aria-hidden className="animate-spin" /> : <Undo2 aria-hidden />} Undo import
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (phase.step === "preview") {
    const preview = phase.preview;
    const targetName = collections.find((item) => item.id === target)?.name;
    const intoExisting = preview.kind === "csv" || (preview.single && mode === "existing");
    const count =
      preview.kind === "csv"
        ? preview.entries.length
        : preview.collections.filter((_, index) => chosen.has(index)).length + (withNotes ? preview.notes.length : 0) + (withLists ? preview.lists.length : 0);
    const blocked = count === 0 || (intoExisting && !target);
    return (
      <div className="space-y-5">
        <p className="text-sm">
          <span className="font-medium">{preview.fileName}</span>
          <span className="text-muted-foreground"> · nothing in your account is changed or replaced; everything is added.</span>
        </p>

        {preview.kind === "json" ? (
          <>
            {preview.collections.length ? (
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">Collections</legend>
                {preview.collections.map((collection, index) => (
                  <label key={`${collection.name}-${index}`} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-1">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--amethyst)]"
                      checked={chosen.has(index)}
                      onChange={(event) =>
                        setChosen((current) => {
                          const next = new Set(current);
                          if (event.target.checked) next.add(index);
                          else next.delete(index);
                          return next;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">{collection.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{plural(collection.entries.length, "entry", "entries")}</span>
                  </label>
                ))}
              </fieldset>
            ) : null}
            {preview.single && collections.length ? (
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">Where to</legend>
                <label className="flex min-h-9 cursor-pointer items-center gap-3 px-1 text-sm">
                  <input type="radio" name="import-mode" className="size-4 accent-[var(--amethyst)]" checked={mode === "new"} onChange={() => setMode("new")} />
                  As a new collection
                </label>
                <label className="flex min-h-9 cursor-pointer items-center gap-3 px-1 text-sm">
                  <input type="radio" name="import-mode" className="size-4 accent-[var(--amethyst)]" checked={mode === "existing"} onChange={() => setMode("existing")} />
                  Add its entries to an existing collection
                </label>
              </fieldset>
            ) : null}
            {preview.notes.length || preview.lists.length ? (
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">Also</legend>
                {preview.notes.length ? (
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 px-1 text-sm">
                    <input type="checkbox" className="size-4 accent-[var(--amethyst)]" checked={withNotes} onChange={(event) => setWithNotes(event.target.checked)} />
                    {plural(preview.notes.length, "quick note")}
                  </label>
                ) : null}
                {preview.lists.length ? (
                  <label className="flex min-h-10 cursor-pointer items-center gap-3 px-1 text-sm">
                    <input type="checkbox" className="size-4 accent-[var(--amethyst)]" checked={withLists} onChange={(event) => setWithLists(event.target.checked)} />
                    {plural(preview.lists.length, "To Do list")} with {plural(preview.lists.reduce((sum, list) => sum + list.tasks.length, 0), "task")}
                  </label>
                ) : null}
              </fieldset>
            ) : null}
          </>
        ) : (
          <div className="space-y-2">
            <p className="text-sm">
              {plural(preview.entries.length, "entry", "entries")} found in {plural(preview.rows, "row")}. Columns used:{" "}
              <span className="text-muted-foreground">{preview.columns.join(", ")}</span>
            </p>
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">First entries in the file</caption>
                <thead className="bg-foreground/[0.03] text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Title</th>
                    <th scope="col" className="px-3 py-2 font-medium">Labels</th>
                    <th scope="col" className="hidden px-3 py-2 font-medium sm:table-cell">Platform</th>
                    <th scope="col" className="hidden px-3 py-2 font-medium sm:table-cell">Release date</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.entries.slice(0, 5).map((entry, index) => (
                    <tr key={index} className="border-t border-border">
                      <td className="max-w-56 truncate px-3 py-2">{entry.title}</td>
                      <td className="max-w-40 truncate px-3 py-2 text-muted-foreground">{entry.labels.join(", ") || "—"}</td>
                      <td className="hidden px-3 py-2 text-muted-foreground sm:table-cell">{entry.platform ?? "—"}</td>
                      <td className="hidden px-3 py-2 text-muted-foreground sm:table-cell">{entry.releaseDate ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.entries.length > 5 ? <p className="text-xs text-muted-foreground">…and {plural(preview.entries.length - 5, "more entry", "more entries")}.</p> : null}
          </div>
        )}

        {intoExisting ? (
          <div className="space-y-3 rounded-md border border-border p-3">
            {collections.length ? (
              <div className="space-y-1.5">
                <Label htmlFor={`${inputId}-target`}>Add to</Label>
                <Select value={target} onValueChange={setTarget}>
                  <SelectTrigger id={`${inputId}-target`} className="h-10 w-full sm:w-72">
                    <SelectValue placeholder="Choose a collection" />
                  </SelectTrigger>
                  <SelectContent>
                    {collections.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="break-all">
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <p className="text-sm text-rose" role="alert">
                Create a collection first, then import the entries into it.{" "}
                <Link href="/collections" className="underline underline-offset-2">Go to collections</Link>
              </p>
            )}
            <label className="flex items-center justify-between gap-4 text-sm">
              <span>
                Skip entries {targetName ? `“${targetName}”` : "the collection"} already has
                <span className="block text-xs text-muted-foreground">Matched by title, ignoring upper and lower case.</span>
              </span>
              <Switch checked={skipExisting} onCheckedChange={setSkipExisting} aria-label="Skip entries the collection already has" />
            </label>
          </div>
        ) : null}

        {preview.problems.length ? (
          <details className="rounded-md border border-amber-300/25 bg-amber-300/[0.05] px-3 py-2 text-xs">
            <summary className="cursor-pointer py-1 font-medium text-amber-100">
              {plural(preview.problems.length, "item")} can’t be imported and will be skipped
            </summary>
            <ul className="mt-1 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-4 text-muted-foreground">
              {preview.problems.slice(0, 200).map((problem, index) => (
                <li key={index}>{problem}</li>
              ))}
              {preview.problems.length > 200 ? <li>…and {preview.problems.length - 200} more.</li> : null}
            </ul>
          </details>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button className="h-10 gap-2 px-4" disabled={blocked} onClick={() => void run(preview)}>
            <Upload aria-hidden /> Import
          </Button>
          <Button variant="outline" className="h-10 gap-2 px-4" onClick={() => setPhase({ step: "choose" })}>
            <RotateCcw aria-hidden /> Choose another file
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center gap-3 rounded-lg border border-dashed px-5 py-8 text-center transition-colors",
          dragging ? "border-amethyst bg-amethyst/[0.08]" : "border-border",
        )}
      >
        <FileUp aria-hidden className="size-6 text-muted-foreground" />
        <div className="space-y-1">
          <p className="text-sm font-medium">Choose an Amethyst export (.json) or a spreadsheet (.csv)</p>
          <p className="max-w-md text-xs leading-5 text-muted-foreground">
            Spreadsheets need a Title column; Labels (separated by ;), Platform, Release date, Cover URL, Added, Pinned and Notes are used when present. You’ll see what will be imported before anything changes.
          </p>
        </div>
        <input ref={inputRef} id={inputId} type="file" accept=".json,.csv,application/json,text/csv" className="sr-only" onChange={onFile} />
        <Button asChild variant="secondary" className="h-10 gap-2 px-4" aria-disabled={reading}>
          <label htmlFor={inputId} className="cursor-pointer">
            {reading ? <Loader2 aria-hidden className="animate-spin" /> : <FileUp aria-hidden />} {reading ? "Reading…" : "Choose file"}
          </label>
        </Button>
      </div>
      {phase.error ? (
        <p role="alert" className="flex items-start gap-2 text-sm text-rose">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> {phase.error}
        </p>
      ) : null}
    </div>
  );
}
