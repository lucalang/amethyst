"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, CheckSquare, FolderInput, Loader2, MoreHorizontal, Pin, PinOff, Plus, Square, Tag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { offerUndo } from "@/components/layout/undo";
import { useLibrary } from "@/components/media/library-view";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/components/workspace/client-utils";
import { apiFetch } from "@/lib/api-client";
import { MAX_CATEGORY_NAME_LENGTH, categoryNameSchema, sortCategories, type Category } from "@/lib/categories";
import { TRASH_DAYS } from "@/lib/trash";
import type { BulkEntriesInput } from "@/lib/validation/entries";
import { cn } from "@/lib/utils";

type Selection = {
  active: boolean;
  /** Selected entries that are still in the collection. */
  selected: ReadonlySet<string>;
  start: () => void;
  stop: () => void;
  /** `range` (Shift) selects everything between the last toggled entry and this one. */
  toggle: (id: string, range?: boolean) => void;
  set: (ids: Iterable<string>) => void;
};

const SelectionContext = createContext<Selection | null>(null);

export function useLibrarySelection(): Selection | null {
  return use(SelectionContext);
}

/** Selection mode for one collection's library (bulk actions). */
export function LibrarySelectionProvider({ children }: { children: ReactNode }) {
  const { all, visible } = useLibrary();
  const [active, setActive] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const anchor = useRef<string | null>(null);
  const existing = useMemo(() => new Set(all.map((entry) => entry.id)), [all]);
  // Entries deleted or moved away (here or elsewhere) drop out of the selection by themselves.
  const selected = useMemo(() => new Set([...chosen].filter((id) => existing.has(id))), [chosen, existing]);

  const value = useMemo<Selection>(
    () => ({
      active,
      selected,
      start: () => setActive(true),
      stop: () => {
        setActive(false);
        setChosen(new Set());
        anchor.current = null;
      },
      toggle: (id, range) => {
        setChosen((current) => {
          const next = new Set(current);
          const order = visible.map((entry) => entry.id);
          const from = anchor.current ? order.indexOf(anchor.current) : -1;
          const to = order.indexOf(id);
          if (range && from >= 0 && to >= 0) {
            const select = !current.has(id) || current.has(anchor.current!);
            for (const between of order.slice(Math.min(from, to), Math.max(from, to) + 1)) {
              if (select) next.add(between);
              else next.delete(between);
            }
          } else if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
        anchor.current = id;
      },
      set: (ids) => setChosen(new Set(ids)),
    }),
    [active, selected, visible],
  );

  // Escape leaves selection mode (dialogs and menus handle their own Escape first).
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("[role='dialog'], [role='alertdialog'], [role='menu']")) return;
      value.stop();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, value]);

  return <SelectionContext value={value}>{children}</SelectionContext>;
}

/** Toolbar button that turns selection mode on and off. */
export function SelectionToggle({ className }: { className?: string }) {
  const selection = useLibrarySelection();
  const { total } = useLibrary();
  if (!selection || total === 0) return null;
  return (
    <Button
      variant="outline"
      className={cn("h-10 gap-2 bg-surface px-3 aria-pressed:border-amethyst/50 aria-pressed:bg-amethyst/[0.12]", className)}
      aria-pressed={selection.active}
      onClick={() => (selection.active ? selection.stop() : selection.start())}
      title={selection.active ? "Stop selecting (Esc)" : "Select entries to change several at once"}
    >
      {selection.active ? <X aria-hidden /> : <CheckSquare aria-hidden />}
      <span className="max-sm:sr-only">{selection.active ? "Done" : "Select"}</span>
    </Button>
  );
}

/**
 * In selection mode, covers a card or row with one big checkbox: clicking anywhere selects it
 * (Shift-click selects a range) and the card's own links and buttons step aside.
 */
export function SelectableItem({ entryId, title, children, className }: { entryId: string; title: string; children: ReactNode; className?: string }) {
  const selection = useLibrarySelection();
  if (!selection?.active) return <>{children}</>;
  const on = selection.selected.has(entryId);
  return (
    <div className={cn("relative", className)}>
      <div inert className={cn("transition-opacity duration-150", !on && "opacity-80")}>
        {children}
      </div>
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        aria-label={`Select ${title}`}
        onClick={(event) => selection.toggle(entryId, event.shiftKey)}
        className={cn(
          "absolute -inset-1 z-[5] rounded-xl outline-none transition-[background-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring",
          on ? "bg-amethyst/[0.12] ring-2 ring-amethyst" : "hover:bg-white/[0.04] hover:ring-1 hover:ring-white/20",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute top-2.5 left-2.5 grid size-6 place-items-center rounded-full border-2 shadow-[0_2px_8px_rgb(0_0_0/0.5)] transition-colors duration-150",
            on ? "border-amethyst bg-amethyst text-amethyst-foreground" : "border-white/80 bg-black/50 text-transparent",
          )}
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      </button>
    </div>
  );
}

