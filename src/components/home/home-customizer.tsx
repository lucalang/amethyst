"use client";

import { createContext, Fragment, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  Eye,
  EyeOff,
  GripVertical,
  History,
  ImageIcon,
  LayoutGrid,
  LibraryBig,
  Loader2,
  NotebookPen,
  Pin,
  Search,
  Sparkles,
  SlidersHorizontal,
  Sun,
  X,
  type LucideIcon,
} from "lucide-react";
import { useSaveSettings } from "@/app/(vault)/settings/setting-controls";
import { ChangedBadge, ResetIconButton } from "@/app/(vault)/settings/reset-button";
import type { FanCollection } from "@/components/home/fan-editor";
import { AmbientScene } from "@/components/home/ambient-scene";
import { AMBIENT_SCENE_IDS, AMBIENT_SCENES, type AmbientScene as AmbientSceneId } from "@/lib/ambient-scenes";
import { DEFAULT_HOME_WIDGETS, HOME_WIDGETS, MAX_QUOTE_AUTHOR_LENGTH, MAX_QUOTE_LENGTH, type HomeQuote, type HomeWidget } from "@/lib/home-widgets";

// Only shown inside the Customize dialog, so it loads on demand instead of with Home.
const FanEditor = dynamic(() => import("@/components/home/fan-editor").then((module) => module.FanEditor), {
  ssr: false,
  loading: () => <div aria-hidden className="h-40 animate-pulse rounded-lg bg-foreground/[0.04] motion-reduce:animate-none" />,
});
const WallEditor = dynamic(() => import("@/components/home/wall-editor").then((module) => module.WallEditor), {
  ssr: false,
  loading: () => <div aria-hidden className="h-24 animate-pulse rounded-lg bg-foreground/[0.04] motion-reduce:animate-none" />,
});
import { ImageUrlField } from "@/components/media/image-url-field";
import { MediaImage } from "@/components/media/media-image";
import { Button } from "@/components/ui/button";
import { DropSlot, sortRowClass, useListDrag } from "@/components/ui/list-drag";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api-client";
import type { CoverShape } from "@/lib/cover-shape";
import type { FanItem } from "@/lib/home-fan";
import {
  HIDDEN_BY_DEFAULT,
  HOME_SECTION_IDS,
  MAX_FEATURED_CAPTION_LENGTH,
  MAX_GREETING_LENGTH,
  type HomeFeatured,
  type HomeSection,
  type HomeSectionId,
  type HomeStyle,
  type HomeWall,
  type Settings,
  type SettingsPatch,
} from "@/lib/preferences";
import { cn } from "@/lib/utils";
import "./flashy-home.css";

const SECTION_META: Record<HomeSectionId, { title: string; icon: LucideIcon }> = {
  featured: { title: "Featured", icon: Sparkles },
  widgets: { title: "At a glance (widgets)", icon: LayoutGrid },
  pinned: { title: "Pinned favorites", icon: Pin },
  recent: { title: "Recently opened", icon: History },
  collections: { title: "Your collections", icon: LibraryBig },
  tasks: { title: "Upcoming tasks", icon: CalendarClock },
  quickNotes: { title: "Quick Notes", icon: NotebookPen },
  myDay: { title: "My Day", icon: Sun },
};

const DEFAULT_LAYOUT: HomeSection[] = HOME_SECTION_IDS.map((id) => ({ id, hidden: HIDDEN_BY_DEFAULT.includes(id) }));

type CustomizeState = { customizing: boolean; setCustomizing: (value: boolean) => void };
const CustomizeContext = createContext<CustomizeState>({ customizing: false, setCustomizing: () => {} });

export function HomeCustomizeProvider({ children }: { children: ReactNode }) {
  const [customizing, setCustomizing] = useState(false);
  return <CustomizeContext.Provider value={{ customizing, setCustomizing }}>{children}</CustomizeContext.Provider>;
}

