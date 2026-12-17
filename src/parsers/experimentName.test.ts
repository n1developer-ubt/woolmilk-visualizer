import { describe, it, expect } from "vitest";
import { parseExperimentName } from "./experimentName";

describe("parseExperimentName", () => {
  it("parses a raw buffered none dir with filter", () => {
    const r = parseExperimentName("20261215_012747_maxbps_raw_10k_buffered_none_all");
    expect(r).not.toBeNull();
    expect(r!.bpsLabel).toBe("maxbps");
    expect(r!.compression).toBe("raw");
    expect(r!.encoded).toBe(false);
    expect(r!.tuplesPerBatchLabel).toBe("10k");
    expect(r!.buffered).toBe(true);
    expect(r!.querySuffix).toBe("all");
    expect(r!.experimentName).toBe("maxbps_raw_10k_buffered_none_all");
    expect(r!.timestamp.getFullYear()).toBe(2026);
    expect(r!.timestamp.getMonth()).toBe(11);
    expect(r!.timestamp.getDate()).toBe(15);
    expect(r!.timestamp.getHours()).toBe(1);
    expect(r!.timestamp.getMinutes()).toBe(27);
    expect(r!.timestamp.getSeconds()).toBe(47);
  });

  it("parses raw + enc", () => {
    const r = parseExperimentName("20261215_012747_maxbps_raw_25k_unbuffered_enc_gtH");
    expect(r!.compression).toBe("raw");
    expect(r!.encoded).toBe(true);
    expect(r!.buffered).toBe(false);
  });

  it("takes the codec from its own token (lz4 comp)", () => {
    const r = parseExperimentName("20261215_012747_maxbps_lz4_50k_buffered_comp_ltB");
    expect(r!.bpsLabel).toBe("maxbps");
    expect(r!.compression).toBe("lz4");
    expect(r!.encoded).toBe(false);
    expect(r!.querySuffix).toBe("ltB");
  });

  it("parses zstd comp_enc", () => {
    const r = parseExperimentName("20261215_012747_maxbps_zstd_10k_buffered_comp_enc_gtz");
    expect(r!.compression).toBe("zstd");
    expect(r!.encoded).toBe(true);
    expect(r!.querySuffix).toBe("gtz");
  });

  it("accepts fractional batch sizes", () => {
    const r = parseExperimentName("20261215_012747_maxbps_lz4_62.5k_buffered_comp_all");
    expect(r!.tuplesPerBatchLabel).toBe("62.5k");
    expect(r!.bpsLabel).toBe("maxbps");
  });

  it("parses fractional bps with underscore (e.g. 5_2bps)", () => {
    const r = parseExperimentName("20260505_100935_5_2bps_raw_10k_buffered_enc_all");
    expect(r!.bpsLabel).toBe("5_2bps");
    expect(r!.encoded).toBe(true);
  });

  it("leaves buffered and querySuffix undefined when absent", () => {
    const r = parseExperimentName("20260508_120000_100bps_zstd_10k_comp");
    expect(r!.compression).toBe("zstd");
    expect(r!.buffered).toBeUndefined();
    expect(r!.querySuffix).toBeUndefined();
  });

  it("returns null for names without a codec or opt mode", () => {
    expect(parseExperimentName("not_a_dir")).toBeNull();
    expect(parseExperimentName("20260507_182640")).toBeNull();
    expect(parseExperimentName("20260507_182640_unknownmode")).toBeNull();
    expect(parseExperimentName("20260507_182640_maxbps_buffered_comp_enc")).toBeNull();
  });
});
