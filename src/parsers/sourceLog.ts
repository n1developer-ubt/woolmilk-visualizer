import type { RawSourceLog } from "../types/raw";
import type { SourceStreamEntry, TimePair } from "../types/domain";
import { nodeAddressFromFileName } from "./nodeAddress";

const WM_LOG_RE = /WM_LOG=\s*(\{.*\})/;

function parseFloatLike(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const f = parseFloat(v);
    return Number.isFinite(f) ? f : 0;
  }
  return 0;
}

export function parseSourceLog(text: string, fileName: string, filePath: string): SourceStreamEntry[] {
  const nodeAddress = nodeAddressFromFileName(fileName);
  const entries: SourceStreamEntry[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = WM_LOG_RE.exec(line);
    if (!m) continue;
    let raw: RawSourceLog;
    try {
      raw = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const sendTimes = (raw.send_times ?? []).map(
      (p): TimePair =>
        [
          p[0],
          p[1],
          (p[2] ?? null) as string | null,
          ((p as unknown[])[3] ?? null) as number | null,
          ((p as unknown[])[4] ?? null) as number | null,
        ] as const
    );
    entries.push({
      thread: raw.thread,
      experimentId: raw.experiment_id ?? null,
      iterationId: raw.iteration_id ?? null,
      sourceNodeId: raw.source_node_id ?? null,
      sendTimes,
      totalBytes: raw.total_bytes ?? 0,
      totalCompressedBytes: raw.total_compressed_bytes ?? undefined,
      compressionRatio: raw.compression_ratio ?? undefined,
      startTime: raw.start_time,
      endTime: raw.end_time,
      mbps: parseFloatLike(raw.mbps),
      gbps: parseFloatLike(raw.gbps),
      nodeAddress,
      filePath,
    });
  }
  return entries;
}
