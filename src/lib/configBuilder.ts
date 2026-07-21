import type {
  BenchmarkConfig,
  BenchmarkExperiment,
  ClusterConfig,
  ClusterReferenceNode,
  Compression,
  Encoding,
  NodeConfigs,
  ProcessingNodeConfig,
  RemoteServerConfig,
  SinkNodeConfig,
  SourceNodeConfig,
} from "../types/configs";
import { detectConfigKind, parseBenchmarkConfig, parseClusterConfig } from "../parsers/configs";

export type BuilderRole = "source" | "processing" | "sink";

export const STREAM_OPTIONS = ["nexmark_person", "nexmark_bid", "nexmark_auction"] as const;
export const SCHEMA_TYPE_OPTIONS = ["int64", "string", "float64"] as const;

export interface SchemaField {
  name: string;
  type: string;
}

export interface SourceNodeData {
  serverAddress: string;
  stream: string;
  overallTuples: number;
  tuplesPerBatch: number;
  step?: number;
  deploymentServer?: string;
  storeInput?: boolean;
  inputFolder?: string;
  generatorExecutable?: string;
  batchesPerSecond?: string;
  compression?: Compression | null;
  encoding?: Encoding | null;
}

export interface ProcessingNodeData {
  serverAddress: string;
  query?: string;
  queryResultSchema?: { fields: SchemaField[] };
  compression?: Compression | null;
  encoding?: Encoding | null;
  useBuffering?: boolean;
  tuplesPerBatch?: number;
}

export interface SinkNodeData {
  serverAddress: string;
  resultFolder?: string;
}

export type BuilderNodeData = SourceNodeData | ProcessingNodeData | SinkNodeData;

export interface BuilderNode {
  id: string;
  type: BuilderRole;
  position: { x: number; y: number };
  data: BuilderNodeData;
}

export interface BuilderEdge {
  id: string;
  source: string;
  target: string;
}

export interface ImportResult {
  kind: "cluster" | "benchmark";
  nodes: BuilderNode[];
  edges: BuilderEdge[];
  remoteServers: Record<string, RemoteServerConfig>;
  experiments: BenchmarkExperiment[];
  nodeConfigs: NodeConfigs;
}

export interface ValidationIssue {
  severity: "error" | "warn";
  message: string;
  nodeId?: string;
}

const ADDRESS_RE = /^[^\s:]+:\d+$/;

// ---------- node factories ----------

let seq = 0;
export function nextNodeId(role: BuilderRole): string {
  seq += 1;
  return `${role}-${seq}`;
}

export function defaultNodeData(role: BuilderRole, address: string): BuilderNodeData {
  if (role === "source") {
    return { serverAddress: address, stream: "nexmark_person", overallTuples: 1_000_000, tuplesPerBatch: 100_000 };
  }
  if (role === "processing") {
    return { serverAddress: address };
  }
  return { serverAddress: address };
}

// ---------- helpers ----------

function roleOf(nodes: BuilderNode[], id: string): BuilderRole | undefined {
  return nodes.find((n) => n.id === id)?.type;
}

function addressOf(node: BuilderNode | undefined): string {
  return node ? (node.data as { serverAddress: string }).serverAddress : "";
}

/** processing-node addresses each source connects to, in edge order. */
function processingAddressesForSource(
  sourceId: string,
  nodes: BuilderNode[],
  edges: BuilderEdge[]
): string[] {
  const out: string[] = [];
  for (const e of edges) {
    if (e.source !== sourceId) continue;
    const target = nodes.find((n) => n.id === e.target);
    if (target?.type === "processing") out.push(addressOf(target));
  }
  return out;
}

/** the single sink address a processing node forwards to (first sink edge wins). */
function forwardSinkForProcessing(
  procId: string,
  nodes: BuilderNode[],
  edges: BuilderEdge[]
): string | undefined {
  for (const e of edges) {
    if (e.source !== procId) continue;
    const target = nodes.find((n) => n.id === e.target);
    if (target?.type === "sink") return addressOf(target);
  }
  return undefined;
}

/** drop undefined / empty-string / empty-object fields so exported JSON stays clean. */
function prune<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === "") continue;
    out[k] = v;
  }
  return out as T;
}

