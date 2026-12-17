import type {
  ExperimentMeta,
  IterationRun,
  ProcessingStreamEntry,
  SinkStreamEntry,
  SourceStreamEntry,
  StreamRun,
  BatchCounts,
} from "../types/domain";
import { parseExperimentName } from "./experimentName";
import { parseSourceLog } from "./sourceLog";
import { parseProcessingJson } from "./processingJson";
import { parseSinkJson } from "./sinkJson";

export interface LoadProgress {
  phase: "reading" | "parsing" | "done";
  filesScanned: number;
  filesParsed: number;
  iterationsFound: number;
  experimentsFound: number;
  /** set when the runs are read from a subfolder of the chosen folder, e.g. "results". */
  subfolder?: string;
}

type ProgressCb = (p: LoadProgress) => void;

interface RawFile {
  experimentDir: string;
  iterationDir: string;
  fileName: string;
  filePath: string;
  text: string;
}

function isItrName(name: string): boolean {
  return /^itr_\d+$/i.test(name);
}

function isExperimentDirName(name: string): boolean {
  return /^\d{8}_\d{6}_/.test(name);
}

async function readEntries(
  dirHandle: FileSystemDirectoryHandle
): Promise<Array<{ name: string; handle: FileSystemHandle }>> {
  const out: Array<{ name: string; handle: FileSystemHandle }> = [];
  const iter = (dirHandle as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries();
  for await (const [name, handle] of iter) {
    out.push({ name, handle });
  }
  return out;
}

async function readFileText(handle: FileSystemFileHandle): Promise<string> {
  const file = await handle.getFile();
  return file.text();
}

async function collectIterationFiles(
  experimentDir: string,
  iterationDir: string,
  itrHandle: FileSystemDirectoryHandle,
  out: RawFile[],
  onProgress: ProgressCb,
  progress: LoadProgress
): Promise<void> {
  for (const { name, handle } of await readEntries(itrHandle)) {
    if (handle.kind !== "file") continue;
    if (!/^(source__|processing__|sink__)/.test(name)) continue;
    if (!/\.(log|json)$/i.test(name)) continue;
    const text = await readFileText(handle as FileSystemFileHandle);
    out.push({
      experimentDir,
      iterationDir,
      fileName: name,
      filePath: `${experimentDir}/${iterationDir}/${name}`,
      text,
    });
    progress.filesScanned += 1;
    onProgress(progress);
  }
}

async function collectExperimentDir(
  experimentDir: string,
  expHandle: FileSystemDirectoryHandle,
  out: RawFile[],
  onProgress: ProgressCb,
  progress: LoadProgress
): Promise<void> {
  for (const { name, handle } of await readEntries(expHandle)) {
    if (handle.kind !== "directory") continue;
    if (!isItrName(name)) continue;
    progress.iterationsFound += 1;
    onProgress(progress);
    await collectIterationFiles(
      experimentDir,
      name,
      handle as FileSystemDirectoryHandle,
      out,
      onProgress,
      progress
    );
  }
}

async function collectFromRoot(
  rootHandle: FileSystemDirectoryHandle,
  onProgress: ProgressCb,
  progress: LoadProgress
): Promise<RawFile[]> {
  const out: RawFile[] = [];
  const topEntries = await readEntries(rootHandle);

  const directExperimentDirs = topEntries.filter(
    (e) => e.handle.kind === "directory" && isExperimentDirName(e.name)
  );

  if (directExperimentDirs.length > 0) {
    for (const e of directExperimentDirs) {
      progress.experimentsFound += 1;
      onProgress(progress);
      await collectExperimentDir(
        e.name,
        e.handle as FileSystemDirectoryHandle,
        out,
        onProgress,
        progress
      );
    }
    return out;
  }

  const directItrDirs = topEntries.filter(
    (e) => e.handle.kind === "directory" && isItrName(e.name)
  );
  if (directItrDirs.length > 0) {
    const expDir = rootHandle.name;
    progress.experimentsFound += 1;
    onProgress(progress);
    for (const e of directItrDirs) {
      progress.iterationsFound += 1;
      onProgress(progress);
      await collectIterationFiles(
        expDir,
        e.name,
        e.handle as FileSystemDirectoryHandle,
        out,
        onProgress,
        progress
      );
    }
    return out;
  }

  for (const e of topEntries) {
    if (e.handle.kind !== "directory") continue;
    const subEntries = await readEntries(e.handle as FileSystemDirectoryHandle);
    if (subEntries.some((s) => s.handle.kind === "directory" && isItrName(s.name))) {
      progress.experimentsFound += 1;
      onProgress(progress);
      await collectExperimentDir(
        e.name,
        e.handle as FileSystemDirectoryHandle,
        out,
        onProgress,
        progress
      );
    }
  }
  return out;
}

function streamKey(sourceNodeId: number | null, threadId: number | null): string {
  return `${sourceNodeId}::${threadId}`;
}

function buildIteration(
  iterationLabel: string,
  sources: SourceStreamEntry[],
  processings: ProcessingStreamEntry[],
  sinks: SinkStreamEntry[]
): IterationRun {
  const streamMap = new Map<string, StreamRun>();

  const ensure = (sourceNodeId: number | null, threadId: number | null) => {
    const k = streamKey(sourceNodeId, threadId);
    let s = streamMap.get(k);
    if (!s) {
      s = {
        sourceNodeId,
        threadId,
        batchCounts: { source: 0, processing: 0, sink: 0, match: false },
        legacy: false,
      };
      streamMap.set(k, s);
    }
    return s;
  };

  for (const e of sources) {
    const s = ensure(e.sourceNodeId, e.thread);
    s.source = e;
    s.batchCounts.source = e.sendTimes.length;
  }
  for (const e of processings) {
    const s = ensure(e.sourceNodeId, e.threadId);
    s.processing = e;
    s.batchCounts.processing = e.forwardTimes.length;
    if (e.decoding === undefined && e.encoding === undefined && e.queueWait === undefined) {
      s.legacy = true;
    }
  }
  for (const e of sinks) {
    const s = ensure(e.sourceNodeId, e.threadId);
    s.sink = e;
    s.batchCounts.sink = e.receiveTimes.length;
  }

  for (const s of streamMap.values()) {
    const c = s.batchCounts;
    c.match = c.source === c.processing && c.processing === c.sink && c.source > 0;
  }

  const sourcesByAddress: Record<string, SourceStreamEntry[]> = {};
  for (const e of sources) (sourcesByAddress[e.nodeAddress] ??= []).push(e);
  const processingByAddress: Record<string, ProcessingStreamEntry[]> = {};
  for (const e of processings) (processingByAddress[e.nodeAddress] ??= []).push(e);
  const sinksByAddress: Record<string, SinkStreamEntry[]> = {};
  for (const e of sinks) (sinksByAddress[e.nodeAddress] ??= []).push(e);

  const allStarts: number[] = [];
  const allEnds: number[] = [];
  for (const s of streamMap.values()) {
    if (s.source) {
      allStarts.push(s.source.startTime);
      allEnds.push(s.source.endTime);
    }
    if (s.processing) {
      allStarts.push(s.processing.startTime);
      allEnds.push(s.processing.endTime);
    }
    if (s.sink) {
      allStarts.push(s.sink.startTime);
      allEnds.push(s.sink.endTime);
    }
  }
  const iterationStartEpoch = allStarts.length > 0 ? Math.min(...allStarts) : 0;
  const iterationEndEpoch = allEnds.length > 0 ? Math.max(...allEnds) : 0;

  const streams = Array.from(streamMap.values()).sort((a, b) => {
    const sa = a.sourceNodeId ?? -1;
    const sb = b.sourceNodeId ?? -1;
    if (sa !== sb) return sa - sb;
    return (a.threadId ?? -1) - (b.threadId ?? -1);
  });

  return {
    iterationLabel,
    streams,
    sourcesByAddress,
    processingByAddress,
    sinksByAddress,
    iterationStartEpoch,
    iterationEndEpoch,
  };
}

/** subfolder checked when the chosen folder itself holds no runs, e.g. an experiment folder. */
const RESULTS_DIR = "results";

export async function loadFromDirectory(
  rootHandle: FileSystemDirectoryHandle,
  onProgress: ProgressCb = () => {}
): Promise<ExperimentMeta[]> {
  const experiments = await loadExperiments(rootHandle, onProgress);
  if (experiments.length > 0) return experiments;
  const results = (await readEntries(rootHandle)).find(
    (e) => e.name === RESULTS_DIR && e.handle.kind === "directory"
  );
  if (!results) return experiments;
  return loadExperiments(results.handle as FileSystemDirectoryHandle, onProgress, RESULTS_DIR);
}

async function loadExperiments(
  rootHandle: FileSystemDirectoryHandle,
  onProgress: ProgressCb,
  subfolder?: string
): Promise<ExperimentMeta[]> {
  const progress: LoadProgress = {
    phase: "reading",
    filesScanned: 0,
    filesParsed: 0,
    iterationsFound: 0,
    experimentsFound: 0,
    subfolder,
  };
  onProgress(progress);

  const rawFiles = await collectFromRoot(rootHandle, onProgress, progress);

  progress.phase = "parsing";
  onProgress(progress);

  const grouped = new Map<string, Map<string, RawFile[]>>();
  for (const f of rawFiles) {
    const exp = grouped.get(f.experimentDir) ?? new Map<string, RawFile[]>();
    if (!grouped.has(f.experimentDir)) grouped.set(f.experimentDir, exp);
    const itrFiles = exp.get(f.iterationDir) ?? [];
    if (!exp.has(f.iterationDir)) exp.set(f.iterationDir, itrFiles);
    itrFiles.push(f);
  }

  const experiments: ExperimentMeta[] = [];
  for (const [experimentDir, iterationsMap] of grouped) {
    const parts = parseExperimentName(experimentDir);
    if (!parts) continue;

    const iterations: IterationRun[] = [];
    const sortedItr = Array.from(iterationsMap.entries()).sort(([a], [b]) =>
      a.localeCompare(b, undefined, { numeric: true })
    );
    for (const [iterationDir, files] of sortedItr) {
      const sources: SourceStreamEntry[] = [];
      const processings: ProcessingStreamEntry[] = [];
      const sinks: SinkStreamEntry[] = [];
      for (const f of files) {
        if (f.fileName.startsWith("source__")) {
          sources.push(...parseSourceLog(f.text, f.fileName, f.filePath));
        } else if (f.fileName.startsWith("processing__")) {
          processings.push(...parseProcessingJson(f.text, f.fileName, f.filePath));
        } else if (f.fileName.startsWith("sink__")) {
          sinks.push(...parseSinkJson(f.text, f.fileName, f.filePath));
        }
        progress.filesParsed += 1;
        onProgress(progress);
      }
      iterations.push(buildIteration(iterationDir, sources, processings, sinks));
    }
    experiments.push({ dirName: experimentDir, iterations, ...parts });
  }

  experiments.sort(
    (a, b) => a.timestamp.getTime() - b.timestamp.getTime() || a.dirName.localeCompare(b.dirName)
  );

  progress.phase = "done";
  onProgress(progress);

  return experiments;
}

export interface BatchCountsAggregated extends BatchCounts {
  /** placeholder so eslint doesn't warn on unused export */
  readonly __brand?: never;
}
