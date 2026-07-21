import { describe, it, expect } from "vitest";
import {
  formatBytes,
  formatMillis,
  formatSeconds,
  formatMBps,
  relativeSeconds,
} from "./time";

describe("formatBytes", () => {
  it("returns '0 B' for non-positive input", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(-5)).toBe("0 B");
  });

  it("formats KB with 2 decimals", () => {
    expect(formatBytes(2000)).toBe("2.00 KB");
  });

  it("formats MB with 2 decimals", () => {
    expect(formatBytes(1_000_000 * 1.5)).toBe("1.50 MB");
  });

  it("formats GB", () => {
    expect(formatBytes(1_000_000_000 * 2.5)).toBe("2.50 GB");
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

describe("formatMBps", () => {
  it("formats throughput in MB/s (no unit conversion)", () => {
    expect(formatMBps(200)).toBe("200.00 MB/s");
    expect(formatMBps(15.5)).toBe("15.50 MB/s");
  });

  it("returns em-dash on non-finite input", () => {
    expect(formatMBps(Number.NaN)).toBe("—");
  });
});

describe("relativeSeconds", () => {
  it("returns delta from base", () => {
    expect(relativeSeconds(105, 100)).toBe(5);
  });
});
