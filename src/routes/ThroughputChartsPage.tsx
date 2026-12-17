import { useMemo } from "react";
import { X } from "lucide-react";
import { useExperimentStore } from "../store/experiments";
import { buildThroughputMatrix, sortTicks, type ChartCell } from "../lib/throughputMatrix";
import { IterationBarChart } from "../components/charts/IterationBarChart";
import { formatQueryLabel, parseBatchNumeric } from "../lib/parseLabels";
import { optKeyLabel } from "../lib/optMode";
import { FilterPill, PillGroup } from "../components/FilterPill";
import { useChartFilters, type Encoding } from "../store/chartFilters";
import type { Codec } from "../types/domain";

const CODECS: readonly Codec[] = ["raw", "lz4", "zstd"];
const CODEC_LABEL: Record<Codec, string> = { raw: "None", lz4: "LZ4", zstd: "Zstd" };
const ENCODINGS: readonly Encoding[] = ["off", "on"];
const ENCODING_LABEL: Record<Encoding, string> = { off: "Off", on: "On" };
const BUFFER_LABEL = { buffered: "Buffered", unbuffered: "Unbuffered" } as const;

interface ChartGroup {
  key: string;
  title?: string;
  charts: { key: string; title: string; cell: ChartCell }[];
}

function bufferTitle(buffered: boolean | undefined): string | undefined {
  return buffered === undefined ? undefined : buffered ? "Buffered" : "Unbuffered";
}