type BulkResponse = { changed: number; moved?: { id: string; from: string }[]; entryIds?: string[]; trashIds?: string[] };

const plural = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "entry" : "entries"}`;

/** Actions for the selected entries, docked at the bottom while selecting. */
export function LibraryBulkBar({ collectionId, collections, categories }: { collectionId: string; collections: { id: string; name: string }[]; categories: Category[] }) {
  const router = useRouter();
  const selection = useLibrarySelection();
  const { visible, all } = useLibrary();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newLabel, setNewLabel] = useState(false);
  const [labels, setLabels] = useState(categories);
  if (!selection?.active) return null;

  const ids = [...selection.selected];
  const count = ids.length;
  const others = collections.filter((collection) => collection.id !== collectionId);
  const allVisibleSelected = visible.length > 0 && visible.every((entry) => selection.selected.has(entry.id));
  const onSelected = new Set(all.filter((entry) => selection.selected.has(entry.id)).flatMap((entry) => entry.categoryIds));
  const removable = labels.filter((label) => onSelected.has(label.id));
  const hidden = ids.filter((id) => !visible.some((entry) => entry.id === id)).length;

  async function send(input: BulkEntriesInput): Promise<BulkResponse> {
    return apiFetch<BulkResponse>("/api/entries/bulk", { method: "POST", json: input });
  }

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast.error("Couldn’t change the entries", { description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  const label = (labelId: string, action: "addLabel" | "removeLabel") =>
    run(async () => {
      const name = labels.find((candidate) => candidate.id === labelId)?.name ?? "label";
      const result = await send({ action, entryIds: ids, labelId });
      router.refresh();
      const changed = result.entryIds ?? [];
      if (!changed.length) {
        toast.message(action === "addLabel" ? `All of them already have “${name}”` : `None of them had “${name}”`);
        return;
      }
      offerUndo({
        message: action === "addLabel" ? `Added “${name}” to ${plural(changed.length)}` : `Removed “${name}” from ${plural(changed.length)}`,
        undo: async () => {
          await send({ action: action === "addLabel" ? "removeLabel" : "addLabel", entryIds: changed, labelId });
          router.refresh();
        },
      });
    });

  const pin = (action: "pin" | "unpin") =>
    run(async () => {
      const result = await send({ action, entryIds: ids });
      router.refresh();
      const changed = result.entryIds ?? [];
      if (!changed.length) {
        toast.message(action === "pin" ? "They’re all pinned already" : "None of them were pinned");
        return;
      }
      offerUndo({
        message: action === "pin" ? `Pinned ${plural(changed.length)} to Home` : `Unpinned ${plural(changed.length)} from Home`,
        undo: async () => {
          await send({ action: action === "pin" ? "unpin" : "pin", entryIds: changed });
          router.refresh();
        },
      });
    });

  const move = (destination: { id: string; name: string }) =>
    run(async () => {
      const result = await send({ action: "move", entryIds: ids, collectionId: destination.id });
      const moved = result.moved ?? [];
      selection.stop();
      router.refresh();
      const back = new Map<string, string[]>();
      for (const row of moved) back.set(row.from, [...(back.get(row.from) ?? []), row.id]);
      offerUndo({
        message: `Moved ${plural(moved.length)} to ${destination.name}`,
        undo: async () => {
          let returned = 0;
          for (const [from, entryIds] of back) {
            const undone = await send({ action: "move", entryIds, collectionId: from, expectedCollectionId: destination.id });
            returned += undone.changed;
          }
          router.refresh();
          if (returned < moved.length) throw new Error(`${plural(moved.length - returned)} moved again since, so they stay where they are.`);
        },
      });
    });

  const remove = () =>
    run(async () => {
      const result = await send({ action: "delete", entryIds: ids });
      const trashIds = result.trashIds ?? [];
      setConfirmDelete(false);
      selection.stop();
      router.refresh();
      offerUndo({
        message: `Deleted ${plural(trashIds.length)}`,
        description: `They’re in Recently deleted for ${TRASH_DAYS} days.`,
        undoneMessage: "Restored",
        undo: async () => {
          const restored = await apiFetch<{ restored: string[]; failed: { id: string; message: string }[] }>("/api/trash/restore", {
            method: "POST",
            json: { ids: trashIds },
          });
          router.refresh();
          if (restored.failed.length) {
            throw new Error(`${plural(restored.failed.length)} couldn’t be restored (${restored.failed[0].message}). They’re still in Recently deleted.`);
          }
        },
      });
    });

  const none = count === 0 || busy;
  return (
    <>
      {/* Room below the last row, so the docked bar never covers it. */}
      <div aria-hidden className="h-24" />
      <div
        role="toolbar"
        aria-label={`${plural(count)} selected`}
        className="fixed inset-x-3 bottom-24 z-30 mx-auto flex max-w-3xl flex-wrap items-center gap-1 rounded-2xl border border-border/70 bg-popover/95 p-1.5 shadow-xl backdrop-blur supports-[backdrop-filter]:bg-popover/80 sm:inset-x-6 md:bottom-5"
      >
        <span className="px-2 text-sm font-medium tabular-nums" aria-live="polite">
          {count} selected{hidden ? <span className="text-muted-foreground"> ({hidden} hidden by filters)</span> : null}
        </span>
        <Button
          variant="ghost"
          className="h-9 gap-1.5 px-2.5"
          disabled={busy || visible.length === 0}
          onClick={() => selection.set(allVisibleSelected ? [] : visible.map((entry) => entry.id))}
        >
          {allVisibleSelected ? <Square aria-hidden /> : <CheckSquare aria-hidden />}
          <span className="max-sm:sr-only">{allVisibleSelected ? "Select none" : `Select all ${visible.length}`}</span>
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-9 gap-1.5 px-2.5" disabled={none}>
                <Tag aria-hidden /> <span className="max-sm:sr-only">Labels</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-56">
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Plus aria-hidden /> Add label
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-72 w-52 overflow-y-auto">
                  {labels.map((item) => (
                    <DropdownMenuItem key={item.id} onSelect={() => void label(item.id, "addLabel")}>
                      <span className="truncate">{item.name}</span>
                    </DropdownMenuItem>
                  ))}
                  {labels.length ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem onSelect={() => setNewLabel(true)}>
                    <Plus aria-hidden /> New label…
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger disabled={removable.length === 0}>
                  <X aria-hidden /> Remove label
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-72 w-52 overflow-y-auto">
                  {removable.map((item) => (
                    <DropdownMenuItem key={item.id} onSelect={() => void label(item.id, "removeLabel")}>
                      <span className="truncate">{item.name}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-9 gap-1.5 px-2.5" disabled={none || others.length === 0} title={others.length ? undefined : "No other collections"}>
                <FolderInput aria-hidden /> <span className="max-sm:sr-only">Move</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="max-h-72 w-56 overflow-y-auto">
              <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Move to collection</DropdownMenuLabel>
              {others.map((collection) => (
                <DropdownMenuItem key={collection.id} onSelect={() => void move(collection)}>
                  <span className="truncate">{collection.name}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-9" disabled={none} aria-label="More actions for the selected entries">
                {busy ? <Loader2 aria-hidden className="animate-spin" /> : <MoreHorizontal aria-hidden />}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-52">
              <DropdownMenuItem onSelect={() => void pin("pin")}>
                <Pin aria-hidden /> Pin to Home
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void pin("unpin")}>
                <PinOff aria-hidden /> Unpin from Home
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden /> Delete…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" className="h-9 gap-1.5 px-3" onClick={selection.stop} disabled={busy}>
            Done
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={(open) => { if (!busy) setConfirmDelete(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {plural(count)}?</AlertDialogTitle>
            <AlertDialogDescription>
              They move to Recently deleted with their folders, notes and checklists, where you can restore each of them for {TRASH_DAYS} days.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <Button variant="destructive" disabled={busy} onClick={() => void remove()}>
              {busy ? <Loader2 aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />} Delete {plural(count)}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <NewLabelDialog
        open={newLabel}
        onOpenChange={setNewLabel}
        collectionId={collectionId}
        onCreated={(category) => {
          setLabels((current) => (current.some((item) => item.id === category.id) ? current : sortCategories([...current, category])));
          void label(category.id, "addLabel");
        }}
      />
    </>
  );
}

function NewLabelDialog({
  open,
  onOpenChange,
  collectionId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  onCreated: (category: Category) => void;
}) {
  const inputId = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = categoryNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a label name.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const { category } = await apiFetch<{ category: Category }>("/api/categories", { method: "POST", json: { name: parsed.data, collectionId } });
      onOpenChange(false);
      onCreated(category);
    } catch (createError) {
      setError(errorMessage(createError));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (next) {
          setName("");
          setError(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="rounded-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>New label for the selected entries</DialogTitle>
            <DialogDescription>An existing label with the same name is used instead of a new one.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor={inputId}>Label name</Label>
            <Input
              id={inputId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={MAX_CATEGORY_NAME_LENGTH}
              autoComplete="off"
              autoFocus
              aria-invalid={Boolean(error)}
              disabled={pending}
            />
            {error ? <p role="alert" className="text-sm text-rose">{error}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 aria-hidden className="animate-spin" /> : <Tag aria-hidden />} Add label
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
