import type { IterationRun } from "../types/domain";
import { formatBytes, formatMiBps } from "../lib/time";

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
}

function aggregate(iteration: IterationRun): Aggregate {
  let totalSent = 0;
  let totalReceived = 0;
  let totalInputRows = 0;
  let totalOutputRows = 0;
  let rowsKnown = false;
  let minSourceStart = Number.POSITIVE_INFINITY;
  let maxSinkEnd = 0;

  for (const s of iteration.streams) {
    if (s.source) {
      totalSent += s.source.totalBytes;
      if (s.source.startTime < minSourceStart) minSourceStart = s.source.startTime;
    }
    if (s.sink) {
      totalReceived += s.sink.receivedBytes;
      if (s.sink.endTime > maxSinkEnd) maxSinkEnd = s.sink.endTime;
    }
    if (
      s.processing &&
      typeof s.processing.inputRows === "number" &&
      typeof s.processing.outputRows === "number"
    ) {
      totalInputRows += s.processing.inputRows;
      totalOutputRows += s.processing.outputRows;
      rowsKnown = true;
    }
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
  };
}

export function IterationMetricsBox({ iteration }: Props) {
  const a = aggregate(iteration);
  const wallClock = Math.max(0, iteration.iterationEndEpoch - iteration.iterationStartEpoch);
  const endToEndSpan = Math.max(0, a.maxSinkEnd - a.minSourceStart);
  const totalThroughputMBps =
    endToEndSpan > 0 ? a.totalSent / (endToEndSpan * 1_000_000) : 0;

  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <h3 className="text-sm font-medium text-white mb-3">Iteration metrics</h3>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-3 text-sm">
        <Metric label="Wall clock" value={`${wallClock.toFixed(2)} s`} />
        <Metric label="Sent (source)" value={formatBytes(a.totalSent)} />
        <Metric label="Received (sink)" value={formatBytes(a.totalReceived)} />
        <Metric
          label="Total throughput"
          value={formatMiBps(totalThroughputMBps)}
          sub={`source bytes / (last sink end − first source start) = ${endToEndSpan.toFixed(2)} s`}
        />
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
      <span className="text-white font-medium">{value}</span>
      {sub && <span className="text-[var(--color-muted)] text-xs mt-0.5">{sub}</span>}
    </div>
  );
}
