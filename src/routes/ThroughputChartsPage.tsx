import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { useExperimentStore } from "../store/experiments";
import { buildThroughputMatrix, type ChartCell, type QueryPaper } from "../lib/throughputMatrix";
import { IterationBarChart } from "../components/charts/IterationBarChart";
import { formatQueryLabel, parseBatchNumeric } from "../lib/parseLabels";
import { OPT_KEYS, optKeyLabel } from "../lib/optMode";
import { FilterPill, PillGroup } from "../components/FilterPill";
import { useChartFilters, type ChartGroupBy, type Encoding } from "../store/chartFilters";
import { batchColor, FOLDER_COLOR_SETS, folderColor } from "../lib/colors";
import { cellToChart, cellToMeanChart, chartMax, mergeCharts, sortChartTicks, type BarChartData } from "../lib/barChartData";
import { folderTitle, loadSavedExperiments } from "../lib/savedFolders";
import type { Codec, ExperimentMeta } from "../types/domain";

const CODECS: readonly Codec[] = ["raw", "lz4", "zstd"];
const CODEC_LABEL: Record<Codec, string> = { raw: "None", lz4: "LZ4", zstd: "Zstd" };
const ENCODINGS: readonly Encoding[] = ["off", "on"];
const ENCODING_LABEL: Record<Encoding, string> = { off: "Off", on: "On" };
const BUFFER_LABEL = { buffered: "Buffered", unbuffered: "Unbuffered" } as const;
const BUFFER_ORDER: (boolean | undefined)[] = [true, false, undefined];

/** one folder's runs on the page, with the colour set it is drawn in. */
interface Source {
  id: string;
  title: string;
  slot: number;
  experiments: ExperimentMeta[];
}

interface PlacedChart {
  groupKey: string;
  groupTitle?: string;
  groupRank: number;
  chartKey: string;
  chartTitle: string;
  chartRank: number;
  cell: ChartCell;
}

interface ChartGroup {
  key: string;
  title?: string;
  charts: { key: string; title: string; data: BarChartData }[];
}

function bufferTitle(buffered: boolean | undefined): string | undefined {
  return buffered === undefined ? undefined : buffered ? "Buffered" : "Unbuffered";
}

/** runs with the same key are the same configuration in different folders. */
function configKey(e: ExperimentMeta): string {
  return [e.querySuffix, e.buffered, e.compression, e.encoded, e.bpsLabel, e.tuplesPerBatchLabel].join("|");
}

/** where each non-empty chart of one folder goes, for either grouping. */
function placeCharts(paper: QueryPaper, groupBy: ChartGroupBy): PlacedChart[] {
  return paper.sections.flatMap((section) =>
    section.charts
      .filter((c) => !c.isEmpty)
      .map((cell): PlacedChart => {
        const encoded = cell.opt.endsWith("_enc");
        const codec = cell.opt.replace("_enc", "") as Codec;
        if (groupBy === "buffering") {
          return {
            groupKey: String(section.buffered),
            groupTitle: bufferTitle(section.buffered),
            groupRank: BUFFER_ORDER.indexOf(section.buffered),
            chartKey: cell.opt,
            chartTitle: optKeyLabel(cell.opt),
            chartRank: OPT_KEYS.indexOf(cell.opt),
            cell,
          };
        }
        // one section per compression; plain row then encoded row, buffered left of unbuffered.
        return {
          groupKey: codec,
          groupTitle: codec === "raw" ? "No compression" : CODEC_LABEL[codec],
          groupRank: CODECS.indexOf(codec),
          chartKey: `${section.buffered}-${cell.opt}`,
          chartTitle: [bufferTitle(section.buffered), encoded ? "Encoded" : "Not encoded"]
            .filter(Boolean)
            .join(" · "),
          chartRank: Number(encoded) * 3 + BUFFER_ORDER.indexOf(section.buffered),
          cell,
        };
      })
  );
}

/** runs of the compared folders that are not the one being shown, read from browser storage. */
function useOtherFolderRuns(ids: string[]): Record<string, ExperimentMeta[]> {
  const savedFolders = useExperimentStore((s) => s.savedFolders);
  const [loaded, setLoaded] = useState<Record<string, { stamp: number; runs: ExperimentMeta[] }>>({});

  useEffect(() => {
    let cancelled = false;
    for (const id of ids) {
      const folder = savedFolders.find((f) => f.id === id);
      // re-read the stored copy when the folder was opened or re-read since.
      if (!folder || loaded[id]?.stamp === folder.lastOpenedAt) continue;
      void loadSavedExperiments(id).then((runs) => {
        if (cancelled || !runs) return;
        setLoaded((prev) => ({ ...prev, [id]: { stamp: folder.lastOpenedAt, runs } }));
      });
    }
    return () => {
      cancelled = true;
    };
  }, [ids, savedFolders, loaded]);

  return useMemo(
    () => Object.fromEntries(ids.filter((id) => loaded[id]).map((id) => [id, loaded[id].runs])),
    [ids, loaded]
  );
}

