"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { AlertTriangle, ChevronRight, FilePlus2, FileText, FolderInput, FolderPlus, ListPlus, Loader2, MoreHorizontal, PanelLeft, PanelLeftOpen, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/media/empty-state";
import { useSettings } from "@/components/layout/settings-context";
import { PortalContainer } from "@/components/ui/portal-container";
import { effectiveHeadingColors } from "@/lib/appearance";
import { THEME_IDS, type ThemeId } from "@/lib/themes";
import type { CSSProperties } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { apiFetch } from "@/lib/api-client";
import { offerUndo } from "@/components/layout/undo";
import { offerRestore } from "@/components/trash/restore";
import { TRASH_DAYS } from "@/lib/trash";
import { entryPath, type LibraryCategory } from "@/lib/collections";
import { offerLinkUpdate, type NoteLinksOptions } from "@/components/editor/note-links";
import type { Category } from "@/lib/categories";
import type { ShortcutAction } from "@/lib/preferences";
import { WORKSPACE_SHORTCUT_EVENT } from "@/lib/shortcuts";
import type { Tables } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";
import { nodeNameSchema } from "@/lib/validation/workspace";
import {
  ancestorsOf,
  buildTree,
  checklistTotals,
  descendantIds,
  nameTaken,
  topLevelIds,
  type ChecklistItem,
  type NodeDetail,
  type NodeKind,
  type WorkspaceNode,
} from "@/lib/workspace/tree";
import { ChecklistEditor } from "./checklist-editor";
import { errorMessage, nodeQueryKey, useLocalStorageValue, writeLocal } from "./client-utils";
import { EntryHeader } from "./entry-header";
import { Explorer, KIND_ICON, focusTreeRow, type EditState } from "./explorer";
import { MoveDialog } from "./move-dialog";
import { NoteEditor, clearDraftBackup } from "./note-editor";
import "./workspace-themes.css";

type Entry = Tables<"entries">;

const DESKTOP_QUERY = "(min-width: 768px)";
const HIDDEN_KEY = "archive:explorer-hidden";

export function EntryWorkspace({
  collection,
  collections,
  entry: initialEntry,
  categories,
  categoryIds,
  pinned,
  initialNodes,
  initialFile,
}: {
  collection: LibraryCategory;
  collections: LibraryCategory[];
  entry: Entry;
  categories: Category[];
  categoryIds: string[];
  pinned: boolean;
  initialNodes: WorkspaceNode[];
  initialFile: NodeDetail | null;
}) {
  const [entry, setEntry] = useState(initialEntry);
  const [nodes, setNodes] = useState(initialNodes);
  const settings = useSettings();
  const [portalHost, setPortalHost] = useState<HTMLDivElement | null>(null);
  const theme = THEME_IDS.includes(entry.workspace_theme as ThemeId) ? entry.workspace_theme as ThemeId : settings.theme;
  const headings = effectiveHeadingColors({ ...settings, theme });
  const style = Object.fromEntries(Object.entries(headings).map(([level, color]) => [`--md-${level}`, color])) as CSSProperties;
  return (
    <div ref={setPortalHost} className="entry-workspace" data-theme-preview={theme} data-workspace-theme={entry.workspace_theme ?? undefined} style={style}>
      <PortalContainer value={portalHost}>
      <EntryHeader
        collection={collection}
        collections={collections}
        entry={entry}
        categories={categories}
        categoryIds={categoryIds}
        totals={checklistTotals(nodes)}
        pinned={pinned}
        onEntryChange={setEntry}
      />
      <Workspace entry={entry} nodes={nodes} setNodes={setNodes} initialFile={initialFile} />
      </PortalContainer>
    </div>
  );
}

