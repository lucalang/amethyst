"use client";

import "./tour.css";
import Link from "next/link";
import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowRight,
  Backpack,
  Bird,
  Box,
  ChartColumn,
  Cherry,
  Clock3,
  CloudFog,
  Coins,
  Command,
  Crown,
  Disc3,
  Earth,
  Flag,
  Flame,
  FlaskConical,
  Gamepad2,
  Gem,
  Ghost,
  Grid2x2,
  Hash,
  Layers,
  LayoutDashboard,
  ListChecks,
  MoonStar,
  Palette,
  Rewind,
  Rocket,
  Route,
  Scissors,
  Sigma,
  Sprout,
  Swords,
  Ticket,
  Trophy,
  UserRound,
  UserSearch,
  Vault,
  Worm,
} from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import type { MotionLevel } from "@/lib/preferences";
import { type PieceId, type TourChapter, type TourId, type TourLink, TOURS } from "./chapters";
import { buildTimeline, copyStage, locate, sectionFrames, type Timeline } from "./timeline";
import type { TourScene } from "./tour-scene";

type SceneState = "loading" | "ready" | "fallback";

const REDUCED = "(prefers-reduced-motion: reduce)";

type Prepared = {
  chapters: TourChapter[];
  timeline: Timeline;
  frames: ReturnType<typeof sectionFrames>;
  last: number;
  /** Top-level beats: the rail and counter skip sub-beats such as the individual games. */
  main: TourChapter[];
  railIndex: number[];
};

function prepare(chapters: TourChapter[]): Prepared {
  const timeline = buildTimeline(chapters.map((chapter) => chapter.span ?? 2.3));
  const main = chapters.filter((chapter) => !chapter.part);
  return {
    chapters,
    timeline,
    frames: sectionFrames(timeline),
    last: chapters.length - 1,
    main,
    railIndex: chapters.map((chapter) => main.findIndex((entry) => entry.id === (chapter.part ?? chapter.id))),
  };
}

const PREPARED: Record<TourId, Prepared> = { main: prepare(TOURS.main), arcade: prepare(TOURS.arcade) };

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const pad = (n: number) => String(n).padStart(2, "0");

function GemArt() {
  return (
    <svg viewBox="0 0 200 220" className="tour-gem-art">
      <defs>
        <linearGradient id="tour-gem-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d9c6ff" />
          <stop offset="0.5" stopColor="#a57cff" />
          <stop offset="1" stopColor="#3b1785" />
        </linearGradient>
        <linearGradient id="tour-gem-b" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f472a8" />
          <stop offset="1" stopColor="#4a1c9c" />
        </linearGradient>
      </defs>
      <polygon points="62,40 138,40 182,86 100,206 18,86" fill="url(#tour-gem-a)" />
      <polygon points="62,40 100,86 18,86" fill="#ffffff" opacity="0.22" />
      <polygon points="138,40 182,86 100,86" fill="url(#tour-gem-b)" opacity="0.7" />
      <polygon points="62,40 138,40 100,86" fill="#ffffff" opacity="0.35" />
      <polygon points="18,86 100,86 100,206" fill="#2a0f5c" opacity="0.35" />
      <polygon points="100,86 182,86 100,206" fill="#12051f" opacity="0.45" />
      <polyline points="62,40 138,40 182,86 100,206 18,86 62,40" fill="none" stroke="#efe6ff" strokeOpacity="0.5" strokeWidth="1.2" />
    </svg>
  );
}

function CoverFanArt() {
  return (
    <div className="tour-fan-art">
      {["#a57cff,#2a0f5c", "#f472a8,#3d0a2a", "#4fd6ec,#071a33", "#ffb547,#2b1205", "#bd9bff,#1a1033"].map((pair, index) => (
        <span key={pair} style={{ "--i": index - 2, "--cover": `linear-gradient(170deg, ${pair})` } as CSSProperties} />
      ))}
    </div>
  );
}

/** The two tours, switchable from the top bar. */
const TOUR_SWITCH: { id: TourId; label: string; href: string }[] = [
  { id: "main", label: "Amethyst", href: "/tour" },
  { id: "arcade", label: "Arcade", href: "/tour/arcade" },
];

/** Drawn stand-ins: the gem while 3D loads (or without WebGL), the shelf only without WebGL. */
const STILL_ART: Partial<Record<PieceId, { art: ReactNode; fallbackOnly?: boolean }>> = {
  opening: { art: <GemArt /> },
  archive: { art: <CoverFanArt />, fallbackOnly: true },
  closing: { art: <GemArt />, fallbackOnly: true },
};

