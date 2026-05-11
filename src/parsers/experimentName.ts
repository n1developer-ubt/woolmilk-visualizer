import type { ExperimentNameParts, OptMode } from "../types/domain";

const DIR_RE = /^(\d{8})_(\d{6})_(.+)$/;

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

  const bpsTokens = tokens.slice(0, bufIdx);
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

  const codecTokens = tail.slice(consumed);
  let codec: string | undefined;
  let codecLevel: string | undefined;
  if (codecTokens.length >= 1) {
    codec = codecTokens[0];
  }
  if (codecTokens.length >= 2) {
    codecLevel = codecTokens.slice(1).join("_");
  }

  return {
    timestamp,
    bpsLabel: bpsTokens.join("_"),
    buffered,
    optMode,
    codec,
    codecLevel,
    experimentName: rest,
  };
}
