/**
 * Note links, Obsidian style: [[Name]] or [[Name|shown text]] (a #heading after the name is
 * ignored). Inside an entry's notes a name means, in order: a note of that entry, a quick note,
 * an entry with that title, then “Entry title/Note name” for a note of any entry. In quick notes
 * the same, without the first step.
 */

export type LinkKind = "note" | "quick_note" | "entry" | "entry_note";
/** `entry_note`: a note of another entry, named “Entry title/Note name”; `entryId` is its entry. */
export type LinkTarget = { kind: LinkKind; id: string; name: string; href: string; detail?: string; entryId?: string; /** Resolves but isn't suggested. */ unlisted?: boolean };
export type NoteLink = { from: number; to: number; target: string; label: string | null };

/** [[…]] that is not an image embed (![[…]]). */
const WIKI_LINK = /(?<!!)\[\[([^[\]|\n]+?)(?:\|([^[\]\n]*))?\]\]/g;
const KIND_ORDER: Record<LinkKind, number> = { note: 0, quick_note: 1, entry: 2, entry_note: 3 };
export const MAX_LINK_NAME = 300;

/** How names compare: case, surrounding and repeated spaces don't matter; “Name#Heading” means Name. */
export function linkKey(target: string): string {
  return target.split("#")[0].trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
}

export function findLinks(text: string): NoteLink[] {
  const links: NoteLink[] = [];
  for (const match of text.matchAll(WIKI_LINK)) {
    const target = match[1].trim();
    if (!linkKey(target)) continue;
    const label = match[2]?.trim() || null;
    links.push({ from: match.index, to: match.index + match[0].length, target, label });
  }
  return links;
}

/** Links outside code (fenced blocks and `inline code`), for indexing backlinks. */
/** Fenced code blocks and `inline code`, as one capture group so split() keeps them at odd indexes. */
const CODE = /((?:^|(?<=\n))(?:```|~~~)[^\n]*\n[\s\S]*?\n(?:```|~~~)[^\n]*(?=\n|$)|`[^`\n]*`)/;

export function linkKeysIn(text: string): Set<string> {
  const prose = text.split(CODE).filter((_part, index) => index % 2 === 0).join("\n");
  return new Set(findLinks(prose).map((link) => linkKey(link.target)));
}

/** The target a link name points to: notes of the entry first, then quick notes, then entries. */
export function resolveLink(target: string, targets: readonly LinkTarget[]): LinkTarget | null {
  const key = linkKey(target);
  let best: LinkTarget | null = null;
  for (const candidate of targets) {
    if (linkKey(candidate.name) !== key) continue;
    if (!best || KIND_ORDER[candidate.kind] < KIND_ORDER[best.kind]) best = candidate;
  }
  return best;
}

/**
 * Text with links rewritten: `rename` gets each link's name (without #heading) and returns the new
 * name, or null to keep it. #headings and shown text stay; code is copied as it is.
 */
export function rewriteLinks(text: string, rename: (name: string) => string | null): { text: string; count: number } {
  let count = 0;
  const next = text
    .split(CODE)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part.replace(WIKI_LINK, (whole, target: string, label: string | undefined) => {
            const hash = target.indexOf("#");
            const name = hash === -1 ? target : target.slice(0, hash);
            const renamed = rename(name.trim());
            if (renamed === null) return whole;
            count++;
            return `[[${renamed}${hash === -1 ? "" : target.slice(hash)}${label !== undefined ? `|${label}` : ""}]]`;
          }),
    )
    .join("");
  return { text: next, count };
}

/** Text with every link to `from` pointing at `to` instead. */
export function renameLinks(text: string, from: string, to: string): { text: string; count: number } {
  const key = linkKey(from);
  return rewriteLinks(text, (name) => (linkKey(name) === key ? to : null));
}

/** The name that links to a note of another entry: “Entry title/Note name”. */
export const notePathName = (entryTitle: string, noteName: string) => `${entryTitle.trim()}/${noteName.trim()}`;

/** The line around a link, for previews of where something is mentioned. */
export function linkSnippet(text: string, key: string, max = 140): string {
  const line = text.split("\n").find((candidate) => findLinks(candidate).some((link) => linkKey(link.target) === key)) ?? "";
  const clean = line
    .replace(/(?<!!)\[\[([^[\]|\n]+?)(?:\|([^[\]\n]*))?\]\]/g, (_whole, target: string, label?: string) => label?.trim() || target.trim())
    .replace(/^\s*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|>\s+|\d+\.\s+)/, "")
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** Characters a link name can't contain, since they end or split the link. */
export function linkableName(name: string): boolean {
  return !/[[\]|\n]/.test(name) && name.trim().length > 0;
}
