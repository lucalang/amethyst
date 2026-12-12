import { z } from "zod";
import { requireAdminApi } from "@/lib/admin";
import { apiError, dbError, jsonResponse, rejectCrossOrigin } from "@/lib/http";

/** Take back a gift the player hasn't claimed yet (administrators only). */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireAdminApi();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "gift_not_found", "That gift couldn’t be found.");
  const { data, error } = await ctx.supabase.rpc("admin_withdraw_gift", { p_id: id });
  if (error) return dbError(error, "The gift couldn’t be taken back.");
  return jsonResponse(data);
}
