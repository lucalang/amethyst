import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { ArrowRight, CalendarClock, Check, Gem, History, LayoutGrid, LibraryBig, NotebookPen, Pin, Sparkles, Sun, type LucideIcon } from "lucide-react";
import { AchievementBadge } from "@/components/achievements/achievement-badge";
import { ArrangeCollectionsButton } from "@/components/categories/arrange-collections";
import { CollectionIcon } from "@/components/categories/collection-icon";
import { NewCategoryButton } from "@/components/categories/collection-actions";
import { CollectionCard, ContinueCard } from "@/components/home/archive-cards";
import { CoverFan } from "@/components/home/cover-fan";
import { DestinationHub, type HubData } from "@/components/home/destination-hub";
import { CustomizeHomeButton, HomeCustomizeProvider, HomeSections } from "@/components/home/home-customizer";
import { FlashyHero } from "@/components/home/flashy-hero";
import { FlashyScope } from "@/components/home/flashy-stage";
import { NewEntryButton } from "@/components/home/new-entry-button";
import { HomeTasks } from "@/components/home/home-tasks";
import { HomeWidgets } from "@/components/home/home-widgets";
import { QuickNotesPanel } from "@/components/home/quick-notes-panel";
import { HomeMyDay } from "@/components/tasks/home-my-day";
import { EntranceScope } from "@/components/layout/entrance-scope";
import { ProfileAvatar } from "@/components/layout/profile-avatar";
import { ProfileFlair } from "@/components/layout/profile-flair";
import { MediaImage } from "@/components/media/media-image";
import { PosterCard } from "@/components/media/poster-card";
import { ProgressMeter } from "@/components/media/progress-meter";
import { Button } from "@/components/ui/button";
import { loadHome, type HomeData, type HomeFeaturedEntry } from "@/lib/data/home";
import { loadAchievementCards } from "@/lib/data/achievements";
import { loadRecentQuickNotes } from "@/lib/data/quick-notes";
import { loadMyDayPreview } from "@/lib/data/tasks";
import { ACHIEVEMENTS } from "@/lib/achievements";
import { loadPreferences } from "@/lib/data/preferences";
import { loadCoinBalance } from "@/lib/data/shop";
import { measureServer } from "@/lib/data/timing";
import type { HomeSectionId } from "@/lib/preferences";
import { entryProgress } from "@/lib/progress/library";
import { startupPath } from "@/lib/data/startup";
import { OPENING_HEADER } from "@/lib/startup";
import { requireUser } from "@/lib/supabase/auth";
import { dateInZone } from "@/lib/tasks/model";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Home" };

const INNER = "mx-auto w-full max-w-[88rem] px-4 md:px-6";
const POSTER_GRID = "cover-grid grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6";
const PINNED_GRID = "cover-grid grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5";
// Column widths of the two grids above (eager images cannot use `sizes=auto`).
const POSTER_SIZES = "auto, (min-width: 1408px) 210px, (min-width: 1024px) 16vw, (min-width: 768px) 23vw, (min-width: 640px) 31vw, 46vw";
const PINNED_SIZES = "auto, (min-width: 1408px) 260px, (min-width: 1280px) 19vw, (min-width: 768px) 23vw, (min-width: 640px) 31vw, 46vw";
// Blurred, dimmed backdrops look identical from a small variant.
const BLURRED_SIZES = "200px";

const enterIndex = (index: number) => ({ "--enter-index": index }) as CSSProperties;

