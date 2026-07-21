import { describe, it, expect } from "vitest";
import {
  importConfig,
  graphToClusterConfig,
  graphToBenchmarkConfig,
  validateGraph,
  defaultNodeData,
  nextNodeId,
  type BuilderNode,
  type BuilderEdge,
} from "./configBuilder";

const CLUSTER_LOCAL = {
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
    { server_address: "127.0.0.1:8816", forward_node: "127.0.0.1:8821" },
  ],
  source_nodes: [
    {
      processing_nodes: ["127.0.0.1:8815", "127.0.0.1:8816"],
      stream: "nexmark_person",
      overall_tuples: 1_000_000,
      tuples_per_batch: 100_000,
      server_address: "127.0.0.1:8210",
    },
  ],
};

const CLUSTER_REMOTE = {
  config: {
    remote_servers: {
      "192.168.2.63": {
        username: "picocluster",
        base_dir: "/home/picocluster/woolmilk/woolmilk",
        python_env: "/home/picocluster/woolmilk/venv",
      },
    },
  },
  sink_nodes: [{ server_address: "192.168.2.64:8027", result_folder: "results" }],
  processing_nodes: [
    { server_address: "192.168.2.63:8017", forward_node: "192.168.2.64:8027", query: "SELECT * FROM nexmark_data" },
  ],
  source_nodes: [],
};

const BENCHMARK_LOCAL = {
  source_nodes: [
    {
      processing_nodes: ["127.0.0.1:8815", "127.0.0.1:8816"],
      tuples_per_batch: 100_000,
      overall_tuples: 1_000_000,
      stream: "nexmark_person",
      server_address: "127.0.0.1:8210",
    },
  ],
  experiments: [
    { name: "comp_run", included_nodes: [0], iterations: 2, node_config: "zstd", source_overrides: [{ batches_per_second: "10" }] },
  ],
  node_configs: {
    zstd: { "127.0.0.1:8815": { compression: "zstd", use_buffering: true, query: "SELECT * FROM nexmark_data" } },
  },
  cluster_nodes: [
    { node_type: "processing", server_address: "127.0.0.1:8815" },
    { node_type: "processing", server_address: "127.0.0.1:8816" },
    { node_type: "sink", server_address: "127.0.0.1:8820" },
  ],
};

describe("importConfig + round-trip cluster", () => {
  it("round-trips a local cluster config", () => {
    const r = importConfig(JSON.stringify(CLUSTER_LOCAL));
    expect(r.kind).toBe("cluster");
    const out = graphToClusterConfig(r.nodes, r.edges, r.remoteServers);
    expect(out.sink_nodes).toEqual(CLUSTER_LOCAL.sink_nodes);
    expect(out.processing_nodes).toEqual(CLUSTER_LOCAL.processing_nodes);
    expect(out.source_nodes).toEqual(CLUSTER_LOCAL.source_nodes);
    expect(out.config).toBeUndefined();
  });

  it("round-trips remote_servers under config block", () => {
    const r = importConfig(JSON.stringify(CLUSTER_REMOTE));
    expect(Object.keys(r.remoteServers)).toContain("192.168.2.63");
    const out = graphToClusterConfig(r.nodes, r.edges, r.remoteServers);
    expect(out.config?.remote_servers).toEqual(CLUSTER_REMOTE.config.remote_servers);
    // re-importing the exported JSON keeps remote servers
    const r2 = importConfig(JSON.stringify(out));
    expect(r2.remoteServers).toEqual(CLUSTER_REMOTE.config.remote_servers);
  });
});

describe("importConfig + round-trip benchmark", () => {
  it("round-trips source_nodes, experiments, node_configs, cluster_nodes", () => {
    const r = importConfig(JSON.stringify(BENCHMARK_LOCAL));
    expect(r.kind).toBe("benchmark");
    expect(r.experiments).toEqual(BENCHMARK_LOCAL.experiments);
    expect(r.nodeConfigs).toEqual(BENCHMARK_LOCAL.node_configs);
    const out = graphToBenchmarkConfig(r.nodes, r.edges, r.experiments, r.nodeConfigs);
    expect(out.source_nodes).toEqual(BENCHMARK_LOCAL.source_nodes);
    expect(out.cluster_nodes).toEqual(BENCHMARK_LOCAL.cluster_nodes);
    expect(out.experiments).toEqual(BENCHMARK_LOCAL.experiments);
    expect(out.node_configs).toEqual(BENCHMARK_LOCAL.node_configs);
  });

  it("normalizes inline config_by_address into node_configs", () => {
    const inline = {
      source_nodes: [{ processing_nodes: ["127.0.0.1:8017"], stream: "nexmark_person", overall_tuples: 100, tuples_per_batch: 10, server_address: "127.0.0.1:8210" }],
      experiments: [{ name: "x", included_nodes: [0], iterations: 1, config_by_address: { "127.0.0.1:8017": { compression: "lz4" } } }],
      cluster_nodes: [{ node_type: "processing", server_address: "127.0.0.1:8017" }, { node_type: "sink", server_address: "127.0.0.1:8027" }],
    };
    const r = importConfig(JSON.stringify(inline));
    expect(r.experiments[0].node_config).toBe("x_inline");
    expect(r.nodeConfigs.x_inline["127.0.0.1:8017"].compression).toBe("lz4");
  });
});

