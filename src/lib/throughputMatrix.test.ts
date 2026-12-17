import { describe, it, expect } from "vitest";
import type {
  ExperimentMeta,
  IterationRun,
  Codec,
  SourceStreamEntry,
  SinkStreamEntry,
  StreamRun,
} from "../types/domain";
import { buildThroughputMatrix } from "./throughputMatrix";
import { OPT_KEYS, type OptKey } from "./optMode";
import { formatQueryLabel, parseBatchNumeric, parseBpsNumeric } from "./parseLabels";

function source(start: number, end: number, bytes: number): SourceStreamEntry {
  return {
    thread: 0,
    experimentId: 0,
    iterationId: 0,
    sourceNodeId: 0,
    sendTimes: [],
    totalBytes: bytes,
    startTime: start,
    endTime: end,
    mbps: 0,
    gbps: 0,
    nodeAddress: "n0",
    filePath: "p",
  };
}

function sink(start: number, end: number, bytes: number): SinkStreamEntry {
  return {
    experimentId: 0,
    iterationId: 0,
    sourceNodeId: 0,
    threadId: 0,
    receivedBytes: bytes,
    startTime: start,
    endTime: end,
    duration: end - start,
    mbps: 0,
    gbps: 0,
    receiveTimes: [],
    workTimes: [],
    nodeAddress: "n0",
    filePath: "p",
  };
}

function stream(src: SourceStreamEntry, snk: SinkStreamEntry): StreamRun {
  return {
    sourceNodeId: 0,
    threadId: 0,
    source: src,
    sink: snk,
    batchCounts: { source: 0, processing: 0, sink: 0, match: true },
    legacy: false,
  };
}

function iteration(label: string, bytes: number, durationS: number): IterationRun {
  const start = 100;
  const end = start + durationS;
  return {
    iterationLabel: label,
    streams: [stream(source(start, end, bytes), sink(start, end, bytes))],
    sourcesByAddress: {},
    processingByAddress: {},
    sinksByAddress: {},
    iterationStartEpoch: start,
    iterationEndEpoch: end,
  };
}

function exp(
  dirName: string,
  query: string,
  buffered: boolean | undefined,
  opt: OptKey,
  bpsLabel: string,
  batch: string | undefined,
  itrs: IterationRun[]
): ExperimentMeta {
  return {
    dirName,
    iterations: itrs,
    timestamp: new Date(0),
    bpsLabel,
    buffered,
    compression: opt.replace("_enc", "") as Codec,
    encoded: opt.endsWith("_enc"),
    tuplesPerBatchLabel: batch,
    querySuffix: query,
    experimentName: dirName,
  };
}

