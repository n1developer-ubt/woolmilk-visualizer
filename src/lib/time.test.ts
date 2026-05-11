import { describe, it, expect } from "vitest";
import {
  formatBytes,
  formatMillis,
  formatSeconds,
  formatMiBps,
  mbpsToMiBps,
  relativeSeconds,
} from "./time";

describe("formatBytes", () => {
  it("returns '0 B' for non-positive input", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(-5)).toBe("0 B");
  });

  it("formats KiB with 2 decimals", () => {
    expect(formatBytes(2048)).toBe("2.00 KiB");
  });

  it("formats MiB with 2 decimals", () => {
    expect(formatBytes(1024 * 1024 * 1.5)).toBe("1.50 MiB");
  });

  it("formats GiB", () => {
    expect(formatBytes(1024 * 1024 * 1024 * 2.5)).toBe("2.50 GiB");
  });

  it("formats raw bytes with no decimals", () => {
    expect(formatBytes(512)).toBe("512 B");
  });
});

describe("formatMillis", () => {
  it("converts seconds to milliseconds with 2 decimals by default", () => {
    expect(formatMillis(0.5)).toBe("500.00ms");
    expect(formatMillis(0.012345)).toBe("12.35ms");
  });

  it("supports custom precision", () => {
    expect(formatMillis(0.5, 0)).toBe("500ms");
  });
});

describe("formatSeconds", () => {
  it("handles microseconds", () => {
    expect(formatSeconds(0.0000005)).toBe("1µs");
  });

  it("handles milliseconds", () => {
    expect(formatSeconds(0.05)).toBe("50.000ms");
  });

  it("handles seconds", () => {
    expect(formatSeconds(2.5)).toBe("2.500s");
  });
});

describe("mbpsToMiBps", () => {
  it("converts decimal MB/s to binary MiB/s", () => {
    // 1.048576 MB/s == exactly 1 MiB/s
    expect(mbpsToMiBps(1.048576)).toBeCloseTo(1.0);
    // 100 MB/s -> 100 * 1_000_000 / (1024*1024) ≈ 95.367 MiB/s
    expect(mbpsToMiBps(100)).toBeCloseTo(95.367, 3);
  });
});

describe("formatMiBps", () => {
  it("formats throughput in MiB/s only", () => {
    // 200 MB/s -> 200 * 1_000_000 / (1024*1024) ≈ 190.7349 MiB/s
    expect(formatMiBps(200)).toBe("190.73 MiB/s");
  });

  it("returns em-dash on non-finite input", () => {
    expect(formatMiBps(Number.NaN)).toBe("—");
  });
});

describe("relativeSeconds", () => {
  it("returns delta from base", () => {
    expect(relativeSeconds(105, 100)).toBe(5);
  });
});
