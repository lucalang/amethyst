"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CopyCheck, Loader2, TriangleAlert } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { entryPath } from "@/lib/collections";
import { cn } from "@/lib/utils";

type Match = { id: string; slug: string; title: string; collectionId: string; collectionName: string; exact: boolean };
type Check = { title: string; matches: Match[] } | { title: string; failed: true };

const DELAY_MS = 350;

/**
 * Entries already in the archive with the same or a similar title, checked as the title is typed.
 * It only informs: same-titled entries in this collection are confirmed again when the form is sent.
 */
export function DuplicateCheck({ id, title, collectionId }: { id: string; title: string; collectionId: string }) {
  const wanted = title.trim();
  const [check, setCheck] = useState<Check | null>(null);

  useEffect(() => {
    if (wanted.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ title: wanted, collection: collectionId });
      apiFetch<{ matches: Match[] }>(`/api/entries/duplicates?${params}`, { signal: controller.signal })
        .then(({ matches }) => setCheck({ title: wanted, matches }))
        .catch(() => {
          if (!controller.signal.aborted) setCheck({ title: wanted, failed: true });
        });
    }, DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [wanted, collectionId]);

  const current = wanted.length >= 2 && check?.title === wanted ? check : null;
  const checking = wanted.length >= 2 && !current;
  // While a new check runs, keep showing the last matches (dimmed) instead of flickering.
  const shown = current ?? (checking && check && "matches" in check ? check : null);
  const matches = shown && "matches" in shown ? shown.matches : [];
  const sameHere = !checking && matches.some((match) => match.exact && match.collectionId === collectionId);

  return (
    <div id={id} aria-live="polite" className="empty:hidden">
      {current && "failed" in current ? (
        <p className="text-xs text-muted-foreground">Couldn’t check for entries with this title. You can still create it.</p>
      ) : matches.length ? (
        <div
          aria-busy={checking}
          className={cn(
            "rounded-lg border px-3.5 py-3 transition-opacity duration-150",
            sameHere ? "border-warning/40 bg-warning/[0.07]" : "border-border bg-foreground/[0.025]",
            checking && "opacity-60",
          )}
        >
          <p className="flex items-center gap-2 text-sm font-medium">
            {checking ? (
              <Loader2 aria-hidden className="size-4 animate-spin text-muted-foreground" />
            ) : sameHere ? (
              <TriangleAlert aria-hidden className="size-4 text-warning" />
            ) : (
              <CopyCheck aria-hidden className="size-4 text-amethyst" />
            )}
            {sameHere ? "This collection already has this title" : "Already in your archive?"}
          </p>
          <ul className="mt-2 grid gap-1">
            {matches.map((match) => (
              <li key={match.id} className="flex min-w-0 items-baseline gap-2 text-sm">
                <Link
                  href={entryPath(match)}
                  className="min-w-0 truncate font-medium text-foreground underline-offset-4 outline-none hover:text-amethyst hover:underline focus-visible:underline focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {match.title}
                </Link>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {match.collectionId === collectionId ? "this collection" : match.collectionName || "another collection"} ·{" "}
                  {match.exact ? "same title" : "similar title"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
