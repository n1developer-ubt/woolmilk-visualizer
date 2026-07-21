import type { OptMode } from "./domain";

export type Compression = "zstd" | "lz4";
export type Encoding = "dictionary";

export const COMPRESSION_OPTIONS: Compression[] = ["zstd", "lz4"];
export const ENCODING_OPTIONS: Encoding[] = ["dictionary"];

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

export interface QueryResultSchema {
  fields: { name: string; type: string }[];
}

export interface ProcessingNodeConfig {
  server_address: string;
  forward_node: string;
  query?: string;
  query_result_schema?: QueryResultSchema;
  compression?: Compression | null;
  encoding?: Encoding | null;
  use_buffering?: boolean;
  tuples_per_batch?: number;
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
  batches_per_second?: string;
  compression?: Compression | null;
  encoding?: Encoding | null;
}

export interface ClusterConfig {
  remote_servers: Record<string, RemoteServerConfig>;
  sink_nodes: SinkNodeConfig[];
  processing_nodes: ProcessingNodeConfig[];
  source_nodes: SourceNodeConfig[];
}

/** runtime config pushed per-address during a benchmark experiment. */
export interface RuntimeConfig {
  compression?: Compression | null;
  encoding?: Encoding | null;
  use_buffering?: boolean;
  tuples_per_batch?: number;
  query?: string;
  query_result_schema?: QueryResultSchema;
}

/** named set of per-address runtime configs: name -> address -> RuntimeConfig. */
export type NodeConfigs = Record<string, Record<string, RuntimeConfig>>;

export interface BenchmarkExperiment {
  name?: string;
  included_nodes: number[];
  iterations: number;
  /** references a key in the top-level node_configs map. */
  node_config?: string;
  /** per-included-source partial SourceNode overrides (e.g. batches_per_second, processing_nodes). */
  source_overrides?: Partial<SourceNodeConfig>[];
}

export interface ClusterReferenceNode {
  node_type: "processing" | "sink";
  server_address: string;
}

export interface BenchmarkConfig {
  source_nodes: SourceNodeConfig[];
  experiments: BenchmarkExperiment[];
  node_configs: NodeConfigs;
  cluster_nodes: ClusterReferenceNode[];
}

export type DerivedOptMode = OptMode;

/** opt mode from a runtime config's compression/encoding presence. */
export function deriveOptMode(rc: Pick<RuntimeConfig, "compression" | "encoding">): DerivedOptMode {
  const c = !!rc.compression;
  const e = !!rc.encoding;
  if (c && e) return "comp_enc";
  if (c) return "comp";
  if (e) return "enc";
  return "none";
}
