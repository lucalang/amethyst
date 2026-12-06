import { describe, expect, it } from "vitest";
import { formatBytes, formatDuration } from "@/app/(vault)/settings/stats-format";

describe("stats formatting", () => {
  it("scales bytes to the largest whole unit", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1023)).toBe("1,023 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(5 * 1024 ** 3)).toBe("5 GB");
  });

  it("shows play time in seconds, minutes, hours or days", () => {
    expect(formatDuration(42.4)).toBe("42s");
    expect(formatDuration(600)).toBe("10m");
    expect(formatDuration(22_200)).toBe("6h 10m");
    expect(formatDuration(90_000)).toBe("1d 1h");
  });
});
