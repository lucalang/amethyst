import { z } from "zod";
import { refreshArchiveAchievements } from "@/lib/data/achievements";
import { jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";

const schema = z.object({ ids: z.array(z.uuid()).min(1).max(500) }).strict();

/**
 * Restore several items (Undo after a bulk delete). Each one is restored on its own, all or
 * nothing for that item; the response says which ones could not be restored and why.
 */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, schema);
  if ("response" in parsed) return parsed.response;

  const restored: string[] = [];
  const failed: { id: string; message: string }[] = [];
  for (const id of new Set(parsed.data.ids)) {
    const { error } = await ctx.supabase.rpc("restore_deleted_item", { p_item_id: id, p_target: null });
    if (error) failed.push({ id, message: error.hint ? error.message : "Could not restore this item." });
    else restored.push(id);
  }
  const achievementUnlocks = restored.length ? await refreshArchiveAchievements(ctx) : [];
  return jsonResponse({ restored, failed, achievementUnlocks });
}
