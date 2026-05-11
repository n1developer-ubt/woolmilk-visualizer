import type { OptMode } from "./domain";

export interface RemoteServerConfig {
  username: string;
  base_dir: string;
  python_env: string;
  ssh_host?: string;
  ssh_port?: number;
}

export interface SinkNodeConfig {
  server_address: string;
  result_folder?: string;
}

export interface ProcessingNodeConfig {
  server_address: string;
  query?: string;
  forward_node: string;
  query_result_schema?: { fields: { name: string; type: string }[] };
}

export interface SourceNodeConfig {
  processing_nodes: string[];
  stream: string;
  overall_tuples: number;
  tuples_per_batch: number;
  server_address?: string;
  step?: number;
  deployment_server?: string;
  store_input?: boolean;
  input_folder?: string;
  generator_executable?: string;
  use_compression?: boolean;
  use_dictionary_encoding?: boolean;
  use_buffering?: boolean;
  batches_per_second?: string;
}

export interface ClusterConfig {
  remote_servers: Record<string, RemoteServerConfig>;
  sink_nodes: SinkNodeConfig[];
  processing_nodes: ProcessingNodeConfig[];
  source_nodes: SourceNodeConfig[];
}

export interface OverriddenParams {
  use_compression?: boolean;
  use_dictionary_encoding?: boolean;
  use_buffering?: boolean;
  batches_per_second?: string;
  tuples_per_batch?: number;
  overall_tuples?: number;
}

export interface BenchmarkExperiment {
  name: string;
  iterations: number;
  included_nodes: number[];
  overridden_params: OverriddenParams[];
}

export interface ClusterReferenceNode {
  node_type: "processing" | "sink";
  server_address: string;
}

export interface BenchmarkConfig {
  source_nodes: SourceNodeConfig[];
  source_nodes_experiments: BenchmarkExperiment[];
  cluster_nodes: ClusterReferenceNode[];
}

export type DerivedOptMode = OptMode;
export function deriveOptMode(p: OverriddenParams): DerivedOptMode {
  const c = !!p.use_compression;
  const e = !!p.use_dictionary_encoding;
  if (c && e) return "comp_enc";
  if (c) return "comp";
  if (e) return "enc";
  return "none";
}
