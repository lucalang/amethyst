/**
 * Duplicate detection for entry titles: “The Legend of Zelda: Breath of the Wild” and
 * “legend of zelda breath of the wild” are the same title; “Persona 5” and “Persona 5 Royal” are close.
 */

const ARTICLES = new Set(["the", "a", "an"]);

/** Comparable form of a title: no accents, case, punctuation or leading article; “&” reads as “and”. */
export function normalizeTitle(title: string): string {
  const words = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("en")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  if (words.length > 1 && ARTICLES.has(words[0])) words.shift();
  return words.join(" ");
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * How alike two normalized titles are, from 0 to 1 (1: the same title). Typos count as close,
 * and so does one title being the other plus a few words (a sequel, edition or season).
 */
export function titleSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  // Very long titles: compare only when lengths are close, to keep this cheap.
  const typo = Math.abs(a.length - b.length) <= 6 && longest <= 200 ? 1 - editDistance(a, b) / longest : 0;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const contained = short.length >= 4 && (long.startsWith(`${short} `) || long.endsWith(` ${short}`) || long.includes(` ${short} `));
  const containment = contained ? 0.6 + 0.35 * (short.length / long.length) : 0;
  const wordsA = new Set(a.split(" "));
  const wordsB = new Set(b.split(" "));
  const shared = [...wordsA].filter((word) => wordsB.has(word)).length;
  const overlap = shared / Math.max(wordsA.size, wordsB.size);
  const words = wordsA.size >= 2 && wordsB.size >= 2 ? overlap * 0.9 : 0;
  return Math.max(typo, containment, words);
}

export const SIMILAR_TITLE_THRESHOLD = 0.75;

export type DuplicateCandidate = { id: string; title: string; collectionId: string };
export type DuplicateMatch<T extends DuplicateCandidate> = T & { exact: boolean; score: number };

/** Entries whose titles match or nearly match, best first (exact ones in the same collection lead). */
export function findDuplicates<T extends DuplicateCandidate>(title: string, candidates: T[], collectionId: string, limit = 5): DuplicateMatch<T>[] {
  const wanted = normalizeTitle(title);
  if (wanted.length < 2) return [];
  const matches: DuplicateMatch<T>[] = [];
  for (const candidate of candidates) {
    const score = titleSimilarity(wanted, normalizeTitle(candidate.title));
    if (score >= SIMILAR_TITLE_THRESHOLD) matches.push({ ...candidate, exact: score === 1, score });
  }
  const rank = (match: DuplicateMatch<T>) => match.score + (match.collectionId === collectionId ? 0.5 : 0);
  return matches.sort((a, b) => rank(b) - rank(a) || a.title.localeCompare(b.title)).slice(0, limit);
}
