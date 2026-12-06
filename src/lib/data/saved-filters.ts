import "server-only";
import type { AuthContext } from "@/lib/supabase/auth";
import { SAVED_FILTER_COLUMNS, toSavedFilter, type SavedFilter } from "@/lib/saved-filters";

/** A collection's saved library filters, in the order they were saved. */
export async function loadSavedFilters(ctx: AuthContext, collectionId: string): Promise<SavedFilter[]> {
  const { data, error } = await ctx.supabase
    .from("saved_library_filters")
    .select(SAVED_FILTER_COLUMNS)
    .eq("collection_id", collectionId)
    .order("position")
    .order("created_at");
  if (error) throw error;
  return data.map(toSavedFilter);
}
