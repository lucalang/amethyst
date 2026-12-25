/**
 * Local search for browsable catalogs (themes, frames, decorations, games, achievements, shops).
 * Matching is case- and accent-insensitive; every word of the query must appear in the item's
 * name or its category/tag text. It always runs over the whole catalog in memory, so it
 * combines freely with category and ownership filters. Items inspired by a show are also found by
 * its other names, and there one wrong, missing or extra letter per word is forgiven.
 */
import { inspirationText } from "@/lib/inspirations";

export type Ownership = "all" | "owned" | "unowned";

export const OWNERSHIP_LABELS: Record<Ownership, string> = { all: "All", owned: "Owned", unowned: "Not owned" };

const fold = (text: string) => text.normalize("NFD").replace(/[\p{M}'’‘`´]/gu, "").toLocaleLowerCase("en");

/** Whether two words are at most one letter apart. */
function nearly(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let at = 0;
  while (at < a.length && a[at] === b[at]) at++;
  const [restA, restB] = [a.slice(at), b.slice(at)];
  return restA.slice(1) === restB.slice(1) || restA.slice(1) === restB || restA === restB.slice(1);
}

/** A predicate over an item's searchable fields, or null when the query is blank (everything matches). */
export function catalogMatcher(query: string): ((...fields: (string | null | undefined)[]) => boolean) | null {
  const words = fold(query).split(/[\s:!,]+/).filter(Boolean);
  if (!words.length) return null;
  return (...fields) => {
    const text = fields.filter(Boolean).join(" \n ");
    const show = fold(inspirationText(text));
    const haystack = `${fold(text)} \n ${show}`;
    const showWords = show.split(/[\s:!]+/);
    return words.every((word) => haystack.includes(word) || (word.length >= 4 && showWords.some((other) => other.length >= 5 && nearly(word, other))));
  };
}

export const ownershipMatches = (filter: Ownership, owned: boolean) => filter === "all" || (filter === "owned") === owned;

/** Compact pickers only show a search box once their catalog grows past this many options. */
export const PICKER_SEARCH_MIN = 9;