/** Without WebGL, the other chapters show their feature's icon in a glowing emblem. */
const EMBLEMS: Partial<Record<PieceId, ComponentType<{ "aria-hidden"?: boolean }>>> = {
  "power-tools": Command,
  "time-machine": Rewind,
  todo: ListChecks,
  "home-stats": ChartColumn,
  arcade: Gamepad2,
  tournaments: Swords,
  "spin-wheel": Disc3,
  slots: Coins,
  cases: Box,
  inventory: Backpack,
  season: Ticket,
  vault: Vault,
  lab: FlaskConical,
  profiles: UserRound,
  customization: Palette,
  achievements: Trophy,
  "version-history": Clock3,
  "admin-dashboard": LayoutDashboard,
  sanctum: Flame,
  "game-2048": Grid2x2,
  "game-flutter": Bird,
  "game-snake": Worm,
  "game-sudoku": Hash,
  "game-fruit-slice": Cherry,
  "game-stacker": Layers,
  "game-gem-chase": Ghost,
  "game-paper-trails": Scissors,
  "game-zip": Route,
  "game-patches": Grid2x2,
  "game-tango": MoonStar,
  "game-queens": Crown,
  "game-sumbreak": Sigma,
  "game-guess-the": Flag,
  "game-who-am-i": UserSearch,
  "game-descent": CloudFog,
  "game-ascent": Sprout,
  "game-front-wars": Earth,
  "game-space-blaster": Rocket,
};

