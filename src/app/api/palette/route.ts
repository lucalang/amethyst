import { z } from "zod";
import { apiError, dbError, jsonResponse, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import type { PaletteResults } from "@/lib/palette";

const querySchema = z.string().trim().max(100);
const escape = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

/**
 * Server results for the command palette. Without a query: recently opened entries, recent quick
 * notes and To Do lists. With one: matching entries, quick notes, lists and tasks.
 * `skip=entries,notes,…` leaves sources out entirely; completed tasks only come with `completed=1`.
 */
export async function GET(request: Request) {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = querySchema.safeParse(new URL(request.url).searchParams.get("q") ?? "");
  if (!parsed.success) return apiError(422, "invalid_input", "Search for at most 100 characters.");
  const q = parsed.data;
  const params = new URL(request.url).searchParams;
  const skip = new Set((params.get("skip") ?? "").split(","));
  const withCompleted = params.get("completed") === "1";
  const { supabase } = ctx;
  const none = Promise.resolve({ data: [] as never[], error: null });
  const pattern = `%${escape(q)}%`;

  const visits = q || skip.has("recent")
    ? null
    : await supabase.from("entry_visits").select("entry_id, last_file_id").order("visited_at", { ascending: false }).limit(6);
  if (visits?.error) return dbError(visits.error);

  let entryQuery = supabase.from("entries").select("id, title, slug, collection_id, cover_url");
  entryQuery = q
    ? entryQuery.ilike("title", pattern).order("updated_at", { ascending: false }).limit(12)
    : entryQuery.in("id", visits?.data.map((visit) => visit.entry_id) ?? []);
  const wantEntries = q ? !skip.has("entries") : Boolean(visits?.data.length);
  let taskQuery = supabase.from("tasks").select("id, title, list_id, completed_at").ilike("title", pattern);
  if (!withCompleted) taskQuery = taskQuery.is("completed_at", null);
  let noteQuery = supabase.from("quick_notes").select("id, name").order("updated_at", { ascending: false }).limit(q ? 6 : 3);
  if (q) noteQuery = noteQuery.ilike("name", pattern);
  let listQuery = supabase.from("task_lists").select("id, name").order("name").limit(q ? 6 : 50);
  if (q) listQuery = listQuery.ilike("name", pattern);

  const [entries, collections, notes, lists, tasks] = await Promise.all([
    wantEntries ? entryQuery : none,
    wantEntries ? supabase.from("collections").select("id, name") : none,
    skip.has("notes") ? none : noteQuery,
    // Task results need list names, so lists are read when either is wanted.
    skip.has("lists") && (skip.has("tasks") || !q) ? none : listQuery,
    q && !skip.has("tasks")
      ? taskQuery.order("completed_at", { ascending: true, nullsFirst: true }).order("updated_at", { ascending: false }).limit(8)
      : none,
  ]);
  const error = entries.error ?? collections.error ?? notes.error ?? lists.error ?? tasks.error;
  if (error) return dbError(error, "Could not search.");
  const listRows = lists.data ?? [];
  const noteRows = notes.data ?? [];
  const taskRows = tasks.data ?? [];

  const collectionNames = new Map((collections.data ?? []).map((row) => [row.id, row.name]));
  let entryRows = entries.data ?? [];
  if (visits) {
    const order = new Map(visits.data.map((visit, index) => [visit.entry_id, index]));
    entryRows = [...entryRows].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }
  const lastFile = new Map(visits?.data.map((visit) => [visit.entry_id, visit.last_file_id]) ?? []);

  // Task rows only carry the list id; names come from the lists the account has.
  const taskListIds = [...new Set(taskRows.map((task) => task.list_id))].filter((id) => !listRows.some((list) => list.id === id));
  const extraLists = taskListIds.length ? await supabase.from("task_lists").select("id, name").in("id", taskListIds) : { data: [], error: null };
  if (extraLists.error) return dbError(extraLists.error);
  const listNames = new Map([...listRows, ...(extraLists.data ?? [])].map((list) => [list.id, list.name]));

  const result: PaletteResults = {
    entries: entryRows.map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      collectionName: collectionNames.get(row.collection_id) ?? "",
      coverUrl: row.cover_url,
      lastFileId: lastFile.get(row.id) ?? null,
    })),
    notes: noteRows,
    lists: skip.has("lists") ? [] : listRows,
    tasks: taskRows.map((task) => ({
      id: task.id,
      title: task.title,
      listId: task.list_id,
      listName: listNames.get(task.list_id) ?? "",
      completed: Boolean(task.completed_at),
    })),
  };
  return jsonResponse(result);
}

/** Counts one command palette use toward Settings → Stats. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { error } = await ctx.supabase.rpc("record_command_palette_use");
  if (error) return dbError(error);
  return new Response(null, { status: 204 });
}
