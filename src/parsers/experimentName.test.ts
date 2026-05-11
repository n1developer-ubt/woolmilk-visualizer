import { describe, it, expect } from "vitest";
import { parseExperimentName } from "./experimentName";

describe("parseExperimentName", () => {
  it("parses a maxbps buffered comp_enc dir", () => {
    const r = parseExperimentName("20260507_182640_maxbps_buffered_comp_enc");
    expect(r).not.toBeNull();
    expect(r!.bpsLabel).toBe("maxbps");
    expect(r!.buffered).toBe(true);
    expect(r!.optMode).toBe("comp_enc");
    expect(r!.experimentName).toBe("maxbps_buffered_comp_enc");
    expect(r!.timestamp.getFullYear()).toBe(2026);
    expect(r!.timestamp.getMonth()).toBe(4);
    expect(r!.timestamp.getDate()).toBe(7);
    expect(r!.timestamp.getHours()).toBe(18);
    expect(r!.timestamp.getMinutes()).toBe(26);
    expect(r!.timestamp.getSeconds()).toBe(40);
  });

  it("parses a numeric bps unbuffered none dir", () => {
    const r = parseExperimentName("20260503_174256_1bps_unbuffered_none");
    expect(r!.bpsLabel).toBe("1bps");
    expect(r!.buffered).toBe(false);
    expect(r!.optMode).toBe("none");
  });

  it("parses fractional bps with underscore (e.g. 5_2bps)", () => {
    const r = parseExperimentName("20260505_100935_5_2bps_buffered_enc");
    expect(r!.bpsLabel).toBe("5_2bps");
    expect(r!.buffered).toBe(true);
    expect(r!.optMode).toBe("enc");
  });

  it("parses single-segment opt mode (comp)", () => {
    const r = parseExperimentName("20260503_172736_1bps_buffered_comp");
    expect(r!.optMode).toBe("comp");
  });

  it("returns null for non-matching prefixes", () => {
    expect(parseExperimentName("not_a_dir")).toBeNull();
    expect(parseExperimentName("20260507_182640")).toBeNull();
    expect(parseExperimentName("20260507_182640_unknownmode")).toBeNull();
  });

  it("returns null when buffered/unbuffered token is missing", () => {
    expect(parseExperimentName("20260507_182640_maxbps_comp_enc")).toBeNull();
  });

  it("parses comp + codec suffix", () => {
    const r = parseExperimentName("20260507_232453_maxbps_buffered_comp_zstd");
    expect(r).not.toBeNull();
    expect(r!.bpsLabel).toBe("maxbps");
    expect(r!.buffered).toBe(true);
    expect(r!.optMode).toBe("comp");
    expect(r!.codec).toBe("zstd");
    expect(r!.codecLevel).toBeUndefined();
  });

  it("parses comp + lz4 codec", () => {
    const r = parseExperimentName("20260507_232519_maxbps_buffered_comp_lz4");
    expect(r!.optMode).toBe("comp");
    expect(r!.codec).toBe("lz4");
  });

  it("parses comp + codec + level suffix", () => {
    const r = parseExperimentName("20260507_232508_maxbps_buffered_comp_zstd_l1");
    expect(r!.optMode).toBe("comp");
    expect(r!.codec).toBe("zstd");
    expect(r!.codecLevel).toBe("l1");
  });

  it("parses comp_enc + codec suffix", () => {
    const r = parseExperimentName("20260507_232508_maxbps_unbuffered_comp_enc_lz4");
    expect(r!.optMode).toBe("comp_enc");
    expect(r!.buffered).toBe(false);
    expect(r!.codec).toBe("lz4");
  });

  it("parses new shape: bps + batch token + buffered + comp + query tag", () => {
    const r = parseExperimentName("20260508_120000_15bps_50k_buffered_comp_gtH");
    expect(r).not.toBeNull();
    expect(r!.bpsLabel).toBe("15bps");
    expect(r!.tuplesPerBatchLabel).toBe("50k");
    expect(r!.buffered).toBe(true);
    expect(r!.optMode).toBe("comp");
    expect(r!.querySuffix).toBe("gtH");
    expect(r!.codec).toBeUndefined();
  });

  it("parses 100bps_10k_buffered_comp_ltH", () => {
    const r = parseExperimentName("20260508_120000_100bps_10k_buffered_comp_ltH");
    expect(r!.bpsLabel).toBe("100bps");
    expect(r!.tuplesPerBatchLabel).toBe("10k");
    expect(r!.querySuffix).toBe("ltH");
  });

  it("parses 30bps_25k_buffered_comp_gtm", () => {
    const r = parseExperimentName("20260508_120000_30bps_25k_buffered_comp_gtm");
    expect(r!.bpsLabel).toBe("30bps");
    expect(r!.tuplesPerBatchLabel).toBe("25k");
    expect(r!.querySuffix).toBe("gtm");
  });

  it("parses comp_enc + query tag", () => {
    const r = parseExperimentName("20260508_120000_15bps_50k_buffered_comp_enc_gtH");
    expect(r!.bpsLabel).toBe("15bps");
    expect(r!.tuplesPerBatchLabel).toBe("50k");
    expect(r!.optMode).toBe("comp_enc");
    expect(r!.querySuffix).toBe("gtH");
    expect(r!.codec).toBeUndefined();
  });

  it("parses enc + query tag", () => {
    const r = parseExperimentName("20260508_120000_50bps_10k_buffered_enc_ltH");
    expect(r!.optMode).toBe("enc");
    expect(r!.querySuffix).toBe("ltH");
  });

  it("parses none + query tag", () => {
    const r = parseExperimentName("20260508_120000_100bps_10k_buffered_none_gtm");
    expect(r!.optMode).toBe("none");
    expect(r!.querySuffix).toBe("gtm");
  });
});
