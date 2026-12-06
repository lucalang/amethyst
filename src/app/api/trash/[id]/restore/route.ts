import { z } from "zod";
import { refreshArchiveAchievements } from "@/lib/data/achievements";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { restoredHref, restoreSchema, TRASH_KINDS, type RestoreResult, type TrashKind } from "@/lib/trash";
import { MAX_QUICK_NOTES } from "@/lib/validation/quick-notes";

type Params = { params: Promise<{ id: string }> };

const WORKSPACE_KINDS = new Set<TrashKind>(["collection", "entry", "node", "checklist_item"]);

/**
 * Put a deleted item back where it was (all or nothing). `targetId` chooses another collection
 * (entries) or list (tasks) when the original is gone; the error code says which one is needed.
 */
export async function POST(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "deleted_item_missing", "This item is no longer in Recently deleted.");
  const parsed = await parseJson(request, restoreSchema);
  if ("response" in parsed) return parsed.response;

  // Read first: the item (and its context) is gone once restored.
  const { data: item, error: readError } = await ctx.supabase.from("deleted_items").select("kind, context").eq("id", id).maybeSingle();
  if (readError) return dbError(readError);
  if (!item) return apiError(404, "deleted_item_missing", "This item is no longer in Recently deleted.");

  const { data, error } = await ctx.supabase.rpc("restore_deleted_item", { p_item_id: id, p_target: parsed.data.targetId ?? null });
  if (error) {
    if (error.hint === "quick_note_limit") {
      return apiError(409, "quick_note_limit", `You can keep up to ${MAX_QUICK_NOTES.toLocaleString("en")} quick notes. Delete one to restore this note.`);
    }
    return dbError(error, "Could not restore this item.");
  }
  const result = (data && typeof data === "object" && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
  const kind: TrashKind = (TRASH_KINDS as readonly string[]).includes(String(result.kind)) ? (result.kind as TrashKind) : item.kind;
  const context = item.context && typeof item.context === "object" && !Array.isArray(item.context) ? (item.context as Record<string, unknown>) : {};
  const restored: RestoreResult = {
    kind,
    title: typeof result.title === "string" ? result.title : "",
    href: restoredHref(kind, result, context),
    renamedTo: result.renamed === true && typeof result.name === "string" ? result.name : null,
    movedToTop: result.movedToTop === true,
  };
  const achievementUnlocks = WORKSPACE_KINDS.has(kind) ? await refreshArchiveAchievements(ctx) : [];
  return jsonResponse({ restored, achievementUnlocks });
}
