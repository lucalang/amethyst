"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle, FileText, FolderOpen, LibraryBig, ListPlus, ListTodo, Loader2, PenLine, Plus, Search, Settings, Settings2, type LucideIcon } from "lucide-react";
import { openQuickCapture } from "@/components/capture/quick-capture-dialog";
import { useSettings } from "@/components/layout/settings-context";
import { useSlimMode } from "@/components/layout/slim";
import { apiFetch } from "@/lib/api-client";
import { collectionPath, entryPath, type LibraryCategory } from "@/lib/collections";
import { EMPTY_PALETTE, matchScore, PALETTE_SOURCES, PLACE_AREAS, type PaletteResults, type PaletteSource, type PlaceArea } from "@/lib/palette";
import { availablePlaces } from "@/lib/places";
import { searchSettings } from "@/lib/settings-search";
import { slimHides } from "@/lib/slim";
import { cn } from "@/lib/utils";
import { useCurrentCollectionId } from "./current-collection";

type Item = {
  id: string;
  label: string;
  detail?: string;
  icon: LucideIcon;
  /** Done tasks are shown struck through. */
  muted?: boolean;
  href: string;
  /** Runs instead of opening `href` (commands that open something on this page). */
  run?: () => void;
  score: number;
};
type Group = { id: string; label: string; items: Item[] };

const LIMITS = { actions: 4, collections: 6, places: 8, settings: 5 };
/** Sources the server answers; the rest are local. */
const SERVER_SOURCES: PaletteSource[] = ["recent", "entries", "notes", "lists", "tasks"];

