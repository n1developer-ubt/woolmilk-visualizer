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

  // ---- real folder format: no buffering token, no codec ----

  it("parses the real format: bps_batch_optmode_tag (no buffering token)", () => {
    const r = parseExperimentName("20260707_173126_10bps_50k_none_gtH");
    expect(r).not.toBeNull();
    expect(r!.bpsLabel).toBe("10bps");
    expect(r!.tuplesPerBatchLabel).toBe("50k");
    expect(r!.optMode).toBe("none");
    expect(r!.querySuffix).toBe("gtH");
    expect(r!.buffered).toBeUndefined();
  });

  it("parses real comp_enc without buffering", () => {
    const r = parseExperimentName("20260707_173302_10bps_50k_comp_enc_gtH");
    expect(r!.optMode).toBe("comp_enc");
    expect(r!.tuplesPerBatchLabel).toBe("50k");
    expect(r!.querySuffix).toBe("gtH");
    expect(r!.buffered).toBeUndefined();
  });

  it("parses real maxbps without buffering", () => {
    const r = parseExperimentName("20260707_173739_maxbps_50k_none_gtH");
    expect(r!.bpsLabel).toBe("maxbps");
    expect(r!.optMode).toBe("none");
    expect(r!.querySuffix).toBe("gtH");
  });

  // ---- query tags are free-form ----

  it("captures an arbitrary query tag (not just gtH/ltH/gtm)", () => {
    const r = parseExperimentName("20260508_120000_100bps_10k_none_all");
    expect(r!.optMode).toBe("none");
    expect(r!.querySuffix).toBe("all");
  });

  it("captures a short / custom tag", () => {
    const r = parseExperimentName("20260508_120000_100bps_10k_enc_abc");
    expect(r!.querySuffix).toBe("abc");
  });

  it("leaves querySuffix undefined when there is no tag", () => {
    const r = parseExperimentName("20260508_120000_100bps_10k_comp");
    expect(r!.optMode).toBe("comp");
    expect(r!.querySuffix).toBeUndefined();
  });

  // ---- old buffered format still works ----

  it("parses old format with buffering + batch + tag", () => {
    const r = parseExperimentName("20260508_120000_15bps_50k_buffered_comp_gtH");
    expect(r!.bpsLabel).toBe("15bps");
    expect(r!.tuplesPerBatchLabel).toBe("50k");
    expect(r!.buffered).toBe(true);
    expect(r!.optMode).toBe("comp");
    expect(r!.querySuffix).toBe("gtH");
  });

  it("parses old comp_enc + query tag with buffering", () => {
    const r = parseExperimentName("20260508_120000_15bps_50k_unbuffered_comp_enc_ltH");
    expect(r!.optMode).toBe("comp_enc");
    expect(r!.buffered).toBe(false);
    expect(r!.querySuffix).toBe("ltH");
  });
});
