import { z } from "zod";
import { requireAdminApi } from "@/lib/admin";
import { dbError, jsonResponse, parseJson, rejectCrossOrigin } from "@/lib/http";
import { OVERRIDE_GAMES } from "@/lib/overrides";

const schema = z.object({ game: z.enum(OVERRIDE_GAMES), id: z.uuid() }).strict();

/** Cancel an unused or half-used override. Cancelling twice is harmless. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireAdminApi();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, schema);
  if ("response" in parsed) return parsed.response;

  const { data, error } = await ctx.supabase.rpc("admin_cancel_override", { p_kind: parsed.data.game, p_id: parsed.data.id });
  if (error) return dbError(error, "The override couldn’t be cancelled.");
  return jsonResponse(data);
}
