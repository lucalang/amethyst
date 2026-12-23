"use client";

import Link from "next/link";
import { Pin } from "lucide-react";
import type { CardStyle } from "@/lib/card-styles";
import type { ArtworkFrameId } from "@/lib/frames";
import type { PinStyle } from "@/lib/preferences";
import type { entryProgress } from "@/lib/progress/library";
import { cn } from "@/lib/utils";
import { ArtworkFrame } from "./artwork-frame";
import { MediaImage } from "./media-image";
import { PinButton, PosterMenu, ViewArtworkButton } from "./pin-button";
import { QuickProgressButton } from "./quick-progress";
import { ProgressMeter } from "./progress-meter";
import type { CardDisplay } from "./poster-card";
import "./card-styles.css";

type EntryProgress = ReturnType<typeof entryProgress>;

export type StyledCardProps = {
  style: Exclude<CardStyle, "classic">;
  entry: { id: string; title: string; coverUrl: string | null; coverShape: "square" | "portrait" };
  href: string;
  label: string;
  frame: ArtworkFrameId;
  progress: EntryProgress;
  completed: boolean;
  pinned: boolean;
  pinStyle: PinStyle;
  display: CardDisplay;
  labels: string[];
  priority?: boolean;
  sizes?: string;
};

/**
 * The non-classic library card styles. Every style keeps the same details toggles (title,
 * labels, progress), pin style and actions as the classic card; only the arrangement differs.
 */
