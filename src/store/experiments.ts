import { create } from "zustand";
import type { ExperimentMeta } from "../types/domain";
import type { BenchmarkConfig, ClusterConfig } from "../types/configs";
import { detectConfigKind, parseBenchmarkConfig, parseClusterConfig } from "../parsers/configs";
import { loadFromDirectory, type LoadProgress } from "../parsers/folderLoader";

export type LoadingPhase = "idle" | "reading" | "parsing" | "done" | "error";

export interface LoadingState {
  phase: LoadingPhase;
  progress: LoadProgress | null;
  error: string | null;
  rootName: string | null;
}

export interface ConfigSlot<T> {
  data: T | null;
  fileName: string | null;
  error: string | null;
}

export interface ConfigLoadResult {
  fileName: string;
  kind: "cluster" | "benchmark" | "unknown";
  ok: boolean;
  error?: string;
}

interface ExperimentStore {
  experiments: ExperimentMeta[];
  loading: LoadingState;
  clusterConfig: ConfigSlot<ClusterConfig>;
  benchmarkConfig: ConfigSlot<BenchmarkConfig>;
  loadDirectory: (handle: FileSystemDirectoryHandle) => Promise<void>;
  loadConfigFiles: (files: File[]) => Promise<ConfigLoadResult[]>;
  clearClusterConfig: () => void;
  clearBenchmarkConfig: () => void;
  reset: () => void;
}

const initialLoading: LoadingState = {
  phase: "idle",
  progress: null,
  error: null,
  rootName: null,
};

const emptySlot = <T>(): ConfigSlot<T> => ({ data: null, fileName: null, error: null });

export const useExperimentStore = create<ExperimentStore>((set) => ({
  experiments: [],
  loading: initialLoading,
  clusterConfig: emptySlot(),
  benchmarkConfig: emptySlot(),

  loadDirectory: async (handle) => {
    set({
      experiments: [],
      loading: { phase: "reading", progress: null, error: null, rootName: handle.name },
    });
    try {
      const experiments = await loadFromDirectory(handle, (progress) => {
        set((state) => ({
          loading: { ...state.loading, phase: progress.phase, progress },
        }));
      });
      set({
        experiments,
        loading: {
          phase: "done",
          progress: {
            phase: "done",
            experimentsFound: experiments.length,
            iterationsFound: experiments.reduce((acc, e) => acc + e.iterations.length, 0),
            filesParsed: 0,
            filesScanned: 0,
          },
          error: null,
          rootName: handle.name,
        },
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      set({
        loading: { phase: "error", progress: null, error: message, rootName: handle.name },
      });
    }
  },

  loadConfigFiles: async (files) => {
    const results: ConfigLoadResult[] = [];
    for (const file of files) {
      let text: string;
      try {
        text = await file.text();
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        results.push({ fileName: file.name, kind: "unknown", ok: false, error: message });
        continue;
      }
      const kind = detectConfigKind(text);
      try {
        if (kind === "cluster") {
          const parsed = parseClusterConfig(text);
          set({ clusterConfig: { data: parsed, fileName: file.name, error: null } });
          results.push({ fileName: file.name, kind, ok: true });
        } else if (kind === "benchmark") {
          const parsed = parseBenchmarkConfig(text);
          set({ benchmarkConfig: { data: parsed, fileName: file.name, error: null } });
          results.push({ fileName: file.name, kind, ok: true });
        } else {
          results.push({
            fileName: file.name,
            kind: "unknown",
            ok: false,
            error: "Could not identify as cluster or benchmark config",
          });
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        results.push({ fileName: file.name, kind, ok: false, error: message });
      }
    }
    return results;
  },

  clearClusterConfig: () => set({ clusterConfig: emptySlot() }),
  clearBenchmarkConfig: () => set({ benchmarkConfig: emptySlot() }),

  reset: () =>
    set({
      experiments: [],
      loading: initialLoading,
      clusterConfig: emptySlot(),
      benchmarkConfig: emptySlot(),
    }),
}));

export function useExperimentByDir(dirName: string | undefined) {
  return useExperimentStore((s) =>
    dirName ? s.experiments.find((e) => e.dirName === dirName) : undefined
  );
}
