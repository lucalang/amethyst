import { z } from "zod";
import { CATEGORY_PARAM } from "@/lib/categories";
import type { LibrarySearch } from "@/lib/progress/library";
import { SORT_LABELS, STATUS_LABELS } from "@/lib/saved-filters";

/** What a collection shows when it is opened without filters in the address. Search text is never part of it. */
export type DefaultView = { status: LibrarySearch["status"]; sort: LibrarySearch["sort"]; labelIds: string[] };

/** `?view=all` opens the unfiltered library even when the collection has a default view. */
export const VIEW_PARAM = "view";
export const UNFILTERED_VIEW = "all";
const FILTER_KEYS = ["q", "status", "sort", CATEGORY_PARAM] as const;

export const defaultViewSchema = z
  .object({
    status: z.enum(["all", "in_progress", "completed", "not_started"]),
    sort: z.enum(["recent", "title", "progress", "added"]),
    labelIds: z.array(z.uuid()).max(50, "A default view can use at most 50 labels.").transform((ids) => [...new Set(ids)]),
  })
  .strict();

export function isUsualView(view: DefaultView): boolean {
  return view.status === "all" && view.sort === "recent" && view.labelIds.length === 0;
}

/** The stored default, or null when there is none (or it is unreadable or the usual view anyway). */
export function readDefaultView(value: unknown, knownLabels?: ReadonlySet<string>): DefaultView | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const parsed = defaultViewSchema.safeParse({ status: record.status, sort: record.sort, labelIds: Array.isArray(record.labelIds) ? record.labelIds : [] });
  if (!parsed.success) return null;
  const view = knownLabels ? { ...parsed.data, labelIds: parsed.data.labelIds.filter((id) => knownLabels.has(id)) } : parsed.data;
  return isUsualView(view) ? null : view;
}

export function sameView(a: DefaultView, b: DefaultView): boolean {
  return a.status === b.status && a.sort === b.sort && a.labelIds.length === b.labelIds.length && a.labelIds.every((id) => b.labelIds.includes(id));
}

export function describeDefaultView(view: DefaultView, labelNames: Record<string, string>): string {
  const labels = view.labelIds.map((id) => labelNames[id]).filter(Boolean);
  return [view.status !== "all" ? STATUS_LABELS[view.status] : null, labels.length ? labels.join(" + ") : null, SORT_LABELS[view.sort]]
    .filter(Boolean)
    .join(" · ");
}

/** Whether the address chooses its own filters (otherwise the collection's default view applies). */
export function hasViewParams(params: URLSearchParams | Record<string, unknown>): boolean {
  if (params instanceof URLSearchParams) return params.get(VIEW_PARAM) === UNFILTERED_VIEW || FILTER_KEYS.some((key) => params.has(key));
  return params[VIEW_PARAM] === UNFILTERED_VIEW || FILTER_KEYS.some((key) => params[key] !== undefined);
}

/**
 * The address' filters spelled out, ready to change one of them: when it shows the default view
 * implicitly, that view is written in first so changing the sort keeps the default's progress filter.
 */
export function explicitViewParams(params: URLSearchParams, defaultView: DefaultView | null): URLSearchParams {
  const next = new URLSearchParams(params);
  if (defaultView && !hasViewParams(next)) {
    if (defaultView.status !== "all") next.set("status", defaultView.status);
    if (defaultView.sort !== "recent") next.set("sort", defaultView.sort);
    if (defaultView.labelIds.length) next.set(CATEGORY_PARAM, defaultView.labelIds.join(","));
  }
  next.delete(VIEW_PARAM);
  return next;
}

/** The address for these filters; with no filters left it asks for the unfiltered view, not the default. */
export function viewHref(pathname: string, params: URLSearchParams, defaultView: DefaultView | null): string {
  const next = new URLSearchParams(params);
  next.delete(VIEW_PARAM);
  if (defaultView && !FILTER_KEYS.some((key) => next.has(key))) next.set(VIEW_PARAM, UNFILTERED_VIEW);
  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}
