export type Role = "source" | "processing" | "sink";
export type OptMode = "comp_enc" | "comp" | "enc" | "none";
export type TimePair = readonly [
  start: number,
  end: number,
  batchId?: string | null,
  batchBytes?: number | null,
  compressedBytes?: number | null
];

export interface ExperimentNameParts {
  timestamp: Date;
  bpsLabel: string;
  buffered: boolean;
  optMode: OptMode;
  codec?: string;
  codecLevel?: string;
  tuplesPerBatchLabel?: string;
  querySuffix?: string;
  experimentName: string;
}

export interface ExperimentMeta extends ExperimentNameParts {
  dirName: string;
  iterations: IterationRun[];
}

export interface IterationRun {
  iterationLabel: string;
  streams: StreamRun[];
  sourcesByAddress: Record<string, SourceStreamEntry[]>;
  processingByAddress: Record<string, ProcessingStreamEntry[]>;
  sinksByAddress: Record<string, SinkStreamEntry[]>;
  iterationStartEpoch: number;
  iterationEndEpoch: number;
}

export interface BatchCounts {
  source: number;
  processing: number;
  sink: number;
  match: boolean;
}

export interface StreamRun {
  sourceNodeId: number | null;
  threadId: number | null;
  source?: SourceStreamEntry;
  processing?: ProcessingStreamEntry;
  sink?: SinkStreamEntry;
  batchCounts: BatchCounts;
  legacy: boolean;
}

export interface SourceStreamEntry {
  thread: number;
  experimentId: number | null;
  iterationId: number | null;
  sourceNodeId: number | null;
  sendTimes: TimePair[];
  totalBytes: number;
  totalCompressedBytes?: number;
  compressionRatio?: number;
  startTime: number;
  endTime: number;
  mbps: number;
  gbps: number;
  nodeAddress: string;
  filePath: string;
}

export interface ProcessingStreamEntry {
  experimentId: number | null;
  iterationId: number | null;
  sourceNodeId: number | null;
  threadId: number | null;
  inputBytes: number;
  outputBytes: number;
  outputCompressedBytes?: number;
  outputCompressionRatio?: number;
  inputRows?: number;
  outputRows?: number;
  filteredRatio: number;
  filteredRatioRows?: number;
  startTime: number;
  endTime: number;
  totalTime: number;
  mbps: number;
  gbps: number;
  receiving: number;
  decoding?: number;
  querying: number;
  encoding?: number;
  sending: number;
  queueWait?: number;
  forwardTimes: TimePair[];
  nodeAddress: string;
  filePath: string;
}

export interface SinkStreamEntry {
  experimentId: number | null;
  iterationId: number | null;
  sourceNodeId: number | null;
  threadId: number | null;
  receivedBytes: number;
  startTime: number;
  endTime: number;
  duration: number;
  mbps: number;
  gbps: number;
  receiveTimes: TimePair[];
  workTimes: TimePair[];
  nodeAddress: string;
  filePath: string;
}
