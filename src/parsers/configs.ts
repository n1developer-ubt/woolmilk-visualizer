import type { BenchmarkConfig, ClusterConfig, RemoteServerConfig } from "../types/configs";

export type ConfigKind = "cluster" | "benchmark" | "unknown";

export function detectConfigKind(text: string): ConfigKind {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return "unknown";
  }
  if (!raw || typeof raw !== "object") return "unknown";
  const obj = raw as Record<string, unknown>;
  const exps = obj.experiments ?? obj.source_nodes_experiments;
  if (Array.isArray(exps) && exps.length > 0) {
    return "benchmark";
  }
  const procs = obj.processing_nodes;
  const sinks = obj.sink_nodes;
  const hasClusterShape =
    (Array.isArray(procs) && procs.length > 0 && (procs[0] as Record<string, unknown>)?.forward_node !== undefined) ||
    (Array.isArray(sinks) && sinks.length > 0 && (sinks[0] as Record<string, unknown>)?.server_address !== undefined);
  if (hasClusterShape) return "cluster";
  return "unknown";
}

export function parseClusterConfig(text: string): ClusterConfig {
  const raw = JSON.parse(text);
  const remote_servers: Record<string, RemoteServerConfig> =
    raw?.config?.remote_servers ?? raw?.remote_servers ?? {};
  return {
    remote_servers,
    sink_nodes: Array.isArray(raw?.sink_nodes) ? raw.sink_nodes : [],
    processing_nodes: Array.isArray(raw?.processing_nodes) ? raw.processing_nodes : [],
    source_nodes: Array.isArray(raw?.source_nodes) ? raw.source_nodes : [],
  };
}

export function parseBenchmarkConfig(text: string): BenchmarkConfig {
  const raw = JSON.parse(text);
  const experiments = Array.isArray(raw?.experiments)
    ? raw.experiments
    : Array.isArray(raw?.source_nodes_experiments)
      ? raw.source_nodes_experiments
      : [];
  return {
    source_nodes: Array.isArray(raw?.source_nodes) ? raw.source_nodes : [],
    experiments,
    node_configs: raw?.node_configs && typeof raw.node_configs === "object" ? raw.node_configs : {},
    cluster_nodes: Array.isArray(raw?.cluster_nodes) ? raw.cluster_nodes : [],
  };
}
