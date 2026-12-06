import "server-only";
import type { AuthContext } from "@/lib/supabase/auth";
import { entryPath } from "@/lib/collections";
import { readDefaultView } from "@/lib/default-view";
import { readRecurrence } from "@/lib/tasks/recurrence";
import { entryProgress, entryState, EMPTY_SUMMARY } from "@/lib/progress/library";
import { EXPORT_FORMAT, EXPORT_VERSION, type ExportCollection, type ExportEntry, type ExportFile, type ExportNode, type ExportTaskList } from "@/lib/transfer/format";
import { fetchAll } from "./fetch-all";

/** Exports must never be cut short, so paging goes far beyond any real account. */
const NO_LIMIT = 5_000_000;
const all = <T,>(build: Parameters<typeof fetchAll<T>>[0]) => fetchAll<T>(build, NO_LIMIT);

type NodeRow = { id: string; entry_id: string; parent_id: string | null; kind: string; name: string; content: string; include_in_cover_progress: boolean };
type ItemRow = { id: string; file_id: string; label: string; checked: boolean; notes: string; starred: boolean; due_date: string | null; position: number };
type StepRow = { item_id: string; label: string; checked: boolean; position: number };

function groupBy<T, K>(rows: T[], key: (row: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const row of rows) {
    const bucket = map.get(key(row));
    if (bucket) bucket.push(row);
    else map.set(key(row), [row]);
  }
  return map;
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

/**
 * Everything the account owns in the archive, To Do and Quick Notes as an export file, or one
 * collection (`collectionId`) with its entries. Read with the caller's own permissions.
 */
export async function buildExport(ctx: AuthContext, collectionId?: string): Promise<ExportFile | null> {
  const { supabase } = ctx;
  const scoped = <Q extends { eq: (column: string, value: string) => Q }>(query: Q, column = "collection_id") =>
    collectionId ? query.eq(column, collectionId) : query;

  const collections = await all((from, to) =>
    scoped(supabase.from("collections").select("id, name, description, icon, accent_color, banner_url, progress_label, layout, identity, default_view"), "id").order("position").order("id").range(from, to),
  );
  if (collectionId && !collections.length) return null;

  const [entries, labels, entryLabels, pins, filters] = await Promise.all([
    all((from, to) =>
      scoped(
        supabase
          .from("entries")
          .select("id, collection_id, title, platform, cover_url, cover_shape, banner_url, progress_label, release_date, frame, workspace_theme, metadata, created_at"),
      )
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    all((from, to) => scoped(supabase.from("categories").select("id, collection_id, name")).order("id").range(from, to)),
    all((from, to) => scoped(supabase.from("entry_categories").select("entry_id, category_id")).order("entry_id").order("category_id").range(from, to)),
    all((from, to) => supabase.from("entry_pins").select("entry_id").order("entry_id").range(from, to)),
    all((from, to) => scoped(supabase.from("saved_library_filters").select("collection_id, name, query, status, sort, label_ids")).order("position").order("id").range(from, to)),
  ]);

  // Workspaces of the exported entries only (by entry, in pages, to keep request URLs short).
  const entryIds = entries.map((entry) => entry.id);
  const nodes: NodeRow[] = [];
  for (let start = 0; start < entryIds.length; start += 100) {
    const chunk = entryIds.slice(start, start + 100);
    nodes.push(
      ...(await all<NodeRow>((from, to) =>
        supabase.from("workspace_nodes").select("id, entry_id, parent_id, kind, name, content, include_in_cover_progress").in("entry_id", chunk).order("id").range(from, to),
      )),
    );
  }
  const checklistIds = nodes.filter((node) => node.kind === "checklist").map((node) => node.id);
  const items: ItemRow[] = [];
  for (let start = 0; start < checklistIds.length; start += 100) {
    const chunk = checklistIds.slice(start, start + 100);
    items.push(
      ...(await all<ItemRow>((from, to) =>
        supabase.from("workspace_checklist_items").select("id, file_id, label, checked, notes, starred, due_date, position").in("file_id", chunk).order("id").range(from, to),
      )),
    );
  }
  const itemIds = items.map((item) => item.id);
  const steps: StepRow[] = [];
  for (let start = 0; start < itemIds.length; start += 100) {
    const chunk = itemIds.slice(start, start + 100);
    steps.push(
      ...(await all<StepRow>((from, to) => supabase.from("workspace_checklist_steps").select("item_id, label, checked, position").in("item_id", chunk).order("id").range(from, to))),
    );
  }

  const labelName = new Map(labels.map((label) => [label.id, label.name]));
  const labelsByCollection = groupBy(labels, (label) => label.collection_id);
  const labelsByEntry = groupBy(entryLabels, (row) => row.entry_id);
  const pinned = new Set(pins.map((pin) => pin.entry_id));
  const filtersByCollection = groupBy(filters, (filter) => filter.collection_id);
  const entriesByCollection = groupBy(entries, (entry) => entry.collection_id);
  const nodesByParent = groupBy(nodes, (node) => `${node.entry_id}:${node.parent_id ?? ""}`);
  const itemsByFile = groupBy(items, (item) => item.file_id);
  const stepsByItem = groupBy(steps, (step) => step.item_id);

  const tree = (entryId: string, parentId: string | null): ExportNode[] =>
    [...(nodesByParent.get(`${entryId}:${parentId ?? ""}`) ?? [])].sort(byName).map((node): ExportNode => {
      if (node.kind === "folder") return { kind: "folder", name: node.name, children: tree(entryId, node.id) };
      if (node.kind === "note") return { kind: "note", name: node.name, content: node.content, includeInCoverProgress: node.include_in_cover_progress };
      return {
        kind: "checklist",
        name: node.name,
        includeInCoverProgress: node.include_in_cover_progress,
        items: [...(itemsByFile.get(node.id) ?? [])]
          .sort((a, b) => a.position - b.position)
          .map((item) => ({
            label: item.label,
            checked: item.checked,
            notes: item.notes,
            starred: item.starred,
            dueDate: item.due_date,
            steps: [...(stepsByItem.get(item.id) ?? [])].sort((a, b) => a.position - b.position).map((step) => ({ label: step.label, checked: step.checked })),
          })),
      };
    });

  const exportCollections: ExportCollection[] = collections.map((collection) => ({
    name: collection.name,
    description: collection.description,
    icon: collection.icon,
    accentColor: collection.accent_color,
    bannerUrl: collection.banner_url,
    progressLabel: collection.progress_label,
    layout: collection.layout as ExportCollection["layout"],
    identity: (collection.identity ?? {}) as ExportCollection["identity"],
    labels: (labelsByCollection.get(collection.id) ?? []).map((label) => label.name).sort((a, b) => a.localeCompare(b)),
    savedFilters: (filtersByCollection.get(collection.id) ?? []).map((filter) => ({
      name: filter.name,
      query: filter.query,
      status: filter.status as ExportCollection["savedFilters"][number]["status"],
      sort: filter.sort as ExportCollection["savedFilters"][number]["sort"],
      labels: filter.label_ids.flatMap((id: string) => labelName.get(id) ?? []),
    })),
    defaultView: (() => {
      const view = readDefaultView(collection.default_view);
      return view ? { status: view.status, sort: view.sort, labels: view.labelIds.flatMap((id) => labelName.get(id) ?? []) } : null;
    })(),
    entries: (entriesByCollection.get(collection.id) ?? []).map(
      (entry): ExportEntry => ({
        title: entry.title,
        platform: entry.platform,
        coverUrl: entry.cover_url,
        coverShape: entry.cover_shape,
        bannerUrl: entry.banner_url,
        progressLabel: entry.progress_label,
        releaseDate: entry.release_date,
        frame: entry.frame as ExportEntry["frame"],
        workspaceTheme: entry.workspace_theme as ExportEntry["workspaceTheme"],
        metadata: (entry.metadata ?? {}) as Record<string, unknown>,
        createdAt: entry.created_at,
        labels: (labelsByEntry.get(entry.id) ?? []).flatMap((row) => labelName.get(row.category_id) ?? []),
        pinned: pinned.has(entry.id),
        workspace: tree(entry.id, null),
      }),
    ),
  }));

  if (collectionId) {
    return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: new Date().toISOString(), scope: "collection", collections: exportCollections, quickNotes: [], todo: { lists: [] } };
  }

  const [notes, groups, lists, tasks, taskSteps] = await Promise.all([
    all((from, to) => supabase.from("quick_notes").select("name, content, created_at, updated_at").order("created_at").order("id").range(from, to)),
    all((from, to) => supabase.from("task_groups").select("id, name, position").order("position").order("id").range(from, to)),
    all((from, to) => supabase.from("task_lists").select("id, group_id, name, icon, accent_color, show_completed, position").order("position").order("id").range(from, to)),
    all((from, to) =>
      supabase.from("tasks").select("id, list_id, title, notes, important, due_date, my_day_on, completed_at, entry_id, position, recurrence").order("position").order("id").range(from, to),
    ),
    all((from, to) => supabase.from("task_steps").select("task_id, title, completed, position").order("position").order("id").range(from, to)),
  ]);
  const groupName = new Map(groups.map((group) => [group.id, group.name]));
  const groupOrder = new Map(groups.map((group) => [group.id, group.position]));
  const entryRef = new Map(entries.map((entry) => [entry.id, { title: entry.title, collection: collections.find((c) => c.id === entry.collection_id)?.name ?? "" }]));
  const tasksByList = groupBy(tasks, (task) => task.list_id);
  const stepsByTask = groupBy(taskSteps, (step) => step.task_id);
  const orderedLists = [...lists].sort(
    (a, b) => (a.group_id ? (groupOrder.get(a.group_id) ?? 0) : a.position) - (b.group_id ? (groupOrder.get(b.group_id) ?? 0) : b.position) || a.position - b.position,
  );

  const todoLists: ExportTaskList[] = orderedLists.map((list) => ({
    name: list.name,
    group: list.group_id ? (groupName.get(list.group_id) ?? null) : null,
    icon: list.icon,
    accentColor: list.accent_color,
    showCompleted: list.show_completed,
    tasks: (tasksByList.get(list.id) ?? []).map((task) => ({
      title: task.title,
      notes: task.notes,
      important: task.important,
      dueDate: task.due_date,
      myDayOn: task.my_day_on,
      completedAt: task.completed_at,
      entry: task.entry_id ? entryRef.get(task.entry_id) : undefined,
      recurrence: readRecurrence(task.recurrence),
      steps: (stepsByTask.get(task.id) ?? []).map((step) => ({ title: step.title, completed: step.completed })),
    })),
  }));

  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    scope: "account",
    collections: exportCollections,
    quickNotes: notes.map((note) => ({ name: note.name, content: note.content, createdAt: note.created_at, updatedAt: note.updated_at })),
    todo: { lists: todoLists },
  };
}

