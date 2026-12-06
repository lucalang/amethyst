import { z } from "zod";
import { fetchAll } from "@/lib/data/fetch-all";
import { findDuplicates } from "@/lib/duplicates";
import { apiError, jsonResponse, requireApiUser } from "@/lib/http";

const titleSchema = z.string().trim().max(300);

/**
 * Entries of the account whose titles match or nearly match `?title=` (ignoring case, accents,
 * punctuation and a leading article), best first; ones in `?collection=` rank higher.
 */
export async function GET(request: Request) {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const params = new URL(request.url).searchParams;
  const title = titleSchema.safeParse(params.get("title") ?? "");
  if (!title.success) return apiError(422, "invalid_input", "Use a title of at most 300 characters.");
  const collection = z.uuid().nullable().safeParse(params.get("collection") || null);
  if (!collection.success) return apiError(422, "invalid_input", "Unknown collection.");
  if (title.data.length < 2) return jsonResponse({ matches: [] });
  try {
    const [entries, collections] = await Promise.all([
      fetchAll((from, to) => ctx.supabase.from("entries").select("id, slug, title, collection_id, cover_url").eq("user_id", ctx.userId).order("id").range(from, to)),
      fetchAll((from, to) => ctx.supabase.from("collections").select("id, name").eq("user_id", ctx.userId).order("id").range(from, to)),
    ]);
    const names = new Map(collections.map((item) => [item.id, item.name]));
    const matches = findDuplicates(
      title.data,
      entries.map((entry) => ({ id: entry.id, slug: entry.slug, title: entry.title, collectionId: entry.collection_id, coverUrl: entry.cover_url })),
      collection.data ?? "",
    );
    return jsonResponse({ matches: matches.map((match) => ({ ...match, collectionName: names.get(match.collectionId) ?? "" })) });
  } catch {
    return apiError(500, "server_error", "Could not check for duplicates.");
  }
}
