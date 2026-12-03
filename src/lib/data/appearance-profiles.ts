import "server-only";
import { cache } from "react";
import { readProfileLook, type AppearanceProfile } from "@/lib/appearance-profiles";
import type { AuthContext } from "@/lib/supabase/auth";

/** The account's saved appearance profiles, by name. */
export const loadAppearanceProfiles = cache(async (ctx: AuthContext): Promise<AppearanceProfile[]> => {
  const { data, error } = await ctx.supabase.from("appearance_profiles").select("id, name, look, updated_at").eq("user_id", ctx.userId).order("name");
  if (error) throw new Error(`Query failed (${error.code ?? "unknown"})`);
  return (data ?? []).map((row) => ({ id: row.id, name: row.name, look: readProfileLook(row.look), updatedAt: row.updated_at }));
});
