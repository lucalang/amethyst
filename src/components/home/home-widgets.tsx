"use client";

import { useState, useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Dices, Quote, Shuffle } from "lucide-react";
import { useSettings } from "@/components/layout/settings-context";
import { MediaImage } from "@/components/media/media-image";
import { Button } from "@/components/ui/button";
import { accentStyle } from "@/lib/collection-identity";
import type { HomeRelease, HomeWidgetEntry } from "@/lib/data/home";
import type { HomeQuote, HomeWidget } from "@/lib/home-widgets";
import { dateInZone } from "@/lib/tasks/model";
import { cn } from "@/lib/utils";
import "./home-widgets.css";

const noop = () => () => {};

/** Today in the account's time zone; the server's value is used until the browser takes over. */
function useToday(serverToday: string) {
  const { timeZone } = useSettings();
  return useSyncExternalStore(noop, () => dateInZone(new Date(), timeZone), () => serverToday);
}

const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000;

function relativeDay(date: string, today: string) {
  const days = Math.round(dayNumber(date) - dayNumber(today));
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${days} days`;
  if (days < 60) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30.4)} months`;
}

const formatDay = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en", { ...options, timeZone: "UTC" });

/**
 * Home's Widgets section: small cards in the saved order. Each one hides itself when it has
 * nothing to show; `hasContent` on the server decides whether the section appears at all.
 */
export function HomeWidgets({
  widgets,
  picks,
  releases,
  quote,
  today: serverToday,
}: {
  widgets: HomeWidget[];
  picks: HomeWidgetEntry[];
  releases: HomeRelease[];
  quote: HomeQuote;
  today: string;
}) {
  const today = useToday(serverToday);
  const upcoming = releases.filter((release) => release.releaseDate >= today);
  const cards = widgets.flatMap((widget) => {
    if (widget.hidden) return [];
    if (widget.id === "randomEntry" && picks.length) return [<RandomPick key="randomEntry" picks={picks} />];
    if (widget.id === "releases" && upcoming.length) return [<Releases key="releases" releases={upcoming.slice(0, 5)} today={today} />];
    if (widget.id === "quote" && quote.text) return [<QuoteCard key="quote" quote={quote} />];
    return [];
  });
  if (!cards.length) return <p className="rounded-lg border border-dashed border-white/[0.1] px-4 py-3.5 text-sm text-muted-foreground">Nothing for your widgets right now.</p>;
  return <div className={cn("grid gap-4", cards.length > 1 && "md:grid-cols-2", cards.length > 2 && "xl:grid-cols-3")}>{cards}</div>;
}

function WidgetCard({ kicker, icon: Icon, action, className, style, children }: { kicker: string; icon: typeof Dices; action?: React.ReactNode; className?: string; style?: CSSProperties; children: React.ReactNode }) {
  return (
    <section aria-label={kicker} style={style} className={cn("ui-card home-widget relative isolate flex min-w-0 flex-col overflow-hidden p-4", className)}>
      <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          <Icon aria-hidden className="size-3.5 text-(--tone,var(--amethyst))" />
          {kicker}
        </p>
        {action}
      </div>
      {children}
    </section>
  );
}

function RandomPick({ picks }: { picks: HomeWidgetEntry[] }) {
  const [index, setIndex] = useState(0);
  const pick = picks[index % picks.length];
  const accent = accentStyle(pick.accentColor);
  return (
    <WidgetCard
      kicker="Random pick"
      icon={Dices}
      style={accent ? ({ ...accent, "--tone": "var(--ca)" } as CSSProperties) : undefined}
      action={
        picks.length > 1 ? (
          <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 px-2.5 text-xs" onClick={() => setIndex((value) => value + 1)} aria-label="Shuffle: show another random entry">
            <Shuffle aria-hidden className="size-3.5" /> Shuffle
          </Button>
        ) : null
      }
    >
      <Link key={pick.id} href={pick.href} className="widget-swap group/pick flex min-w-0 flex-1 items-center gap-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className={cn("relative shrink-0 overflow-hidden rounded-md border border-white/10 bg-surface shadow-[0_14px_30px_-16px_var(--tone,rgb(var(--accent-rgb)))]", pick.coverShape === "square" ? "size-24" : "h-28 w-[4.75rem]")}>
          <MediaImage src={pick.coverUrl} alt="" sizes="96px" fallbackLabel={pick.title} className="transition-[scale] duration-500 group-hover/pick:scale-105 motion-reduce:transition-none" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold tracking-[0.12em] text-(--tone,var(--amethyst))">{pick.collectionName}</span>
          <span className="mt-1 line-clamp-2 text-lg leading-snug font-semibold break-words transition-colors group-hover/pick:text-(--tone,var(--amethyst))">{pick.title}</span>
          <span className="mt-2 inline-flex items-center gap-1 text-sm text-foreground/75">
            Open <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover/pick:translate-x-0.5 motion-reduce:transition-none" />
          </span>
        </span>
      </Link>
      <p aria-live="polite" className="sr-only">{index > 0 ? `Showing ${pick.title}` : ""}</p>
    </WidgetCard>
  );
}

function Releases({ releases, today }: { releases: HomeRelease[]; today: string }) {
  return (
    <WidgetCard kicker="Upcoming releases" icon={CalendarDays}>
      <ol className="-mx-1.5 space-y-0.5">
        {releases.map((release) => {
          const accent = accentStyle(release.accentColor);
          return (
            <li key={release.id}>
              <Link href={release.href} style={accent} className="group/release flex min-w-0 items-center gap-3 rounded-lg px-1.5 py-1.5 outline-none hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring">
                <span aria-hidden className={cn("grid w-11 shrink-0 overflow-hidden rounded-md border text-center leading-none", accent ? "border-[var(--ca-line)]" : "border-amethyst/30")}>
                  <span className={cn("py-0.5 text-[9px] font-bold tracking-[0.12em] uppercase", accent ? "bg-[var(--ca-soft)] text-[var(--ca)]" : "bg-amethyst/15 text-amethyst")}>{formatDay(release.releaseDate, { month: "short" })}</span>
                  <span className="py-1 text-base font-semibold tabular-nums">{formatDay(release.releaseDate, { day: "numeric" })}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium transition-colors group-hover/release:text-amethyst">{release.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    <time dateTime={release.releaseDate}>{relativeDay(release.releaseDate, today)}</time>
                    {release.collectionName ? ` · ${release.collectionName}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </WidgetCard>
  );
}

function QuoteCard({ quote }: { quote: HomeQuote }) {
  return (
    <WidgetCard kicker="Quote" icon={Quote} className="home-widget-quote">
      <figure className="flex flex-1 flex-col justify-center">
        <blockquote className="font-[family-name:var(--font-literata),ui-serif,Georgia,serif] text-lg leading-relaxed text-pretty break-words whitespace-pre-line text-foreground/90 italic">
          <span aria-hidden className="mr-1 text-2xl leading-none text-amethyst/80">“</span>
          {quote.text}
          <span aria-hidden className="ml-0.5 text-2xl leading-none text-amethyst/80">”</span>
        </blockquote>
        {quote.author ? <figcaption className="mt-3 text-sm text-muted-foreground">— {quote.author}</figcaption> : null}
      </figure>
    </WidgetCard>
  );
}
