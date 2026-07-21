import { Trash2, Plus, X } from "lucide-react";
import {
  SCHEMA_TYPE_OPTIONS,
  STREAM_OPTIONS,
  type BuilderNode,
  type ProcessingNodeData,
  type SinkNodeData,
  type SourceNodeData,
} from "../../lib/configBuilder";
import { COMPRESSION_OPTIONS, ENCODING_OPTIONS } from "../../types/configs";

interface Props {
  node: BuilderNode | null;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onDelete: (id: string) => void;
}

export function NodeInspector({ node, onChange, onDelete }: Props) {
  if (!node) {
    return (
      <div className="p-4 text-xs text-[var(--color-muted)]">
        Select a node to edit its properties, or use the toolbar to add one.
      </div>
    );
  }
  const set = (patch: Record<string, unknown>) => onChange(node.id, patch);

  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-[var(--color-muted)]">{node.type} node</span>
        <button
          onClick={() => onDelete(node.id)}
          className="text-[var(--color-muted)] hover:text-[var(--color-bad)] flex items-center gap-1 text-xs"
        >
          <Trash2 size={13} /> delete
        </button>
      </div>

      <Text label="server_address" value={common(node).serverAddress} placeholder="127.0.0.1:8815" onChange={(v) => set({ serverAddress: v })} mono />

      {node.type === "source" && <SourceFields d={node.data as SourceNodeData} set={set} />}
      {node.type === "processing" && <ProcessingFields d={node.data as ProcessingNodeData} set={set} />}
      {node.type === "sink" && <SinkFields d={node.data as SinkNodeData} set={set} />}
    </div>
  );
}

function common(node: BuilderNode) {
  return node.data as { serverAddress: string };
}

function SourceFields({ d, set }: { d: SourceNodeData; set: (p: Record<string, unknown>) => void }) {
  return (
    <>
      <Select label="stream" value={d.stream} options={STREAM_OPTIONS} onChange={(v) => set({ stream: v })} />
      <Num label="overall_tuples" value={d.overallTuples} onChange={(v) => set({ overallTuples: v })} />
      <Num label="tuples_per_batch" value={d.tuplesPerBatch} onChange={(v) => set({ tuplesPerBatch: v })} />
      <Text label="batches_per_second" value={d.batchesPerSecond ?? ""} placeholder='e.g. "50" or "3/2"' onChange={(v) => set({ batchesPerSecond: v })} />
      <Text label="deployment_server" value={d.deploymentServer ?? ""} onChange={(v) => set({ deploymentServer: v })} />
      <Text label="input_folder" value={d.inputFolder ?? ""} onChange={(v) => set({ inputFolder: v })} />
      <Text label="generator_executable" value={d.generatorExecutable ?? ""} onChange={(v) => set({ generatorExecutable: v })} />
      <NumOpt label="step" value={d.step} onChange={(v) => set({ step: v })} />
      <OptSelect label="compression" value={d.compression ?? ""} options={COMPRESSION_OPTIONS} onChange={(v) => set({ compression: v || undefined })} />
      <OptSelect label="encoding" value={d.encoding ?? ""} options={ENCODING_OPTIONS} onChange={(v) => set({ encoding: v || undefined })} />
      <Check label="store_input" checked={!!d.storeInput} onChange={(v) => set({ storeInput: v })} />
    </>
  );
}

function ProcessingFields({ d, set }: { d: ProcessingNodeData; set: (p: Record<string, unknown>) => void }) {
  const fields = d.queryResultSchema?.fields ?? [];
  const setFields = (f: { name: string; type: string }[]) =>
    set({ queryResultSchema: f.length ? { fields: f } : undefined });
  return (
    <>
      <Area label="query" value={d.query ?? ""} placeholder="SELECT * FROM nexmark_data WHERE name > 'H'" onChange={(v) => set({ query: v })} />
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--color-muted)]">query_result_schema</span>
          <button
            onClick={() => setFields([...fields, { name: "", type: "string" }])}
            className="text-[var(--color-accent)] hover:opacity-80 flex items-center gap-1 text-xs"
          >
            <Plus size={12} /> field
          </button>
        </div>
        {fields.map((f, i) => (
          <div key={i} className="flex items-center gap-1">
            <input
              value={f.name}
              placeholder="name"
              onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              className={inputCls + " flex-1 min-w-0"}
            />
            <select
              value={f.type}
              onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}
              className={inputCls + " w-24"}
            >
              {SCHEMA_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button onClick={() => setFields(fields.filter((_, j) => j !== i))} className="text-[var(--color-muted)] hover:text-[var(--color-bad)]">
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
      <OptSelect label="compression" value={d.compression ?? ""} options={COMPRESSION_OPTIONS} onChange={(v) => set({ compression: v || undefined })} />
      <OptSelect label="encoding" value={d.encoding ?? ""} options={ENCODING_OPTIONS} onChange={(v) => set({ encoding: v || undefined })} />
      <NumOpt label="tuples_per_batch" value={d.tuplesPerBatch} onChange={(v) => set({ tuplesPerBatch: v })} />
      <Check label="use_buffering" checked={!!d.useBuffering} onChange={(v) => set({ useBuffering: v })} />
    </>
  );
}

function SinkFields({ d, set }: { d: SinkNodeData; set: (p: Record<string, unknown>) => void }) {
  return <Text label="result_folder" value={d.resultFolder ?? ""} placeholder="results" onChange={(v) => set({ resultFolder: v })} />;
}

// ---- field primitives ----

const inputCls =
  "rounded bg-[var(--color-surface-2)] border border-[var(--color-border)] px-2 py-1 text-xs text-white focus:border-[var(--color-accent)] outline-none";

function Wrap({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-[var(--color-muted)]">{label}</span>
      {children}
    </label>
  );
}

function Text({ label, value, onChange, placeholder, mono }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean }) {
  return (
    <Wrap label={label}>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={inputCls + (mono ? " font-mono" : "")} />
    </Wrap>
  );
}

function Area({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <Wrap label={label}>
      <textarea value={value} placeholder={placeholder} rows={2} onChange={(e) => onChange(e.target.value)} className={inputCls + " font-mono resize-y"} />
    </Wrap>
  );
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <Wrap label={label}>
      <input type="number" value={Number.isFinite(value) ? value : 0} onChange={(e) => onChange(Number(e.target.value))} className={inputCls} />
    </Wrap>
  );
}

function NumOpt({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
  return (
    <Wrap label={label}>
      <input type="number" value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} className={inputCls} />
    </Wrap>
  );
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (v: string) => void }) {
  return (
    <Wrap label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </Wrap>
  );
}

function OptSelect({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (v: string) => void }) {
  return (
    <Wrap label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">none</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </Wrap>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-[var(--color-text)] cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-[var(--color-accent)]" />
      {label}
    </label>
  );
}
