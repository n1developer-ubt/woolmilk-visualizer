import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FolderOpen,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  FileJson,
  ArrowRight,
  X,
} from "lucide-react";
import { useExperimentStore, type ConfigLoadResult } from "../store/experiments";
import { ConfigPreview } from "../components/ConfigPreview";

declare global {
  interface Window {
    showDirectoryPicker?: (opts?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
  }
}

export function OpenFolderPage() {
  const loading = useExperimentStore((s) => s.loading);
  const expCount = useExperimentStore((s) => s.experiments.length);
  const loadDirectory = useExperimentStore((s) => s.loadDirectory);

  const clusterConfig = useExperimentStore((s) => s.clusterConfig);
  const benchmarkConfig = useExperimentStore((s) => s.benchmarkConfig);
  const loadConfigFiles = useExperimentStore((s) => s.loadConfigFiles);
  const clearClusterConfig = useExperimentStore((s) => s.clearClusterConfig);
  const clearBenchmarkConfig = useExperimentStore((s) => s.clearBenchmarkConfig);

  const navigate = useNavigate();
  const configsInputRef = useRef<HTMLInputElement>(null);
  const [lastDetectionResults, setLastDetectionResults] = useState<ConfigLoadResult[]>([]);

  const supported = typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";

  async function pickFolder() {
    if (!window.showDirectoryPicker) return;
    try {
      const handle = await window.showDirectoryPicker({ mode: "read" });
      await loadDirectory(handle);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      console.error(e);
    }
  }

  async function handleConfigFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const arr = Array.from(files);
    const results = await loadConfigFiles(arr);
    setLastDetectionResults(results);
  }

  const isLoading = loading.phase === "reading" || loading.phase === "parsing";
  const canGo = loading.phase === "done" && expCount > 0;
  const hasAnyConfig = !!(clusterConfig.data || benchmarkConfig.data);

  return (
    <div className="max-w-5xl mx-auto px-8 py-12 flex flex-col gap-8">
      <header>
        <h1 className="text-3xl font-semibold text-white">Open an experiments folder</h1>
        <p className="mt-2 text-[var(--color-muted)]">
          Pick the directory of experiment runs. Optionally drop in your cluster and / or
          benchmark config JSON files — pick them both at once and we'll auto-detect which is
          which and visualize the system below.
        </p>
      </header>

      {!supported && (
        <div className="p-4 rounded-md border border-[var(--color-warn)] bg-[var(--color-warn)]/10 flex items-start gap-3">
          <AlertTriangle className="text-[var(--color-warn)]" size={20} />
          <div>
            <div className="font-medium text-white">This browser doesn't support folder picking</div>
            <div className="text-sm text-[var(--color-muted)] mt-1">
              The File System Access API is required. Please use Chrome, Edge, Brave, Arc, or
              another Chromium-based browser.
            </div>
          </div>
        </div>
      )}

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Experiments folder" required>
          <button
            onClick={pickFolder}
            disabled={!supported || isLoading}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-[var(--color-accent)] text-white text-sm font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <FolderOpen size={16} />
            {loading.phase === "done" ? "Pick another folder" : "Choose folder"}
          </button>

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-[var(--color-muted)] mt-3">
              <Loader2 className="animate-spin" size={12} />
              <span>
                {loading.phase === "reading" ? "Reading…" : "Parsing…"}
                {loading.progress && (
                  <span className="ml-1">
                    {loading.progress.experimentsFound} exp · {loading.progress.iterationsFound} itr
                    · {loading.progress.filesScanned} files
                  </span>
                )}
              </span>
            </div>
          )}

          {loading.phase === "done" && (
            <div className="text-xs text-[var(--color-good)] flex items-center gap-2 mt-3">
              <CheckCircle2 size={12} />
              <span>
                {expCount} experiment{expCount !== 1 ? "s" : ""} loaded from{" "}
                <code>{loading.rootName}</code>
              </span>
            </div>
          )}

          {loading.phase === "error" && (
            <div className="text-xs text-[var(--color-bad)] mt-3">Error: {loading.error}</div>
          )}
        </Card>

        <Card title="Cluster + benchmark configs (optional)">
          <input
            ref={configsInputRef}
            type="file"
            accept=".json,application/json"
            multiple
            className="hidden"
            onChange={(e) => {
              handleConfigFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => configsInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-[var(--color-surface-2)] border border-[var(--color-border)] text-white text-sm hover:border-[var(--color-accent)]"
            >
              <FileJson size={16} />
              {hasAnyConfig ? "Replace…" : "Choose files…"}
            </button>
            <span className="text-xs text-[var(--color-muted)]">
              one or both JSONs · auto-detected
            </span>
          </div>

          <div className="flex flex-col gap-1 mt-3">
            <SlotRow
              label="Cluster"
              fileName={clusterConfig.fileName}
              error={clusterConfig.error}
              onClear={clearClusterConfig}
            />
            <SlotRow
              label="Benchmark"
              fileName={benchmarkConfig.fileName}
              error={benchmarkConfig.error}
              onClear={clearBenchmarkConfig}
            />
          </div>

          {lastDetectionResults.length > 0 && (
            <div className="mt-2 text-xs text-[var(--color-muted)] border-t border-[var(--color-border)] pt-2 flex flex-col gap-1">
              <div className="text-[var(--color-text)]">Last detection:</div>
              {lastDetectionResults.map((r, i) => (
                <div key={i} className="flex items-center gap-2">
                  {r.ok ? (
                    <CheckCircle2 size={12} className="text-[var(--color-good)]" />
                  ) : (
                    <AlertTriangle size={12} className="text-[var(--color-bad)]" />
                  )}
                  <span className="font-mono truncate">{r.fileName}</span>
                  <span className="text-[var(--color-accent)]">→ {r.kind}</span>
                  {r.error && <span className="text-[var(--color-bad)]">({r.error})</span>}
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>

      {hasAnyConfig && (
        <section>
          <h2 className="text-base font-medium text-white mb-3">System</h2>
          <ConfigPreview cluster={clusterConfig.data} benchmark={benchmarkConfig.data} />
        </section>
      )}

      <div className="flex justify-end">
        <button
          onClick={() => navigate("/experiments")}
          disabled={!canGo}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--color-accent)] text-white font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Go to experiments
          <ArrowRight size={16} />
        </button>
      </div>

      <details className="text-sm text-[var(--color-muted)]">
        <summary className="cursor-pointer text-[var(--color-text)]">Expected layout</summary>
        <pre className="mt-2 bg-[var(--color-surface-2)] border border-[var(--color-border)] rounded-md p-3 overflow-x-auto text-xs">
{`<root>/
  20260507_182640_maxbps_buffered_comp_enc/
    itr_0/
      source__127.0.0.1_8210.log
      source__127.0.0.1_8211.log
      processing__127.0.0.1_8815.json
      processing__127.0.0.1_8816.json
      sink__127.0.0.1_8820.json
      sink__127.0.0.1_8821.json`}
        </pre>
      </details>
    </div>
  );
}

function Card({
  title,
  children,
  required,
}: {
  title: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-white">{title}</h3>
        {required && <span className="text-xs text-[var(--color-accent)]">required</span>}
      </div>
      {children}
    </div>
  );
}

function SlotRow({
  label,
  fileName,
  error,
  onClear,
}: {
  label: string;
  fileName: string | null;
  error: string | null;
  onClear: () => void;
}) {
  if (!fileName) {
    return (
      <div className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
        <span className="w-20 shrink-0">{label}:</span>
        <span>not loaded</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-20 shrink-0 text-[var(--color-muted)]">{label}:</span>
      {error ? (
        <AlertTriangle size={12} className="text-[var(--color-bad)]" />
      ) : (
        <CheckCircle2 size={12} className="text-[var(--color-good)]" />
      )}
      <span className="truncate font-mono text-[var(--color-text)]" title={error ?? fileName}>
        {fileName}
      </span>
      <button
        onClick={onClear}
        className="ml-auto text-[var(--color-muted)] hover:text-white"
        title="Remove"
      >
        <X size={12} />
      </button>
    </div>
  );
}
