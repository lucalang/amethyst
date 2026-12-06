"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { ArrowDownWideNarrow, ListFilter, Loader2, Search, X } from "lucide-react";
import { CategoryChip, CategoryFilter } from "@/components/categories/category-picker";
import { LayoutSwitcher } from "@/components/media/collection-layout";
import { MAX_QUERY_LENGTH, useLibrary, useLibrarySearch } from "@/components/media/library-view";
import { SavedFilters } from "@/components/media/saved-filters";
import { SelectionToggle } from "@/components/media/library-selection";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CATEGORY_PARAM, type Category } from "@/lib/categories";
import { explicitViewParams, hasViewParams, viewHref, type DefaultView } from "@/lib/default-view";
import type { LibrarySearch } from "@/lib/progress/library";
import type { SavedFilter } from "@/lib/saved-filters";
import { FOCUS_SEARCH_KEY } from "@/lib/shortcuts";

export function LibraryControls({
  search,
  label,
  collectionId,
  categories,
  savedFilters,
  defaultView,
}: {
  search: LibrarySearch;
  label: string;
  collectionId: string;
  categories: Category[];
  savedFilters: SavedFilter[];
  /** What the collection opens with when the address has no filters. */
  defaultView: DefaultView | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [view, setView] = useState(defaultView);
  const [serverView, setServerView] = useState(defaultView);
  if (serverView !== defaultView) {
    setServerView(defaultView);
    setView(defaultView);
  }
  const showingDefault = view !== null && !hasViewParams(searchParams);
  const [pending, startTransition] = useTransition();
  const [selectedCategories, setSelectedCategories] = useOptimistic(search.categories);
  const { query, setQuery, flushQuery } = useLibrarySearch();
  const { categoryCounts } = useLibrary();

  useEffect(() => {
    try {
      if (sessionStorage.getItem(FOCUS_SEARCH_KEY) !== "1") return;
      sessionStorage.removeItem(FOCUS_SEARCH_KEY);
    } catch {
      return;
    }
    document.getElementById("library-search")?.focus();
  }, []);

  // Typed queries reach the URL after a short pause; write any pending one first so it is kept.
  // A default view shown implicitly is spelled out, so changing one filter keeps the others.
  function currentParams(defaults = view) {
    flushQuery();
    return explicitViewParams(new URLSearchParams(window.location.search), defaults);
  }

  function update(key: string, value: string, defaultValue: string) {
    const next = currentParams();
    if (value === defaultValue) next.delete(key);
    else next.set(key, value);
    startTransition(() => router.replace(viewHref(pathname, next, view), { scroll: false }));
  }

  function updateCategories(ids: string[]) {
    const next = currentParams();
    startTransition(() => {
      setSelectedCategories(ids);
      if (ids.length) next.set(CATEGORY_PARAM, ids.join(","));
      else next.delete(CATEGORY_PARAM);
      router.replace(viewHref(pathname, next, view), { scroll: false });
    });
  }

  /** After the default changes, keep showing what is on screen and pick up the saved value. */
  function defaultChanged(next: DefaultView | null) {
    const params = currentParams();
    setView(next);
    startTransition(() => {
      router.replace(viewHref(pathname, params, next), { scroll: false });
      router.refresh();
    });
  }

  const activeCategories = selectedCategories
    .map((id) => categories.find((category) => category.id === id))
    .filter((category): category is Category => Boolean(category));
  const filtered = search.status !== "all" || query.trim() !== "" || activeCategories.length > 0;

  return (
    <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <form
        action={pathname}
        method="get"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          flushQuery();
        }}
        className="group/search flex h-10 w-full min-w-0 items-center gap-2.5 rounded-md border border-input bg-surface px-3 transition-[border-color,box-shadow,background-color] duration-200 hover:border-amethyst/50 hover:bg-surface-raised hover:shadow-[0_0_0_3px_rgb(var(--accent-rgb)/0.08)] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40 sm:w-80"
      >
        <label htmlFor="library-search" className="sr-only">
          Search {label}
        </label>
        {pending ? <Loader2 aria-hidden className="size-4 shrink-0 animate-spin text-amethyst" /> : <Search aria-hidden className="size-4 shrink-0 text-muted-foreground transition-[color,scale] duration-200 group-hover/search:text-amethyst group-focus-within/search:scale-110 group-focus-within/search:text-amethyst" />}
        <input
          id="library-search"
          name="q"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          maxLength={MAX_QUERY_LENGTH}
          placeholder={`Search ${label.toLowerCase()}`}
          autoComplete="off"
          enterKeyHint="search"
          className="h-full w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {search.status !== "all" ? <input type="hidden" name="status" value={search.status} /> : null}
        {search.sort !== "recent" ? <input type="hidden" name="sort" value={search.sort} /> : null}
        {activeCategories.length ? <input type="hidden" name={CATEGORY_PARAM} value={activeCategories.map((category) => category.id).join(",")} /> : null}
      </form>
      <Select value={search.status} onValueChange={(value) => update("status", value, "all")}>
        <SelectTrigger className="min-w-[9.5rem] flex-1 sm:w-44 sm:flex-none" aria-label="Filter by progress" data-active={search.status !== "all"}>
          <ListFilter aria-hidden className="size-4 text-muted-foreground max-sm:hidden" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          <SelectItem value="all">Any progress</SelectItem>
          <SelectItem value="in_progress">In progress</SelectItem>
          <SelectItem value="not_started">Not started</SelectItem>
          <SelectItem value="completed">Completed</SelectItem>
        </SelectContent>
      </Select>
      <CategoryFilter
        categories={categories}
        collectionId={collectionId}
        selected={activeCategories.map((category) => category.id)}
        counts={categoryCounts}
        onChange={updateCategories}
      />
      <Select value={search.sort} onValueChange={(value) => update("sort", value, "recent")}>
        <SelectTrigger className="min-w-[9.5rem] flex-1 sm:w-48 sm:flex-none" aria-label="Sort" data-active={search.sort !== "recent"}>
          <ArrowDownWideNarrow aria-hidden className="size-4 text-muted-foreground max-sm:hidden" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          <SelectItem value="recent">Recently active</SelectItem>
          <SelectItem value="added">Recently added</SelectItem>
          <SelectItem value="title">Title A–Z</SelectItem>
          <SelectItem value="progress">Most progress</SelectItem>
        </SelectContent>
      </Select>
      <SavedFilters
        collectionId={collectionId}
        initialFilters={savedFilters}
        search={search}
        categoryIds={activeCategories.map((category) => category.id)}
        categories={categories}
        defaultView={view}
        showingDefault={showingDefault}
        onDefaultChange={defaultChanged}
        onApply={(href) => {
          flushQuery();
          startTransition(() => router.replace(href, { scroll: false }));
        }}
      />
      {filtered ? (
        <Button asChild variant="outline" size="icon-lg" className="size-10 bg-surface" aria-label="Clear filters" title="Clear filters">
          <Link href={viewHref(pathname, new URLSearchParams(), view)} replace scroll={false}>
            <X aria-hidden />
          </Link>
        </Button>
      ) : null}
      <span role="status" className="sr-only">{pending ? "Updating library" : ""}</span>
      <div className="ml-auto flex items-center gap-2">
        <SelectionToggle />
        <LayoutSwitcher />
      </div>
    </div>

    {activeCategories.length ? (
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Active label filters" role="group">
        <span className="mr-1 text-xs text-muted-foreground">{activeCategories.length === 1 ? "Label" : "All of"}</span>
        {activeCategories.map((category) => (
          <CategoryChip
            key={category.id}
            name={category.name}
            onRemove={() => updateCategories(activeCategories.filter((other) => other.id !== category.id).map((other) => other.id))}
          />
        ))}
        <button
          type="button"
          onClick={() => updateCategories([])}
          className="ml-1 inline-flex h-7 items-center rounded-full border border-border bg-foreground/[0.02] px-2.5 text-xs font-medium text-muted-foreground transition-[color,background-color,border-color,scale] duration-150 outline-none select-none hover:border-amethyst/45 hover:bg-amethyst/[0.08] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          Clear labels
        </button>
      </div>
    ) : null}
    </div>
  );
}
