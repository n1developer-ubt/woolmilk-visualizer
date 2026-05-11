const PALETTE = [
  "#7c5cff",
  "#34d399",
  "#f59e0b",
  "#60a5fa",
  "#f472b6",
  "#22d3ee",
  "#fb7185",
  "#a3e635",
  "#facc15",
  "#c084fc",
  "#38bdf8",
  "#fbbf24",
  "#f87171",
  "#4ade80",
  "#818cf8",
];

export function batchColor(idx: number): string {
  return PALETTE[idx % PALETTE.length];
}

export function colorForBatchId(batchId: string | null | undefined, fallbackIdx: number): string {
  const key = batchId ?? `idx:${fallbackIdx}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h = (h ^ key.charCodeAt(i)) >>> 0;
    h = (h * 16777619) >>> 0;
  }
  const hue = h % 360;
  const sat = 62 + ((h >>> 8) % 25);
  const light = 55 + ((h >>> 16) % 10);
  return `hsl(${hue}, ${sat}%, ${light}%)`;
}

export const STAGE_COLORS: Record<string, string> = {
  receiving: "#60a5fa",
  decoding: "#22d3ee",
  querying: "#34d399",
  encoding: "#facc15",
  sending: "#f472b6",
  queue_wait: "#a78bfa",
  unaccounted: "#475569",
};