function toSourceConfig(node: BuilderNode, processingNodes: string[]): SourceNodeConfig {
  const d = node.data as SourceNodeData;
  return prune({
    processing_nodes: processingNodes,
    stream: d.stream,
    overall_tuples: d.overallTuples,
    tuples_per_batch: d.tuplesPerBatch,
    server_address: d.serverAddress || undefined,
    step: d.step,
    deployment_server: d.deploymentServer || undefined,
    store_input: d.storeInput || undefined,
    input_folder: d.inputFolder || undefined,
    generator_executable: d.generatorExecutable || undefined,
    batches_per_second: d.batchesPerSecond || undefined,
    compression: d.compression || undefined,
    encoding: d.encoding || undefined,
  }) as SourceNodeConfig;
}

function toProcessingConfig(node: BuilderNode, forwardNode: string): ProcessingNodeConfig {
  const d = node.data as ProcessingNodeData;
  return prune({
    server_address: d.serverAddress,
    forward_node: forwardNode,
    query: d.query || undefined,
    query_result_schema:
      d.queryResultSchema && d.queryResultSchema.fields.length > 0 ? d.queryResultSchema : undefined,
    compression: d.compression || undefined,
    encoding: d.encoding || undefined,
    use_buffering: d.useBuffering || undefined,
    tuples_per_batch: d.tuplesPerBatch ?? undefined,
  }) as ProcessingNodeConfig;
}

// ---------- export: graph -> config ----------

/** source nodes in stable on-canvas order; used both for export and for experiment indices. */
export function orderedSources(nodes: BuilderNode[]): BuilderNode[] {
  return nodes.filter((n) => n.type === "source");
}

export function graphToClusterConfig(
  nodes: BuilderNode[],
  edges: BuilderEdge[],
  remoteServers: Record<string, RemoteServerConfig>
): ClusterConfig & { config?: { remote_servers: Record<string, RemoteServerConfig> } } {
  const source_nodes = orderedSources(nodes).map((n) =>
    toSourceConfig(n, processingAddressesForSource(n.id, nodes, edges))
  );

  const processing_nodes: ProcessingNodeConfig[] = nodes
    .filter((n) => n.type === "processing")
    .map((n) => toProcessingConfig(n, forwardSinkForProcessing(n.id, nodes, edges) ?? ""));

  const sink_nodes: SinkNodeConfig[] = nodes
    .filter((n) => n.type === "sink")
    .map((n) => {
      const d = n.data as SinkNodeData;
      return prune({
        server_address: d.serverAddress,
        result_folder: d.resultFolder || undefined,
      }) as SinkNodeConfig;
    });

  const result: ClusterConfig & {
    config?: { remote_servers: Record<string, RemoteServerConfig> };
  } = { remote_servers: {}, sink_nodes, processing_nodes, source_nodes };

  // woolmilk reads remote servers under `config.remote_servers`; emit there when present.
  if (Object.keys(remoteServers).length > 0) {
    result.config = { remote_servers: remoteServers };
  }
  delete (result as { remote_servers?: unknown }).remote_servers;
  return result;
}

export function graphToBenchmarkConfig(
  nodes: BuilderNode[],
  edges: BuilderEdge[],
  experiments: BenchmarkExperiment[],
  nodeConfigs: NodeConfigs
): BenchmarkConfig {
  const source_nodes = orderedSources(nodes).map((n) =>
    toSourceConfig(n, processingAddressesForSource(n.id, nodes, edges))
  );

  // processing-first, then sinks (matches woolmilk cluster_nodes convention)
  const cluster_nodes: ClusterReferenceNode[] = [
    ...nodes.filter((n) => n.type === "processing"),
    ...nodes.filter((n) => n.type === "sink"),
  ].map((n) => ({
    node_type: n.type === "processing" ? "processing" : "sink",
    server_address: addressOf(n),
  }));

  return { source_nodes, experiments, node_configs: nodeConfigs, cluster_nodes };
}

// ---------- import: config -> graph ----------

const COL_X = { source: 0, processing: 360, sink: 720 } as const;
const ROW_Y = 130;

function makeNode(
  role: BuilderRole,
  data: BuilderNodeData,
  rowIndex: number
): BuilderNode {
  return {
    id: nextNodeId(role),
    type: role,
    position: { x: COL_X[role], y: rowIndex * ROW_Y },
    data,
  };
}

