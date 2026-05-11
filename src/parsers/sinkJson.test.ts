import { describe, it, expect } from "vitest";
import { parseSinkJson } from "./sinkJson";

const SINK_NEW = JSON.stringify([
  {
    experiment_id: 7,
    iteration_id: 0,
    source_node_id: 0,
    thread_id: 0,
    received_bytes: 800,
    start_time: 100.0,
    end_time: 101.0,
    duration: 1.0,
    MBps: "0.80",
    Gbps: "0.0064",
    receive_times: [
      [100.0, 100.10, "0:0:0", 800],
      [100.10, 100.20, "0:0:1", 760],
    ],
    work_times: [
      [100.05, 100.10, "0:0:0", 800],
      [100.15, 100.20, "0:0:1", 760],
    ],
  },
  {
    experiment_id: 7,
    iteration_id: 0,
    source_node_id: 1,
    thread_id: 0,
    received_bytes: 800,
    start_time: 100.0,
    end_time: 101.0,
    duration: 1.0,
    MBps: "0.80",
    Gbps: "0.0064",
    receive_times: [[100.0, 100.20, "1:0:0", 800]],
    work_times: [[100.10, 100.20, "1:0:0", 800]],
  },
]);

const SINK_LEGACY = JSON.stringify([
  {
    experiment_id: null,
    iteration_id: null,
    source_node_id: 0,
    thread_id: 0,
    received_bytes: 100,
    start_time: 1.0,
    end_time: 2.0,
    duration: 1.0,
    MBps: "0.10",
    Gbps: "0.0008",
    receive_times: [[1.0, 1.5]],
    work_times: [[1.4, 1.5]],
  },
]);

describe("parseSinkJson", () => {
  it("parses both stream entries with batch_id and batch_bytes", () => {
    const entries = parseSinkJson(SINK_NEW, "sink__127.0.0.1_8820.json", "p");
    expect(entries).toHaveLength(2);
    expect(entries[0].sourceNodeId).toBe(0);
    expect(entries[1].sourceNodeId).toBe(1);
    expect(entries[0].receiveTimes[0][2]).toBe("0:0:0");
    expect(entries[0].receiveTimes[0][3]).toBe(800);
    expect(entries[0].receiveTimes[1][2]).toBe("0:0:1");
    expect(entries[0].receiveTimes[1][3]).toBe(760);
    expect(entries[0].workTimes[0][2]).toBe("0:0:0");
    expect(entries[0].workTimes[0][3]).toBe(800);
    expect(entries[1].receiveTimes[0][2]).toBe("1:0:0");
    expect(entries[1].receiveTimes[0][3]).toBe(800);
    expect(entries[0].nodeAddress).toBe("127.0.0.1:8820");
  });

  it("treats missing batch_id and bytes as null on legacy logs", () => {
    const entries = parseSinkJson(SINK_LEGACY, "sink__127.0.0.1_8820.json", "p");
    expect(entries[0].receiveTimes[0][2]).toBeNull();
    expect(entries[0].receiveTimes[0][3]).toBeNull();
    expect(entries[0].workTimes[0][2]).toBeNull();
    expect(entries[0].workTimes[0][3]).toBeNull();
  });

  it("returns empty for malformed input", () => {
    expect(parseSinkJson("not json", "sink__127.0.0.1_8820.json", "p")).toEqual([]);
    expect(parseSinkJson("{}", "sink__127.0.0.1_8820.json", "p")).toEqual([]);
  });
});
