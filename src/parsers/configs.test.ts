import { describe, it, expect } from "vitest";
import { detectConfigKind, parseClusterConfig, parseBenchmarkConfig } from "./configs";

const CLUSTER_LOCAL = JSON.stringify({
  sink_nodes: [
    { server_address: "127.0.0.1:8820", result_folder: "/tmp/sinkA" },
    { server_address: "127.0.0.1:8821" },
  ],
  processing_nodes: [
    {
      server_address: "127.0.0.1:8815",
      forward_node: "127.0.0.1:8820",
      query: "SELECT * FROM nexmark_data WHERE name > 'H'",
      query_result_schema: { fields: [{ name: "id", type: "int64" }] },
    },
    {
      server_address: "127.0.0.1:8816",
      forward_node: "127.0.0.1:8821",
    },
  ],
  source_nodes: [],
});

const CLUSTER_REMOTE = JSON.stringify({
  config: {
    remote_servers: {
      "192.168.2.60": {
        username: "picocluster",
        base_dir: "/home/picocluster/woolmilk_new/woolmilk",
        python_env: "/home/picocluster/woolmilk_new/venv",
      },
    },
  },
  source_nodes: [
    {
      processing_nodes: ["192.168.2.63:8815"],
      tuples_per_batch: 50000,
      overall_tuples: 1000000,
      stream: "nexmark_person",
      deployment_server: "192.168.2.60",
      server_address: "192.168.2.60:8210",
    },
  ],
  experiments: [
    {
      included_nodes: [0],
      iterations: 1,
      node_config: "comp_enc",
      name: "maxbps_buffered_comp_enc",
    },
  ],
  node_configs: {
    comp_enc: {
      "192.168.2.63:8815": { compression: "zstd", encoding: "dictionary", use_buffering: true },
    },
  },
  cluster_nodes: [
    { node_type: "processing", server_address: "192.168.2.63:8815" },
    { node_type: "sink", server_address: "192.168.2.65:8820" },
  ],
});

const BENCHMARK_LOCAL = JSON.stringify({
  source_nodes: [
    {
      processing_nodes: ["127.0.0.1:8815", "127.0.0.1:8816"],
      tuples_per_batch: 100000,
      overall_tuples: 1000000,
      stream: "nexmark_person",
      server_address: "127.0.0.1:8210",
    },
  ],
  experiments: [
    {
      included_nodes: [0, 1],
      iterations: 1,
      source_overrides: [{}, {}],
      name: "maxbps_unbuffered_none",
    },
  ],
  node_configs: {},
  cluster_nodes: [
    { node_type: "processing", server_address: "127.0.0.1:8815" },
    { node_type: "sink", server_address: "127.0.0.1:8820" },
  ],
});

describe("detectConfigKind", () => {
  it("detects cluster from forward_node + sink_nodes", () => {
    expect(detectConfigKind(CLUSTER_LOCAL)).toBe("cluster");
  });

  it("detects benchmark when source_nodes_experiments present (even if cluster fields exist)", () => {
    expect(detectConfigKind(CLUSTER_REMOTE)).toBe("benchmark");
    expect(detectConfigKind(BENCHMARK_LOCAL)).toBe("benchmark");
  });

  it("returns unknown for malformed or empty json", () => {
    expect(detectConfigKind("not json")).toBe("unknown");
    expect(detectConfigKind("{}")).toBe("unknown");
    expect(detectConfigKind('{"random":1}')).toBe("unknown");
  });
});

describe("parseClusterConfig", () => {
  it("parses sinks, processings, source_nodes from local cluster file", () => {
    const c = parseClusterConfig(CLUSTER_LOCAL);
    expect(c.sink_nodes).toHaveLength(2);
    expect(c.sink_nodes[0].server_address).toBe("127.0.0.1:8820");
    expect(c.sink_nodes[0].result_folder).toBe("/tmp/sinkA");
    expect(c.processing_nodes).toHaveLength(2);
    expect(c.processing_nodes[0].forward_node).toBe("127.0.0.1:8820");
    expect(c.processing_nodes[0].query).toContain("nexmark_data");
    expect(c.source_nodes).toEqual([]);
    expect(c.remote_servers).toEqual({});
  });

  it("extracts remote_servers from nested config block", () => {
    const c = parseClusterConfig(CLUSTER_REMOTE);
    expect(Object.keys(c.remote_servers)).toContain("192.168.2.60");
    expect(c.remote_servers["192.168.2.60"].base_dir).toContain("woolmilk_new");
  });
});

describe("parseBenchmarkConfig", () => {
  it("parses source_nodes templates, experiments, node_configs, and cluster_nodes", () => {
    const b = parseBenchmarkConfig(BENCHMARK_LOCAL);
    expect(b.source_nodes).toHaveLength(1);
    expect(b.experiments).toHaveLength(1);
    expect(b.experiments[0].name).toBe("maxbps_unbuffered_none");
    expect(b.node_configs).toEqual({});
    expect(b.cluster_nodes).toHaveLength(2);
    expect(b.cluster_nodes[0].node_type).toBe("processing");
  });

  it("reads node_configs and node_config refs", () => {
    const b = parseBenchmarkConfig(CLUSTER_REMOTE);
    expect(b.experiments[0].node_config).toBe("comp_enc");
    expect(b.node_configs.comp_enc["192.168.2.63:8815"].compression).toBe("zstd");
  });
});
