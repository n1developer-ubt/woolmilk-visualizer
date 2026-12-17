import { describe, it, expect } from "vitest";
import { loadFromDirectory } from "./folderLoader";

class FakeFile {
  name: string;
  private text: string;
  constructor(name: string, text: string) {
    this.name = name;
    this.text = text;
  }
  async getFile() {
    return { text: async () => this.text };
  }
}

class FakeDir {
  kind = "directory" as const;
  name: string;
  private children: Map<string, FakeDir | FakeFile> = new Map();

  constructor(name: string) {
    this.name = name;
  }

  addFile(name: string, text: string) {
    const f = new FakeFile(name, text);
    this.children.set(name, f);
    return f;
  }

  addDir(name: string) {
    const d = new FakeDir(name);
    this.children.set(name, d);
    return d;
  }

  async *entries(): AsyncIterable<[string, FakeDir | FakeFileHandle]> {
    for (const [k, v] of this.children) {
      if (v instanceof FakeFile) {
        yield [k, { kind: "file", getFile: () => v.getFile(), name: k }];
      } else {
        yield [k, v];
      }
    }
  }
}

interface FakeFileHandle {
  kind: "file";
  name: string;
  getFile: () => Promise<{ text: () => Promise<string> }>;
}

const SOURCE_LOG_8210 = `
Streaming data...
WM_LOG= {"thread": 0, "experiment_id": 7, "iteration_id": 0, "source_node_id": 0, "send_times": [[100.0, 100.1, "0:0:0"], [100.2, 100.3, "0:0:1"]], "total_bytes": 2000, "start_time": 100.0, "end_time": 100.3, "gbps": "0.05", "mbps": "6.66"}
WM_LOG= {"thread": 1, "experiment_id": 7, "iteration_id": 0, "source_node_id": 0, "send_times": [[100.0, 100.1, "0:1:0"], [100.2, 100.3, "0:1:1"]], "total_bytes": 2000, "start_time": 100.0, "end_time": 100.3, "gbps": "0.05", "mbps": "6.66"}
`;

const SOURCE_LOG_8211 = `
WM_LOG= {"thread": 0, "experiment_id": 7, "iteration_id": 0, "source_node_id": 1, "send_times": [[100.0, 100.1, "1:0:0"], [100.2, 100.3, "1:0:1"]], "total_bytes": 2000, "start_time": 100.0, "end_time": 100.3, "gbps": "0.05", "mbps": "6.66"}
WM_LOG= {"thread": 1, "experiment_id": 7, "iteration_id": 0, "source_node_id": 1, "send_times": [[100.0, 100.1, "1:1:0"], [100.2, 100.3, "1:1:1"]], "total_bytes": 2000, "start_time": 100.0, "end_time": 100.3, "gbps": "0.05", "mbps": "6.66"}
`;

const PROC_8815 = JSON.stringify([
  {
    experiment_id: 7,
    iteration_id: 0,
    source_node_id: 0,
    thread_id: 0,
    input_bytes: 2000,
    output_bytes: 1900,
    filtered_ratio: 0.05,
    start_time: 100.0,
    end_time: 100.5,
    total_time: 0.5,
    duration: 0.5,
    MBps: "3.80",
    Gbps: "0.0304",
    receiving: 0.1,
    decoding: 0.0,
    querying: 0.05,
    encoding: 0.0,
    sending: 0.3,
    queue_wait: 0,
    forward_times: [
      [100.05, 100.20, "0:0:0"],
      [100.30, 100.45, "0:0:1"],
    ],
  },
  {
    experiment_id: 7,
    iteration_id: 0,
    source_node_id: 1,
    thread_id: 0,
    input_bytes: 2000,
    output_bytes: 1900,
    filtered_ratio: 0.05,
    start_time: 100.0,
    end_time: 100.5,
    total_time: 0.5,
    duration: 0.5,
    MBps: "3.80",
    Gbps: "0.0304",
    receiving: 0.1,
    decoding: 0.0,
    querying: 0.05,
    encoding: 0.0,
    sending: 0.3,
    queue_wait: 0,
    forward_times: [
      [100.05, 100.20, "1:0:0"],
      [100.30, 100.45, "1:0:1"],
    ],
  },
]);

