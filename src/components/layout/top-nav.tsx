"use client";

import { OPEN_PALETTE_EVENT } from "@/lib/shortcuts";
import { CommandPaletteButton } from "./command-palette";
import { openQuickCapture, QuickCaptureButton } from "@/components/capture/quick-capture-dialog";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IntentLink as Link } from "./intent-link";
import { usePathname } from "next/navigation";
import { Award, Backpack, BookMarked, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Clover, Crown, Disc3, FlaskConical, History, Hourglass, Info, KeyRound, LayoutDashboard, LibraryBig, LogIn, LogOut, Megaphone, PackageOpen, Palette, PenLine, ScrollText, Search, Settings, ShieldCheck, StickyNote, Trash2, Trophy, UserPlus, UserRound, Wrench, type LucideIcon } from "lucide-react";
import { ArrangeCollectionsButton } from "@/components/categories/arrange-collections";
import { NewCategoryButton } from "@/components/categories/collection-actions";
import { WhatsNewButton } from "@/components/layout/whats-new";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { accentStyle } from "@/lib/collection-identity";
import { collectionPath, type LibraryCategory } from "@/lib/collections";
import { DESTINATIONS, destinationFor, type DestinationId } from "@/lib/destinations";
import { cn } from "@/lib/utils";
import { useCurrentCollectionId } from "./current-collection";
import { useSettings } from "./settings-context";
import { useSlimMode } from "./slim";
import { slimHides } from "@/lib/slim";
import type { AvatarDecorationId } from "@/lib/cosmetics";
import { ProfileAvatar } from "./profile-avatar";
import { ProfileFlair } from "./profile-flair";
import { BrandMark } from "./brand-mark";
import { FavoritesMenu, MobileDock } from "./favorites-nav";

/** Server-rendered collection icons keyed by collection id. */
type CollectionIcons = Record<string, ReactNode>;

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The signed-in account as shown in the private account menu. */
export type AccountSummary = {
  name: string | null;
  avatarUrl: string | null;
  decoration: AvatarDecorationId | null;
  email: string | null;
  /** Shows the Admin entry; the admin pages and functions check permission themselves. */
  admin?: boolean;
  /** A guest session: Arcade only. */
  guest?: boolean;
};

type ToolGroup = { id: string; label: string; adminOnly?: boolean; links: { href: string; label: string; icon: LucideIcon }[] };

const TOOL_GROUPS: readonly ToolGroup[] = [
  {
    id: "arcade",
    label: "Arcade",
    links: [
      { href: "/arcade/season", label: "Season Pass", icon: Crown },
      { href: "/arcade/season?tab=quests", label: "Quests", icon: ScrollText },
      { href: "/arcade/leaderboards", label: "Leaderboards", icon: Trophy },
      { href: "/achievements", label: "Achievements", icon: Award },
    ],
  },
  {
    id: "library",
    label: "Library",
    links: [
      { href: "/notes", label: "Quick Notes", icon: StickyNote },
      { href: "/collection-index", label: "Index", icon: BookMarked },
      { href: "/inventory", label: "Inventory", icon: Backpack },
      { href: "/recently-deleted", label: "Recently Deleted", icon: Trash2 },
    ],
  },
  {
    id: "shop",
    label: "Shop",
    links: [
      { href: "/shop/cosmetics", label: "Cosmetics", icon: Palette },
      { href: "/shop/cases", label: "Cases", icon: PackageOpen },
      { href: "/shop/boosters", label: "Boosters", icon: Clover },
    ],
  },
  {
    id: "explore",
    label: "Explore",
    links: [
      { href: "/time-machine", label: "Time Machine", icon: Hourglass },
      { href: "/tour", label: "The Tour", icon: Clapperboard },
      { href: "/version-history", label: "Version History", icon: History },
      { href: "/whats-new", label: "What’s New", icon: Megaphone },
    ],
  },
  {
    id: "utilities",
    label: "Utilities",
    links: [
      { href: "/spin-wheel", label: "Spin Wheel", icon: Disc3 },
      { href: "/lab", label: "The Lab", icon: FlaskConical },
      { href: "/vault", label: "The Vault", icon: KeyRound },
    ],
  },
  { id: "administration", label: "Administration", adminOnly: true, links: [{ href: "/admin-dashboard", label: "Dashboard", icon: LayoutDashboard }, { href: "/admin", label: "Code Admin", icon: ShieldCheck }] },
];

