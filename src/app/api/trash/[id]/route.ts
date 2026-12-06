import { z } from "zod";
import { apiError, dbError, jsonResponse, rejectCrossOrigin, requireApiUser } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

/** Delete one item for good. */
export async function DELETE(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "This item is no longer in Recently deleted.");
  const { data, error } = await ctx.supabase.from("deleted_items").delete().eq("id", id).select("id").maybeSingle();
  if (error) return dbError(error);
  // Already gone is what the person wanted.
  return jsonResponse({ deleted: Boolean(data) });
}
