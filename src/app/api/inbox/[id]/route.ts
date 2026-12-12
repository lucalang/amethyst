import { z } from "zod";
import { claimSchema } from "@/lib/inbox";
import { apiError, dbError, jsonResponse, rejectCrossOrigin, requireApiUser } from "@/lib/http";

/** Claim one gift. Claiming again answers with the same gift without applying it twice. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "gift_not_found", "That gift couldn’t be found.");
  const { data, error } = await ctx.supabase.rpc("claim_gift", { p_id: id });
  if (error) return dbError(error, "That gift couldn’t be claimed. Try again.");
  const parsed = claimSchema.safeParse(data);
  if (!parsed.success) return apiError(500, "server_error", "The gift was claimed but couldn’t be shown. Reload your Inbox.");
  return jsonResponse(parsed.data);
}
