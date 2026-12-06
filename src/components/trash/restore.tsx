"use client";

import Link from "next/link";
import { toast } from "sonner";
import { offerUndo } from "@/components/layout/undo";
import { apiFetch } from "@/lib/api-client";
import { TRASH_DAYS, type RestoreResult } from "@/lib/trash";

export const RECENTLY_DELETED_HREF = "/recently-deleted";

export async function restoreDeleted(trashId: string, targetId?: string | null): Promise<RestoreResult> {
  const { restored } = await apiFetch<{ restored: RestoreResult }>(`/api/trash/${trashId}/restore`, {
    method: "POST",
    json: targetId ? { targetId } : {},
  });
  return restored;
}

/** After a delete: say where it went and offer to put it back right away. */
export function offerRestore({
  trashId,
  message,
  onRestored,
}: {
  trashId: string | null | undefined;
  message: string;
  onRestored?: (restored: RestoreResult) => unknown;
}) {
  if (!trashId) {
    toast.success(message);
    return;
  }
  offerUndo({
    message,
    description: (
      <>
        Kept in{" "}
        <Link href={RECENTLY_DELETED_HREF} className="font-medium underline underline-offset-2 hover:text-foreground">
          Recently deleted
        </Link>{" "}
        for {TRASH_DAYS} days.
      </>
    ),
    undo: async () => {
      const restored = await restoreDeleted(trashId);
      await onRestored?.(restored);
    },
    undoneMessage: "Restored",
  });
}
