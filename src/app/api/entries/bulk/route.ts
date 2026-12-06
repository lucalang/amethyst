import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { bulkEntriesSchema } from "@/lib/validation/entries";

// Ids travel in the request URL (`id=in.(…)`), so they go in chunks.
const CHUNK = 150;
const chunks = <T,>(items: T[]) => Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, index) => items.slice(index * CHUNK, (index + 1) * CHUNK));

/**
 * Apply one change to many entries of the caller's library. The response lists exactly the
 * entries that changed (and where moved ones came from), so the change can be undone precisely.
 */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, bulkEntriesSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;
  const ids = [...new Set(input.entryIds)];
  const { supabase } = ctx;

  switch (input.action) {
    case "delete": {
      const { data, error } = await supabase.rpc("trash_entries", { p_entry_ids: ids });
      if (error) return dbError(error, "Could not delete the entries.");
      return jsonResponse({ changed: data.length, trashIds: data });
    }

    case "move": {
      const { data: destination, error: destinationError } = await supabase.from("collections").select("id").eq("id", input.collectionId).maybeSingle();
      if (destinationError) return dbError(destinationError);
      if (!destination) return apiError(404, "not_found", "That collection no longer exists.");
      const moved: { id: string; from: string }[] = [];
      for (const chunk of chunks(ids)) {
        const { data: current, error: readError } = await supabase.from("entries").select("id, collection_id").in("id", chunk);
        if (readError) return dbError(readError);
        const movable = current.filter(
          (row) => row.collection_id !== input.collectionId && (!input.expectedCollectionId || row.collection_id === input.expectedCollectionId),
        );
        if (!movable.length) continue;
        let query = supabase.from("entries").update({ collection_id: input.collectionId }).in("id", movable.map((row) => row.id));
        if (input.expectedCollectionId) query = query.eq("collection_id", input.expectedCollectionId);
        const { data, error } = await query.select("id");
        if (error) return dbError(error, "Could not move the entries.");
        const done = new Set(data.map((row) => row.id));
        moved.push(...movable.filter((row) => done.has(row.id)).map((row) => ({ id: row.id, from: row.collection_id })));
      }
      return jsonResponse({ changed: moved.length, moved });
    }

    case "addLabel":
    case "removeLabel": {
      const { data: label, error: labelError } = await supabase.from("categories").select("id, collection_id").eq("id", input.labelId).maybeSingle();
      if (labelError) return dbError(labelError);
      if (!label) return apiError(404, "not_found", "That label no longer exists.");
      const changedIds: string[] = [];
      for (const chunk of chunks(ids)) {
        if (input.action === "removeLabel") {
          const { data, error } = await supabase.from("entry_categories").delete().eq("category_id", label.id).in("entry_id", chunk).select("entry_id");
          if (error) return dbError(error, "Could not remove the label.");
          changedIds.push(...data.map((row) => row.entry_id));
          continue;
        }
        // Labels belong to one collection; entries elsewhere are skipped.
        const [entries, existing] = await Promise.all([
          supabase.from("entries").select("id").eq("collection_id", label.collection_id).in("id", chunk),
          supabase.from("entry_categories").select("entry_id").eq("category_id", label.id).in("entry_id", chunk),
        ]);
        if (entries.error) return dbError(entries.error);
        if (existing.error) return dbError(existing.error);
        const has = new Set(existing.data.map((row) => row.entry_id));
        const missing = entries.data.filter((row) => !has.has(row.id)).map((row) => row.id);
        if (!missing.length) continue;
        const { data, error } = await supabase
          .from("entry_categories")
          .upsert(missing.map((entryId) => ({ entry_id: entryId, category_id: label.id })), { onConflict: "user_id,entry_id,category_id", ignoreDuplicates: true })
          .select("entry_id");
        if (error) return dbError(error, "Could not add the label.");
        changedIds.push(...data.map((row) => row.entry_id));
      }
      return jsonResponse({ changed: changedIds.length, entryIds: changedIds });
    }

    case "pin":
    case "unpin": {
      const changedIds: string[] = [];
      for (const chunk of chunks(ids)) {
        if (input.action === "unpin") {
          const { data, error } = await supabase.from("entry_pins").delete().in("entry_id", chunk).select("entry_id");
          if (error) return dbError(error, "Could not unpin the entries.");
          changedIds.push(...data.map((row) => row.entry_id));
          continue;
        }
        const [entries, pinned] = await Promise.all([
          supabase.from("entries").select("id").in("id", chunk),
          supabase.from("entry_pins").select("entry_id").in("entry_id", chunk),
        ]);
        if (entries.error) return dbError(entries.error);
        if (pinned.error) return dbError(pinned.error);
        const has = new Set(pinned.data.map((row) => row.entry_id));
        const missing = entries.data.filter((row) => !has.has(row.id)).map((row) => row.id);
        if (!missing.length) continue;
        const { data, error } = await supabase
          .from("entry_pins")
          .upsert(missing.map((entryId) => ({ entry_id: entryId })), { onConflict: "user_id,entry_id", ignoreDuplicates: true })
          .select("entry_id");
        if (error) return dbError(error, "Could not pin the entries.");
        changedIds.push(...data.map((row) => row.entry_id));
      }
      return jsonResponse({ changed: changedIds.length, entryIds: changedIds });
    }
  }
}
