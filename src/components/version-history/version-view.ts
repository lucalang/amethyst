/**
 * What the Version History list is showing: the search, the filters and their place in the link
 * (`/version-history?q=snake&show=all&opens=game&order=oldest&v=<short sha>`). Pure, so the page and the tests share it.
 */
import { catalogMatcher } from "@/lib/catalog-search";
import { UNAVAILABLE_CATEGORY_LABELS, type DemoAvailabilityState, type VersionCommitEntry } from "@/lib/version-history";
import { SCOPE_KIND_LABELS, type VersionScopeKind } from "@/lib/version-scopes";

/** What a version's demo opens; "none" is every version without a demo. */
export type OpensFilter = "all" | VersionScopeKind | "none";
export type VersionView = { query: string; show: "milestones" | "all"; opens: OpensFilter; oldestFirst: boolean };
export type VersionDay = { date: string; commits: VersionCommitEntry[] };

export const DEFAULT_VIEW: VersionView = { query: "", show: "milestones", opens: "all", oldestFirst: false };

export const OPENS_LABELS: Readonly<Record<OpensFilter, string>> = { all: "Everything",...SCOPE_KIND_LABELS, none: "No demo" };
export const OPENS_FILTERS = Object.keys(OPENS_LABELS) as OpensFilter[];

export const STATE_LABELS: Readonly<Record<DemoAvailabilityState, string>> = {
  available: "Available Demo",
  not_prepared: "No browser demo",
  unavailable: "Unavailable",
};

export function readView(params: { get(name: string): string | null }): VersionView {
  const opens = params.get("opens") as OpensFilter | null;
  return {
    query: params.get("q") ?? "",
    show: params.get("show") === "all" ? "all" : "milestones",
    opens: opens && OPENS_FILTERS.includes(opens) ? opens : "all",
    oldestFirst: params.get("order") === "oldest",
  };
}

/** The link's query string for a view and its open version; empty for the plain page. */
export function viewSearch(view: VersionView, openSha?: string): string {
  const params = new URLSearchParams();
  if (view.query.trim()) params.set("q", view.query.trim());
  if (view.show === "all") params.set("show", "all");
  if (view.opens !== "all") params.set("opens", view.opens);
  if (view.oldestFirst) params.set("order", "oldest");
  if (openSha) params.set("v", openSha);
  const search = params.toString();
  return search ? `?${search}` : "";
}

/** The catalog entries whose text matches the search, whatever the other filters say. */
export function searchVersions(catalog: readonly VersionCommitEntry[], query: string): readonly VersionCommitEntry[] {
  const matches = catalogMatcher(query);
  if (!matches) return catalog;
  return catalog.filter((commit) =>
    matches(
      commit.sha,
      commit.title,
      commit.summary,
      commit.milestone,
      commit.releaseTitle,
      commit.releaseDescription,
      commit.commitDate,
      commit.releaseDate,
      commit.schemaVersion,
      STATE_LABELS[commit.state],
      commit.scope?.label,
      commit.scope ? SCOPE_KIND_LABELS[commit.scope.kind] : null,
      commit.unavailableCategory ? UNAVAILABLE_CATEGORY_LABELS[commit.unavailableCategory] : null,
      ...(commit.scope?.areas ?? []),
      ...commit.refs,
    ),
  );
}

export function opensMatches(commit: VersionCommitEntry, opens: OpensFilter): boolean {
  if (opens === "all") return true;
  if (opens === "none") return commit.state !== "available";
  return commit.state === "available" && commit.scope?.kind === opens;
}

/** Groups versions by commit day. The catalog is newest first; `oldestFirst` turns days and their versions around. */
export function groupByDay(commits: readonly VersionCommitEntry[], oldestFirst: boolean): VersionDay[] {
  const days: VersionDay[] = [];
  for (const commit of oldestFirst ? [...commits].reverse() : commits) {
    const last = days.at(-1);
    if (last?.date === commit.commitDate) last.commits.push(commit);
    else days.push({ date: commit.commitDate, commits: [commit] });
  }
  return days;
}