export function ThroughputChartsPage() {
  const experiments = useExperimentStore((s) => s.experiments);
  const savedFolders = useExperimentStore((s) => s.savedFolders);
  const activeFolderId = useExperimentStore((s) => s.activeFolderId);
  const {
    query: selectedQuery,
    sortMode,
    groupBy,
    buffered: bufferedFilter,
    codec: codecFilter,
    encoding: encodingFilter,
    batch: batchFilter,
    compare,
    compareBase,
    sharedOnly,
    barMode,
    setSharedOnly,
    setBarMode,
    setQuery,
    setSortMode,
    setGroupBy,
    toggle,
    clear,
    toggleCompare,
  } = useChartFilters();

  // folders picked for comparison that still exist; by default just the shown folder.
  const compareIds = useMemo(() => {
    const picked = compareBase === activeFolderId ? compare : [];
    const ids = picked.filter((id) => savedFolders.some((f) => f.id === id));
    return ids.length > 0 ? ids : activeFolderId ? [activeFolderId] : [];
  }, [compare, compareBase, savedFolders, activeFolderId]);
  const otherIds = useMemo(() => compareIds.filter((id) => id !== activeFolderId), [compareIds, activeFolderId]);
  const otherRuns = useOtherFolderRuns(otherIds);

  const loadedSources = useMemo<Source[]>(() => {
    if (compareIds.length === 0) return [{ id: "", title: "", slot: 0, experiments }];
    return compareIds.flatMap((id) => {
      const slot = savedFolders.findIndex((f) => f.id === id);
      const runs = id === activeFolderId ? experiments : otherRuns[id];
      if (slot < 0 || !runs) return [];
      return [{ id, title: folderTitle(savedFolders[slot]), slot, experiments: runs }];
    });
  }, [compareIds, savedFolders, activeFolderId, experiments, otherRuns]);
  const comparing = loadedSources.length > 1;

  // "only shared": drop runs whose configuration is missing from any compared folder,
  // before the filter options are built, so the filters only offer what is left.
  const sources = useMemo<Source[]>(() => {
    if (!comparing || !sharedOnly) return loadedSources;
    const keySets = loadedSources.map((s) => new Set(s.experiments.map(configKey)));
    const shared = (e: ExperimentMeta) => keySets.every((keys) => keys.has(configKey(e)));
    return loadedSources.map((s) => ({ ...s, experiments: s.experiments.filter(shared) }));
  }, [loadedSources, comparing, sharedOnly]);
  const allRuns = useMemo(() => sources.flatMap((s) => s.experiments), [sources]);

  const queries = useMemo(
    () => Array.from(new Set(allRuns.map((e) => e.querySuffix).filter((q): q is string => !!q))).sort(),
    [allRuns]
  );
  const batches = useMemo(
    () =>
      Array.from(new Set(allRuns.map((e) => e.tuplesPerBatchLabel).filter((b): b is string => !!b))).sort(
        (a, b) => parseBatchNumeric(a) - parseBatchNumeric(b)
      ),
    [allRuns]
  );
  // filters offer only values the runs on the page have.
  const bufferOptions = (["buffered", "unbuffered"] as const).filter((b) =>
    allRuns.some((e) => e.buffered === (b === "buffered"))
  );
  const codecOptions = CODECS.filter((c) => allRuns.some((e) => e.compression === c));
  const encodingOptions = ENCODINGS.filter((v) => allRuns.some((e) => e.encoded === (v === "on")));
  const activeQuery = selectedQuery && queries.includes(selectedQuery) ? selectedQuery : queries[0] ?? null;

  const groups = useMemo<ChartGroup[]>(() => {
    // filter runs first; charts and bars without runs then drop out on their own.
    const keep = (e: ExperimentMeta) =>
      e.querySuffix === activeQuery &&
      (bufferedFilter.size === 0 ||
        (e.buffered !== undefined && bufferedFilter.has(e.buffered ? "buffered" : "unbuffered"))) &&
      (codecFilter.size === 0 || codecFilter.has(e.compression)) &&
      (encodingFilter.size === 0 || encodingFilter.has(e.encoded ? "on" : "off")) &&
      (batchFilter.size === 0 || (!!e.tuplesPerBatchLabel && batchFilter.has(e.tuplesPerBatchLabel)));

    const byGroup = new Map<
      string,
      { title?: string; rank: number; charts: Map<string, { title: string; rank: number; parts: BarChartData[] }> }
    >();
    for (const source of sources) {
      const paper = buildThroughputMatrix(source.experiments.filter(keep))[0];
      if (!paper) continue;
      for (const placed of placeCharts(paper, groupBy)) {
        const group = byGroup.get(placed.groupKey) ?? {
          title: placed.groupTitle,
          rank: placed.groupRank,
          charts: new Map(),
        };
        byGroup.set(placed.groupKey, group);
        const chart = group.charts.get(placed.chartKey) ?? {
          title: placed.chartTitle,
          rank: placed.chartRank,
          parts: [],
        };
        group.charts.set(placed.chartKey, chart);
        const folder = comparing ? { id: source.id, title: source.title } : undefined;
        chart.parts.push(
          barMode === "mean"
            ? cellToMeanChart(placed.cell, comparing ? folderColor(source.slot, 1) : batchColor(0), folder)
            : cellToChart(placed.cell, (i) => (comparing ? folderColor(source.slot, i) : batchColor(i)), folder)
        );
      }
    }
    return Array.from(byGroup.entries())
      .sort(([, a], [, b]) => a.rank - b.rank)
      .map(([key, g]) => ({
        key,
        title: g.title,
        charts: Array.from(g.charts.entries())
          .sort(([, a], [, b]) => a.rank - b.rank)
          .map(([chartKey, c]) => ({ key: chartKey, title: c.title, data: mergeCharts(c.parts) })),
      }));
  }, [sources, comparing, barMode, groupBy, activeQuery, bufferedFilter, codecFilter, encodingFilter, batchFilter]);

  const sharedYMax = useMemo(() => {
    const max = groups.reduce((acc, g) => g.charts.reduce((m, c) => Math.max(m, chartMax(c.data)), acc), 0);
    if (max === 0) return undefined;
    const step = niceStep(max);
    return Math.ceil(max / step) * step;
  }, [groups]);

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
        {savedFolders.length > 1 && (
          <>
            <div className="flex flex-wrap gap-x-8 gap-y-4">
              <PillGroup label="Compare folders">
                {savedFolders.map((f, slot) => (
                  <FilterPill
                    key={f.id}
                    active={compareIds.includes(f.id)}
                    onClick={() => toggleCompare(f.id, activeFolderId)}
                    title={f.name}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Swatches slot={slot} />
                      {folderTitle(f)}
                    </span>
                  </FilterPill>
                ))}
              </PillGroup>
              {comparing && (
                <PillGroup label="Configurations">
                  <FilterPill active={!sharedOnly} onClick={() => setSharedOnly(false)}>
                    All
                  </FilterPill>
                  <FilterPill
                    active={sharedOnly}
                    onClick={() => setSharedOnly(true)}
                    title="Only configurations every selected folder has"
                  >
                    In all folders
                  </FilterPill>
                </PillGroup>
              )}
            </div>
            <div className="border-t border-[var(--color-border)]" />
          </>
        )}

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
          <PillGroup label="Bars">
            <FilterPill active={barMode === "iterations"} onClick={() => setBarMode("iterations")}>
              Each iteration
            </FilterPill>
            <FilterPill active={barMode === "mean"} onClick={() => setBarMode("mean")}>
              Mean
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
          {bufferOptions.length > 0 && (
            <PillGroup label="Buffering">
              {bufferOptions.map((b) => (
                <FilterPill key={b} active={bufferedFilter.has(b)} onClick={() => toggle("buffered", b)}>
                  {BUFFER_LABEL[b]}
                </FilterPill>
              ))}
            </PillGroup>
          )}
          <PillGroup label="Compression">
            {codecOptions.map((c) => (
              <FilterPill key={c} active={codecFilter.has(c)} onClick={() => toggle("codec", c)}>
                {CODEC_LABEL[c]}
              </FilterPill>
            ))}
          </PillGroup>
          <PillGroup label="Encoding">
            {encodingOptions.map((v) => (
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

      {comparing && (
        <div className="sticky top-0 z-10 -mx-6 px-6 py-2 bg-[var(--color-bg)]/90 backdrop-blur flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          {sources.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-2 text-[var(--color-text)]">
              {barMode === "mean" ? <Swatch color={folderColor(s.slot, 1)} /> : <Swatches slot={s.slot} />}
              {s.title}
            </span>
          ))}
        </div>
      )}

      {groups.length === 0 ? (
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
          {groups.map((group) => (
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
                    data={sortChartTicks(chart.data, sortMode)}
                    title={chart.title}
                    yMax={sharedYMax}
                    showLegend={!comparing}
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

function Swatch({ color }: { color: string }) {
  return <span className="h-2.5 w-2.5 rounded-sm ring-1 ring-white/60" style={{ background: color }} />;
}

/** the three iteration shades of a folder's colour set. */
function Swatches({ slot }: { slot: number }) {
  const set = FOLDER_COLOR_SETS[slot % FOLDER_COLOR_SETS.length];
  return (
    <span className="inline-flex gap-0.5" aria-hidden="true">
      {set.map((c) => (
        <Swatch key={c} color={c} />
      ))}
    </span>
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
