import type { ChartCell, IterationBar, TickSortMode } from "./throughputMatrix";
import { parseBatchNumeric, parseBpsNumeric } from "./parseLabels";

/** a bar; meanOf is set when it is the mean of that many iterations. */
export interface ChartBar extends IterationBar {
  meanOf?: number;
}

/** one bar series: one value per tick, aligned with BarChartData.ticks. */
export interface ChartSeries {
  name: string;
  color: string;
  /** saved folder the bars come from; set when comparing folders. */
  folderId?: string;
  folderTitle?: string;
  bars: (ChartBar | null)[];
}

export interface BarChartData {
  ticks: string[];
  series: ChartSeries[];
}

/** one series per iteration of a single cell. */
export function cellToChart(
  cell: ChartCell,
  color: (itr: number) => string,
  folder?: { id: string; title: string }
): BarChartData {
  const series: ChartSeries[] = Array.from({ length: cell.maxBarsPerTick }, (_, i) => ({
    name: `itr ${i + 1}`,
    color: color(i),
    folderId: folder?.id,
    folderTitle: folder?.title,
    bars: cell.ticks.map((tick) => cell.barsPerTick[tick]?.[i] ?? null),
  }));
  return { ticks: cell.ticks, series };
}

/** one series with the mean throughput over each tick's iterations. */
export function cellToMeanChart(
  cell: ChartCell,
  color: string,
  folder?: { id: string; title: string }
): BarChartData {
  const bars = cell.ticks.map((tick): ChartBar | null => {
    const itrs = cell.barsPerTick[tick] ?? [];
    if (itrs.length === 0) return null;
    const mean = itrs.reduce((acc, b) => acc + b.throughputMBps, 0) / itrs.length;
    return { ...itrs[0], throughputMBps: mean, meanOf: itrs.length };
  });
  return {
    ticks: cell.ticks,
    series: [{ name: "mean", color, folderId: folder?.id, folderTitle: folder?.title, bars }],
  };
}

/** "maxbps/10k" -> rate then batch, the same order the single-folder charts use. */
function compareTickLabels(a: string, b: string): number {
  const [aBps, aBatch] = a.split("/");
  const [bBps, bBatch] = b.split("/");
  return (
    parseBpsNumeric(aBps) - parseBpsNumeric(bBps) ||
    parseBatchNumeric(aBatch) - parseBatchNumeric(bBatch) ||
    a.localeCompare(b)
  );
}

/** puts several charts on one shared x axis; a tick missing from a chart gets no bar. */
export function mergeCharts(charts: BarChartData[]): BarChartData {
  const ticks = Array.from(new Set(charts.flatMap((c) => c.ticks))).sort(compareTickLabels);
  const series = charts.flatMap((c) =>
    c.series.map((s) => {
      const byTick = new Map(c.ticks.map((tick, i) => [tick, s.bars[i]]));
      return { ...s, bars: ticks.map((tick) => byTick.get(tick) ?? null) };
    })
  );
  return { ticks, series };
}

/** "throughput" puts the tick with the highest bar of any series first. */
export function sortChartTicks(data: BarChartData, mode: TickSortMode): BarChartData {
  if (mode === "config") return data;
  const score = (i: number) =>
    data.series.reduce((acc, s) => Math.max(acc, s.bars[i]?.throughputMBps ?? 0), 0);
  const order = data.ticks.map((_, i) => i).sort((a, b) => score(b) - score(a));
  return {
    ticks: order.map((i) => data.ticks[i]),
    series: data.series.map((s) => ({ ...s, bars: order.map((i) => s.bars[i]) })),
  };
}

export function chartMax(data: BarChartData): number {
  return data.series.reduce(
    (acc, s) => s.bars.reduce((m, b) => Math.max(m, b?.throughputMBps ?? 0), acc),
    0
  );
}
