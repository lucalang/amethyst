import { inboxSchema } from "@/lib/inbox";
import { apiError, dbError, jsonResponse, requireApiUser } from "@/lib/http";

/** The signed-in player's waiting gifts and the last few they claimed. */
export async function GET() {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { data, error } = await ctx.supabase.rpc("inbox_state");
  if (error) return dbError(error, "Your Inbox couldn’t be loaded. Try again.");
  const parsed = inboxSchema.safeParse(data);
  if (!parsed.success) return apiError(500, "server_error", "Your Inbox couldn’t be read. Try again.");
  return jsonResponse(parsed.data, { headers: { "cache-control": "no-store" } });
}
