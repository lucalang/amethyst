"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowDownWideNarrow, ArrowUpNarrowWide, Clock, History, Megaphone, Play } from "lucide-react";
import type { LiveDemoRuntimeState } from "@/lib/version-demo-runtime";
import { CatalogEmpty, CatalogSearch, FilterChip } from "@/components/catalog/catalog-search";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { useSettings } from "@/components/layout/settings-context";
import { useMotionLevel } from "@/components/showcase/motion";
import { Button } from "@/components/ui/button";
import { formatChangeDate } from "@/lib/changelog";
import { VERSION_HISTORY_CATALOG, getCatalogSummary, type DemoAvailabilityState } from "@/lib/version-history";
import type { ChronoCommit } from "./chrono-timing";
import { DateRail, dayId } from "./date-rail";
import { VersionEntry, chronoOf, entryId } from "./version-entry";
import { VersionHistoryStage } from "./version-history-stage";
import { DEFAULT_VIEW, OPENS_FILTERS, OPENS_LABELS, STATE_LABELS, groupByDay, opensMatches, readView, searchVersions, viewSearch, type VersionView } from "./version-view";
import "./version-list.css";

/** Oldest first: the order of the chronometer's index ring. */
const CHRONO_COMMITS: ChronoCommit[] = [...VERSION_HISTORY_CATALOG].reverse().map(chronoOf);

const STATE_TONES: Readonly<Record<DemoAvailabilityState, string>> = {
  available: "#10b981",
  not_prepared: "var(--muted-foreground)",
  unavailable: "var(--warning)",
};
const toneOf = (tone: string) => ({ "--tone": tone }) as CSSProperties;

/** Where the visitor was when they launched a demo. Demos link back to the plain page, so the link alone can't say. */
const RETURN_KEY = "amethyst:version-history-return";

