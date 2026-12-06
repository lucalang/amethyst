import { dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { LIST_COLUMNS, mapList } from "@/lib/tasks/model";
import { createListSchema } from "@/lib/validation/tasks";

/** The account's To Do lists (for pickers outside To Do, like quick capture), in sidebar order. */
export async function GET() {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const [lists, groups] = await Promise.all([
    ctx.supabase.from("task_lists").select(LIST_COLUMNS).eq("user_id", ctx.userId).limit(1000),
    ctx.supabase.from("task_groups").select("id, position").eq("user_id", ctx.userId).limit(1000),
  ]);
  if (lists.error) return dbError(lists.error);
  if (groups.error) return dbError(groups.error);
  const groupPosition = new Map(groups.data.map((group) => [group.id, group.position]));
  // Lists sit between groups by position; a list in a group sorts with its group.
  const place = (list: { position: number; group_id: string | null }) => (list.group_id ? (groupPosition.get(list.group_id) ?? 0) : list.position);
  const sorted = [...lists.data].sort((a, b) => place(a) - place(b) || (a.group_id ?? "").localeCompare(b.group_id ?? "") || a.position - b.position);
  return jsonResponse({ lists: sorted.map(mapList) });
}

export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, createListSchema);
  if ("response" in parsed) return parsed.response;
  const { name, groupId, icon, accentColor } = parsed.data;
  const { data, error } = await ctx.supabase
    .from("task_lists")
    .insert({ name, group_id: groupId ?? null, icon: icon ?? null, accent_color: accentColor ?? null })
    .select(LIST_COLUMNS)
    .single();
  if (error) return dbError(error, "Could not create the list.");
  return jsonResponse({ list: mapList(data) }, { status: 201 });
}