function sourceConfigToData(s: SourceNodeConfig): SourceNodeData {
  return {
    serverAddress: s.server_address ?? "",
    stream: s.stream,
    overallTuples: s.overall_tuples,
    tuplesPerBatch: s.tuples_per_batch,
    step: s.step,
    deploymentServer: s.deployment_server,
    storeInput: s.store_input,
    inputFolder: s.input_folder,
    generatorExecutable: s.generator_executable,
    batchesPerSecond: s.batches_per_second,
    compression: s.compression,
    encoding: s.encoding,
  };
}

/** build graph from explicit source/processing/sink node lists + their address links. */
function buildGraph(
  sources: SourceNodeConfig[],
  processings: (Partial<ProcessingNodeConfig> & { server_address: string; forward_node?: string })[],
  sinks: SinkNodeConfig[]
): { nodes: BuilderNode[]; edges: BuilderEdge[] } {
  const nodes: BuilderNode[] = [];
  const edges: BuilderEdge[] = [];
  const procByAddr = new Map<string, string>();
  const sinkByAddr = new Map<string, string>();

  sinks.forEach((s, i) => {
    const n = makeNode("sink", prune({ serverAddress: s.server_address, resultFolder: s.result_folder }) as SinkNodeData, i);
    nodes.push(n);
    sinkByAddr.set(s.server_address, n.id);
  });

  processings.forEach((p, i) => {
    const data: ProcessingNodeData = {
      serverAddress: p.server_address,
      query: p.query,
      queryResultSchema:
        p.query_result_schema && p.query_result_schema.fields?.length ? p.query_result_schema : undefined,
      compression: p.compression,
      encoding: p.encoding,
      useBuffering: p.use_buffering,
      tuplesPerBatch: p.tuples_per_batch,
    };
    const n = makeNode("processing", data, i);
    nodes.push(n);
    procByAddr.set(p.server_address, n.id);
  });

  sources.forEach((s, i) => {
    const n = makeNode("source", sourceConfigToData(s), i);
    nodes.push(n);
  });

  // source -> processing edges (sources matched positionally by insertion order)
  const sourceNodeIds = nodes.filter((n) => n.type === "source").map((n) => n.id);
  sources.forEach((s, i) => {
    const srcId = sourceNodeIds[i];
    s.processing_nodes?.forEach((addr) => {
      const procId = procByAddr.get(addr);
      if (procId) edges.push({ id: `e-${srcId}-${procId}-${addr}`, source: srcId, target: procId });
    });
  });

  // processing -> sink edges (forward_node)
  processings.forEach((p) => {
    const procId = procByAddr.get(p.server_address);
    const sinkId = p.forward_node ? sinkByAddr.get(p.forward_node) : undefined;
    if (procId && sinkId) edges.push({ id: `e-${procId}-${sinkId}`, source: procId, target: sinkId });
  });

  return { nodes, edges };
}

/** lift any experiment-inline `config_by_address` into the shared node_configs map + a node_config ref. */
function normalizeExperiments(
  experiments: BenchmarkExperiment[],
  nodeConfigs: NodeConfigs
): { experiments: BenchmarkExperiment[]; nodeConfigs: NodeConfigs } {
  const configs: NodeConfigs = { ...nodeConfigs };
  const out = experiments.map((raw, i) => {
    const e = raw as BenchmarkExperiment & {
      config_by_address?: Record<string, unknown>;
      overridden_params?: Partial<SourceNodeConfig>[];
    };
    const exp: BenchmarkExperiment = {
      name: e.name,
      included_nodes: e.included_nodes ?? [],
      iterations: e.iterations ?? 1,
      node_config: e.node_config,
      // old `overridden_params` is read as source_overrides (same positional shape)
      source_overrides: e.source_overrides ?? e.overridden_params,
    };
    if (!exp.node_config && e.config_by_address) {
      const key = `${e.name ?? `experiment_${i}`}_inline`;
      configs[key] = e.config_by_address as NodeConfigs[string];
      exp.node_config = key;
    }
    return exp;
  });
  return { experiments: out, nodeConfigs: configs };
}

