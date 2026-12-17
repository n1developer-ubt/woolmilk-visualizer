import { create } from "zustand";
import type { Codec } from "../types/domain";
import type { TickSortMode } from "../lib/throughputMatrix";

export type Encoding = "off" | "on";
export type ChartGroupBy = "buffering" | "compression";

/** throughput-chart selections, kept outside the page so they survive navigating away and back. */
interface ChartFilterStore {
  query: string | null;
  sortMode: TickSortMode;
  groupBy: ChartGroupBy;
  buffered: Set<"buffered" | "unbuffered">;
  codec: Set<Codec>;
  encoding: Set<Encoding>;
  batch: Set<string>;
  setQuery: (query: string) => void;
  setSortMode: (mode: TickSortMode) => void;
  setGroupBy: (groupBy: ChartGroupBy) => void;
  toggle: <K extends "buffered" | "codec" | "encoding" | "batch">(
    key: K,
    value: ChartFilterStore[K] extends Set<infer V> ? V : never
  ) => void;
  clear: () => void;
}

export const useChartFilters = create<ChartFilterStore>((set) => ({
  query: null,
  sortMode: "config",
  groupBy: "buffering",
  buffered: new Set(),
  codec: new Set(),
  encoding: new Set(),
  batch: new Set(),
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
  clear: () => set({ buffered: new Set(), codec: new Set(), encoding: new Set(), batch: new Set() }),
}));
