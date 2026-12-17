import type { Codec } from "../types/domain";

/** one chart/filter bucket: codec plus whether dictionary encoding is on. */
export type OptKey = Codec | `${Codec}_enc`;

export const OPT_KEYS: readonly OptKey[] = [
  "raw",
  "raw_enc",
  "lz4",
  "lz4_enc",
  "zstd",
  "zstd_enc",
] as const;

/** filter chips; NONE means no compression (raw). */
export type OptChip = "NONE" | "LZ4" | "ZSTD" | "ENC";
export const OPT_CHIPS: readonly OptChip[] = ["NONE", "LZ4", "ZSTD", "ENC"] as const;

const CHIP_CODEC: Record<Exclude<OptChip, "ENC">, Codec> = { NONE: "raw", LZ4: "lz4", ZSTD: "zstd" };

export function optKey(compression: Codec, encoded: boolean): OptKey {
  return encoded ? `${compression}_enc` : compression;
}

/** display names for the filter chips. */
export const OPT_CHIP_LABEL: Record<OptChip, string> = {
  NONE: "None",
  LZ4: "LZ4",
  ZSTD: "Zstd",
  ENC: "Encoded",
};

const CODEC_LABEL: Record<Codec, string> = { raw: "None", lz4: "LZ4", zstd: "Zstd" };

/** "None", "Encoded", "LZ4", "LZ4 + Encoded", "Zstd", "Zstd + Encoded". */
export function optLabel(compression: Codec, encoded: boolean): string {
  if (compression === "raw") return encoded ? "Encoded" : "None";
  const codec = CODEC_LABEL[compression];
  return encoded ? `${codec} + Encoded` : codec;
}

export function optKeyLabel(key: OptKey): string {
  const encoded = key.endsWith("_enc");
  return optLabel(key.replace("_enc", "") as Codec, encoded);
}

/**
 * Codec chips (NONE/LZ4/ZSTD) are OR'd; ENC restricts to encoded runs. With codec
 * chips but no ENC, only unencoded runs match. No chips: everything matches.
 */
export function matchesOptChips(
  selected: ReadonlySet<OptChip>,
  compression: Codec,
  encoded: boolean
): boolean {
  if (selected.size === 0) return true;
  const codecs = OPT_CHIPS.filter((c): c is Exclude<OptChip, "ENC"> => c !== "ENC" && selected.has(c)).map(
    (c) => CHIP_CODEC[c]
  );
  if (codecs.length > 0 && !codecs.includes(compression)) return false;
  if (selected.has("ENC")) return encoded;
  return !encoded;
}