const PROC_8816 = JSON.stringify([
  {
    experiment_id: 7,
    iteration_id: 0,
    source_node_id: 0,
    thread_id: 1,
    input_bytes: 2000,
    output_bytes: 1900,
    filtered_ratio: 0.05,
    start_time: 100.0,
    end_time: 100.5,
    total_time: 0.5,
    duration: 0.5,
    MBps: "3.80",
    Gbps: "0.0304",
    receiving: 0.1,
    decoding: 0.0,
    querying: 0.05,
    encoding: 0.0,
    sending: 0.3,
    queue_wait: 0,
    forward_times: [
      [100.05, 100.20, "0:1:0"],
      [100.30, 100.45, "0:1:1"],
    ],
  },
  {
    experiment_id: 7,
    iteration_id: 0,
    source_node_id: 1,
    thread_id: 1,
    input_bytes: 2000,
    output_bytes: 1900,
    filtered_ratio: 0.05,
    start_time: 100.0,
    end_time: 100.5,
    total_time: 0.5,
    duration: 0.5,
    MBps: "3.80",
    Gbps: "0.0304",
    receiving: 0.1,
    decoding: 0.0,
    querying: 0.05,
    encoding: 0.0,
    sending: 0.3,
    queue_wait: 0,
    forward_times: [
      [100.05, 100.20, "1:1:0"],
      [100.30, 100.45, "1:1:1"],
    ],
  },
]);

function sinkJson(streams: Array<{ src: number; thread: number }>): string {
  return JSON.stringify(
    streams.map((s) => ({
      experiment_id: 7,
      iteration_id: 0,
      source_node_id: s.src,
      thread_id: s.thread,
      received_bytes: 1900,
      start_time: 100.05,
      end_time: 100.5,
      duration: 0.45,
      MBps: "4.22",
      Gbps: "0.0338",
      receive_times: [
        [100.05, 100.25, `${s.src}:${s.thread}:0`],
        [100.30, 100.50, `${s.src}:${s.thread}:1`],
      ],
      work_times: [
        [100.20, 100.25, `${s.src}:${s.thread}:0`],
        [100.45, 100.50, `${s.src}:${s.thread}:1`],
      ],
    }))
  );
}

const SINK_8820 = sinkJson([{ src: 0, thread: 0 }, { src: 1, thread: 0 }]);
const SINK_8821 = sinkJson([{ src: 0, thread: 1 }, { src: 1, thread: 1 }]);

function buildFakeRoot(): FakeDir {
  const root = new FakeDir("local-experiments");
  const exp = root.addDir("20260507_182640_maxbps_zstd_10k_buffered_comp_enc_all");
  const itr = exp.addDir("itr_0");
  itr.addFile("source__127.0.0.1_8210.log", SOURCE_LOG_8210);
  itr.addFile("source__127.0.0.1_8211.log", SOURCE_LOG_8211);
  itr.addFile("processing__127.0.0.1_8815.json", PROC_8815);
  itr.addFile("processing__127.0.0.1_8816.json", PROC_8816);
  itr.addFile("sink__127.0.0.1_8820.json", SINK_8820);
  itr.addFile("sink__127.0.0.1_8821.json", SINK_8821);
  return root;
}

