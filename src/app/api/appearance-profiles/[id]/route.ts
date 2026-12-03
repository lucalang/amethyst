import { z } from "zod";
import { captureLook, profileNameSchema, readProfileLook } from "@/lib/appearance-profiles";
import { loadPreferences } from "@/lib/data/preferences";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { profileError } from "../errors";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z
  .object({
    name: profileNameSchema.optional(),
    /** Replace the saved look with the account's current appearance. */
    captureCurrent: z.literal(true).optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.captureCurrent !== undefined, "Nothing to update.");

const notFound = () => apiError(404, "not_found", "Profile not found.");

/** Rename a profile or update it to the current appearance. */
export async function PATCH(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const parsed = await parseJson(request, patchSchema);
  if ("response" in parsed) return parsed.response;
  const look = parsed.data.captureCurrent ? captureLook(await loadPreferences(ctx)) : undefined;
  const { data, error } = await ctx.supabase
    .from("appearance_profiles")
    .update({ ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}), ...(look ? { look } : {}) })
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .select("id, name, look, updated_at")
    .maybeSingle();
  if (error) return profileError(error);
  if (!data) return notFound();
  return jsonResponse({ profile: { id: data.id, name: data.name, look: readProfileLook(data.look), updatedAt: data.updated_at } });
}

/** Delete a profile. The current appearance is unchanged. */
export async function DELETE(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const { data, error } = await ctx.supabase.from("appearance_profiles").delete().eq("id", id).eq("user_id", ctx.userId).select("id").maybeSingle();
  if (error) return dbError(error);
  if (!data) return notFound();
  return jsonResponse({ ok: true });
}
