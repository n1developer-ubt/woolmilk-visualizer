import { create } from "zustand";
import type { ExperimentMeta } from "../types/domain";
import { loadFromDirectory, type LoadProgress } from "../parsers/folderLoader";
import {
  ensureReadPermission,
  listSavedFolders,
  loadSavedExperiments,
  removeSavedFolder,
  renameSavedFolder,
  saveFolder,
  touchFolder,
  type SavedFolder,
} from "../lib/savedFolders";

export type LoadingPhase = "idle" | "reading" | "parsing" | "done" | "error";

export interface LoadingState {
  phase: LoadingPhase;
  progress: LoadProgress | null;
  error: string | null;
  rootName: string | null;
  /** position while several folders are read in one go. */
  queue?: { index: number; total: number };
}

/** outcome of reading several folders: which were saved and which were left out, and why. */
export interface MultiLoadResult {
  loaded: string[];
  skipped: { name: string; reason: string }[];
}

interface ExperimentStore {
  experiments: ExperimentMeta[];
  loading: LoadingState;
  /** folders remembered in IndexedDB, in the order they were added. */
  savedFolders: SavedFolder[];
  /** id of the saved folder currently shown, if any. */
  activeFolderId: string | null;
  loadDirectory: (handle: FileSystemDirectoryHandle) => Promise<void>;
  /** reads and saves each folder in turn, then shows the first one that had runs. */
  loadDirectories: (handles: FileSystemDirectoryHandle[]) => Promise<MultiLoadResult>;
  /** shows a saved folder from its stored copy; no disk access. */
  openSaved: (id: string) => Promise<boolean>;
  /** re-reads a saved folder from disk and updates its stored copy. */
  refreshSaved: (id: string) => Promise<boolean>;
  removeSaved: (id: string) => Promise<void>;
  renameSaved: (id: string, label: string) => Promise<void>;
  /** loads the saved-folder list and reopens the last folder used. */
  restore: () => Promise<void>;
  reset: () => void;
}

const initialLoading: LoadingState = {
  phase: "idle",
  progress: null,
  error: null,
  rootName: null,
};

function doneLoading(name: string, experiments: ExperimentMeta[]): LoadingState {
  return {
    phase: "done",
    progress: {
      phase: "done",
      experimentsFound: experiments.length,
      iterationsFound: experiments.reduce((acc, e) => acc + e.iterations.length, 0),
      filesParsed: 0,
      filesScanned: 0,
    },
    error: null,
    rootName: name,
  };
}

/**
 * the loader reports "done" after each folder it reads, but more work can follow (the results
 * subfolder, saving, the next dropped folder), so stay busy until the store itself finishes.
 */
function busyPhase(progress: LoadProgress): LoadingPhase {
  return progress.phase === "done" ? "parsing" : progress.phase;
}

async function savedList(): Promise<SavedFolder[]> {
  try {
    return await listSavedFolders();
  } catch {
    return [];
  }
}

export const useExperimentStore = create<ExperimentStore>((set, get) => ({
  experiments: [],
  loading: initialLoading,
  savedFolders: [],
  activeFolderId: null,

  loadDirectory: async (handle) => {
    set({
      experiments: [],
      activeFolderId: null,
      loading: { phase: "reading", progress: null, error: null, rootName: handle.name },
    });
    try {
      const experiments = await loadFromDirectory(handle, (progress) => {
        set((state) => ({
          loading: { ...state.loading, phase: busyPhase(progress), progress },
        }));
      });
      set({ experiments, loading: doneLoading(handle.name, experiments) });
      if (experiments.length === 0) return;
      try {
        const saved = await saveFolder(handle, experiments);
        set({ activeFolderId: saved.id, savedFolders: await savedList() });
      } catch (e) {
        // storage full or blocked: the folder is still shown, just not remembered.
        console.warn("could not save folder", e);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      set({
        loading: { phase: "error", progress: null, error: message, rootName: handle.name },
      });
    }
  },

  loadDirectories: async (handles) => {
    const result: MultiLoadResult = { loaded: [], skipped: [] };
    let first: { id: string; name: string; experiments: ExperimentMeta[] } | null = null;
    for (const [index, handle] of handles.entries()) {
      const queue = { index: index + 1, total: handles.length };
      set({ loading: { phase: "reading", progress: null, error: null, rootName: handle.name, queue } });
      try {
        const experiments = await loadFromDirectory(handle, (progress) => {
          set((state) => ({ loading: { ...state.loading, phase: busyPhase(progress), progress } }));
        });
        if (experiments.length === 0) {
          result.skipped.push({ name: handle.name, reason: "no runs" });
          continue;
        }
        const saved = await saveFolder(handle, experiments);
        result.loaded.push(handle.name);
        first ??= { id: saved.id, name: handle.name, experiments };
      } catch (e) {
        result.skipped.push({ name: handle.name, reason: e instanceof Error ? e.message : String(e) });
      }
    }
    const savedFolders = await savedList();
    if (first) {
      set({
        experiments: first.experiments,
        activeFolderId: first.id,
        loading: doneLoading(first.name, first.experiments),
        savedFolders,
      });
    } else {
      set({ loading: initialLoading, savedFolders });
    }
    return result;
  },

  openSaved: async (id) => {
    const folder = get().savedFolders.find((f) => f.id === id);
    if (!folder) return false;
    const experiments = await loadSavedExperiments(id).catch(() => undefined);
    if (!experiments) return false;
    set({ experiments, activeFolderId: id, loading: doneLoading(folder.name, experiments) });
    await touchFolder(id).catch(() => undefined);
    set({ savedFolders: await savedList() });
    return true;
  },

  refreshSaved: async (id) => {
    const folder = get().savedFolders.find((f) => f.id === id);
    if (!folder?.handle) return false;
    try {
      if (!(await ensureReadPermission(folder.handle))) return false;
    } catch {
      return false;
    }
    await get().loadDirectory(folder.handle);
    return get().loading.phase === "done";
  },

  removeSaved: async (id) => {
    await removeSavedFolder(id).catch(() => undefined);
    if (get().activeFolderId === id) get().reset();
    set({ savedFolders: await savedList() });
  },

  renameSaved: async (id, label) => {
    await renameSavedFolder(id, label).catch(() => undefined);
    set({ savedFolders: await savedList() });
  },

  restore: async () => {
    const savedFolders = await savedList();
    set({ savedFolders });
    if (savedFolders.length === 0 || get().experiments.length > 0) return;
    const last = savedFolders.reduce((a, b) => (b.lastOpenedAt > a.lastOpenedAt ? b : a));
    await get().openSaved(last.id);
  },

  reset: () =>
    set({
      experiments: [],
      activeFolderId: null,
      loading: initialLoading,
    }),
}));

export function useExperimentByDir(dirName: string | undefined) {
  return useExperimentStore((s) =>
    dirName ? s.experiments.find((e) => e.dirName === dirName) : undefined
  );
}
