import "server-only";
import { readCollectionIdentity, type CollectionIdentity } from "@/lib/collection-identity";
import { entryPath } from "@/lib/collections";
import type { CoverShape } from "@/lib/cover-shape";
import { fanKey, type FanItem } from "@/lib/home-fan";
import { MAX_WALL_ENTRIES, type HomeWall } from "@/lib/preferences";
import { EMPTY_SUMMARY, type LibraryEntry } from "@/lib/progress/library";
import { RELEASE_HORIZON_DAYS } from "@/lib/home-widgets";
import type { AuthContext } from "@/lib/supabase/auth";
import { dateInZone, shiftDate } from "@/lib/tasks/model";
import { automaticPreviews, chosenPreviews } from "./collection-covers";
import { loadCollections } from "./collections";
import { fetchAll } from "./fetch-all";
import { loadProfile } from "./preferences";

/** One "continue" entry plus up to six recently opened ones. */
const VISIT_LIMIT = 7;
const PIN_LIMIT = 48;
const TASK_LIMIT = 8;
/** Random-pick candidates sent with Home, so shuffling never waits for the server. */
const PICK_POOL = 24;
const RELEASE_LIMIT = 8;

export type HomePreview = { id: string; title: string; coverUrl: string | null; coverShape: CoverShape; href: string };
export type HomeCollection = {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string | null;
  accentColor: string | null;
  bannerUrl: string | null;
  identity: CollectionIdentity;
  entryCount: number;
  /** Entries with cover artwork, i.e. what the fan picker can offer from this collection. */
  coverCount: number;
  previews: HomePreview[];
  /** True when the previews are artwork the user chose rather than automatic picks. */
  customCovers: boolean;
};
export type HomeTask = { id: string; label: string; dueDate: string | null; starred: boolean; href: string; entryTitle: string; fileName: string };
export type HomeContinue = {
  entry: LibraryEntry;
  collectionName: string;
  bannerUrl: string | null;
  file: { name: string; kind: string } | null;
  href: string;
};
export type HomeFeaturedEntry = { entry: LibraryEntry; collectionName: string; bannerUrl: string | null; href: string };
export type WallTile = { src: string; shape: CoverShape };
/** An entry offered by a Home widget. */
export type HomeWidgetEntry = {
  id: string;
  title: string;
  coverUrl: string | null;
  coverShape: CoverShape;
  href: string;
  collectionName: string;
  accentColor: string | null;
};
export type HomeRelease = HomeWidgetEntry & { releaseDate: string };
export type HomeData = {
  displayName: string;
  avatarUrl: string | null;
  motto: string | null;
  collections: HomeCollection[];
  counts: { collections: number; entries: number };
  continueEntry: HomeContinue | null;
  recent: LibraryEntry[];
  pinned: LibraryEntry[];
  tasks: HomeTask[];
  /** Open starred checklist tasks: dated ones by due date first, then undated in checklist order. */
  favoriteTasks: HomeTask[];
  /** The artwork the user picked for the cover fan, in order. Never derived from visits. */
  fan: FanItem[];
  /** The entry featured on Home; null when none is set or it was deleted. */
  featured: HomeFeaturedEntry | null;
  /** Covers for the Flashy artwork wall from the member's choice; null = automatic. */
  wallTiles: WallTile[] | null;
  /** The hand-picked wall entries that still exist, in order (for Customize Home). */
  wallPicks: FanItem[];
  /** A shuffled sample for the Random pick widget (entries with artwork first). */
  picks: HomeWidgetEntry[];
  /** Entries whose release date is today or later (from yesterday, so any time zone's today is included), soonest first. */
  releases: HomeRelease[];
};

function check<T>(result: { data: T; error: { code?: string } | null }): T {
  if (result.error) throw new Error(`Query failed (${result.error.code ?? "unknown"})`);
  return result.data;
}

/**
 * Everything the Home dashboard shows, scoped to the signed-in user by RLS.
 */
