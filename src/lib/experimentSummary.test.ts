import { describe, it, expect } from "vitest";
import { summarizeIteration, summarizeExperiment } from "./experimentSummary";
import type {
  ExperimentMeta,
  IterationRun,
  ProcessingStreamEntry,
  SinkStreamEntry,
  SourceStreamEntry,
  StreamRun,
} from "../types/domain";

function source(
  sourceNodeId: number,
  thread: number,
  startTime: number,
  endTime: number,
  totalBytes: number
): SourceStreamEntry {
  return {
    thread,
    experimentId: 0,
    iterationId: 0,
    sourceNodeId,
    sendTimes: [
      [startTime, startTime + (endTime - startTime) / 2, `${sourceNodeId}:${thread}:0`] as const,
      [startTime + (endTime - startTime) / 2, endTime, `${sourceNodeId}:${thread}:1`] as const,
    ],
    totalBytes,
    startTime,
    endTime,
    mbps: 0,
    gbps: 0,
    nodeAddress: `127.0.0.1:821${sourceNodeId}`,
    filePath: "p",
  };
}

function processing(
  sourceNodeId: number,
  thread: number,
  startTime: number,
  totalTime: number,
  inputBytes: number,
  outputBytes: number,
  modern = true
): ProcessingStreamEntry {
  const e = endTime(startTime, totalTime);
  return {
    experimentId: 0,
    iterationId: 0,
    sourceNodeId,
    threadId: thread,
    inputBytes,
    outputBytes,
    filteredRatio: 1 - outputBytes / inputBytes,
    startTime,
    endTime: e,
    totalTime,
    mbps: 0,
    gbps: 0,
    receiving: 0,
    decoding: modern ? 0 : undefined,
    querying: 0,
    encoding: modern ? 0 : undefined,
    sending: 0,
    queueWait: modern ? 0 : undefined,
    forwardTimes: [
      [startTime, startTime + totalTime / 2, `${sourceNodeId}:${thread}:0`] as const,
      [startTime + totalTime / 2, e, `${sourceNodeId}:${thread}:1`] as const,
    ],
    nodeAddress: `127.0.0.1:881${5 + thread}`,
    filePath: "p",
  };
}

function sink(
  sourceNodeId: number,
  thread: number,
  startTime: number,
  endTime: number,
  receivedBytes: number
): SinkStreamEntry {
  return {
    experimentId: 0,
    iterationId: 0,
    sourceNodeId,
    threadId: thread,
    receivedBytes,
    startTime,
    endTime,
    duration: endTime - startTime,
    mbps: 0,
    gbps: 0,
    receiveTimes: [
      [startTime, startTime + (endTime - startTime) / 2, `${sourceNodeId}:${thread}:0`] as const,
      [startTime + (endTime - startTime) / 2, endTime, `${sourceNodeId}:${thread}:1`] as const,
    ],
    workTimes: [],
    nodeAddress: `127.0.0.1:882${thread}`,
    filePath: "p",
  };
}

function endTime(s: number, dur: number) {
  return s + dur;
}

function makeStream(opts: {
  sourceNodeId: number;
  threadId: number;
  source: SourceStreamEntry;
  processing: ProcessingStreamEntry;
  sink: SinkStreamEntry;
  matchCounts: { source: number; processing: number; sink: number };
  legacy?: boolean;
}): StreamRun {
  return {
    sourceNodeId: opts.sourceNodeId,
    threadId: opts.threadId,
    source: opts.source,
    processing: opts.processing,
    sink: opts.sink,
    batchCounts: {
      ...opts.matchCounts,
      match:
        opts.matchCounts.source === opts.matchCounts.processing &&
        opts.matchCounts.processing === opts.matchCounts.sink &&
        opts.matchCounts.source > 0,
    },
    legacy: !!opts.legacy,
  };
}

function makeIteration(streams: StreamRun[]): IterationRun {
  let minStart = Infinity;
  let maxEnd = 0;
  for (const s of streams) {
    for (const r of [s.source, s.processing, s.sink]) {
      if (!r) continue;
      if (r.startTime < minStart) minStart = r.startTime;
      const end = "endTime" in r ? r.endTime : 0;
      if (end > maxEnd) maxEnd = end;
    }
  }
  const sourcesByAddress: Record<string, SourceStreamEntry[]> = {};
  const processingByAddress: Record<string, ProcessingStreamEntry[]> = {};
  const sinksByAddress: Record<string, SinkStreamEntry[]> = {};
  for (const s of streams) {
    if (s.source) (sourcesByAddress[s.source.nodeAddress] ??= []).push(s.source);
    if (s.processing) (processingByAddress[s.processing.nodeAddress] ??= []).push(s.processing);
    if (s.sink) (sinksByAddress[s.sink.nodeAddress] ??= []).push(s.sink);
  }
  return {
    iterationLabel: "itr_0",
    streams,
    sourcesByAddress,
    processingByAddress,
    sinksByAddress,
    iterationStartEpoch: minStart,
    iterationEndEpoch: maxEnd,
  };
}

