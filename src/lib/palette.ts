/** What the command palette can list; each can be turned off in Settings → Command palette. */
export const PALETTE_SOURCES = ["recent", "commands", "entries", "collections", "places", "notes", "lists", "tasks", "settings"] as const;
export type PaletteSource = (typeof PALETTE_SOURCES)[number];

/** Parts of the app the palette's places come from; each can be hidden too. */
export const PLACE_AREAS = ["archive", "todo", "arcade", "shop", "explore", "account", "admin"] as const;
export type PlaceArea = (typeof PLACE_AREAS)[number];

export const PLACE_AREA_LABELS: Record<PlaceArea, { title: string; description: string }> = {
  archive: { title: "Archive", description: "Collections overview, Quick Notes, Index, Inventory, Recently deleted, Time Machine" },
  todo: { title: "To Do", description: "My Day, Important, Planned" },
  arcade: { title: "Arcade", description: "Every game and its shop, Wagers, Tournaments, Season Pass, Quests, Slots, Leaderboards, Achievements" },
  shop: { title: "Shop", description: "Cosmetics, Cases, Boosters" },
  explore: { title: "Explore", description: "What’s New, Version History, The Tour, The Lab and its experiments, Spin Wheel, The Vault" },
  account: { title: "Settings and account", description: "Every settings and customization section, your profile" },
  admin: { title: "Administration", description: "Admin Dashboard and Code Admin" },
};

/** Stored ids of hidden palette parts: "source:<source>" or "area:<area>". */
export const PALETTE_HIDDEN_IDS = [...PALETTE_SOURCES.map((source) => `source:${source}` as const), ...PLACE_AREAS.map((area) => `area:${area}` as const)];
export type PaletteHiddenId = (typeof PALETTE_HIDDEN_IDS)[number];

/** Results the command palette gets from the server (pages, collections and commands are local). */
export type PaletteResults = {
  entries: { id: string; title: string; slug: string; collectionName: string; coverUrl: string | null; lastFileId: string | null }[];
  notes: { id: string; name: string }[];
  lists: { id: string; name: string }[];
  tasks: { id: string; title: string; listId: string; listName: string; completed: boolean }[];
};

export const EMPTY_PALETTE: PaletteResults = { entries: [], notes: [], lists: [], tasks: [] };

/** How well `text` matches `query`: higher is better, 0 is no match. */
export function matchScore(text: string, query: string): number {
  const haystack = text.toLocaleLowerCase();
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return 1;
  if (haystack === needle) return 100;
  if (haystack.startsWith(needle)) return 80;
  const at = haystack.indexOf(needle);
  if (at > 0 && /[\s\-_/·(]/.test(haystack[at - 1])) return 60;
  if (at >= 0) return 40;
  // Every word of the query starts a word of the text ("ne en" → "New entry").
  const words = haystack.split(/[\s\-_/·]+/);
  const parts = needle.split(/\s+/).filter(Boolean);
  if (parts.length > 1 && parts.every((part) => words.some((word) => word.startsWith(part)))) return 30;
  return 0;
}
