import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { useChartTheme } from "../../lib/chartTheme";
import type { IterationRun } from "../../types/domain";
import { STAGE_COLORS } from "../../lib/colors";

const STAGES = ["receiving", "decoding", "querying", "encoding", "sending", "queue_wait"] as const;
type Stage = (typeof STAGES)[number];

interface Props {
  iteration: IterationRun;
}

export function StageBreakdown({ iteration }: Props) {
  const t = useChartTheme();
  const streams = useMemo(
    () => iteration.streams.filter((s) => s.processing),
    [iteration]
  );
  const labels = useMemo(
    () => streams.map((s) => `src ${s.sourceNodeId} t${s.threadId}`),
    [streams]
  );

  const totalsForCaption = useMemo(() => {
    let sumStages = 0;
    let sumWall = 0;
    let maxOverlap = 0;
    for (const s of streams) {
      const p = s.processing!;
      const stagesSum =
        (p.receiving ?? 0) +
        (p.decoding ?? 0) +
        (p.querying ?? 0) +
        (p.encoding ?? 0) +
        (p.sending ?? 0) +
        (p.queueWait ?? 0);
      sumStages += stagesSum;
      sumWall += p.totalTime;
      maxOverlap = Math.max(maxOverlap, stagesSum - p.totalTime);
    }
    return { sumStages, sumWall, maxOverlap };
  }, [streams]);

  const option = useMemo(() => {
    const stageSeries: { stage: Stage; data: number[] }[] = STAGES.map((stage) => ({
      stage,
      data: streams.map((s) => {
        const p = s.processing!;
        switch (stage) {
          case "receiving": return p.receiving ?? 0;
          case "decoding": return p.decoding ?? 0;
          case "querying": return p.querying ?? 0;
          case "encoding": return p.encoding ?? 0;
          case "sending": return p.sending ?? 0;
          case "queue_wait": return p.queueWait ?? 0;
        }
      }),
    }));

    const wallClockMarkers = streams.map((s, i) => ({
      xAxis: s.processing!.totalTime,
      yAxis: i,
      label: {
        formatter: `wall ${(s.processing!.totalTime * 1000).toFixed(0)}ms`,
        position: "top" as const,
        color: "#ffffff",
        fontSize: 10,
        backgroundColor: "rgba(20,22,29,0.85)",
        padding: [2, 4],
        borderRadius: 3,
      },
      itemStyle: { color: t.strong },
    }));

    const series = [
      ...stageSeries.map((s) => ({
        name: s.stage,
        type: "bar",
        stack: "x",
        emphasis: { focus: "series" },
        itemStyle: { color: STAGE_COLORS[s.stage] },
        data: s.data,
      })),
    ];

    (series[0] as Record<string, unknown>).markPoint = {
      symbol: "rect",
      symbolSize: [3, 26],
      data: wallClockMarkers,
    };

    return {
      tooltip: {
        // render on the page body so the sidebar never covers it.
        appendTo: "body",
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: t.tooltipBg,
        borderColor: t.border,
        textStyle: { color: t.text },
        valueFormatter: (v: number) => `${(v * 1000).toFixed(2)} ms`,
      },
      legend: {
        textStyle: { color: t.text },
        top: 0,
      },
      grid: { left: 130, right: 60, top: 40, bottom: 30 },
      xAxis: {
        type: "value",
        axisLabel: { color: t.muted, formatter: (v: number) => `${(v * 1000).toFixed(0)}ms` },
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
      series,
      animation: false,
    };
  }, [streams, labels, t]);

  if (iteration.streams.length === 0) return null;

  const overlapMs = (totalsForCaption.maxOverlap * 1000).toFixed(0);
  const showOverlapNote = totalsForCaption.maxOverlap > 0.005;

  const height = Math.max(160, iteration.streams.length * 36 + 100);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-[var(--color-muted)]">
        Each row is one stream. Stack segments are summed timings per stage. The dark tick on
        each row marks that stream's <span className="text-[var(--color-heading)]">wall clock</span> (
        <code>processing end − start</code>).
        {showOverlapNote && (
          <>
            {" "}
            Bars extend past the wall clock by up to{" "}
            <span className="text-[var(--color-warn)]">{overlapMs} ms</span> because{" "}
            <code>receiving</code> runs on the main thread while{" "}
            <code>decoding/querying/encoding/sending</code> run on the worker thread (buffered
            mode), so per-stream sums exceed wall clock when the two timelines overlap.
          </>
        )}
      </p>
      <ReactECharts option={option} style={{ height, width: "100%" }} notMerge lazyUpdate />
    </div>
  );
}