function Workspace({
  entry,
  nodes,
  setNodes,
  initialFile,
}: {
  entry: Entry;
  nodes: WorkspaceNode[];
  setNodes: React.Dispatch<React.SetStateAction<WorkspaceNode[]>>;
  initialFile: NodeDetail | null;
}) {
  const queryClient = useQueryClient();
  const tree = useMemo(() => buildTree(nodes), [nodes]);
  const [selectedId, setSelectedId] = useState<string | null>(initialFile?.node.id ?? null);
  const [focusedId, setFocusedId] = useState<string | null>(selectedId);
  const [editing, setEditing] = useState<EditState | null>(null);
  const [moveIds, setMoveIds] = useState<readonly string[]>([]);
  // Rows picked with Ctrl/⌘-click or Shift-click, to move together.
  const [marked, setMarked] = useState<ReadonlySet<string>>(() => new Set());
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [freshFileId, setFreshFileId] = useState<string | null>(null);

  // Expanded folders and the desktop explorer toggle persist per browser.
  const expandedKey = `archive:ws:${entry.id}:expanded`;
  const storedExpanded = useLocalStorageValue(expandedKey);
  const [userExpanded, setUserExpanded] = useState<Set<string> | null>(null);
  const expanded = useMemo(() => {
    if (userExpanded) return userExpanded;
    const initial = new Set<string>();
    try {
      for (const id of JSON.parse(storedExpanded ?? "[]") as unknown[]) if (typeof id === "string") initial.add(id);
    } catch {
      // Ignore malformed stored state.
    }
    if (selectedId) for (const ancestor of ancestorsOf(nodes, selectedId)) initial.add(ancestor.id);
    return initial;
  }, [userExpanded, storedExpanded, nodes, selectedId]);
  const storedHidden = useLocalStorageValue(HIDDEN_KEY);
  const [userHidden, setUserHidden] = useState<boolean | null>(null);
  const explorerHidden = userHidden ?? storedHidden === "1";

  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;

  // Remember this visit (and the open file) for "Continue where you left off" on Home.
  const visitFileId = selected && selected.kind !== "folder" ? selected.id : null;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      apiFetch(`/api/entries/${entry.id}/visit`, { method: "POST", json: { fileId: visitFileId } }).catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [entry.id, visitFileId]);

  function updateExpanded(change: (next: Set<string>) => void) {
    const next = new Set(expanded);
    change(next);
    setUserExpanded(next);
    writeLocal(expandedKey, JSON.stringify([...next].filter((id) => byId.get(id)?.kind === "folder")));
  }

  function setHidden(hidden: boolean) {
    setUserHidden(hidden);
    writeLocal(HIDDEN_KEY, hidden ? "1" : null);
  }

  function isDesktop() {
    return window.matchMedia(DESKTOP_QUERY).matches;
  }

  /** Make the explorer visible (sheet on small screens, panel on desktop). */
  function revealExplorer() {
    if (isDesktop()) setHidden(false);
    else setSheetOpen(true);
  }

  function toggleExplorer() {
    if (!isDesktop()) {
      setSheetOpen((open) => !open);
      return;
    }
    setHidden(!explorerHidden);
    if (explorerHidden) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('aside[aria-label="Explorer"] [role="treeitem"][tabindex="0"]')?.focus());
    }
  }

  // Keyboard shortcuts from Settings → Shortcuts (see KeyboardShortcuts).
  const onShortcut = useEffectEvent((event: Event) => {
    const action = (event as CustomEvent<ShortcutAction>).detail;
    if (action === "newFile") startCreate("note");
    else if (action === "newChecklist") startCreate("checklist");
    else if (action === "newFolder") startCreate("folder");
    else if (action === "toggleExplorer") toggleExplorer();
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    const listener = (event: Event) => onShortcut(event);
    window.addEventListener(WORKSPACE_SHORTCUT_EVENT, listener);
    return () => window.removeEventListener(WORKSPACE_SHORTCUT_EVENT, listener);
  }, []);

  function openFile(id: string) {
    setSelectedId(id);
    setFocusedId(id);
    setSheetOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.set("file", id);
    window.history.replaceState(null, "", url);
  }

  /** A note named after a [[link]] that pointed nowhere, at the top of the workspace. */
  async function createLinkedNote(value: string): Promise<string | null> {
    const parsed = nodeNameSchema.safeParse(value);
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "Invalid name.";
    if (nameTaken(nodes, null, parsed.data)) return `“${parsed.data}” already exists at the top of this workspace.`;
    try {
      const { node } = await apiFetch<{ node: WorkspaceNode }>(`/api/entries/${entry.id}/nodes`, {
        method: "POST",
        json: { parentId: null, kind: "note", name: parsed.data },
      });
      setNodes((previous) => [...previous, node]);
      queryClient.setQueryData<NodeDetail>(nodeQueryKey(node.id), { node: { ...node, content: "" }, items: [] });
      setFreshFileId(node.id);
      openFile(node.id);
      return null;
    } catch (error) {
      return errorMessage(error);
    }
  }

  const localNotes = useMemo(() => nodes.filter((node) => node.kind === "note").map((node) => ({ id: node.id, name: node.name })), [nodes]);

  function clearSelection() {
    setSelectedId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("file");
    window.history.replaceState(null, "", url);
  }

  function startCreate(kind: NodeKind, parentId?: string | null) {
    let parent = parentId;
    if (parent === undefined) {
      const focused = focusedId ? byId.get(focusedId) : undefined;
      parent = focused ? (focused.kind === "folder" ? focused.id : focused.parentId) : null;
    }
    if (parent) updateExpanded((next) => next.add(parent));
    setEditing({ mode: "create", parentId: parent, kind });
    revealExplorer();
  }

  function startRename(id: string) {
    const ancestors = ancestorsOf(nodes, id);
    if (ancestors.some((ancestor) => !expanded.has(ancestor.id))) {
      updateExpanded((next) => ancestors.forEach((ancestor) => next.add(ancestor.id)));
    }
    setEditing({ mode: "rename", id });
    revealExplorer();
  }

  function cancelEdit() {
    const current = editing;
    setEditing(null);
    if (current?.mode === "rename") requestAnimationFrame(() => focusTreeRow(current.id, isDesktop() ? "desktop" : "mobile"));
  }

  async function submitName(value: string, includeInCoverProgress?: boolean): Promise<string | null> {
    const current = editing;
    if (!current) return null;
    const parsed = nodeNameSchema.safeParse(value);
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "Invalid name.";
    const name = parsed.data;
    const parentId = current.mode === "create" ? current.parentId : (byId.get(current.id)?.parentId ?? null);
    if (nameTaken(nodes, parentId, name, current.mode === "rename" ? current.id : undefined)) {
      return `“${name}” already exists in this folder. Choose another name.`;
    }
    try {
      if (current.mode === "create") {
        const { node } = await apiFetch<{ node: WorkspaceNode }>(`/api/entries/${entry.id}/nodes`, {
          method: "POST",
          json: { parentId: current.parentId, kind: current.kind, name, includeInCoverProgress },
        });
        setNodes((previous) => [...previous, node]);
        setEditing(null);
        if (node.kind === "folder") {
          setFocusedId(node.id);
          requestAnimationFrame(() => focusTreeRow(node.id, isDesktop() ? "desktop" : "mobile"));
        } else {
          queryClient.setQueryData<NodeDetail>(nodeQueryKey(node.id), { node: { ...node, content: "" }, items: [] });
          setFreshFileId(node.id);
          openFile(node.id);
        }
      } else {
        const before = byId.get(current.id);
        const { node } = await apiFetch<{ node: WorkspaceNode }>(`/api/nodes/${current.id}`, { method: "PATCH", json: { name } });
        if (before?.kind === "note" && before.name !== node.name) void offerLinkUpdate(queryClient, { kind: "note", id: node.id }, before.name, node.name);
        setNodes((previous) => previous.map((candidate) => (candidate.id === node.id ? { ...candidate, name: node.name, updatedAt: node.updatedAt } : candidate)));
        queryClient.setQueryData<NodeDetail>(nodeQueryKey(node.id), (old) => (old ? { ...old, node: { ...old.node, name: node.name } } : old));
        setEditing(null);
        requestAnimationFrame(() => focusTreeRow(node.id, isDesktop() ? "desktop" : "mobile"));
      }
      return null;
    } catch (error) {
      return errorMessage(error);
    }
  }

  /** Moves one item or a selection; items inside a moving folder travel with it. One undo reverses all. */
  async function moveNodes(ids: readonly string[], parentId: string | null) {
    const moving = topLevelIds(nodes, ids)
      .map((id) => byId.get(id)!)
      .filter((node) => node.parentId !== parentId);
    if (!moving.length) return;
    const key = (name: string) => name.trim().toLocaleLowerCase();
    const clash = moving.find(
      (node, index) => nameTaken(nodes, parentId, node.name, node.id) || moving.some((other, earlier) => earlier < index && key(other.name) === key(node.name)),
    );
    if (clash) {
      const message = `The destination would have two items named “${clash.name}”. Rename one of them first.`;
      toast.error(message);
      throw new Error(message);
    }
    const place = (folderId: string | null) => (folderId ? `“${byId.get(folderId)?.name ?? "folder"}”` : "the workspace root");
    const reparent = (to: ReadonlyMap<string, string | null>) =>
      setNodes((previous) => previous.map((candidate) => (to.has(candidate.id) ? { ...candidate, parentId: to.get(candidate.id)! } : candidate)));

    const moved: WorkspaceNode[] = [];
    let failure: { node: WorkspaceNode; error: unknown } | null = null;
    for (const node of moving) {
      try {
        await apiFetch(`/api/nodes/${node.id}`, { method: "PATCH", json: { parentId } });
        moved.push(node);
      } catch (error) {
        failure = { node, error };
        break;
      }
    }
    if (moved.length) {
      // Pin the open folders as they are: otherwise the open file's new ancestors would be revealed,
      // expanding a destination folder that was collapsed.
      if (!userExpanded) setUserExpanded(new Set(expanded));
      reparent(new Map(moved.map((node) => [node.id, parentId])));
      const what = moved.length === 1 ? `“${moved[0].name}”` : `${moved.length} items`;
      offerUndo({
        message: `Moved ${what} to ${place(parentId)}`,
        undoneMessage: moved.length === 1 ? `Moved back to ${place(moved[0].parentId)}` : `Moved ${moved.length} items back`,
        undo: async () => {
          const back = new Map<string, string | null>();
          try {
            for (const node of moved) {
              await apiFetch(`/api/nodes/${node.id}`, { method: "PATCH", json: { parentId: node.parentId, expectedParentId: parentId } });
              back.set(node.id, node.parentId);
            }
          } finally {
            reparent(back);
          }
        },
      });
    }
    if (failure) {
      toast.error(`Could not move “${failure.node.name}”: ${errorMessage(failure.error)}`);
      throw failure.error;
    }
    setMarked(new Set());
  }

  async function deleteNode(id: string) {
    const node = byId.get(id);
    if (!node) return;
    let trashId: string | null = null;
    try {
      ({ trashId } = await apiFetch<{ trashId: string | null }>(`/api/nodes/${id}`, { method: "DELETE" }));
    } catch (error) {
      toast.error(`Could not delete “${node.name}”: ${errorMessage(error)}`);
      return;
    }
    const removed = new Set([id, ...descendantIds(nodes, id)]);
    setNodes((previous) => previous.filter((candidate) => !removed.has(candidate.id)));
    for (const removedId of removed) {
      queryClient.removeQueries({ queryKey: nodeQueryKey(removedId) });
      clearDraftBackup(removedId);
    }
    if (selectedId && removed.has(selectedId)) clearSelection();
    if (focusedId && removed.has(focusedId)) setFocusedId(node.parentId);
    offerRestore({
      trashId,
      message: `Deleted “${node.name}”`,
      onRestored: async () => {
        const { nodes: fresh } = await apiFetch<{ nodes: WorkspaceNode[] }>(`/api/entries/${entry.id}/nodes`);
        setNodes(fresh);
      },
    });
  }

  function onSaved(saved: WorkspaceNode) {
    setNodes((previous) =>
      previous.map((candidate) => (candidate.id === saved.id ? { ...candidate, version: saved.version, updatedAt: saved.updatedAt, includeInCoverProgress: saved.includeInCoverProgress } : candidate)),
    );
  }

  function onNoteTasksChange(fileId: string, counts: { total: number; checked: number }) {
    setNodes((previous) =>
      previous.some((candidate) => candidate.id === fileId && (candidate.itemsTotal !== counts.total || candidate.itemsChecked !== counts.checked))
        ? previous.map((candidate) => (candidate.id === fileId ? { ...candidate, itemsTotal: counts.total, itemsChecked: counts.checked } : candidate))
        : previous,
    );
  }

  function onItemsChange(fileId: string, items: ChecklistItem[]) {
    const total = items.length;
    const done = items.filter((item) => item.checked).length;
    queryClient.setQueryData<NodeDetail>(nodeQueryKey(fileId), (old) => (old ? { ...old, items } : old));
    setNodes((previous) =>
      previous.some((candidate) => candidate.id === fileId && (candidate.itemsTotal !== total || candidate.itemsChecked !== done))
        ? previous.map((candidate) => (candidate.id === fileId ? { ...candidate, itemsTotal: total, itemsChecked: done } : candidate))
        : previous,
    );
  }

  const explorerProps = {
    title: entry.title,
    nodes,
    tree,
    expanded,
    selectedId,
    focusedId,
    editing,
    onFocusChange: setFocusedId,
    onToggle: (id: string, open?: boolean) =>
      updateExpanded((next) => {
        if (open ?? !next.has(id)) next.add(id);
        else next.delete(id);
      }),
    onCollapseAll: () => updateExpanded((next) => next.clear()),
    onOpenFile: openFile,
    onStartCreate: startCreate,
    onStartRename: startRename,
    onCancelEdit: cancelEdit,
    onSubmitName: submitName,
    marked,
    onMarkedChange: setMarked,
    onRequestMove: setMoveIds,
    onRequestDelete: setDeleteId,
    onMove: (ids: readonly string[], parentId: string | null) => void moveNodes(ids, parentId).catch(() => undefined),
  };

  const deleting = deleteId ? byId.get(deleteId) : undefined;

  return (
    <section aria-label="Workspace" className="enter mx-auto w-full max-w-[88rem] md:px-6" style={{ "--enter-index": 2 } as React.CSSProperties}>
      <div
        data-ws="frame"
        className={cn(
          "relative grid min-h-[calc(100dvh-3.5rem)] grid-cols-1 border-y border-border bg-black md:rounded-xl md:border",
          !explorerHidden && "md:grid-cols-[15rem_minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)]",
        )}
      >
        {!explorerHidden ? (
          <aside aria-label="Explorer" data-ws="explorer" className="hidden border-r border-border bg-surface md:block md:rounded-l-xl">
            {/* Leaves room for main's bottom padding so the panel never slides under the top bar. */}
            <div className="sticky top-14 h-[calc(100dvh-6rem)]">
              <Explorer scope="desktop" {...explorerProps} onHide={() => setHidden(true)} />
            </div>
          </aside>
        ) : null}

        <div className="flex min-w-0 flex-col">
          <FilePane
            key={selectedId ?? "none"}
            fileId={selectedId}
            node={selected}
            path={selectedId ? ancestorsOf(nodes, selectedId) : []}
            hasNodes={nodes.length > 0}
            initialFile={initialFile}
            explorerHidden={explorerHidden}
            autoFocus={freshFileId !== null && freshFileId === selectedId}
            onShowExplorer={() => setHidden(false)}
            onOpenFiles={() => setSheetOpen(true)}
            onCreate={(kind) => startCreate(kind, null)}
            onRename={startRename}
            onMove={(id) => setMoveIds([id])}
            onDelete={setDeleteId}
            onSaved={onSaved}
            onNoteTasksChange={onNoteTasksChange}
            onItemsChange={onItemsChange}
            links={{ localNotes, entryId: entry.id, entryHref: entryPath(entry), onOpenLocal: openFile, onCreateLocal: createLinkedNote }}
          />
        </div>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          data-ws="explorer"
          className="w-[88vw] max-w-sm gap-0 p-0"
          onOpenAutoFocus={(event) => {
            const input = (event.currentTarget as HTMLElement).querySelector<HTMLInputElement>("[data-name-input]");
            if (input) {
              event.preventDefault();
              input.focus();
              return;
            }
            // Start in the tree (on the open file) rather than on the first toolbar button.
            const row = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]');
            if (row) {
              event.preventDefault();
              row.focus();
            }
          }}
          onEscapeKeyDown={(event) => {
            // Escape cancels an inline create/rename without closing the sheet.
            if (editing) event.preventDefault();
          }}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Files</SheetTitle>
            <SheetDescription>Folders, notes and checklists in {entry.title}.</SheetDescription>
          </SheetHeader>
          <Explorer scope="mobile" {...explorerProps} onClose={() => setSheetOpen(false)} />
        </SheetContent>
      </Sheet>

      <MoveDialog nodes={nodes} movingIds={moveIds} onClose={() => setMoveIds([])} onMove={moveNodes} />

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>{deleting ? deleteDescription(deleting, nodes) : null}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) void deleteNode(deleting.id);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function deleteDescription(node: WorkspaceNode, nodes: readonly WorkspaceNode[]): string {
  const recover = `You can restore it from Recently deleted for ${TRASH_DAYS} days.`;
  if (node.kind === "folder") {
    const inside = [...descendantIds(nodes, node.id)].map((id) => nodes.find((candidate) => candidate.id === id)!);
    const folders = inside.filter((candidate) => candidate.kind === "folder").length;
    const files = inside.length - folders;
    if (inside.length === 0) return `This empty folder will be deleted. ${recover}`;
    const parts = [files ? `${files} ${files === 1 ? "file" : "files"}` : null, folders ? `${folders} ${folders === 1 ? "folder" : "folders"}` : null].filter(Boolean);
    return `This folder and everything in it (${parts.join(" and ")}) will be deleted. ${recover}`;
  }
  if (node.kind === "checklist") {
    return `This checklist and its ${node.itemsTotal} ${node.itemsTotal === 1 ? "item" : "items"} will be deleted. ${recover}`;
  }
  return `This note and its text will be deleted. ${recover}`;
}

