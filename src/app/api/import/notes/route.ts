import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { importNotesBody } from "@/lib/transfer/format";
import { MAX_QUICK_NOTES } from "@/lib/validation/quick-notes";

/** Add quick notes from an export (all of them or none). */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, importNotesBody);
  if ("response" in parsed) return parsed.response;
  const { notes } = parsed.data;

  const { count, error: countError } = await ctx.supabase.from("quick_notes").select("id", { count: "exact", head: true });
  if (countError) return dbError(countError);
  const room = MAX_QUICK_NOTES - (count ?? 0);
  if (notes.length > room) {
    return apiError(409, "quick_note_limit", `You can keep up to ${MAX_QUICK_NOTES.toLocaleString("en")} quick notes and have room for ${Math.max(0, room).toLocaleString("en")} more. Delete some or import fewer.`);
  }
  const { data, error } = await ctx.supabase.rpc("import_quick_notes", { p_notes: notes });
  if (error) {
    if (error.hint === "quick_note_limit") return apiError(409, "quick_note_limit", `You can keep up to ${MAX_QUICK_NOTES.toLocaleString("en")} quick notes.`);
    return dbError(error, "Could not import the quick notes.");
  }
  return jsonResponse({ ids: data }, { status: 201 });
}
