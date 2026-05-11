import type { RawSinkLog } from "../types/raw";
import type { SinkStreamEntry, TimePair } from "../types/domain";
import { nodeAddressFromFileName } from "./nodeAddress";

function parseFloatLike(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const f = parseFloat(v);
    return Number.isFinite(f) ? f : 0;
  }
  return 0;
}

export function parseSinkJson(text: string, fileName: string, filePath: string): SinkStreamEntry[] {
  const nodeAddress = nodeAddressFromFileName(fileName);
  let raw: RawSinkLog[];
  try {
    raw = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];

  return raw.map((r): SinkStreamEntry => {
    const receiveTimes = (r.receive_times ?? []).map(
      (p): TimePair =>
        [
          p[0],
          p[1],
          (p[2] ?? null) as string | null,
          ((p as unknown[])[3] ?? null) as number | null,
        ] as const
    );
    const workTimes = (r.work_times ?? []).map(
      (p): TimePair =>
        [
          p[0],
          p[1],
          (p[2] ?? null) as string | null,
          ((p as unknown[])[3] ?? null) as number | null,
        ] as const
    );
    return {
      experimentId: r.experiment_id ?? null,
      iterationId: r.iteration_id ?? null,
      sourceNodeId: r.source_node_id ?? null,
      threadId: r.thread_id ?? null,
      receivedBytes: r.received_bytes ?? 0,
      startTime: r.start_time,
      endTime: r.end_time,
      duration: r.duration ?? 0,
      mbps: parseFloatLike(r.MBps),
      gbps: parseFloatLike(r.Gbps),
      receiveTimes,
      workTimes,
      nodeAddress,
      filePath,
    };
  });
}