export function Tour({ tour, signedIn, admin, motion }: { tour: TourId; signedIn: boolean; admin: boolean; motion: MotionLevel }) {
  const { chapters, timeline: TIMELINE, frames: FRAMES, last: LAST, main: MAIN_CHAPTERS, railIndex: RAIL_INDEX } = PREPARED[tour];
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false);
  const level: MotionLevel = reduced ? "off" : motion;
  const [scene, setScene] = useState<SceneState>("loading");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const sectionsRef = useRef<(HTMLElement | null)[]>([]);
  const sceneRef = useRef<TourScene | null>(null);
  const scrollRef = useRef(0);
  const levelRef = useRef(level);
  /** Stages chapter copy for a scroll position; the scene calls it with the position it is actually showing. */
  const copyRef = useRef<(scroll: number) => void>(() => {});
  const startLevel = useEffectEvent(() => level);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let engine: TourScene | null = null;
    let cancelled = false;
    const fail = () => {
      engine?.dispose();
      engine = null;
      sceneRef.current = null;
      if (!cancelled) {
        setScene("fallback");
        copyRef.current(scrollRef.current);
      }
    };
    import("./tour-scene").then(({ createTourScene }) => {
      if (cancelled) return;
      try {
        engine = createTourScene(host, chapters, TIMELINE, startLevel(), fail, (scroll) => copyRef.current(scroll));
      } catch {
        fail();
        return;
      }
      engine.setScroll(scrollRef.current);
      sceneRef.current = engine;
      setScene("ready");
    }, fail);
    return () => {
      cancelled = true;
      engine?.dispose();
      sceneRef.current = null;
    };
  }, [chapters, TIMELINE]);

  useEffect(() => {
    levelRef.current = level;
    if (sceneRef.current) sceneRef.current.setMotion(level);
    else copyRef.current(scrollRef.current);
  }, [level]);

  useEffect(() => {
    const sections = sectionsRef.current.filter((section): section is HTMLElement => Boolean(section));
    const root = rootRef.current;
    const main = mainRef.current;
    if (!sections.length || !root || !main) return;
    const staged = sections.map(() => "");
    let vh = 1;
    let top = 0;
    let frame = 0;

    copyRef.current = (scroll) => {
      const { x: at } = locate(TIMELINE, scroll);
      const x = levelRef.current === "off" ? Math.round(at) : at;
      sections.forEach((section, i) => {
        const { enter, leave } = copyStage(i, LAST, x);
        const key = `${enter.toFixed(3)}/${leave.toFixed(3)}`;
        if (key === staged[i]) return;
        staged[i] = key;
        section.style.setProperty("--enter", enter.toFixed(3));
        section.style.setProperty("--leave", leave.toFixed(3));
        section.toggleAttribute("data-live", enter * (1 - leave) > 0.5);
      });
      root.style.setProperty("--progress", clamp01(scroll / TIMELINE.end).toFixed(4));
      setActive(Math.min(LAST, Math.round(x)));
    };

    const position = () => (window.scrollY - top) / vh;
    const update = () => {
      frame = 0;
      scrollRef.current = position();
      if (sceneRef.current) sceneRef.current.setScroll(scrollRef.current);
      else copyRef.current(scrollRef.current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onResize = () => {
      vh = window.innerHeight || 1;
      top = main.getBoundingClientRect().top + window.scrollY;
      onScroll();
    };
    // Tabbing into a chapter that is not on screen brings it there.
    const onFocus = (event: FocusEvent) => {
      const index = sections.findIndex((section) => section.contains(event.target as Node));
      if (index < 0 || Math.round(locate(TIMELINE, position()).x) === index) return;
      window.scrollTo(0, top + TIMELINE.starts[index] * vh);
    };
    onResize();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    main.addEventListener("focusin", onFocus);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      main.removeEventListener("focusin", onFocus);
    };
  }, [TIMELINE, LAST]);

  const cta = useMemo(() => (signedIn ? { href: "/", label: "Open Amethyst" } : { href: "/login", label: "Sign in" }), [signedIn]);
  const railActive = RAIL_INDEX[active] ?? 0;

  return (
    <div ref={rootRef} className="tour" data-scene={scene} data-motion={level}>
      <div aria-hidden className="tour-stage">
        <div className="tour-backdrop" />
        <div ref={hostRef} className="tour-canvas" />
        <div className="tour-scrim" />
      </div>

      <header className="tour-bar">
        <Link href="/" aria-label="Amethyst home" className="tour-brand">
          <BrandMark />
        </Link>
        <div className="tour-bar-end">
          <nav aria-label="Tours" className="tour-switch">
            {TOUR_SWITCH.map((option) => (
              <Link key={option.id} href={option.href} aria-current={option.id === tour ? "page" : undefined} className="tour-switch-option">
                {option.label}
              </Link>
            ))}
          </nav>
          <span aria-hidden className="tour-count">
            {pad(railActive + 1)} / {pad(MAIN_CHAPTERS.length)}
          </span>
          <Link href={cta.href} className="tour-link" data-quiet="">
            {cta.label}
          </Link>
        </div>
        <span aria-hidden className="tour-progress" />
      </header>

      <nav className="tour-rail" aria-label="Tour chapters">
        <ol>
          {MAIN_CHAPTERS.map((chapter, index) => (
            <li key={chapter.id}>
              <a href={`#${chapter.id}`} aria-current={railActive === index ? "location" : undefined}>
                <span className="tour-rail-index">{pad(index)}</span>
                <span className="tour-rail-label">{chapter.label}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <main ref={mainRef} style={{ height: `${Math.round((TIMELINE.end + 1) * 100)}svh` }}>
        {/* Memoised: the active chapter changes mid-flight, and re-rendering all chapters then cost a frame. */}
        {useMemo(() => chapters.map((chapter, index) => {
          const Heading = index === 0 ? "h1" : "h2";
          const still = STILL_ART[chapter.piece];
          const Emblem = EMBLEMS[chapter.piece];
          const next = chapters[index + 1];
          const visible = (candidate?: TourLink) => (candidate?.adminOnly && !admin ? undefined : candidate);
          const link = visible(chapter.link) ?? (chapter.piece === "closing" ? cta : undefined);
          const also = visible(chapter.also);
          return (
            <section
              key={chapter.id}
              id={chapter.id}
              ref={(element) => {
                sectionsRef.current[index] = element;
              }}
              aria-labelledby={`${chapter.id}-title`}
              className="tour-chapter"
              data-chapter={chapter.id}
              style={
                {
                  top: `${(FRAMES[index].top * 100).toFixed(2)}svh`,
                  height: `${(FRAMES[index].height * 100).toFixed(2)}svh`,
                  scrollMarginTop: `${(-FRAMES[index].anchor * 100).toFixed(2)}svh`,
                  "--enter": index ? 0 : 1,
                } as CSSProperties
              }
            >
              <div className="tour-pin">
                {still ? (
                  <div aria-hidden className="tour-still" data-fallback-only={still.fallbackOnly ? "" : undefined}>
                    {still.art}
                  </div>
                ) : Emblem ? (
                  <div aria-hidden className="tour-still tour-emblem" data-fallback-only="">
                    <Emblem aria-hidden />
                  </div>
                ) : null}
                <div className="tour-copy">
                  <p className="tour-eyebrow">
                    {index === 0 ? <Gem aria-hidden /> : null}
                    {chapter.eyebrow}
                  </p>
                  <Heading id={`${chapter.id}-title`} className="tour-title">
                    <span className="tour-line">
                      <span>{chapter.title}</span>
                    </span>{" "}
                    {chapter.accent ? (
                      <span className="tour-line">
                        <span className="tour-accent">{chapter.accent}</span>
                      </span>
                    ) : null}
                  </Heading>
                  <p className="tour-body">{chapter.body}</p>
                  {chapter.tags.length ? (
                    <ul className="tour-tags" aria-label="Includes">
                      {chapter.tags.map((tag) => (
                        <li key={tag}>{tag}</li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="tour-actions">
                    {link ? (
                      <Link href={link.href} className="tour-link">
                        {link.label}
                        <ArrowRight aria-hidden />
                      </Link>
                    ) : null}
                    {also ? (
                      <Link href={also.href} className="tour-link" data-quiet="">
                        {also.label}
                      </Link>
                    ) : null}
                    {index === 0 && next ? (
                      <a href={`#${next.id}`} className="tour-cue">
                        Scroll to begin
                        <ArrowDown aria-hidden />
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>
            </section>
          );
        }), [chapters, FRAMES, admin, cta])}
      </main>
    </div>
  );
}
