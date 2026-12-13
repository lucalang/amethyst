import {
  Award,
  Backpack,
  BookMarked,
  Clapperboard,
  Clover,
  Crown,
  Disc3,
  FlaskConical,
  Gamepad2,
  History,
  Hourglass,
  House,
  KeyRound,
  LayoutDashboard,
  LibraryBig,
  ListChecks,
  Megaphone,
  PackageOpen,
  Palette,
  ScrollText,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  StickyNote,
  Store,
  Trash2,
  Trophy,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { slimHides } from "@/lib/slim";

/**
 * Destinations that can be pinned as favorites (Customization → Navigation). Ids are stored as
 * "page:<id>"; never rename them. Collections are pinned as "collection:<uuid>". A new page only
 * needs an entry here. Pins that no longer resolve (a deleted collection, an area hidden by Slim
 * Amethyst, an admin page without permission) are skipped wherever favorites are shown.
 */
export type NavPage = { id: string; label: string; href: string; icon: LucideIcon; group: NavGroup; adminOnly?: boolean };
export type NavGroup = "Main" | "Library" | "Arcade" | "Shop" | "Explore" | "Account" | "Administration";
export const NAV_GROUPS: readonly NavGroup[] = ["Main", "Library", "Arcade", "Shop", "Explore", "Account", "Administration"];

export const NAV_PAGES: readonly NavPage[] = [
  { id: "home", label: "Home", href: "/", icon: House, group: "Main" },
  { id: "archive", label: "Archive", href: "/collections", icon: LibraryBig, group: "Main" },
  { id: "todo", label: "To Do", href: "/tasks", icon: ListChecks, group: "Main" },
  { id: "arcade", label: "Arcade", href: "/arcade", icon: Gamepad2, group: "Main" },
  { id: "shop", label: "Shop", href: "/shop", icon: Store, group: "Main" },
  { id: "notes", label: "Quick Notes", href: "/notes", icon: StickyNote, group: "Library" },
  { id: "collection-index", label: "Index", href: "/collection-index", icon: BookMarked, group: "Library" },
  { id: "inventory", label: "Inventory", href: "/inventory", icon: Backpack, group: "Library" },
  { id: "recently-deleted", label: "Recently Deleted", href: "/recently-deleted", icon: Trash2, group: "Library" },
  { id: "season", label: "Season Pass", href: "/arcade/season", icon: Crown, group: "Arcade" },
  { id: "quests", label: "Quests", href: "/arcade/season?tab=quests", icon: ScrollText, group: "Arcade" },
  { id: "leaderboards", label: "Leaderboards", href: "/arcade/leaderboards", icon: Trophy, group: "Arcade" },
  { id: "throne-room", label: "Throne Room", href: "/arcade/throne-room", icon: Crown, group: "Arcade" },
  { id: "achievements", label: "Achievements", href: "/achievements", icon: Award, group: "Arcade" },
  { id: "cosmetics", label: "Cosmetics", href: "/shop/cosmetics", icon: Palette, group: "Shop" },
  { id: "cases", label: "Cases", href: "/shop/cases", icon: PackageOpen, group: "Shop" },
  { id: "boosters", label: "Boosters", href: "/shop/boosters", icon: Clover, group: "Shop" },
  { id: "time-machine", label: "Time Machine", href: "/time-machine", icon: Hourglass, group: "Explore" },
  { id: "tour", label: "The Tour", href: "/tour", icon: Clapperboard, group: "Explore" },
  { id: "version-history", label: "Version History", href: "/version-history", icon: History, group: "Explore" },
  { id: "whats-new", label: "What’s New", href: "/whats-new", icon: Megaphone, group: "Explore" },
  { id: "spin-wheel", label: "Spin Wheel", href: "/spin-wheel", icon: Disc3, group: "Explore" },
  { id: "lab", label: "The Lab", href: "/lab", icon: FlaskConical, group: "Explore" },
  { id: "vault", label: "The Vault", href: "/vault", icon: KeyRound, group: "Explore" },
  { id: "profile", label: "My Profile", href: "/profile", icon: UserRound, group: "Account" },
  { id: "customization", label: "Customization", href: "/customization/profile", icon: SlidersHorizontal, group: "Account" },
  { id: "settings", label: "Settings", href: "/settings", icon: Settings, group: "Account" },
  { id: "admin-dashboard", label: "Admin Dashboard", href: "/admin-dashboard", icon: LayoutDashboard, group: "Administration", adminOnly: true },
  { id: "code-admin", label: "Code Admin", href: "/admin", icon: ShieldCheck, group: "Administration", adminOnly: true },
];

export const pagePinId = (id: string) => `page:${id}`;
export const collectionPinId = (id: string) => `collection:${id}`;

export type PinContext = { slim: boolean; admin: boolean };

/** Pages this account can pin right now. */
export function availablePages({ slim, admin }: PinContext): NavPage[] {
  return NAV_PAGES.filter((page) => (admin || !page.adminOnly) && !(slim && slimHides(page.href)));
}

export type ResolvedPin =
  | { kind: "page"; id: string; label: string; href: string; icon: LucideIcon }
  | { kind: "collection"; id: string; collectionId: string; label: string; href: string; icon: string | null; accent: string | null };

/** Saved pins that still resolve, in order. */
export function resolvePins(
  pins: readonly string[],
  collections: readonly { id: string; name: string; slug?: string | null; icon?: string | null; accent_color?: string | null }[],
  context: PinContext,
): ResolvedPin[] {
  const pages = new Map(availablePages(context).map((page) => [pagePinId(page.id), page]));
  const byId = new Map(collections.map((collection) => [collectionPinId(collection.id), collection]));
  return pins.flatMap((pin): ResolvedPin[] => {
    const page = pages.get(pin);
    if (page) return [{ kind: "page", id: pin, label: page.label, href: page.href, icon: page.icon }];
    const collection = byId.get(pin);
    if (collection) {
      return [{
        kind: "collection",
        id: pin,
        collectionId: collection.id,
        label: collection.name,
        href: `/collections/${encodeURIComponent(collection.slug || collection.id)}`,
        icon: collection.icon ?? null,
        accent: collection.accent_color ?? null,
      }];
    }
    return [];
  });
}

/** Whether a pin points at the current page (query strings are ignored, Home matches only itself). */
export function pinActive(pathname: string, href: string): boolean {
  const path = href.split(/[?#]/)[0];
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}
