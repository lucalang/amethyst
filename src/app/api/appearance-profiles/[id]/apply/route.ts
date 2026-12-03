import { z } from "zod";
import { readProfileLook, usableLook } from "@/lib/appearance-profiles";
import { loadOwnedCosmetics } from "@/lib/data/shop";
import { apiError, dbError, jsonResponse, rejectCrossOrigin, requireApiUser } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

/**
 * Apply a saved profile: only its presentation settings are written (merged into the account's
 * settings), so content and every other preference stay as they are. Cosmetics the account no
 * longer owns are skipped and reported, keeping the current choice for those settings.
 */
export async function POST(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "Profile not found.");

  const [{ data: profile, error }, owned] = await Promise.all([
    ctx.supabase.from("appearance_profiles").select("look").eq("id", id).eq("user_id", ctx.userId).maybeSingle(),
    loadOwnedCosmetics(ctx),
  ]);
  if (error) return dbError(error);
  if (!profile) return apiError(404, "not_found", "Profile not found.");

  const { look, skipped } = usableLook(readProfileLook(profile.look), owned);
  const { pinStyle, ...settings } = look;
  if (pinStyle) {
    const { error: pinError } = await ctx.supabase.from("users").update({ pin_style: pinStyle }).eq("id", ctx.userId);
    if (pinError) return dbError(pinError);
  }
  if (Object.keys(settings).length > 0) {
    const { data, error: settingsError } = await ctx.supabase.rpc("update_user_settings", { patch: settings });
    if (settingsError) return dbError(settingsError);
    if (data === null) return apiError(404, "not_found", "Account not found.");
  }
  return jsonResponse({ applied: Object.keys(look), skipped });
}
