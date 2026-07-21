import { Plus, Trash2 } from "lucide-react";
import type { BenchmarkExperiment, SourceNodeConfig } from "../../types/configs";
import type { BuilderNode } from "../../lib/configBuilder";

interface Props {
  experiments: BenchmarkExperiment[];
  sources: BuilderNode[];
  nodeConfigNames: string[];
  onChange: (next: BenchmarkExperiment[]) => void;
}

const inputCls =
  "rounded bg-[var(--color-surface-2)] border border-[var(--color-border)] px-2 py-1 text-xs text-white focus:border-[var(--color-accent)] outline-none";

export function ExperimentsPanel({ experiments, sources, nodeConfigNames, onChange }: Props) {
  const update = (i: number, patch: Partial<BenchmarkExperiment>) =>
    onChange(experiments.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  const add = () =>
    onChange([...experiments, { name: `experiment_${experiments.length}`, iterations: 1, included_nodes: [], source_overrides: [] }]);

  const remove = (i: number) => onChange(experiments.filter((_, j) => j !== i));

  // keep source_overrides aligned with included_nodes (positional)
  const toggleSource = (i: number, srcIdx: number) => {
    const exp = experiments[i];
    const has = exp.included_nodes.includes(srcIdx);
    const included = has ? exp.included_nodes.filter((x) => x !== srcIdx) : [...exp.included_nodes, srcIdx].sort((a, b) => a - b);
    const overrides = included.map((idx) => {
      const pos = exp.included_nodes.indexOf(idx);
      return pos >= 0 ? exp.source_overrides?.[pos] ?? {} : {};
    });
    update(i, { included_nodes: included, source_overrides: overrides });
  };

  const setOverride = (i: number, pos: number, patch: Partial<SourceNodeConfig>) => {
    const exp = experiments[i];
    const overrides = (exp.source_overrides ?? []).map((p, j) => (j === pos ? prune({ ...p, ...patch }) : p));
    update(i, { source_overrides: overrides });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-white">Benchmark experiments ({experiments.length})</h3>
        <button onClick={add} className="text-[var(--color-accent)] hover:opacity-80 flex items-center gap-1 text-xs">
          <Plus size={13} /> add experiment
        </button>
      </div>

      {experiments.length === 0 && (
        <p className="text-xs text-[var(--color-muted)]">
          No experiments. Source indices refer to source nodes in on-canvas order ({sources.length} source{sources.length !== 1 ? "s" : ""}).
          Per-node runtime settings (compression/encoding/buffering/query) come from a named config in the <b>Node configs</b> tab.
        </p>
      )}

      {experiments.map((exp, i) => (
        <div key={i} className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <input value={exp.name ?? ""} onChange={(e) => update(i, { name: e.target.value })} placeholder="name" className={inputCls + " flex-1"} />
            <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
              iters
              <input type="number" min={1} value={exp.iterations} onChange={(e) => update(i, { iterations: Number(e.target.value) })} className={inputCls + " w-16"} />
            </label>
            <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
              node_config
              <select value={exp.node_config ?? ""} onChange={(e) => update(i, { node_config: e.target.value || undefined })} className={inputCls + " w-32"}>
                <option value="">(none)</option>
                {nodeConfigNames.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
            <button onClick={() => remove(i)} className="text-[var(--color-muted)] hover:text-[var(--color-bad)]">
              <Trash2 size={14} />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {sources.map((s, idx) => {
              const on = exp.included_nodes.includes(idx);
              return (
                <button
                  key={s.id}
                  onClick={() => toggleSource(i, idx)}
                  className={`px-2 py-0.5 rounded text-xs font-mono border ${
                    on ? "border-[var(--color-accent)] text-white bg-[var(--color-accent-soft)]" : "border-[var(--color-border)] text-[var(--color-muted)]"
                  }`}
                  title={(s.data as { serverAddress: string }).serverAddress}
                >
                  [{idx}] {(s.data as { serverAddress: string }).serverAddress || "?"}
                </button>
              );
            })}
            {sources.length === 0 && <span className="text-xs text-[var(--color-muted)]">add source nodes first</span>}
          </div>

          {exp.included_nodes.map((srcIdx, pos) => {
            const o = exp.source_overrides?.[pos] ?? {};
            return (
              <div key={pos} className="rounded border border-[var(--color-border)] bg-[var(--color-surface-2)] p-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-xs font-mono text-[var(--color-muted)]">override src [{srcIdx}]</span>
                <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                  bps
                  <input value={o.batches_per_second ?? ""} placeholder="max" onChange={(e) => setOverride(i, pos, { batches_per_second: e.target.value || undefined })} className={inputCls + " w-16"} />
                </label>
                <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                  overall
                  <input type="number" value={o.overall_tuples ?? ""} onChange={(e) => setOverride(i, pos, { overall_tuples: e.target.value === "" ? undefined : Number(e.target.value) })} className={inputCls + " w-24"} />
                </label>
                <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                  batch
                  <input type="number" value={o.tuples_per_batch ?? ""} onChange={(e) => setOverride(i, pos, { tuples_per_batch: e.target.value === "" ? undefined : Number(e.target.value) })} className={inputCls + " w-20"} />
                </label>
                <label className="text-xs text-[var(--color-muted)] flex items-center gap-1 flex-1 min-w-[12rem]">
                  threads (processing_nodes, comma-sep)
                  <input
                    value={(o.processing_nodes ?? []).join(",")}
                    placeholder="addr,addr"
                    onChange={(e) => setOverride(i, pos, { processing_nodes: e.target.value ? e.target.value.split(",").map((x) => x.trim()).filter(Boolean) : undefined })}
                    className={inputCls + " flex-1 font-mono"}
                  />
                </label>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** drop undefined / empty-string keys from a partial override so it stays minimal. */
function prune(obj: Partial<SourceNodeConfig>): Partial<SourceNodeConfig> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === "") continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  return out as Partial<SourceNodeConfig>;
}
