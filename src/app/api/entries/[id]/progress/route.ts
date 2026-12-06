import { z } from "zod";
import { apiError, dbError, jsonResponse, requireApiUser } from "@/lib/http";
import type { QuickProgress } from "@/lib/progress/quick";

type Params = { params: Promise<{ id: string }> };

/** Items per request; a checklist that long is better worked through in the entry itself. */
const MAX_ITEMS = 300;

/**
 * What makes up an entry's card progress: its counted checklists with their items, and counted
 * notes (whose Markdown tasks are ticked in the note itself).
 */
export async function GET(_request: Request, { params }: Params) {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "Entry not found.");

  const [entry, files] = await Promise.all([
    ctx.supabase.from("entries").select("id, title, slug, progress_label").eq("id", id).maybeSingle(),
    ctx.supabase
      .from("workspace_tree")
      .select("id, name, kind, items_total, items_checked")
      .eq("entry_id", id)
      .eq("include_in_cover_progress", true)
      .neq("kind", "folder"),
  ]);
  if (entry.error) return dbError(entry.error);
  if (!entry.data) return apiError(404, "not_found", "Entry not found.");
  if (files.error) return dbError(files.error);

  const byName = (a: { name: string | null }, b: { name: string | null }) =>
    (a.name ?? "").localeCompare(b.name ?? "", undefined, { numeric: true, sensitivity: "base" });
  const counted = files.data.filter((file) => file.id && file.name).sort(byName);
  const checklistIds = counted.filter((file) => file.kind === "checklist").map((file) => file.id!);

  let items: QuickProgress["items"] = [];
  let truncated = false;
  if (checklistIds.length) {
    const { data, error } = await ctx.supabase
      .from("workspace_checklist_items")
      .select("id, file_id, label, checked, starred, due_date, position")
      .in("file_id", checklistIds)
      .order("position")
      .order("created_at")
      .limit(MAX_ITEMS + 1);
    if (error) return dbError(error);
    truncated = data.length > MAX_ITEMS;
    const order = new Map(checklistIds.map((fileId, index) => [fileId, index]));
    items = data
      .slice(0, MAX_ITEMS)
      .sort((a, b) => (order.get(a.file_id) ?? 0) - (order.get(b.file_id) ?? 0) || a.position - b.position)
      .map((item) => ({ id: item.id, fileId: item.file_id, label: item.label, checked: item.checked, starred: item.starred, dueDate: item.due_date }));
  }

  const result: QuickProgress = {
    entry: { id: entry.data.id, title: entry.data.title, slug: entry.data.slug, progressLabel: entry.data.progress_label },
    files: counted.map((file) => ({
      id: file.id!,
      name: file.name!,
      kind: file.kind === "note" ? "note" : "checklist",
      total: file.items_total ?? 0,
      checked: file.items_checked ?? 0,
    })),
    items,
    truncated,
  };
  return jsonResponse(result);
}
