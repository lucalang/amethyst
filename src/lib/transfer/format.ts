import * as z from "zod";
import { COLLECTION_BACKDROP_IDS, COLLECTION_TRIM_IDS, ICON_NAME_PATTERN } from "@/lib/collection-identity";
import { COLLECTION_LAYOUT_IDS } from "@/lib/collection-layouts";
import { recurrenceSchema } from "@/lib/tasks/recurrence";
import { COVER_SHAPES } from "@/lib/cover-shape";
import { ARTWORK_FRAME_IDS } from "@/lib/frames";
import { THEME_IDS } from "@/lib/themes";

/**
 * The Amethyst export file (version 1). Everything refers to other things by name, never by id,
 * so a file can be imported into any account. Uploaded images are referenced, not included.
 */
export const EXPORT_FORMAT = "amethyst-export";
export const EXPORT_VERSION = 1;

/** Biggest file the import reads; batches sent to the server stay well below the 10 MB request limit. */
export const MAX_IMPORT_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_BATCH_BYTES = 4 * 1024 * 1024;
export const MAX_BATCH_ENTRIES = 2000;

const control = /[\u0000-\u001f\u007f]/;
const line = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, "it’s empty")
    .max(max, `it’s longer than ${max} characters`)
    .refine((value) => !control.test(value), "it contains line breaks or control characters");
const optionalLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null))
    .refine((value) => !value || !control.test(value), "Remove line breaks and control characters.");
const date = (from: string, to: string) =>
  z.iso
    .date("use a date like 2027-03-14")
    .refine((value) => value >= from && value <= to, `Use a date between ${from.slice(0, 4)} and ${to.slice(0, 4)}.`)
    .nullish()
    .transform((value) => value ?? null);
const timestamp = z.iso.datetime({ offset: true }).nullish().transform((value) => value ?? null);
const imageUrl = z
  .string()
  .trim()
  .max(2048)
  .nullish()
  .transform((value) => (value && (/^https?:\/\//i.test(value) || /^\/api\/attachments\/[^/?#]+$/.test(value)) ? value : null));
const labelNames = z
  .array(line(1, 60))
  .max(100)
  .default([])
  .transform((names) => [...new Map(names.map((name) => [name.toLocaleLowerCase(), name])).values()]);

const stepSchema = z.object({ label: line(1, 500), checked: z.boolean().default(false) });
const itemSchema = z.object({
  label: line(1, 500),
  checked: z.boolean().default(false),
  notes: z.string().max(20_000).default(""),
  starred: z.boolean().default(false),
  dueDate: date("1900-01-01", "2999-12-31"),
  steps: z.array(stepSchema).max(1000).default([]),
});

export type ExportNode =
  | { kind: "folder"; name: string; children: ExportNode[] }
  | { kind: "note"; name: string; content: string; includeInCoverProgress: boolean }
  | { kind: "checklist"; name: string; includeInCoverProgress: boolean; items: z.infer<typeof itemSchema>[] };

const nodeName = line(1, 200);
const nodeSchema: z.ZodType<ExportNode> = z.lazy(() =>
  z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("folder"), name: nodeName, children: z.array(nodeSchema).max(2000).default([]) }),
    z.object({ kind: z.literal("note"), name: nodeName, content: z.string().max(200_000).default(""), includeInCoverProgress: z.boolean().default(false) }),
    z.object({ kind: z.literal("checklist"), name: nodeName, includeInCoverProgress: z.boolean().default(true), items: z.array(itemSchema).max(5000).default([]) }),
  ]),
) as z.ZodType<ExportNode>;

/** Names must be unique per folder (case-insensitive); later duplicates get a number. */
function uniqueNames(nodes: ExportNode[], depth = 1): ExportNode[] {
  if (depth > 32) throw new Error("Folders can be nested at most 32 levels deep.");
  const taken = new Set<string>();
  return nodes.map((node) => {
    let name = node.name;
    for (let n = 2; taken.has(name.toLocaleLowerCase()); n += 1) name = `${node.name.slice(0, 190).trimEnd()} (${n})`;
    taken.add(name.toLocaleLowerCase());
    return node.kind === "folder" ? { ...node, name, children: uniqueNames(node.children, depth + 1) } : { ...node, name };
  });
}