export default function PaletteBody({ collections, admin, onClose }: { collections: LibraryCategory[]; admin: boolean; onClose: () => void }) {
  const router = useRouter();
  const slim = useSlimMode();
  const { paletteHidden, paletteCompletedTasks } = useSettings();
  const hidden = useMemo(() => new Set<string>(paletteHidden), [paletteHidden]);
  const hiddenAreas = useMemo(() => new Set(PLACE_AREAS.filter((area) => hidden.has(`area:${area}`))) as ReadonlySet<PlaceArea>, [hidden]);
  const skip = SERVER_SOURCES.filter((source) => hidden.has(`source:${source}`)).join(",");
  const nothing = PALETTE_SOURCES.every((source) => hidden.has(`source:${source}`));
  const listId = useId();
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const currentId = useCurrentCollectionId(collections);
  const current = collections.find((collection) => collection.id === currentId) ?? collections[0];

  // Server results follow the typed text after a short pause; local ones are instant.
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 150);
    return () => window.clearTimeout(timer);
  }, [query]);
  const server = useQuery({
    queryKey: ["palette", debounced, skip, paletteCompletedTasks],
    queryFn: ({ signal }) =>
      apiFetch<PaletteResults>(`/api/palette?q=${encodeURIComponent(debounced)}&skip=${skip}${paletteCompletedTasks ? "&completed=1" : ""}`, { signal }),
    enabled: !nothing && SERVER_SOURCES.some((source) => !hidden.has(`source:${source}`)),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    retry: 1,
  });
  const remote = server.data ?? EMPTY_PALETTE;
  const q = useDeferredValue(query.trim());

  const groups = useMemo<Group[]>(() => {
    const rank = (items: Item[], limit?: number) =>
      items
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
    const score = (...texts: (string | undefined)[]) => Math.max(...texts.map((text) => (text ? matchScore(text, q) : 0)));

    const actions: Item[] = [
      { id: "capture-note", label: "Capture a quick note", detail: "Quick capture", icon: PenLine, href: "/notes", run: () => openQuickCapture("note"), score: score("Capture a quick note", "Quick capture note write") * 0.95 },
      { id: "capture-task", label: "Add a To Do task", detail: "Quick capture", icon: ListPlus, href: "/tasks", run: () => openQuickCapture("task"), score: score("Add a To Do task", "Quick capture task todo") * 0.94 },
    ];
    if (current) {
      actions.push({ id: "new-entry", label: `New entry in ${current.name}`, icon: Plus, href: `${collectionPath(current)}/new`, score: score("New entry", `Add entry ${current.name}`) });
    }
    if (q) {
      for (const collection of collections) {
        if (collection.id === current?.id) continue;
        actions.push({ id: `new-entry-${collection.id}`, label: `New entry in ${collection.name}`, icon: Plus, href: `${collectionPath(collection)}/new`, score: score(`New entry ${collection.name}`) * 0.9 });
      }
    }

    const places = availablePlaces({ slim, admin, hiddenAreas }).map<Item>((place) => ({
      id: `place-${place.id}`,
      label: place.label,
      detail: place.detail,
      icon: place.icon,
      href: place.href,
      // Names count most; area and extra words still find a place ("arcade wagers", "skins").
      score: q ? Math.max(score(place.label), score(`${place.detail ?? ""} ${place.label}`) * 0.8, score(place.keywords) * 0.5) : place.primary ? 1 : 0,
    }));

    const collectionItems = collections.map<Item>((collection) => ({
      id: `collection-${collection.id}`,
      label: collection.name,
      detail: "Collection",
      icon: LibraryBig,
      href: collectionPath(collection),
      score: score(collection.name),
    }));

    const entries = remote.entries.map<Item>((entry, index) => ({
      id: `entry-${entry.id}`,
      label: entry.title,
      detail: entry.collectionName,
      icon: FolderOpen,
      // Recently opened entries continue where you left off.
      href: !q && entry.lastFileId ? `${entryPath(entry)}?file=${entry.lastFileId}` : entryPath(entry),
      score: q ? Math.max(score(entry.title), 20) - index * 0.01 : 50 - index,
    }));
    const notes = remote.notes.map<Item>((note, index) => ({ id: `note-${note.id}`, label: note.name, detail: "Quick note", icon: FileText, href: `/notes/${note.id}`, score: q ? Math.max(score(note.name), 20) : 10 - index }));
    const lists = remote.lists.map<Item>((list) => ({ id: `list-${list.id}`, label: list.name, detail: "To Do list", icon: ListTodo, href: `/tasks/lists/${list.id}`, score: q ? Math.max(score(list.name), 20) : 0 }));
    const tasks = remote.tasks.filter((task) => paletteCompletedTasks || !task.completed).map<Item>((task) => ({
      id: `task-${task.id}`,
      label: task.title,
      detail: task.listName ? `${task.completed ? "Completed · " : ""}${task.listName}` : undefined,
      icon: task.completed ? CheckCircle2 : Circle,
      muted: task.completed,
      href: `/tasks/lists/${task.listId}?task=${task.id}`,
      score: Math.max(score(task.title), 20) - (task.completed ? 10 : 0),
    }));
    const settings = q && !hidden.has("source:settings")
      ? searchSettings(q)
          .filter((item) => !(slim && slimHides(item.href)))
          .slice(0, LIMITS.settings)
          .map<Item>((item, index) => ({ id: `setting-${item.href}`, label: item.label, detail: "Setting", icon: Settings, href: item.href, score: 10 - index }))
      : [];

    const on = (source: PaletteSource, items: Item[]) => (hidden.has(`source:${source}`) ? [] : items);
    const result: Group[] = q
      ? [
          { id: "actions", label: "Commands", items: on("commands", rank(actions, LIMITS.actions)) },
          { id: "places", label: "Places", items: on("places", rank(places, LIMITS.places)) },
          { id: "entries", label: "Entries", items: on("entries", rank(entries)) },
          { id: "collections", label: "Collections", items: on("collections", rank(collectionItems, LIMITS.collections)) },
          { id: "notes", label: "Quick notes", items: on("notes", rank(notes)) },
          { id: "lists", label: "To Do lists", items: on("lists", rank(lists)) },
          { id: "tasks", label: "Tasks", items: on("tasks", rank(tasks)) },
          { id: "settings", label: "Settings", items: settings },
        ]
      : [
          { id: "recent", label: "Recently opened", items: on("recent", rank(entries)) },
          { id: "collections", label: "Collections", items: on("collections", collectionItems.slice(0, 8)) },
          { id: "places", label: "Go to", items: on("places", rank(places)) },
          { id: "actions", label: "Commands", items: on("commands", rank(actions)) },
          { id: "notes", label: "Recent quick notes", items: on("notes", rank(notes)) },
        ];
    return result.filter((group) => group.items.length > 0);
  }, [q, collections, current, remote, slim, admin, hidden, hiddenAreas, paletteCompletedTasks]);

  const flat = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const active = flat.find((item) => item.id === activeId) ?? flat[0] ?? null;
  const optionId = (item: Item) => `${listId}-${item.id}`;

  function go(item: Item) {
    onClose();
    // Counted for Settings → Stats; a failed count never blocks the command.
    void apiFetch("/api/palette", { method: "POST", keepalive: true }).catch(() => undefined);
    // After the palette has closed, so focus moves into what the command opens.
    if (item.run) requestAnimationFrame(item.run);
    else router.push(item.href);
  }

  function move(delta: number) {
    if (!flat.length) return;
    const index = active ? flat.indexOf(active) : -1;
    const next = flat[(index + delta + flat.length) % flat.length];
    setActiveId(next.id);
    requestAnimationFrame(() => document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" }));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || (event.key === "n" && event.ctrlKey)) {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp" || (event.key === "p" && event.ctrlKey)) {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Enter" && active && !event.nativeEvent.isComposing) {
      event.preventDefault();
      go(active);
    }
  }

  const searching = debounced !== query.trim() || server.isFetching;
  const failed = server.isError && !server.data;

  return (
    <>
      <div className="flex items-center gap-3 border-b border-white/[0.08] px-4">
        {searching ? <Loader2 aria-hidden className="size-4 shrink-0 animate-spin text-amethyst" /> : <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
        <input
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={active ? optionId(active) : undefined}
          aria-autocomplete="list"
          aria-label="Search entries, collections, pages, notes, lists, tasks and settings"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveId(null);
            listRef.current?.scrollTo({ top: 0 });
          }}
          onKeyDown={onKeyDown}
          maxLength={100}
          placeholder="Search or jump to…"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        <kbd className="hidden rounded border border-white/15 px-1.5 py-0.5 text-[11px] text-muted-foreground pointer-fine:inline">Esc</kbd>
      </div>

      <div ref={listRef} id={listId} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-2">
        {groups.map((group) => (
          <div key={group.id} role="group" aria-labelledby={`${listId}-${group.id}-label`} className="mb-1 last:mb-0">
            <div id={`${listId}-${group.id}-label`} role="presentation" className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {group.label}
            </div>
            {group.items.map((item) => {
              const selected = item.id === active?.id;
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  id={optionId(item)}
                  role="option"
                  aria-selected={selected}
                  onPointerMove={() => {
                    if (!selected) setActiveId(item.id);
                  }}
                  onClick={() => go(item)}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 text-sm",
                    selected ? "bg-amethyst/15 text-foreground" : "text-foreground/90",
                  )}
                >
                  <Icon aria-hidden className={cn("size-4 shrink-0", selected ? "text-amethyst" : "text-muted-foreground", item.muted && "text-amethyst/70")} />
                  <span className={cn("min-w-0 flex-1 truncate", item.muted && "text-muted-foreground line-through decoration-white/30")}>{item.label}</span>
                  {item.detail ? <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">{item.detail}</span> : null}
                </div>
              );
            })}
          </div>
        ))}
        {nothing ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Everything is turned off for the palette.{" "}
            <Link href="/settings/command-palette" onClick={onClose} className="font-medium text-foreground underline underline-offset-2">
              Choose what it shows
            </Link>
          </p>
        ) : groups.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground" role="status">
            {searching ? "Searching…" : q ? `Nothing found for “${q}”.` : "Start typing to search."}
          </p>
        ) : null}
        {failed ? (
          <p role="alert" className="px-3 py-2 text-xs text-rose">
            Entries, notes and tasks couldn’t be searched right now. Pages, collections and settings still work.
          </p>
        ) : null}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {searching ? "" : `${flat.length} ${flat.length === 1 ? "result" : "results"}`}
      </p>
      <div className="flex items-center gap-4 border-t border-white/[0.08] px-4 py-2 text-[11px] text-muted-foreground">
        <span className="hidden pointer-fine:inline"><kbd className="font-sans">↑ ↓</kbd> choose</span>
        <span className="hidden pointer-fine:inline"><kbd className="font-sans">Enter</kbd> open</span>
        <span className="hidden pointer-fine:inline"><kbd className="font-sans">Esc</kbd> close</span>
        <Link
          href="/settings/command-palette"
          onClick={onClose}
          className="ml-auto inline-flex min-h-8 items-center gap-1.5 rounded px-1.5 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <Settings2 aria-hidden className="size-3.5" /> Customize
        </Link>
      </div>
    </>
  );
}
