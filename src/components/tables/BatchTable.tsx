import { useMemo, useState } from "react";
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
import type { IterationRun, Role } from "../../types/domain";
import { formatBytes } from "../../lib/time";

interface Row {
  stream: string;
  role: Role | "sink-work";
  batchIdx: number;
  batchId: string | null;
  batchBytes: number | null;
  compressedBytes: number | null;
  startSec: number;
  endSec: number;
  durationMs: number;
}

interface Props {
  iteration: IterationRun;
}

export function BatchTable({ iteration }: Props) {
  const t0 = iteration.iterationStartEpoch;

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const s of iteration.streams) {
      const stream = `src ${s.sourceNodeId} t${s.threadId}`;
      if (s.source) {
        s.source.sendTimes.forEach(([a, b, bid, bytes, comp], i) => {
          out.push({
            stream,
            role: "source",
            batchIdx: i,
            batchId: bid ?? null,
            batchBytes: bytes ?? null,
            compressedBytes: comp ?? null,
            startSec: a - t0,
            endSec: b - t0,
            durationMs: (b - a) * 1000,
          });
        });
      }
      if (s.processing) {
        s.processing.forwardTimes.forEach(([a, b, bid, bytes, comp], i) => {
          out.push({
            stream,
            role: "processing",
            batchIdx: i,
            batchId: bid ?? null,
            batchBytes: bytes ?? null,
            compressedBytes: comp ?? null,
            startSec: a - t0,
            endSec: b - t0,
            durationMs: (b - a) * 1000,
          });
        });
      }
      if (s.sink) {
        s.sink.receiveTimes.forEach(([a, b, bid, bytes], i) => {
          out.push({
            stream,
            role: "sink",
            batchIdx: i,
            batchId: bid ?? null,
            batchBytes: bytes ?? null,
            compressedBytes: null,
            startSec: a - t0,
            endSec: b - t0,
            durationMs: (b - a) * 1000,
          });
        });
      }
    }
    return out;
  }, [iteration, t0]);

  const [sorting, setSorting] = useState<SortingState>([{ id: "startSec", desc: false }]);
  const [filter, setFilter] = useState("");

  const filtered = useMemo(() => {
    if (filter.trim() === "") return rows;
    const q = filter.toLowerCase();
    return rows.filter(
      (r) =>
        r.stream.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q) ||
        String(r.batchIdx) === q ||
        (r.batchId ?? "").toLowerCase().includes(q)
    );
  }, [rows, filter]);

  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      { accessorKey: "stream", header: "Stream" },
      { accessorKey: "role", header: "Role" },
      { accessorKey: "batchIdx", header: "Batch #" },
      {
        accessorKey: "batchId",
        header: "batch_id",
        cell: ({ getValue }) => (getValue() as string | null) ?? "—",
      },
      {
        accessorKey: "batchBytes",
        header: "Bytes",
        cell: ({ getValue }) => {
          const v = getValue() as number | null;
          return v == null ? "—" : formatBytes(v);
        },
      },
      {
        accessorKey: "compressedBytes",
        header: "Compressed",
        cell: ({ getValue }) => {
          const v = getValue() as number | null;
          return v == null ? "—" : formatBytes(v);
        },
      },
      {
        id: "ratio",
        header: "Ratio",
        accessorFn: (r) =>
          r.batchBytes != null && r.compressedBytes != null && r.compressedBytes > 0
            ? r.batchBytes / r.compressedBytes
            : null,
        cell: ({ getValue }) => {
          const v = getValue() as number | null;
          return v == null ? "—" : `${v.toFixed(2)}×`;
        },
      },
      {
        accessorKey: "startSec",
        header: "Start (s)",
        cell: ({ getValue }) => (getValue() as number).toFixed(4),
      },
      {
        accessorKey: "endSec",
        header: "End (s)",
        cell: ({ getValue }) => (getValue() as number).toFixed(4),
      },
      {
        accessorKey: "durationMs",
        header: "Duration",
        cell: ({ getValue }) => `${(getValue() as number).toFixed(2)} ms`,
      },
    ],
    []
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter by stream/role/batch…"
          className="px-3 py-1.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-sm placeholder:text-[var(--color-muted)]"
        />
        <span className="text-xs text-[var(--color-muted)]">
          {filtered.length} of {rows.length} rows
        </span>
      </div>

      <div className="overflow-auto max-h-[500px] rounded-md border border-[var(--color-border)]">
        <table className="w-full text-sm">
          <thead className="bg-[var(--color-surface)] sticky top-0">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => (
                  <th
                    key={h.id}
                    className="px-3 py-2 text-left font-medium text-[var(--color-muted)] cursor-pointer select-none"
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
              <tr key={r.id} className="border-t border-[var(--color-border)]">
                {r.getVisibleCells().map((c) => (
                  <td key={c.id} className="px-3 py-1.5 whitespace-nowrap">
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
