import { describe, it, expect } from "vitest";
import { nodeAddressFromFileName } from "./nodeAddress";

describe("nodeAddressFromFileName", () => {
  it("parses processing/sink JSON filenames", () => {
    expect(nodeAddressFromFileName("processing__127.0.0.1_8815.json")).toBe("127.0.0.1:8815");
    expect(nodeAddressFromFileName("sink__127.0.0.1_8820.json")).toBe("127.0.0.1:8820");
  });

  it("parses source log filenames", () => {
    expect(nodeAddressFromFileName("source__127.0.0.1_8210.log")).toBe("127.0.0.1:8210");
  });

  it("handles remote IPs with multi-digit ports", () => {
    expect(nodeAddressFromFileName("processing__192.168.2.63_8815.json")).toBe("192.168.2.63:8815");
  });

  it("falls back to base name when no separator", () => {
    expect(nodeAddressFromFileName("foo.json")).toBe("foo");
  });
});
