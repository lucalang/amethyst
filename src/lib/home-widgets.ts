/**
 * Small cards in Home's Widgets section. Ids are stored with their visibility and order;
 * never rename them. Widgets with nothing to show hide themselves.
 */
export const HOME_WIDGET_IDS = ["randomEntry", "releases", "quote"] as const;
export type HomeWidgetId = (typeof HOME_WIDGET_IDS)[number];
export type HomeWidget = { id: HomeWidgetId; hidden: boolean };

export const HOME_WIDGETS: Record<HomeWidgetId, { name: string; description: string }> = {
  randomEntry: { name: "Random pick", description: "A different entry from your archive each visit, with a shuffle button." },
  releases: { name: "Upcoming releases", description: "Entries with a release date still ahead. Add dates in an entry's details." },
  quote: { name: "Personal quote", description: "A line you want to see every day." },
};

export const DEFAULT_HOME_WIDGETS: HomeWidget[] = HOME_WIDGET_IDS.map((id) => ({ id, hidden: false }));

export const MAX_QUOTE_LENGTH = 280;
export const MAX_QUOTE_AUTHOR_LENGTH = 80;
export type HomeQuote = { text: string; author: string };

/** Known widgets once each, in the saved order; widgets added later are appended visible. */
export function normalizeHomeWidgets(list: { id: string; hidden: boolean }[]): HomeWidget[] {
  const seen = new Set<string>();
  const widgets: HomeWidget[] = [];
  for (const item of list) {
    if (seen.has(item.id) || !HOME_WIDGET_IDS.includes(item.id as HomeWidgetId)) continue;
    seen.add(item.id);
    widgets.push({ id: item.id as HomeWidgetId, hidden: item.hidden });
  }
  for (const id of HOME_WIDGET_IDS) if (!seen.has(id)) widgets.push({ id, hidden: false });
  return widgets;
}

/** Releases shown at most this many days ahead. */
export const RELEASE_HORIZON_DAYS = 365;