export function VersionHistoryBrowser({ initialDemos }: { initialDemos: Record<string, LiveDemoRuntimeState> }) {
  const { specialPages } = useSettings();
  const motion = useMotionLevel();
  const params = useSearchParams();
  const summary = useMemo(() => getCatalogSummary(), []);
  const [demos, setDemos] = useState<Record<string, LiveDemoRuntimeState>>(initialDemos);
  const [view, setView] = useState<VersionView>(() => readView(params));
  // Short SHAs of the open versions; the latest one is the one in the link.
  const [open, setOpen] = useState<readonly string[]>(() => {
    const sha = params.get("v");
    return sha ? [sha] : [];
  });

  const section = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const activeDay = useRef<string | undefined>(undefined);
  /** Element to put at the top of the list once the next render is on the page. */
  const pendingJump = useRef<string | null>(null);
  const leavingFor = useRef<string | null>(null);

  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/version-history", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { demos?: Record<string, LiveDemoRuntimeState> };
        if (data.demos) setDemos(data.demos);
      } catch {
        // Keep existing state on transient error
      }
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  // The pinned bar wraps differently per width; jumps and the date rail sit below its real height.
  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    const observer = new ResizeObserver(() => section.current?.style.setProperty("--vl-bar-h", `${element.offsetHeight}px`));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The link always describes what is on screen.
  const search = viewSearch(view, open.at(-1));
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (window.location.search !== search) window.history.replaceState(window.history.state, "", `${window.location.pathname}${search}${window.location.hash}`);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Arriving from a demo or with a version in the link: show that version right away.
  const arrive = useEffectEvent(() => {
    let saved: URLSearchParams | null = null;
    try {
      saved = new URLSearchParams(sessionStorage.getItem(RETURN_KEY) ?? "");
      sessionStorage.removeItem(RETURN_KEY);
    } catch {
      // Storage can be blocked; the link still works.
    }
    const returning = saved?.get("v");
    if (saved && returning) {
      pendingJump.current = entryId(returning);
      setView(readView(saved));
      setOpen([returning]);
      return;
    }
    const linked = open.at(-1);
    if (linked) document.getElementById(entryId(linked))?.scrollIntoView({ block: "start", behavior: "instant" });
  });
  const leave = useEffectEvent(() => {
    if (!leavingFor.current) return;
    try {
      sessionStorage.setItem(RETURN_KEY, viewSearch(view, leavingFor.current));
    } catch {
      // Storage can be blocked; the visitor then lands at the top.
    }
  });
  useEffect(() => {
    const frame = requestAnimationFrame(arrive);
    const onHide = () => leave();
    // Back through the browser's page cache: everything is still in place.
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      leavingFor.current = null;
      try {
        sessionStorage.removeItem(RETURN_KEY);
      } catch {
        // Nothing was stored.
      }
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  useLayoutEffect(() => {
    if (!pendingJump.current) return;
    document.getElementById(pendingJump.current)?.scrollIntoView({ block: "start", behavior: "instant" });
    pendingJump.current = null;
  }, [view]);

  const jump = useCallback(
    (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: motion === "off" ? "instant" : "smooth" }),
    [motion],
  );
  const toggle = useCallback((sha: string) => setOpen((current) => (current.includes(sha) ? current.filter((item) => item !== sha) : [...current, sha])), []);
  const onLeave = useCallback((sha: string) => {
    leavingFor.current = sha;
  }, []);

  /** Changes what is listed. Deep in the list, the new results start at the top; switching the range keeps the day. */
  function change(next: Partial<VersionView>) {
    const top = list.current;
    if (top && top.getBoundingClientRect().top < parseFloat(getComputedStyle(top).scrollMarginTop)) {
      pendingJump.current = next.show && activeDay.current ? dayId(activeDay.current) : top.id;
      // The day may not exist in the new range; start from the top of the list then.
      top.scrollIntoView({ block: "start", behavior: "instant" });
    }
    setView((current) => ({ ...current, ...next }));
  }

  const found = useMemo(() => searchVersions(VERSION_HISTORY_CATALOG, view.query), [view.query]);
  const inRange = useMemo(() => (view.show === "all" ? found : found.filter((commit) => commit.milestone)), [found, view.show]);
  const shown = useMemo(() => inRange.filter((commit) => opensMatches(commit, view.opens)), [inRange, view.opens]);
  const days = useMemo(() => groupByDay(shown, view.oldestFirst), [shown, view.oldestFirst]);
  const beyondMilestones = view.show === "milestones" ? found.filter((commit) => !commit.milestone && opensMatches(commit, view.opens)).length : 0;
  const filtered = Boolean(view.query.trim()) || view.opens !== "all";

  const gauges = [
    { label: "Cataloged commits", value: summary.total, tone: "brass", color: "var(--amethyst)", icon: History },
    { label: STATE_LABELS.available, value: summary.available, tone: "ok", color: STATE_TONES.available, icon: Play },
    { label: STATE_LABELS.not_prepared, value: summary.notPrepared, tone: "off", color: STATE_TONES.not_prepared, icon: Clock },
    { label: STATE_LABELS.unavailable, value: summary.unavailable, tone: "warn", color: STATE_TONES.unavailable, icon: AlertTriangle },
  ];

  const whatsNew = (
    <Button asChild variant="outline" size="sm">
      <Link href="/whats-new">
        <Megaphone aria-hidden className="size-3.5 text-amethyst" />
        What’s new
      </Link>
    </Button>
  );

  const hero = (
    <>
      <p className="vh-kicker">Chronometric archive</p>
      <h1 className="vh-title">Version history</h1>
      <p className="vh-lede">
        {"Every retained commit in Amethyst's repository, with interactive demos that focus on what each version changed: a game, a feature or the whole app."}
      </p>
      <div className="vh-hero-actions flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" className="vl-launch" onClick={() => jump("versions")}>
          <ArrowDown aria-hidden className="size-3.5" />
          Browse versions
        </Button>
        {whatsNew}
      </div>
      <section aria-label="Version history overview">
        <dl className="vh-gauges">
          {gauges.map((gauge) => (
            <div
              key={gauge.label}
              className="vh-gauge"
              data-tone={gauge.tone}
              style={{ "--vh-level": summary.total ? gauge.value / summary.total : 0 } as CSSProperties}
            >
              <span aria-hidden className="vh-dial">
                <span className="vh-needle" />
              </span>
              <dt>{gauge.label}</dt>
              <dd>{gauge.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );

  const showAll = (
    <Button type="button" variant="outline" size="sm" onClick={() => change({ show: "all" })}>
      {filtered ? `Show ${beyondMilestones} more from all versions` : `Show all ${summary.total} versions`}
    </Button>
  );

  const content = (
    <section ref={section} id="versions" aria-labelledby="versions-heading" className="vl">
      <div className="vh-section-head">
        <h2 id="versions-heading" className={specialPages ? "vh-section-title" : "text-lg font-bold tracking-tight"}>
          Every version
        </h2>
        {specialPages ? <span aria-hidden className="vh-section-rule" /> : null}
      </div>

      <div ref={bar} className="vl-bar">
        <CatalogSearch
          value={view.query}
          onChange={(query) => change({ query })}
          label="Search versions"
          placeholder="Search a game, feature, date or SHA…"
          className="vl-search"
        />
        <p role="status" className="vl-count">
          {shown.length} {shown.length === 1 ? "version" : "versions"}
        </p>
        <Button type="button" variant="outline" size="sm" className="vl-order" onClick={() => change({ oldestFirst: !view.oldestFirst })} aria-label={`Sorted ${view.oldestFirst ? "oldest" : "newest"} first. Turn around`}>
          {view.oldestFirst ? <ArrowUpNarrowWide aria-hidden /> : <ArrowDownWideNarrow aria-hidden />}
          <span className="vl-order-text">{view.oldestFirst ? "Oldest first" : "Newest first"}</span>
        </Button>
        <div className="vl-filters">
          <div role="group" aria-label="Which versions" className="vl-range">
            {(["milestones", "all"] as const).map((show) => (
              <button key={show} type="button" aria-pressed={view.show === show} onClick={() => change({ show })}>
                {show === "all" ? "All versions" : "Milestones"}
                <span>{show === "all" ? summary.total : summary.milestones}</span>
              </button>
            ))}
          </div>
          <div role="group" aria-label="What the demo opens" className="vl-opens">
            {OPENS_FILTERS.map((opens) => (
              <FilterChip key={opens} pressed={view.opens === opens} onClick={() => change({ opens })} count={inRange.filter((commit) => opensMatches(commit, opens)).length}>
                {OPENS_LABELS[opens]}
              </FilterChip>
            ))}
          </div>
        </div>
      </div>

      <div className="vl-layout">
        {days.length ? <DateRail days={days} activeRef={activeDay} onJump={jump} /> : null}
        <div ref={list} id="version-list" className="vl-days">
          {days.length ? (
            days.map((day) => (
              <section key={day.date} id={dayId(day.date)} aria-labelledby={`${dayId(day.date)}-heading`} className={specialPages ? "vl-day vh-plate" : "vl-day ui-panel"}>
                <h3 id={`${dayId(day.date)}-heading`} className="vl-day-head">
                  <time dateTime={day.date}>{formatChangeDate(day.date)}</time>
                  <span>
                    {day.commits.length} {day.commits.length === 1 ? "version" : "versions"}
                  </span>
                </h3>
                <ol className="vl-entries">
                  {day.commits.map((commit) => (
                    <VersionEntry key={commit.sha} commit={commit} runtime={demos[commit.sha]} open={open.includes(commit.shortSha)} onToggle={toggle} onLeave={onLeave} />
                  ))}
                </ol>
              </section>
            ))
          ) : (
            <CatalogEmpty query={view.query} onReset={() => change({ ...DEFAULT_VIEW, show: view.show })}>
              {beyondMilestones ? <div className="mt-3.5">{showAll}</div> : null}
            </CatalogEmpty>
          )}
          {days.length && beyondMilestones ? <div className="vl-more">{showAll}</div> : null}
        </div>
      </div>
    </section>
  );

  if (specialPages) {
    return (
      <VersionHistoryStage commits={CHRONO_COMMITS} hero={hero}>
        {content}
      </VersionHistoryStage>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Version history"
        description="Every retained commit in Amethyst's repository, with interactive fresh-account demos for prepared milestones."
        actions={whatsNew}
        icon={History}
      />
      <section aria-label="Version history overview" className="mb-8">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {gauges.map((gauge, index) => (
            <div key={gauge.label} className="ui-panel enter grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 px-3.5 py-3" style={{ ...toneOf(gauge.color), "--enter-index": index + 1 } as CSSProperties}>
              <span aria-hidden className="ui-icon row-span-2">
                <gauge.icon className="size-4" />
              </span>
              <dt className="col-start-2 row-start-2 truncate text-xs text-muted-foreground">{gauge.label}</dt>
              <dd className="col-start-2 row-start-1 text-xl leading-tight font-bold tabular-nums">{gauge.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      {content}
    </PageContainer>
  );
}

export function VersionHistoryLinkButton() {
  return (
    <Button asChild variant="outline" size="sm">
      <Link href="/version-history">
        <History aria-hidden className="size-3.5 text-amethyst" />
        Version history
      </Link>
    </Button>
  );
}
