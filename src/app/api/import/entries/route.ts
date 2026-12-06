import { refreshArchiveAchievements } from "@/lib/data/achievements";
import { prepareEntries } from "@/lib/data/import";
import { dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { importEntriesBody } from "@/lib/transfer/format";

/** Add a batch of entries to one of the caller's collections (all of the batch or nothing). */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, importEntriesBody);
  if ("response" in parsed) return parsed.response;
  const { collectionId, skipExisting, entries } = parsed.data;
  const { data, error } = await ctx.supabase.rpc("import_entries", {
    p_collection_id: collectionId,
    p_entries: prepareEntries(entries),
    p_skip_existing: skipExisting,
  });
  if (error) return dbError(error, "Could not import these entries.");
  const achievementUnlocks = await refreshArchiveAchievements(ctx);
  return jsonResponse({ result: data, achievementUnlocks }, { status: 201 });
}
