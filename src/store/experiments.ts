import { create } from "zustand";
import type { ExperimentMeta } from "../types/domain";
import { loadFromDirectory, type LoadProgress } from "../parsers/folderLoader";

export type LoadingPhase = "idle" | "reading" | "parsing" | "done" | "error";

export interface LoadingState {
  phase: LoadingPhase;
  progress: LoadProgress | null;
  error: string | null;
  rootName: string | null;
}

interface ExperimentStore {
  experiments: ExperimentMeta[];
  loading: LoadingState;
  loadDirectory: (handle: FileSystemDirectoryHandle) => Promise<void>;
  reset: () => void;
}

const initialLoading: LoadingState = {
  phase: "idle",
  progress: null,
  error: null,
  rootName: null,
};

export const useExperimentStore = create<ExperimentStore>((set) => ({
  experiments: [],
  loading: initialLoading,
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

  reset: () =>
    set({
      experiments: [],
      loading: initialLoading,
    }),
}));

export function useExperimentByDir(dirName: string | undefined) {
  return useExperimentStore((s) =>
    dirName ? s.experiments.find((e) => e.dirName === dirName) : undefined
  );
}
