import { z } from "zod";

/** Deleted content stays restorable this long (the database purges older items). */
export const TRASH_DAYS = 30;

export const TRASH_KINDS = ["collection", "entry", "node", "checklist_item", "label", "quick_note", "tasks", "task_list"] as const;
export type TrashKind = (typeof TRASH_KINDS)[number];

export type TrashItem = {
  id: string;
  kind: TrashKind;
  title: string;
  context: Record<string, unknown>;
  deletedAt: string;
};

/** Where a restore can go instead when the original collection or list is gone. */
export type TrashDestinations = {
  collections: { id: string; name: string }[];
  lists: { id: string; name: string }[];
};

export type RestoreResult = {
  kind: TrashKind;
  title: string;
  href: string | null;
  /** Restored under another name because the original is taken now. */
  renamedTo: string | null;
  /** A file or folder whose folder is gone went to the top of the workspace. */
  movedToTop: boolean;
};

export const restoreSchema = z.object({ targetId: z.uuid().nullish() }).strict();

/** Restore failures that need the person to choose another place. */
export type MissingDestination = "collection_missing" | "list_missing";

const str = (value: unknown) => (typeof value === "string" && value ? value : null);
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en")} ${count === 1 ? one : many}`;

export function trashKindLabel(item: Pick<TrashItem, "kind" | "context">): string {
  switch (item.kind) {
    case "collection":
      return "Collection";
    case "entry":
      return "Entry";
    case "node": {
      const kind = str(item.context.nodeKind);
      return kind === "folder" ? "Folder" : kind === "checklist" ? "Checklist" : "Note";
    }
    case "checklist_item":
      return "Checklist task";
    case "label":
      return "Label";
    case "quick_note":
      return "Quick note";
    case "tasks":
      return num(item.context.count) > 1 ? "Tasks" : "Task";
    case "task_list":
      return "To Do list";
  }
}

/** Where it was and what came with it, e.g. "in Games · 12 entries". */
export function trashDetail(item: Pick<TrashItem, "kind" | "context">): string {
  const c = item.context;
  const parts: string[] = [];
  switch (item.kind) {
    case "collection":
      parts.push(plural(num(c.entries), "entry", "entries"));
      break;
    case "entry":
      if (str(c.collectionName)) parts.push(`in ${c.collectionName}`);
      break;
    case "node": {
      const where = str(c.parentName) ? `${c.parentName} · ${c.entryTitle ?? ""}` : str(c.entryTitle);
      if (where) parts.push(`in ${where}`);
      if (str(c.nodeKind) === "folder" && num(c.nodes) > 1) parts.push(`${plural(num(c.nodes) - 1, "item")} inside`);
      break;
    }
    case "checklist_item":
      if (str(c.fileName)) parts.push(`in ${c.fileName}${str(c.entryTitle) ? ` · ${c.entryTitle}` : ""}`);
      break;
    case "label":
      if (str(c.collectionName)) parts.push(`in ${c.collectionName}`);
      parts.push(`on ${plural(num(c.entries), "entry", "entries")}`);
      break;
    case "quick_note":
      break;
    case "tasks":
      if (str(c.listName)) parts.push(`in ${c.listName}`);
      else if (num(c.lists) > 1) parts.push(`from ${plural(num(c.lists), "list")}`);
      break;
    case "task_list":
      parts.push(plural(num(c.tasks), "task"));
      if (str(c.groupName)) parts.push(`in ${c.groupName}`);
      break;
  }
  return parts.join(" · ");
}

/** The page that shows a restored item. */
export function restoredHref(kind: TrashKind, result: Record<string, unknown>, context: Record<string, unknown> = {}): string | null {
  const enc = (value: unknown) => encodeURIComponent(String(value));
  switch (kind) {
    case "collection":
    case "label":
      return str(result.collectionSlug) ? `/collections/${enc(result.collectionSlug)}` : null;
    case "entry":
      return str(result.entrySlug) ? `/entries/${enc(result.entrySlug)}` : null;
    case "node":
    case "checklist_item": {
      if (!str(result.entrySlug)) return null;
      const base = `/entries/${enc(result.entrySlug)}`;
      return kind === "node" && str(context.nodeKind) === "folder" ? base : `${base}?file=${enc(result.nodeId)}`;
    }
    case "quick_note":
      return str(result.noteId) ? `/notes/${enc(result.noteId)}` : null;
    case "tasks":
    case "task_list":
      return str(result.listId) ? `/tasks/lists/${enc(result.listId)}` : null;
  }
}

/** Days left before an item is removed for good (at least 0). */
export function daysLeft(deletedAt: string, now = Date.now()): number {
  const expires = Date.parse(deletedAt) + TRASH_DAYS * 86_400_000;
  return Math.max(0, Math.ceil((expires - now) / 86_400_000));
}