export function ThroughputChartsPage() {
  const experiments = useExperimentStore((s) => s.experiments);
  const {
    query: selectedQuery,
    sortMode,
    groupBy,
    buffered: bufferedFilter,
    codec: codecFilter,
    encoding: encodingFilter,
    batch: batchFilter,
    setQuery,
    setSortMode,
    setGroupBy,
    toggle,
    clear,
  } = useChartFilters();

  const queries = useMemo(
    () => Array.from(new Set(experiments.map((e) => e.querySuffix).filter((q): q is string => !!q))).sort(),
    [experiments]
  );
  const batches = useMemo(
    () =>
      Array.from(new Set(experiments.map((e) => e.tuplesPerBatchLabel).filter((b): b is string => !!b))).sort(
        (a, b) => parseBatchNumeric(a) - parseBatchNumeric(b)
      ),
    [experiments]
  );
  const hasBuffering = experiments.some((e) => e.buffered !== undefined);
  const activeQuery = selectedQuery && queries.includes(selectedQuery) ? selectedQuery : queries[0] ?? null;

  // filter runs first; charts and bars without runs then drop out on their own.
  const visible = useMemo(
    () =>
      experiments.filter(
        (e) =>
          e.querySuffix === activeQuery &&
          (bufferedFilter.size === 0 ||
            (e.buffered !== undefined && bufferedFilter.has(e.buffered ? "buffered" : "unbuffered"))) &&
          (codecFilter.size === 0 || codecFilter.has(e.compression)) &&
          (encodingFilter.size === 0 || encodingFilter.has(e.encoded ? "on" : "off")) &&
          (batchFilter.size === 0 || (!!e.tuplesPerBatchLabel && batchFilter.has(e.tuplesPerBatchLabel)))
      ),
    [experiments, activeQuery, bufferedFilter, codecFilter, encodingFilter, batchFilter]
  );
  const paper = useMemo(() => buildThroughputMatrix(visible)[0] ?? null, [visible]);

  const groups = useMemo<ChartGroup[]>(() => {
    if (!paper) return [];
    const placed = paper.sections.flatMap((section) =>
      section.charts.filter((c) => !c.isEmpty).map((cell) => ({ buffered: section.buffered, cell }))
    );
    if (groupBy === "buffering") {
      return paper.sections.map((section) => ({
        key: String(section.buffered),
        title: bufferTitle(section.buffered),
        charts: placed
          .filter((p) => p.buffered === section.buffered)
          .map((p) => ({ key: p.cell.opt, title: optKeyLabel(p.cell.opt), cell: p.cell })),
      }));
    }
    // one section per compression; buffered and unbuffered side by side, plain row then encoded row.
    return CODECS.map((codec) => ({
      key: codec,
      title: codec === "raw" ? "No compression" : CODEC_LABEL[codec],
      charts: placed
        .filter((p) => p.cell.opt.replace("_enc", "") === codec)
        .sort(
          (a, b) =>
            Number(a.cell.opt.endsWith("_enc")) - Number(b.cell.opt.endsWith("_enc")) ||
            Number(b.buffered ?? false) - Number(a.buffered ?? false)
        )
        .map((p) => ({
          key: `${p.buffered}-${p.cell.opt}`,
          title: [bufferTitle(p.buffered), p.cell.opt.endsWith("_enc") ? "Encoded" : "Not encoded"]
            .filter(Boolean)
            .join(" · "),
          cell: p.cell,
        })),
    }));
  }, [paper, groupBy]);

  const shownGroups = useMemo(() => groups.filter((g) => g.charts.length > 0), [groups]);

  const sharedYMax = useMemo(() => {
    let max = 0;
    for (const g of shownGroups)
      for (const c of g.charts)
        for (const bars of Object.values(c.cell.barsPerTick))
          for (const bar of bars) if (bar.throughputMBps > max) max = bar.throughputMBps;
    if (max === 0) return undefined;
    const step = niceStep(max);
    return Math.ceil(max / step) * step;
  }, [shownGroups]);

  const anyFilter = bufferedFilter.size + codecFilter.size + encodingFilter.size + batchFilter.size > 0;

  if (experiments.length === 0) {
    return (
      <div className="px-8 py-12 max-w-3xl mx-auto">
        <h1 className="text-2xl font-semibold text-[var(--color-heading)]">No experiments loaded</h1>
        <p className="mt-2 text-[var(--color-muted)]">Open a folder first.</p>
      </div>
    );
  }

  if (queries.length === 0) {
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
      <div>
        <h1 className="text-xl font-semibold text-[var(--color-heading)]">Throughput by config</h1>
        <p className="text-sm text-[var(--color-muted)] mt-1">
          Per-iteration source throughput. Choose which charts to show below; click any bar to open the
          iteration detail.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 flex flex-col gap-4">
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <PillGroup label="Query">
            {queries.map((q) => (
              <FilterPill key={q} active={q === activeQuery} onClick={() => setQuery(q)} title={q}>
                {formatQueryLabel(q)}
              </FilterPill>
            ))}
          </PillGroup>
          <PillGroup label="Group by">
            <FilterPill active={groupBy === "buffering"} onClick={() => setGroupBy("buffering")}>
              Buffering
            </FilterPill>
            <FilterPill active={groupBy === "compression"} onClick={() => setGroupBy("compression")}>
              Compression
            </FilterPill>
          </PillGroup>
          <PillGroup label="Sort by">
            <FilterPill active={sortMode === "config"} onClick={() => setSortMode("config")}>
              Rate and batch
            </FilterPill>
            <FilterPill active={sortMode === "throughput"} onClick={() => setSortMode("throughput")}>
              Throughput
            </FilterPill>
          </PillGroup>
        </div>

        <div className="border-t border-[var(--color-border)]" />

        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          {hasBuffering && (
            <PillGroup label="Buffering">
              {(["buffered", "unbuffered"] as const).map((b) => (
                <FilterPill key={b} active={bufferedFilter.has(b)} onClick={() => toggle("buffered", b)}>
                  {BUFFER_LABEL[b]}
                </FilterPill>
              ))}
            </PillGroup>
          )}
          <PillGroup label="Compression">
            {CODECS.map((c) => (
              <FilterPill key={c} active={codecFilter.has(c)} onClick={() => toggle("codec", c)}>
                {CODEC_LABEL[c]}
              </FilterPill>
            ))}
          </PillGroup>
          <PillGroup label="Encoding">
            {ENCODINGS.map((v) => (
              <FilterPill key={v} active={encodingFilter.has(v)} onClick={() => toggle("encoding", v)}>
                {ENCODING_LABEL[v]}
              </FilterPill>
            ))}
          </PillGroup>
          {batches.length > 0 && (
            <PillGroup label="Batch size">
              {batches.map((b) => (
                <FilterPill key={b} active={batchFilter.has(b)} onClick={() => toggle("batch", b)}>
                  {b}
                </FilterPill>
              ))}
            </PillGroup>
          )}
          {anyFilter && (
            <button
              onClick={clear}
              className="ml-auto inline-flex items-center gap-1 h-8 text-sm text-[var(--color-muted)] hover:text-[var(--color-heading)]"
            >
              <X size={14} /> Clear filters
            </button>
          )}
        </div>
      </div>

      {shownGroups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-10 text-center text-sm text-[var(--color-muted)]">
          No runs match these choices.
          {anyFilter && (
            <button onClick={clear} className="ml-2 text-[var(--color-accent)] hover:underline">
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {shownGroups.map((group) => (
            <section
              key={group.key}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]/40 p-4"
            >
              {group.title && (
                <h2 className="text-sm font-medium text-[var(--color-heading)] mb-3">{group.title}</h2>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.charts.map((chart) => (
                  <IterationBarChart
                    key={chart.key}
                    cell={sortTicks(chart.cell, sortMode)}
                    title={chart.title}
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
