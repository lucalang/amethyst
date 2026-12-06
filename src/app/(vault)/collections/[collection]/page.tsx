import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CollectionActions } from "@/components/categories/collection-actions";
import { CollectionIcon } from "@/components/categories/collection-icon";
import { Plus } from "lucide-react";
import { PageContainer } from "@/components/layout/app-shell";
import { EntranceScope } from "@/components/layout/entrance-scope";
import { LibraryControls } from "@/components/media/library-controls";
import { CollectionLayoutProvider } from "@/components/media/collection-layout";
import { LibraryCount, LibraryQuickProgress, LibraryResults, LibrarySearchProvider, LibraryTitle } from "@/components/media/library-view";
import { LibraryBulkBar, LibrarySelectionProvider } from "@/components/media/library-selection";
import { EntryActionsProvider } from "@/components/media/entry-actions-sheet";
import { RandomPickButton } from "@/components/media/random-pick";
import { MediaImage } from "@/components/media/media-image";
import { ShowcaseButton, ShowcaseProvider } from "@/components/showcase/showcase-provider";
import { CollectionFilmButton } from "@/components/showcase/collection-film";
import { Button } from "@/components/ui/button";
import { accentStyle, readCollectionIdentity } from "@/lib/collection-identity";
import "@/components/categories/collection-identity.css";
import { cn } from "@/lib/utils";
import { loadCollection, loadCollections } from "@/lib/data/collections";
import { collectionPath } from "@/lib/collections";
import { CATEGORY_PARAM } from "@/lib/categories";
import { hasViewParams, readDefaultView, UNFILTERED_VIEW, VIEW_PARAM } from "@/lib/default-view";
import { loadCategories } from "@/lib/data/categories";
import { loadLibrary } from "@/lib/data/library";
import { loadSavedFilters } from "@/lib/data/saved-filters";
import { loadPreferences } from "@/lib/data/preferences";
import { loadViewerPresets } from "@/lib/data/viewer-presets";
import { measureServer } from "@/lib/data/timing";
import { librarySearchSchema } from "@/lib/progress/library";
import { requireUser } from "@/lib/supabase/auth";

