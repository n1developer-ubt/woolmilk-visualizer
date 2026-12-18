import { useMemo, useState } from "react";
import ReactECharts from "echarts-for-react";
import { useChartTheme } from "../../lib/chartTheme";
import type { IterationRun } from "../../types/domain";
import { colorForBatchId } from "../../lib/colors";
import { formatBytes } from "../../lib/time";

interface Lane {
  name: string;
  role: "source" | "processing" | "sink";
}

interface BarDatum {
  laneIdx: number;
  startSec: number;
  endSec: number;
  batchIdx: number;
  batchId: string | null;
  batchBytes: number | null;
  role: "source" | "processing" | "sink" | "sink-work";
  laneName: string;
}

interface Props {
  iteration: IterationRun;
  showSinkWork?: boolean;
}

export function TimelineGantt({ iteration, showSinkWork = false }: Props) {
  const t = useChartTheme();
  const [hoveredBatchId, setHoveredBatchId] = useState<string | null>(null);

  const { lanes, bars, durationS } = useMemo(() => {
    const lanes: Lane[] = [];
    const bars: BarDatum[] = [];
    const t0 = iteration.iterationStartEpoch;
    const t1 = iteration.iterationEndEpoch;

    const streamSuffix = (sourceNodeId: number | null, threadId: number | null) =>
      `  ← src ${sourceNodeId ?? "?"} t${threadId ?? "?"}`;

    const sinkAddrs = Object.keys(iteration.sinksByAddress).sort();
    for (const addr of sinkAddrs) {
      const entries = iteration.sinksByAddress[addr];
      const sortedEntries = [...entries].sort(
        (a, b) =>
          (a.sourceNodeId ?? -1) - (b.sourceNodeId ?? -1) ||
          (a.threadId ?? -1) - (b.threadId ?? -1)
      );
      for (const e of sortedEntries) {
        lanes.push({
          name: `sink ${addr}${streamSuffix(e.sourceNodeId, e.threadId)}`,
          role: "sink",
        });
      }
    }

    const procAddrs = Object.keys(iteration.processingByAddress).sort();
    for (const addr of procAddrs) {
      const entries = iteration.processingByAddress[addr];
      const sortedEntries = [...entries].sort(
        (a, b) =>
          (a.sourceNodeId ?? -1) - (b.sourceNodeId ?? -1) ||
          (a.threadId ?? -1) - (b.threadId ?? -1)
      );
      for (const e of sortedEntries) {
        lanes.push({
          name: `processing ${addr}${streamSuffix(e.sourceNodeId, e.threadId)}`,
          role: "processing",
        });
      }
    }

    const srcAddrs = Object.keys(iteration.sourcesByAddress).sort();
    for (const addr of srcAddrs) {
      const entries = iteration.sourcesByAddress[addr];
      const threads = Array.from(new Set(entries.map((e) => e.thread))).sort((a, b) => a - b);
      for (const thread of threads) {
        lanes.push({ name: `source ${addr} t${thread}`, role: "source" });
      }
    }

    const laneIdx = (name: string) => lanes.findIndex((l) => l.name === name);

    for (const addr of sinkAddrs) {
      const entries = iteration.sinksByAddress[addr];
      for (const e of entries) {
        const laneName = `sink ${addr}${streamSuffix(e.sourceNodeId, e.threadId)}`;
        const li = laneIdx(laneName);
        e.receiveTimes.forEach(([s, ee, bid, bytes], i) => {
          bars.push({
            laneIdx: li,
            startSec: s - t0,
            endSec: ee - t0,
            batchIdx: i,
            batchId: bid ?? null,
            batchBytes: bytes ?? null,
            role: "sink",
            laneName,
          });
        });
        if (showSinkWork) {
          e.workTimes.forEach(([s, ee, bid, bytes], i) => {
            bars.push({
              laneIdx: li,
              startSec: s - t0,
              endSec: ee - t0,
              batchIdx: i,
              batchId: bid ?? null,
              batchBytes: bytes ?? null,
              role: "sink-work",
              laneName,
            });
          });
        }
      }
    }

    for (const addr of procAddrs) {
      const entries = iteration.processingByAddress[addr];
      for (const e of entries) {
        const laneName = `processing ${addr}${streamSuffix(e.sourceNodeId, e.threadId)}`;
        const li = laneIdx(laneName);
        e.forwardTimes.forEach(([s, ee, bid, bytes], i) => {
          bars.push({
            laneIdx: li,
            startSec: s - t0,
            endSec: ee - t0,
            batchIdx: i,
            batchId: bid ?? null,
            batchBytes: bytes ?? null,
            role: "processing",
            laneName,
          });
        });
      }
    }

    for (const addr of srcAddrs) {
      const entries = iteration.sourcesByAddress[addr];
      for (const e of entries) {
        const laneName = `source ${addr} t${e.thread}`;
        const li = laneIdx(laneName);
        e.sendTimes.forEach(([s, ee, bid, bytes], i) => {
          bars.push({
            laneIdx: li,
            startSec: s - t0,
            endSec: ee - t0,
            batchIdx: i,
            batchId: bid ?? null,
            batchBytes: bytes ?? null,
            role: "source",
            laneName,
          });
        });
      }
    }

    return { lanes, bars, durationS: t1 - t0 };
  }, [iteration, showSinkWork]);

  const option = useMemo(() => {
    const data = bars.map((b) => {
      const baseColor =
        b.role === "sink-work"
          ? t.sinkWork
          : colorForBatchId(b.batchId, b.batchIdx);
      const isHighlighted = hoveredBatchId !== null && b.batchId === hoveredBatchId;
      const isDimmed = hoveredBatchId !== null && b.batchId !== hoveredBatchId;
      return {
        value: [
          b.startSec,
          b.laneIdx,
          b.endSec,
          b.batchIdx,
          b.role,
          b.laneName,
          b.batchId ?? "",
          b.batchBytes ?? -1,
        ],
        itemStyle: {
          color: baseColor,
          opacity: isDimmed ? 0.12 : b.role === "sink-work" ? 0.85 : 0.95,
          borderColor: isHighlighted ? t.strong : "transparent",
          borderWidth: isHighlighted ? 1.5 : 0,
        },
      };
    });
    return {
      tooltip: {
        // render on the page body so the sidebar never covers it.
        appendTo: "body",
        backgroundColor: t.tooltipBg,
        borderColor: t.border,
        textStyle: { color: t.text },
        formatter: (p: {
          value: [number, number, number, number, string, string, string, number];
        }) => {
          const [s, , e, batchIdx, role, laneName, batchId, bytes] = p.value;
          const dur = (e - s) * 1000;
          const idLine = batchId ? `<br/>batch_id: <code>${batchId}</code>` : "";
          const bytesLine = bytes >= 0 ? `<br/>bytes: ${formatBytes(bytes)}` : "";
          return `<div><b>${laneName}</b><br/>role: ${role}<br/>batch #${batchIdx}${idLine}${bytesLine}<br/>start: ${s.toFixed(
            3
          )}s<br/>end: ${e.toFixed(3)}s<br/>duration: ${dur.toFixed(2)} ms</div>`;
        },
      },
      grid: { left: 220, right: 24, top: 10, bottom: 36 },
      xAxis: {
        type: "value",
        min: 0,
        max: Math.max(durationS, 1e-3),
        axisLabel: { color: t.muted, formatter: (v: number) => `${v.toFixed(2)}s` },
        splitLine: { lineStyle: { color: t.split } },
      },
      yAxis: {
        type: "category",
        data: lanes.map((l) => l.name),
        axisLabel: { color: t.text, fontSize: 11 },
        axisLine: { show: false },
        axisTick: { show: false },
        inverse: true,
      },
      series: [
        {
          type: "custom",
          renderItem: (
            _params: unknown,
            api: {
              value: (i: number) => number;
              coord: (v: [number, number]) => [number, number];
              size: (v: [number, number]) => [number, number];
              style: () => Record<string, unknown>;
            }
          ) => {
            const startSec = api.value(0);
            const laneIdx = api.value(1);
            const endSec = api.value(2);
            const startCoord = api.coord([startSec, laneIdx]);
            const endCoord = api.coord([endSec, laneIdx]);
            const height = api.size([0, 1])[1] * 0.55;
            const width = Math.max(endCoord[0] - startCoord[0], 1);
            const y = startCoord[1] - height / 2;
            const rectShape = {
              x: startCoord[0],
              y,
              width,
              height,
            };
            return {
              type: "rect",
              transition: ["shape"],
              shape: rectShape,
              style: api.style(),
            };
          },
          encode: { x: [0, 2], y: 1 },
          data,
        },
      ],
      animation: false,
    };
  }, [bars, lanes, durationS, hoveredBatchId, t]);

  if (lanes.length === 0) {
    return (
      <div className="text-[var(--color-muted)] text-sm">
        No timeline data for this iteration.
      </div>
    );
  }

  const height = Math.max(180, lanes.length * 28 + 60);

  const onEvents = {
    mouseover: (params: { value?: unknown }) => {
      const v = params?.value;
      if (Array.isArray(v) && typeof v[6] === "string" && v[6]) {
        setHoveredBatchId(v[6]);
      }
    },
    mouseout: () => setHoveredBatchId(null),
  };

  return (
    <ReactECharts
      option={option}
      style={{ height, width: "100%" }}
      notMerge
      lazyUpdate
      onEvents={onEvents}
    />
  );
}