export function CustomizeHomeButton({ className }: { className?: string }) {
  const { customizing, setCustomizing } = useContext(CustomizeContext);
  return (
    <Button
      id="customize-home-button"
      type="button"
      variant="outline"
      aria-haspopup="dialog"
      aria-expanded={customizing}
      onClick={() => setCustomizing(true)}
      className={cn("h-10 gap-2 px-3.5 [&_svg]:text-amethyst", className)}
    >
      <SlidersHorizontal aria-hidden className="size-4" />
      Customize Home
    </Button>
  );
}

/** Local copy of one setting that follows the server value and saves each change. */
function useLocalSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  const save = useSaveSettings();
  const [local, setLocal] = useState(value);
  const [shown, setShown] = useState(value);
  // Saves still running: a refresh triggered by an earlier save must not snap the local value back to it.
  const [saving, setSaving] = useState(0);
  if (JSON.stringify(shown) !== JSON.stringify(value)) {
    setShown(value);
    if (saving === 0) setLocal(value);
  }
  function commit(next: Settings[K]) {
    const previous = local;
    setLocal(next);
    setSaving((count) => count + 1);
    void save({ [key]: next } as SettingsPatch).then((ok) => {
      setSaving((count) => count - 1);
      if (!ok) setLocal(previous);
    });
  }
  return [local, setLocal, commit] as const;
}

/** One titled group inside the Customize Home dialog. */
function Group({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-xl border border-white/[0.1] bg-black/20 p-4 md:p-5">
      <h3 id={id} className="text-xs font-semibold tracking-[0.14em] text-muted-foreground">
        {title}
      </h3>
      <p className="mt-1 mb-4 text-xs text-muted-foreground">{description}</p>
      <div className="space-y-6">{children}</div>
    </section>
  );
}

/**
 * Home sections in the saved order. "Customize Home" opens a dialog for the greeting, the featured
 * item, the cover fan and the section order/visibility; changes save to the account as they are made.
 */