type Props = {
  params: Promise<{ collection: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const collection = await loadCollection(await requireUser(), (await params).collection);
  return { title: collection?.name ?? "Not found" };
}

export default async function LibraryPage({ params, searchParams }: Props) {
  const [{ collection: slug }, query] = await Promise.all([params, searchParams]);
  const ctx = await measureServer("collection.auth", requireUser);
  // These don't depend on the collection, so they overlap its lookup.
  const preferenceRead = measureServer("collection.preferences", () => loadPreferences(ctx));
  const presetRead = measureServer("collection.viewer-presets", () => loadViewerPresets(ctx));
  presetRead.catch(() => {});
  const collection = await measureServer("collection.resolve", () => loadCollection(ctx, slug));
  if (!collection) notFound();
  const path = collectionPath(collection);
  if (slug !== collection.slug) {
    const preserved = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string") preserved.set(key, value);
      else if (Array.isArray(value)) for (const item of value) preserved.append(key, item);
    }
    redirect(`${path}${preserved.size ? `?${preserved}` : ""}`);
  }
  // Opened without filters in the address: show the collection's default view, if it has one.
  const storedView = readDefaultView(collection.default_view);
  const usesDefault = storedView !== null && !hasViewParams(query);
  const search = librarySearchSchema.parse(
    usesDefault
      ? { status: storedView.status, sort: storedView.sort, categories: storedView.labelIds.join(",") }
      : { q: typeof query.q === "string" ? query.q : undefined, status: query.status, sort: query.sort, categories: query[CATEGORY_PARAM] },
  );
  const [library, categories, preferences, viewerPresets, savedFilters, collections] = await Promise.all([
    measureServer("collection.library", () => loadLibrary(ctx, collection.id)),
    measureServer("collection.categories", () => loadCategories(ctx, collection.id)),
    preferenceRead,
    presetRead,
    // A failed read only hides the saved filters; the library still loads.
    measureServer("collection.saved-filters", () => loadSavedFilters(ctx, collection.id)).catch(() => []),
    loadCollections(ctx),
  ]);
  // Ignore ids of labels deleted since the link was made.
  search.categories = search.categories.filter((id) => categories.some((category) => category.id === id));
  const defaultView = readDefaultView(collection.default_view, new Set(categories.map((category) => category.id)));
  const labelNames = Object.fromEntries(categories.map((category) => [category.id, category.name]));
  const display = { title: preferences.cardTitle, labels: preferences.cardLabels, progress: preferences.cardProgress };
  const accent = accentStyle(collection.accent_color);
  const banner = collection.banner_url;
  const identity = readCollectionIdentity(collection.identity);

  const icon = (
    <span
      aria-hidden
      className={cn(
        "collection-icon grid shrink-0 place-items-center rounded-xl border",
        banner ? "size-12 shadow-[0_12px_28px_-10px_rgb(var(--shadow-rgb)/0.85)] backdrop-blur-md md:size-13" : "mt-0.5 size-12",
        accent
          ? cn(
              "border-[var(--ca-line)] text-[var(--ca)]",
              banner ? "bg-[color-mix(in_srgb,var(--background)_68%,var(--ca-soft))] shadow-[0_0_24px_-6px_var(--ca-glow)]" : "bg-[var(--ca-soft)]",
            )
          : cn("border-amethyst/30 text-amethyst", banner ? "bg-background/72 shadow-[0_0_24px_-6px_rgb(var(--accent-rgb)/0.45)]" : "bg-amethyst/[0.07]"),
      )}
    >
      <CollectionIcon icon={collection.icon} className="size-5 md:size-5.5" strokeWidth={1.75} />
    </span>
  );
  const eyebrow = (
    <p className={cn("flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs", banner ? "text-foreground/80" : "text-muted-foreground")}>
      <span className={cn("font-semibold tracking-[0.08em]", accent ? "text-[var(--ca)]" : "text-amethyst")}>Collection</span>
      <span className="border-l border-white/[0.2] pl-2.5">
        <LibraryCount />
      </span>
    </p>
  );
  const title = (
    <h1 id="library-heading" className="mt-1 text-2xl leading-tight font-semibold tracking-tight break-words md:text-3xl lg:text-[2.1rem]">
      <LibraryTitle name={collection.name} />
    </h1>
  );
  const description = collection.description ? (
    <p className="max-w-[68ch] text-sm leading-6 whitespace-pre-line break-words text-foreground/75">{collection.description}</p>
  ) : null;
  const actions = (overlay: boolean) => (
    <>
      <Button asChild className="h-10 flex-1 gap-2 px-4 shadow-[0_12px_28px_-12px_rgb(var(--accent-rgb)/0.75)] sm:flex-none">
        <Link href={`${path}/new`}>
          <Plus aria-hidden /> New entry
        </Link>
      </Button>
      <CollectionActions collection={collection} entryCount={library.length} className={cn("size-10", overlay && "border-white/15 bg-background/70 backdrop-blur-md hover:bg-background/85")} />
      <RandomPickButton
        collectionId={collection.id}
        categories={categories}
        className={cn(overlay && "border-white/15 bg-background/70 backdrop-blur-md hover:bg-background/85")}
      />
      <ShowcaseButton className={cn("h-10 gap-2 px-3.5", overlay && "border-white/15 bg-background/70 backdrop-blur-md hover:bg-background/85")} />
      <CollectionFilmButton
        key={collection.id}
        name={collection.name}
        description={collection.description}
        accent={collection.accent_color}
        icon={<CollectionIcon icon={collection.icon} strokeWidth={1.75} />}
        labelNames={labelNames}
        className={cn("h-10 gap-2 px-3.5", overlay && "border-white/15 bg-background/70 backdrop-blur-md hover:bg-background/85")}
      />
    </>
  );

  return (
    <EntranceScope>
      <PageContainer>
        <LibrarySearchProvider library={library} search={search} defaultView={usesDefault ? defaultView : null}>
          <LibrarySelectionProvider key={collection.id}>
          <LibraryQuickProgress>
          <CollectionLayoutProvider collectionId={collection.id} initial={collection.layout}>
          <ShowcaseProvider name={collection.name} viewerPresets={viewerPresets} icon={<CollectionIcon icon={collection.icon} strokeWidth={1.75} />}>
          <EntryActionsProvider collectionId={collection.id} collections={collections.map((item) => ({ id: item.id, name: item.name }))}>
          <section
            aria-labelledby="library-heading"
            className="collection-identity"
            data-backdrop={identity.backdrop}
            data-trim={identity.trim}
            // The accent scope covers the whole collection so trims on covers use the collection's colour too.
            style={identity.trim !== "none" ? accent : undefined}
          >
            {identity.backdrop !== "none" ? <div aria-hidden className="collection-backdrop" style={accent} /> : null}
            {banner ? (
              <header className="collection-head collection-head--banner scroll-fade enter enter-soft mb-6" style={accent}>
                <div
                  className={cn(
                    "relative overflow-hidden rounded-xl border bg-surface",
                    accent
                      ? "border-[var(--ca-line)] shadow-[0_28px_68px_-36px_var(--ca-glow),0_18px_40px_-24px_rgb(var(--shadow-rgb)/calc(0.9*var(--shadow-alpha)))]"
                      : "border-white/[0.1] shadow-[0_28px_68px_-36px_rgb(var(--accent-rgb)/0.45),0_18px_40px_-24px_rgb(var(--shadow-rgb)/calc(0.9*var(--shadow-alpha)))]",
                  )}
                >
                  <div className="relative h-48 sm:h-60 md:h-72 lg:h-80">
                    <MediaImage src={banner} alt="" sizes="100vw" priority className="object-[50%_32%]" />
                    <div aria-hidden className="absolute inset-0 bg-[radial-gradient(65%_90%_at_10%_100%,var(--ca-soft,rgb(var(--accent-rgb)/0.22)),transparent_70%)]" />
                    <div aria-hidden className="absolute inset-0 bg-linear-to-t from-black/92 via-black/42 via-48% to-black/10" />
                    <div
                      aria-hidden
                      className={cn(
                        "absolute inset-x-0 bottom-0 h-[2px] opacity-85",
                        accent
                          ? "bg-linear-to-r from-[var(--ca)] via-[var(--ca)]/55 to-transparent"
                          : "bg-linear-to-r from-amethyst via-amethyst/55 to-transparent",
                      )}
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-4 sm:p-5 md:p-6">
                      <div className="flex min-w-0 items-end gap-3.5 [text-shadow:0_2px_16px_rgb(0_0_0/0.75)] md:gap-4">
                        {icon}
                        <div className="min-w-0">
                          {eyebrow}
                          {title}
                        </div>
                      </div>
                      <div className="enter hidden shrink-0 items-center gap-2 sm:flex" style={{ "--enter-index": 1 } as React.CSSProperties}>
                        {actions(true)}
                      </div>
                    </div>
                  </div>
                  {description || true ? (
                    <div
                      className={cn(
                        " border-t border-white/[0.07] bg-[linear-gradient(90deg,var(--ca-soft,rgb(var(--accent-rgb)/0.07)),transparent_65%)] px-4 py-3 md:px-6",
                        !description && "sm:hidden",
                      )}
                    >
                      {description}
                      <div className={cn("flex items-center gap-2 sm:hidden", description && "mt-3")}>{actions(false)}</div>
                    </div>
                  ) : null}
                </div>
              </header>
            ) : (
              <header className="collection-head scroll-fade mb-6 flex flex-wrap items-center justify-between gap-5 border-b border-white/[0.08] pb-6" style={accent}>
                <div className="enter flex min-w-0 flex-1 basis-full items-start gap-3.5 sm:basis-0">
                  {icon}
                  <div className="min-w-0">
                    {eyebrow}
                    {title}
                    {description ? <div className="mt-2">{description}</div> : null}
                  </div>
                </div>
                <div className="enter flex w-full shrink-0 items-center gap-2 sm:w-auto" style={{ "--enter-index": 1 } as React.CSSProperties}>
                  {actions(false)}
                </div>
              </header>
            )}

            <div className="enter enter-soft mb-8" style={{ "--enter-index": 2 } as React.CSSProperties}>
              <LibraryControls key={collection.id} search={search} label={collection.name} collectionId={collection.id} categories={categories} savedFilters={savedFilters} defaultView={defaultView} />
            </div>

            <LibraryResults
              name={collection.name}
              newHref={`${path}/new`}
              clearHref={defaultView ? `${path}?${VIEW_PARAM}=${UNFILTERED_VIEW}` : path}
              density={preferences.libraryDensity}
              pinStyle={preferences.pinStyle}
              cardStyle={preferences.cardStyle}
              display={display}
              labelNames={labelNames}
            />
          </section>
            <LibraryBulkBar
              collectionId={collection.id}
              collections={collections.map((item) => ({ id: item.id, name: item.name }))}
              categories={categories}
            />
          </EntryActionsProvider>
          </ShowcaseProvider>
          </CollectionLayoutProvider>
          </LibraryQuickProgress>
          </LibrarySelectionProvider>
        </LibrarySearchProvider>
      </PageContainer>
    </EntranceScope>
  );
}
