import { useCallback, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  type Node,
  type NodeMouseHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Database,
  Cpu,
  Download,
  Upload,
  FileDown,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import type { BenchmarkExperiment, RemoteServerConfig } from "../types/configs";
import {
  defaultNodeData,
  downloadJson,
  graphToBenchmarkConfig,
  graphToClusterConfig,
  importConfig,
  nextNodeId,
  orderedSources,
  validateGraph,
  type BuilderEdge,
  type BuilderNode,
  type BuilderRole,
} from "../lib/configBuilder";
import { SourceNode, ProcessingNode, SinkNode } from "../components/builder/nodes";
import { NodeInspector } from "../components/builder/NodeInspector";
import { ExperimentsPanel } from "../components/builder/ExperimentsPanel";
import { RemoteServersPanel } from "../components/builder/RemoteServersPanel";

const BASE_PORT = { source: 8210, processing: 8815, sink: 8820 } as const;
const nodeTypes = { source: SourceNode, processing: ProcessingNode, sink: SinkNode };

export function ConfigBuilderPage() {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [remoteServers, setRemoteServers] = useState<Record<string, RemoteServerConfig>>({});
  const [experiments, setExperiments] = useState<BenchmarkExperiment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<"experiments" | "remote">("experiments");
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const builderNodes = nodes as unknown as BuilderNode[];
  const builderEdges = edges as unknown as BuilderEdge[];
  const selected = builderNodes.find((n) => n.id === selectedId) ?? null;
  const issues = useMemo(
    () => validateGraph(builderNodes, builderEdges, experiments),
    [builderNodes, builderEdges, experiments]
  );
  const errorCount = issues.filter((i) => i.severity === "error").length;

  const addNode = useCallback(
    (role: BuilderRole) => {
      const id = nextNodeId(role);
      const count = builderNodes.filter((n) => n.type === role).length;
      const addr = `127.0.0.1:${BASE_PORT[role] + count}`;
      const node: Node = {
        id,
        type: role,
        position: { x: { source: 40, processing: 360, sink: 700 }[role], y: 60 + count * 120 },
        data: defaultNodeData(role, addr) as unknown as Record<string, unknown>,
      };
      setNodes((nds) => [...nds, node]);
      setSelectedId(id);
    },
    [builderNodes, setNodes]
  );

  const updateNodeData = useCallback(
    (id: string, patch: Record<string, unknown>) => {
      setNodes((nds) => nds.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)));
    },
    [setNodes]
  );

  const deleteNode = useCallback(
    (id: string) => {
      setNodes((nds) => nds.filter((n) => n.id !== id));
      setEdges((eds) => eds.filter((e) => e.source !== id && e.target !== id));
      setSelectedId((cur) => (cur === id ? null : cur));
    },
    [setNodes, setEdges]
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      const src = builderNodes.find((n) => n.id === conn.source);
      const tgt = builderNodes.find((n) => n.id === conn.target);
      if (!src || !tgt) return;
      const valid =
        (src.type === "source" && tgt.type === "processing") ||
        (src.type === "processing" && tgt.type === "sink");
      if (!valid) {
        setImportMsg({ ok: false, text: "Invalid link: only source→processing and processing→sink allowed." });
        return;
      }
      setEdges((eds) => {
        let next = eds;
        // processing forwards to exactly one sink: drop any prior sink edge from this processing
        if (src.type === "processing") {
          next = next.filter(
            (e) => !(e.source === conn.source && builderNodes.find((n) => n.id === e.target)?.type === "sink")
          );
        }
        next = next.filter((e) => !(e.source === conn.source && e.target === conn.target));
        return addEdge({ ...conn, id: `e-${conn.source}-${conn.target}` }, next);
      });
    },
    [builderNodes, setEdges]
  );

  const onNodeClick: NodeMouseHandler = useCallback((_, node) => setSelectedId(node.id), []);

  // ---- import / export ----

  const onImportFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const r = importConfig(text);
        setNodes(r.nodes as unknown as Node[]);
        setEdges(r.edges as unknown as Edge[]);
        setRemoteServers(r.remoteServers);
        setExperiments(r.experiments);
        setSelectedId(null);
        setImportMsg({ ok: true, text: `Loaded ${r.kind} config: ${r.nodes.length} nodes, ${r.edges.length} links.` });
      } catch (e) {
        setImportMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
      }
    },
    [setNodes, setEdges]
  );

  const exportCluster = useCallback(() => {
    downloadJson(graphToClusterConfig(builderNodes, builderEdges, remoteServers), "cluster-config.json");
  }, [builderNodes, builderEdges, remoteServers]);

  const exportBenchmark = useCallback(() => {
    downloadJson(graphToBenchmarkConfig(builderNodes, builderEdges, experiments), "benchmark-config.json");
  }, [builderNodes, builderEdges, experiments]);

  const sources = orderedSources(builderNodes);

  return (
    <div className="h-screen flex flex-col">
      {/* toolbar */}
      <div className="shrink-0 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5 flex items-center gap-2 flex-wrap">
        <h1 className="text-sm font-semibold text-white mr-2">Config creator</h1>
        <ToolBtn onClick={() => addNode("source")} icon={<Database size={14} />} label="source" />
        <ToolBtn onClick={() => addNode("processing")} icon={<Cpu size={14} />} label="processing" />
        <ToolBtn onClick={() => addNode("sink")} icon={<Download size={14} />} label="sink" />
        <div className="w-px h-5 bg-[var(--color-border)] mx-1" />
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportFile(f);
            e.target.value = "";
          }}
        />
        <ToolBtn onClick={() => fileRef.current?.click()} icon={<Upload size={14} />} label="Upload JSON" />
        <ToolBtn onClick={exportCluster} icon={<FileDown size={14} />} label="Download cluster" accent />
        <ToolBtn onClick={exportBenchmark} icon={<FileDown size={14} />} label="Download benchmark" accent />

        <div className="ml-auto flex items-center gap-2 text-xs">
          {errorCount > 0 ? (
            <span className="flex items-center gap-1 text-[var(--color-bad)]">
              <AlertTriangle size={13} /> {errorCount} issue{errorCount !== 1 ? "s" : ""}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[var(--color-good)]">
              <CheckCircle2 size={13} /> valid
            </span>
          )}
        </div>
      </div>

      {importMsg && (
        <div className={`shrink-0 px-4 py-1.5 text-xs ${importMsg.ok ? "text-[var(--color-good)]" : "text-[var(--color-bad)]"}`}>
          {importMsg.text}
        </div>
      )}

      {/* canvas + inspector */}
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            onPaneClick={() => setSelectedId(null)}
            nodeTypes={nodeTypes}
            fitView
            colorMode="dark"
            proOptions={{ hideAttribution: true }}
          >
            <Background color="var(--color-border)" gap={18} />
            <Controls />
            <MiniMap pannable zoomable className="!bg-[var(--color-surface-2)]" />
          </ReactFlow>
        </div>

        <aside className="w-80 shrink-0 border-l border-[var(--color-border)] bg-[var(--color-surface)] overflow-y-auto">
          <NodeInspector node={selected} onChange={updateNodeData} onDelete={deleteNode} />
          {issues.length > 0 && (
            <div className="px-4 pb-4 flex flex-col gap-1 border-t border-[var(--color-border)] pt-3">
              <div className="text-xs uppercase tracking-wide text-[var(--color-muted)]">Validation</div>
              {issues.map((it, i) => (
                <div
                  key={i}
                  className={`text-xs flex items-start gap-1 ${it.severity === "error" ? "text-[var(--color-bad)]" : "text-[var(--color-warn)]"}`}
                >
                  <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                  <span>{it.message}</span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* bottom panels */}
      <div className="shrink-0 h-72 border-t border-[var(--color-border)] bg-[var(--color-bg)] flex flex-col">
        <div className="flex items-center gap-1 px-3 pt-2 shrink-0">
          <TabBtn active={bottomTab === "experiments"} onClick={() => setBottomTab("experiments")}>
            Experiments
          </TabBtn>
          <TabBtn active={bottomTab === "remote"} onClick={() => setBottomTab("remote")}>
            Remote servers
          </TabBtn>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-3">
          {bottomTab === "experiments" ? (
            <ExperimentsPanel experiments={experiments} sources={sources} onChange={setExperiments} />
          ) : (
            <RemoteServersPanel servers={remoteServers} onChange={setRemoteServers} />
          )}
        </div>
      </div>
    </div>
  );
}

function ToolBtn({ onClick, icon, label, accent }: { onClick: () => void; icon: React.ReactNode; label: string; accent?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium ${
        accent
          ? "bg-[var(--color-accent)] text-white hover:opacity-90"
          : "bg-[var(--color-surface-2)] border border-[var(--color-border)] text-white hover:border-[var(--color-accent)]"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 text-xs rounded-t-md ${
        active ? "bg-[var(--color-bg)] text-white border-t border-x border-[var(--color-border)]" : "text-[var(--color-muted)] hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}
