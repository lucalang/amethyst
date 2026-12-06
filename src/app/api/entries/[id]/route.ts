import { z } from "zod";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { entryPatchSchema } from "@/lib/validation/entries";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "Entry not found.");

  const parsed = await parseJson(request, entryPatchSchema);
  if ("response" in parsed) return parsed.response;
  const { expectedVersion, expectedCollectionId, coverUrl, coverShape, bannerUrl, progressLabel, collectionId, releaseDate, ...rest } = parsed.data;

  if (collectionId) {
    const { data: destination, error } = await ctx.supabase.from("collections").select("id").eq("id", collectionId).maybeSingle();
    if (error) return dbError(error);
    if (!destination) return apiError(404, "not_found", "Destination collection not found.");
  }

  const patch = {
    ...rest,
    ...(collectionId !== undefined ? { collection_id: collectionId } : {}),
    ...(coverUrl !== undefined ? { cover_url: coverUrl } : {}),
    ...(coverShape !== undefined ? { cover_shape: coverShape } : {}),
    ...(bannerUrl !== undefined ? { banner_url: bannerUrl } : {}),
    ...(progressLabel !== undefined ? { progress_label: progressLabel } : {}),
    ...(releaseDate !== undefined ? { release_date: releaseDate } : {}),
  };
  if (Object.keys(patch).length === 0) return apiError(422, "invalid_input", "Nothing to update.");

  let query = ctx.supabase.from("entries").update(patch).eq("id", id);
  if (expectedVersion) query = query.eq("version", expectedVersion);
  if (expectedCollectionId) query = query.eq("collection_id", expectedCollectionId);
  const { data: entry, error } = await query.select("*").maybeSingle();
  if (error) return dbError(error);
  if (!entry) {
    const { data: exists } = await ctx.supabase.from("entries").select("id").eq("id", id).maybeSingle();
    if (exists && expectedCollectionId) return apiError(409, "moved", "This entry was moved again since, so it stays where it is now.");
    return exists
      ? apiError(409, "version_conflict", "This entry changed in another tab. Reload to see the latest version.")
      : apiError(404, "not_found", "Entry not found.");
  }
  return jsonResponse({ entry });
}

export async function DELETE(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "Entry not found.");

  // The entry and its workspace go to Recently deleted.
  const { data: trashId, error } = await ctx.supabase.rpc("trash_entry", { p_entry_id: id });
  if (error) return dbError(error);
  return jsonResponse({ deleted: true, trashId });
}
