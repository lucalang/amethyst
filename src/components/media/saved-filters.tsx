"use client";

import { usePathname } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Bookmark, BookmarkCheck, BookmarkPlus, Check, ChevronDown, Eye, Flag, FlagOff, Loader2, Pencil, RefreshCw, Settings2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { offerUndo } from "@/components/layout/undo";
import { useLibrarySearch } from "@/components/media/library-view";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/components/workspace/client-utils";
import { ApiError, apiFetch } from "@/lib/api-client";
import type { Category } from "@/lib/categories";
import { describeDefaultView, isUsualView, sameView, viewHref, type DefaultView } from "@/lib/default-view";
import type { LibrarySearch } from "@/lib/progress/library";
import {
  MAX_SAVED_FILTER_NAME,
  MAX_SAVED_FILTERS,
  describeSavedFilter,
  isSavedFilterActive,
  savedFilterHref,
  STATUS_LABELS,
  type SavedFilter,
} from "@/lib/saved-filters";

type View = Omit<SavedFilter, "id" | "name">;


/** A name to start from: what the view shows, e.g. "In progress" or "Favorite". */
function suggestName(view: View, labelNames: Record<string, string>): string {
  const label = view.labelIds.map((id) => labelNames[id]).find(Boolean);
  const parts = [view.status !== "all" ? STATUS_LABELS[view.status] : null, label ?? null, view.query ? `“${view.query}”` : null].filter(Boolean);
  return (parts.join(" · ") || "My view").slice(0, MAX_SAVED_FILTER_NAME);
}

/**
 * Saved filters of one collection, as one toolbar menu so they never push the library down:
 * pick a saved combination of search, progress, labels and sort, save the current one, or manage them.
 */
