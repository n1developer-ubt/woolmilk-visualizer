import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  type ColumnDef,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useExperimentStore } from "../store/experiments";
import type { ExperimentMeta, OptMode } from "../types/domain";
import { summarizeExperiment, type ExperimentSummary } from "../lib/experimentSummary";
import { formatTimestamp } from "../lib/time";
import { formatQueryLabel } from "../lib/parseLabels";

interface Row {
  meta: ExperimentMeta;
  summary: ExperimentSummary;
}

const OPT_LABELS: Record<OptMode, string> = {
  comp_enc: "comp + enc",
  comp: "comp",
  enc: "enc",
  none: "none",
};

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
  const allOpt: OptMode[] = ["comp_enc", "comp", "enc", "none"];
  const hasBuffering = useMemo(() => experiments.some((e) => e.buffered !== undefined), [experiments]);

  const [bpsFilter, setBpsFilter] = useState<Set<string>>(new Set());
  const [bufferedFilter, setBufferedFilter] = useState<Set<"buffered" | "unbuffered">>(new Set());
  const [optFilter, setOptFilter] = useState<Set<OptMode>>(new Set());
  const [queryFilter, setQueryFilter] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([{ id: "timestamp", desc: false }]);

  const rows = useMemo<Row[]>(
    () =>
      experiments
        .filter((e) => (bpsFilter.size === 0 ? true : bpsFilter.has(e.bpsLabel)))
        .filter((e) => {
          if (bufferedFilter.size === 0) return true;
          if (e.buffered === undefined) return false;
          return bufferedFilter.has(e.buffered ? "buffered" : "unbuffered");
        })
        .filter((e) => (optFilter.size === 0 ? true : optFilter.has(e.optMode)))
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
            className="text-white hover:text-[var(--color-accent)]"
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
        header: "Opt mode",
        accessorFn: (r) => OPT_LABELS[r.meta.optMode],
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
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (experiments.length === 0) {
    return (
      <div className="px-8 py-12 max-w-3xl mx-auto">
        <h1 className="text-2xl font-semibold text-white">No experiments loaded</h1>
        <p className="mt-2 text-[var(--color-muted)]">
          Open a folder first.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-white">Experiments</h1>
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
          onToggle={(v) => {
            const next = new Set(bpsFilter);
            if (next.has(v)) next.delete(v);
            else next.add(v);
            setBpsFilter(next);
          }}
        />

        {hasBuffering && (
          <FilterChips
            label="buffered"
            options={["buffered", "unbuffered"] as const}
            selected={bufferedFilter}
            onToggle={(v) => {
              const next = new Set(bufferedFilter);
              if (next.has(v)) next.delete(v);
              else next.add(v);
              setBufferedFilter(next);
            }}
          />
        )}

        <FilterChips
          label="opt"
          options={allOpt}
          selected={optFilter}
          onToggle={(v) => {
            const next = new Set(optFilter);
            if (next.has(v as OptMode)) next.delete(v as OptMode);
            else next.add(v as OptMode);
            setOptFilter(next);
          }}
          renderLabel={(v) => OPT_LABELS[v as OptMode]}
        />

        {allQueries.length > 0 && (
          <FilterChips
            label="query"
            options={allQueries}
            selected={queryFilter}
            onToggle={(v) => {
              const next = new Set(queryFilter);
              if (next.has(v)) next.delete(v);
              else next.add(v);
              setQueryFilter(next);
            }}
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
                ? "bg-[var(--color-accent-soft)] border-[var(--color-accent)] text-white"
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
