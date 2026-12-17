import { useMemo, useState } from "react";
import { useExperimentStore } from "../store/experiments";
import { buildThroughputMatrix, sortTicks, type TickSortMode } from "../lib/throughputMatrix";
import { IterationBarChart } from "../components/charts/IterationBarChart";
import { formatQueryLabel } from "../lib/parseLabels";
import { optKeyLabel } from "../lib/optMode";

export function ThroughputChartsPage() {
  const experiments = useExperimentStore((s) => s.experiments);
  const papers = useMemo(() => buildThroughputMatrix(experiments), [experiments]);

  const [selectedQuery, setSelectedQuery] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<TickSortMode>("config");

  const activeQuery =
    selectedQuery && papers.some((p) => p.query === selectedQuery)
      ? selectedQuery
      : papers[0]?.query ?? null;
  const activePaper = papers.find((p) => p.query === activeQuery) ?? null;

  const sharedYMax = useMemo(() => {
    if (!activePaper) return undefined;
    let max = 0;
    for (const section of activePaper.sections) {
      for (const cell of section.charts) {
        for (const bars of Object.values(cell.barsPerTick)) {
          for (const bar of bars) {
            if (bar.throughputMBps > max) max = bar.throughputMBps;
          }
        }
      }
    }
    if (max === 0) return undefined;
    const step = niceStep(max);
    return Math.ceil(max / step) * step;
  }, [activePaper]);

  if (experiments.length === 0) {
    return (
      <div className="px-8 py-12 max-w-3xl mx-auto">
        <h1 className="text-2xl font-semibold text-[var(--color-heading)]">No experiments loaded</h1>
        <p className="mt-2 text-[var(--color-muted)]">Open a folder first.</p>
      </div>
    );
  }

  if (papers.length === 0) {
    return (
      <div className="px-8 py-12 max-w-3xl mx-auto">
        <h1 className="text-2xl font-semibold text-[var(--color-heading)]">No queryable experiments</h1>
        <p className="mt-2 text-[var(--color-muted)]">
          None of the loaded experiments have a recognised query suffix.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 flex flex-col gap-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--color-heading)]">Throughput by config</h1>
          <p className="text-xs text-[var(--color-muted)] mt-1">
            Per-iteration source throughput, grouped by buffered/unbuffered and opt-mode. Click any bar
            to open the iteration detail.
          </p>
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-1">
            <span className="text-xs text-[var(--color-muted)] mr-2">query:</span>
            {papers.map((p) => {
              const active = p.query === activeQuery;
              return (
                <button
                  key={p.query}
                  onClick={() => setSelectedQuery(p.query)}
                  className={`px-3 py-1 rounded-md border text-xs ${
                    active
                      ? "bg-[var(--color-accent-soft)] border-[var(--color-accent)] text-[var(--color-heading)]"
                      : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-heading)]"
                  }`}
                  title={p.query}
                >
                  {formatQueryLabel(p.query)}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <span className="text-xs text-[var(--color-muted)] mr-2">sort x:</span>
            <SortPill active={sortMode === "config"} onClick={() => setSortMode("config")}>
              bps/batch
            </SortPill>
            <SortPill active={sortMode === "throughput"} onClick={() => setSortMode("throughput")}>
              throughput
            </SortPill>
          </div>
        </div>
      </div>

      {activePaper && (
        <div className="flex flex-col gap-5">
          {activePaper.sections
            .map((section) => ({ section, cells: section.charts.filter((c) => !c.isEmpty) }))
            .filter(({ cells }) => cells.length > 0)
            .map(({ section, cells }) => (
              <section
                key={String(section.buffered)}
                className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]/40 p-4"
              >
                {section.buffered !== undefined && (
                  <h2 className="text-sm font-medium text-[var(--color-heading)] mb-3">
                    {section.buffered ? "Buffered" : "Unbuffered"}
                  </h2>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {cells.map((cell) => (
                    <IterationBarChart
                      key={cell.opt}
                      cell={sortTicks(cell, sortMode)}
                      title={optKeyLabel(cell.opt)}
                      yMax={sharedYMax}
                    />
                  ))}
                </div>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}

function niceStep(max: number): number {
  if (max <= 10) return 1;
  if (max <= 50) return 5;
  if (max <= 100) return 10;
  if (max <= 500) return 50;
  if (max <= 1000) return 100;
  const order = Math.pow(10, Math.floor(Math.log10(max)));
  return order;
}

function SortPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1 rounded-md border text-xs ${
        active
          ? "bg-[var(--color-accent-soft)] border-[var(--color-accent)] text-[var(--color-heading)]"
          : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-heading)]"
      }`}
    >
      {children}
    </button>
  );
}
