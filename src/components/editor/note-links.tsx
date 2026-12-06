"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { FileText, Link2, Loader2, NotebookPen, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import type { WikiLinkConfig } from "@/components/editor/wiki-links";
import { errorMessage } from "@/components/workspace/client-utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiFetch } from "@/lib/api-client";
import { linkableName, type LinkKind, type LinkTarget } from "@/lib/note-links";
import { cn } from "@/lib/utils";

type Backlink = { kind: "note" | "quick_note"; id: string; name: string; href: string; context: string; snippet: string };
export type LinkSelf = { kind: LinkKind; id: string };

/** Where a note's links come from, and how this page opens notes of its own entry without leaving. */
export type NoteLinksOptions = {
  self: LinkSelf;
  /** Notes of the entry this note belongs to (links prefer them). */
  localNotes?: readonly { id: string; name: string }[];
  /** That entry and its address (its notes are linked by plain name there, not “Entry/Note”). */
  entryId?: string;
  entryHref?: string;
  onOpenLocal?: (id: string) => void;
  /** Create a note with this name next to this one; returns an error message or null. */
  onCreateLocal?: (name: string) => Promise<string | null>;
};

const TARGETS_KEY = ["link-targets"] as const;
const backlinksKey = (self: LinkSelf) => ["backlinks", self.kind, self.id] as const;

/** Forget cached link targets and backlinks (after notes, quick notes or entries change name or text). */
export function invalidateLinks(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: TARGETS_KEY });
  void queryClient.invalidateQueries({ queryKey: ["backlinks"] });
}

/** The editor's link setup for one note: targets (its entry's notes, quick notes, entries), opening and creating. */
export function useNoteLinks(options: NoteLinksOptions | undefined): { config: WikiLinkConfig | undefined; version: number } {
  const router = useRouter();
  const queryClient = useQueryClient();
  const remote = useQuery({
    queryKey: TARGETS_KEY,
    queryFn: () => apiFetch<{ targets: LinkTarget[] }>("/api/links/targets").then((result) => result.targets),
    staleTime: 60_000,
    enabled: Boolean(options),
  });
  const { localNotes, entryId, entryHref, onOpenLocal, onCreateLocal, self } = options ?? {};
  const targets = useMemo<LinkTarget[]>(
    () => [
      ...(localNotes ?? []).map((note): LinkTarget => ({ kind: "note", id: note.id, name: note.name, href: `${entryHref ?? ""}?file=${note.id}` })),
      // This entry's notes are suggested by their plain names; “Entry/Note” still works for them.
      ...(remote.data ?? []).map((target) => (target.kind === "entry_note" && entryId && target.entryId === entryId ? { ...target, unlisted: true } : target)),
    ],
    [localNotes, entryId, entryHref, remote.data],
  );
  const [version, setVersion] = useState(0);
  const [seenTargets, setSeenTargets] = useState(targets);
  if (seenTargets !== targets) {
    setSeenTargets(targets);
    setVersion((count) => count + 1);
  }

  const config: WikiLinkConfig | undefined = options && {
    targets: () => targets,
    follow: (name, resolved, newTab) => {
      if (resolved) {
        if (newTab) window.open(resolved.href, "_blank", "noopener");
        else if ((resolved.kind === "note" || (resolved.kind === "entry_note" && resolved.entryId === entryId)) && onOpenLocal) onOpenLocal(resolved.id);
        else router.push(resolved.href);
        return;
      }
      if (remote.isPending) {
        toast.info("Still loading your notes and entries. Try again in a moment.");
        return;
      }
      const title = name.split("#")[0].trim();
      if (!linkableName(title)) return;
      toast(`Nothing is called “${title}” yet`, {
        description: self?.kind === "note" ? "Create a note with this name in this entry?" : "Create a quick note with this name?",
        action: {
          label: "Create note",
          onClick: () => void create(title),
        },
      });
    },
  };

  async function create(title: string) {
    try {
      if (self?.kind === "note" && onCreateLocal) {
        const failure = await onCreateLocal(title);
        if (failure) toast.error("Note not created", { description: failure });
        return;
      }
      const { node } = await apiFetch<{ node: { id: string } }>("/api/quick-notes", { method: "POST", json: { name: title.slice(0, 80), content: "" } });
      invalidateLinks(queryClient);
      router.push(`/notes/${node.id}`);
    } catch (error) {
      toast.error("Note not created", { description: errorMessage(error) });
    }
  }

  return { config, version };
}

