import { useCallback, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeMouseHandler,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import JSZip from "jszip";
import {
  Database,
  Cpu,
  HardDrive,
  Upload,
  FileDown,
  Package,
  AlertTriangle,
  CheckCircle2,
  GripVertical,
} from "lucide-react";
import type { BenchmarkExperiment, NodeConfigs, RemoteServerConfig } from "../types/configs";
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
import { NodeConfigsPanel } from "../components/builder/NodeConfigsPanel";

const BASE_PORT = { source: 8210, processing: 8815, sink: 8820 } as const;
const COL_X = { source: 40, processing: 360, sink: 700 } as const;
const nodeTypes = { source: SourceNode, processing: ProcessingNode, sink: SinkNode };
const DND_MIME = "application/woolmilk-role";

type BottomTab = "experiments" | "nodeconfigs" | "remote";

export function ConfigBuilderPage() {
  return (
    <ReactFlowProvider>
      <Builder />
    </ReactFlowProvider>
  );
}

function Builder() {
  const { screenToFlowPosition } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [remoteServers, setRemoteServers] = useState<Record<string, RemoteServerConfig>>({});
  const [experiments, setExperiments] = useState<BenchmarkExperiment[]>([]);
  const [nodeConfigs, setNodeConfigs] = useState<NodeConfigs>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<BottomTab>("experiments");
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [baseName, setBaseName] = useState("woolmilk-config");
  const [rightWidth, setRightWidth] = useState(320);
  const [bottomHeight, setBottomHeight] = useState(288);
  const fileRef = useRef<HTMLInputElement>(null);

  const builderNodes = nodes as unknown as BuilderNode[];
  const builderEdges = edges as unknown as BuilderEdge[];
  const selected = builderNodes.find((n) => n.id === selectedId) ?? null;
  const issues = useMemo(
    () => validateGraph(builderNodes, builderEdges, experiments, nodeConfigs),
    [builderNodes, builderEdges, experiments, nodeConfigs]
  );
  const errorCount = issues.filter((i) => i.severity === "error").length;

  const sources = orderedSources(builderNodes);
  const nodeConfigNames = Object.keys(nodeConfigs);
  const runtimeAddresses = builderNodes
    .filter((n) => n.type === "source" || n.type === "processing")
    .map((n) => (n.data as { serverAddress: string }).serverAddress)
    .filter(Boolean);

  const createNode = useCallback(
    (role: BuilderRole, position?: { x: number; y: number }) => {
      const id = nextNodeId(role);
      const count = builderNodes.filter((n) => n.type === role).length;
      const addr = `127.0.0.1:${BASE_PORT[role] + count}`;
      const node: Node = {
        id,
        type: role,
        position: position ?? { x: COL_X[role], y: 60 + count * 120 },
        data: defaultNodeData(role, addr) as unknown as Record<string, unknown>,
      };
      setNodes((nds) => [...nds, node]);
      setSelectedId(id);
    },
    [builderNodes, setNodes]
  );

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const role = e.dataTransfer.getData(DND_MIME) as BuilderRole;
      if (role !== "source" && role !== "processing" && role !== "sink") return;
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      createNode(role, position);
    },
    [screenToFlowPosition, createNode]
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

  // ---- import (JSON files or a .zip of them) ----

  const applyImport = useCallback(
    (texts: string[]) => {
      let usedClusterTopology = false;
      const loadedKinds: string[] = [];
      for (const text of texts) {
        const r = importConfig(text); // throws on unrecognized
        loadedKinds.push(r.kind);
        if (r.kind === "cluster") {
          setNodes(r.nodes as unknown as Node[]);
          setEdges(r.edges as unknown as Edge[]);
          setRemoteServers(r.remoteServers);
          usedClusterTopology = true;
        } else {
          setExperiments(r.experiments);
          setNodeConfigs(r.nodeConfigs);
          if (!usedClusterTopology) {
            setNodes(r.nodes as unknown as Node[]);
            setEdges(r.edges as unknown as Edge[]);
          }
        }
      }
      setSelectedId(null);
      setImportMsg({ ok: true, text: `Loaded ${loadedKinds.join(" + ")} config.` });
    },
    [setNodes, setEdges]
  );

  const onUploadFiles = useCallback(
    async (files: FileList) => {
      try {
        const texts: string[] = [];
        for (const file of Array.from(files)) {
          if (file.name.toLowerCase().endsWith(".zip")) {
            const zip = await JSZip.loadAsync(await file.arrayBuffer());
            const entries = Object.values(zip.files).filter((f) => !f.dir && f.name.toLowerCase().endsWith(".json"));
            for (const entry of entries) texts.push(await entry.async("string"));
          } else {
            texts.push(await file.text());
          }
        }
        if (texts.length === 0) throw new Error("No JSON config found in upload.");
        applyImport(texts);
      } catch (e) {
        setImportMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
      }
    },
    [applyImport]
  );

  // ---- export ----

  const clusterConfig = useCallback(
    () => graphToClusterConfig(builderNodes, builderEdges, remoteServers),
    [builderNodes, builderEdges, remoteServers]
  );
  const benchmarkConfig = useCallback(
    () => graphToBenchmarkConfig(builderNodes, builderEdges, experiments, nodeConfigs),
    [builderNodes, builderEdges, experiments, nodeConfigs]
  );

  const exportCluster = useCallback(() => downloadJson(clusterConfig(), `${baseName}-cluster.json`), [clusterConfig, baseName]);
  const exportBenchmark = useCallback(() => downloadJson(benchmarkConfig(), `${baseName}-benchmark.json`), [benchmarkConfig, baseName]);

  const exportZip = useCallback(async () => {
    const zip = new JSZip();
    zip.file("cluster-config.json", JSON.stringify(clusterConfig(), null, 2));
    zip.file("benchmark-config.json", JSON.stringify(benchmarkConfig(), null, 2));
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName || "woolmilk-config"}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [clusterConfig, benchmarkConfig, baseName]);

  // ---- resizers ----

  const startRightResize = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    const move = (ev: PointerEvent) => setRightWidth(Math.min(720, Math.max(240, startW - (ev.clientX - startX))));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }, [rightWidth]);

  const startBottomResize = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = bottomHeight;
    const move = (ev: PointerEvent) => setBottomHeight(Math.min(640, Math.max(120, startH - (ev.clientY - startY))));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }, [bottomHeight]);

  return (
    <div className="h-screen flex flex-col">
      {/* toolbar */}
      <div className="shrink-0 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5 flex items-center gap-2 flex-wrap">
        <h1 className="text-sm font-semibold text-white mr-2">Config creator</h1>
        <PaletteBtn role="source" onAdd={createNode} icon={<Database size={14} />} label="source" />
        <PaletteBtn role="processing" onAdd={createNode} icon={<Cpu size={14} />} label="processing" />
        <PaletteBtn role="sink" onAdd={createNode} icon={<HardDrive size={14} />} label="sink" />
        <div className="w-px h-5 bg-[var(--color-border)] mx-1" />
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json,.zip,application/zip"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onUploadFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <ToolBtn onClick={() => fileRef.current?.click()} icon={<Upload size={14} />} label="Upload (json/zip)" />
        <label className="flex items-center gap-1 text-xs text-[var(--color-muted)]">
          name
          <input
            value={baseName}
            onChange={(e) => setBaseName(e.target.value)}
            className="rounded bg-[var(--color-surface-2)] border border-[var(--color-border)] px-2 py-1 text-xs text-white w-36 focus:border-[var(--color-accent)] outline-none"
          />
        </label>
        <ToolBtn onClick={exportCluster} icon={<FileDown size={14} />} label="cluster.json" />
        <ToolBtn onClick={exportBenchmark} icon={<FileDown size={14} />} label="benchmark.json" />
        <ToolBtn onClick={exportZip} icon={<Package size={14} />} label="Download both (zip)" accent />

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
        <div className="flex-1 min-w-0" onDrop={onDrop} onDragOver={onDragOver}>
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

        {/* vertical resizer */}
        <div
          onPointerDown={startRightResize}
          className="w-1.5 shrink-0 cursor-col-resize bg-[var(--color-border)] hover:bg-[var(--color-accent)] transition-colors"
          title="Drag to resize"
        />

        <aside
          className="shrink-0 border-l border-[var(--color-border)] bg-[var(--color-surface)] overflow-y-auto"
          style={{ width: rightWidth }}
        >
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

      {/* horizontal resizer */}
      <div
        onPointerDown={startBottomResize}
        className="h-1.5 shrink-0 cursor-row-resize bg-[var(--color-border)] hover:bg-[var(--color-accent)] transition-colors"
        title="Drag to resize"
      />

      {/* bottom panels */}
      <div className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-bg)] flex flex-col" style={{ height: bottomHeight }}>
        <div className="flex items-center gap-1 px-3 pt-2 shrink-0">
          <TabBtn active={bottomTab === "experiments"} onClick={() => setBottomTab("experiments")}>Experiments</TabBtn>
          <TabBtn active={bottomTab === "nodeconfigs"} onClick={() => setBottomTab("nodeconfigs")}>Node configs</TabBtn>
          <TabBtn active={bottomTab === "remote"} onClick={() => setBottomTab("remote")}>Remote servers</TabBtn>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-3">
          {bottomTab === "experiments" && (
            <ExperimentsPanel experiments={experiments} sources={sources} nodeConfigNames={nodeConfigNames} onChange={setExperiments} />
          )}
          {bottomTab === "nodeconfigs" && (
            <NodeConfigsPanel nodeConfigs={nodeConfigs} addresses={runtimeAddresses} onChange={setNodeConfigs} />
          )}
          {bottomTab === "remote" && <RemoteServersPanel servers={remoteServers} onChange={setRemoteServers} />}
        </div>
      </div>
    </div>
  );
}

function PaletteBtn({
  role,
  onAdd,
  icon,
  label,
}: {
  role: BuilderRole;
  onAdd: (role: BuilderRole) => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(DND_MIME, role);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onAdd(role)}
      title="Drag onto the canvas, or click to add"
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--color-surface-2)] border border-[var(--color-border)] text-white hover:border-[var(--color-accent)] cursor-grab active:cursor-grabbing"
    >
      <GripVertical size={12} className="text-[var(--color-muted)]" />
      {icon}
      {label}
    </button>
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