/** One collection's entries as spreadsheet rows. */
export async function buildCollectionCsv(ctx: AuthContext, collectionId: string, appUrl: string): Promise<{ name: string; header: string[]; rows: unknown[][] } | null> {
  const { supabase } = ctx;
  const { data: collection, error } = await supabase.from("collections").select("id, name").eq("id", collectionId).maybeSingle();
  if (error) throw error;
  if (!collection) return null;
  const [entries, labels, entryLabels, summaries, pins] = await Promise.all([
    all((from, to) =>
      supabase
        .from("entries")
        .select("id, slug, title, platform, release_date, cover_url, banner_url, progress_label, created_at, updated_at")
        .eq("collection_id", collectionId)
        .order("title")
        .order("id")
        .range(from, to),
    ),
    all((from, to) => supabase.from("categories").select("id, name").eq("collection_id", collectionId).order("id").range(from, to)),
    all((from, to) => supabase.from("entry_categories").select("entry_id, category_id").eq("collection_id", collectionId).order("entry_id").order("category_id").range(from, to)),
    all((from, to) => supabase.from("entry_workspace_summary").select("entry_id, files_total, checklist_total, checklist_checked, last_activity_at").order("entry_id").range(from, to)),
    all((from, to) => supabase.from("entry_pins").select("entry_id").order("entry_id").range(from, to)),
  ]);
  const labelName = new Map(labels.map((label) => [label.id, label.name]));
  const labelsByEntry = groupBy(entryLabels, (row) => row.entry_id);
  const summaryById = new Map(summaries.map((row) => [row.entry_id, row]));
  const pinned = new Set(pins.map((pin) => pin.entry_id));
  const STATUS = { not_started: "Not started", in_progress: "In progress", completed: "Completed" } as const;

  const header = ["Title", "Labels", "Status", "Done", "Total", "Progress label", "Platform", "Release date", "Added", "Last active", "Pinned", "Cover URL", "Banner URL", "Link"];
  const rows = entries.map((entry) => {
    const row = summaryById.get(entry.id);
    const summary = row
      ? { filesTotal: row.files_total ?? 0, checklistTotal: row.checklist_total ?? 0, checklistChecked: row.checklist_checked ?? 0 }
      : EMPTY_SUMMARY;
    const progress = entryProgress({ summary, progressLabel: entry.progress_label });
    return [
      entry.title,
      (labelsByEntry.get(entry.id) ?? []).flatMap((link) => labelName.get(link.category_id) ?? []).join("; "),
      STATUS[entryState(summary)],
      progress.done,
      progress.total ?? 0,
      progress.label,
      entry.platform ?? "",
      entry.release_date ?? "",
      entry.created_at.slice(0, 10),
      (row?.last_activity_at ?? entry.updated_at).slice(0, 10),
      pinned.has(entry.id) ? "Yes" : "",
      // Uploaded images only open for this account, so they're given as full links to Amethyst.
      entry.cover_url?.startsWith("/") ? `${appUrl}${entry.cover_url}` : (entry.cover_url ?? ""),
      entry.banner_url?.startsWith("/") ? `${appUrl}${entry.banner_url}` : (entry.banner_url ?? ""),
      `${appUrl}${entryPath(entry)}`,
    ];
  });
  return { name: collection.name, header, rows };
}
