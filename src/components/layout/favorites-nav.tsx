"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Ellipsis, House, LibraryBig, Pencil, Settings, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { accentStyle } from "@/lib/collection-identity";
import { collectionPath, type LibraryCategory } from "@/lib/collections";
import { DESTINATIONS } from "@/lib/destinations";
import { pinActive, resolvePins, type ResolvedPin } from "@/lib/nav-pins";
import { slimHides } from "@/lib/slim";
import { cn } from "@/lib/utils";
import { IntentLink as Link } from "./intent-link";
import { useSettings } from "./settings-context";
import { useSlimMode } from "./slim";

type CollectionIcons = Record<string, ReactNode>;

function usePins(collections: LibraryCategory[], admin: boolean) {
  const { navPins } = useSettings();
  const slim = useSlimMode();
  return resolvePins(navPins, collections, { slim, admin });
}

function PinIcon({ pin, icons, className }: { pin: ResolvedPin; icons: CollectionIcons; className?: string }) {
  if (pin.kind === "page") {
    const Icon = pin.icon;
    return <Icon aria-hidden className={className} />;
  }
  return (
    <span aria-hidden className={cn("inline-block", className)}>
      {icons[pin.collectionId] ?? <LibraryBig className="size-full" />}
    </span>
  );
}

const pinStyle = (pin: ResolvedPin) => (pin.kind === "collection" ? accentStyle(pin.accent) : undefined);

