import { z } from "zod";
import { CATEGORY_PARAM } from "@/lib/categories";
import type { LibrarySearch } from "@/lib/progress/library";

export const MAX_SAVED_FILTERS = 24;
export const MAX_SAVED_FILTER_NAME = 40;

export type SavedFilter = {
  id: string;
  name: string;
  query: string;
  status: LibrarySearch["status"];
  sort: LibrarySearch["sort"];
  labelIds: string[];
};

export const STATUS_LABELS: Record<LibrarySearch["status"], string> = {
  all: "Any progress",
  in_progress: "In progress",
  not_started: "Not started",
  completed: "Completed",
};
export const SORT_LABELS: Record<LibrarySearch["sort"], string> = {
  recent: "Recently active",
  added: "Recently added",
  title: "Title A–Z",
  progress: "Most progress",
};

const nameSchema = z
  .string()
  .trim()
  .min(1, "Give the filter a name.")
  .max(MAX_SAVED_FILTER_NAME, `Use at most ${MAX_SAVED_FILTER_NAME} characters.`)
  .refine((value) => ![...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127), "Use a name without line breaks.");

const filterFields = {
  query: z.string().trim().max(100),
  status: z.enum(["all", "in_progress", "completed", "not_started"]),
  sort: z.enum(["recent", "title", "progress", "added"]),
  labelIds: z.array(z.uuid()).max(50, "A saved filter can use at most 50 labels.").transform((ids) => [...new Set(ids)]),
};

export const savedFilterInputSchema = z.object({ name: nameSchema, ...filterFields }).strict();
/** Rename, and/or replace what the filter shows. */
export const savedFilterPatchSchema = z
  .object({
    name: nameSchema.optional(),
    query: filterFields.query.optional(),
    status: filterFields.status.optional(),
    sort: filterFields.sort.optional(),
    labelIds: filterFields.labelIds.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), "Nothing to update.");

export const SAVED_FILTER_COLUMNS = "id, name, query, status, sort, label_ids";

export function toSavedFilter(row: { id: string; name: string; query: string; status: string; sort: string; label_ids: string[] }): SavedFilter {
  return {
    id: row.id,
    name: row.name,
    query: row.query,
    status: row.status as SavedFilter["status"],
    sort: row.sort as SavedFilter["sort"],
    labelIds: row.label_ids,
  };
}

/** The library address for a saved filter (labels that no longer exist are dropped). */
export function savedFilterHref(pathname: string, filter: Omit<SavedFilter, "id" | "name">, knownLabels: ReadonlySet<string>): string {
  const params = new URLSearchParams();
  if (filter.query) params.set("q", filter.query);
  if (filter.status !== "all") params.set("status", filter.status);
  if (filter.sort !== "recent") params.set("sort", filter.sort);
  const labels = filter.labelIds.filter((id) => knownLabels.has(id));
  if (labels.length) params.set(CATEGORY_PARAM, labels.join(","));
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** Whether the library currently shows exactly this saved filter. */
export function isSavedFilterActive(filter: SavedFilter, current: Omit<SavedFilter, "id" | "name">, knownLabels: ReadonlySet<string>): boolean {
  const mine = filter.labelIds.filter((id) => knownLabels.has(id)).sort();
  const theirs = [...current.labelIds].sort();
  return (
    filter.query.trim().toLocaleLowerCase() === current.query.trim().toLocaleLowerCase() &&
    filter.status === current.status &&
    filter.sort === current.sort &&
    mine.length === theirs.length &&
    mine.every((id, index) => id === theirs[index])
  );
}

/** "“zelda” · In progress · 2 labels · Title A–Z" */
export function describeSavedFilter(filter: Omit<SavedFilter, "id" | "name">, labelNames: Record<string, string>): string {
  const labels = filter.labelIds.map((id) => labelNames[id]).filter(Boolean);
  const parts = [
    filter.query ? `“${filter.query}”` : null,
    filter.status !== "all" ? STATUS_LABELS[filter.status] : null,
    labels.length ? (labels.length <= 2 ? labels.join(" + ") : `${labels.length} labels`) : null,
    filter.sort !== "recent" ? SORT_LABELS[filter.sort] : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Everything, recently active first";
}
