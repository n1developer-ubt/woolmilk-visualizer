import { CheckCircle2, AlertTriangle } from "lucide-react";
import type { IterationRun } from "../types/domain";

interface Props {
  iteration: IterationRun;
}

export function BatchCountCards({ iteration }: Props) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
      {iteration.streams.map((s) => {
        const ok = s.batchCounts.match;
        return (
          <div
            key={`${s.sourceNodeId}-${s.threadId}`}
            className={`rounded-md p-3 border ${
              ok
                ? "border-[var(--color-good)]/40 bg-[var(--color-good)]/5"
                : "border-[var(--color-bad)]/50 bg-[var(--color-bad)]/5"
            }`}
          >
            <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
              <span>
                src {s.sourceNodeId} · t{s.threadId}
              </span>
              {ok ? (
                <CheckCircle2 size={14} className="text-[var(--color-good)]" />
              ) : (
                <AlertTriangle size={14} className="text-[var(--color-bad)]" />
              )}
            </div>
            <div className="mt-2 text-sm text-[var(--color-heading)] font-mono">
              src={s.batchCounts.source} · proc={s.batchCounts.processing} · sink=
              {s.batchCounts.sink}
            </div>
            {s.legacy && (
              <div className="mt-1 text-xs text-[var(--color-warn)]">
                legacy log: missing decoding/encoding/queue_wait
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