/** Top-bar favorites: the first few as icon buttons on wide screens, and all of them in a menu. */
export function FavoritesMenu({ collections, icons = {}, admin }: { collections: LibraryCategory[]; icons?: CollectionIcons; admin: boolean }) {
  const pins = usePins(collections, admin);
  const pathname = usePathname();
  const inline = pins.slice(0, 4);
  return (
    <div className="flex items-center gap-1">
      {inline.length ? (
        <nav aria-label="Favorites" className="hidden items-center gap-0.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-0.5 xl:flex">
          {inline.map((pin) => {
            const active = pinActive(pathname, pin.href);
            const accent = pinStyle(pin);
            return (
              <Link
                key={pin.id}
                href={pin.href}
                title={pin.label}
                aria-label={pin.label}
                aria-current={active ? "page" : undefined}
                style={accent}
                className={cn(
                  "grid size-8 place-items-center rounded-md text-muted-foreground transition-[color,background-color,scale] duration-150 outline-none hover:bg-white/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.94] motion-reduce:transition-none motion-reduce:active:scale-100",
                  accent && "text-[var(--ca)]",
                  active && (accent ? "bg-[var(--ca-soft)]" : "bg-amethyst/15 text-amethyst"),
                )}
              >
                <PinIcon pin={pin} icons={icons} className="size-4" />
              </Link>
            );
          })}
        </nav>
      ) : null}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Favorites" title="Favorites" className="shrink-0 text-muted-foreground hover:text-foreground">
            <Star aria-hidden className={cn("size-4.5", pins.length && "fill-amethyst/30 text-amethyst")} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[70dvh] w-64 overflow-y-auto">
          <DropdownMenuLabel>Favorites</DropdownMenuLabel>
          {pins.length ? (
            pins.map((pin) => {
              const accent = pinStyle(pin);
              return (
                <DropdownMenuItem key={pin.id} asChild>
                  <Link href={pin.href} aria-current={pinActive(pathname, pin.href) ? "page" : undefined} style={accent}>
                    <PinIcon pin={pin} icons={icons} className={cn("size-4 shrink-0", accent && "text-[var(--ca)]")} />
                    <span className="min-w-0 flex-1 truncate">{pin.label}</span>
                  </Link>
                </DropdownMenuItem>
              );
            })
          ) : (
            <p className="px-2 py-1.5 text-xs leading-5 text-muted-foreground">Pin the places you visit most to reach them from here and from the phone dock.</p>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/customization/navigation">
              <Pencil aria-hidden /> {pins.length ? "Edit favorites" : "Choose favorites"}
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Routes where a fixed bottom bar would cover full-screen play or tools. */
const DOCK_HIDDEN = [/^\/arcade\/(?!$|season|leaderboards|tournaments$|wagers$)/, /^\/lab\/./, /^\/vault/, /^\/admin/, /^\/tour/];

function DockLink({ href, label, active, style, children }: { href: string; label: string; active: boolean; style?: CSSProperties; children: ReactNode }) {
  const accent = Boolean(style);
  return (
    <Link
      href={href}
      title={label}
      aria-current={active ? "page" : undefined}
      style={style}
      className={cn(
        "flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium text-muted-foreground transition-colors",
        accent ? "active:bg-[var(--ca-soft)]" : "active:bg-amethyst/10",
        active && (accent ? "text-[var(--ca)]" : "text-amethyst"),
      )}
    >
      <span className={cn("grid h-7 w-11 place-items-center rounded-md transition-colors", accent && !active && "text-[var(--ca)] opacity-85", active && (accent ? "bg-[var(--ca-soft)] ring-1 ring-[var(--ca-line)]" : "bg-amethyst/15 ring-1 ring-amethyst/25"))}>
        {children}
      </span>
      <span className="w-full truncate px-1 text-center">{label}</span>
    </Link>
  );
}

/**
 * The phone dock (Customization → Navigation): Home, your first favorites and More, on every
 * page except full-screen play. More holds every favorite, the main areas, your collections
 * and Settings, so nothing essential is ever out of reach.
 */
export function MobileDock({ collections, icons = {}, admin }: { collections: LibraryCategory[]; icons?: CollectionIcons; admin: boolean }) {
  const pathname = usePathname();
  const slim = useSlimMode();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const pins = usePins(collections, admin).filter((pin) => pin.href !== "/");
  if (DOCK_HIDDEN.some((pattern) => pattern.test(pathname))) return null;
  const docked = pins.slice(0, 3);
  const areas = DESTINATIONS.filter((item) => !(slim && slimHides(item.href)));
  // Without favorites the dock offers the main areas, so it is never empty.
  const fallback = docked.length ? [] : areas.slice(0, 3);
  return (
    <>
      <nav aria-label="Primary" className="glass fixed inset-x-0 bottom-0 z-40 flex border-t border-border px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
        <DockLink href="/" label="Home" active={pathname === "/"}>
          <House aria-hidden className="size-4" />
        </DockLink>
        {docked.map((pin) => (
          <DockLink key={pin.id} href={pin.href} label={pin.label} active={pinActive(pathname, pin.href)} style={pinStyle(pin)}>
            <PinIcon pin={pin} icons={icons} className="size-4" />
          </DockLink>
        ))}
        {fallback.map(({ id, href, label, icon: Icon }) => (
          <DockLink key={id} href={href} label={label} active={pinActive(pathname, href)}>
            <Icon aria-hidden className="size-4" />
          </DockLink>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-amethyst/10"
        >
          <span className="grid h-7 w-11 place-items-center rounded-md">
            <Ellipsis aria-hidden className="size-4" />
          </span>
          More
        </button>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))] md:hidden">
          <SheetHeader className="pb-2">
            <SheetTitle>Go to</SheetTitle>
            <SheetDescription className="sr-only">Favorites, main areas, collections and settings.</SheetDescription>
          </SheetHeader>
          <div className="space-y-5 px-4">
            {pins.length ? (
              <SheetGroup title="Favorites">
                {pins.map((pin) => (
                  <SheetTile onNavigate={close} key={pin.id} href={pin.href} label={pin.label} active={pinActive(pathname, pin.href)} style={pinStyle(pin)}>
                    <PinIcon pin={pin} icons={icons} className="size-5" />
                  </SheetTile>
                ))}
              </SheetGroup>
            ) : null}
            <SheetGroup title="Main areas">
              <SheetTile onNavigate={close} href="/" label="Home" active={pathname === "/"}>
                <House aria-hidden className="size-5" />
              </SheetTile>
              {areas.map(({ id, href, label, icon: Icon }) => (
                <SheetTile onNavigate={close} key={id} href={href} label={label} active={pinActive(pathname, href)}>
                  <Icon aria-hidden className="size-5" />
                </SheetTile>
              ))}
              <SheetTile onNavigate={close} href="/settings" label="Settings" active={pinActive(pathname, "/settings")}>
                <Settings aria-hidden className="size-5" />
              </SheetTile>
            </SheetGroup>
            {collections.length ? (
              <SheetGroup title="Collections">
                {collections.map((collection) => {
                  const href = collectionPath(collection);
                  return (
                    <SheetTile onNavigate={close} key={collection.id} href={href} label={collection.name} active={pinActive(pathname, href)} style={accentStyle(collection.accent_color)}>
                      <span aria-hidden className="size-5">{icons[collection.id] ?? <LibraryBig className="size-full" />}</span>
                    </SheetTile>
                  );
                })}
              </SheetGroup>
            ) : null}
            <Link href="/customization/navigation" onClick={close} className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/[0.12] py-3 text-sm text-muted-foreground">
              <Pencil aria-hidden className="size-4" /> Edit favorites
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function SheetGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-2 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">{title}</h3>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">{children}</ul>
    </section>
  );
}

function SheetTile({ href, label, active, style, onNavigate, children }: { href: string; label: string; active: boolean; style?: CSSProperties; onNavigate: () => void; children: ReactNode }) {
  const accent = Boolean(style);
  return (
    <li className="min-w-0">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        style={style}
        onClick={onNavigate}
        className={cn(
          "flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl border px-1 text-center text-xs font-medium transition-colors",
          active ? (accent ? "border-[var(--ca-line)] bg-[var(--ca-soft)]" : "border-amethyst/40 bg-amethyst/15") : "border-white/[0.07] bg-white/[0.03] active:bg-amethyst/10",
          accent ? "[&>svg]:text-[var(--ca)] [&>span:first-child]:text-[var(--ca)]" : "[&>svg]:text-amethyst [&>span:first-child]:text-amethyst",
        )}
      >
        {children}
        <span className="line-clamp-2 w-full break-words">{label}</span>
      </Link>
    </li>
  );
}
