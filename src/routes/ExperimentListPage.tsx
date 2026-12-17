import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Search, X } from "lucide-react";
import { useExperimentStore } from "../store/experiments";
import type { ExperimentMeta } from "../types/domain";
import { summarizeExperiment, type ExperimentSummary } from "../lib/experimentSummary";
import { formatTimestamp } from "../lib/time";
import { formatQueryLabel, parseBatchNumeric } from "../lib/parseLabels";
import { OPT_CHIPS, OPT_CHIP_LABEL, matchesOptChips, optLabel, type OptChip } from "../lib/optMode";
import { useListFilters } from "../store/listFilters";
import { FilterPill, PillGroup } from "../components/FilterPill";

interface Row {
  meta: ExperimentMeta;
  summary: ExperimentSummary;
}

const NONE_TAG = "__none__";

/** "maxbps" -> "Max", "100bps" -> "100 bps". */
function bpsDisplay(label: string): string {
  if (label === "maxbps") return "Max";
  const m = /^(\d+(?:\.\d+)?)bps$/.exec(label);
  return m ? `${m[1]} bps` : label;
}

const BUFFER_LABEL = { buffered: "Buffered", unbuffered: "Unbuffered" } as const;

const CHIP_CODEC = { NONE: "raw", LZ4: "lz4", ZSTD: "zstd" } as const;

/** runs a single chip would cover on its own: its codec (any encoding), or every encoded run. */
function chipMatchesOpt(chip: OptChip, e: ExperimentMeta): boolean {
  return chip === "ENC" ? e.encoded : e.compression === CHIP_CODEC[chip];
}

