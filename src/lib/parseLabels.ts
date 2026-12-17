export function parseBpsNumeric(label: string | undefined | null): number {
  if (!label) return Number.POSITIVE_INFINITY;
  const m = /^(\d+(?:\.\d+)?)/.exec(label);
  if (!m) return Number.POSITIVE_INFINITY;
  const value = parseFloat(m[1]);
  if (!Number.isFinite(value)) return Number.POSITIVE_INFINITY;
  if (/mbps/i.test(label) || /m$/i.test(label)) return value * 1_000_000;
  if (/kbps/i.test(label) || /k$/i.test(label)) return value * 1_000;
  return value;
}

export function parseBatchNumeric(label: string | undefined | null): number {
  if (!label) return Number.POSITIVE_INFINITY;
  const m = /^(\d+(?:\.\d+)?)\s*([kKmM]?)$/.exec(label.trim());
  if (!m) return Number.POSITIVE_INFINITY;
  const value = parseFloat(m[1]);
  if (!Number.isFinite(value)) return Number.POSITIVE_INFINITY;
  const suffix = m[2].toLowerCase();
  if (suffix === "k") return value * 1_000;
  if (suffix === "m") return value * 1_000_000;
  return value;
}

export function bpsBatchTickLabel(
  bpsLabel: string,
  batchLabel: string | undefined
): string {
  return batchLabel ? `${bpsLabel}/${batchLabel}` : bpsLabel;
}

export function formatQueryLabel(suffix: string | undefined | null): string {
  if (!suffix) return "—";
  if (suffix === "all") return "All";
  const gt = /^gt(.+)$/.exec(suffix);
  if (gt) return `> ${gt[1]}`;
  const lt = /^lt(.+)$/.exec(suffix);
  if (lt) return `< ${lt[1]}`;
  return suffix;
}