/** One-click switcher between the main areas; the current one shows its name. */
function DestinationSwitcher({ current, guest, compact }: { current: DestinationId | null; guest: boolean; compact: boolean }) {
  const slim = useSlimMode();
  const items = guest ? DESTINATIONS.filter((item) => item.id === "arcade") : DESTINATIONS.filter((item) => !(slim && slimHides(item.href)));
  return (
    <nav aria-label="Main areas" className="flex items-center gap-0.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-0.5">
      {items.map(({ id, label, href, icon: Icon }) => {
        const active = id === current;
        return (
          <Link
            key={id}
            href={href}
            title={label}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-muted-foreground transition-[color,background-color,scale] duration-150 outline-none select-none hover:bg-white/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100",
              active && "bg-amethyst/15 text-foreground hover:bg-amethyst/20",
            )}
          >
            <Icon aria-hidden className={cn("size-4 shrink-0", active && "text-amethyst")} />
            <span className={cn(active || guest ? "hidden sm:inline" : compact ? "sr-only 2xl:not-sr-only" : "sr-only xl:not-sr-only")}>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function ToolsPanel({ admin, onBack }: { admin: boolean; onBack: () => void }) {
  const baseId = useId();
  const slim = useSlimMode();
  const backRef = useRef<HTMLDivElement>(null);
  useEffect(() => backRef.current?.focus(), []);
  return (
    <>
      <DropdownMenuItem
        ref={backRef}
        onSelect={(event) => {
          event.preventDefault();
          onBack();
        }}
        className="font-medium"
      >
        <ChevronLeft aria-hidden /> Tools
        <span className="sr-only">, back to account menu</span>
      </DropdownMenuItem>
      {TOOL_GROUPS.filter((group) => admin || !group.adminOnly)
        // In Slim the Arcade group keeps only Achievements, so it's named for what's left.
        .map((group) => (slim ? { ...group, label: group.id === "arcade" ? "Progress" : group.label, links: group.links.filter((link) => !slimHides(link.href)) } : group))
        .filter((group) => group.links.length > 0)
        .map((group) => (
        <DropdownMenuGroup key={group.id} aria-labelledby={`${baseId}-${group.id}`} className="mt-1">
          <DropdownMenuSeparator />
          <DropdownMenuLabel id={`${baseId}-${group.id}`}>{group.label}</DropdownMenuLabel>
          <div className="grid grid-cols-3 gap-1">
            {group.links.map(({ href, label, icon: Icon }) => (
              <DropdownMenuItem key={href} asChild className="min-h-16 flex-col justify-center gap-1.5 px-1 text-center text-xs focus:[&_svg]:translate-x-0">
                <Link href={href}>
                  <Icon aria-hidden className="size-5" /> {label}
                </Link>
              </DropdownMenuItem>
            ))}
          </div>
        </DropdownMenuGroup>
      ))}
    </>
  );
}

/** The Collections dropdown setting: one button showing the current collection, opening a list of all of them. */
function CollectionSwitcher({ collections, currentId, icons }: { collections: LibraryCategory[]; currentId: string | null | undefined; icons: CollectionIcons }) {
  const current = collections.find((item) => item.id === currentId);
  const accent = current ? accentStyle(current.accent_color) : undefined;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          style={accent}
          aria-label={current ? `Collection: ${current.name}. Switch collection` : "Switch collection"}
          className={cn(
            "h-9 max-w-64 gap-2 border px-3 text-sm font-medium",
            current ? (accent ? "border-[var(--ca-line)] bg-[var(--ca-soft)] text-foreground" : "border-amethyst/25 bg-amethyst/10 text-foreground") : "border-transparent text-muted-foreground",
          )}
        >
          <span aria-hidden className={cn("size-3.5 shrink-0", accent ? "text-[var(--ca)]" : "text-amethyst")}>
            {current ? (icons[current.id] ?? <LibraryBig className="size-full" />) : <LibraryBig className="size-full" />}
          </span>
          <span className="truncate">{current?.name ?? "Collections"}</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[70dvh] w-64 overflow-y-auto">
        <DropdownMenuLabel>Collections</DropdownMenuLabel>
        {collections.map((item) => {
          const active = item.id === currentId;
          const itemAccent = accentStyle(item.accent_color);
          return (
            <DropdownMenuItem key={item.id} asChild>
              <Link href={collectionPath(item)} aria-current={active ? "page" : undefined} style={itemAccent}>
                <span aria-hidden className={cn("size-4 shrink-0", itemAccent ? "text-[var(--ca)]" : "text-muted-foreground")}>
                  {icons[item.id] ?? <LibraryBig className="size-full" />}
                </span>
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <Check aria-hidden className={cn("size-4", !active && "invisible")} />
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TopNav({ account, collections, icons = {}, latestChangeId }: { account: AccountSummary; collections: LibraryCategory[]; icons?: CollectionIcons; latestChangeId: string }) {
  const currentId = useCurrentCollectionId(collections);
  const { collectionNav } = useSettings();
  const slim = useSlimMode();
  const pathname = usePathname();
  const area = destinationFor(pathname);
  const seasonActive = isActive(pathname, "/arcade/season");
  const inArchive = area?.id === "archive";
  const guest = Boolean(account.guest);
  const [menuView, setMenuView] = useState<"main" | "tools">("main");
  const toolsRef = useRef<HTMLDivElement>(null);

  return (
    <header className="app-bar sticky top-0 z-40 border-b border-border bg-black/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[88rem] items-center gap-3 px-4 md:gap-6 md:px-6">
        <div className="flex min-w-0 shrink-0 items-center gap-2 md:gap-3">
          <Link href="/" className="shrink-0 rounded-md" aria-label="Amethyst home">
            <BrandMark className="[&>span:last-child]:hidden lg:[&>span:last-child]:inline" />
          </Link>
          <DestinationSwitcher current={area?.id ?? null} guest={guest} compact={inArchive} />
        </div>

        {collectionNav === "dropdown" ? (
          <nav aria-label="Collections" className={cn("hidden min-w-0 flex-1 items-center border-l border-white/[0.08] py-1 pl-4", inArchive && "md:flex")}>
            {collections.length ? <CollectionSwitcher collections={collections} currentId={currentId} icons={icons} /> : null}
          </nav>
        ) : (
        <nav aria-label="Collections" className={cn("collection-nav-strip hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto border-l border-white/[0.08] py-1 pl-4", inArchive && "md:flex")}>
          {collections.map((item) => {
            const href = collectionPath(item);
            const active = item.id === currentId;
            const accent = accentStyle(item.accent_color);
            return (
              <Link
                key={item.id}
                href={href}
                title={item.name}
                aria-current={active ? "page" : undefined}
                style={accent}
                className={cn(
                  "nav-link relative flex h-9 shrink-0 items-center gap-2 rounded-md border border-transparent px-3 text-sm font-medium text-muted-foreground transition-[color,background-color,border-color,scale] duration-200 outline-none select-none hover:border-white/[0.08] hover:bg-white/[0.035] hover:text-foreground focus-visible:text-foreground active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100",
                  active && (accent ? "border-[var(--ca-line)] bg-[var(--ca-soft)] text-foreground" : "border-amethyst/25 bg-amethyst/10 text-foreground"),
                )}
              >
                <span aria-hidden className={cn("size-3.5 shrink-0", accent ? (active ? "text-[var(--ca)]" : "text-[var(--ca)] opacity-75") : active ? "text-amethyst" : "text-muted-foreground/65")}>
                  {icons[item.id] ?? <LibraryBig className="size-full" />}
                </span>
                <span className="max-w-40 truncate">{item.name}</span>
              </Link>
            );
          })}
        </nav>
        )}

        <div className="ml-auto flex items-center gap-2">
          {collections.length > 1 && inArchive ? <ArrangeCollectionsButton collections={collections} compact className="hidden md:inline-flex" /> : null}
          {inArchive ? <NewCategoryButton /> : null}
          {/* Season Pass is part of the Arcade, which Slim Amethyst hides. */}
          {guest || slim ? null : <Link
            href="/arcade/season"
            aria-label="Season Pass"
            aria-current={seasonActive ? "page" : undefined}
            className={cn(
              "group hidden h-9 shrink-0 items-center gap-1.5 rounded-full border border-amber-300/25 bg-gradient-to-r from-amethyst/15 to-amber-300/10 px-2.5 text-sm font-semibold text-amber-100/90 transition-[color,border-color,background-color,scale] duration-150 outline-none select-none hover:border-amber-300/50 hover:text-amber-50 focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 sm:flex sm:px-3",
              seasonActive && "border-amber-300/60 from-amethyst/30 to-amber-300/20 text-amber-50",
            )}
          >
            <Crown aria-hidden className="size-4 text-amber-300 transition-transform duration-200 group-hover:-rotate-12 motion-reduce:transition-none" />
            <span aria-hidden className="hidden sm:inline">Season Pass</span>
          </Link>}
          {/* Phones reach search from the account menu, so the bar stays within narrow screens. */}
          {guest ? null : <QuickCaptureButton className="hidden sm:inline-flex" />}
          {guest ? null : <CommandPaletteButton className="hidden sm:inline-flex" />}
          {guest ? null : <FavoritesMenu collections={collections} icons={icons} admin={Boolean(account.admin)} />}
          <WhatsNewButton latestId={latestChangeId} />

          <DropdownMenu onOpenChange={(open) => open && setMenuView("main")}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Account menu" className="shrink-0">
                <ProfileAvatar name={account.name} src={account.avatarUrl} decoration={account.decoration} className="size-7 text-xs" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={menuView === "tools" ? "w-80 max-w-[calc(100vw-1rem)]" : "w-60"}>
              {guest ? (
                <>
                  <DropdownMenuLabel>
                    <span className="block">Guest</span>
                    <span className="block text-xs font-normal text-muted-foreground">Arcade only, no account</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/register">
                      <UserPlus aria-hidden /> Create account
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/login">
                      <LogIn aria-hidden /> Sign in
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/guest">
                      <Info aria-hidden /> What guests can do
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <form action="/auth/signout" method="post">
                    <DropdownMenuItem asChild>
                      <button type="submit" className="w-full">
                        <LogOut aria-hidden /> End guest session
                      </button>
                    </DropdownMenuItem>
                  </form>
                  <p className="px-2 pb-1 text-[11px] text-muted-foreground">Ending it discards guest coins and scores.</p>
                </>
              ) : menuView === "tools" ? (
                <ToolsPanel
                  admin={Boolean(account.admin)}
                  onBack={() => {
                    setMenuView("main");
                    requestAnimationFrame(() => toolsRef.current?.focus());
                  }}
                />
              ) : (
              <>
              <DropdownMenuLabel className="flex items-center gap-2.5">
                <ProfileAvatar name={account.name} src={account.avatarUrl} decoration={account.decoration} className="size-8 text-xs" />
                <span className="min-w-0">
                  <span className="block truncate">{account.name ?? "Your account"}</span>
                  <ProfileFlair maxVisible={3} className="my-0.5 [--flair-size:11px]" />
                  {account.email ? <span className="block truncate text-xs font-normal text-muted-foreground">{account.email}</span> : null}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  // After the menu has closed, so focus moves into the palette.
                  requestAnimationFrame(() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT)));
                }}
              >
                <Search aria-hidden /> Search and commands
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => requestAnimationFrame(() => openQuickCapture())}>
                <PenLine aria-hidden /> Quick capture
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/profile">
                  <UserRound aria-hidden /> My Profile
                </Link>
              </DropdownMenuItem>
              {DESTINATIONS.filter((d) => d.id !== "shop" && !(slim && slimHides(d.href))).map(({ id, href, label, icon: Icon }) => (
                <DropdownMenuItem key={id} asChild>
                  <Link href={href}>
                    <Icon aria-hidden /> {label}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <Settings aria-hidden /> Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                ref={toolsRef}
                onSelect={(event) => {
                  event.preventDefault();
                  setMenuView("tools");
                }}
              >
                <Wrench aria-hidden /> Tools
                <ChevronRight aria-hidden className="ml-auto" />
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <form action="/auth/signout" method="post">
                <DropdownMenuItem asChild>
                  <button type="submit" className="w-full">
                    <LogOut aria-hidden /> Sign out
                  </button>
                </DropdownMenuItem>
              </form>
              </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}

/** The phone bottom bar the account chose (Customization → Navigation): collection tabs or the favorites dock. */
export function MobileNav({ collections, icons = {}, admin, guest }: { collections: LibraryCategory[]; icons?: CollectionIcons; admin: boolean; guest: boolean }) {
  const { mobileNav } = useSettings();
  if (mobileNav === "dock" && !guest) return <MobileDock collections={collections} icons={icons} admin={admin} />;
  return <MobileTabBar collections={collections} icons={icons} />;
}

export function MobileTabBar({ collections, icons = {} }: { collections: LibraryCategory[]; icons?: CollectionIcons }) {
  const pathname = usePathname();
  const currentId = useCurrentCollectionId(collections);
  const settingsActive = isActive(pathname, "/settings");
  // Collection tabs belong to the Archive; other areas have their own navigation (or none).
  if (destinationFor(pathname)?.id !== "archive") return null;
  return (
    <nav aria-label="Primary" className="glass fixed inset-x-0 bottom-0 z-40 flex border-t border-border pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="collection-nav-strip flex min-w-0 flex-1 overflow-x-auto px-1">
        {collections.map((collection) => {
          const href = collectionPath(collection);
          const active = collection.id === currentId;
          const accent = accentStyle(collection.accent_color);
          return (
            <li key={collection.id} className="w-24 shrink-0">
              <Link
                href={href}
                title={collection.name}
                aria-current={active ? "page" : undefined}
                style={accent}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-medium text-muted-foreground transition-colors",
                  accent ? "active:bg-[var(--ca-soft)]" : "active:bg-amethyst/10",
                  active && (accent ? "text-[var(--ca)]" : "text-amethyst"),
                )}
              >
                <span
                  className={cn(
                    "grid h-7 w-11 place-items-center rounded-md transition-colors",
                    accent && !active && "text-[var(--ca)] opacity-80",
                    active && (accent ? "bg-[var(--ca-soft)] ring-1 ring-[var(--ca-line)]" : "bg-amethyst/15 ring-1 ring-amethyst/25"),
                  )}
                >
                  <span aria-hidden className="size-4">{icons[collection.id] ?? <LibraryBig className="size-full" />}</span>
                </span>
                <span className="w-full truncate px-2">{collection.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link
        href="/settings"
        aria-current={settingsActive ? "page" : undefined}
        className={cn("flex min-h-16 w-20 shrink-0 flex-col items-center justify-center gap-1 border-l border-white/[0.08] text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground", settingsActive && "text-amethyst")}
      >
        <span className={cn("grid h-7 w-11 place-items-center rounded-md", settingsActive && "bg-amethyst/15 ring-1 ring-amethyst/25")}><Settings aria-hidden className="size-4" /></span>
        Settings
      </Link>
    </nav>
  );
}