export function ExperimentListPage() {
  const experiments = useExperimentStore((s) => s.experiments);
  const navigate = useNavigate();

  const allBps = useMemo(
    () => Array.from(new Set(experiments.map((e) => e.bpsLabel))).sort(),
    [experiments]
  );
  // "__none__" is a synthetic bucket for experiments whose folder name has no query tag.
  const allQueries = useMemo(() => {
    const tags = Array.from(
      new Set(experiments.map((e) => e.querySuffix).filter((q): q is string => !!q))
    ).sort();
    const hasUntagged = experiments.some((e) => !e.querySuffix);
    return hasUntagged ? [...tags, NONE_TAG] : tags;
  }, [experiments]);
  const allBatches = useMemo(
    () =>
      Array.from(
        new Set(experiments.map((e) => e.tuplesPerBatchLabel).filter((b): b is string => !!b))
      ).sort((a, b) => parseBatchNumeric(a) - parseBatchNumeric(b)),
    [experiments]
  );
  const hasBuffering = useMemo(() => experiments.some((e) => e.buffered !== undefined), [experiments]);

  const {
    bps: bpsFilter,
    batch: batchFilter,
    buffered: bufferedFilter,
    opt: optFilter,
    query: queryFilter,
    search,
    sorting,
    toggle,
    setSearch,
    setSorting,
  } = useListFilters();

  const counts = useMemo(() => {
    const tally = (keyOf: (e: ExperimentMeta) => string | undefined) => {
      const m = new Map<string, number>();
      for (const e of experiments) {
        const k = keyOf(e);
        if (k !== undefined) m.set(k, (m.get(k) ?? 0) + 1);
      }
      return m;
    };
    return {
      bps: tally((e) => e.bpsLabel),
      batch: tally((e) => e.tuplesPerBatchLabel),
      buffered: tally((e) => (e.buffered === undefined ? undefined : e.buffered ? "buffered" : "unbuffered")),
      opt: new Map(OPT_CHIPS.map((c) => [c, experiments.filter((e) => chipMatchesOpt(c, e)).length])),
      query: tally((e) => e.querySuffix ?? NONE_TAG),
    };
  }, [experiments]);
  const clearAll = useListFilters((s) => s.clear);
  const anyFilter =
    bpsFilter.size + batchFilter.size + bufferedFilter.size + optFilter.size + queryFilter.size > 0 || search.trim() !== "";

  const rows = useMemo<Row[]>(
    () =>
      experiments
        .filter((e) => (bpsFilter.size === 0 ? true : bpsFilter.has(e.bpsLabel)))
        .filter((e) =>
          batchFilter.size === 0 ? true : !!e.tuplesPerBatchLabel && batchFilter.has(e.tuplesPerBatchLabel)
        )
        .filter((e) => {
          if (bufferedFilter.size === 0) return true;
          if (e.buffered === undefined) return false;
          return bufferedFilter.has(e.buffered ? "buffered" : "unbuffered");
        })
        .filter((e) => matchesOptChips(optFilter, e.compression, e.encoded))
        .filter((e) =>
          queryFilter.size === 0 ? true : queryFilter.has(e.querySuffix ?? NONE_TAG)
        )
        .filter((e) =>
          search.trim() === "" ? true : e.dirName.toLowerCase().includes(search.toLowerCase())
        )
        .map((meta) => ({ meta, summary: summarizeExperiment(meta) })),
    [experiments, bpsFilter, batchFilter, bufferedFilter, optFilter, queryFilter, search]
  );

  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      {
        id: "timestamp",
        header: "When",
        accessorFn: (r) => r.meta.timestamp.getTime(),
        cell: ({ row }) => (
          <span className="text-[var(--color-muted)]">
            {formatTimestamp(row.original.meta.timestamp)}
          </span>
        ),
      },
      {
        id: "name",
        header: "Experiment",
        accessorFn: (r) => r.meta.experimentName,
        cell: ({ row }) => (
          <Link
            to={`/experiments/${encodeURIComponent(row.original.meta.dirName)}`}
            className="text-[var(--color-heading)] hover:text-[var(--color-accent)]"
          >
            {row.original.meta.experimentName}
          </Link>
        ),
      },
      {
        id: "bps",
        header: "Rate",
        accessorFn: (r) => bpsDisplay(r.meta.bpsLabel),
      },
      {
        id: "buffered",
        header: "Buffered",
        accessorFn: (r) => (r.meta.buffered === undefined ? "—" : r.meta.buffered ? "Yes" : "No"),
      },
      {
        id: "opt",
        header: "Optimization",
        accessorFn: (r) => optLabel(r.meta.compression, r.meta.encoded),
      },
      {
        id: "batch",
        header: "Batch",
        accessorFn: (r) => r.meta.tuplesPerBatchLabel ?? "",
        cell: ({ getValue }) => (getValue() as string) || "—",
      },
      {
        id: "query",
        header: "Query",
        accessorFn: (r) => r.meta.querySuffix ?? "",
        cell: ({ getValue }) => formatQueryLabel(getValue() as string),
      },
      {
        id: "iterations",
        header: "Iterations",
        accessorFn: (r) => r.summary.iterations,
      },
      {
        id: "duration",
        header: "Duration (s)",
        accessorFn: (r) => r.summary.totalDurationS,
        cell: ({ row }) => row.original.summary.totalDurationS.toFixed(2),
      },
      {
        id: "throughput",
        header: "Throughput (MB/s)",
        accessorFn: (r) => r.summary.avgThroughputMBps,
        cell: ({ row }) => row.original.summary.avgThroughputMBps.toFixed(2),
      },
    ],
    []
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: (updater) =>
      setSorting(typeof updater === "function" ? updater(sorting) : updater),
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (experiments.length === 0) {
    return (
      <div className="px-8 py-12 max-w-3xl mx-auto">
        <h1 className="text-2xl font-semibold text-[var(--color-heading)]">No experiments loaded</h1>
        <p className="mt-2 text-[var(--color-muted)]">
          Open a folder first.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-[var(--color-heading)]">Experiments</h1>
        <div className="text-sm text-[var(--color-muted)]">
          {rows.length} of {experiments.length}
        </div>
      </div>

      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)] pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name"
              className="w-full pl-9 pr-3 py-2 rounded-lg text-sm bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>
          {anyFilter && (
            <button
              onClick={clearAll}
              className="ml-auto inline-flex items-center gap-1 text-sm text-[var(--color-muted)] hover:text-[var(--color-heading)]"
            >
              <X size={14} /> Clear filters
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <FilterGroup
            label="Rate"
            options={allBps}
            selected={bpsFilter}
            counts={counts.bps}
            onToggle={(v) => toggle("bps", v)}
            renderLabel={bpsDisplay}
          />
          {allBatches.length > 0 && (
            <FilterGroup
              label="Batch size"
              options={allBatches}
              selected={batchFilter}
              counts={counts.batch}
              onToggle={(v) => toggle("batch", v)}
            />
          )}
          {hasBuffering && (
            <FilterGroup
              label="Buffering"
              options={["buffered", "unbuffered"] as const}
              selected={bufferedFilter}
              counts={counts.buffered}
              onToggle={(v) => toggle("buffered", v)}
              renderLabel={(v) => BUFFER_LABEL[v]}
            />
          )}
          <FilterGroup
            label="Optimization"
            options={OPT_CHIPS}
            selected={optFilter}
            counts={counts.opt}
            onToggle={(v) => toggle("opt", v)}
            renderLabel={(v) => OPT_CHIP_LABEL[v]}
          />
          {allQueries.length > 0 && (
            <FilterGroup
              label="Query"
              options={allQueries}
              selected={queryFilter}
              counts={counts.query}
              onToggle={(v) => toggle("query", v)}
              renderLabel={(v) => (v === NONE_TAG ? "None" : formatQueryLabel(v))}
            />
          )}
        </div>
      </div>

      <div className="overflow-auto rounded-md border border-[var(--color-border)]">
        <table className="w-full text-sm">
          <thead className="bg-[var(--color-surface)] text-left">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => (
                  <th
                    key={h.id}
                    className="px-3 py-2 font-medium text-[var(--color-muted)] cursor-pointer select-none whitespace-nowrap"
                    onClick={h.column.getToggleSortingHandler()}
                  >
                    <span className="inline-flex items-center gap-1">
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {h.column.getIsSorted() === "asc" && <ArrowUp size={12} />}
                      {h.column.getIsSorted() === "desc" && <ArrowDown size={12} />}
                    </span>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr
                key={r.id}
                className="border-t border-[var(--color-border)] hover:bg-[var(--color-surface)] cursor-pointer"
                onClick={() => navigate(`/experiments/${encodeURIComponent(r.original.meta.dirName)}`)}
              >
                {r.getVisibleCells().map((c) => (
                  <td key={c.id} className="px-3 py-2 whitespace-nowrap">
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FilterGroup<T extends string>({
  label,
  options,
  selected,
  counts,
  onToggle,
  renderLabel,
}: {
  label: string;
  options: readonly T[];
  selected: Set<T>;
  counts: Map<string, number>;
  onToggle: (v: T) => void;
  renderLabel?: (v: T) => string;
}) {
  return (
    <PillGroup label={label}>
      {options.map((opt) => (
        <FilterPill
          key={opt}
          active={selected.has(opt)}
          onClick={() => onToggle(opt)}
          count={counts.get(opt) ?? 0}
        >
          {renderLabel ? renderLabel(opt) : opt}
        </FilterPill>
      ))}
    </PillGroup>
  );
}
