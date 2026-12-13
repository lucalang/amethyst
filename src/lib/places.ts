import {
  Award,
  BarChart3,
  Bomb,
  Castle,
  BookOpen,
  CalendarDays,
  Coins,
  Crown,
  Dices,
  FlaskConical,
  Gamepad2,
  KeyRound,
  LayoutTemplate,
  ListChecks,
  Rocket,
  ScrollText,
  Settings,
  ShoppingBag,
  Star,
  Sun,
  Swords,
  Triangle,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { ARCADE_GAMES } from "@/lib/arcade";
import { LAB_EXPERIMENTS } from "@/lib/lab";
import { GUESS_THE_MODES } from "@/lib/minigames/guess-the";
import { NAV_PAGES, type NavGroup } from "@/lib/nav-pins";
import type { PlaceArea } from "@/lib/palette";
import { slimHides } from "@/lib/slim";
import { SMART_VIEWS } from "@/lib/tasks/model";


export type Place = {
  id: string;
  label: string;
  href: string;
  area: PlaceArea;
  icon: LucideIcon;
  /** Shown next to the name, e.g. "Arcade" or "Shop". */
  detail?: string;
  /** Extra words that should find it. */
  keywords?: string;
  /** Listed before typing. */
  primary?: boolean;
  adminOnly?: boolean;
};

const AREA_OF_GROUP: Record<NavGroup, PlaceArea> = {
  Main: "archive",
  Library: "archive",
  Arcade: "arcade",
  Shop: "shop",
  Explore: "explore",
  Account: "account",
  Administration: "admin",
};
const MAIN_AREAS: Record<string, PlaceArea> = { home: "archive", archive: "archive", todo: "todo", arcade: "arcade", shop: "shop" };

/** Settings, Customization and Stats sections (the same pages as their section navigation). */
const ACCOUNT_SECTIONS: [string, string, string?][] = [
  ["/settings", "General settings", "preferences"],
  ["/settings/password", "Change password", "security"],
  ["/customization/profile", "Profile customization", "avatar badge title"],
  ["/customization/themes", "Themes", "colors"],
  ["/customization/frames", "Artwork frames"],
  ["/customization/appearance", "Appearance", "motion density cards"],
  ["/customization/navigation", "Navigation and favorites", "pins dock"],
  ["/customization/looks", "Appearance profiles", "looks"],
  ["/settings/editor", "Editor settings", "notes font"],
  ["/settings/shortcuts", "Keyboard shortcuts", "keys"],
  ["/settings/command-palette", "Command palette settings", "search quick switcher"],
  ["/settings/collections", "Collection settings"],
  ["/settings/data", "Import and export", "backup download upload csv json spreadsheet"],
  ["/settings/templates", "Templates"],
  ["/settings/labels", "Labels", "categories tags"],
  ["/stats/user", "My stats", "statistics"],
  ["/stats/minigames", "Minigame stats", "statistics 2048 flutter snake lifetime"],
  ["/stats/gambling", "Gambling stats", "statistics casino slots towers mines crash plinko coins leaderboard"],
  ["/stats/other", "Amethyst Stats", "statistics"],
  ["/settings/other", "Other settings", "cutscenes"],
];

const ARCADE_PLACES: [string, string, LucideIcon, string?][] = [
  ["/arcade/wagers", "Wagers", Swords, "bets duel"],
  ["/arcade/tournaments", "Tournaments", Trophy, "compete"],
  ["/arcade/slots", "Coin Slots", Coins, "slot machine gambling"],
  ["/arcade/plinko", "Plinko", Triangle, "gambling pegs drop"],
  ["/arcade/crash", "Crash", Rocket, "gambling rocket multiplier"],
  ["/arcade/mines", "Mines", Bomb, "gambling minefield gems"],
  ["/arcade/towers", "Towers", Castle, "gambling tower climb floors traps"],
  ["/arcade?shelf=gambling", "Gambling", Dices, "casino coin games"],
];

const TODO_ICONS: Record<string, LucideIcon> = { "my-day": Sun, important: Star, planned: CalendarDays };

function buildPlaces(): Place[] {
  const places: Place[] = NAV_PAGES.map((page) => ({
    id: `page:${page.id}`,
    label: page.label,
    href: page.href,
    area: page.group === "Main" ? (MAIN_AREAS[page.id] ?? "archive") : AREA_OF_GROUP[page.group],
    icon: page.icon,
    detail: page.group === "Main" ? undefined : page.group === "Account" ? "Account" : page.group,
    primary: page.group === "Main",
    adminOnly: page.adminOnly,
  }));
  const known = new Set(places.map((place) => place.href));
  const add = (place: Place) => {
    if (known.has(place.href)) return;
    known.add(place.href);
    places.push(place);
  };

  // Listed by their own names even where the address is shared (My Day is To Do's start page).
  for (const view of SMART_VIEWS) {
    const href = view.slug ? `/tasks/${view.slug}` : "/tasks";
    known.add(href);
    places.push({ id: `todo:${view.id}`, label: view.label, href, area: "todo", icon: TODO_ICONS[view.id] ?? ListChecks, detail: "To Do" });
  }
  for (const [href, label, icon, keywords] of ARCADE_PLACES) add({ id: `arcade:${href}`, label, href, area: "arcade", icon, detail: "Arcade", keywords });
  for (const game of ARCADE_GAMES) {
    add({ id: `game:${game.id}`, label: game.title, href: game.href, area: "arcade", icon: Gamepad2, detail: "Arcade game", keywords: "play game" });
    add({ id: `game-shop:${game.id}`, label: `${game.title} shop`, href: `${game.href}/shop`, area: "arcade", icon: ShoppingBag, detail: "Arcade", keywords: "skins cosmetics buy" });
  }
  for (const mode of GUESS_THE_MODES) add({ id: `guess:${mode.id}`, label: mode.title, href: mode.href, area: "arcade", icon: Gamepad2, detail: "Guess The", keywords: "play game" });
  add({ id: "arcade:blank-atlas-questions", label: "Blank Atlas questions", href: "/arcade/blank-atlas/questions", area: "arcade", icon: ScrollText, detail: "Arcade" });
  add({ id: "arcade:the-ascent-questions", label: "The Ascent questions", href: "/arcade/the-ascent/questions", area: "arcade", icon: ScrollText, detail: "Arcade" });
  for (const experiment of LAB_EXPERIMENTS) {
    add({ id: `lab:${experiment.id}`, label: experiment.title, href: `/lab/${experiment.id}`, area: "explore", icon: FlaskConical, detail: "The Lab", keywords: experiment.tags.join(" ") });
  }
  for (const [href, label, keywords] of ACCOUNT_SECTIONS) {
    const stats = href.startsWith("/stats");
    add({ id: `account:${href}`, label, href, area: "account", icon: stats ? BarChart3 : href.startsWith("/customization") ? LayoutTemplate : Settings, detail: stats ? "Stats" : "Settings", keywords });
  }
  // Pages that only exist as links elsewhere.
  add({ id: "explore:start", label: "Getting started", href: "/start", area: "explore", icon: BookOpen, detail: "Explore", keywords: "welcome intro" });
  add({ id: "arcade:season-rewards", label: "Season rewards", href: "/arcade/season", area: "arcade", icon: Crown, detail: "Arcade" });
  add({ id: "arcade:achievements", label: "Achievements", href: "/achievements", area: "arcade", icon: Award, detail: "Arcade" });
  add({ id: "explore:vault", label: "The Vault", href: "/vault", area: "explore", icon: KeyRound, detail: "Explore", keywords: "secret codes" });
  return places;
}

export const PLACES: readonly Place[] = buildPlaces();

/** Places this account can open right now, without the areas the person hid. */
export function availablePlaces({ slim, admin, hiddenAreas }: { slim: boolean; admin: boolean; hiddenAreas: ReadonlySet<PlaceArea> }): Place[] {
  return PLACES.filter((place) => (admin || (!place.adminOnly && place.area !== "admin")) && !(slim && slimHides(place.href)) && !hiddenAreas.has(place.area));
}
