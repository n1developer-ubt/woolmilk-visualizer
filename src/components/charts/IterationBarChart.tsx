import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { useChartTheme } from "../../lib/chartTheme";
import { useNavigate } from "react-router-dom";
import type { ChartCell, IterationBar } from "../../lib/throughputMatrix";
import { batchColor } from "../../lib/colors";

interface Props {
  cell: ChartCell;
  title: string;
  yMax?: number;
}

interface BarParam {
  seriesName: string;
  axisValue: string;
  value: number | null;
  data: { barMeta?: IterationBar };
}

export function IterationBarChart({ cell, title, yMax }: Props) {
  const t = useChartTheme();
  const navigate = useNavigate();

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
          value: bar.throughputMBps,
          barMeta: bar,
        };
      }),
      itemStyle: { color: batchColor(seriesIdx) },
      emphasis: { focus: "series" as const, scale: false },
      cursor: "pointer",
    }));

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: t.tooltipBg,
        borderColor: t.border,
        textStyle: { color: t.text },
        formatter: (params: unknown) => {
          const arr = params as BarParam[];
          if (arr.length === 0) return "";
          const tick = arr[0].axisValue;
          const lines = [`<div style="font-weight:600">${tick}</div>`];
          for (const p of arr) {
            if (p.value == null) continue;
            const meta = p.data?.barMeta;
            const dir = meta?.expDir ?? "";
            const itr = meta?.itrLabel ?? p.seriesName;
            lines.push(
              `<div>${p.seriesName} · ${itr} — ${p.value.toFixed(2)} MB/s<br/><span style="opacity:.6;font-size:11px">${dir}</span></div>`
            );
          }
          lines.push(`<div style="opacity:.5;font-size:10px;margin-top:4px">click a bar to open</div>`);
          return lines.join("");
        },
      },
      legend: {
        textStyle: { color: t.muted },
        top: 0,
        right: 0,
        type: "scroll",
      },
      grid: { left: 50, right: 12, top: 30, bottom: 60 },
      xAxis: {
        type: "category",
        data: cell.ticks,
        axisLabel: {
          color: t.muted,
          rotate: cell.ticks.length > 4 ? 30 : 0,
          interval: 0,
          // "maxbps/10k" -> "Max / 10k"
          formatter: (tick: string) => tick.replace(/^maxbps\//, "Max / ").replace(/^(\d+(?:\.\d+)?)bps\//, "$1 bps / "),
        },
        axisLine: { lineStyle: { color: t.border } },
      },
      yAxis: {
        type: "value",
        name: "MB/s",
        nameTextStyle: { color: t.muted },
        axisLabel: { color: t.muted, formatter: (v: number) => v.toFixed(0) },
        splitLine: { lineStyle: { color: t.split } },
        min: 0,
        max: yMax ?? null,
      },
      series,
      animation: false,
    };
  }, [cell, yMax, t]);

  const onEvents = useMemo(
    () => ({
      click: (params: { data?: { barMeta?: IterationBar } }) => {
        const meta = params?.data?.barMeta;
        if (!meta) return;
        navigate(
          `/experiments/${encodeURIComponent(meta.expDir)}/${encodeURIComponent(meta.itrLabel)}`
        );
      },
    }),
    [navigate]
  );

  if (cell.isEmpty || option === null) {
    return (
      <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 flex flex-col h-[320px]">
        <div className="text-xs font-medium text-[var(--color-heading)]">{title}</div>
        <div className="flex-1 flex items-center justify-center text-xs text-[var(--color-muted)]">
          no experiments
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 flex flex-col">
      <div className="text-xs font-medium text-[var(--color-heading)] mb-1">{title}</div>
      <ReactECharts
        option={option}
        style={{ height: 320, width: "100%" }}
        notMerge
        lazyUpdate
        onEvents={onEvents}
      />
    </div>
  );
}
