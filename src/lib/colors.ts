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
 * Twenty ready-made colour sets for comparing experiments: saved folder N uses set N, one shade
 * per iteration (dark, mid, light). Set 1 is the BIFOLD blue. Folders past 20 get generated sets.
 */
export const FOLDER_COLOR_SETS: readonly (readonly string[])[] = [
  ["#002f63", "#2082a7", "#2ebad5"], // blue
  ["#b45309", "#f59e0b", "#fcd34d"], // amber
  ["#047857", "#10b981", "#6ee7b7"], // green
  ["#6d28d9", "#8b5cf6", "#c4b5fd"], // violet
  ["#b91c1c", "#ef4444", "#fca5a5"], // red
  ["#0f766e", "#14b8a6", "#5eead4"], // teal
  ["#be185d", "#ec4899", "#f9a8d4"], // pink
  ["#4d7c0f", "#84cc16", "#bef264"], // lime
  ["#7c2d12", "#c2410c", "#fdba74"], // rust
  ["#334155", "#64748b", "#cbd5e1"], // slate
  ["#3730a3", "#6366f1", "#a5b4fc"], // indigo
  ["#a16207", "#eab308", "#fde047"], // yellow
  ["#9f1239", "#f43f5e", "#fda4af"], // rose
  ["#155e75", "#06b6d4", "#67e8f9"], // cyan
  ["#86198f", "#d946ef", "#f0abfc"], // fuchsia
  ["#166534", "#22c55e", "#86efac"], // emerald green
  ["#5b3a1a", "#8b5a2b", "#c8a27a"], // brown
  ["#1e3a8a", "#3b82f6", "#93c5fd"], // royal blue
  ["#9a3412", "#f97316", "#fed7aa"], // orange
  ["#3f3f46", "#71717a", "#d4d4d8"], // zinc
];

/** colours of the folder in slot `slot` (0-based); past the ready-made sets, hues are spread by the golden angle. */
export function folderColorSet(slot: number): readonly string[] {
  if (slot < FOLDER_COLOR_SETS.length) return FOLDER_COLOR_SETS[slot];
  const hue = Math.round((slot * 137.508) % 360);
  return [`hsl(${hue}, 70%, 30%)`, `hsl(${hue}, 65%, 48%)`, `hsl(${hue}, 75%, 72%)`];
}

/** colour for iteration `itr` of the folder in slot `slot` (both 0-based). */
export function folderColor(slot: number, itr: number): string {
  const set = folderColorSet(slot);
  return set[Math.min(itr, set.length - 1)];
}
