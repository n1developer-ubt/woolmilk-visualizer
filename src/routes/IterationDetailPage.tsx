import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useExperimentByDir } from "../store/experiments";
import { TimelineGantt } from "../components/charts/TimelineGantt";
import { StageBreakdown } from "../components/charts/StageBreakdown";
import { IterationMetricsBox } from "../components/IterationMetricsBox";
import { BatchCountCards } from "../components/BatchCountCards";
import { BatchTable } from "../components/tables/BatchTable";
import { formatQueryLabel } from "../lib/parseLabels";
import { optLabel } from "../lib/optMode";

export function IterationDetailPage() {
  const { expDir, itr } = useParams();
  const meta = useExperimentByDir(expDir ? decodeURIComponent(expDir) : undefined);
  const iteration = meta?.iterations.find((i) => i.iterationLabel === itr);

  const [showSinkWork, setShowSinkWork] = useState(false);

  if (!meta) {
    return (
      <div className="p-8 text-[var(--color-muted)]">Experiment not loaded.</div>
    );
  }
  if (!iteration) {
    return (
      <div className="p-8 text-[var(--color-muted)]">Iteration not found.</div>
    );
  }

  return (
    <div className="p-6 flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-1">
          <Link
            to={`/experiments/${encodeURIComponent(meta.dirName)}`}
            className="inline-flex items-center gap-1 text-sm text-[var(--color-muted)] hover:text-[var(--color-heading)]"
          >
            <ArrowLeft size={14} /> {meta.experimentName}
          </Link>
          <h1 className="text-xl font-semibold text-[var(--color-heading)]">
            {meta.experimentName} · {iteration.iterationLabel}
          </h1>
          <div className="text-xs text-[var(--color-muted)]">
            bps={meta.bpsLabel}
            {meta.buffered !== undefined && ` · ${meta.buffered ? "buffered" : "unbuffered"}`} · opt=
            {optLabel(meta.compression, meta.encoded)}
            {meta.tuplesPerBatchLabel && ` · batch=${meta.tuplesPerBatchLabel}`}
            {meta.querySuffix && ` · query=${formatQueryLabel(meta.querySuffix)}`}
          </div>
        </div>
      </div>

      <IterationMetricsBox iteration={iteration} />

      <Section title="Batch counts (src / proc / sink)">
        <BatchCountCards iteration={iteration} />
      </Section>

      <Section
        title="Timeline"
        rightSlot={
          <label className="text-xs text-[var(--color-muted)] inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={showSinkWork}
              onChange={(e) => setShowSinkWork(e.target.checked)}
            />
            show sink work_times overlay
          </label>
        }
      >
        <TimelineGantt iteration={iteration} showSinkWork={showSinkWork} />
      </Section>

      <Section title="Processing metrics (per-stream stage breakdown)">
        <StageBreakdown iteration={iteration} />
      </Section>

      <Section title="Per-batch detail">
        <BatchTable iteration={iteration} />
      </Section>
    </div>
  );
}

function Section({
  title,
  children,
  rightSlot,
}: {
  title: string;
  children: React.ReactNode;
  rightSlot?: React.ReactNode;
}) {
  return (
    <section className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-medium text-[var(--color-heading)]">{title}</h2>
        {rightSlot}
      </div>
      {children}
    </section>
  );
}
