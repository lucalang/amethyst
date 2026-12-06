import { z } from "zod";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { SAVED_FILTER_COLUMNS, savedFilterPatchSchema, toSavedFilter } from "@/lib/saved-filters";

type Params = { params: Promise<{ id: string }> };

const notFound = () => apiError(404, "not_found", "That saved filter no longer exists.");

/** Rename a saved filter or replace what it shows. */
export async function PATCH(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const parsed = await parseJson(request, savedFilterPatchSchema);
  if ("response" in parsed) return parsed.response;
  const { name, query, status, sort, labelIds } = parsed.data;

  const { data, error } = await ctx.supabase
    .from("saved_library_filters")
    .update({
      ...(name !== undefined && { name }),
      ...(query !== undefined && { query }),
      ...(status !== undefined && { status }),
      ...(sort !== undefined && { sort }),
      ...(labelIds !== undefined && { label_ids: labelIds }),
    })
    .eq("id", id)
    .select(SAVED_FILTER_COLUMNS)
    .maybeSingle();
  if (error?.code === "23505") return apiError(409, "name_taken", `You already have a saved filter named “${name}” here.`, [{ path: ["name"] }]);
  if (error) return dbError(error, "Could not save the filter.");
  return data ? jsonResponse({ filter: toSavedFilter(data) }) : notFound();
}

export async function DELETE(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const { data, error } = await ctx.supabase.from("saved_library_filters").delete().eq("id", id).select(SAVED_FILTER_COLUMNS).maybeSingle();
  if (error) return dbError(error);
  // Already gone is what the person wanted.
  return jsonResponse({ filter: data ? toSavedFilter(data) : null });
}
