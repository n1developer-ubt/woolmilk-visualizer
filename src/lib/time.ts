export function formatSeconds(s: number, digits = 3): string {
  if (!Number.isFinite(s)) return "—";
  if (Math.abs(s) < 1e-3) return `${(s * 1e6).toFixed(0)}µs`;
  if (Math.abs(s) < 1) return `${(s * 1000).toFixed(digits)}ms`;
  return `${s.toFixed(digits)}s`;
}

export function formatMillis(s: number, digits = 2): string {
  if (!Number.isFinite(s)) return "—";
  return `${(s * 1000).toFixed(digits)}ms`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let n = bytes;
  let i = 0;
  while (n >= 1000 && i < units.length - 1) {
    n /= 1000;
    i += 1;
  }
  return `${n.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

export function formatMBps(mbps: number): string {
  if (!Number.isFinite(mbps)) return "—";
  return `${mbps.toFixed(2)} MB/s`;
}

export function relativeSeconds(epoch: number, baseEpoch: number): number {
  return epoch - baseEpoch;
}

export function formatTimestamp(d: Date): string {
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
