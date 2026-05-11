import type { ExperimentMeta, IterationRun } from "../types/domain";

export interface IterationSummary {
  iterationLabel: string;
  durationS: number;
  totalSourceBytes: number;
  totalSinkBytes: number;
  throughputMBps: number;
  batchesAtSource: number;
  batchesAtSink: number;
  hasMismatch: boolean;
  hasLegacy: boolean;
}

export function summarizeIteration(itr: IterationRun): IterationSummary {
  const durationS = Math.max(0, itr.iterationEndEpoch - itr.iterationStartEpoch);

  let totalSourceBytes = 0;
  let totalSinkBytes = 0;
  let batchesAtSource = 0;
  let batchesAtSink = 0;
  let hasMismatch = false;
  let hasLegacy = false;
  let minSourceStart = Number.POSITIVE_INFINITY;
  let maxSinkEnd = 0;

  for (const s of itr.streams) {
    if (s.source) {
      totalSourceBytes += s.source.totalBytes;
      if (s.source.startTime < minSourceStart) minSourceStart = s.source.startTime;
    }
    if (s.sink) {
      totalSinkBytes += s.sink.receivedBytes;
      if (s.sink.endTime > maxSinkEnd) maxSinkEnd = s.sink.endTime;
    }
    batchesAtSource += s.batchCounts.source;
    batchesAtSink += s.batchCounts.sink;
    if (!s.batchCounts.match) hasMismatch = true;
    if (s.legacy) hasLegacy = true;
  }

  if (!Number.isFinite(minSourceStart)) minSourceStart = itr.iterationStartEpoch;
  if (maxSinkEnd === 0) maxSinkEnd = itr.iterationEndEpoch;
  const span = Math.max(0, maxSinkEnd - minSourceStart);
  const throughputMBps = span > 0 ? totalSourceBytes / (span * 1_000_000) : 0;

  return {
    iterationLabel: itr.iterationLabel,
    durationS,
    totalSourceBytes,
    totalSinkBytes,
    throughputMBps,
    batchesAtSource,
    batchesAtSink,
    hasMismatch,
    hasLegacy,
  };
}

export interface ExperimentSummary {
  iterations: number;
  totalDurationS: number;
  avgThroughputMBps: number;
  hasMismatch: boolean;
  hasLegacy: boolean;
}

export function summarizeExperiment(meta: ExperimentMeta): ExperimentSummary {
  const itrSummaries = meta.iterations.map(summarizeIteration);
  const iterations = itrSummaries.length;
  const totalDurationS = itrSummaries.reduce((acc, s) => acc + s.durationS, 0);
  const avgThroughputMBps =
    iterations > 0
      ? itrSummaries.reduce((acc, s) => acc + s.throughputMBps, 0) / iterations
      : 0;
  return {
    iterations,
    totalDurationS,
    avgThroughputMBps,
    hasMismatch: itrSummaries.some((s) => s.hasMismatch),
    hasLegacy: itrSummaries.some((s) => s.hasLegacy),
  };
}
