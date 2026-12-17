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
      "None", "Encoded", "LZ4", "LZ4 + Encoded", "Zstd", "Zstd + Encoded",
    ]);
  });
});

describe("matchesOptChips", () => {
  it("matches everything with no chips", () => expect(pick()).toHaveLength(6));
  it("NONE is raw without encoding", () => expect(pick("NONE")).toEqual(["None"]));
  it("ENC alone is every encoded run", () => expect(pick("ENC")).toEqual(["Encoded", "LZ4 + Encoded", "Zstd + Encoded"]));
  it("codec + ENC is that codec encoded", () => expect(pick("ZSTD", "ENC")).toEqual(["Zstd + Encoded"]));
  it("codecs are OR'd", () => expect(pick("LZ4", "ZSTD")).toEqual(["LZ4", "Zstd"]));
});
