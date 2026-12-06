"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type CSSProperties } from "react";
import {
  ArchiveRestore,
  CheckSquare,
  FileText,
  Folder,
  FolderOpen,
  LibraryBig,
  ListChecks,
  ListTodo,
  Loader2,
  MoreHorizontal,
  NotebookPen,
  Search,
  SearchX,
  StickyNote,
  Tag,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorMessage } from "@/components/workspace/client-utils";
import { ApiError, apiFetch } from "@/lib/api-client";
import { daysLeft, TRASH_DAYS, trashDetail, trashKindLabel, type MissingDestination, type TrashDestinations, type TrashItem } from "@/lib/trash";
import { cn } from "@/lib/utils";
import { restoreDeleted } from "./restore";

type Filter = "all" | "archive" | "notes" | "todo";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "archive", label: "Archive" },
  { id: "notes", label: "Quick Notes" },
  { id: "todo", label: "To Do" },
];
const FILTER_OF: Record<TrashItem["kind"], Filter> = {
  collection: "archive",
  entry: "archive",
  node: "archive",
  checklist_item: "archive",
  label: "archive",
  quick_note: "notes",
  tasks: "todo",
  task_list: "todo",
};

function iconFor(item: TrashItem): LucideIcon {
  switch (item.kind) {
    case "collection":
      return LibraryBig;
    case "entry":
      return FolderOpen;
    case "node":
      return item.context.nodeKind === "folder" ? Folder : item.context.nodeKind === "checklist" ? ListChecks : FileText;
    case "checklist_item":
      return CheckSquare;
    case "label":
      return Tag;
    case "quick_note":
      return StickyNote;
    case "tasks":
      return ListTodo;
    case "task_list":
      return NotebookPen;
  }
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
function deletedAgo(iso: string): string {
  const minutes = Math.round((Date.parse(iso) - Date.now()) / 60_000);
  if (Math.abs(minutes) < 1) return "just now";
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

type DestinationPick = { item: TrashItem; need: MissingDestination; message: string };

export function RecentlyDeleted({ initialItems, destinations: initialDestinations }: { initialItems: TrashItem[]; destinations: TrashDestinations }) {
  const router = useRouter();
  const searchId = useId();
  const [items, setItems] = useState(initialItems);
  const [destinations, setDestinations] = useState(initialDestinations);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<Record<string, "restore" | "delete">>({});
  const [purging, setPurging] = useState<TrashItem | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [emptyBusy, setEmptyBusy] = useState(false);
  const [pick, setPick] = useState<DestinationPick | null>(null);
  const [target, setTarget] = useState("");
  const [status, setStatus] = useState("");

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: items.length, archive: 0, notes: 0, todo: 0 };
    for (const item of items) result[FILTER_OF[item.kind]] += 1;
    return result;
  }, [items]);
  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return items.filter((item) => (filter === "all" || FILTER_OF[item.kind] === filter) && (!q || item.title.toLocaleLowerCase().includes(q)));
  }, [items, filter, query]);

  function setItemBusy(id: string, state: "restore" | "delete" | null) {
    setBusy((current) => {
      const next = { ...current };
      if (state) next[id] = state;
      else delete next[id];
      return next;
    });
  }

  async function refreshDestinations() {
    try {
      const fresh = await apiFetch<{ destinations: TrashDestinations }>("/api/trash");
      setDestinations(fresh.destinations);
    } catch {
      // The picker keeps the lists it has.
    }
  }

  async function restore(item: TrashItem, targetId?: string) {
    setItemBusy(item.id, "restore");
    try {
      const restored = await restoreDeleted(item.id, targetId);
      setItems((current) => current.filter((candidate) => candidate.id !== item.id));
      setPick(null);
      setStatus(`Restored ${item.title}.`);
      const notes = [
        restored.renamedTo ? `Renamed to “${restored.renamedTo}” because that name is taken now.` : null,
        restored.movedToTop ? "Its folder is gone, so it’s at the top of the workspace." : null,
      ].filter(Boolean);
      toast.success(`Restored “${item.title}”`, {
        description: notes.join(" ") || undefined,
        action: restored.href ? { label: "Open", onClick: () => router.push(restored.href!) } : undefined,
      });
      router.refresh();
      // A restored collection or list can be a destination for other items.
      if (item.kind === "collection" || item.kind === "task_list") void refreshDestinations();
    } catch (error) {
      if (error instanceof ApiError && (error.code === "collection_missing" || error.code === "list_missing")) {
        setTarget("");
        setPick({ item, need: error.code, message: error.message });
      } else if (error instanceof ApiError && error.code === "deleted_item_missing") {
        setItems((current) => current.filter((candidate) => candidate.id !== item.id));
        toast.error("Already restored or removed", { description: error.message });
      } else {
        toast.error(`Couldn’t restore “${item.title}”`, { description: errorMessage(error) });
      }
    } finally {
      setItemBusy(item.id, null);
    }
  }

  async function purge(item: TrashItem) {
    setPurging(null);
    setItemBusy(item.id, "delete");
    try {
      await apiFetch(`/api/trash/${item.id}`, { method: "DELETE" });
      setItems((current) => current.filter((candidate) => candidate.id !== item.id));
      setStatus(`Deleted ${item.title} forever.`);
      toast.success(`Deleted “${item.title}” forever`);
    } catch (error) {
      toast.error(`Couldn’t delete “${item.title}”`, { description: errorMessage(error) });
    } finally {
      setItemBusy(item.id, null);
    }
  }

  async function emptyAll() {
    setEmptyBusy(true);
    try {
      const { deleted } = await apiFetch<{ deleted: number }>("/api/trash", { method: "DELETE" });
      setItems([]);
      setEmptying(false);
      setStatus("Recently deleted is empty.");
      toast.success(deleted === 1 ? "Deleted 1 item forever" : `Deleted ${deleted.toLocaleString("en")} items forever`);
    } catch (error) {
      toast.error("Couldn’t empty Recently deleted", { description: errorMessage(error) });
    } finally {
      setEmptyBusy(false);
    }
  }

  const options = pick?.need === "list_missing" ? destinations.lists : destinations.collections;

  return (
    <div className="space-y-4">
      <p role="status" aria-live="polite" className="sr-only">{status}</p>
      {items.length === 0 ? (
        <div className="ui-empty enter flex flex-col items-center gap-3 px-5 py-12 text-center" style={{ "--enter-index": 1 } as CSSProperties}>
          <span aria-hidden className="ui-icon">
            <Trash2 className="size-4" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-semibold">Nothing was deleted recently</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Deleted collections, entries, files, labels, quick notes and To Do tasks stay here for {TRASH_DAYS} days, so you can put them back.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="enter flex flex-wrap items-center gap-2" style={{ "--enter-index": 1 } as CSSProperties}>
            <div role="group" aria-label="Show" className="flex flex-wrap gap-1 rounded-lg border border-white/[0.06] bg-white/[0.02] p-0.5">
              {FILTERS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  disabled={id !== "all" && counts[id] === 0}
                  onClick={() => setFilter(id)}
                  className={cn(
                    "flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-[color,background-color] outline-none select-none hover:bg-white/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-40",
                    filter === id && "bg-amethyst/15 text-foreground hover:bg-amethyst/20",
                  )}
                >
                  {label}
                  <span className="text-xs tabular-nums opacity-70">{counts[id]}</span>
                </button>
              ))}
            </div>
            <div className="group/search flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-surface px-3 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40 sm:max-w-64">
              <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <label htmlFor={searchId} className="sr-only">Search deleted items</label>
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={100}
                placeholder="Search by name"
                autoComplete="off"
                className="h-full w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="ui-empty flex flex-col items-center gap-2 px-5 py-10 text-center">
              <SearchX aria-hidden className="size-5 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Nothing deleted matches. Try another name or show everything.</p>
              <Button variant="outline" size="sm" onClick={() => { setQuery(""); setFilter("all"); }}>Show everything</Button>
            </div>
          ) : (
            <ul aria-label="Recently deleted items" className="grid gap-2">
              {visible.map((item, index) => {
                const Icon = iconFor(item);
                const detail = trashDetail(item);
                const left = daysLeft(item.deletedAt);
                const state = busy[item.id];
                return (
                  <li
                    key={item.id}
                    aria-busy={Boolean(state)}
                    className="ui-card enter grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3.5 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
                    style={{ "--enter-index": Math.min(index, 8) + 2 } as CSSProperties}
                  >
                    <span aria-hidden className="ui-icon ui-icon-sm self-start sm:self-center">
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold" title={item.title}>{item.title}</p>
                      <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                        <span>{trashKindLabel(item)}{detail ? ` · ${detail}` : ""}</span>
                        <span suppressHydrationWarning>
                          Deleted <time dateTime={item.deletedAt}>{deletedAgo(item.deletedAt)}</time>
                          {" · "}
                          <span className={cn(left <= 3 && "text-rose")}>{left <= 1 ? "removed within a day" : `${left} days left`}</span>
                        </span>
                      </p>
                    </div>
                    <div className="col-span-2 flex items-center justify-end gap-1.5 sm:col-span-1">
                      <Button
                        variant="secondary"
                        className="h-9 flex-1 gap-1.5 px-3 sm:flex-none"
                        disabled={Boolean(state)}
                        onClick={() => void restore(item)}
                        aria-label={`Restore ${item.title}`}
                      >
                        {state === "restore" ? <Loader2 aria-hidden className="animate-spin" /> : <ArchiveRestore aria-hidden />}
                        Restore
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-9 text-muted-foreground" disabled={Boolean(state)} aria-label={`More actions for ${item.title}`}>
                            {state === "delete" ? <Loader2 aria-hidden className="animate-spin" /> : <MoreHorizontal aria-hidden />}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem variant="destructive" onSelect={() => setPurging(item)}>
                            <Trash2 aria-hidden /> Delete forever
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
            <p className="text-xs text-muted-foreground">Items are removed for good {TRASH_DAYS} days after they were deleted.</p>
            <Button variant="destructive" size="sm" className="h-9 gap-1.5 px-3" onClick={() => setEmptying(true)}>
              <Trash2 aria-hidden /> Empty Recently deleted
            </Button>
          </div>
        </>
      )}

      <AlertDialog open={purging !== null} onOpenChange={(open) => !open && setPurging(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{purging?.title}” forever?</AlertDialogTitle>
            <AlertDialogDescription>
              {purging?.kind === "collection" || purging?.kind === "entry" || purging?.kind === "task_list" || (purging?.kind === "node" && purging.context.nodeKind === "folder")
                ? "Everything that was deleted with it is removed too. "
                : ""}
              This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => purging && void purge(purging)}>
              <Trash2 aria-hidden /> Delete forever
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={emptying} onOpenChange={(open) => { if (!emptyBusy) setEmptying(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Empty Recently deleted?</AlertDialogTitle>
            <AlertDialogDescription>
              {items.length === 1 ? "The 1 item here is" : `All ${items.length.toLocaleString("en")} items here are`} deleted forever, including everything that was deleted with them. This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={emptyBusy}>Cancel</AlertDialogCancel>
            <Button variant="destructive" disabled={emptyBusy} onClick={() => void emptyAll()}>
              {emptyBusy ? <Loader2 aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />} Empty
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={pick !== null} onOpenChange={(open) => { if (!open && !(pick && busy[pick.item.id])) setPick(null); }}>
        <DialogContent className="rounded-lg">
          <DialogHeader>
            <DialogTitle>Restore “{pick?.item.title}” to…</DialogTitle>
            <DialogDescription>{pick?.message}</DialogDescription>
          </DialogHeader>
          {options.length ? (
            <div className="space-y-2">
              <Label htmlFor="restore-destination">{pick?.need === "list_missing" ? "List" : "Collection"}</Label>
              <Select value={target} onValueChange={setTarget}>
                <SelectTrigger id="restore-destination" className="w-full">
                  <SelectValue placeholder={pick?.need === "list_missing" ? "Choose a list" : "Choose a collection"} />
                </SelectTrigger>
                <SelectContent>
                  {options.map((option) => (
                    <SelectItem key={option.id} value={option.id} className="break-all">{option.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {pick?.need === "list_missing" ? (
                <>You don’t have any lists. <Link href="/tasks" className="font-medium text-foreground underline underline-offset-2">Create one in To Do</Link>, or restore the original list here first.</>
              ) : (
                <>You don’t have any collections. <Link href="/collections" className="font-medium text-foreground underline underline-offset-2">Create one</Link>, or restore the original collection here first.</>
              )}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={Boolean(pick && busy[pick.item.id])} onClick={() => setPick(null)}>Cancel</Button>
            <Button disabled={!target || Boolean(pick && busy[pick.item.id])} onClick={() => pick && void restore(pick.item, target)}>
              {pick && busy[pick.item.id] ? <Loader2 aria-hidden className="animate-spin" /> : <ArchiveRestore aria-hidden />} Restore here
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