describe("parseBpsNumeric", () => {
  it("parses bare numbers", () => {
    expect(parseBpsNumeric("15bps")).toBe(15);
    expect(parseBpsNumeric("100")).toBe(100);
  });
  it("parses k/m suffixes", () => {
    expect(parseBpsNumeric("15k")).toBe(15_000);
    expect(parseBpsNumeric("2m")).toBe(2_000_000);
  });
  it("returns +inf for unparseable", () => {
    expect(parseBpsNumeric("")).toBe(Number.POSITIVE_INFINITY);
    expect(parseBpsNumeric(null)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("formatQueryLabel", () => {
  it("maps gt prefix to >", () => {
    expect(formatQueryLabel("gtH")).toBe("> H");
    expect(formatQueryLabel("gtm")).toBe("> m");
  });
  it("maps lt prefix to <", () => {
    expect(formatQueryLabel("ltH")).toBe("< H");
  });
  it("returns suffix as-is when no prefix matches", () => {
    expect(formatQueryLabel("other")).toBe("other");
  });
  it("returns em-dash when missing", () => {
    expect(formatQueryLabel(undefined)).toBe("—");
    expect(formatQueryLabel(null)).toBe("—");
    expect(formatQueryLabel("")).toBe("—");
  });
});

describe("parseBatchNumeric", () => {
  it("parses k and m suffixes", () => {
    expect(parseBatchNumeric("50k")).toBe(50_000);
    expect(parseBatchNumeric("1m")).toBe(1_000_000);
  });
  it("parses plain numbers", () => {
    expect(parseBatchNumeric("500")).toBe(500);
  });
  it("returns +inf when missing", () => {
    expect(parseBatchNumeric(undefined)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("buildThroughputMatrix", () => {
  it("builds a section per present buffering state × 4 charts", () => {
    const e1 = exp("e1", "gtm", true, "zstd", "15bps", "50k", [
      iteration("itr_0", 2_000_000, 1),
      iteration("itr_1", 2_000_000, 1),
    ]);
    const e2 = exp("e2", "gtm", false, "raw_enc", "15bps", "50k", [iteration("itr_0", 1_000_000, 1)]);
    const e3 = exp("e3", "ltH", true, "raw", "30bps", "100k", [iteration("itr_0", 4_000_000, 1)]);

    const papers = buildThroughputMatrix([e1, e2, e3]);
    expect(papers.map((p) => p.query)).toEqual(["gtm", "ltH"]);

    // gtm has both buffered + unbuffered experiments -> 2 sections
    const gtm = papers.find((p) => p.query === "gtm")!;
    expect(gtm.sections.map((s) => s.buffered)).toEqual([true, false]);
    // ltH has only buffered -> a single section
    const ltH = papers.find((p) => p.query === "ltH")!;
    expect(ltH.sections.map((s) => s.buffered)).toEqual([true]);

    for (const paper of papers) {
      for (const sec of paper.sections) {
        expect(sec.charts.map((c) => c.opt)).toEqual(OPT_KEYS);
      }
    }
  });

  it("makes a single section with buffered=undefined when names carry no buffering flag", () => {
    const e = exp("e", "gtH", undefined, "raw", "10bps", "50k", [iteration("itr_0", 1_000_000, 1)]);
    const [paper] = buildThroughputMatrix([e]);
    expect(paper.sections).toHaveLength(1);
    expect(paper.sections[0].buffered).toBeUndefined();
  });

  it("places each iteration as its own bar (no averaging)", () => {
    const e1 = exp("e1", "gtm", true, "zstd", "15bps", "50k", [
      iteration("itr_0", 2_000_000, 1),
      iteration("itr_1", 4_000_000, 1),
    ]);
    const [paper] = buildThroughputMatrix([e1]);
    const compChart = paper.sections[0].charts.find((c) => c.opt === "zstd")!;
    expect(compChart.ticks).toEqual(["15bps/50k"]);
    const bars = compChart.barsPerTick["15bps/50k"];
    expect(bars).toHaveLength(2);
    expect(bars[0].throughputMBps).toBeCloseTo((2_000_000 / 1) / 1_000_000, 5);
    expect(bars[1].throughputMBps).toBeCloseTo((4_000_000 / 1) / 1_000_000, 5);
    expect(compChart.maxBarsPerTick).toBe(2);
  });

  it("merges multiple experiment dirs for the same tuple", () => {
    const a = exp("a", "gtm", true, "zstd", "15bps", "50k", [iteration("itr_0", 1_000_000, 1)]);
    const b = exp("b", "gtm", true, "zstd", "15bps", "50k", [
      iteration("itr_0", 2_000_000, 1),
      iteration("itr_1", 3_000_000, 1),
    ]);
    const [paper] = buildThroughputMatrix([a, b]);
    const cell = paper.sections[0].charts.find((c) => c.opt === "zstd")!;
    expect(cell.barsPerTick["15bps/50k"]).toHaveLength(3);
    expect(cell.maxBarsPerTick).toBe(3);
  });

  it("sorts x-ticks numerically by bps then batch", () => {
    const make = (bps: string, batch: string | undefined) =>
      exp(`${bps}-${batch ?? "x"}`, "gtm", true, "zstd", bps, batch, [
        iteration("itr_0", 1_000_000, 1),
      ]);
    const exps = [make("30bps", "50k"), make("15bps", "100k"), make("15bps", "50k")];
    const [paper] = buildThroughputMatrix(exps);
    const cell = paper.sections[0].charts.find((c) => c.opt === "zstd")!;
    expect(cell.ticks).toEqual(["15bps/50k", "15bps/100k", "30bps/50k"]);
  });

  it("renders tick as bps-only when batch label is missing", () => {
    const e = exp("e", "gtm", true, "zstd", "15bps", undefined, [iteration("itr_0", 1_000_000, 1)]);
    const [paper] = buildThroughputMatrix([e]);
    const cell = paper.sections[0].charts.find((c) => c.opt === "zstd")!;
    expect(cell.ticks).toEqual(["15bps"]);
  });

  it("skips experiments without a query suffix", () => {
    const e = exp("e", "", true, "zstd", "15bps", "50k", [iteration("itr_0", 1_000_000, 1)]);
    e.querySuffix = undefined;
    expect(buildThroughputMatrix([e])).toEqual([]);
  });

  it("flags cells with no data as empty", () => {
    const e = exp("e", "gtm", true, "zstd", "15bps", "50k", [iteration("itr_0", 1_000_000, 1)]);
    const [paper] = buildThroughputMatrix([e]);
    const encCell = paper.sections[0].charts.find((c) => c.opt === "raw_enc")!;
    expect(encCell.isEmpty).toBe(true);
    expect(encCell.ticks).toEqual([]);
  });
});
