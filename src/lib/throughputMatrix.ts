import type { ExperimentMeta, OptMode } from "../types/domain";
import { summarizeIteration } from "./experimentSummary";
import { bpsBatchTickLabel, parseBatchNumeric, parseBpsNumeric } from "./parseLabels";

export const OPT_MODES: readonly OptMode[] = ["comp", "enc", "comp_enc", "none"] as const;

export type TickSortMode = "config" | "throughput";

export interface IterationBar {
  expDir: string;
  itrLabel: string;
  iterationIndex: number;
  throughputMBps: number;
}

export interface ChartCell {
  optMode: OptMode;
  ticks: string[];
  barsPerTick: Record<string, IterationBar[]>;
  maxBarsPerTick: number;
  isEmpty: boolean;
}

export interface BufferedSection {
  /** undefined when the experiments carry no buffered/unbuffered flag. */
  buffered?: boolean;
  charts: ChartCell[];
}

export interface QueryPaper {
  query: string;
  sections: BufferedSection[];
}

interface TickSortKey {
  label: string;
  bpsNumeric: number;
  batchNumeric: number;
}

function compareTicks(a: TickSortKey, b: TickSortKey): number {
  if (a.bpsNumeric !== b.bpsNumeric) return a.bpsNumeric - b.bpsNumeric;
  if (a.batchNumeric !== b.batchNumeric) return a.batchNumeric - b.batchNumeric;
  return a.label.localeCompare(b.label);
}

export function sortTicks(cell: ChartCell, mode: TickSortMode): ChartCell {
  if (mode === "config" || cell.isEmpty) return cell;
  const scored = cell.ticks.map((tick) => ({
    tick,
    score: (cell.barsPerTick[tick] ?? []).reduce(
      (acc, bar) => Math.max(acc, bar.throughputMBps),
      0
    ),
  }));
  scored.sort((a, b) => b.score - a.score);
  return { ...cell, ticks: scored.map((s) => s.tick) };
}

export function buildThroughputMatrix(experiments: ExperimentMeta[]): QueryPaper[] {
  const byQuery = new Map<string, ExperimentMeta[]>();
  for (const exp of experiments) {
    if (!exp.querySuffix) continue;
    const list = byQuery.get(exp.querySuffix) ?? [];
    list.push(exp);
    byQuery.set(exp.querySuffix, list);
  }

  const papers: QueryPaper[] = [];
  const sortedQueries = Array.from(byQuery.keys()).sort();

  for (const query of sortedQueries) {
    const expsForQuery = byQuery.get(query)!;
    // Only build sections for the buffering states actually present (true / false / none).
    const bufferedOrder: (boolean | undefined)[] = [true, false, undefined];
    const sections: BufferedSection[] = bufferedOrder
      .filter((buffered) => expsForQuery.some((e) => e.buffered === buffered))
      .map((buffered) => {
        const expsForBuf = expsForQuery.filter((e) => e.buffered === buffered);
        const charts: ChartCell[] = OPT_MODES.map((optMode) =>
          buildChartCell(
            optMode,
            expsForBuf.filter((e) => e.optMode === optMode)
          )
        );
        return { buffered, charts };
      });
    papers.push({ query, sections });
  }

  return papers;
}

function buildChartCell(optMode: OptMode, exps: ExperimentMeta[]): ChartCell {
  const tickKeyByLabel = new Map<string, TickSortKey>();
  const barsPerTick: Record<string, IterationBar[]> = {};

  for (const exp of exps) {
    const tick = bpsBatchTickLabel(exp.bpsLabel, exp.tuplesPerBatchLabel);
    if (!tickKeyByLabel.has(tick)) {
      tickKeyByLabel.set(tick, {
        label: tick,
        bpsNumeric: parseBpsNumeric(exp.bpsLabel),
        batchNumeric: parseBatchNumeric(exp.tuplesPerBatchLabel),
      });
      barsPerTick[tick] = [];
    }
    exp.iterations.forEach((itr, idx) => {
      const summary = summarizeIteration(itr);
      barsPerTick[tick].push({
        expDir: exp.dirName,
        itrLabel: itr.iterationLabel,
        iterationIndex: idx,
        throughputMBps: summary.throughputMBps,
      });
    });
  }

  const ticks = Array.from(tickKeyByLabel.values()).sort(compareTicks).map((t) => t.label);
  const maxBarsPerTick = ticks.reduce(
    (acc, tick) => Math.max(acc, barsPerTick[tick]?.length ?? 0),
    0
  );
  return {
    optMode,
    ticks,
    barsPerTick,
    maxBarsPerTick,
    isEmpty: ticks.length === 0,
  };
}
