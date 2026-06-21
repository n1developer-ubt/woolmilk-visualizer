import type { RawProcessingLog } from "../types/raw";
import type { ProcessingStreamEntry, TimePair } from "../types/domain";
import { nodeAddressFromFileName } from "./nodeAddress";

function parseFloatLike(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const f = parseFloat(v);
    return Number.isFinite(f) ? f : 0;
  }
  return 0;
}

export function parseProcessingJson(text: string, fileName: string, filePath: string): ProcessingStreamEntry[] {
  const nodeAddress = nodeAddressFromFileName(fileName);
  let raw: RawProcessingLog[];
  try {
    raw = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];

  return raw.map((r): ProcessingStreamEntry => {
    const forwardTimes = (r.forward_times ?? []).map(
      (p): TimePair =>
        [
          p[0],
          p[1],
          (p[2] ?? null) as string | null,
          ((p as unknown[])[3] ?? null) as number | null,
          ((p as unknown[])[4] ?? null) as number | null,
        ] as const
    );
    const totalTime = r.total_time ?? r.duration ?? 0;
    const startTime = r.start_time;
    const endTime = r.end_time ?? (startTime + totalTime);
    const outputBytes = r.output_bytes ?? r.received_bytes ?? 0;
    return {
      experimentId: r.experiment_id ?? null,
      iterationId: r.iteration_id ?? null,
      sourceNodeId: r.source_node_id ?? null,
      threadId: r.thread_id ?? null,
      inputBytes: r.input_bytes ?? 0,
      outputBytes,
      outputCompressedBytes: r.output_compressed_bytes ?? undefined,
      outputCompressionRatio: r.output_compression_ratio ?? undefined,
      inputRows: r.input_rows,
      outputRows: r.output_rows,
      filteredRatio: r.filtered_ratio ?? 0,
      filteredRatioRows: r.filtered_ratio_rows,
      startTime,
      endTime,
      totalTime,
      mbps: parseFloatLike(r.MBps),
      gbps: parseFloatLike(r.Gbps),
      receiving: r.receiving ?? 0,
      decoding: r.decoding,
      querying: r.querying ?? 0,
      encoding: r.encoding,
      sending: r.sending ?? 0,
      queueWait: r.queue_wait,
      forwardTimes,
      nodeAddress,
      filePath,
    };
  });
}
