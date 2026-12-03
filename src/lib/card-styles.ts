/**
 * Library card styles: how a gallery card arranges its cover, title, progress and details.
 * Ids are stored in the account's settings; never rename them. A new style needs an entry here
 * and a branch in PosterCard. Density, card details and pin style apply to every style.
 */
export const CARD_STYLE_IDS = ["classic", "cinema", "shelf", "polaroid"] as const;
export type CardStyle = (typeof CARD_STYLE_IDS)[number];
export const DEFAULT_CARD_STYLE: CardStyle = "classic";

export const CARD_STYLES: Record<CardStyle, { name: string; description: string }> = {
  classic: { name: "Classic", description: "Cover first, with the title and progress underneath." },
  cinema: { name: "Cinema", description: "Full-bleed covers with the title and a progress rail inside the artwork." },
  shelf: { name: "Shelf", description: "Wide rows: a small cover beside the title, labels and a progress bar." },
  polaroid: { name: "Snapshot", description: "Instant-photo cards with a matte border and a handwritten-style caption." },
};
