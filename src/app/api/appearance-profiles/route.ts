import { z } from "zod";
import { captureLook, profileNameSchema, readProfileLook } from "@/lib/appearance-profiles";
import { loadPreferences } from "@/lib/data/preferences";
import { jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { profileError } from "./errors";

const createSchema = z.object({ name: profileNameSchema }).strict();

/** Save the account's current appearance as a named profile. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, createSchema);
  if ("response" in parsed) return parsed.response;
  const look = captureLook(await loadPreferences(ctx));
  const { data, error } = await ctx.supabase
    .from("appearance_profiles")
    .insert({ name: parsed.data.name, look })
    .select("id, name, look, updated_at")
    .single();
  if (error) return profileError(error);
  return jsonResponse({ profile: { id: data.id, name: data.name, look: readProfileLook(data.look), updatedAt: data.updated_at } }, { status: 201 });
}
