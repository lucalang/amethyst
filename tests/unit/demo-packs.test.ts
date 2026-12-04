import { describe, expect, it } from "vitest";
import { compileModule, cssOrder, cssRules, runtimeHelpers } from "../../scripts/demo-packs";

describe("demo packs", () => {
  it("keeps every demo's rules in order when demos disagree on the order", () => {
    const sheets = [
      cssRules("@layer utilities{.a{color:red}.b{color:blue}.c{color:green}}.x{margin:0}"),
      cssRules("@layer utilities{.c{color:green}.a{color:red}}.y{padding:0}"),
      cssRules("@layer utilities{.b{color:blue}}.x{margin:0}"),
    ];
    const { rules, runs } = cssOrder(sheets);
    runs.forEach((demoRuns, demo) => {
      const used: string[] = [];
      let position = 0;
      for (let run = 0; run < demoRuns.length; run += 2) {
        position += demoRuns[run];
        for (let count = 0; count < demoRuns[run + 1]; count += 1) used.push(rules[position++]);
      }
      expect(used).toEqual(sheets[demo]);
    });
  });

  it("moves large data literals into fragments that evaluate to fresh copies", async () => {
    const releases = Array.from({ length: 100 }, (_, index) => ({ id: `release-${index}`, text: "x".repeat(400), tags: ["a", "b"], n: index * 1.5 }));
    const source = `export const RELEASES = ${JSON.stringify(releases)};\nexport const fresh = () => (${JSON.stringify(releases[0])});`;
    const { code, lits } = await compileModule({ contents: source, loader: "ts", define: {}, name: "changelog.ts" });
    expect(Object.keys(lits).length).toBeGreaterThan(1);
    expect(code).toContain("__demoLit(");

    const fragments = Object.fromEntries(Object.entries(lits).map(([key, text]) => [key, new Function(`return () => (${text});`)()]));
    const factory = new Function("__demoLit", `${await runtimeHelpers()}\nreturn ${code};`)((key: string) => fragments[key]());
    const loaded = { exports: {} as { RELEASES: unknown; fresh: () => object } };
    factory.call(loaded.exports, () => ({}), loaded, loaded.exports);
    expect(loaded.exports.RELEASES).toEqual(releases);
    expect(loaded.exports.fresh()).toEqual(releases[0]);
    expect(loaded.exports.fresh()).not.toBe(loaded.exports.fresh());
  });

  it("turns dynamic imports into requires the registry can resolve", async () => {
    const { requires } = await compileModule({ contents: `export const load = () => import("./game");`, loader: "ts", define: {}, name: "lazy.ts" });
    expect(requires).toEqual(["./game"]);
  });
});
