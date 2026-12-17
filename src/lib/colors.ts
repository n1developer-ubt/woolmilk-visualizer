const PALETTE = [
  "#2082a7",
  "#2ebad5",
  "#f59e0b",
  "#34d399",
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

/**
 * Ten ready-made colour sets for comparing folders: folder N uses set N, one shade per
 * iteration (dark, mid, light). Set 1 is the BIFOLD blue.
 */
export const FOLDER_COLOR_SETS: readonly (readonly string[])[] = [
  ["#002f63", "#2082a7", "#2ebad5"],
  ["#b45309", "#f59e0b", "#fcd34d"],
  ["#047857", "#10b981", "#6ee7b7"],
  ["#6d28d9", "#8b5cf6", "#c4b5fd"],
  ["#b91c1c", "#ef4444", "#fca5a5"],
  ["#0f766e", "#14b8a6", "#5eead4"],
  ["#be185d", "#ec4899", "#f9a8d4"],
  ["#4d7c0f", "#84cc16", "#bef264"],
  ["#7c2d12", "#c2410c", "#fdba74"],
  ["#334155", "#64748b", "#cbd5e1"],
];

/** colour for iteration `itr` of the folder in colour set `slot` (both 0-based). */
export function folderColor(slot: number, itr: number): string {
  const set = FOLDER_COLOR_SETS[slot % FOLDER_COLOR_SETS.length];
  return set[Math.min(itr, set.length - 1)];
}
