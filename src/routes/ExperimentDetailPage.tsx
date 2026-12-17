import { Link, useParams } from "react-router-dom";
import { ArrowLeft, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useExperimentByDir } from "../store/experiments";
import { summarizeIteration, summarizeExperiment } from "../lib/experimentSummary";
import { formatBytes, formatTimestamp, formatMBps } from "../lib/time";
import { formatQueryLabel } from "../lib/parseLabels";
import { optLabel } from "../lib/optMode";

export function ExperimentDetailPage() {
  const { expDir } = useParams();
  const meta = useExperimentByDir(expDir ? decodeURIComponent(expDir) : undefined);

  if (!meta) {
    return (
      <div className="p-8 text-[var(--color-muted)]">
        Experiment not loaded. <Link to="/experiments" className="text-[var(--color-accent)]">Go back</Link>.
      </div>
    );
  }

  const summary = summarizeExperiment(meta);

  const procAddrs = new Set<string>();
  const sinkAddrs = new Set<string>();
  const sourceAddrs = new Set<string>();
  for (const itr of meta.iterations) {
    Object.keys(itr.processingByAddress).forEach((a) => procAddrs.add(a));
    Object.keys(itr.sinksByAddress).forEach((a) => sinkAddrs.add(a));
    Object.keys(itr.sourcesByAddress).forEach((a) => sourceAddrs.add(a));
  }

  return (
    <div className="p-6 flex flex-col gap-6">
      <div>
        <Link
          to="/experiments"
          className="inline-flex items-center gap-1 text-sm text-[var(--color-muted)] hover:text-[var(--color-heading)]"
        >
          <ArrowLeft size={14} /> All experiments
        </Link>
        <h1 className="text-2xl font-semibold text-[var(--color-heading)] mt-1">{meta.experimentName}</h1>
        <div className="text-xs text-[var(--color-muted)] mt-1">
          {formatTimestamp(meta.timestamp)} · bps={meta.bpsLabel}
          {meta.buffered !== undefined && ` · ${meta.buffered ? "buffered" : "unbuffered"}`} · opt=
          {optLabel(meta.compression, meta.encoded)}
          {meta.querySuffix && ` · query=${formatQueryLabel(meta.querySuffix)}`}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
        <Stat label="Iterations" value={summary.iterations.toString()} />
        <Stat label="Total dur" value={`${summary.totalDurationS.toFixed(2)} s`} />
        <Stat
          label="Throughput"
          value={formatMBps(summary.avgThroughputMBps)}
        />
      </div>

      <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm">
        <h3 className="text-sm font-medium text-[var(--color-heading)] mb-3">Cluster nodes seen</h3>
        <div className="flex flex-col gap-1 text-[var(--color-muted)]">
          <div>
            <span className="text-[var(--color-heading)]">sources:</span>{" "}
            {Array.from(sourceAddrs).sort().join(", ") || "—"}
          </div>
          <div>
            <span className="text-[var(--color-heading)]">processing:</span>{" "}
            {Array.from(procAddrs).sort().join(", ") || "—"}
          </div>
          <div>
            <span className="text-[var(--color-heading)]">sinks:</span>{" "}
            {Array.from(sinkAddrs).sort().join(", ") || "—"}
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-sm font-medium text-[var(--color-heading)] mb-3">Iterations</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {meta.iterations.map((itr) => {
            const s = summarizeIteration(itr);
            return (
              <Link
                key={itr.iterationLabel}
                to={`/experiments/${encodeURIComponent(meta.dirName)}/${itr.iterationLabel}`}
                className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4 hover:border-[var(--color-accent)] transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-medium text-[var(--color-heading)]">{itr.iterationLabel}</span>
                  {s.hasMismatch ? (
                    <span className="inline-flex items-center gap-1 text-xs text-[var(--color-bad)]">
                      <AlertTriangle size={12} /> mismatch
                    </span>
                  ) : (
                    <CheckCircle2 size={14} className="text-[var(--color-good)]" />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 text-xs">
                  <KV label="dur" value={`${s.durationS.toFixed(2)} s`} />
                  <KV label="streams" value={itr.streams.length.toString()} />
                  <KV label="src bytes" value={formatBytes(s.totalSourceBytes)} />
                  <KV label="sink bytes" value={formatBytes(s.totalSinkBytes)} />
                  <KV label="throughput" value={`${s.throughputMBps.toFixed(2)} MB/s`} />
                  <KV
                    label="batches"
                    value={`${s.batchesAtSource}→${s.batchesAtSink}`}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
      <div className="text-xs text-[var(--color-muted)]">{label}</div>
      <div className="text-lg font-medium text-[var(--color-heading)] mt-1">{value}</div>
    </div>
  );
}

function KV({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[var(--color-muted)] uppercase tracking-wide">{label}</div>
      <div className="text-[var(--color-heading)] font-mono">{value}</div>
    </div>
  );
}
