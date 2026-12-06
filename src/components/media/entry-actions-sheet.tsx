"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, use, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowUpRight, CheckSquare, ChevronRight, Expand, FolderInput, ListChecks, Loader2, Pin, PinOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { offerUndo } from "@/components/layout/undo";
import { useLibrarySelection } from "@/components/media/library-selection";
import { useLibrary } from "@/components/media/library-view";
import { useQuickProgress } from "@/components/media/quick-progress";
import { useShowcase } from "@/components/showcase/showcase-context";
import { offerRestore } from "@/components/trash/restore";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useLongPress } from "@/components/ui/touch-gestures";
import { errorMessage } from "@/components/workspace/client-utils";
import { apiFetch } from "@/lib/api-client";
import { artworkSrc } from "@/lib/attachments";
import { entryPath } from "@/lib/collections";
import { entryProgress, progressPhrase } from "@/lib/progress/library";
import { TRASH_DAYS } from "@/lib/trash";
import { cn } from "@/lib/utils";
import { MediaImage } from "./media-image";

type EntryActions = { open: (entryId: string) => void };
const Context = createContext<EntryActions | null>(null);

/**
 * Touch screens: long-pressing an entry in the library opens a sheet with everything you can do
 * with it, in big, easy-to-hit rows. Mouse and keyboard keep using the cards' buttons and menus.
 */
export function EntryActionsProvider({ children, collectionId, collections }: { children: ReactNode; collectionId: string; collections: { id: string; name: string }[] }) {
  const [entryId, setEntryId] = useState<string | null>(null);
  const value = useMemo<EntryActions>(() => ({ open: setEntryId }), []);
  return (
    <Context value={value}>
      {children}
      <Sheet open={entryId !== null} onOpenChange={(open) => !open && setEntryId(null)}>
        <SheetContent side="bottom" className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-2xl p-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {entryId ? (
            <ActionsBody key={entryId} entryId={entryId} collectionId={collectionId} collections={collections} onClose={() => setEntryId(null)} />
          ) : null}
        </SheetContent>
      </Sheet>
    </Context>
  );
}

/** Wraps a card or row so a long press opens its actions (touch only). */
export function LongPressEntry({ entryId, children }: { entryId: string; children: ReactNode }) {
  const actions = use(Context);
  const press = useLongPress(() => actions?.open(entryId), { enabled: Boolean(actions) });
  if (!actions) return <>{children}</>;
  return (
    <div {...press} className="[-webkit-touch-callout:none] pointer-coarse:select-none">
      {children}
    </div>
  );
}

const row =
  "flex min-h-13 w-full items-center gap-3.5 px-5 text-left text-[15px] font-medium outline-none transition-colors active:bg-foreground/[0.08] focus-visible:bg-foreground/[0.06] disabled:opacity-50 [&>svg:first-child]:size-5 [&>svg:first-child]:shrink-0 [&>svg:first-child]:text-muted-foreground";