/** “Linked from”: the notes that link here, with the line that does. */
export function Backlinks({
  self,
  localIds,
  onOpenLocal,
  className,
}: {
  self: LinkSelf;
  /** Notes of the same entry, opened in place. */
  localIds?: ReadonlySet<string>;
  onOpenLocal?: (id: string) => void;
  className?: string;
}) {
  const query = useQuery({
    queryKey: backlinksKey(self),
    queryFn: () => apiFetch<{ backlinks: Backlink[]; total: number }>(`/api/links/backlinks?kind=${self.kind}&id=${self.id}`),
    staleTime: 30_000,
  });
  const headingId = `backlinks-${self.id}`;

  return (
    <section aria-labelledby={headingId} className={className}>
      <h2 id={headingId} className="flex items-center gap-2 text-xs font-semibold tracking-[0.1em] text-muted-foreground">
        <Link2 aria-hidden className="size-3.5" /> Linked from
        {query.data ? <span className="font-normal tabular-nums">{query.data.total}</span> : null}
        {query.isFetching && query.data ? <Loader2 aria-hidden className="size-3 animate-spin" /> : null}
      </h2>
      {query.isPending ? (
        <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 aria-hidden className="size-3.5 animate-spin" /> Looking for links…
        </p>
      ) : query.isError ? (
        <p role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Couldn’t load what links here.
          <button type="button" onClick={() => void query.refetch()} className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline">
            <RefreshCw aria-hidden className="size-3" /> Try again
          </button>
        </p>
      ) : query.data.backlinks.length === 0 ? (
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          No notes link here yet. Type <code className="rounded bg-foreground/[0.06] px-1">[[</code> in any note to link to another note or an entry.
        </p>
      ) : (
        <ul className="mt-2 grid gap-1">
          {query.data.backlinks.map((link) => {
            const local = link.kind === "note" && localIds?.has(link.id) && onOpenLocal;
            const Icon = link.kind === "quick_note" ? NotebookPen : FileText;
            const body = (
              <>
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-amethyst/80" />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate text-sm font-medium group-hover/link:text-amethyst">{link.name}</span>
                    <span className="shrink-0 truncate text-xs text-muted-foreground">{local ? "this entry" : link.context}</span>
                  </span>
                  {link.snippet ? <span className="block truncate text-xs text-muted-foreground">{link.snippet}</span> : null}
                </span>
              </>
            );
            const style =
              "group/link flex w-full min-w-0 items-start gap-2.5 rounded-md px-2 py-1.5 text-left outline-none hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring/60";
            return (
              <li key={`${link.kind}:${link.id}`}>
                {local ? (
                  <button type="button" className={style} onClick={() => onOpenLocal(link.id)}>
                    {body}
                  </button>
                ) : (
                  <Link href={link.href} className={style}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
          {query.data.total > query.data.backlinks.length ? (
            <li className="px-2 text-xs text-muted-foreground">and {query.data.total - query.data.backlinks.length} more</li>
          ) : null}
        </ul>
      )}
    </section>
  );
}

/**
 * After a rename: if notes link to the old name, offer to point them at the new one.
 * Notes edited at the same moment are left alone and counted.
 */
export async function offerLinkUpdate(queryClient: QueryClient, self: LinkSelf, from: string, to: string) {
  invalidateLinks(queryClient);
  if (from.trim().toLocaleLowerCase("en") === to.trim().toLocaleLowerCase("en") || !linkableName(to)) return;
  let count = 0;
  try {
    const result = await apiFetch<{ updated: number }>("/api/links/rename", { method: "POST", json: { ...self, from, dryRun: true } });
    count = result.updated;
  } catch {
    return;
  }
  if (!count) return;
  toast(`${count === 1 ? "1 note links" : `${count} notes link`} to “${from}”`, {
    description: `Update ${count === 1 ? "it" : "them"} to “${to}” so the links keep working?`,
    duration: 12_000,
    action: {
      label: "Update links",
      onClick: () => {
        void apiFetch<{ updated: number; skipped: number }>("/api/links/rename", { method: "POST", json: { ...self, from } })
          .then(({ updated, skipped }) => {
            invalidateLinks(queryClient);
            // Closed notes reload their text when opened again; an open one offers the new version when it saves.
            queryClient.removeQueries({ queryKey: ["workspace-node"], type: "inactive" });
            if (skipped) toast.warning(`Updated ${updated} ${updated === 1 ? "note" : "notes"}`, { description: `${skipped} changed meanwhile and kept their text; update those links by hand.` });
            else toast.success(`Updated links in ${updated} ${updated === 1 ? "note" : "notes"}`);
          })
          .catch((error) => toast.error("Links not updated", { description: errorMessage(error) }));
      },
    },
  });
}

/** Under an entry's title: how many notes link to it, opening the list. Shows nothing until something does. */
export function EntryBacklinksButton({ entryId, className }: { entryId: string; className?: string }) {
  const self: LinkSelf = { kind: "entry", id: entryId };
  const query = useQuery({
    queryKey: backlinksKey(self),
    queryFn: () => apiFetch<{ backlinks: Backlink[]; total: number }>(`/api/links/backlinks?kind=entry&id=${entryId}`),
    staleTime: 30_000,
  });
  const total = query.data?.total ?? 0;
  if (!total) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground outline-none hover:text-amethyst focus-visible:ring-2 focus-visible:ring-ring/60",
            className,
          )}
        >
          <Link2 aria-hidden className="size-3.5" />
          Linked from {total} {total === 1 ? "note" : "notes"}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(24rem,calc(100vw-2rem))] p-3">
        <Backlinks self={self} />
      </PopoverContent>
    </Popover>
  );
}
