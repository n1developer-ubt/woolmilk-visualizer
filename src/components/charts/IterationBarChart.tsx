import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { Link } from "react-router-dom";
import type { ChartCell } from "../../lib/throughputMatrix";
import { batchColor } from "../../lib/colors";

interface Props {
  cell: ChartCell;
  title: string;
}

export function IterationBarChart({ cell, title }: Props) {
  const option = useMemo(() => {
    if (cell.isEmpty) return null;
    const seriesIndices = Array.from({ length: cell.maxBarsPerTick }, (_, i) => i);

    const series = seriesIndices.map((seriesIdx) => ({
      name: `itr ${seriesIdx + 1}`,
      type: "bar" as const,
      data: cell.ticks.map((tick) => {
        const bar = cell.barsPerTick[tick]?.[seriesIdx];
        if (!bar) return { value: null };
        return {
          value: bar.throughputMiBps,
          barMeta: bar,
        };
      }),
      itemStyle: { color: batchColor(seriesIdx) },
      emphasis: { focus: "series" as const },
    }));

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: "#14161d",
        borderColor: "#262a36",
        textStyle: { color: "#e4e6ee" },
        formatter: (params: unknown) => {
          const arr = params as Array<{
            seriesName: string;
            axisValue: string;
            value: number | null;
            data: { barMeta?: { expDir: string; itrLabel: string } };
          }>;
          if (arr.length === 0) return "";
          const tick = arr[0].axisValue;
          const lines = [`<div style="font-weight:600">${tick}</div>`];
          for (const p of arr) {
            if (p.value == null) continue;
            const meta = p.data?.barMeta;
            const dir = meta?.expDir ?? "";
            const itr = meta?.itrLabel ?? p.seriesName;
            lines.push(
              `<div>${p.seriesName} · ${itr} — ${p.value.toFixed(2)} MiB/s<br/><span style="opacity:.6;font-size:11px">${dir}</span></div>`
            );
          }
          return lines.join("");
        },
      },
      legend: {
        textStyle: { color: "#8a90a3" },
        top: 0,
        right: 0,
        type: "scroll",
      },
      grid: { left: 50, right: 12, top: 30, bottom: 60 },
      xAxis: {
        type: "category",
        data: cell.ticks,
        axisLabel: {
          color: "#8a90a3",
          rotate: cell.ticks.length > 4 ? 30 : 0,
          interval: 0,
        },
        axisLine: { lineStyle: { color: "#262a36" } },
      },
      yAxis: {
        type: "value",
        name: "MiB/s",
        nameTextStyle: { color: "#8a90a3" },
        axisLabel: { color: "#8a90a3", formatter: (v: number) => v.toFixed(0) },
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
      },
      series,
      animation: false,
    };
  }, [cell]);

  if (cell.isEmpty || option === null) {
    return (
      <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 flex flex-col h-[280px]">
        <div className="text-xs font-medium text-white">{title}</div>
        <div className="flex-1 flex items-center justify-center text-xs text-[var(--color-muted)]">
          no experiments
        </div>
      </div>
    );
  }

  const bars = Object.values(cell.barsPerTick).flat();
  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 flex flex-col">
      <div className="text-xs font-medium text-white mb-1">{title}</div>
      <ReactECharts option={option} style={{ height: 260, width: "100%" }} notMerge lazyUpdate />
      <BarLinks bars={bars} />
    </div>
  );
}

function BarLinks({
  bars,
}: {
  bars: Array<{ expDir: string; itrLabel: string }>;
}) {
  const uniqueDirs = Array.from(new Set(bars.map((b) => b.expDir))).slice(0, 6);
  if (uniqueDirs.length === 0) return null;
  return (
    <div className="text-[10px] text-[var(--color-muted)] mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
      {uniqueDirs.map((dir) => (
        <Link
          key={dir}
          to={`/experiments/${encodeURIComponent(dir)}`}
          className="hover:text-white underline-offset-2 hover:underline truncate max-w-[180px]"
          title={dir}
        >
          {dir}
        </Link>
      ))}
      {bars.length > 0 && uniqueDirs.length < new Set(bars.map((b) => b.expDir)).size && (
        <span>…</span>
      )}
    </div>
  );
}
