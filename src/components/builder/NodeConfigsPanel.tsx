import { Plus, Trash2, X } from "lucide-react";
import type { NodeConfigs, RuntimeConfig } from "../../types/configs";
import { COMPRESSION_OPTIONS, ENCODING_OPTIONS } from "../../types/configs";

interface Props {
  nodeConfigs: NodeConfigs;
  addresses: string[];
  onChange: (next: NodeConfigs) => void;
}

const inputCls =
  "rounded bg-[var(--color-surface-2)] border border-[var(--color-border)] px-2 py-1 text-xs text-white focus:border-[var(--color-accent)] outline-none";

export function NodeConfigsPanel({ nodeConfigs, addresses, onChange }: Props) {
  const names = Object.keys(nodeConfigs);

  const addConfig = () => {
    let name = "config";
    let n = 1;
    while (nodeConfigs[name]) name = `config${n++}`;
    onChange({ ...nodeConfigs, [name]: {} });
  };

  const removeConfig = (name: string) => {
    const next = { ...nodeConfigs };
    delete next[name];
    onChange(next);
  };

  const renameConfig = (oldName: string, newName: string) => {
    if (!newName || newName === oldName || nodeConfigs[newName]) return;
    const next: NodeConfigs = {};
    for (const [k, v] of Object.entries(nodeConfigs)) next[k === oldName ? newName : k] = v;
    onChange(next);
  };

  const setEntry = (name: string, addr: string, patch: Partial<RuntimeConfig>) => {
    const cfg = { ...nodeConfigs[name] };
    cfg[addr] = prune({ ...cfg[addr], ...patch });
    onChange({ ...nodeConfigs, [name]: cfg });
  };

  const addAddress = (name: string, addr: string) => {
    if (!addr || nodeConfigs[name][addr]) return;
    onChange({ ...nodeConfigs, [name]: { ...nodeConfigs[name], [addr]: {} } });
  };

  const removeAddress = (name: string, addr: string) => {
    const cfg = { ...nodeConfigs[name] };
    delete cfg[addr];
    onChange({ ...nodeConfigs, [name]: cfg });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-white">Node configs ({names.length})</h3>
        <button onClick={addConfig} className="text-[var(--color-accent)] hover:opacity-80 flex items-center gap-1 text-xs">
          <Plus size={13} /> add config
        </button>
      </div>

      {names.length === 0 && (
        <p className="text-xs text-[var(--color-muted)]">
          Named runtime-config sets. Each maps a node address to its compression / encoding / buffering / query for a benchmark run.
          Experiments reference one of these by name (<code>node_config</code>).
        </p>
      )}

      {names.map((name) => {
        const cfg = nodeConfigs[name];
        const used = Object.keys(cfg);
        const available = addresses.filter((a) => !used.includes(a));
        return (
          <div key={name} className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <input
                defaultValue={name}
                onBlur={(e) => renameConfig(name, e.target.value.trim())}
                className={inputCls + " flex-1 font-mono"}
                title="config name (blur to apply)"
              />
              <button onClick={() => removeConfig(name)} className="text-[var(--color-muted)] hover:text-[var(--color-bad)]">
                <Trash2 size={14} />
              </button>
            </div>

            {Object.entries(cfg).map(([addr, rc]) => (
              <div key={addr} className="rounded border border-[var(--color-border)] bg-[var(--color-surface-2)] p-2 flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-white flex-1 truncate" title={addr}>{addr}</span>
                  <button onClick={() => removeAddress(name, addr)} className="text-[var(--color-muted)] hover:text-[var(--color-bad)]">
                    <X size={13} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Sel label="comp" value={rc.compression ?? ""} options={COMPRESSION_OPTIONS} onChange={(v) => setEntry(name, addr, { compression: (v || undefined) as RuntimeConfig["compression"] })} />
                  <Sel label="enc" value={rc.encoding ?? ""} options={ENCODING_OPTIONS} onChange={(v) => setEntry(name, addr, { encoding: (v || undefined) as RuntimeConfig["encoding"] })} />
                  <label className="text-xs text-[var(--color-text)] flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={!!rc.use_buffering} onChange={(e) => setEntry(name, addr, { use_buffering: e.target.checked })} className="accent-[var(--color-accent)]" />
                    buf
                  </label>
                  <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
                    batch
                    <input type="number" value={rc.tuples_per_batch ?? ""} onChange={(e) => setEntry(name, addr, { tuples_per_batch: e.target.value === "" ? undefined : Number(e.target.value) })} className={inputCls + " w-20"} />
                  </label>
                </div>
                <input value={rc.query ?? ""} placeholder="query (optional)" onChange={(e) => setEntry(name, addr, { query: e.target.value || undefined })} className={inputCls + " font-mono"} />
              </div>
            ))}

            {available.length > 0 && (
              <select value="" onChange={(e) => addAddress(name, e.target.value)} className={inputCls}>
                <option value="">+ add address…</option>
                {available.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Sel({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (v: string) => void }) {
  return (
    <label className="text-xs text-[var(--color-muted)] flex items-center gap-1">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">none</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

function prune(rc: RuntimeConfig): RuntimeConfig {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rc)) {
    if (v === undefined || v === "" || v === false) continue;
    out[k] = v;
  }
  return out as RuntimeConfig;
}
