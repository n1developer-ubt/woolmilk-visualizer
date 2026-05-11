import { describe, it, expect } from "vitest";
import { parseProcessingJson } from "./processingJson";

const NEW_FORMAT = JSON.stringify([
  {
    experiment_id: 7,
    iteration_id: 0,
    source_node_id: 0,
    thread_id: 0,
    input_bytes: 1000,
    output_bytes: 800,
    input_rows: 10000,
    output_rows: 7300,
    filtered_ratio: 0.2,
    filtered_ratio_rows: 0.27,
    start_time: 100.0,
    end_time: 101.0,
    total_time: 1.0,
    duration: 1.0,
    MBps: "1.23",
    Gbps: "0.0098",
    receiving: 0.4,
    decoding: 0.05,
    querying: 0.1,
    encoding: 0.05,
    sending: 0.3,
    queue_wait: 0.02,
    forward_times: [
      [100.01, 100.20, "0:0:0", 800],
      [100.30, 100.45, "0:0:1", 750],
    ],
  },
]);

const LEGACY_FORMAT = JSON.stringify([
  {
    experiment_id: 7,
    iteration_id: 0,
    source_node_id: 0,
    thread_id: 0,
    input_bytes: 0,
    received_bytes: 500,
    start_time: 200.0,
    duration: 2.0,
    MBps: "0.50",
    Gbps: "0.0040",
    receiving: 0.5,
    querying: 0.5,
    sending: 1.0,
    forward_times: [
      [200.0, 200.1],
      [200.1, 200.2],
    ],
  },
]);

describe("parseProcessingJson", () => {
  it("parses the post-batch_id format with all stage fields", () => {
    const entries = parseProcessingJson(NEW_FORMAT, "processing__127.0.0.1_8815.json", "p");
    expect(entries).toHaveLength(1);
    const e = entries[0];
    expect(e.sourceNodeId).toBe(0);
    expect(e.threadId).toBe(0);
    expect(e.inputBytes).toBe(1000);
    expect(e.outputBytes).toBe(800);
    expect(e.inputRows).toBe(10000);
    expect(e.outputRows).toBe(7300);
    expect(e.filteredRatio).toBeCloseTo(0.2);
    expect(e.filteredRatioRows).toBeCloseTo(0.27);
    expect(e.totalTime).toBeCloseTo(1.0);
    expect(e.endTime).toBeCloseTo(101.0);
    expect(e.receiving).toBeCloseTo(0.4);
    expect(e.decoding).toBeCloseTo(0.05);
    expect(e.querying).toBeCloseTo(0.1);
    expect(e.encoding).toBeCloseTo(0.05);
    expect(e.sending).toBeCloseTo(0.3);
    expect(e.queueWait).toBeCloseTo(0.02);
    expect(e.forwardTimes).toHaveLength(2);
    expect(e.forwardTimes[0][2]).toBe("0:0:0");
    expect(e.forwardTimes[0][3]).toBe(800);
    expect(e.forwardTimes[1][2]).toBe("0:0:1");
    expect(e.forwardTimes[1][3]).toBe(750);
    expect(e.mbps).toBeCloseTo(1.23);
    expect(e.gbps).toBeCloseTo(0.0098);
    expect(e.nodeAddress).toBe("127.0.0.1:8815");
  });

  it("falls back to received_bytes for outputBytes on legacy logs", () => {
    const entries = parseProcessingJson(LEGACY_FORMAT, "processing__127.0.0.1_8815.json", "p");
    const e = entries[0];
    expect(e.outputBytes).toBe(500);
    expect(e.totalTime).toBeCloseTo(2.0);
    expect(e.endTime).toBeCloseTo(202.0);
    expect(e.decoding).toBeUndefined();
    expect(e.encoding).toBeUndefined();
    expect(e.queueWait).toBeUndefined();
    expect(e.inputRows).toBeUndefined();
    expect(e.outputRows).toBeUndefined();
    expect(e.filteredRatioRows).toBeUndefined();
    expect(e.forwardTimes[0][2]).toBeNull();
    expect(e.forwardTimes[0][3]).toBeNull();
  });

  it("returns empty array on malformed JSON", () => {
    expect(parseProcessingJson("not json", "processing__127.0.0.1_8815.json", "p")).toEqual([]);
    expect(parseProcessingJson("{}", "processing__127.0.0.1_8815.json", "p")).toEqual([]);
  });
});
