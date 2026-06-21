import { Plus, Trash2 } from "lucide-react";
import type { BenchmarkExperiment, OverriddenParams } from "../../types/configs";
import { deriveOptMode } from "../../types/configs";
import type { BuilderNode } from "../../lib/configBuilder";

interface Props {
  experiments: BenchmarkExperiment[];
  sources: BuilderNode[];
  onChange: (next: BenchmarkExperiment[]) => void;
}

const inputCls =
  "rounded bg-[var(--color-surface-2)] border border-[var(--color-border)] px-2 py-1 text-xs text-white focus:border-[var(--color-accent)] outline-none";

export function ExperimentsPanel({ experiments, sources, onChange }: Props) {
  const update = (i: number, patch: Partial<BenchmarkExperiment>) =>
    onChange(experiments.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  const add = () =>
    onChange([...experiments, { name: `experiment_${experiments.length}`, iterations: 1, included_nodes: [], overridden_params: [] }]);

  const remove = (i: number) => onChange(experiments.filter((_, j) => j !== i));

  // keep overridden_params length aligned with included_nodes
  const toggleSource = (i: number, srcIdx: number) => {
    const exp = experiments[i];
    const has = exp.included_nodes.includes(srcIdx);
    const included = has ? exp.included_nodes.filter((x) => x !== srcIdx) : [...exp.included_nodes, srcIdx].sort((a, b) => a - b);
    const params = included.map((idx) => {
      const pos = exp.included_nodes.indexOf(idx);
      return pos >= 0 ? exp.overridden_params?.[pos] ?? {} : {};
    });
    update(i, { included_nodes: included, overridden_params: params });
  };

  const setParam = (i: number, pos: number, patch: Partial<OverriddenParams>) => {
    const exp = experiments[i];
    const params = (exp.overridden_params ?? []).map((p, j) => (j === pos ? { ...p, ...patch } : p));
    update(i, { overridden_params: params });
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
          No experiments. Source indices below refer to source nodes in on-canvas order ({sources.length} source{sources.length !== 1 ? "s" : ""}).
        </p>
      )}

      {experiments.map((exp, i) => (
        <div key={i} className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <input value={exp.name} onChange={(e) => update(i, { name: e.target.value })} placeholder="name" className={inputCls + " flex-1"} />
            <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
              iters
              <input type="number" min={1} value={exp.iterations} onChange={(e) => update(i, { iterations: Number(e.target.value) })} className={inputCls + " w-16"} />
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
            const p = exp.overridden_params?.[pos] ?? {};
            return (
              <div key={pos} className="rounded border border-[var(--color-border)] bg-[var(--color-surface-2)] p-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-xs font-mono text-[var(--color-muted)]">override [{srcIdx}]</span>
                <ParamCheck label="comp" v={p.use_compression} onChange={(v) => setParam(i, pos, { use_compression: v })} />
                <ParamCheck label="enc" v={p.use_dictionary_encoding} onChange={(v) => setParam(i, pos, { use_dictionary_encoding: v })} />
                <ParamCheck label="buf" v={p.use_buffering} onChange={(v) => setParam(i, pos, { use_buffering: v })} />
                <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                  bps
                  <input value={p.batches_per_second ?? ""} placeholder="max" onChange={(e) => setParam(i, pos, { batches_per_second: e.target.value || undefined })} className={inputCls + " w-16"} />
                </label>
                <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                  batch
                  <input type="number" value={p.tuples_per_batch ?? ""} onChange={(e) => setParam(i, pos, { tuples_per_batch: e.target.value === "" ? undefined : Number(e.target.value) })} className={inputCls + " w-20"} />
                </label>
                <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                  overall
                  <input type="number" value={p.overall_tuples ?? ""} onChange={(e) => setParam(i, pos, { overall_tuples: e.target.value === "" ? undefined : Number(e.target.value) })} className={inputCls + " w-24"} />
                </label>
                <span className="text-xs text-[var(--color-accent)] ml-auto">{deriveOptMode(p)}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function ParamCheck({ label, v, onChange }: { label: string; v: boolean | undefined; onChange: (v: boolean) => void }) {
  return (
    <label className="text-xs text-[var(--color-text)] flex items-center gap-1 cursor-pointer">
      <input type="checkbox" checked={!!v} onChange={(e) => onChange(e.target.checked)} className="accent-[var(--color-accent)]" />
      {label}
    </label>
  );
}
