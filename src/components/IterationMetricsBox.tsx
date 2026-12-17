import type { IterationRun } from "../types/domain";
import { formatBytes, formatMBps } from "../lib/time";

interface Props {
  iteration: IterationRun;
}

interface Aggregate {
  totalSent: number;
  totalReceived: number;
  totalInputRows: number;
  totalOutputRows: number;
  rowsKnown: boolean;
  filteredRatioRows: number;
  minSourceStart: number;
  maxSinkEnd: number;
  totalSentCompressed: number;
  sourceCompressionKnown: boolean;
  totalProcOut: number;
  totalProcOutCompressed: number;
  procCompressionKnown: boolean;
}

function aggregate(iteration: IterationRun): Aggregate {
  let totalSent = 0;
  let totalReceived = 0;
  let totalInputRows = 0;
  let totalOutputRows = 0;
  let rowsKnown = false;
  let minSourceStart = Number.POSITIVE_INFINITY;
  let maxSinkEnd = 0;
  let totalSentCompressed = 0;
  let sourceCompressionKnown = false;
  let totalProcOut = 0;
  let totalProcOutCompressed = 0;
  let procCompressionKnown = false;

  for (const s of iteration.streams) {
    if (s.source) {
      totalSent += s.source.totalBytes;
      if (s.source.startTime < minSourceStart) minSourceStart = s.source.startTime;
      if (typeof s.source.totalCompressedBytes === "number") {
        totalSentCompressed += s.source.totalCompressedBytes;
        sourceCompressionKnown = true;
      }
    }
    if (s.sink) {
      totalReceived += s.sink.receivedBytes;
      if (s.sink.endTime > maxSinkEnd) maxSinkEnd = s.sink.endTime;
    }
    if (s.processing && typeof s.processing.outputCompressedBytes === "number") {
      totalProcOut += s.processing.outputBytes;
      totalProcOutCompressed += s.processing.outputCompressedBytes;
      procCompressionKnown = true;
    }
  }

  // Row counts must use one stage per pipeline, not every processing node.
  // In multi-tier topologies downstream relay nodes reuse the upstream
  // sourceNodeId and pass rows through unfiltered, so summing all stages both
  // double-counts relays and (via the stream-map key collision) drops stages.
  // The entry stage holds the raw source volume (largest inputRows); its
  // input/output give the true end-to-end rows for that pipeline.
  const entryByPipeline = new Map<string, { inputRows: number; outputRows: number }>();
  for (const entries of Object.values(iteration.processingByAddress)) {
    for (const p of entries) {
      if (typeof p.inputRows !== "number" || typeof p.outputRows !== "number") continue;
      const key = `${p.sourceNodeId}::${p.threadId}`;
      const cur = entryByPipeline.get(key);
      if (!cur || p.inputRows > cur.inputRows) {
        entryByPipeline.set(key, { inputRows: p.inputRows, outputRows: p.outputRows });
      }
    }
  }
  for (const p of entryByPipeline.values()) {
    totalInputRows += p.inputRows;
    totalOutputRows += p.outputRows;
    rowsKnown = true;
  }

  if (!Number.isFinite(minSourceStart)) minSourceStart = iteration.iterationStartEpoch;
  if (maxSinkEnd === 0) maxSinkEnd = iteration.iterationEndEpoch;

  const filteredRatioRows =
    rowsKnown && totalInputRows > 0 ? 1 - totalOutputRows / totalInputRows : 0;

  return {
    totalSent,
    totalReceived,
    totalInputRows,
    totalOutputRows,
    rowsKnown,
    filteredRatioRows,
    minSourceStart,
    maxSinkEnd,
    totalSentCompressed,
    sourceCompressionKnown,
    totalProcOut,
    totalProcOutCompressed,
    procCompressionKnown,
  };
}