describe("importConfig errors", () => {
  it("throws on unrecognized config", () => {
    expect(() => importConfig("{}")).toThrow();
    expect(() => importConfig("not json")).toThrow();
  });
});

// minimal hand-built graph for validation tests
function graph(): { nodes: BuilderNode[]; edges: BuilderEdge[] } {
  const src: BuilderNode = { id: "source-1", type: "source", position: { x: 0, y: 0 }, data: defaultNodeData("source", "127.0.0.1:8210") };
  const proc: BuilderNode = { id: "processing-1", type: "processing", position: { x: 0, y: 0 }, data: defaultNodeData("processing", "127.0.0.1:8815") };
  const sink: BuilderNode = { id: "sink-1", type: "sink", position: { x: 0, y: 0 }, data: defaultNodeData("sink", "127.0.0.1:8820") };
  return {
    nodes: [src, proc, sink],
    edges: [
      { id: "e1", source: "source-1", target: "processing-1" },
      { id: "e2", source: "processing-1", target: "sink-1" },
    ],
  };
}

describe("validateGraph", () => {
  it("passes a well-formed graph", () => {
    const { nodes, edges } = graph();
    expect(validateGraph(nodes, edges, [])).toEqual([]);
  });

  it("flags duplicate addresses", () => {
    const { nodes, edges } = graph();
    (nodes[1].data as { serverAddress: string }).serverAddress = "127.0.0.1:8210"; // dup with source
    const issues = validateGraph(nodes, edges, []);
    expect(issues.some((i) => i.message.includes("Duplicate"))).toBe(true);
  });

  it("flags a bad address format", () => {
    const { nodes, edges } = graph();
    (nodes[0].data as { serverAddress: string }).serverAddress = "no-port";
    const issues = validateGraph(nodes, edges, []);
    expect(issues.some((i) => i.message.includes("host:port"))).toBe(true);
  });

  it("flags a source with no processing", () => {
    const { nodes } = graph();
    const issues = validateGraph(nodes, [{ id: "e2", source: "processing-1", target: "sink-1" }], []);
    expect(issues.some((i) => i.message.includes("no processing"))).toBe(true);
  });

  it("flags a processing with no forward sink", () => {
    const { nodes } = graph();
    const issues = validateGraph(nodes, [{ id: "e1", source: "source-1", target: "processing-1" }], []);
    expect(issues.some((i) => i.message.includes("no forward sink"))).toBe(true);
  });

  it("flags a processing forwarding to multiple sinks", () => {
    const { nodes, edges } = graph();
    nodes.push({ id: "sink-2", type: "sink", position: { x: 0, y: 0 }, data: defaultNodeData("sink", "127.0.0.1:8821") });
    edges.push({ id: "e3", source: "processing-1", target: "sink-2" });
    const issues = validateGraph(nodes, edges, []);
    expect(issues.some((i) => i.message.includes("max 1"))).toBe(true);
  });

  it("flags out-of-range experiment source index", () => {
    const { nodes, edges } = graph();
    const issues = validateGraph(nodes, edges, [
      { name: "x", iterations: 1, included_nodes: [5], source_overrides: [{}] },
    ]);
    expect(issues.some((i) => i.message.includes("out of range"))).toBe(true);
  });

  it("flags an undefined node_config reference", () => {
    const { nodes, edges } = graph();
    const issues = validateGraph(nodes, edges, [{ name: "x", iterations: 1, included_nodes: [0], node_config: "missing" }], {});
    expect(issues.some((i) => i.message.includes('node_config "missing" not defined'))).toBe(true);
  });
});

describe("node factories", () => {
  it("emits unique ids and sane source defaults", () => {
    const a = nextNodeId("source");
    const b = nextNodeId("source");
    expect(a).not.toBe(b);
    const d = defaultNodeData("source", "h:1") as { stream: string; overallTuples: number };
    expect(d.stream).toBe("nexmark_person");
    expect(d.overallTuples).toBeGreaterThan(0);
  });
});