export function HomeSections({
  layout,
  nodes,
  greeting,
  defaultGreeting,
  featured,
  featuredTitle,
  featuredMissing,
  fan,
  collections,
  homeStyle,
  wall,
  wallPicks,
  widgets,
  quote,
  ambient,
}: {
  layout: HomeSection[];
  /** Rendered sections; missing ids have nothing to show right now. */
  nodes: Partial<Record<HomeSectionId, ReactNode>>;
  greeting: string;
  defaultGreeting: string;
  featured: HomeFeatured;
  featuredTitle: string | null;
  featuredMissing: boolean;
  fan: FanItem[];
  collections: FanCollection[];
  homeStyle: HomeStyle;
  wall: HomeWall;
  wallPicks: FanItem[];
  widgets: HomeWidget[];
  quote: HomeQuote;
  ambient: AmbientSceneId;
}) {
  const { customizing, setCustomizing } = useContext(CustomizeContext);
  const [scene, , commitScene] = useLocalSetting("homeAmbient", ambient);
  const [style, , commitStyle] = useLocalSetting("homeStyle", homeStyle);
  const [sections, , commitSections] = useLocalSetting("homeSections", layout);
  const isDefault = JSON.stringify(sections) === JSON.stringify(DEFAULT_LAYOUT);

  return (
    <>
      <Dialog open={customizing} onOpenChange={setCustomizing}>
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            document.getElementById("customize-home-button")?.focus();
          }}
          className="flex h-[min(52rem,calc(100dvh-1.5rem))] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-white/[0.1] bg-surface p-0 shadow-[0_24px_90px_rgb(var(--shadow-rgb)/calc(0.75*var(--shadow-alpha)))] sm:max-w-5xl"
        >
          <DialogHeader className="flex-row items-start gap-3 border-b border-white/[0.08] px-5 py-4 md:px-7 md:py-5">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg border border-amethyst/30 bg-amethyst/10 text-amethyst">
              <SlidersHorizontal className="size-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-lg leading-7 font-semibold tracking-tight">Customize Home</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">Arrange your sections and personalize what greets you. Changes save as you make them.</DialogDescription>
            </div>
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="icon" className="-mt-1 -mr-2 shrink-0 text-muted-foreground hover:text-foreground" aria-label="Close Customize Home">
                <X aria-hidden className="size-5" />
              </Button>
            </DialogClose>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 md:px-7 md:py-6">
            <div className="mb-5 lg:mb-6">
              <Group title="Presentation" description="How Home looks. Both show the same sections, greeting and artwork.">
                <StylePicker current={style} onChange={commitStyle} />
                {style === "flashy" ? <WallEditor wall={wall} picks={wallPicks} collections={collections} /> : null}
                <ScenePicker current={scene} onChange={commitScene} />
              </Group>
            </div>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-6">
              <Group title="Layout" description="Choose which sections appear on Home and in what order.">
                <SectionArranger
                  sections={sections}
                  available={(id) => Boolean(nodes[id])}
                  onCommit={commitSections}
                  featuredMissing={featuredMissing}
                  changed={!isDefault}
                  onReset={() => commitSections(DEFAULT_LAYOUT)}
                />
              </Group>
              <div className="space-y-5 lg:space-y-6">
                <Group title="Welcome" description="The greeting and the spotlight at the top of Home.">
                  <GreetingEditor greeting={greeting} defaultGreeting={defaultGreeting} />
                  <FeaturedEditor featured={featured} featuredTitle={featuredTitle} missing={featuredMissing} />
                </Group>
                <Group title="Artwork" description="The covers that fan out beside your greeting.">
                  <FanEditor fan={fan} collections={collections} />
                </Group>
                <Group title="Widgets" description="Small cards in the At a glance section. A widget with nothing to show stays hidden.">
                  <WidgetArranger widgets={widgets} />
                  <QuoteEditor quote={quote} />
                </Group>
              </div>
            </div>
          </div>
          <DialogFooter className="mx-0 mb-0 flex-row items-center justify-between gap-3 rounded-none border-white/[0.08] bg-black/20 px-5 py-3 sm:justify-between md:px-7">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Check aria-hidden className="size-3.5 text-amethyst" /> Saved automatically
            </p>
            <DialogClose asChild>
              <Button type="button" className="h-9 gap-2 px-5">
                Done
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AmbientScene scene={scene} />
      {sections.map((section) => (section.hidden || !nodes[section.id] ? null : <Fragment key={section.id}>{nodes[section.id]}</Fragment>))}
    </>
  );
}

const STYLE_OPTIONS: Record<HomeStyle, { title: string; text: string }> = {
  normal: { title: "Normal", text: "The calm, classic layout." },
  flashy: { title: "Flashy", text: "A bold stage: drifting artwork walls, depth and glow. Calmer when motion is reduced." },
};

function StylePicker({ current, onChange }: { current: HomeStyle; onChange: (style: HomeStyle) => void }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label="Home presentation" className="grid gap-3 sm:grid-cols-2">
      {(Object.keys(STYLE_OPTIONS) as HomeStyle[]).map((option) => {
        const selected = current === option;
        return (
          <label
            key={option}
            data-style={option}
            className={cn(
              "home-style-option group/style flex cursor-pointer items-center gap-3.5 rounded-lg border p-2.5 pr-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              selected ? "border-amethyst/60 bg-amethyst/[0.1]" : "border-white/[0.08] bg-black/25 hover:border-amethyst/35",
            )}
          >
            <input type="radio" name={name} value={option} checked={selected} onChange={() => onChange(option)} className="sr-only" />
            <span aria-hidden className="home-style-thumb">
              <span />
              <span />
              <span />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-medium">
                {STYLE_OPTIONS[option].title}
                {option === "normal" ? <span className="text-xs font-normal text-muted-foreground">Default</span> : null}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{STYLE_OPTIONS[option].text}</span>
            </span>
            <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-full border", selected ? "border-amethyst bg-amethyst text-amethyst-foreground" : "border-white/20")}>
              {selected ? <Check className="size-3" /> : null}
            </span>
          </label>
        );
      })}
    </div>
  );
}

