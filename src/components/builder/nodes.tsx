import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Database, Cpu, HardDrive } from "lucide-react";
import type {
  ProcessingNodeData,
  SinkNodeData,
  SourceNodeData,
} from "../../lib/configBuilder";

const ROLE_COLOR = {
  source: "var(--color-accent)",
  processing: "#3b9eff",
  sink: "var(--color-good)",
} as const;

const handleStyle = { width: 9, height: 9, background: "var(--color-border)", border: "1px solid var(--color-muted)" };

function Shell({
  accent,
  icon,
  title,
  selected,
  children,
}: {
  accent: string;
  icon: React.ReactNode;
  title: string;
  selected?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className="rounded-md bg-[var(--color-surface)] min-w-[180px] text-xs"
      style={{
        border: `1px solid ${selected ? accent : "var(--color-border)"}`,
        boxShadow: selected ? `0 0 0 1px ${accent}` : "none",
      }}
    >
      <div
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-t-md font-medium text-white"
        style={{ background: "var(--color-surface-2)", borderBottom: `2px solid ${accent}` }}
      >
        <span style={{ color: accent }}>{icon}</span>
        {title}
      </div>
      <div className="px-2.5 py-2 flex flex-col gap-0.5">{children}</div>
    </div>
  );
}

function Addr({ value }: { value: string }) {
  return (
    <div className="font-mono text-white truncate" title={value}>
      {value || <span className="text-[var(--color-warn)]">no address</span>}
    </div>
  );
}

function Meta({ children }: { children: React.ReactNode }) {
  return <div className="text-[var(--color-muted)] truncate">{children}</div>;
}

export function SourceNode({ data, selected }: NodeProps) {
  const d = data as unknown as SourceNodeData;
  return (
    <Shell accent={ROLE_COLOR.source} icon={<Database size={13} />} title="source" selected={selected}>
      <Addr value={d.serverAddress} />
      <Meta>{d.stream}</Meta>
      <Meta>
        {d.overallTuples?.toLocaleString()} / {d.tuplesPerBatch?.toLocaleString()}
      </Meta>
      <Handle type="source" position={Position.Right} style={handleStyle} />
    </Shell>
  );
}

export function ProcessingNode({ data, selected }: NodeProps) {
  const d = data as unknown as ProcessingNodeData;
  return (
    <Shell accent={ROLE_COLOR.processing} icon={<Cpu size={13} />} title="processing" selected={selected}>
      <Addr value={d.serverAddress} />
      {d.query ? <Meta>{d.query}</Meta> : <Meta>(no query)</Meta>}
      <Handle type="target" position={Position.Left} style={handleStyle} />
      <Handle type="source" position={Position.Right} style={handleStyle} />
    </Shell>
  );
}

export function SinkNode({ data, selected }: NodeProps) {
  const d = data as unknown as SinkNodeData;
  return (
    <Shell accent={ROLE_COLOR.sink} icon={<HardDrive size={13} />} title="sink" selected={selected}>
      <Addr value={d.serverAddress} />
      {d.resultFolder ? <Meta>{d.resultFolder}</Meta> : null}
      <Handle type="target" position={Position.Left} style={handleStyle} />
    </Shell>
  );
}
