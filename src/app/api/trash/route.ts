import { loadRecentlyDeleted } from "@/lib/data/trash";
import { apiError, dbError, jsonResponse, rejectCrossOrigin, requireApiUser } from "@/lib/http";

/** Recently deleted items (newest first), plus the collections and lists a restore can go to. */
export async function GET() {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  try {
    return jsonResponse(await loadRecentlyDeleted(ctx));
  } catch (error) {
    return dbError(error as { code?: string; message: string }, "Could not load Recently deleted.");
  }
}

/** Empty Recently deleted. Nothing in it can be restored afterwards. */
export async function DELETE(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { data, error } = await ctx.supabase.from("deleted_items").delete().eq("user_id", ctx.userId).select("id");
  if (error) return dbError(error, "Could not empty Recently deleted.");
  if (!data) return apiError(500, "server_error", "Could not empty Recently deleted.");
  return jsonResponse({ deleted: data.length });
}
