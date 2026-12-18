import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { useChartTheme } from "../../lib/chartTheme";
import { useNavigate } from "react-router-dom";
import type { BarChartData, ChartBar } from "../../lib/barChartData";
import { useExperimentStore } from "../../store/experiments";

interface Props {
  data: BarChartData;
  title: string;
  yMax?: number;
  /** off when comparing folders; the page shows one legend for all charts instead. */
  showLegend?: boolean;
}

interface BarMeta extends ChartBar {
  folderId?: string;
  folderTitle?: string;
}

interface BarParam {
  seriesName: string;
  axisValue: string;
  value: number | null;
  color: string;
  data: { barMeta?: BarMeta };
}

export function IterationBarChart({ data, title, yMax, showLegend = true }: Props) {
  const t = useChartTheme();
  const navigate = useNavigate();
  const activeFolderId = useExperimentStore((s) => s.activeFolderId);
  const openSaved = useExperimentStore((s) => s.openSaved);
  const isEmpty = data.ticks.length === 0;

  const option = useMemo(() => {
    if (isEmpty) return null;
    const series = data.series.map((s) => ({
      // echarts merges series with the same name, so keep names unique per folder.
      name: s.folderId ? `${s.folderId}:${s.name}` : s.name,
      type: "bar" as const,
      data: s.bars.map((bar) => {
        if (!bar) return { value: null };
        const barMeta: BarMeta = { ...bar, folderId: s.folderId, folderTitle: s.folderTitle };
        return { value: bar.throughputMBps, barMeta };
      }),
      itemStyle: { color: s.color },
      emphasis: { focus: "series" as const, scale: false },
      cursor: "pointer",
    }));

    return {
      tooltip: {
        // render on the page body so the sidebar never covers it.
        appendTo: "body",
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
            const itr = meta?.meanOf ? `mean of ${meta.meanOf} iterations` : meta?.itrLabel ?? p.seriesName;
            const who = meta?.folderTitle ? `<b>${meta.folderTitle}</b> · ` : "";
            lines.push(
              `<div><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${p.color};margin-right:6px"></span>${who}${itr} — ${p.value.toFixed(2)} MB/s<br/><span style="opacity:.6;font-size:11px">${dir}</span></div>`
            );
          }
          lines.push(`<div style="opacity:.5;font-size:10px;margin-top:4px">click a bar to open</div>`);
          return lines.join("");
        },
      },
      legend: {
        show: showLegend,
        textStyle: { color: t.muted },
        top: 0,
        right: 0,
        type: "scroll",
      },
      grid: { left: 50, right: 12, top: 30, bottom: 60 },
      xAxis: {
        type: "category",
        data: data.ticks,
        axisLabel: {
          color: t.muted,
          rotate: data.ticks.length > 4 ? 30 : 0,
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
  }, [data, isEmpty, yMax, t, showLegend]);

  const onEvents = useMemo(
    () => ({
      click: async (params: { data?: { barMeta?: BarMeta } }) => {
        const meta = params?.data?.barMeta;
        if (!meta) return;
        // a bar from another compared folder: show that folder first so the run exists.
        if (meta.folderId && meta.folderId !== activeFolderId && !(await openSaved(meta.folderId))) return;
        // a mean bar opens the run, an iteration bar opens that iteration.
        navigate(
          meta.meanOf
            ? `/experiments/${encodeURIComponent(meta.expDir)}`
            : `/experiments/${encodeURIComponent(meta.expDir)}/${encodeURIComponent(meta.itrLabel)}`
        );
      },
    }),
    [navigate, activeFolderId, openSaved]
  );

  if (isEmpty || option === null) {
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