export function importConfig(text: string): ImportResult {
  const kind = detectConfigKind(text);
  if (kind === "benchmark") {
    const cfg = parseBenchmarkConfig(text);
    const refProcs = cfg.cluster_nodes.filter((n) => n.node_type === "processing");
    const refSinks = cfg.cluster_nodes.filter((n) => n.node_type === "sink");
    // benchmark has no per-processing forward_node; zip processing[i] -> sink[i] positionally.
    const processings = refProcs.map((p, i) => ({
      server_address: p.server_address,
      forward_node: refSinks[i]?.server_address,
    }));
    const sinks: SinkNodeConfig[] = refSinks.map((s) => ({ server_address: s.server_address }));
    const { nodes, edges } = buildGraph(cfg.source_nodes, processings, sinks);
    const norm = normalizeExperiments(cfg.experiments, cfg.node_configs);
    return { kind, nodes, edges, remoteServers: {}, experiments: norm.experiments, nodeConfigs: norm.nodeConfigs };
  }
  if (kind === "cluster") {
    const cfg = parseClusterConfig(text);
    const { nodes, edges } = buildGraph(cfg.source_nodes, cfg.processing_nodes, cfg.sink_nodes);
    return { kind, nodes, edges, remoteServers: cfg.remote_servers, experiments: [], nodeConfigs: {} };
  }
  throw new Error("Unrecognized config: not a cluster or benchmark config");
}

// ---------- validation ----------

export function validateGraph(
  nodes: BuilderNode[],
  edges: BuilderEdge[],
  experiments: BenchmarkExperiment[],
  nodeConfigs: NodeConfigs = {}
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // address presence + format
  for (const n of nodes) {
    const addr = addressOf(n);
    if (!addr) {
      issues.push({ severity: "error", message: `${n.type} node missing server_address`, nodeId: n.id });
    } else if (!ADDRESS_RE.test(addr)) {
      issues.push({ severity: "error", message: `Address "${addr}" is not host:port`, nodeId: n.id });
    }
  }

  // unique addresses
  const seen = new Map<string, number>();
  for (const n of nodes) {
    const addr = addressOf(n);
    if (!addr) continue;
    seen.set(addr, (seen.get(addr) ?? 0) + 1);
  }
  for (const [addr, count] of seen) {
    if (count > 1) issues.push({ severity: "error", message: `Duplicate address "${addr}" (${count} nodes)` });
  }

  // source connectivity
  for (const n of nodes) {
    if (n.type !== "source") continue;
    if (processingAddressesForSource(n.id, nodes, edges).length === 0) {
      issues.push({ severity: "error", message: `Source ${addressOf(n) || n.id} has no processing node`, nodeId: n.id });
    }
  }

  // processing must forward to exactly one sink
  for (const n of nodes) {
    if (n.type !== "processing") continue;
    const sinkEdges = edges.filter((e) => {
      if (e.source !== n.id) return false;
      return roleOf(nodes, e.target) === "sink";
    });
    if (sinkEdges.length === 0) {
      issues.push({ severity: "error", message: `Processing ${addressOf(n) || n.id} has no forward sink`, nodeId: n.id });
    } else if (sinkEdges.length > 1) {
      issues.push({ severity: "error", message: `Processing ${addressOf(n) || n.id} forwards to ${sinkEdges.length} sinks (max 1)`, nodeId: n.id });
    }
  }

  // experiments
  const sourceCount = orderedSources(nodes).length;
  experiments.forEach((exp, i) => {
    const label = exp.name || `experiment ${i}`;
    if (!exp.iterations || exp.iterations < 1) {
      issues.push({ severity: "error", message: `${label}: iterations must be >= 1` });
    }
    for (const idx of exp.included_nodes ?? []) {
      if (idx < 0 || idx >= sourceCount) {
        issues.push({ severity: "error", message: `${label}: included source index ${idx} out of range` });
      }
    }
    if (exp.node_config && !nodeConfigs[exp.node_config]) {
      issues.push({ severity: "error", message: `${label}: node_config "${exp.node_config}" not defined` });
    }
    if (exp.source_overrides && exp.source_overrides.length !== (exp.included_nodes?.length ?? 0)) {
      issues.push({
        severity: "warn",
        message: `${label}: source_overrides (${exp.source_overrides.length}) != included_nodes (${exp.included_nodes?.length ?? 0})`,
      });
    }
  });

  return issues;
}

// ---------- download ----------

export function downloadJson(obj: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
