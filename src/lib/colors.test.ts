import { describe, it, expect } from "vitest";
import { colorForBatchId, batchColor } from "./colors";

describe("colorForBatchId", () => {
  it("returns the same color for the same batch_id (deterministic)", () => {
    const a = colorForBatchId("0:0:3", 99);
    const b = colorForBatchId("0:0:3", 0);
    expect(a).toBe(b);
  });

  it("returns different colors for different batch_ids in most cases", () => {
    const seen = new Set<string>();
    for (let src = 0; src < 4; src++) {
      for (let t = 0; t < 4; t++) {
        for (let i = 0; i < 5; i++) {
          seen.add(colorForBatchId(`${src}:${t}:${i}`, 0));
        }
      }
    }
    // 80 batch ids should produce many distinct hues
    expect(seen.size).toBeGreaterThan(40);
  });

  it("falls back to a per-index hue when batch_id is null/undefined", () => {
    const c0 = colorForBatchId(null, 0);
    const c1 = colorForBatchId(undefined, 0);
    expect(c0).toBe(c1);
    // Different fallback indices should typically produce different colors.
    expect(colorForBatchId(null, 0)).not.toBe(colorForBatchId(null, 1));
  });

  it("produces an HSL string when given a batch_id", () => {
    expect(colorForBatchId("0:0:0", 0)).toMatch(/^hsl\(\d+, \d+%, \d+%\)$/);
  });
});

describe("batchColor", () => {
  it("wraps around the palette deterministically", () => {
    expect(batchColor(0)).toBe(batchColor(0));
    expect(batchColor(0)).not.toBe(batchColor(1));
    expect(batchColor(0)).toBe(batchColor(15));
  });
});
