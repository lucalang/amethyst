import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW, groupByDay, opensMatches, readView, searchVersions, viewSearch, type VersionView } from "@/components/version-history/version-view";
import { VERSION_HISTORY_CATALOG } from "@/lib/version-history";

describe("version history view", () => {
  it("keeps the plain page's link clean and round-trips everything else", () => {
    expect(viewSearch(DEFAULT_VIEW)).toBe("");
    expect(readView(new URLSearchParams())).toEqual(DEFAULT_VIEW);
    const view: VersionView = { query: "snake & co", show: "all", opens: "game", oldestFirst: true };
    const params = new URLSearchParams(viewSearch(view, "321e805"));
    expect(readView(params)).toEqual(view);
    expect(params.get("v")).toBe("321e805");
  });

  it("ignores unknown filters in a link", () => {
    expect(readView(new URLSearchParams("show=x&opens=x&order=x"))).toEqual(DEFAULT_VIEW);
  });

  it("puts every version in exactly one day, in either order", () => {
    for (const oldestFirst of [false, true]) {
      const days = groupByDay(VERSION_HISTORY_CATALOG, oldestFirst);
      const dates = days.map((day) => day.date);
      expect(new Set(dates).size).toBe(dates.length);
      expect(dates).toEqual([...dates].sort((a, b) => (oldestFirst ? a.localeCompare(b) : b.localeCompare(a))));
      expect(days.flatMap((day) => day.commits)).toHaveLength(VERSION_HISTORY_CATALOG.length);
    }
  });

  it("covers every version with the demo filters", () => {
    const kinds = ["app", "feature", "arcade", "game", "none"] as const;
    for (const commit of VERSION_HISTORY_CATALOG) expect(kinds.filter((kind) => opensMatches(commit, kind))).toHaveLength(1);
  });

  it("finds versions by short SHA, name and date", () => {
    const [commit] = VERSION_HISTORY_CATALOG;
    expect(searchVersions(VERSION_HISTORY_CATALOG, commit.shortSha)).toContain(commit);
    expect(searchVersions(VERSION_HISTORY_CATALOG, commit.commitDate)).toContain(commit);
    expect(searchVersions(VERSION_HISTORY_CATALOG, "front wars").length).toBeGreaterThan(0);
  });
});
