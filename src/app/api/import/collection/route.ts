import { refreshArchiveAchievements } from "@/lib/data/achievements";
import { knownIconOrNull, prepareEntries } from "@/lib/data/import";
import { dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import type { Json } from "@/lib/supabase/database.types";
import { importCollectionBody } from "@/lib/transfer/format";

/** Create a collection from an export, with its labels, saved filters and (a first batch of) entries. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, importCollectionBody);
  if ("response" in parsed) return parsed.response;
  const collection = parsed.data;
  const { data, error } = await ctx.supabase.rpc("import_collection", {
    p_collection: { ...collection, icon: knownIconOrNull(collection.icon), entries: prepareEntries(collection.entries) } as unknown as Json,
  });
  if (error) return dbError(error, "Could not import this collection.");
  const achievementUnlocks = await refreshArchiveAchievements(ctx);
  return jsonResponse({ result: data, achievementUnlocks }, { status: 201 });
}