export const entrySchema = z.object({
  title: line(1, 300),
  platform: optionalLine(80),
  coverUrl: imageUrl,
  coverShape: z.enum(COVER_SHAPES).catch("portrait").default("portrait"),
  bannerUrl: imageUrl,
  progressLabel: optionalLine(40),
  releaseDate: date("1800-01-01", "2200-12-31"),
  frame: z.enum(ARTWORK_FRAME_IDS).nullish().catch(null).transform((value) => value ?? null),
  workspaceTheme: z.enum(THEME_IDS).nullish().catch(null).transform((value) => value ?? null),
  metadata: z
    .record(z.string(), z.unknown())
    .nullish()
    .transform((value) => value ?? {})
    .refine((value) => JSON.stringify(value).length <= 16_000, "Entry metadata is too large."),
  createdAt: timestamp,
  labels: labelNames,
  pinned: z.boolean().default(false),
  workspace: z
    .array(nodeSchema)
    .max(2000)
    .default([])
    .transform((nodes, context) => {
      try {
        return uniqueNames(nodes);
      } catch (error) {
        context.addIssue({ code: "custom", message: (error as Error).message });
        return z.NEVER;
      }
    }),
});
export type ExportEntry = z.infer<typeof entrySchema>;

const savedFilterSchema = z.object({
  name: line(1, 40),
  query: z.string().trim().max(100).default(""),
  status: z.enum(["all", "in_progress", "completed", "not_started"]).catch("all").default("all"),
  sort: z.enum(["recent", "title", "progress", "added"]).catch("recent").default("recent"),
  labels: labelNames,
});

/** A collection without its entries (they may travel in separate batches). */
export const collectionShellSchema = z.object({
  name: line(1, 60),
  description: z.string().trim().max(1000).nullish().transform((value) => value ?? ""),
  icon: z.string().max(64).regex(ICON_NAME_PATTERN).nullish().catch(null).transform((value) => value ?? null),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullish()
    .catch(null)
    .transform((value) => (value ? value.toLowerCase() : null)),
  bannerUrl: imageUrl,
  progressLabel: optionalLine(40),
  layout: z.enum(COLLECTION_LAYOUT_IDS).catch("gallery").default("gallery"),
  identity: z
    .object({ backdrop: z.enum(COLLECTION_BACKDROP_IDS).catch("none"), trim: z.enum(COLLECTION_TRIM_IDS).catch("none") })
    .nullish()
    .catch(null)
    .transform((value) => value ?? {}),
  labels: labelNames,
  savedFilters: z.array(savedFilterSchema).max(24).catch([]).default([]),
  /** What the collection opens with; absent or null means unfiltered. */
  defaultView: z
    .object({
      status: z.enum(["all", "in_progress", "completed", "not_started"]).catch("all").default("all"),
      sort: z.enum(["recent", "title", "progress", "added"]).catch("recent").default("recent"),
      labels: labelNames,
    })
    .nullish()
    .catch(null)
    .transform((value) => value ?? null),
});
export type ExportCollectionShell = z.infer<typeof collectionShellSchema>;
export type ExportCollection = ExportCollectionShell & { entries: ExportEntry[] };

