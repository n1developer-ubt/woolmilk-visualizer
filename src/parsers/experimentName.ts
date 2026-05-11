import type { ExperimentNameParts, OptMode } from "../types/domain";

const DIR_RE = /^(\d{8})_(\d{6})_(.+)$/;
const BATCH_TOKEN_RE = /^\d+k$/i;
const KNOWN_QUERY_SUFFIXES = new Set(["gtH", "ltH", "gtm"]);

const SINGLE_OPT_TOKENS: Record<string, OptMode> = {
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

export function parseExperimentName(dirName: string): ExperimentNameParts | null {
  const m = DIR_RE.exec(dirName);
  if (!m) return null;
  const [, date8, time6, rest] = m;
  const timestamp = parseTimestamp(date8, time6);

  const tokens = rest.split("_");

  let bufIdx = -1;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === "buffered" || tokens[i] === "unbuffered") {
      bufIdx = i;
      break;
    }
  }
  if (bufIdx <= 0) return null;

  let bpsTokens = tokens.slice(0, bufIdx);
  let tuplesPerBatchLabel: string | undefined;
  if (bpsTokens.length >= 2 && BATCH_TOKEN_RE.test(bpsTokens[bpsTokens.length - 1])) {
    tuplesPerBatchLabel = bpsTokens[bpsTokens.length - 1];
    bpsTokens = bpsTokens.slice(0, -1);
  }

  const buffered = tokens[bufIdx] === "buffered";
  const tail = tokens.slice(bufIdx + 1);
  if (tail.length === 0) return null;

  let optMode: OptMode;
  let consumed: number;
  if (tail[0] === "comp" && tail[1] === "enc") {
    optMode = "comp_enc";
    consumed = 2;
  } else if (tail[0] in SINGLE_OPT_TOKENS) {
    optMode = SINGLE_OPT_TOKENS[tail[0]];
    consumed = 1;
  } else {
    return null;
  }

  const suffixTokens = tail.slice(consumed);
  let codec: string | undefined;
  let codecLevel: string | undefined;
  let querySuffix: string | undefined;

  if (suffixTokens.length === 1 && KNOWN_QUERY_SUFFIXES.has(suffixTokens[0])) {
    querySuffix = suffixTokens[0];
  } else if (suffixTokens.length >= 1) {
    if (KNOWN_QUERY_SUFFIXES.has(suffixTokens[suffixTokens.length - 1])) {
      querySuffix = suffixTokens[suffixTokens.length - 1];
      const codecPart = suffixTokens.slice(0, -1);
      if (codecPart.length >= 1) codec = codecPart[0];
      if (codecPart.length >= 2) codecLevel = codecPart.slice(1).join("_");
    } else {
      codec = suffixTokens[0];
      if (suffixTokens.length >= 2) codecLevel = suffixTokens.slice(1).join("_");
    }
  }

  return {
    timestamp,
    bpsLabel: bpsTokens.join("_"),
    buffered,
    optMode,
    codec,
    codecLevel,
    tuplesPerBatchLabel,
    querySuffix,
    experimentName: rest,
  };
}