function Section({
  id,
  title,
  description,
  icon: Icon,
  index,
  action,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  icon: LucideIcon;
  index: number;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="home-section">
      <div className={cn(INNER, "enter py-6 md:py-8")} style={enterIndex(index)}>
        <div className="mb-4 flex min-h-9 flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 id={`${id}-heading`} className="home-section-title flex items-center gap-2.5 text-lg font-semibold tracking-tight md:text-xl">
              <span aria-hidden className="home-section-icon grid size-7 place-items-center rounded-md bg-amethyst/[0.12] ring-1 ring-amethyst/25">
                <Icon className="size-3.5 text-amethyst" />
              </span>
              {title}
            </h2>
            {description ? <p className="mt-1.5 text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {action}
        </div>
        {children}
      </div>
    </section>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-white/[0.1] px-4 py-3.5 text-sm text-muted-foreground">{children}</p>;
}

function defaultGreeting(home: HomeData) {
  const firstName = home.displayName.split(/\s+/)[0] ?? "";
  return `${home.counts.entries === 0 ? "Welcome" : "Welcome back"}${firstName ? `, ${firstName}` : ""}`;
}

/** The welcome line and the sentence under it, shared by both Home presentations. */
function heroCopy(home: HomeData, greeting: string) {
  const firstName = home.displayName.split(/\s+/)[0] ?? "";
  const fresh = home.counts.entries === 0;
  const heading = greeting ? greeting : <>
    {fresh ? "Welcome" : "Welcome back"}
    {firstName ? <>
      ,{" "}
      <span className="bg-linear-to-r from-(--primary-hi) via-amethyst to-rose bg-clip-text text-transparent">{firstName}</span>
    </> : null}
  </>;
  const subline = !home.collections.length
    ? "Your archive is ready. Start with a collection, a shelf for anything you want to keep track of."
    : fresh
      ? "Your first collection is waiting. Add an entry with cover art to bring it to life."
      : home.continueEntry
        ? "Pick up where you left off, or wander through what you've been collecting."
        : "Everything you're collecting, gathered in one place.";
  return { heading, subline };
}

function Hero({ home, greeting, hub }: { home: HomeData; greeting: string; hub: HubData }) {
  const fanArt = home.fan.flatMap((item) => (item.kind === "image" ? [item.url] : item.coverUrl ? [item.coverUrl] : []));
  const heroBanner = home.continueEntry?.bannerUrl ?? home.featured?.bannerUrl ?? null;
  const backdrop = heroBanner ?? home.continueEntry?.entry.coverUrl ?? fanArt[0] ?? null;
  const showFan = fanArt.length > 0;
  const { heading, subline } = heroCopy(home, greeting);

  return (
    <section aria-labelledby="home-heading" className="relative isolate overflow-hidden border-b border-white/[0.06]">
      <div aria-hidden className="absolute inset-0 -z-10">
        {backdrop ? (
          <MediaImage
            src={backdrop}
            alt=""
            sizes={heroBanner ? "100vw" : BLURRED_SIZES}
            priority
            className={heroBanner ? "scale-105 object-[50%_30%] opacity-35 blur-md saturate-125" : "scale-110 opacity-30 blur-2xl saturate-150"}
          />
        ) : null}
        <div className="absolute inset-0 bg-[radial-gradient(55%_85%_at_12%_0%,rgb(var(--accent-rgb)/0.28),transparent_70%),radial-gradient(45%_75%_at_86%_22%,rgb(var(--rose-rgb)/0.14),transparent_70%)]" />
        <div className="home-hero-shade absolute inset-0 bg-linear-to-b from-black/20 via-black/58 to-black" />
      </div>
      <div className={cn(INNER, "grid items-center gap-6 py-7 md:gap-8 md:py-9", showFan && "md:grid-cols-[minmax(0,1fr)_minmax(23rem,28rem)] lg:grid-cols-[minmax(0,1fr)_34rem] xl:grid-cols-[minmax(0,1fr)_38.5rem]")}>
        <div className="enter min-w-0" style={enterIndex(0)}>
          <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Gem aria-hidden className="size-3.5 text-amethyst" />
            Amethyst
          </p>
          <div className="mt-2 flex items-center gap-3 md:gap-4">
            {home.displayName || home.avatarUrl ? (
              <ProfileAvatar name={home.displayName} src={home.avatarUrl} className="size-11 shrink-0 text-base ring-2 ring-white/10 md:size-14 md:text-lg" />
            ) : null}
            <h1 id="home-heading" className="min-w-0 text-3xl leading-tight font-semibold tracking-tight text-balance break-words md:text-4xl">
              {heading}
            </h1>
          </div>
          <ProfileFlair className="mt-2 [--flair-size:0.8125rem]" />
          {home.motto ? <p className="mt-2 max-w-xl text-sm italic text-pretty break-words text-foreground/60">“{home.motto}”</p> : null}
          <p className="mt-2 max-w-xl text-base text-pretty text-foreground/70">{subline}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            {home.collections.length ? null : (
              <NewCategoryButton label="Create your first collection" className="h-10 border-amethyst/50 bg-amethyst/15 px-4 text-foreground hover:bg-amethyst/25" />
            )}
            <CustomizeHomeButton />
          </div>
          {home.continueEntry ? (
            <div className="mt-5">
              <ContinueCard item={home.continueEntry} />
            </div>
          ) : null}
        </div>
        {showFan ? <CoverFan items={home.fan} className="mx-auto max-w-lg md:max-w-none" /> : null}
        <div className="col-span-full">
          <DestinationHub data={hub} />
        </div>
      </div>
    </section>
  );
}

function GettingStarted({ home, index }: { home: HomeData; index: number }) {
  const hasCollections = home.collections.length > 0;
  const steps = [
    { title: "Create a collection", text: "Collections are your shelves: games, books, films, or anything else.", done: hasCollections },
    { title: "Add entries with cover art", text: "Upload artwork or paste an image link; covers make Home come alive.", done: false },
    { title: "Write notes & checklists", text: "Every entry has a workspace with Markdown notes and checklists that track progress.", done: false },
  ];
  const active = steps.findIndex((step) => !step.done);
  return (
    <Section id="start" title="Getting started" description="Three small steps to make this archive yours." icon={Gem} index={index}>
      <ol className="grid gap-3 md:grid-cols-3">
        {steps.map((step, position) => {
          const current = position === active;
          return (
            <li
              key={step.title}
              aria-current={current ? "step" : undefined}
              className={cn(
                "relative flex gap-3.5 rounded-xl border p-4",
                current ? "border-amethyst/40 bg-amethyst/[0.06] shadow-[0_18px_44px_-28px_rgb(var(--accent-rgb)/0.9)]" : "border-white/[0.07] bg-surface/40",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums",
                  step.done ? "bg-amethyst text-amethyst-foreground" : current ? "ring-1 ring-amethyst text-amethyst" : "ring-1 ring-white/15 text-muted-foreground",
                )}
              >
                {step.done ? <Check className="size-3.5" /> : position + 1}
              </span>
              <span className="min-w-0">
                <span className={cn("block text-sm font-medium", !step.done && !current && "text-foreground/75")}>
                  {step.title}
                  {step.done ? <span className="sr-only"> (done)</span> : null}
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">{step.text}</span>
                {current && position === 1 ? (
                  <span className="mt-3 block">
                    <NewEntryButton collections={home.collections} label="Add your first entry" />
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

function FeaturedEntry({ featured }: { featured: HomeFeaturedEntry }) {
  const { entry } = featured;
  const progress = entryProgress(entry);
  const backdrop = featured.bannerUrl ?? entry.coverUrl;
  return (
    <Link
      href={featured.href}
      className="group/featured relative isolate flex min-w-0 items-end gap-5 overflow-hidden rounded-xl border border-white/[0.1] bg-surface/40 p-4 transition-[border-color,box-shadow] duration-200 outline-none hover:border-amethyst/50 hover:shadow-[0_28px_64px_-30px_rgb(var(--accent-rgb)/0.82)] focus-visible:border-amethyst focus-visible:ring-2 focus-visible:ring-amethyst/50 sm:p-6 md:min-h-64 md:gap-7 md:p-7"
    >
      <span aria-hidden className="absolute inset-0 -z-10">
        {backdrop ? (
          <MediaImage
            src={backdrop}
            alt=""
            sizes={featured.bannerUrl ? "auto, 100vw" : BLURRED_SIZES}
            className={
              featured.bannerUrl
                ? "object-[50%_32%] opacity-70 transition-[scale,opacity] duration-700 group-hover/featured:scale-[1.02] group-hover/featured:opacity-80"
                : "scale-110 opacity-38 blur-2xl"
            }
          />
        ) : (
          <span className="absolute inset-0 bg-[radial-gradient(ellipse_at_15%_0%,rgb(var(--accent-rgb)/0.24),transparent_62%)]" />
        )}
        <span className="absolute inset-0 bg-[radial-gradient(60%_90%_at_0%_100%,rgb(var(--accent-rgb)/0.18),transparent_70%)]" />
        <span className="absolute inset-0 bg-gradient-to-r from-black/92 via-black/68 via-52% to-black/15" />
      </span>
      <span
        className={cn(
          "relative shrink-0 overflow-hidden rounded-lg border border-white/[0.1] bg-surface shadow-[0_22px_50px_-20px_rgb(var(--shadow-rgb)/calc(0.95*var(--shadow-alpha)))]",
          entry.coverShape === "square" ? "size-28 md:size-40" : "h-36 w-24 md:h-52 md:w-36",
        )}
      >
        <MediaImage src={entry.coverUrl} alt="" sizes="auto, (min-width: 768px) 160px, 112px" fallbackLabel={entry.title} />
      </span>
      <span className="min-w-0 flex-1 pb-1">
        <span className="block truncate text-xs font-semibold tracking-[0.16em] text-amethyst">{featured.collectionName}</span>
        <span className="mt-1.5 line-clamp-2 text-xl leading-tight font-semibold tracking-tight break-words transition-colors group-hover/featured:text-amethyst md:text-3xl">{entry.title}</span>
        {progress.total ? (
          <ProgressMeter done={progress.done} total={progress.total} label={progress.label} className="mt-3 max-w-xs" />
        ) : (
          <span className="mt-2 block truncate text-xs text-muted-foreground">No {progress.label} yet</span>
        )}
        <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-foreground/85">
          Open workspace <ArrowRight aria-hidden className="size-4 text-amethyst transition-transform group-hover/featured:translate-x-1" />
        </span>
      </span>
    </Link>
  );
}

function FeaturedImage({ url, caption }: { url: string; caption: string }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-white/[0.08] bg-surface/40">
      <div className="relative aspect-[16/9] md:aspect-[21/8]">
        <MediaImage src={url} alt={caption || "Featured image"} sizes="auto, 100vw" priority />
      </div>
      {caption ? <figcaption className="border-t border-white/[0.06] px-4 py-3 text-sm break-words text-foreground/80">{caption}</figcaption> : null}
    </figure>
  );
}

export default async function HomePage() {
  const ctx = await measureServer("home.auth", requireUser);
  const preferenceRead = measureServer("home.preferences", () => loadPreferences(ctx));
  // First Home visit of a session: continue to the startup destination from Settings, unless that is Home.
  if ((await headers()).get(OPENING_HEADER) === "1" && (await preferenceRead).startup !== "home") redirect(await startupPath(ctx));
  const [preferences, home, achievementCards, coinBalance, myDay, quickNotes] = await Promise.all([
    preferenceRead,
    measureServer("home.archive", () =>
      loadHome(
        ctx,
        preferenceRead.then((value) => value.homeFeatured?.kind === "entry" ? value.homeFeatured.entryId : null),
        preferenceRead.then((value) => (value.homeStyle === "flashy" ? value.homeWall : null)),
        preferenceRead.then((value) => value.timeZone),
      ),
    ),
    // Slim Amethyst hides Achievements, so their cards aren't loaded.
    preferenceRead.then((value) => (value.slimMode ? [] : measureServer("home.achievements", () => loadAchievementCards(ctx)))),
    // Slim Amethyst hides the Arcade and Shop cards, so the coin balance isn't needed.
    preferenceRead.then((value) => (value.slimMode ? null : measureServer("home.wallet", () => loadCoinBalance(ctx).catch(() => null)))),
    measureServer("home.my-day", () => loadMyDayPreview(ctx)),
    preferenceRead.then((value) => value.homeSections.some((section) => section.id === "quickNotes" && !section.hidden)
      ? measureServer("home.quick-notes", () => loadRecentQuickNotes(ctx, 5)) : []),
  ]);
  const chosen = preferences.homeFeatured;
  const earnedCount = achievementCards.filter((item) => item.earnedAt).length;
  const { pinStyle } = preferences;
  const categories = home.collections.map(({ id, slug, name, description }) => ({ id, slug, name, description }));
  const hasEntries = home.counts.entries > 0;
  const featuredMissing = chosen?.kind === "entry" && !home.featured;
  const flashy = preferences.homeStyle === "flashy";
  const hub: HubData = {
    archive: {
      collections: home.counts.collections,
      entries: home.counts.entries,
      covers: home.collections.flatMap((collection) => collection.previews.filter((preview) => preview.coverUrl)).slice(0, 3),
    },
    todo: { tasks: myDay.tasks },
    arcade: { balance: coinBalance },
    slim: preferences.slimMode,
  };
  let index = 1;

  const builders: Record<HomeSectionId, (index: number) => ReactNode> = {
    featured: (position) =>
      chosen?.kind === "image" ? (
        <Section id="featured" title="Featured" icon={Sparkles} index={position}>
          <FeaturedImage url={chosen.url} caption={chosen.caption} />
        </Section>
      ) : home.featured ? (
        <Section id="featured" title="Featured" icon={Sparkles} index={position}>
          <FeaturedEntry featured={home.featured} />
        </Section>
      ) : null,
    pinned: (position) =>
      hasEntries ? (
        <Section id="pinned" title="Pinned favorites" icon={Pin} index={position}>
          {home.pinned.length ? (
            <ul aria-label="Pinned entries" className={PINNED_GRID}>
              {home.pinned.map((entry, slot) => (
                <li key={entry.id}><PosterCard entry={entry} pinStyle={pinStyle} priority={slot < 5} sizes={PINNED_SIZES} /></li>
              ))}
            </ul>
          ) : (
            <Hint>
              Nothing pinned yet.{" "}
              {pinStyle === "clean"
                ? "Use the menu beside an entry's title, or More in an entry's toolbar, to keep favorites here."
                : "Use the pin button on an entry's cover, or More in an entry's toolbar, to keep favorites here."}
            </Hint>
          )}
        </Section>
      ) : null,
    widgets: (position) => {
      const shown = preferences.homeWidgets.filter((widget) => !widget.hidden);
      const ready = shown.some((widget) =>
        widget.id === "randomEntry" ? home.picks.length > 0 : widget.id === "releases" ? home.releases.length > 0 : Boolean(preferences.homeQuote.text),
      );
      return ready ? (
        <Section id="widgets" title="At a glance" icon={LayoutGrid} index={position}>
          <HomeWidgets widgets={preferences.homeWidgets} picks={home.picks} releases={home.releases} quote={preferences.homeQuote} today={dateInZone(new Date(), preferences.timeZone)} />
        </Section>
      ) : null;
    },
    recent: (position) =>
      home.recent.length ? (
        <Section id="recent" title="Recently opened" icon={History} index={position}>
          <ul aria-label="Recently opened" className={POSTER_GRID}>
            {home.recent.map((entry) => (
              <li key={entry.id}><PosterCard entry={entry} pinStyle={pinStyle} sizes={POSTER_SIZES} /></li>
            ))}
          </ul>
        </Section>
      ) : null,
    collections: (position) =>
      home.collections.length ? (
        <Section
          id="collections"
          title="Your collections"
          icon={LibraryBig}
          index={position}
          action={home.collections.length > 1 ? <ArrangeCollectionsButton collections={categories} /> : null}
        >
          <ul aria-label="Your collections" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {home.collections.map((collection) => (
              <li key={collection.id} className="min-w-0"><CollectionCard collection={collection} /></li>
            ))}
          </ul>
        </Section>
      ) : null,
    tasks: (position) =>
      hasEntries ? (
        <Section id="tasks" title="Upcoming tasks" icon={CalendarClock} index={position}>
          <HomeTasks upcoming={home.tasks} favorited={home.favoriteTasks} />
        </Section>
      ) : null,
    quickNotes: (position) => (
      <Section id="quick-notes" title="Quick Notes" icon={NotebookPen} index={position}>
        <QuickNotesPanel notes={quickNotes} />
      </Section>
    ),
    myDay: (position) => (
      <Section
        id="my-day"
        title="My Day"
        icon={Sun}
        index={position}
        action={
          <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 px-3">
            <Link href="/tasks">
              Open To Do
              <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          </Button>
        }
      >
        <HomeMyDay tasks={myDay.tasks} lists={myDay.lists} />
      </Section>
    ),
  };

  const gettingStarted = !hasEntries ? <GettingStarted home={home} index={index++} /> : null;
  const nodes: Partial<Record<HomeSectionId, ReactNode>> = {};
  for (const section of preferences.homeSections) {
    const node = builders[section.id](index);
    if (!node) continue;
    nodes[section.id] = node;
    if (!section.hidden) index += 1;
  }

  return (
    <EntranceScope>
      <HomeCustomizeProvider>
        <FlashyScope flashy={flashy} style={preferences.homeStyle}>
        {flashy ? (
          <FlashyHero home={home} hub={hub} {...heroCopy(home, preferences.homeGreeting)} />
        ) : (
          <Hero home={home} greeting={preferences.homeGreeting} hub={hub} />
        )}

        {gettingStarted}

        <HomeSections
          layout={preferences.homeSections}
          nodes={nodes}
          greeting={preferences.homeGreeting}
          defaultGreeting={defaultGreeting(home)}
          featured={chosen}
          featuredTitle={home.featured?.entry.title ?? null}
          featuredMissing={featuredMissing}
          fan={home.fan}
          collections={home.collections.map(({ id, name, icon, coverCount }) => ({
            id,
            name,
            icon: <CollectionIcon icon={icon} className="size-3.5" />,
            coverCount,
          }))}
          homeStyle={preferences.homeStyle}
          wall={preferences.homeWall}
          wallPicks={home.wallPicks}
          widgets={preferences.homeWidgets}
          quote={preferences.homeQuote}
          ambient={preferences.homeAmbient}
        />

        {preferences.slimMode ? null : (
        <div className={cn(INNER, "max-w-2xl pt-2 pb-10 md:pb-12")}>
          <Link
            href="/achievements"
            prefetch={false}
            className="trophy-door"
            style={{ "--fill": `${Math.round((earnedCount / ACHIEVEMENTS.length) * 100)}%` } as CSSProperties}
          >
            <span aria-hidden className="trophy-door-sweep" />
            <span aria-hidden className="trophy-door-niche">
              <AchievementBadge achievement={{ icon: "Medal", group: "Discovery" }} earned={earnedCount > 0} size={52} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="trophy-door-kicker">Trophy Room</span>
              <span className="block text-lg font-semibold tracking-tight">Achievements</span>
              <span className="trophy-door-sub">
                {earnedCount} of {ACHIEVEMENTS.length} medals in your cabinet
              </span>
            </span>
            <span aria-hidden className="trophy-door-cta">
              Enter
              <ArrowRight className="size-4" />
            </span>
            <span aria-hidden className="trophy-door-sill" />
          </Link>
        </div>
        )}
        </FlashyScope>
      </HomeCustomizeProvider>
    </EntranceScope>
  );
}