export function SavedFilters({
  collectionId,
  initialFilters,
  search,
  categoryIds,
  categories,
  defaultView,
  showingDefault,
  onDefaultChange,
  onApply,
}: {
  collectionId: string;
  initialFilters: SavedFilter[];
  search: LibrarySearch;
  /** Labels in effect right now (optimistic while the address updates). */
  categoryIds: string[];
  categories: Category[];
  /** What the collection opens with (null: the usual unfiltered view). */
  defaultView: DefaultView | null;
  /** The address has no filters, so the default view is what is shown. */
  showingDefault: boolean;
  onDefaultChange: (view: DefaultView | null) => void;
  /** Show the library at this address (the toolbar shows its own progress). */
  onApply: (href: string) => void;
}) {
  const pathname = usePathname();
  const { query, flushQuery } = useLibrarySearch();
  const [filters, setFilters] = useState(initialFilters);
  const [saving, setSaving] = useState(false);
  const [managing, setManaging] = useState(false);
  const known = new Set(categories.map((category) => category.id));
  const labelNames = Object.fromEntries(categories.map((category) => [category.id, category.name]));
  const current: View = { query: query.trim(), status: search.status, sort: search.sort, labelIds: categoryIds };
  const filtered = current.query !== "" || current.status !== "all" || current.sort !== "recent" || current.labelIds.length > 0;
  const active = filters.find((filter) => isSavedFilterActive(filter, current, known)) ?? null;
  const [savingDefault, setSavingDefault] = useState(false);
  const shownView: DefaultView = { status: current.status, sort: current.sort, labelIds: current.labelIds.filter((id) => known.has(id)) };
  const onDefault = defaultView ? sameView(defaultView, shownView) && !current.query : false;
  const canMakeDefault = defaultView ? !sameView(defaultView, shownView) : !isUsualView(shownView);
  const apply = (href: string) => onApply(href === pathname ? viewHref(pathname, new URLSearchParams(), defaultView) : href);

  async function saveDefault(next: DefaultView | null) {
    const before = defaultView;
    setSavingDefault(true);
    try {
      const { view } = await apiFetch<{ view: DefaultView | null }>(`/api/collections/${collectionId}/default-view`, { method: "PUT", json: { view: next } });
      onDefaultChange(view);
      offerUndo({
        message: view ? "This collection now opens with these filters" : "This collection opens unfiltered again",
        undoneMessage: before ? "Restored the previous default view" : "Removed the default view",
        undo: async () => {
          const { view: back } = await apiFetch<{ view: DefaultView | null }>(`/api/collections/${collectionId}/default-view`, {
            method: "PUT",
            json: { view: before },
          });
          onDefaultChange(back);
        },
      });
    } catch (error) {
      toast.error("Couldn’t change the default view", { description: errorMessage(error) });
    } finally {
      setSavingDefault(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="h-10 max-w-[12rem] min-w-0 gap-2 bg-surface px-3 data-[active=true]:border-amethyst/50 data-[active=true]:bg-amethyst/[0.1]"
            data-active={Boolean(active)}
            aria-label={active ? `Saved filters, showing ${active.name}` : onDefault ? "Saved filters, showing the default view" : "Saved filters"}
          >
            {active ? (
              <BookmarkCheck aria-hidden className="text-amethyst" />
            ) : onDefault ? (
              <Flag aria-hidden className="text-amethyst" />
            ) : (
              <Bookmark aria-hidden className="text-muted-foreground" />
            )}
            <span className="truncate">{active ? active.name : onDefault ? "Default" : "Saved"}</span>
            {filters.length && !active ? <span className="text-xs text-muted-foreground tabular-nums">{filters.length}</span> : null}
            <ChevronDown aria-hidden className="ml-auto opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72 max-w-[calc(100vw-2rem)]">
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Saved filters</DropdownMenuLabel>
          {filters.length ? (
            <div className="max-h-[min(20rem,50vh)] overflow-y-auto">
              <DropdownMenuRadioGroup
                value={active?.id ?? ""}
                onValueChange={(id) => {
                  const filter = filters.find((candidate) => candidate.id === id);
                  if (filter) apply(savedFilterHref(pathname, filter, known));
                }}
              >
                {filters.map((filter) => (
                  <DropdownMenuRadioItem key={filter.id} value={filter.id} className="items-start py-1.5">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{filter.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{describeSavedFilter(filter, labelNames)}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </div>
          ) : (
            <p className="px-2 pb-2 text-xs leading-5 text-muted-foreground">
              None yet. Filter or sort the library, then save it here to come back to it in one step.
            </p>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={!filtered || Boolean(active)}
            onSelect={() => {
              flushQuery();
              setSaving(true);
            }}
          >
            <BookmarkPlus aria-hidden /> {active ? "These filters are saved" : filtered ? "Save current filters…" : "Filter the library to save it"}
          </DropdownMenuItem>
          {filters.length ? (
            <DropdownMenuItem onSelect={() => setManaging(true)}>
              <Settings2 aria-hidden /> Manage saved filters…
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            Opens with
            <span className="mt-0.5 block truncate font-normal text-foreground/80">
              {defaultView ? describeDefaultView(defaultView, labelNames) : "Everything, recently active first"}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuItem disabled={!canMakeDefault || savingDefault} onSelect={() => void saveDefault(shownView)}>
            {savingDefault ? <Loader2 aria-hidden className="animate-spin" /> : <Flag aria-hidden />}
            <span className="min-w-0">
              <span className="block">{canMakeDefault ? "Open with these filters" : "This is the default view"}</span>
              {canMakeDefault && current.query ? <span className="block text-xs text-muted-foreground">Progress, labels and sort; not the search</span> : null}
            </span>
          </DropdownMenuItem>
          {defaultView && !showingDefault && !onDefault ? (
            <DropdownMenuItem onSelect={() => onApply(pathname)}>
              <Eye aria-hidden /> Show the default view
            </DropdownMenuItem>
          ) : null}
          {defaultView ? (
            <DropdownMenuItem disabled={savingDefault} onSelect={() => void saveDefault(null)}>
              <FlagOff aria-hidden /> Open unfiltered instead
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <SaveFilterDialog
        open={saving}
        onOpenChange={setSaving}
        collectionId={collectionId}
        view={current}
        full={filters.length >= MAX_SAVED_FILTERS}
        suggestion={suggestName(current, labelNames)}
        summary={describeSavedFilter(current, labelNames)}
        onSaved={(filter) => setFilters((list) => [...list, filter])}
      />
      <ManageFiltersDialog
        open={managing}
        onOpenChange={setManaging}
        collectionId={collectionId}
        filters={filters}
        setFilters={setFilters}
        current={current}
        filtered={filtered}
        labelNames={labelNames}
      />
    </>
  );
}

function SaveFilterDialog({
  open,
  onOpenChange,
  collectionId,
  view,
  full,
  suggestion,
  summary,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  view: View;
  full: boolean;
  suggestion: string;
  summary: string;
  onSaved: (filter: SavedFilter) => void;
}) {
  const inputId = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give the filter a name.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const { filter } = await apiFetch<{ filter: SavedFilter }>(`/api/collections/${collectionId}/saved-filters`, {
        method: "POST",
        json: { name: trimmed, ...view },
      });
      onSaved(filter);
      onOpenChange(false);
      toast.success(`Saved “${filter.name}”`, { description: "Find it under Saved in the library toolbar." });
    } catch (saveError) {
      setError(errorMessage(saveError));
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
          setName(suggestion);
          setError(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="rounded-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Save these filters</DialogTitle>
            <DialogDescription>Come back to this view of the collection with one tap.</DialogDescription>
          </DialogHeader>
          {full ? (
            <p role="alert" className="text-sm text-rose">
              You have {MAX_SAVED_FILTERS} saved filters here, the most a collection can keep. Delete one in Manage saved filters to save another.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor={inputId}>Name</Label>
                <Input
                  id={inputId}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={MAX_SAVED_FILTER_NAME}
                  autoComplete="off"
                  autoFocus
                  aria-invalid={Boolean(error)}
                  aria-describedby={`${inputId}-summary${error ? ` ${inputId}-error` : ""}`}
                  disabled={pending}
                />
                <p id={`${inputId}-summary`} className="text-xs text-muted-foreground">
                  Shows: {summary}
                </p>
              </div>
              {error ? (
                <p id={`${inputId}-error`} role="alert" className="text-sm text-rose">
                  {error}
                </p>
              ) : null}
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || full}>
              {pending ? <Loader2 aria-hidden className="animate-spin" /> : <BookmarkPlus aria-hidden />} Save filter
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageFiltersDialog({
  open,
  onOpenChange,
  collectionId,
  filters,
  setFilters,
  current,
  filtered,
  labelNames,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  filters: SavedFilter[];
  setFilters: React.Dispatch<React.SetStateAction<SavedFilter[]>>;
  current: View;
  filtered: boolean;
  labelNames: Record<string, string>;
}) {
  const [renaming, setRenaming] = useState<{ id: string; name: string; error: string | null } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  function replace(filter: SavedFilter) {
    setFilters((list) => list.map((candidate) => (candidate.id === filter.id ? filter : candidate)));
  }

  async function rename(event: FormEvent) {
    event.preventDefault();
    if (!renaming) return;
    const original = filters.find((filter) => filter.id === renaming.id);
    const name = renaming.name.trim();
    if (!original || name === original.name) {
      setRenaming(null);
      return;
    }
    if (!name) {
      setRenaming({ ...renaming, error: "Give the filter a name." });
      return;
    }
    setBusy(renaming.id);
    try {
      const { filter } = await apiFetch<{ filter: SavedFilter }>(`/api/saved-filters/${renaming.id}`, { method: "PATCH", json: { name } });
      replace(filter);
      setRenaming(null);
    } catch (error) {
      setRenaming({ ...renaming, error: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  async function update(filter: SavedFilter) {
    setBusy(filter.id);
    const before: View = { query: filter.query, status: filter.status, sort: filter.sort, labelIds: filter.labelIds };
    try {
      const { filter: saved } = await apiFetch<{ filter: SavedFilter }>(`/api/saved-filters/${filter.id}`, { method: "PATCH", json: current });
      replace(saved);
      offerUndo({
        message: `Updated “${filter.name}” to the current filters`,
        undoneMessage: `“${filter.name}” shows what it did before`,
        undo: async () => {
          const { filter: back } = await apiFetch<{ filter: SavedFilter }>(`/api/saved-filters/${filter.id}`, { method: "PATCH", json: before });
          replace(back);
        },
      });
    } catch (error) {
      toast.error(`Couldn’t update “${filter.name}”`, { description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  async function remove(filter: SavedFilter) {
    setBusy(filter.id);
    try {
      await apiFetch(`/api/saved-filters/${filter.id}`, { method: "DELETE" });
      setFilters((list) => list.filter((candidate) => candidate.id !== filter.id));
      offerUndo({
        message: `Deleted saved filter “${filter.name}”`,
        undoneMessage: `Saved “${filter.name}” again`,
        undo: async () => {
          try {
            const { filter: again } = await apiFetch<{ filter: SavedFilter }>(`/api/collections/${collectionId}/saved-filters`, {
              method: "POST",
              json: { name: filter.name, query: filter.query, status: filter.status, sort: filter.sort, labelIds: filter.labelIds },
            });
            setFilters((list) => [...list, again]);
          } catch (error) {
            if (error instanceof ApiError && error.code === "name_taken") throw new Error(`A saved filter named “${filter.name}” exists again already.`);
            throw error;
          }
        },
      });
    } catch (error) {
      toast.error(`Couldn’t delete “${filter.name}”`, { description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (!next) setRenaming(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="rounded-lg sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Saved filters</DialogTitle>
          <DialogDescription>Rename them, point them at what the library shows now, or delete them.</DialogDescription>
        </DialogHeader>
        {filters.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            No saved filters left. Filter the library, then choose Saved → Save current filters.
          </p>
        ) : (
          <ul aria-label="Saved filters" className="-mx-1 grid max-h-[60vh] gap-1.5 overflow-y-auto px-1">
            {filters.map((filter) => {
              const editing = renaming?.id === filter.id ? renaming : null;
              const pending = busy === filter.id;
              return (
                <li key={filter.id} aria-busy={pending} className="rounded-md border border-border bg-foreground/[0.02] px-3 py-2.5">
                  {editing ? (
                    <form onSubmit={rename} className="grid gap-2">
                      <div className="flex items-center gap-1.5">
                        <Label htmlFor={`rename-${filter.id}`} className="sr-only">Name for {filter.name}</Label>
                        <Input
                          id={`rename-${filter.id}`}
                          value={editing.name}
                          onChange={(event) => setRenaming({ ...editing, name: event.target.value, error: null })}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") {
                              event.stopPropagation();
                              setRenaming(null);
                            }
                          }}
                          maxLength={MAX_SAVED_FILTER_NAME}
                          autoComplete="off"
                          autoFocus
                          aria-invalid={Boolean(editing.error)}
                          disabled={pending}
                          className="h-9 min-w-0 flex-1"
                        />
                        <Button type="submit" size="icon" className="size-9" disabled={pending} aria-label="Save name">
                          {pending ? <Loader2 aria-hidden className="animate-spin" /> : <Check aria-hidden />}
                        </Button>
                        <Button type="button" variant="ghost" size="icon" className="size-9" disabled={pending} aria-label="Cancel renaming" onClick={() => setRenaming(null)}>
                          <X aria-hidden />
                        </Button>
                      </div>
                      {editing.error ? <p role="alert" className="text-xs text-rose">{editing.error}</p> : null}
                    </form>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{filter.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{describeSavedFilter(filter, labelNames)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {filtered ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-9 text-muted-foreground"
                            disabled={Boolean(busy)}
                            aria-label={`Update ${filter.name} to the current filters`}
                            title="Update to the current filters"
                            onClick={() => void update(filter)}
                          >
                            {pending ? <Loader2 aria-hidden className="animate-spin" /> : <RefreshCw aria-hidden />}
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-9 text-muted-foreground"
                          disabled={Boolean(busy)}
                          aria-label={`Rename ${filter.name}`}
                          title="Rename"
                          onClick={() => setRenaming({ id: filter.id, name: filter.name, error: null })}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-9 text-muted-foreground hover:text-destructive"
                          disabled={Boolean(busy)}
                          aria-label={`Delete ${filter.name}`}
                          title="Delete"
                          onClick={() => void remove(filter)}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={Boolean(busy)} onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
