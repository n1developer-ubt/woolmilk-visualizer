import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import type { IterationRun } from "../../types/domain";
import { mbpsToMiBps } from "../../lib/time";

interface Props {
  iteration: IterationRun;
}

export function ThroughputChart({ iteration }: Props) {
  const option = useMemo(() => {
    const labels: string[] = [];
    const sourceData: number[] = [];
    const procInData: number[] = [];
    const procOutData: number[] = [];
    const sinkData: number[] = [];

    for (const s of iteration.streams) {
      labels.push(`src ${s.sourceNodeId} t${s.threadId}`);
      sourceData.push(s.source ? mbpsToMiBps(s.source.mbps) : 0);
      procInData.push(s.processing ? bytesPerMiBps(s.processing.inputBytes, s.processing.totalTime) : 0);
      procOutData.push(s.processing ? mbpsToMiBps(s.processing.mbps) : 0);
      sinkData.push(s.sink ? mbpsToMiBps(s.sink.mbps) : 0);
    }

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: "#14161d",
        borderColor: "#262a36",
        textStyle: { color: "#e4e6ee" },
        valueFormatter: (v: number) => `${v.toFixed(2)} MiB/s`,
      },
      legend: { textStyle: { color: "#e4e6ee" }, top: 0 },
      grid: { left: 130, right: 20, top: 30, bottom: 30 },
      xAxis: {
        type: "value",
        axisLabel: { color: "#8a90a3", formatter: (v: number) => `${v.toFixed(1)} MiB/s` },
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
      },
      yAxis: {
        type: "category",
        data: labels,
        axisLabel: { color: "#e4e6ee" },
        axisLine: { show: false },
        axisTick: { show: false },
        inverse: true,
      },
      series: [
        { name: "source", type: "bar", data: sourceData, itemStyle: { color: "#7c5cff" } },
        { name: "proc in", type: "bar", data: procInData, itemStyle: { color: "#22d3ee" } },
        { name: "proc out", type: "bar", data: procOutData, itemStyle: { color: "#f472b6" } },
        { name: "sink", type: "bar", data: sinkData, itemStyle: { color: "#34d399" } },
      ],
      animation: false,
    };
  }, [iteration]);

  if (iteration.streams.length === 0) return null;
  const height = Math.max(160, iteration.streams.length * 60 + 80);
  return <ReactECharts option={option} style={{ height, width: "100%" }} notMerge lazyUpdate />;
}

function bytesPerMiBps(bytes: number, durationS: number): number {
  if (durationS <= 0) return 0;
  return bytes / (durationS * 1024 * 1024);
}
