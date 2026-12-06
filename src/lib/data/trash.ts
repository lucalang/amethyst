import "server-only";
import type { AuthContext } from "@/lib/supabase/auth";
import { TRASH_DAYS, TRASH_KINDS, type TrashDestinations, type TrashItem } from "@/lib/trash";

const isKind = (value: string): value is TrashItem["kind"] => (TRASH_KINDS as readonly string[]).includes(value);

/** Restorable items, newest first, and the collections and lists a restore can go to instead. */
export async function loadRecentlyDeleted(ctx: AuthContext): Promise<{ items: TrashItem[]; destinations: TrashDestinations }> {
  const since = new Date(Date.now() - TRASH_DAYS * 86_400_000).toISOString();
  const [items, collections, lists] = await Promise.all([
    ctx.supabase
      .from("deleted_items")
      .select("id, kind, title, context, deleted_at")
      .gt("deleted_at", since)
      .order("deleted_at", { ascending: false })
      .order("id")
      .limit(500),
    ctx.supabase.from("collections").select("id, name").order("position"),
    ctx.supabase.from("task_lists").select("id, name").order("name"),
  ]);
  const error = items.error ?? collections.error ?? lists.error;
  if (error) throw error;
  return {
    items: (items.data ?? []).flatMap((row): TrashItem[] =>
      isKind(row.kind)
        ? [{
            id: row.id,
            kind: row.kind,
            title: row.title,
            context: row.context && typeof row.context === "object" && !Array.isArray(row.context) ? row.context : {},
            deletedAt: row.deleted_at,
          }]
        : [],
    ),
    destinations: { collections: collections.data ?? [], lists: lists.data ?? [] },
  };
}