export function IterationMetricsBox({ iteration }: Props) {
  const a = aggregate(iteration);
  const wallClock = Math.max(0, iteration.iterationEndEpoch - iteration.iterationStartEpoch);
  const endToEndSpan = Math.max(0, a.maxSinkEnd - a.minSourceStart);
  const totalThroughputMBps =
    endToEndSpan > 0 ? a.totalSent / (endToEndSpan * 1_000_000) : 0;
  const sourceStreamCount = iteration.streams.filter((s) => s.source).length;
  const procStreamCount = iteration.streams.filter(
    (s) => s.processing && typeof s.processing.outputCompressedBytes === "number"
  ).length;
  const acrossSourceLabel = `summed across ${sourceStreamCount} source stream${sourceStreamCount === 1 ? "" : "s"}`;
  const acrossProcLabel = `summed across ${procStreamCount} processing stream${procStreamCount === 1 ? "" : "s"}`;

  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <h3 className="text-sm font-medium text-[var(--color-heading)] mb-3">Iteration metrics</h3>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-3 text-sm">
        <Metric label="Wall clock" value={`${wallClock.toFixed(2)} s`} />
        <Metric label="Sent (source)" value={formatBytes(a.totalSent)} />
        <Metric label="Received (sink)" value={formatBytes(a.totalReceived)} />
        <Metric
          label="Total throughput"
          value={formatMBps(totalThroughputMBps)}
          sub={`source bytes / (last sink end − first source start) = ${endToEndSpan.toFixed(2)} s`}
        />
      </div>

      <h4 className="text-xs font-medium text-[var(--color-muted)] mt-5 mb-2 uppercase tracking-wide">
        Compression (IPC payload size)
      </h4>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3 text-sm">
        {a.sourceCompressionKnown ? (
          <>
            <Metric
              label="Source uncompressed"
              value={formatBytes(a.totalSent)}
              sub={acrossSourceLabel}
            />
            <Metric
              label="Source on wire"
              value={formatBytes(a.totalSentCompressed)}
              sub={acrossSourceLabel}
            />
            <Metric
              label="Source ratio"
              value={
                a.totalSentCompressed > 0
                  ? `${(a.totalSent / a.totalSentCompressed).toFixed(2)}×`
                  : "—"
              }
              sub={`saved ${formatBytes(Math.max(0, a.totalSent - a.totalSentCompressed))}`}
            />
          </>
        ) : (
          <Metric
            label="Source ratio (legacy log)"
            value="—"
            sub="re-run with the updated source node to record payload sizes"
          />
        )}
        {a.procCompressionKnown && (
          <>
            <Metric
              label="Proc output uncompressed"
              value={formatBytes(a.totalProcOut)}
              sub={acrossProcLabel}
            />
            <Metric
              label="Proc output on wire"
              value={formatBytes(a.totalProcOutCompressed)}
              sub={acrossProcLabel}
            />
            <Metric
              label="Proc output ratio"
              value={
                a.totalProcOutCompressed > 0
                  ? `${(a.totalProcOut / a.totalProcOutCompressed).toFixed(2)}×`
                  : "—"
              }
              sub={`saved ${formatBytes(Math.max(0, a.totalProcOut - a.totalProcOutCompressed))}`}
            />
          </>
        )}
      </div>

      <h4 className="text-xs font-medium text-[var(--color-muted)] mt-5 mb-2 uppercase tracking-wide">
        Filter ratio (SQL query selectivity)
      </h4>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3 text-sm">
        {a.rowsKnown ? (
          <>
            <Metric label="Rows in" value={a.totalInputRows.toLocaleString()} />
            <Metric label="Rows out" value={a.totalOutputRows.toLocaleString()} />
            <Metric
              label="Filter ratio"
              value={`${(a.filteredRatioRows * 100).toFixed(2)}%`}
              sub={`1 − rows_out / rows_in = ${a.totalOutputRows.toLocaleString()} / ${a.totalInputRows.toLocaleString()}`}
            />
          </>
        ) : (
          <Metric
            label="Filter ratio (legacy log)"
            value="—"
            sub="re-run with the updated processing node to get row-level filter ratio"
          />
        )}
      </div>
    </div>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[var(--color-muted)] text-xs">{label}</span>
      <span className="text-[var(--color-heading)] font-medium">{value}</span>
      {sub && <span className="text-[var(--color-muted)] text-xs mt-0.5">{sub}</span>}
    </div>
  );
}
