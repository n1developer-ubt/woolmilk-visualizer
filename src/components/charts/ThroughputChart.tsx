import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { useChartTheme } from "../../lib/chartTheme";
import type { IterationRun } from "../../types/domain";

interface Props {
  iteration: IterationRun;
}

export function ThroughputChart({ iteration }: Props) {
  const t = useChartTheme();
  const option = useMemo(() => {
    const labels: string[] = [];
    const sourceData: number[] = [];
    const procInData: number[] = [];
    const procOutData: number[] = [];
    const sinkData: number[] = [];

    for (const s of iteration.streams) {
      labels.push(`src ${s.sourceNodeId} t${s.threadId}`);
      sourceData.push(s.source ? s.source.mbps : 0);
      procInData.push(s.processing ? bytesPerMBps(s.processing.inputBytes, s.processing.totalTime) : 0);
      procOutData.push(s.processing ? s.processing.mbps : 0);
      sinkData.push(s.sink ? s.sink.mbps : 0);
    }

    return {
      tooltip: {
        // render on the page body so the sidebar never covers it.
        appendTo: "body",
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: t.tooltipBg,
        borderColor: t.border,
        textStyle: { color: t.text },
        valueFormatter: (v: number) => `${v.toFixed(2)} MB/s`,
      },
      legend: { textStyle: { color: t.text }, top: 0 },
      grid: { left: 130, right: 20, top: 30, bottom: 30 },
      xAxis: {
        type: "value",
        axisLabel: { color: t.muted, formatter: (v: number) => `${v.toFixed(1)} MB/s` },
        splitLine: { lineStyle: { color: t.split } },
      },
      yAxis: {
        type: "category",
        data: labels,
        axisLabel: { color: t.text },
        axisLine: { show: false },
        axisTick: { show: false },
        inverse: true,
      },
      series: [
        { name: "source", type: "bar", data: sourceData, itemStyle: { color: "#2082a7" } },
        { name: "proc in", type: "bar", data: procInData, itemStyle: { color: "#2ebad5" } },
        { name: "proc out", type: "bar", data: procOutData, itemStyle: { color: "#f472b6" } },
        { name: "sink", type: "bar", data: sinkData, itemStyle: { color: "#34d399" } },
      ],
      animation: false,
    };
  }, [iteration, t]);

  if (iteration.streams.length === 0) return null;
  const height = Math.max(160, iteration.streams.length * 60 + 80);
  return <ReactECharts option={option} style={{ height, width: "100%" }} notMerge lazyUpdate />;
}

function bytesPerMBps(bytes: number, durationS: number): number {
  if (durationS <= 0) return 0;
  return bytes / (durationS * 1_000_000);
}
