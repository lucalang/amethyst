import "server-only";
import { isKnownIcon } from "@/components/categories/collection-icon";
import { markdownTaskCounts } from "@/lib/progress/markdown";
import type { Json } from "@/lib/supabase/database.types";
import type { ExportEntry, ExportNode } from "@/lib/transfer/format";

type PreparedNode = ExportNode & { markdownTotal?: number; markdownChecked?: number; children?: PreparedNode[] };

/** Note task counts are worked out here, never taken from the file. */
function prepareNodes(nodes: ExportNode[]): PreparedNode[] {
  return nodes.map((node) => {
    if (node.kind === "folder") return { ...node, children: prepareNodes(node.children) };
    if (node.kind === "note") {
      const counts = markdownTaskCounts(node.content);
      return { ...node, markdownTotal: counts.total, markdownChecked: counts.checked };
    }
    return node;
  });
}

/** Entries ready for the import functions (everything in them came from parsed JSON). */
export function prepareEntries(entries: ExportEntry[]): Json {
  return entries.map((entry) => ({ ...entry, workspace: prepareNodes(entry.workspace) })) as unknown as Json;
}

/** Icons that don't exist in this version are dropped (the collection shows the default icon). */
export const knownIconOrNull = (icon: string | null) => (icon && isKnownIcon(icon) ? icon : null);
