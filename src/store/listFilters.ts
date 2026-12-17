import { create } from "zustand";
import type { SortingState } from "@tanstack/react-table";
import type { OptChip } from "../lib/optMode";

/** experiment-list filters, kept outside the page so they survive navigating away and back. */
interface ListFilterStore {
  bps: Set<string>;
  batch: Set<string>;
  buffered: Set<"buffered" | "unbuffered">;
  opt: Set<OptChip>;
  query: Set<string>;
  search: string;
  sorting: SortingState;
  toggle: <K extends "bps" | "batch" | "buffered" | "opt" | "query">(
    key: K,
    value: ListFilterStore[K] extends Set<infer V> ? V : never
  ) => void;
  setSearch: (search: string) => void;
  setSorting: (sorting: SortingState) => void;
  clear: () => void;
}

export const useListFilters = create<ListFilterStore>((set) => ({
  bps: new Set(),
  batch: new Set(),
  buffered: new Set(),
  opt: new Set(),
  query: new Set(),
  search: "",
  sorting: [{ id: "timestamp", desc: false }],
  toggle: (key, value) =>
    set((state) => {
      const next = new Set(state[key] as Set<typeof value>);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return { [key]: next } as Partial<ListFilterStore>;
    }),
  setSearch: (search) => set({ search }),
  setSorting: (sorting) => set({ sorting }),
  clear: () => set({ bps: new Set(), batch: new Set(), buffered: new Set(), opt: new Set(), query: new Set(), search: "" }),
}));
