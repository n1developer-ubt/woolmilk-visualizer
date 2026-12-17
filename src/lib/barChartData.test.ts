import { describe, it, expect } from "vitest";
import { chartMax, mergeCharts, sortChartTicks, type BarChartData } from "./barChartData";
import type { IterationBar } from "./throughputMatrix";

const bar = (mbps: number): IterationBar => ({
  expDir: "d",
  itrLabel: "itr_0",
  iterationIndex: 0,
  throughputMBps: mbps,
});

const a: BarChartData = {
  ticks: ["maxbps/25k", "maxbps/50k"],
  series: [{ name: "itr 1", color: "#000", folderId: "a", bars: [bar(10), bar(20)] }],
};
const b: BarChartData = {
  ticks: ["maxbps/10k", "maxbps/25k"],
  series: [{ name: "itr 1", color: "#fff", folderId: "b", bars: [bar(30), bar(5)] }],
};

describe("mergeCharts", () => {
  it("unions ticks in rate/batch order and aligns bars", () => {
    const m = mergeCharts([a, b]);
    expect(m.ticks).toEqual(["maxbps/10k", "maxbps/25k", "maxbps/50k"]);
    expect(m.series.map((s) => s.bars.map((x) => x?.throughputMBps ?? null))).toEqual([
      [null, 10, 20],
      [30, 5, null],
    ]);
  });
});

describe("sortChartTicks", () => {
  it("orders ticks by the highest bar across all series", () => {
    const s = sortChartTicks(mergeCharts([a, b]), "throughput");
    expect(s.ticks).toEqual(["maxbps/10k", "maxbps/50k", "maxbps/25k"]);
    expect(s.series[1].bars.map((x) => x?.throughputMBps ?? null)).toEqual([30, null, 5]);
  });
});

describe("chartMax", () => {
  it("finds the largest bar", () => {
    expect(chartMax(mergeCharts([a, b]))).toBe(30);
  });
});

describe("cellToMeanChart", () => {
  it("gives one bar per tick with the mean of its iterations", async () => {
    const { cellToMeanChart } = await import("./barChartData");
    const m = cellToMeanChart(
      {
        opt: "raw",
        ticks: ["maxbps/10k"],
        barsPerTick: { "maxbps/10k": [bar(10), bar(20), bar(30)] },
        maxBarsPerTick: 3,
        isEmpty: false,
      },
      "#000"
    );
    expect(m.series).toHaveLength(1);
    expect(m.series[0].bars[0]).toMatchObject({ throughputMBps: 20, meanOf: 3 });
  });
});