export async function loadHome(
  ctx: AuthContext,
  featuredEntryId: Promise<string | null> | string | null = null,
  wallSetting: Promise<HomeWall | null> | HomeWall | null = null,
  timeZoneSetting: Promise<string> | string = "",
): Promise<HomeData> {
  const { supabase } = ctx;
  const [collections, entries, visits, pins, tasks, favorites, profile, fanRows, coverRows, featuredRequest, wall, timeZone] = await Promise.all([
    loadCollections(ctx),
    fetchAll(
      (from, to) =>
        supabase
          .from("entries")
          .select("id, slug, collection_id, kind, title, cover_url, cover_shape, banner_url, frame, progress_label, release_date, created_at, updated_at")
          .order("updated_at", { ascending: false })
          .order("id")
          .range(from, to),
      200_000,
    ),
    supabase.from("entry_visits").select("entry_id, last_file_id, visited_at").order("visited_at", { ascending: false }).limit(VISIT_LIMIT).then(check),
    supabase.from("entry_pins").select("entry_id, pinned_at").order("pinned_at", { ascending: false }).limit(PIN_LIMIT).then(check),
    supabase
      .from("workspace_checklist_items")
      .select("id, file_id, label, due_date, starred")
      .eq("checked", false)
      .not("due_date", "is", null)
      .order("due_date")
      .order("position")
      .order("id")
      .limit(TASK_LIMIT)
      .then(check),
    fetchAll((from, to) =>
      supabase
        .from("workspace_checklist_items")
        .select("id, file_id, label, due_date, starred")
        .eq("checked", false)
        .eq("starred", true)
        .order("due_date", { nullsFirst: false })
        .order("position")
        .order("id")
        .range(from, to),
    ),
    loadProfile(ctx),
    supabase.from("home_fan_items").select("id, entry_id, image_url, image_shape").order("position").then(check),
    supabase.from("collection_cover_items").select("id, collection_id, entry_id, image_url, image_shape").order("position").then(check),
    featuredEntryId,
    wallSetting,
    timeZoneSetting,
  ]);

  const entryById = new Map(entries.map((entry) => [entry.id, entry]));
  const visitRows = (visits ?? []).filter((visit) => entryById.has(visit.entry_id));
  const pinRows = (pins ?? []).filter((pin) => entryById.has(pin.entry_id));
  const pinnedIds = new Set(pinRows.map((pin) => pin.entry_id));
  const last = visitRows[0];
  const fileIds = [...new Set([...[...(tasks ?? []), ...(favorites ?? [])].map((task) => task.file_id), ...(last?.last_file_id ? [last.last_file_id] : [])])];
  const featuredId = featuredRequest && entryById.has(featuredRequest) ? featuredRequest : null;
  const shownIds = [...new Set([...visitRows.map((visit) => visit.entry_id), ...pinRows.map((pin) => pin.entry_id), ...(featuredId ? [featuredId] : [])])];

  const [summaries, nodes] = await Promise.all([
    shownIds.length ? supabase.from("entry_workspace_summary").select("*").in("entry_id", shownIds).then(check) : [],
    fileIds.length ? supabase.from("workspace_nodes").select("id, entry_id, name, kind").in("id", fileIds).then(check) : [],
  ]);
  const summaryById = new Map((summaries ?? []).map((row) => [row.entry_id, row]));
  const nodeById = new Map((nodes ?? []).map((node) => [node.id, node]));

  const toLibraryEntry = (id: string): LibraryEntry => {
    const entry = entryById.get(id)!;
    const row = summaryById.get(id);
    return {
      id: entry.id,
      slug: entry.slug,
      collection_id: entry.collection_id,
      kind: entry.kind as LibraryEntry["kind"],
      title: entry.title,
      coverUrl: entry.cover_url,
      coverShape: entry.cover_shape,
      categoryIds: [],
      createdAt: entry.created_at,
      lastActivityAt: row?.last_activity_at ?? entry.updated_at,
      summary: row
        ? { filesTotal: row.files_total ?? 0, checklistTotal: row.checklist_total ?? 0, checklistChecked: row.checklist_checked ?? 0 }
        : EMPTY_SUMMARY,
      pinned: pinnedIds.has(id),
      progressLabel: entry.progress_label,
      frame: entry.frame,
    };
  };

  const collectionNames = new Map(collections.map((collection) => [collection.id, collection.name]));
  let continueEntry: HomeContinue | null = null;
  if (last) {
    const entry = toLibraryEntry(last.entry_id);
    const node = last.last_file_id ? nodeById.get(last.last_file_id) : undefined;
    const file = node && node.entry_id === entry.id && node.kind !== "folder" ? node : null;
    continueEntry = {
      entry,
      collectionName: collectionNames.get(entryById.get(entry.id)!.collection_id) ?? "",
      bannerUrl: entryById.get(entry.id)!.banner_url,
      file: file ? { name: file.name, kind: file.kind } : null,
      href: file ? `${entryPath(entry)}?file=${file.id}` : entryPath(entry),
    };
  }

  const byCollection = new Map<string, typeof entries>();
  for (const entry of entries) {
    const list = byCollection.get(entry.collection_id);
    if (list) list.push(entry);
    else byCollection.set(entry.collection_id, [entry]);
  }

  const coversByCollection = new Map<string, NonNullable<typeof coverRows>>();
  for (const row of coverRows ?? []) {
    const list = coversByCollection.get(row.collection_id);
    if (list) list.push(row);
    else coversByCollection.set(row.collection_id, [row]);
  }

  const toFanEntry = (entry: (typeof entries)[number]): FanItem => ({
    key: fanKey({ entryId: entry.id }),
    kind: "entry",
    entryId: entry.id,
    title: entry.title,
    collectionName: collectionNames.get(entry.collection_id) ?? "",
    coverUrl: entry.cover_url,
    coverShape: entry.cover_shape,
    frame: entry.frame,
  });

  // Exactly what the user picked; an entry that is gone is skipped, never replaced.
  const fan: FanItem[] = (fanRows ?? []).flatMap((row): FanItem[] => {
    if (row.image_url) return [{ key: fanKey({ imageUrl: row.image_url }), kind: "image", url: row.image_url, shape: row.image_shape }];
    const entry = row.entry_id ? entryById.get(row.entry_id) : undefined;
    return entry ? [toFanEntry(entry)] : [];
  });

  const wallPicks = (wall?.entries ?? []).flatMap((id) => {
    const entry = entryById.get(id);
    return entry ? [toFanEntry(entry)] : [];
  });
  let wallSource: { cover_url: string | null; cover_shape: CoverShape }[] = [];
  if (wall?.source === "entries") wallSource = wallPicks.flatMap((item) => (item.kind === "entry" ? [entryById.get(item.entryId)!] : []));
  else if (wall?.source === "collections") {
    const chosen = new Set(wall.collections);
    wallSource = entries.filter((entry) => chosen.has(entry.collection_id));
  }
  const wallArt = wallSource.flatMap((entry) => (entry.cover_url ? [{ src: entry.cover_url, shape: entry.cover_shape }] : [])).slice(0, MAX_WALL_ENTRIES);
  // Nothing usable falls back to the automatic wall rather than an empty stage.
  const wallTiles = wallArt.length ? wallArt : null;

  const accentByCollection = new Map(collections.map((collection) => [collection.id, collection.accent_color ?? null]));
  const toWidgetEntry = (entry: (typeof entries)[number]): HomeWidgetEntry => ({
    id: entry.id,
    title: entry.title,
    coverUrl: entry.cover_url,
    coverShape: entry.cover_shape,
    href: entryPath(entry),
    collectionName: collectionNames.get(entry.collection_id) ?? "",
    accentColor: accentByCollection.get(entry.collection_id) ?? null,
  });
  const withArt = entries.filter((entry) => entry.cover_url);
  const picks = sample(withArt.length >= 3 ? withArt : entries, PICK_POOL).map(toWidgetEntry);
  const today = dateInZone(new Date(), timeZone);
  const from = shiftDate(today, -1);
  const until = shiftDate(today, RELEASE_HORIZON_DAYS);
  const releases = entries
    .filter((entry): entry is typeof entry & { release_date: string } => Boolean(entry.release_date && entry.release_date >= from && entry.release_date <= until))
    .sort((a, b) => a.release_date.localeCompare(b.release_date) || a.title.localeCompare(b.title))
    .slice(0, RELEASE_LIMIT)
    .map((entry) => ({ ...toWidgetEntry(entry), releaseDate: entry.release_date }));

  return {
    picks,
    releases,
    // Only the chosen profile name; the sign-in email is never turned into a name.
    displayName: profile?.display_name?.trim() || "",
    avatarUrl: profile?.avatar_url ?? null,
    motto: profile?.motto?.trim() || null,
    fan,
    wallTiles,
    wallPicks,
    collections: collections.map((collection) => {
      const list = byCollection.get(collection.id) ?? [];
      const chosen = chosenPreviews(coversByCollection.get(collection.id) ?? [], entryById, collection);
      return {
        id: collection.id,
        slug: collection.slug,
        name: collection.name,
        description: collection.description,
        icon: collection.icon ?? null,
        accentColor: collection.accent_color ?? null,
        bannerUrl: collection.banner_url ?? null,
        identity: readCollectionIdentity(collection.identity),
        entryCount: list.length,
        coverCount: list.filter((entry) => entry.cover_url).length,
        previews: chosen ?? automaticPreviews(list),
        customCovers: chosen !== null,
      };
    }),
    counts: { collections: collections.length, entries: entries.length },
    continueEntry,
    recent: visitRows.slice(1).map((visit) => toLibraryEntry(visit.entry_id)),
    pinned: pinRows.map((pin) => toLibraryEntry(pin.entry_id)),
    featured: featuredId
      ? (() => {
          const entry = toLibraryEntry(featuredId);
          const row = entryById.get(featuredId)!;
          return { entry, collectionName: collectionNames.get(row.collection_id) ?? "", bannerUrl: row.banner_url, href: entryPath(entry) };
        })()
      : null,
    tasks: (tasks ?? []).flatMap((task) => (task.due_date ? toHomeTask(task) : [])),
    favoriteTasks: (favorites ?? []).flatMap(toHomeTask),
  };

  function toHomeTask(task: { id: string; file_id: string; label: string; due_date: string | null; starred: boolean }): HomeTask[] {
    const node = nodeById.get(task.file_id);
    const entry = node ? entryById.get(node.entry_id) : undefined;
    if (!node || !entry) return [];
    return [{
      id: task.id,
      label: task.label,
      dueDate: task.due_date,
      starred: task.starred,
      href: `${entryPath(entry)}?file=${node.id}`,
      entryTitle: entry.title,
      fileName: node.name,
    }];
  }
}

/** Up to `count` items in random order (partial Fisher–Yates; the input is not changed). */
function sample<T>(items: readonly T[], count: number): T[] {
  const pool = [...items];
  const size = Math.min(count, pool.length);
  for (let index = 0; index < size; index += 1) {
    const swap = index + Math.floor(Math.random() * (pool.length - index));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, size);
}