export function StyledPosterCard(props: StyledCardProps) {
  const { style, entry, href, label, pinned, pinStyle } = props;
  const clean = pinStyle === "clean";
  // Shelf covers are too small for buttons on the artwork, so shelf cards always use the menu.
  const menu = clean || style === "shelf";
  return (
    <div className={cn("poster-card group block rounded-lg", `card-style-${style}`)} data-card-style={style}>
      <div className="scroll-fade">
        <div className="relative">
          <Link href={href} className="poster-link block rounded-lg" aria-label={label}>
            {style === "cinema" ? <Cinema {...props} /> : style === "shelf" ? <Shelf {...props} /> : <Snapshot {...props} />}
          </Link>
          {menu ? (
            <PosterMenu
              entryId={entry.id}
              title={entry.title}
              href={href}
              pinned={pinned}
              coverUrl={entry.coverUrl}
              className={cn("absolute z-[3]", style === "shelf" ? "top-1.5 right-1.5" : "top-2 right-2 bg-black/60 text-white/85 backdrop-blur-sm hover:bg-black/75 hover:text-white")}
            />
          ) : (
            <>
              <PinButton entryId={entry.id} title={entry.title} pinned={pinned} />
              <ViewArtworkButton entryId={entry.id} title={entry.title} coverUrl={entry.coverUrl} />
              <QuickProgressButton entryId={entry.id} title={entry.title} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Cover({ entry, frame, priority, sizes, tight, className, children }: StyledCardProps & { tight?: boolean; className?: string; children?: React.ReactNode }) {
  return (
    <ArtworkFrame frame={frame} fit={tight ? "tile" : "cover"} className="poster-art-frame">
      <div
        className={cn(
          "poster-frame relative overflow-hidden bg-surface",
          entry.coverShape === "square" ? "aspect-square" : "aspect-[2/3]",
          frame === "none" && "border border-border",
          className,
        )}
      >
        <MediaImage src={entry.coverUrl} alt="" priority={priority} sizes={sizes} fallbackLabel={entry.title} className="poster-artwork" />
        {children}
      </div>
    </ArtworkFrame>
  );
}

const progressText = (progress: EntryProgress) => (progress.total ? `${progress.done}/${progress.total} ${progress.label}` : `No ${progress.label} yet`);

/** Cinema: a full-bleed poster with the details printed inside the artwork over a deep scrim. */
function Cinema(props: StyledCardProps) {
  const { entry, progress, completed, display, labels, pinned, pinStyle } = props;
  const showLabels = display.labels && labels.length > 0;
  const hasText = display.title || showLabels || display.progress;
  const percent = progress.total ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;
  return (
    <Cover {...props} className="rounded-lg">
      {hasText ? <span aria-hidden className="cinema-scrim absolute inset-x-0 bottom-0 h-3/5" /> : null}
      {completed && display.progress ? (
        <span className="absolute top-2 right-2 rounded-sm bg-amethyst px-1.5 py-0.5 text-[10px] font-bold tracking-[0.12em] text-amethyst-foreground uppercase [.poster-card:has(.poster-menu)_&]:right-11 pointer-coarse:[.poster-card:has(.quick-progress-button)_&]:top-13">
          Done
        </span>
      ) : null}
      {hasText ? (
        <span className="absolute inset-x-0 bottom-0 z-[1] block px-2.5 pb-2.5 text-white">
          {showLabels ? (
            <span className="block truncate text-[10px] font-semibold tracking-[0.14em] text-white/70 uppercase" title={labels.join(" · ")}>
              {labels.join(" · ")}
            </span>
          ) : null}
          {display.title ? (
            <span className="poster-title cinema-title mt-0.5 line-clamp-2 text-[0.95rem] leading-tight font-bold break-words">
              {pinned && pinStyle === "clean" ? <Pin aria-hidden className="mr-1 mb-0.5 inline size-3 fill-current text-amethyst" /> : null}
              {entry.title}
            </span>
          ) : null}
          {display.progress ? (
            <span className="mt-1.5 flex items-center gap-2 text-[10px] font-medium text-white/75 tabular-nums">
              <span aria-hidden className="cinema-rail relative h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-white/20">
                <span className="absolute inset-y-0 left-0 rounded-full bg-amethyst" style={{ width: `${percent}%` }} />
              </span>
              <span className="shrink-0">{progress.total ? `${progress.done}/${progress.total}` : "—"}</span>
            </span>
          ) : null}
        </span>
      ) : null}
    </Cover>
  );
}

/** Shelf: a wide row with a small cover beside the title, labels and a labelled progress bar. */
function Shelf(props: StyledCardProps) {
  const { entry, progress, completed, display, labels, pinned } = props;
  const showLabels = display.labels && labels.length > 0;
  return (
    <div className="shelf-panel flex min-w-0 items-stretch gap-3 rounded-xl border border-border bg-surface/55 p-2 pr-10">
      <div className="shelf-cover shrink-0">
        <Cover {...props} tight className="rounded-md" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center py-1">
        {display.title ? (
          <span className="poster-title line-clamp-2 text-sm leading-snug font-semibold break-words">
            {pinned ? <Pin aria-hidden className="mr-1 mb-0.5 inline size-3 fill-current text-amethyst" /> : null}
            {entry.title}
          </span>
        ) : pinned ? (
          <Pin aria-hidden className="size-3 fill-current text-amethyst" />
        ) : null}
        {showLabels ? (
          <span className="mt-1 flex min-w-0 flex-wrap gap-1" title={labels.join(" · ")}>
            {labels.slice(0, 3).map((name) => (
              <span key={name} className="max-w-full truncate rounded-full bg-amethyst/[0.12] px-2 py-0.5 text-[10px] font-medium text-amethyst ring-1 ring-amethyst/25">
                {name}
              </span>
            ))}
            {labels.length > 3 ? <span className="text-[10px] text-muted-foreground">+{labels.length - 3}</span> : null}
          </span>
        ) : null}
        {display.progress ? (
          <div className="mt-2">
            {progress.total ? (
              <ProgressMeter done={progress.done} total={progress.total} label={progress.label} className="[&_p]:text-[11px]" />
            ) : (
              <span className="block truncate text-[11px] text-muted-foreground">{progressText(progress)}</span>
            )}
            {completed ? <span className="mt-1 inline-block rounded-sm bg-amethyst/15 px-1.5 text-[10px] font-semibold text-amethyst">Done</span> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Snapshot: an instant photo with a matte border and a handwritten caption on the bottom strip. */
function Snapshot(props: StyledCardProps) {
  const { entry, progress, completed, display, labels, pinned, pinStyle } = props;
  const showLabels = display.labels && labels.length > 0;
  return (
    <div className="snapshot-matte">
      <Cover {...props} className="rounded-[2px]">
        {completed && display.progress ? <span className="snapshot-stamp absolute right-2 bottom-2">Done</span> : null}
      </Cover>
      <div className="snapshot-caption px-1 pt-2 pb-1">
        {display.title ? (
          <span className="poster-title snapshot-title line-clamp-2 text-[1.05rem] leading-tight break-words">
            {pinned && pinStyle === "clean" ? <Pin aria-hidden className="mr-1 mb-0.5 inline size-3 fill-current" /> : null}
            {entry.title}
          </span>
        ) : null}
        {showLabels ? (
          <span className="snapshot-meta mt-0.5 block truncate text-[10px] font-semibold tracking-[0.12em] uppercase" title={labels.join(" · ")}>
            {labels.join(" · ")}
          </span>
        ) : null}
        {display.progress ? (
          <span className="snapshot-meta mt-1 flex items-center gap-1.5 text-[11px] tabular-nums">
            {progress.total ? (
              <span aria-hidden className="flex gap-[3px]">
                {Array.from({ length: 5 }, (_, index) => (
                  <span key={index} className="snapshot-dot" data-on={progress.done > 0 && progress.done / (progress.total ?? 1) > index / 5} />
                ))}
              </span>
            ) : null}
            <span className="truncate">{progressText(progress)}</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