function FilePane({
  fileId,
  node,
  path,
  hasNodes,
  initialFile,
  explorerHidden,
  autoFocus,
  onShowExplorer,
  onOpenFiles,
  onCreate,
  onRename,
  onMove,
  onDelete,
  onSaved,
  onNoteTasksChange,
  onItemsChange,
  links,
}: {
  fileId: string | null;
  node: WorkspaceNode | null;
  path: WorkspaceNode[];
  hasNodes: boolean;
  initialFile: NodeDetail | null;
  explorerHidden: boolean;
  autoFocus: boolean;
  onShowExplorer: () => void;
  onOpenFiles: () => void;
  onCreate: (kind: NodeKind) => void;
  onRename: (id: string) => void;
  onMove: (id: string) => void;
  onDelete: (id: string) => void;
  onSaved: (node: WorkspaceNode) => void;
  onNoteTasksChange: (fileId: string, counts: { total: number; checked: number }) => void;
  onItemsChange: (fileId: string, items: ChecklistItem[]) => void;
  links: Omit<NoteLinksOptions, "self">;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [progressPending, setProgressPending] = useState(false);
  const [progressError, setProgressError] = useState<string | null>(null);
  const query = useQuery({
    queryKey: nodeQueryKey(fileId ?? "none"),
    queryFn: () => apiFetch<NodeDetail>(`/api/nodes/${fileId}`),
    enabled: Boolean(fileId),
    initialData: fileId && initialFile?.node.id === fileId ? initialFile : undefined,
    staleTime: Infinity,
  });
  const Icon = node ? KIND_ICON[node.kind] : FileText;

  async function changeProgress(includeInCoverProgress: boolean) {
    if (!fileId || progressPending) return;
    setProgressPending(true);
    setProgressError(null);
    try {
      const { node: saved } = await apiFetch<{ node: WorkspaceNode }>(`/api/nodes/${fileId}`, {
        method: "PATCH",
        json: { includeInCoverProgress },
      });
      queryClient.setQueryData<NodeDetail>(nodeQueryKey(fileId), (old) => old ? { ...old, node: { ...old.node, ...saved } } : old);
      onSaved(saved);
      router.refresh();
    } catch (error) {
      setProgressError(errorMessage(error));
    } finally {
      setProgressPending(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div data-ws="toolbar" className="sticky top-14 z-20 flex h-11 items-center gap-1.5 border-b border-border bg-black/90 px-2 backdrop-blur md:rounded-tr-xl md:px-4">
        <Button variant="ghost" size="sm" className="md:hidden" onClick={onOpenFiles}>
          <PanelLeft aria-hidden /> Files
        </Button>
        {explorerHidden ? (
          <Button variant="ghost" size="icon-sm" className="hidden md:inline-flex" aria-label="Show explorer" onClick={onShowExplorer}>
            <PanelLeftOpen aria-hidden />
          </Button>
        ) : null}
        {node ? (
          <>
            <nav aria-label="File path" className="flex min-w-0 flex-1 items-center gap-1 text-sm">
              <ol className="flex min-w-0 items-center gap-1">
                {path.map((folder) => (
                  <li key={folder.id} className="flex min-w-0 shrink items-center gap-1 text-muted-foreground max-md:hidden">
                    <span className="truncate">{folder.name}</span>
                    <ChevronRight aria-hidden className="size-3.5 shrink-0" />
                  </li>
                ))}
                <li className="flex min-w-0 items-center gap-1.5 font-medium" aria-current="page">
                  <Icon aria-hidden className={cn("size-4 shrink-0", node.kind === "checklist" ? "text-rose/90" : "text-amethyst/90")} />
                  <span className="truncate">{node.name}</span>
                </li>
              </ol>
            </nav>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`File actions for ${node.name}`}>
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64" onCloseAutoFocus={(event) => event.preventDefault()}>
                <DropdownMenuCheckboxItem
                  checked={node.includeInCoverProgress}
                  disabled={progressPending || !query.data}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={(checked) => void changeProgress(checked)}
                >
                  Include in cover progress
                </DropdownMenuCheckboxItem>
                {progressError ? <p role="alert" className="px-2 py-1 text-xs text-destructive">{progressError}</p> : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onRename(node.id)}>
                  <Pencil aria-hidden /> Rename
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onMove(node.id)}>
                  <FolderInput aria-hidden /> Move to…
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => onDelete(node.id)}>
                  <Trash2 aria-hidden /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : (
          <p className="flex-1 truncate px-1 text-sm text-muted-foreground">No file open</p>
        )}
      </div>

      {!fileId || !node ? (
        <div className="p-4 md:p-8">
          <EmptyState
            icon={FileText}
            title={hasNodes ? "Open a file" : "Start your workspace"}
            description={
              hasNodes
                ? "Pick a note or checklist in the explorer, or create a new one."
                : "Create notes for anything you want to write down, checklists for arcs or goals, and folders to organize them."
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => onCreate("note")}>
                  <FilePlus2 aria-hidden /> New note
                </Button>
                <Button variant="outline" onClick={() => onCreate("checklist")}>
                  <ListPlus aria-hidden /> New checklist
                </Button>
                <Button variant="outline" onClick={() => onCreate("folder")}>
                  <FolderPlus aria-hidden /> New folder
                </Button>
              </div>
            }
          />
        </div>
      ) : query.isPending ? (
        <div className="flex items-center gap-2 p-8 text-sm text-muted-foreground" role="status">
          <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> Loading {node.name}…
        </div>
      ) : query.isError ? (
        <div role="alert" className="m-4 flex flex-wrap items-center gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm md:m-8">
          <AlertTriangle aria-hidden className="size-4 text-destructive" />
          <span className="flex-1">Could not open {node.name}: {errorMessage(query.error)}</span>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : node.kind === "note" ? (
        <NoteEditor
          detail={query.data}
          autoFocus={autoFocus}
          onSaved={onSaved}
          onTaskCountsChange={(counts) => onNoteTasksChange(fileId, counts)}
          links={{ ...links, self: { kind: "note", id: fileId } }}
        />
      ) : node.kind === "checklist" ? (
        <ChecklistEditor detail={query.data} autoFocus={autoFocus} onItemsChange={onItemsChange} />
      ) : null}
    </div>
  );
}
