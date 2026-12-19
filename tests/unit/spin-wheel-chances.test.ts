import { describe, expect, it } from "vitest";
import { chanceProblem, choiceChances, createWheelSchema, DEFAULT_SETTINGS, weightedIndex, type WheelChoice } from "@/lib/spin-wheel";

const choice = (label: string, chance?: number | null): WheelChoice => ({ id: label, label, color: null, ...(chance === undefined ? {} : { chance }) });

describe("spin wheel chances", () => {
  it("splits evenly without custom chances", () => {
    expect(choiceChances([choice("a"), choice("b"), choice("c"), choice("d")])).toEqual([0.25, 0.25, 0.25, 0.25]);
    expect(chanceProblem([choice("a"), choice("b")])).toBeNull();
  });

  it("gives Auto choices what is left", () => {
    const chances = choiceChances([choice("yes", 70), choice("no")]);
    expect(chances[0]).toBeCloseTo(0.7);
    expect(chances[1]).toBeCloseTo(0.3);
    const three = choiceChances([choice("a", 50), choice("b"), choice("c", null)]);
    expect(three.map((value) => Math.round(value * 100))).toEqual([50, 25, 25]);
  });

  it("rejects chances that can't add up", () => {
    expect(chanceProblem([choice("a", 70), choice("b", 40)])).toMatch(/more than 100%/);
    expect(chanceProblem([choice("a", 70), choice("b", 20)])).toMatch(/total 100%/);
    expect(chanceProblem([choice("a", 60), choice("b", 40), choice("c")])).toMatch(/could never win/);
    expect(chanceProblem([choice("a", 60), choice("b", 40)])).toBeNull();
  });

  it("validates saved wheels", () => {
    const base = { name: "Odds", settings: DEFAULT_SETTINGS };
    expect(createWheelSchema.safeParse({ ...base, choices: [choice("yes", 70), choice("no")] }).success).toBe(true);
    expect(createWheelSchema.safeParse({ ...base, choices: [choice("yes", 70), choice("no", 70)] }).success).toBe(false);
    expect(createWheelSchema.safeParse({ ...base, choices: [choice("yes", 0), choice("no")] }).success).toBe(false);
  });

  it("picks by chance", () => {
    const counts = [0, 0];
    for (let spin = 0; spin < 20_000; spin += 1) counts[weightedIndex([0.7, 0.3])] += 1;
    expect(counts[0] / 20_000).toBeGreaterThan(0.67);
    expect(counts[0] / 20_000).toBeLessThan(0.73);
  });
});