export const quickNoteSchema = z.object({
  name: line(1, 200),
  content: z.string().max(200_000).default(""),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type ExportQuickNote = z.infer<typeof quickNoteSchema>;

const taskSchema = z.object({
  title: line(1, 500),
  notes: z.string().max(20_000).default(""),
  important: z.boolean().default(false),
  dueDate: date("1900-01-01", "2999-12-31"),
  myDayOn: date("1900-01-01", "2999-12-31"),
  completedAt: timestamp,
  entry: z.object({ collection: line(1, 60), title: line(1, 300) }).nullish().catch(null).transform((value) => value ?? undefined),
  recurrence: recurrenceSchema.nullish().catch(null).transform((value) => value ?? null),
  steps: z.array(z.object({ title: line(1, 500), completed: z.boolean().default(false) })).max(1000).default([]),
});
export const taskListSchema = z.object({
  name: line(1, 120),
  group: optionalLine(120),
  icon: z.string().max(64).regex(ICON_NAME_PATTERN).nullish().catch(null).transform((value) => value ?? null),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullish()
    .catch(null)
    .transform((value) => (value ? value.toLowerCase() : null)),
  showCompleted: z.boolean().default(true),
  tasks: z.array(taskSchema).max(5000).default([]),
});
export type ExportTaskList = z.infer<typeof taskListSchema>;

export type ExportFile = {
  format: typeof EXPORT_FORMAT;
  version: typeof EXPORT_VERSION;
  exportedAt: string;
  /** "collection" files hold exactly one collection and nothing else. */
  scope: "account" | "collection";
  collections: ExportCollection[];
  quickNotes: ExportQuickNote[];
  todo: { lists: ExportTaskList[] };
};

/** Server-side request bodies (validated again there, whatever the browser sent). */
export const importCollectionBody = collectionShellSchema.extend({ entries: z.array(entrySchema).max(MAX_BATCH_ENTRIES).default([]) });
export const importEntriesBody = z.object({
  collectionId: z.uuid(),
  skipExisting: z.boolean().default(false),
  entries: z.array(entrySchema).min(1).max(MAX_BATCH_ENTRIES),
});
export const importNotesBody = z.object({ notes: z.array(quickNoteSchema).min(1).max(1000) });
export const importListsBody = z.object({ lists: z.array(taskListSchema).min(1).max(500) });

export type ParsedImport = { file: ExportFile; problems: string[] };

const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  name: "Name",
  releaseDate: "Release date",
  coverUrl: "Cover",
  bannerUrl: "Banner",
  platform: "Platform",
  labels: "Labels",
  createdAt: "Added",
  workspace: "Workspace",
  content: "Content",
  items: "Tasks",
  steps: "Steps",
  tasks: "Tasks",
  dueDate: "Due date",
  label: "Task",
};

/** "Release date: use a date like …" for the first problem of a validation error. */
export function issueText(error: z.ZodError): string {
  const issue = error.issues[0];
  const where = issue?.path.length ? `${issue.path.map((part) => (typeof part === "number" ? `#${part + 1}` : (FIELD_LABELS[String(part)] ?? String(part)))).join(" → ")}: ` : "";
  return `${where}${issue?.message ?? "not valid"}`;
}

/**
 * Read an export file leniently: everything that is valid is kept and each item that isn't is
 * listed in `problems`, so one broken entry never blocks the rest.
 */
export function readExportFile(raw: unknown): ParsedImport {
  const problems: string[] = [];
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!source || source.format !== EXPORT_FORMAT) throw new Error("This isn’t an Amethyst export file.");
  if (typeof source.version !== "number" || source.version > EXPORT_VERSION) {
    throw new Error("This export comes from a newer version of Amethyst. Reload the page and try again.");
  }
  const list = (value: unknown) => (Array.isArray(value) ? value : []);

  const collections: ExportCollection[] = [];
  for (const [index, rawCollection] of list(source.collections).entries()) {
    const shell = collectionShellSchema.safeParse(rawCollection);
    const name = typeof (rawCollection as { name?: unknown })?.name === "string" ? (rawCollection as { name: string }).name : `Collection ${index + 1}`;
    if (!shell.success) {
      problems.push(`Collection “${name}” skipped: ${issueText(shell.error)}`);
      continue;
    }
    const entries: ExportEntry[] = [];
    for (const [entryIndex, rawEntry] of list((rawCollection as { entries?: unknown }).entries).entries()) {
      const entry = entrySchema.safeParse(rawEntry);
      const rawTitle = typeof (rawEntry as { title?: unknown })?.title === "string" ? (rawEntry as { title: string }).title.trim() : "";
      const title = rawTitle ? (rawTitle.length > 60 ? `${rawTitle.slice(0, 60)}…` : rawTitle) : `#${entryIndex + 1}`;
      if (!entry.success) problems.push(`“${name}”: entry “${title}” skipped: ${issueText(entry.error)}`);
      else if (JSON.stringify(entry.data).length > MAX_BATCH_BYTES) problems.push(`“${name}”: entry “${title}” skipped: its workspace is too large to import in one piece.`);
      else entries.push(entry.data);
    }
    collections.push({ ...shell.data, entries });
  }

  const quickNotes: ExportQuickNote[] = [];
  for (const [index, rawNote] of list(source.quickNotes).entries()) {
    const note = quickNoteSchema.safeParse(rawNote);
    if (note.success) quickNotes.push(note.data);
    else problems.push(`Quick note ${index + 1} skipped: ${issueText(note.error)}`);
  }

  const lists: ExportTaskList[] = [];
  for (const [index, rawList] of list((source.todo as { lists?: unknown } | undefined)?.lists).entries()) {
    const parsed = taskListSchema.safeParse(rawList);
    if (parsed.success) lists.push(parsed.data);
    else problems.push(`To Do list ${index + 1} skipped: ${issueText(parsed.error)}`);
  }

  return {
    file: {
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: typeof source.exportedAt === "string" ? source.exportedAt : "",
      scope: source.scope === "collection" ? "collection" : "account",
      collections,
      quickNotes,
      todo: { lists },
    },
    problems,
  };
}

/** Split entries into batches that stay under the request size and count limits. */
export function batchEntries(entries: ExportEntry[]): ExportEntry[][] {
  const batches: ExportEntry[][] = [];
  let current: ExportEntry[] = [];
  let size = 0;
  for (const entry of entries) {
    const bytes = JSON.stringify(entry).length;
    if (current.length && (size + bytes > MAX_BATCH_BYTES || current.length >= MAX_BATCH_ENTRIES)) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(entry);
    size += bytes;
  }
  if (current.length) batches.push(current);
  return batches;
}
