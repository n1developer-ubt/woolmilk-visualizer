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
import { ArrowDown, ArrowUp } from "lucide-react";
import { useExperimentStore } from "../store/experiments";
import type { ExperimentMeta } from "../types/domain";
import { summarizeExperiment, type ExperimentSummary } from "../lib/experimentSummary";
import { formatTimestamp } from "../lib/time";
import { formatQueryLabel } from "../lib/parseLabels";
import { OPT_CHIPS, matchesOptChips, optLabel } from "../lib/optMode";
import { useListFilters } from "../store/listFilters";

interface Row {
  meta: ExperimentMeta;
  summary: ExperimentSummary;
}

const NONE_TAG = "__none__";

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
  const hasBuffering = useMemo(() => experiments.some((e) => e.buffered !== undefined), [experiments]);

  const {
    bps: bpsFilter,
    buffered: bufferedFilter,
    opt: optFilter,
    query: queryFilter,
    search,
    sorting,
    toggle,
    setSearch,
    setSorting,
  } = useListFilters();

  const rows = useMemo<Row[]>(
    () =>
      experiments
        .filter((e) => (bpsFilter.size === 0 ? true : bpsFilter.has(e.bpsLabel)))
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
    [experiments, bpsFilter, bufferedFilter, optFilter, queryFilter, search]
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
        header: "bps",
        accessorFn: (r) => r.meta.bpsLabel,
      },
      {
        id: "buffered",
        header: "Buffered",
        accessorFn: (r) => (r.meta.buffered === undefined ? "—" : r.meta.buffered ? "yes" : "no"),
      },
      {
        id: "opt",
        header: "Opt",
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
        header: "Itr",
        accessorFn: (r) => r.summary.iterations,
      },
      {
        id: "duration",
        header: "Total dur (s)",
        accessorFn: (r) => r.summary.totalDurationS,
        cell: ({ row }) => row.original.summary.totalDurationS.toFixed(2),
      },
      {
        id: "throughput",
        header: "Throughput MB/s",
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

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by name…"
          className="px-3 py-1.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-muted)]"
        />

        <FilterChips
          label="bps"
          options={allBps}
          selected={bpsFilter}
          onToggle={(v) => toggle("bps", v)}
        />

        {hasBuffering && (
          <FilterChips
            label="buffered"
            options={["buffered", "unbuffered"] as const}
            selected={bufferedFilter}
            onToggle={(v) => toggle("buffered", v)}
          />
        )}

        <FilterChips
          label="opt"
          options={OPT_CHIPS}
          selected={optFilter}
          onToggle={(v) => toggle("opt", v)}
        />

        {allQueries.length > 0 && (
          <FilterChips
            label="query"
            options={allQueries}
            selected={queryFilter}
            onToggle={(v) => toggle("query", v)}
            renderLabel={(v) => (v === NONE_TAG ? "None" : formatQueryLabel(v))}
          />
        )}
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

function FilterChips<T extends string>({
  label,
  options,
  selected,
  onToggle,
  renderLabel,
}: {
  label: string;
  options: readonly T[];
  selected: Set<T>;
  onToggle: (v: T) => void;
  renderLabel?: (v: T) => string;
}) {
  return (
    <div className="flex items-center gap-1">
      <span className="text-[var(--color-muted)] mr-1">{label}:</span>
      {options.map((opt) => {
        const active = selected.has(opt);
        return (
          <button
            key={opt}
            onClick={() => onToggle(opt)}
            className={`px-2 py-1 rounded-md border text-xs ${
              active
                ? "bg-[var(--color-accent-soft)] border-[var(--color-accent)] text-[var(--color-heading)]"
                : "bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-muted)]"
            }`}
          >
            {renderLabel ? renderLabel(opt) : opt}
          </button>
        );
      })}
    </div>
  );
}