describe("loadFromDirectory", () => {
  it("builds one experiment with one iteration containing 4 streams, all matched", async () => {
    const root = buildFakeRoot();
    // The function expects FileSystemDirectoryHandle. Cast through unknown — our fakes
    // implement the .entries() async-iterator and file-handle .getFile().text() shape we use.
    const experiments = await loadFromDirectory(root as unknown as FileSystemDirectoryHandle);
    expect(experiments).toHaveLength(1);
    const e = experiments[0];
    expect(e.dirName).toBe("20260507_182640_maxbps_zstd_10k_buffered_comp_enc_all");
    expect(e.bpsLabel).toBe("maxbps");
    expect(e.buffered).toBe(true);
    expect(e.compression).toBe("zstd");
    expect(e.encoded).toBe(true);
    expect(e.iterations).toHaveLength(1);

    const itr = e.iterations[0];
    expect(itr.iterationLabel).toBe("itr_0");
    expect(itr.streams).toHaveLength(4);

    // All streams should match: src=2, proc=2, sink=2
    for (const s of itr.streams) {
      expect(s.batchCounts.source).toBe(2);
      expect(s.batchCounts.processing).toBe(2);
      expect(s.batchCounts.sink).toBe(2);
      expect(s.batchCounts.match).toBe(true);
      expect(s.legacy).toBe(false);
    }

    // Stream keys are (0,0), (0,1), (1,0), (1,1)
    const keys = itr.streams.map((s) => `${s.sourceNodeId}-${s.threadId}`).sort();
    expect(keys).toEqual(["0-0", "0-1", "1-0", "1-1"]);
  });

  it("groups entries by node address", async () => {
    const root = buildFakeRoot();
    const [exp] = await loadFromDirectory(root as unknown as FileSystemDirectoryHandle);
    const itr = exp.iterations[0];
    expect(Object.keys(itr.sourcesByAddress).sort()).toEqual([
      "127.0.0.1:8210",
      "127.0.0.1:8211",
    ]);
    expect(Object.keys(itr.processingByAddress).sort()).toEqual([
      "127.0.0.1:8815",
      "127.0.0.1:8816",
    ]);
    expect(Object.keys(itr.sinksByAddress).sort()).toEqual([
      "127.0.0.1:8820",
      "127.0.0.1:8821",
    ]);
    expect(itr.processingByAddress["127.0.0.1:8815"]).toHaveLength(2);
    expect(itr.sinksByAddress["127.0.0.1:8820"]).toHaveLength(2);
  });

  it("computes iterationStartEpoch and iterationEndEpoch from min/max across roles", async () => {
    const root = buildFakeRoot();
    const [exp] = await loadFromDirectory(root as unknown as FileSystemDirectoryHandle);
    const itr = exp.iterations[0];
    expect(itr.iterationStartEpoch).toBeCloseTo(100.0);
    expect(itr.iterationEndEpoch).toBeCloseTo(100.5);
  });

  it("flags a stream as legacy when processing log lacks decoding/encoding/queue_wait", async () => {
    const root = new FakeDir("root");
    const exp = root.addDir("20260507_182640_maxbps_raw_10k_unbuffered_none_all");
    const itr = exp.addDir("itr_0");
    itr.addFile(
      "source__127.0.0.1_8210.log",
      `WM_LOG= {"thread": 0, "experiment_id": 0, "iteration_id": 0, "source_node_id": 0, "send_times": [[100.0, 100.1]], "total_bytes": 100, "start_time": 100.0, "end_time": 100.1, "gbps": "0", "mbps": "1"}\n`
    );
    itr.addFile(
      "processing__127.0.0.1_8815.json",
      JSON.stringify([
        {
          experiment_id: 0,
          iteration_id: 0,
          source_node_id: 0,
          thread_id: 0,
          input_bytes: 100,
          received_bytes: 95,
          start_time: 100.0,
          duration: 0.1,
          MBps: "0.95",
          Gbps: "0",
          receiving: 0.05,
          querying: 0.02,
          sending: 0.03,
          forward_times: [[100.05, 100.10]],
        },
      ])
    );
    itr.addFile(
      "sink__127.0.0.1_8820.json",
      JSON.stringify([
        {
          experiment_id: 0,
          iteration_id: 0,
          source_node_id: 0,
          thread_id: 0,
          received_bytes: 95,
          start_time: 100.05,
          end_time: 100.10,
          duration: 0.05,
          MBps: "1.9",
          Gbps: "0",
          receive_times: [[100.05, 100.10]],
          work_times: [[100.06, 100.10]],
        },
      ])
    );
    const [e] = await loadFromDirectory(root as unknown as FileSystemDirectoryHandle);
    const s = e.iterations[0].streams[0];
    expect(s.legacy).toBe(true);
    expect(s.batchCounts.match).toBe(true);
  });

  it("reads the results subfolder when the chosen folder has no runs of its own", async () => {
    const root = new FakeDir("scale-6-6-2-noextra");
    root.addFile("spec.json", "{}");
    const results = root.addDir("results");
    const exp = results.addDir("20260507_182640_maxbps_zstd_10k_buffered_comp_enc_all");
    const itr = exp.addDir("itr_0");
    itr.addFile("source__127.0.0.1_8210.log", SOURCE_LOG_8210);
    itr.addFile("sink__127.0.0.1_8820.json", SINK_8820);
    const seen: (string | undefined)[] = [];
    const experiments = await loadFromDirectory(
      root as unknown as FileSystemDirectoryHandle,
      (p) => seen.push(p.subfolder)
    );
    expect(experiments.map((e) => e.dirName)).toEqual([
      "20260507_182640_maxbps_zstd_10k_buffered_comp_enc_all",
    ]);
    expect(seen).toContain("results");
  });

  it("returns nothing when neither the folder nor results holds runs", async () => {
    const root = new FakeDir("empty");
    root.addDir("results").addFile("notes.txt", "x");
    expect(await loadFromDirectory(root as unknown as FileSystemDirectoryHandle)).toEqual([]);
  });
});
