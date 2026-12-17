import type { Codec, ExperimentNameParts } from "../types/domain";

const DIR_RE = /^(\d{8})_(\d{6})_(.+)$/;
const BATCH_TOKEN_RE = /^\d+(?:\.\d+)?k$/i;
const CODECS: readonly Codec[] = ["raw", "lz4", "zstd"];

type OptToken = "comp_enc" | "comp" | "enc" | "none";
const SINGLE_OPT_TOKENS: Record<string, OptToken> = {
  comp: "comp",
  enc: "enc",
  none: "none",
};

function parseTimestamp(date8: string, time6: string): Date {
  const y = Number(date8.slice(0, 4));
  const mo = Number(date8.slice(4, 6)) - 1;
  const d = Number(date8.slice(6, 8));
  const h = Number(time6.slice(0, 2));
  const mi = Number(time6.slice(2, 4));
  const s = Number(time6.slice(4, 6));
  return new Date(y, mo, d, h, mi, s);
}

/**
 * Experiment folder name:
 *   YYYYMMDD_HHMMSS_<bps>_<codec>[_<n>k][_(un)buffered]_<optmode>[_<query tag>]
 *
 * The opt mode (comp_enc | comp | enc | none) is the pivot: tokens before it are the
 * bps label, the codec (raw | lz4 | zstd), an optional batch and an optional buffering
 * flag; whatever follows is a free-form query tag — "gtH", "all", or anything else.
 * The codec names the compression; the opt mode only says whether encoding is on.
 */
export function parseExperimentName(dirName: string): ExperimentNameParts | null {
  const m = DIR_RE.exec(dirName);
  if (!m) return null;
  const [, date8, time6, rest] = m;
  const timestamp = parseTimestamp(date8, time6);

  const tokens = rest.split("_");

  // Locate the opt mode.
  let optStart = -1;
  let optLen = 0;
  let optMode: OptToken | undefined;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === "comp" && tokens[i + 1] === "enc") {
      optMode = "comp_enc";
      optStart = i;
      optLen = 2;
      break;
    }
    if (tokens[i] in SINGLE_OPT_TOKENS) {
      optMode = SINGLE_OPT_TOKENS[tokens[i]];
      optStart = i;
      optLen = 1;
      break;
    }
  }
  if (optStart < 0 || !optMode) return null;

  // Tokens before the opt mode: bps label, optional batch token, optional buffering flag.
  let pre = tokens.slice(0, optStart);

  let buffered: boolean | undefined;
  const bIdx = pre.findIndex((t) => t === "buffered" || t === "unbuffered");
  if (bIdx >= 0) {
    buffered = pre[bIdx] === "buffered";
    pre = pre.filter((_, i) => i !== bIdx);
  }

  let tuplesPerBatchLabel: string | undefined;
  if (pre.length >= 2 && BATCH_TOKEN_RE.test(pre[pre.length - 1])) {
    tuplesPerBatchLabel = pre[pre.length - 1];
    pre = pre.slice(0, -1);
  }
  const codecIdx = pre.findIndex((t) => (CODECS as readonly string[]).includes(t));
  if (codecIdx < 0) return null;
  const compression = pre[codecIdx] as Codec;
  pre = pre.filter((_, i) => i !== codecIdx);
  if (pre.length === 0) return null; // need at least a bps label

  // Everything after the opt mode is the free-form query tag (if any).
  const tail = tokens.slice(optStart + optLen);
  const querySuffix = tail.length > 0 ? tail.join("_") : undefined;

  return {
    timestamp,
    bpsLabel: pre.join("_"),
    buffered,
    compression,
    encoded: optMode === "enc" || optMode === "comp_enc",
    tuplesPerBatchLabel,
    querySuffix,
    experimentName: rest,
  };
}