function GreetingEditor({ greeting, defaultGreeting }: { greeting: string; defaultGreeting: string }) {
  const save = useSaveSettings();
  const [value, setValue] = useState(greeting);
  const [shown, setShown] = useState(greeting);
  if (shown !== greeting) {
    setShown(greeting);
    setValue(greeting);
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function update(next: string, delay = 700) {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save({ homeGreeting: next.trim() }), delay);
  }

  return (
    <div className="space-y-1.5">
      <div className="flex min-h-6 items-center gap-2">
        <Label htmlFor="home-greeting">Greeting</Label>
        {value ? (
          <>
            <ChangedBadge />
            <ResetIconButton label="the greeting" defaultLabel={defaultGreeting} onReset={() => update("", 0)} />
          </>
        ) : null}
      </div>
      <Input
        id="home-greeting"
        value={value}
        maxLength={MAX_GREETING_LENGTH}
        placeholder={defaultGreeting}
        onChange={(event) => update(event.target.value)}
        aria-describedby="home-greeting-hint"
        className="h-10 min-w-0"
      />
      <p id="home-greeting-hint" className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span>Leave empty to keep “{defaultGreeting}”.</span>
        <span className="tabular-nums">
          {value.length}/{MAX_GREETING_LENGTH}
        </span>
      </p>
    </div>
  );
}

type EntryResult = { id: string; title: string; collectionName: string; coverUrl: string | null; coverShape: CoverShape };

