import { z } from "zod";
import { loadSavedFilters } from "@/lib/data/saved-filters";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { SAVED_FILTER_COLUMNS, savedFilterInputSchema, toSavedFilter } from "@/lib/saved-filters";

type Params = { params: Promise<{ id: string }> };

const notFound = () => apiError(404, "not_found", "Collection not found.");

export async function GET(_request: Request, { params }: Params) {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  try {
    return jsonResponse({ filters: await loadSavedFilters(ctx, id) });
  } catch (error) {
    return dbError(error as { code?: string; message: string });
  }
}

/** Save the current search, progress, labels and sort of a collection under a name. */
export async function POST(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const parsed = await parseJson(request, savedFilterInputSchema);
  if ("response" in parsed) return parsed.response;
  const { name, query, status, sort, labelIds } = parsed.data;

  const { data, error } = await ctx.supabase
    .from("saved_library_filters")
    .insert({ collection_id: id, name, query, status, sort, label_ids: labelIds })
    .select(SAVED_FILTER_COLUMNS)
    .single();
  if (error?.code === "23505") return apiError(409, "name_taken", `You already have a saved filter named “${name}” here.`, [{ path: ["name"] }]);
  if (error?.code === "23503") return notFound();
  if (error) return dbError(error, "Could not save the filter.");
  return jsonResponse({ filter: toSavedFilter(data) }, { status: 201 });
}
