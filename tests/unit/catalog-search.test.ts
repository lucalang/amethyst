import { describe, expect, it } from "vitest";
import { catalogMatcher } from "@/lib/catalog-search";
import { ARTWORK_FRAMES } from "@/lib/frames";
import { INSPIRATIONS } from "@/lib/inspirations";
import { THEMES } from "@/lib/themes";

const found = (query: string) => Object.entries(ARTWORK_FRAMES).filter(([, info]) => catalogMatcher(query)!(info.name, info.description)).map(([id]) => id).sort();

describe("searching frames by show", () => {
  it.each([
    ["Bleach", ["hollow-fang", "soul-reaper", "the-almighty", "tsuba-guard"]],
    ["jojos", ["golden-arrow", "zipper-rush"]],
    ["jojo’s bizare", ["golden-arrow", "zipper-rush"]],
    ["cyberpunk edgerunner", ["afterimage", "moonshot"]],
    ["devil man", ["demon-wing", "fallen-halo"]],
    ["devilman", ["demon-wing", "fallen-halo"]],
    ["tokyo goul", ["kagune-coil", "spider-lily"]],
    ["koe no katachi", ["koi-rail", "summer-fireworks"]],
    ["silent voice", ["koi-rail", "summer-fireworks"]],
    ["pancreas", ["pressed-diary", "sakura-storm"]],
    ["your lie in april", ["sonata-keys", "stained-prelude"]],
    ["gotoubun", ["bridal-bouquet", "five-ribbons"]],
    ["quintesential", ["bridal-bouquet", "five-ribbons"]],
    ["hokkaido gals", ["frost-glam", "lavender-north"]],
  ])("%s", (query, ids) => expect(found(query)).toEqual(ids));

  it("knows every show the descriptions name", () => {
    for (const { description } of [...Object.values(ARTWORK_FRAMES), ...Object.values(THEMES)]) {
      const work = /Inspired by: (.+)/.exec(description)?.[1];
      if (work) expect(Object.keys(INSPIRATIONS)).toContain(work in INSPIRATIONS ? work : work.replace(/\.$/, ""));
    }
  });

  it("still finds nothing for nonsense", () => expect(found("qwertz")).toEqual([]));
});
