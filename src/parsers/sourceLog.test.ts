import { describe, it, expect } from "vitest";
import { parseSourceLog } from "./sourceLog";

const SAMPLE_LOG = `
====================
 WoolMilk Source Node Parameters
====================
Streaming data...
SEND_TIME: 1778170359.579301
WM_LOG= {"thread": 0, "experiment_id": 7, "iteration_id": 0, "source_node_id": 5, "send_times": [[100.0, 100.1, "5:0:0", 4200], [100.2, 100.3, "5:0:1", 4100]], "total_bytes": 1234567, "start_time": 100.0, "end_time": 100.3, "gbps": "0.0123", "mbps": "1.50"}
extra noise
WM_LOG= {"thread": 1, "experiment_id": 7, "iteration_id": 0, "source_node_id": 5, "send_times": [[200.0, 200.5]], "total_bytes": 7777, "start_time": 200.0, "end_time": 200.5, "gbps": "0.04", "mbps": "5.00"}
malformed: WM_LOG= not valid json
WM_LOG= {"thread": 99, "experiment_id": null, "iteration_id": null, "source_node_id": null, "send_times": [], "total_bytes": 0, "start_time": 0, "end_time": 0, "gbps": "0", "mbps": "0"}
`;

describe("parseSourceLog", () => {
  it("extracts only WM_LOG= JSON lines and skips malformed ones", () => {
    const entries = parseSourceLog(SAMPLE_LOG, "source__127.0.0.1_8210.log", "exp/itr_0/source__127.0.0.1_8210.log");
    expect(entries).toHaveLength(3);
  });

  it("preserves batch_id and batch_bytes when present in the 4-tuple", () => {
    const entries = parseSourceLog(SAMPLE_LOG, "source__127.0.0.1_8210.log", "p");
    const t0 = entries[0];
    expect(t0.thread).toBe(0);
    expect(t0.sourceNodeId).toBe(5);
    expect(t0.totalBytes).toBe(1234567);
    expect(t0.sendTimes).toHaveLength(2);
    expect(t0.sendTimes[0][0]).toBeCloseTo(100.0);
    expect(t0.sendTimes[0][1]).toBeCloseTo(100.1);
    expect(t0.sendTimes[0][2]).toBe("5:0:0");
    expect(t0.sendTimes[0][3]).toBe(4200);
    expect(t0.sendTimes[1][2]).toBe("5:0:1");
    expect(t0.sendTimes[1][3]).toBe(4100);
  });

  it("treats missing batch_id and bytes as null on legacy 2-tuples", () => {
    const entries = parseSourceLog(SAMPLE_LOG, "source__127.0.0.1_8210.log", "p");
    expect(entries[1].sendTimes[0][2]).toBeNull();
    expect(entries[1].sendTimes[0][3]).toBeNull();
  });

  it("parses mbps/gbps numbers from string values", () => {
    const entries = parseSourceLog(SAMPLE_LOG, "source__127.0.0.1_8210.log", "p");
    expect(entries[0].mbps).toBeCloseTo(1.5);
    expect(entries[0].gbps).toBeCloseTo(0.0123);
  });

  it("derives nodeAddress from filename", () => {
    const entries = parseSourceLog(SAMPLE_LOG, "source__127.0.0.1_8210.log", "p");
    expect(entries[0].nodeAddress).toBe("127.0.0.1:8210");
  });
});
