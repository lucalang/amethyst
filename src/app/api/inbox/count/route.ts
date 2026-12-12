import { dbError, jsonResponse, requireApiUser } from "@/lib/http";

/** How many gifts wait in the signed-in player's Inbox (the red badge). */
export async function GET() {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  if (ctx.guest) return jsonResponse({ count: 0 });
  const { data, error } = await ctx.supabase.rpc("inbox_count");
  if (error) return dbError(error, "The Inbox couldn’t be checked.");
  return jsonResponse({ count: data ?? 0 }, { headers: { "cache-control": "no-store" } });
}
