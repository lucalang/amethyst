"use client";

import { useState } from "react";
import { Folder, FolderInput, Loader2, SquareDashed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { buildTree, canMoveAllTo, topLevelIds, type TreeNode, type WorkspaceNode } from "@/lib/workspace/tree";

type Option = { id: string | null; name: string; depth: number; disabled: boolean };

function folderOptions(nodes: readonly WorkspaceNode[], movingIds: readonly string[]): Option[] {
  const options: Option[] = [{ id: null, name: "Workspace root", depth: 0, disabled: !canMoveAllTo(nodes, movingIds, null) }];
  const walk = (tree: readonly TreeNode[]) => {
    for (const node of tree) {
      if (node.kind !== "folder") continue;
      options.push({ id: node.id, name: node.name, depth: node.depth + 1, disabled: !canMoveAllTo(nodes, movingIds, node.id) });
      // Never offer a moving folder's own subtree.
      if (!movingIds.includes(node.id)) walk(node.children);
    }
  };
  walk(buildTree(nodes));
  return options;
}

/** Keyboard- and touch-friendly alternative to drag and drop, for one item or a selection. */
export function MoveDialog({
  nodes,
  movingIds,
  onClose,
  onMove,
}: {
  nodes: readonly WorkspaceNode[];
  movingIds: readonly string[];
  onClose: () => void;
  onMove: (ids: readonly string[], parentId: string | null) => Promise<void>;
}) {
  const ids = topLevelIds(nodes, movingIds);
  const moving = ids.map((id) => nodes.find((node) => node.id === id)!);
  return (
    <Dialog open={moving.length > 0} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {moving.length ? <MoveForm key={ids.join()} nodes={nodes} moving={moving} onClose={onClose} onMove={onMove} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function MoveForm({
  nodes,
  moving,
  onClose,
  onMove,
}: {
  nodes: readonly WorkspaceNode[];
  moving: readonly WorkspaceNode[];
  onClose: () => void;
  onMove: (ids: readonly string[], parentId: string | null) => Promise<void>;
}) {
  const ids = moving.map((node) => node.id);
  const options = folderOptions(nodes, ids);
  const [target, setTarget] = useState<string | null | undefined>(() => options.find((option) => !option.disabled)?.id);
  const [pending, setPending] = useState(false);
  const single = moving.length === 1 ? moving[0] : null;
  const sharedParent = moving.every((node) => node.parentId === moving[0].parentId) ? moving[0].parentId : undefined;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{single ? `Move “${single.name}”` : `Move ${moving.length} items`}</DialogTitle>
        <DialogDescription>{single ? "Choose the folder it should live in." : "Choose the folder they should live in."}</DialogDescription>
      </DialogHeader>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (target === undefined) return;
          setPending(true);
          try {
            await onMove(ids, target);
            onClose();
          } catch {
            // onMove reports the failure.
          } finally {
            setPending(false);
          }
        }}
        className="space-y-4"
      >
        <fieldset className="max-h-[50vh] overflow-y-auto rounded-md border border-border py-1">
          <legend className="sr-only">Destination folder</legend>
          {options.map((option) => (
            <label
              key={option.id ?? "root"}
              className={cn(
                "flex min-h-9 cursor-pointer items-center gap-2 pr-3 text-sm has-[:focus-visible]:bg-secondary pointer-coarse:min-h-11",
                option.disabled ? "cursor-not-allowed text-muted-foreground/60" : "hover:bg-secondary/60",
                target === option.id && "bg-secondary",
              )}
              style={{ paddingLeft: 12 + option.depth * 16 }}
            >
              <input
                type="radio"
                name="destination"
                value={option.id ?? ""}
                checked={target === option.id}
                disabled={option.disabled}
                onChange={() => setTarget(option.id)}
                className="accent-[var(--amethyst)]"
              />
              {option.id === null ? (
                <SquareDashed aria-hidden className="size-4 text-muted-foreground" />
              ) : (
                <Folder aria-hidden className="size-4 text-amethyst/90" />
              )}
              <span className="truncate">{option.name}</span>
              {option.id === sharedParent ?<span className="ml-auto text-xs text-muted-foreground">current</span> : null}
            </label>
          ))}
        </fieldset>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || target === undefined}>
            {pending ? <Loader2 aria-hidden className="animate-spin" /> : <FolderInput aria-hidden />} Move here
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
