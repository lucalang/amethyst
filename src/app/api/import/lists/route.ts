import { dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { importListsBody } from "@/lib/transfer/format";

/** Add To Do lists (with their tasks and steps) from an export (all of them or none). */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, importListsBody);
  if ("response" in parsed) return parsed.response;
  const { data, error } = await ctx.supabase.rpc("import_task_lists", { p_lists: parsed.data.lists });
  if (error) return dbError(error, "Could not import the To Do lists.");
  return jsonResponse({ ids: data }, { status: 201 });
}
