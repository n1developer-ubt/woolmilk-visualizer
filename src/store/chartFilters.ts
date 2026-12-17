import { create } from "zustand";
import type { Codec } from "../types/domain";
import type { TickSortMode } from "../lib/throughputMatrix";

export type Encoding = "off" | "on";
export type ChartGroupBy = "buffering" | "compression";
export type BarMode = "iterations" | "mean";

/** throughput-chart selections, kept outside the page so they survive navigating away and back. */
interface ChartFilterStore {
  query: string | null;
  sortMode: TickSortMode;
  groupBy: ChartGroupBy;
  buffered: Set<"buffered" | "unbuffered">;
  codec: Set<Codec>;
  encoding: Set<Encoding>;
  batch: Set<string>;
  barMode: BarMode;
  /** saved folder ids to compare; only used while compareBase is the folder being shown. */
  compare: string[];
  /** folder shown when the comparison was picked; opening another folder starts over with just that one. */
  compareBase: string | null;
  /** keep only configurations that every compared folder has. */
  sharedOnly: boolean;
  setBarMode: (mode: BarMode) => void;
  setSharedOnly: (on: boolean) => void;
  setQuery: (query: string) => void;
  setSortMode: (mode: TickSortMode) => void;
  setGroupBy: (groupBy: ChartGroupBy) => void;
  toggle: <K extends "buffered" | "codec" | "encoding" | "batch">(
    key: K,
    value: ChartFilterStore[K] extends Set<infer V> ? V : never
  ) => void;
  clear: () => void;
  /** adds or removes a folder; the first toggle starts from the folder being shown. */
  toggleCompare: (id: string, activeId: string | null) => void;
}

export const useChartFilters = create<ChartFilterStore>((set) => ({
  query: null,
  sortMode: "config",
  groupBy: "buffering",
  buffered: new Set(),
  codec: new Set(),
  encoding: new Set(),
  batch: new Set(),
  barMode: "iterations",
  compare: [],
  compareBase: null,
  sharedOnly: false,
  setBarMode: (barMode) => set({ barMode }),
  setSharedOnly: (sharedOnly) => set({ sharedOnly }),
  setQuery: (query) => set({ query }),
  setSortMode: (sortMode) => set({ sortMode }),
  setGroupBy: (groupBy) => set({ groupBy }),
  toggle: (key, value) =>
    set((state) => {
      const next = new Set(state[key] as Set<typeof value>);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return { [key]: next } as Partial<ChartFilterStore>;
    }),
  toggleCompare: (id, activeId) =>
    set((state) => {
      const current =
        state.compareBase === activeId && state.compare.length > 0 ? state.compare : activeId ? [activeId] : [];
      return {
        compareBase: activeId,
        compare: current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
      };
    }),
  clear: () => set({ buffered: new Set(), codec: new Set(), encoding: new Set(), batch: new Set() }),
}));
