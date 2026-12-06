import { z } from "zod";
import { defaultViewSchema, isUsualView, readDefaultView } from "@/lib/default-view";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({ view: defaultViewSchema.nullable() }).strict();

/** Set (or with `null`, remove) the view one of the account's collections opens with. */
export async function PUT(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "Collection not found.");
  const parsed = await parseJson(request, bodySchema);
  if ("response" in parsed) return parsed.response;
  let view = parsed.data.view;
  if (view?.labelIds.length) {
    const { data: labels, error } = await ctx.supabase
      .from("categories")
      .select("id")
      .eq("user_id", ctx.userId)
      .eq("collection_id", id)
      .in("id", view.labelIds);
    if (error) return dbError(error);
    const known = new Set(labels.map((label) => label.id));
    if (view.labelIds.some((labelId) => !known.has(labelId))) {
      return apiError(422, "invalid_input", "One of those labels no longer exists. Refresh and try again.");
    }
  }
  if (view && isUsualView(view)) view = null;
  const { data, error } = await ctx.supabase
    .from("collections")
    .update({ default_view: view })
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .select("default_view")
    .maybeSingle();
  if (error) return dbError(error);
  if (!data) return apiError(404, "not_found", "Collection not found.");
  return jsonResponse({ view: readDefaultView(data.default_view) });
}