describe("summarizeIteration", () => {
  it("computes total bytes, throughput, batch counts, and flags", () => {
    const s1 = makeStream({
      sourceNodeId: 0,
      threadId: 0,
      source: source(0, 0, 100.0, 100.5, 1_000_000),
      processing: processing(0, 0, 100.05, 0.45, 1_000_000, 950_000),
      sink: sink(0, 0, 100.1, 100.5, 950_000),
      matchCounts: { source: 2, processing: 2, sink: 2 },
    });
    const s2 = makeStream({
      sourceNodeId: 1,
      threadId: 1,
      source: source(1, 1, 100.0, 100.5, 1_000_000),
      processing: processing(1, 1, 100.05, 0.45, 1_000_000, 950_000),
      sink: sink(1, 1, 100.1, 100.5, 950_000),
      matchCounts: { source: 2, processing: 2, sink: 2 },
    });
    const iter = makeIteration([s1, s2]);
    const r = summarizeIteration(iter);

    expect(r.totalSourceBytes).toBe(2_000_000);
    expect(r.totalSinkBytes).toBe(1_900_000);
    expect(r.batchesAtSource).toBe(4);
    expect(r.batchesAtSink).toBe(4);
    expect(r.hasMismatch).toBe(false);
    expect(r.hasLegacy).toBe(false);
    expect(r.durationS).toBeCloseTo(0.5);
    // throughput = totalSent / (max sink end - min source start) = 2,000,000 / (100.5 - 100.0) = 4_000_000 bytes/s = 4 MB/s
    expect(r.throughputMBps).toBeCloseTo(4.0);
  });

  it("flags hasMismatch when batch counts differ", () => {
    const stream = makeStream({
      sourceNodeId: 0,
      threadId: 0,
      source: source(0, 0, 100.0, 100.5, 1000),
      processing: processing(0, 0, 100.05, 0.45, 1000, 1000),
      sink: sink(0, 0, 100.1, 100.5, 1000),
      matchCounts: { source: 5, processing: 5, sink: 10 },
    });
    const r = summarizeIteration(makeIteration([stream]));
    expect(r.hasMismatch).toBe(true);
  });

  it("flags hasLegacy when any stream is legacy", () => {
    const stream = makeStream({
      sourceNodeId: 0,
      threadId: 0,
      source: source(0, 0, 100.0, 100.5, 1000),
      processing: processing(0, 0, 100.05, 0.45, 1000, 1000, false),
      sink: sink(0, 0, 100.1, 100.5, 1000),
      matchCounts: { source: 2, processing: 2, sink: 2 },
      legacy: true,
    });
    const r = summarizeIteration(makeIteration([stream]));
    expect(r.hasLegacy).toBe(true);
  });

  it("returns 0 throughput when source bytes are zero or span is zero", () => {
    const stream = makeStream({
      sourceNodeId: 0,
      threadId: 0,
      source: source(0, 0, 100.0, 100.0, 0),
      processing: processing(0, 0, 100.0, 0, 0, 0),
      sink: sink(0, 0, 100.0, 100.0, 0),
      matchCounts: { source: 0, processing: 0, sink: 0 },
    });
    const r = summarizeIteration(makeIteration([stream]));
    expect(r.throughputMBps).toBe(0);
  });
});

describe("summarizeExperiment", () => {
  it("averages throughput across iterations", () => {
    const itr1 = makeIteration([
      makeStream({
        sourceNodeId: 0,
        threadId: 0,
        source: source(0, 0, 100.0, 100.5, 4_000_000),
        processing: processing(0, 0, 100.05, 0.45, 4_000_000, 4_000_000),
        sink: sink(0, 0, 100.1, 100.5, 4_000_000),
        matchCounts: { source: 1, processing: 1, sink: 1 },
      }),
    ]);
    const itr2 = makeIteration([
      makeStream({
        sourceNodeId: 0,
        threadId: 0,
        source: source(0, 0, 200.0, 201.0, 8_000_000),
        processing: processing(0, 0, 200.05, 0.95, 8_000_000, 8_000_000),
        sink: sink(0, 0, 200.1, 201.0, 8_000_000),
        matchCounts: { source: 1, processing: 1, sink: 1 },
      }),
    ]);
    const meta: ExperimentMeta = {
      dirName: "20260101_000000_maxbps_buffered_none",
      experimentName: "maxbps_buffered_none",
      timestamp: new Date(),
      bpsLabel: "maxbps",
      buffered: true,
      compression: "raw",
      encoded: false,
      iterations: [
        { ...itr1, iterationLabel: "itr_0" },
        { ...itr2, iterationLabel: "itr_1" },
      ],
    };
    const s = summarizeExperiment(meta);
    expect(s.iterations).toBe(2);
    expect(s.totalDurationS).toBeCloseTo(1.5);
    // itr1 throughput = 4_000_000 / 0.5 / 1_000_000 = 8 MB/s
    // itr2 throughput = 8_000_000 / 1.0 / 1_000_000 = 8 MB/s
    expect(s.avgThroughputMBps).toBeCloseTo(8.0);
  });
});
