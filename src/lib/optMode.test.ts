import { describe, it, expect } from "vitest";
import { matchesOptChips, optLabel, type OptChip } from "./optMode";
import type { Codec } from "../types/domain";

const ALL: [Codec, boolean][] = [
  ["raw", false], ["raw", true], ["lz4", false], ["lz4", true], ["zstd", false], ["zstd", true],
];
const pick = (...chips: OptChip[]) =>
  ALL.filter(([c, e]) => matchesOptChips(new Set(chips), c, e)).map(([c, e]) => optLabel(c, e));

describe("optLabel", () => {
  it("names each combination", () => {
    expect(ALL.map(([c, e]) => optLabel(c, e))).toEqual([
      "NONE", "ENC", "LZ4", "LZ4 + ENC", "ZSTD", "ZSTD + ENC",
    ]);
  });
});

describe("matchesOptChips", () => {
  it("matches everything with no chips", () => expect(pick()).toHaveLength(6));
  it("NONE is raw without encoding", () => expect(pick("NONE")).toEqual(["NONE"]));
  it("ENC alone is every encoded run", () => expect(pick("ENC")).toEqual(["ENC", "LZ4 + ENC", "ZSTD + ENC"]));
  it("codec + ENC is that codec encoded", () => expect(pick("ZSTD", "ENC")).toEqual(["ZSTD + ENC"]));
  it("codecs are OR'd", () => expect(pick("LZ4", "ZSTD")).toEqual(["LZ4", "ZSTD"]));
});