function FeaturedEditor({ featured, featuredTitle, missing }: { featured: HomeFeatured; featuredTitle: string | null; missing: boolean }) {
  const [current, , commit] = useLocalSetting("homeFeatured", featured);
  const [mode, setMode] = useState<"entry" | "image">(featured?.kind === "image" ? "image" : "entry");
  const [editing, setEditing] = useState(!featured);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [imageError, setImageError] = useState<string | null>(null);
  const [chosenTitle, setChosenTitle] = useState<string | null>(null);
  const modeName = useId();
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const results = useQuery({
    queryKey: ["entry-search", debounced],
    queryFn: ({ signal }) => apiFetch<{ entries: EntryResult[] }>(`/api/entries?q=${encodeURIComponent(debounced)}`, { signal }),
    enabled: editing && mode === "entry",
    staleTime: 30_000,
  });

  const shownTitle = current?.kind === "entry" ? (chosenTitle ?? featuredTitle) : null;

  return (
    <fieldset className="space-y-3">
      <legend className="flex min-h-6 items-center gap-2 text-sm font-medium">
        Featured
        {current ? (
          <>
            <ChangedBadge />
            <ResetIconButton
              label="the featured item"
              defaultLabel="nothing featured"
              onReset={() => {
                commit(null);
                setChosenTitle(null);
                setEditing(true);
              }}
            />
          </>
        ) : null}
      </legend>
      {current ? (
        <div className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-black/30 p-2.5">
          {current.kind === "image" ? (
            <span className="relative h-10 w-16 shrink-0 overflow-hidden rounded border border-white/[0.08] bg-surface">
              <MediaImage src={current.url} alt="" />
            </span>
          ) : (
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded border border-amethyst/25 bg-amethyst/[0.08] text-amethyst">
              <Sparkles className="size-4" />
            </span>
          )}
          <span className="min-w-0 flex-1 text-sm">
            {current.kind === "image" ? (
              <>
                <span className="block font-medium">Custom image</span>
                <span className="block truncate text-xs text-muted-foreground">{current.caption || "No caption"}</span>
              </>
            ) : missing && !chosenTitle ? (
              <span className="flex items-start gap-1.5 text-warning">
                <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                The featured entry was deleted, so the section is hidden. Choose another or reset it.
              </span>
            ) : (
              <>
                <span className="block text-xs text-muted-foreground">Entry</span>
                <span className="block truncate font-medium">{shownTitle ?? "Selected entry"}</span>
              </>
            )}
          </span>
          <Button type="button" variant="ghost" size="sm" className="shrink-0" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            Change
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Feature one entry or an image of your own. The section stays hidden until you pick something.</p>
      )}

      {editing ? (
        <div className="space-y-3 rounded-lg border border-white/[0.08] bg-white/[0.015] p-3">
          <div role="radiogroup" aria-label="Feature" className="inline-flex rounded-md border border-white/[0.1] p-0.5">
            {(["entry", "image"] as const).map((option) => (
              <label
                key={option}
                className={cn(
                  "flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  mode === option ? "bg-amethyst/15 text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <input type="radio" name={modeName} value={option} checked={mode === option} onChange={() => setMode(option)} className="sr-only" />
                {option === "entry" ? <Sparkles aria-hidden className="size-3.5" /> : <ImageIcon aria-hidden className="size-3.5" />}
                {option === "entry" ? "An entry" : "An image"}
              </label>
            ))}
          </div>

          {mode === "entry" ? (
            <div className="space-y-2">
              <Label htmlFor="featured-search" className="sr-only">
                Search entries
              </Label>
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="featured-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your entries" className="h-10 pl-9" maxLength={100} />
              </div>
              {results.isPending ? (
                <p className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                  <Loader2 aria-hidden className="size-3.5 animate-spin" /> Searching…
                </p>
              ) : results.isError ? (
                <p role="alert" className="py-2 text-xs text-rose">
                  Couldn’t search entries. Try again.
                </p>
              ) : results.data.entries.length === 0 ? (
                <p className="py-2 text-xs text-muted-foreground">{debounced ? "No entries match." : "No entries yet."}</p>
              ) : (
                <ul aria-label="Entries" className="max-h-64 space-y-1 overflow-y-auto pr-1">
                  {results.data.entries.map((entry) => {
                    const selected = current?.kind === "entry" && current.entryId === entry.id;
                    return (
                      <li key={entry.id}>
                        <button
                          data-shape="keep"
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            commit({ kind: "entry", entryId: entry.id });
                            setChosenTitle(entry.title);
                            setEditing(false);
                          }}
                          className={cn(
                            "flex w-full min-w-0 items-center gap-3 rounded-md border px-2 py-1.5 text-left transition-colors outline-none hover:border-amethyst/40 hover:bg-amethyst/[0.06] focus-visible:ring-2 focus-visible:ring-ring",
                            selected ? "border-amethyst/50 bg-amethyst/[0.08]" : "border-transparent",
                          )}
                        >
                          <span className={cn("relative shrink-0 overflow-hidden rounded-sm bg-surface", entry.coverShape === "square" ? "size-9" : "h-11 w-[1.85rem]")}>
                            <MediaImage src={entry.coverUrl} alt="" fallbackLabel={entry.title} className="text-[9px]" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{entry.title}</span>
                            <span className="block truncate text-xs text-muted-foreground">{entry.collectionName}</span>
                          </span>
                          {selected ? <Check aria-hidden className="size-4 shrink-0 text-amethyst" /> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const url = String(data.get("featuredUrl") ?? "").trim();
                const caption = String(data.get("featuredCaption") ?? "").trim();
                if (!url) {
                  setImageError("Add an image link or upload an image.");
                  return;
                }
                setImageError(null);
                commit({ kind: "image", url, caption });
                setEditing(false);
              }}
            >
              <ImageUrlField
                id="featured-image"
                name="featuredUrl"
                label="Image"
                hint="Paste a link or upload a wide image."
                defaultValue={current?.kind === "image" ? current.url : ""}
                error={imageError ?? undefined}
                shape="banner"
              />
              <div className="space-y-1.5">
                <Label htmlFor="featured-caption">Caption (optional)</Label>
                <Input id="featured-caption" name="featuredCaption" defaultValue={current?.kind === "image" ? current.caption : ""} maxLength={MAX_FEATURED_CAPTION_LENGTH} className="h-10" />
              </div>
              <Button type="submit" className="h-9 gap-2 px-4">
                <ImageIcon aria-hidden className="size-4" /> Use this image
              </Button>
            </form>
          )}
        </div>
      ) : null}
    </fieldset>
  );
}

function SectionArranger({
  sections,
  available,
  onCommit,
  featuredMissing,
  changed,
  onReset,
}: {
  sections: HomeSection[];
  available: (id: HomeSectionId) => boolean;
  onCommit: (sections: HomeSection[]) => void;
  featuredMissing: boolean;
  changed: boolean;
  onReset: () => void;
}) {
  const [announcement, setAnnouncement] = useState("");
  const listRef = useRef<HTMLOListElement>(null);

  function relocate(list: HomeSection[], id: HomeSectionId, target: number) {
    const from = list.findIndex((item) => item.id === id);
    const to = Math.max(0, Math.min(list.length - 1, target));
    if (from < 0 || from === to) return list;
    const next = [...list];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
  }

  function announce(list: HomeSection[], id: HomeSectionId) {
    const index = list.findIndex((item) => item.id === id);
    if (index >= 0) setAnnouncement(`${SECTION_META[id].title}, position ${index + 1} of ${list.length}.`);
  }

  function move(id: HomeSectionId, delta: number, focus: "button" | "handle") {
    const index = sections.findIndex((item) => item.id === id);
    const next = relocate(sections, id, index + delta);
    if (next === sections) return;
    onCommit(next);
    announce(next, id);
    requestAnimationFrame(() => {
      const button = document.getElementById(`home-section-${id}-${delta < 0 ? "up" : "down"}`) as HTMLButtonElement | null;
      if (focus === "button" && button && !button.disabled) button.focus();
      else document.getElementById(`home-section-${id}-handle`)?.focus();
    });
  }

  const { dragId, slot, startDrag, rowStyle } = useListDrag({
    ids: sections.map((section) => section.id),
    containerRef: listRef,
    label: (id) => SECTION_META[id as HomeSectionId]?.title ?? "Section",
    onAnnounce: setAnnouncement,
    onDrop: (id, to) => {
      const next = relocate(sections, id as HomeSectionId, to);
      if (next !== sections) onCommit(next);
    },
  });

  function onHandleKey(event: KeyboardEvent<HTMLButtonElement>, id: HomeSectionId) {
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      move(id, -1, "handle");
    } else if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      move(id, 1, "handle");
    }
  }

  return (
    <div>
      <div className="flex min-h-6 items-center gap-2">
        <h4 id="home-sections-label" className="text-sm font-medium">
          Sections
        </h4>
        {changed ? (
          <>
            <ChangedBadge />
            <ResetIconButton label="the section layout" defaultLabel="original order, all shown" onReset={onReset} />
          </>
        ) : null}
      </div>
      <p id="home-sections-instructions" className="mt-1 text-xs text-muted-foreground">
        Drag a row by its handle, use the arrows, or focus a handle and press the arrow keys. The order is the same on every screen size.
      </p>
      <ol ref={listRef} aria-labelledby="home-sections-label" className={cn("relative mt-3 space-y-1.5", dragId && "cursor-grabbing select-none")}>
        <DropSlot slot={slot} />
        {sections.map((section, index) => {
          const meta = SECTION_META[section.id];
          const dragging = dragId === section.id;
          const empty = !available(section.id);
          const status = section.hidden
            ? "Hidden"
            : empty
              ? section.id === "featured"
                ? featuredMissing
                  ? "Entry deleted"
                  : "Nothing featured"
                : "Nothing to show yet"
              : null;
          return (
            <li
              key={section.id}
              data-section-id={section.id}
              data-sort-id={section.id}
              style={rowStyle(section.id)}
              className={cn("flex min-w-0 items-center gap-1.5 rounded-md border py-1 pr-1 pl-1", sortRowClass(dragging), !dragging && "border-white/[0.07] bg-black/30")}
            >
              <button
                type="button"
                id={`home-section-${section.id}-handle`}
                aria-label={`Reorder ${meta.title}`}
                aria-describedby="home-sections-instructions"
                className={cn(
                  "grid size-9 shrink-0 touch-none place-items-center rounded text-muted-foreground transition-colors outline-none hover:bg-amethyst/[0.08] hover:text-amethyst focus-visible:ring-2 focus-visible:ring-ring",
                  dragging ? "cursor-grabbing bg-amethyst/15 text-amethyst" : "cursor-grab",
                )}
                title="Drag to reorder"
                onPointerDown={(event) => startDrag(event, section.id)}
                onContextMenu={(event) => event.preventDefault()}
                onKeyDown={(event) => onHandleKey(event, section.id)}
              >
                <GripVertical aria-hidden className="size-4" />
              </button>
              <span aria-hidden className="w-4 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                {index + 1}
              </span>
              <meta.icon aria-hidden className={cn("ml-1 size-3.5 shrink-0", section.hidden ? "text-muted-foreground" : "text-amethyst")} />
              <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", section.hidden && "text-muted-foreground")}>
                {meta.title}
                {status ? <span className="ml-2 text-xs font-normal text-muted-foreground">· {status}</span> : null}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className={cn("pointer-coarse:size-9", section.hidden ? "text-muted-foreground" : "text-amethyst")}
                aria-label={`Show ${meta.title}`}
                aria-pressed={!section.hidden}
                title={section.hidden ? "Show section" : "Hide section"}
                onClick={() => {
                  onCommit(sections.map((item) => (item.id === section.id ? { ...item, hidden: !item.hidden } : item)));
                  setAnnouncement(`${meta.title} ${section.hidden ? "shown" : "hidden"}.`);
                }}
              >
                {section.hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
              <Button
                id={`home-section-${section.id}-up`}
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-amethyst pointer-coarse:size-9"
                aria-label={`Move ${meta.title} up`}
                title="Move up"
                disabled={index === 0}
                onClick={() => move(section.id, -1, "button")}
              >
                <ArrowUp aria-hidden />
              </Button>
              <Button
                id={`home-section-${section.id}-down`}
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-amethyst pointer-coarse:size-9"
                aria-label={`Move ${meta.title} down`}
                title="Move down"
                disabled={index === sections.length - 1}
                onClick={() => move(section.id, 1, "button")}
              >
                <ArrowDown aria-hidden />
              </Button>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

/** Optional Home background; previews instantly because Home renders the local choice. */
function ScenePicker({ current, onChange }: { current: AmbientSceneId; onChange: (scene: AmbientSceneId) => void }) {
  const name = useId();
  return (
    <div>
      <div className="flex min-h-6 items-center gap-2">
        <h4 id={`${name}-label`} className="text-sm font-medium">
          Ambient scene
        </h4>
        {current !== "none" ? (
          <>
            <ChangedBadge />
            <ResetIconButton label="the ambient scene" defaultLabel="None" onReset={() => onChange("none")} />
          </>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">A quiet backdrop behind Home. It stays still when animations are off or your system reduces motion.</p>
      <div role="radiogroup" aria-labelledby={`${name}-label`} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {AMBIENT_SCENE_IDS.map((option) => {
          const selected = current === option;
          return (
            <label
              key={option}
              className={cn(
                "flex cursor-pointer flex-col overflow-hidden rounded-lg border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                selected ? "border-amethyst/60 bg-amethyst/[0.1]" : "border-white/[0.08] bg-black/25 hover:border-amethyst/35",
              )}
            >
              <input type="radio" name={name} value={option} checked={selected} onChange={() => onChange(option)} className="sr-only" />
              <span aria-hidden className="scene-thumb h-14 border-b border-white/[0.06]" data-scene={option} />
              <span className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium">
                {selected ? <Check aria-hidden className="size-3 text-amethyst" /> : null}
                {AMBIENT_SCENES[option].name}
              </span>
            </label>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{AMBIENT_SCENES[current].description}</p>
    </div>
  );
}

function WidgetArranger({ widgets }: { widgets: HomeWidget[] }) {
  const [list, , commit] = useLocalSetting("homeWidgets", widgets);
  const [announcement, setAnnouncement] = useState("");
  const changed = JSON.stringify(list) !== JSON.stringify(DEFAULT_HOME_WIDGETS);

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    commit(next);
    setAnnouncement(`${HOME_WIDGETS[moved.id].name}, position ${target + 1} of ${next.length}.`);
    requestAnimationFrame(() => document.getElementById(`home-widget-${moved.id}-${delta < 0 ? "up" : "down"}`)?.focus());
  }

  return (
    <div>
      <div className="flex min-h-6 items-center gap-2">
        <h4 id="home-widgets-label" className="text-sm font-medium">
          Widgets
        </h4>
        {changed ? (
          <>
            <ChangedBadge />
            <ResetIconButton label="the widgets" defaultLabel="all shown, original order" onReset={() => commit(DEFAULT_HOME_WIDGETS)} />
          </>
        ) : null}
      </div>
      <ol aria-labelledby="home-widgets-label" className="mt-3 space-y-1.5">
        {list.map((widget, index) => {
          const meta = HOME_WIDGETS[widget.id];
          return (
            <li key={widget.id} className="flex min-w-0 items-center gap-1.5 rounded-md border border-white/[0.07] bg-black/30 py-1 pr-1 pl-3">
              <span className="min-w-0 flex-1 py-1">
                <span className={cn("block truncate text-sm font-medium", widget.hidden && "text-muted-foreground")}>
                  {meta.name}
                  {widget.hidden ? <span className="ml-2 text-xs font-normal text-muted-foreground">· Hidden</span> : null}
                </span>
                <span className="block text-xs text-muted-foreground">{meta.description}</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className={cn("pointer-coarse:size-9", widget.hidden ? "text-muted-foreground" : "text-amethyst")}
                aria-label={`Show ${meta.name}`}
                aria-pressed={!widget.hidden}
                title={widget.hidden ? "Show widget" : "Hide widget"}
                onClick={() => {
                  commit(list.map((item) => (item.id === widget.id ? { ...item, hidden: !item.hidden } : item)));
                  setAnnouncement(`${meta.name} ${widget.hidden ? "shown" : "hidden"}.`);
                }}
              >
                {widget.hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </Button>
              <Button id={`home-widget-${widget.id}-up`} type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-amethyst pointer-coarse:size-9" aria-label={`Move ${meta.name} up`} title="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
                <ArrowUp aria-hidden />
              </Button>
              <Button id={`home-widget-${widget.id}-down`} type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-amethyst pointer-coarse:size-9" aria-label={`Move ${meta.name} down`} title="Move down" disabled={index === list.length - 1} onClick={() => move(index, 1)}>
                <ArrowDown aria-hidden />
              </Button>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

function QuoteEditor({ quote }: { quote: HomeQuote }) {
  const save = useSaveSettings();
  const [value, setValue] = useState(quote);
  const [shown, setShown] = useState(quote);
  if (JSON.stringify(shown) !== JSON.stringify(quote)) {
    setShown(quote);
    setValue(quote);
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function update(next: HomeQuote, delay = 700) {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save({ homeQuote: { text: next.text.trim(), author: next.author.trim() } }), delay);
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex min-h-6 items-center gap-2">
          <Label htmlFor="home-quote">Personal quote</Label>
          {value.text || value.author ? (
            <>
              <ChangedBadge />
              <ResetIconButton label="the quote" defaultLabel="no quote" onReset={() => update({ text: "", author: "" }, 0)} />
            </>
          ) : null}
        </div>
        <Textarea
          id="home-quote"
          value={value.text}
          maxLength={MAX_QUOTE_LENGTH}
          rows={3}
          placeholder="A line you’d like to see every day."
          onChange={(event) => update({ ...value, text: event.target.value })}
          aria-describedby="home-quote-hint"
          className="min-h-20 resize-y"
        />
        <p id="home-quote-hint" className="flex justify-between gap-3 text-xs text-muted-foreground">
          <span>Leave empty to hide the quote widget.</span>
          <span className="tabular-nums">
            {value.text.length}/{MAX_QUOTE_LENGTH}
          </span>
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="home-quote-author">Attributed to (optional)</Label>
        <Input id="home-quote-author" value={value.author} maxLength={MAX_QUOTE_AUTHOR_LENGTH} onChange={(event) => update({ ...value, author: event.target.value })} className="h-10" />
      </div>
    </div>
  );
}