function ActionsBody({ entryId, collectionId, collections, onClose }: { entryId: string; collectionId: string; collections: { id: string; name: string }[]; onClose: () => void }) {
  const router = useRouter();
  const { all } = useLibrary();
  const quick = useQuickProgress();
  const selection = useLibrarySelection();
  const showcase = useShowcase();
  const [view, setView] = useState<"actions" | "move" | "delete">("actions");
  const [busy, setBusy] = useState(false);
  const entry = all.find((item) => item.id === entryId);
  if (!entry) return <p className="p-6 text-sm text-muted-foreground">This entry is no longer here.</p>;

  const href = entryPath(entry);
  const pinned = Boolean(entry.pinned);
  const progress = entryProgress(entry);
  const others = collections.filter((collection) => collection.id !== collectionId);

  async function act(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const togglePin = () =>
    act(async () => {
      await apiFetch(`/api/entries/${entryId}/pin`, { method: pinned ? "DELETE" : "PUT" });
      router.refresh();
      offerUndo({
        message: pinned ? `Unpinned “${entry.title}” from Home` : `Pinned “${entry.title}” to Home`,
        undo: async () => {
          await apiFetch(`/api/entries/${entryId}/pin`, { method: pinned ? "PUT" : "DELETE" });
          router.refresh();
        },
      });
    });

  const move = (destination: { id: string; name: string }) =>
    act(async () => {
      await apiFetch(`/api/entries/${entryId}`, { method: "PATCH", json: { collectionId: destination.id } });
      router.refresh();
      offerUndo({
        message: `Moved “${entry.title}” to ${destination.name}`,
        undo: async () => {
          await apiFetch(`/api/entries/${entryId}`, { method: "PATCH", json: { collectionId, expectedCollectionId: destination.id } });
          router.refresh();
        },
      });
    });

  const remove = () =>
    act(async () => {
      const { trashId } = await apiFetch<{ trashId: string | null }>(`/api/entries/${entryId}`, { method: "DELETE" });
      router.refresh();
      offerRestore({ trashId, message: `Deleted “${entry.title}”`, onRestored: () => router.refresh() });
    });

  return (
    <>
      <SheetHeader className="flex-row items-center gap-3.5 border-b border-white/[0.07] p-4 pr-12 text-left">
        <span className={cn("relative w-11 shrink-0 overflow-hidden rounded-md border border-border bg-surface", entry.coverShape === "square" ? "aspect-square" : "aspect-[2/3]")}>
          <MediaImage src={entry.coverUrl} alt="" sizes="44px" fallbackLabel={entry.title} className="text-[9px]" />
        </span>
        <div className="min-w-0">
          <SheetTitle className="line-clamp-2 text-base leading-snug">{entry.title}</SheetTitle>
          <SheetDescription className="text-xs">{progressPhrase(progress)}</SheetDescription>
        </div>
      </SheetHeader>

      {view === "actions" ? (
        <div className="py-1.5">
          <Link href={href} className={row} onClick={onClose}>
            <ArrowUpRight aria-hidden /> Open
          </Link>
          {quick ? (
            <button type="button" className={row} onClick={() => { onClose(); quick.open({ entryId, title: entry.title }); }}>
              <ListChecks aria-hidden /> Update progress
            </button>
          ) : null}
          <button type="button" className={row} disabled={busy} onClick={() => void togglePin()}>
            {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />} {pinned ? "Unpin from Home" : "Pin to Home"}
          </button>
          {showcase && artworkSrc(entry.coverUrl) ? (
            <button type="button" className={row} onClick={() => { onClose(); showcase.viewArtwork(entryId, null); }}>
              <Expand aria-hidden /> View artwork
            </button>
          ) : null}
          {selection ? (
            <button
              type="button"
              className={row}
              onClick={() => {
                onClose();
                if (!selection.active) selection.start();
                if (!selection.selected.has(entryId)) selection.toggle(entryId);
              }}
            >
              <CheckSquare aria-hidden /> Select
            </button>
          ) : null}
          {others.length ? (
            <button type="button" className={row} onClick={() => setView("move")}>
              <FolderInput aria-hidden /> <span className="flex-1">Move to…</span> <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
            </button>
          ) : null}
          <button type="button" className={cn(row, "text-destructive [&>svg:first-child]:text-destructive")} onClick={() => setView("delete")}>
            <Trash2 aria-hidden /> Delete…
          </button>
        </div>
      ) : view === "move" ? (
        <div className="py-1.5">
          <button type="button" className={cn(row, "text-muted-foreground")} onClick={() => setView("actions")}>
            <ArrowLeft aria-hidden /> Back
          </button>
          <p className="px-5 pt-2 pb-1 text-xs font-medium text-muted-foreground">Move to collection</p>
          {others.map((collection) => (
            <button key={collection.id} type="button" className={row} disabled={busy} onClick={() => void move(collection)}>
              <FolderInput aria-hidden /> <span className="min-w-0 flex-1 truncate">{collection.name}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-4 p-5">
          <p className="text-sm text-muted-foreground">
            “{entry.title}” and its folders, notes and checklists move to Recently deleted, where you can restore them for {TRASH_DAYS} days.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="h-12" disabled={busy} onClick={() => setView("actions")}>
              Cancel
            </Button>
            <Button variant="destructive" className="h-12 gap-2" disabled={busy} onClick={() => void remove()}>
              {busy ? <Loader2 aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />} Delete
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
