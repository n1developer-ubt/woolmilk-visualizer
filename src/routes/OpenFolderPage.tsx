import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FolderOpen, AlertTriangle, Loader2, UploadCloud } from "lucide-react";
import { useExperimentStore } from "../store/experiments";
import { RecentFolders } from "../components/SavedFolders";

declare global {
  interface Window {
    showDirectoryPicker?: (opts?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
  }
  interface DataTransferItem {
    getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
  }
}

export function OpenFolderPage() {
  const loading = useExperimentStore((s) => s.loading);
  const loadDirectory = useExperimentStore((s) => s.loadDirectory);
  const navigate = useNavigate();
  const [dragging, setDragging] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);

  const supported = typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
  const isLoading = loading.phase === "reading" || loading.phase === "parsing";

  // load, then go straight to the experiment list when anything was found.
  async function open(handle: FileSystemDirectoryHandle) {
    setDropError(null);
    await loadDirectory(handle);
    const { loading: after, experiments } = useExperimentStore.getState();
    if (after.phase === "done" && experiments.length > 0) navigate("/experiments");
    else if (after.phase === "done") setDropError(`No experiment runs found in “${handle.name}”.`);
  }

  async function pickFolder() {
    if (!window.showDirectoryPicker) return;
    try {
      await open(await window.showDirectoryPicker({ mode: "read" }));
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      console.error(e);
    }
  }

  async function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (isLoading) return;
    // the handle must be requested synchronously, before the drop event finishes.
    const item = Array.from(e.dataTransfer.items).find((i) => i.kind === "file");
    const handle = await item?.getAsFileSystemHandle?.();
    if (!handle || handle.kind !== "directory") {
      setDropError("Drop a folder, not a file.");
      return;
    }
    await open(handle as FileSystemDirectoryHandle);
  }

  const error = loading.phase === "error" ? loading.error : dropError;

  return (
    <div className="min-h-full flex items-center justify-center px-8 py-12">
      <div className="w-full max-w-2xl flex flex-col gap-6">
        <header className="text-center">
          <h1 className="text-3xl font-semibold text-[var(--color-heading)]">Open an experiments folder</h1>
          <p className="mt-2 text-[var(--color-muted)]">
            Drop a folder of experiment runs below, or choose one from disk.
          </p>
        </header>

        {!supported && (
          <div className="p-4 rounded-lg border border-[var(--color-warn)] bg-[var(--color-warn)]/10 flex items-start gap-3">
            <AlertTriangle className="text-[var(--color-warn)] shrink-0" size={20} />
            <div className="text-sm">
              <div className="font-medium text-[var(--color-heading)]">This browser can't open folders</div>
              <div className="text-[var(--color-muted)] mt-1">
                Use Chrome, Edge, Brave, Arc or another Chromium-based browser.
              </div>
            </div>
          </div>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragging) setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={onDrop}
          className={`rounded-xl border-2 border-dashed px-8 py-14 flex flex-col items-center gap-4 text-center transition-colors ${
            dragging
              ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]"
              : "border-[var(--color-border)] bg-[var(--color-surface)]"
          }`}
        >
          {isLoading ? (
            <>
              <Loader2 className="animate-spin text-[var(--color-accent)]" size={40} />
              <div className="text-[var(--color-heading)] font-medium">
                {loading.phase === "reading" ? "Reading" : "Parsing"} {loading.rootName}
                {loading.progress?.subfolder ? `/${loading.progress.subfolder}` : ""}…
              </div>
              {loading.progress && (
                <div className="text-sm text-[var(--color-muted)]">
                  {loading.progress.experimentsFound} experiments · {loading.progress.iterationsFound}{" "}
                  iterations · {loading.progress.filesScanned} files
                </div>
              )}
            </>
          ) : (
            <>
              <div className="h-16 w-16 rounded-full bg-[var(--color-accent-soft)] flex items-center justify-center">
                <UploadCloud className="text-[var(--color-accent)]" size={32} />
              </div>
              <div>
                <div className="text-lg font-medium text-[var(--color-heading)]">
                  {dragging ? "Release to open" : "Drag & drop a folder here"}
                </div>
                <div className="text-sm text-[var(--color-muted)] mt-1">
                  The folder that holds one subfolder per experiment run
                </div>
              </div>
              <div className="flex items-center gap-3 w-full max-w-xs text-xs text-[var(--color-muted)]">
                <span className="h-px flex-1 bg-[var(--color-border)]" />
                or
                <span className="h-px flex-1 bg-[var(--color-border)]" />
              </div>
              <button
                onClick={pickFolder}
                disabled={!supported}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--color-accent)] text-white text-sm font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <FolderOpen size={16} />
                Choose folder
              </button>
            </>
          )}
        </div>

        {error && (
          <div className="text-sm text-[var(--color-bad)] flex items-center gap-2 justify-center">
            <AlertTriangle size={14} /> {error}
          </div>
        )}

        <RecentFolders />
      </div>
    </div>
  );
}
