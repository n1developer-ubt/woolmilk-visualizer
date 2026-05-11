import { ArrowRight } from "lucide-react";
import type {
  BenchmarkConfig,
  ClusterConfig,
  SourceNodeConfig,
  ProcessingNodeConfig,
  SinkNodeConfig,
} from "../types/configs";
import { deriveOptMode } from "../types/configs";

interface Props {
  cluster?: ClusterConfig | null;
  benchmark?: BenchmarkConfig | null;
}

export function ConfigPreview({ cluster, benchmark }: Props) {
  if (!cluster && !benchmark) return null;

  const sources = cluster?.source_nodes?.length
    ? cluster.source_nodes
    : benchmark?.source_nodes ?? [];
  const processings = cluster?.processing_nodes ?? [];
  const sinks = cluster?.sink_nodes ?? [];
  const referenceProcessings =
    benchmark?.cluster_nodes?.filter((n) => n.node_type === "processing") ?? [];
  const referenceSinks = benchmark?.cluster_nodes?.filter((n) => n.node_type === "sink") ?? [];

  return (
    <div className="flex flex-col gap-6">
      <ClusterTopology
        sources={sources}
        processings={processings}
        sinks={sinks}
        referenceProcessings={referenceProcessings}
        referenceSinks={referenceSinks}
      />

      <StreamFlow
        sources={sources}
        processings={processings}
        sinks={sinks}
        referenceProcessings={referenceProcessings}
        referenceSinks={referenceSinks}
      />

      {benchmark && benchmark.source_nodes_experiments.length > 0 && (
        <ExperimentMatrix benchmark={benchmark} />
      )}
    </div>
  );
}

function ClusterTopology({
  sources,
  processings,
  sinks,
  referenceProcessings,
  referenceSinks,
}: {
  sources: SourceNodeConfig[];
  processings: ProcessingNodeConfig[];
  sinks: SinkNodeConfig[];
  referenceProcessings: { server_address: string }[];
  referenceSinks: { server_address: string }[];
}) {
  const procDisplay =
    processings.length > 0
      ? processings.map((p) => ({
          server_address: p.server_address,
          forward_node: p.forward_node,
          query: p.query,
          inferred: false,
        }))
      : referenceProcessings.map((p) => ({
          server_address: p.server_address,
          forward_node: undefined as string | undefined,
          query: undefined as string | undefined,
          inferred: true,
        }));

  const sinkDisplay =
    sinks.length > 0
      ? sinks.map((s) => ({
          server_address: s.server_address,
          result_folder: s.result_folder,
          inferred: false,
        }))
      : referenceSinks.map((s) => ({
          server_address: s.server_address,
          result_folder: undefined as string | undefined,
          inferred: true,
        }));

  if (sources.length === 0 && procDisplay.length === 0 && sinkDisplay.length === 0) return null;

  return (
    <section className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <h3 className="text-sm font-medium text-white mb-3">Topology</h3>
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr] gap-3 items-start">
        <Column title={`Sources (${sources.length})`}>
          {sources.map((s, i) => (
            <NodeCard key={i} address={s.server_address ?? `${s.deployment_server ?? "?"}:?`}>
              <KV k="stream" v={s.stream} />
              <KV k="overall" v={s.overall_tuples?.toLocaleString() ?? "—"} />
              <KV k="batch" v={s.tuples_per_batch?.toLocaleString() ?? "—"} />
              <KV k="→ procs" v={s.processing_nodes?.join(", ") ?? "—"} mono />
            </NodeCard>
          ))}
          {sources.length === 0 && <Empty />}
        </Column>

        <ArrowCol />

        <Column title={`Processing (${procDisplay.length})`}>
          {procDisplay.map((p, i) => (
            <NodeCard key={i} address={p.server_address}>
              {p.forward_node ? <KV k="→ sink" v={p.forward_node} mono /> : null}
              {p.query ? <KV k="query" v={p.query} mono /> : null}
              {p.inferred && (
                <span className="text-xs text-[var(--color-muted)]">
                  (referenced by benchmark)
                </span>
              )}
            </NodeCard>
          ))}
          {procDisplay.length === 0 && <Empty />}
        </Column>

        <ArrowCol />

        <Column title={`Sinks (${sinkDisplay.length})`}>
          {sinkDisplay.map((s, i) => (
            <NodeCard key={i} address={s.server_address}>
              {s.result_folder ? <KV k="result_folder" v={s.result_folder} mono /> : null}
              {s.inferred && !s.result_folder && (
                <span className="text-xs text-[var(--color-muted)]">
                  (referenced by benchmark)
                </span>
              )}
            </NodeCard>
          ))}
          {sinkDisplay.length === 0 && <Empty />}
        </Column>
      </div>
    </section>
  );
}

interface FlowEdge {
  fromAddr: string;
  fromThread: number;
  fromSourceIdx: number;
  procAddr: string;
  sinkAddr: string;
}

function buildFlow(
  sources: SourceNodeConfig[],
  processings: ProcessingNodeConfig[],
  referenceProcessings: { server_address: string }[],
  referenceSinks: { server_address: string }[]
): FlowEdge[] {
  const procToSink = new Map<string, string>();
  if (processings.length > 0) {
    for (const p of processings) procToSink.set(p.server_address, p.forward_node);
  } else {
    referenceProcessings.forEach((p, i) => {
      const sink = referenceSinks[i]?.server_address;
      if (sink) procToSink.set(p.server_address, sink);
    });
  }

  const edges: FlowEdge[] = [];
  sources.forEach((s, sIdx) => {
    const fromAddr = s.server_address ?? `${s.deployment_server ?? "?"}:?`;
    s.processing_nodes.forEach((procAddr, threadId) => {
      const sinkAddr = procToSink.get(procAddr) ?? "?";
      edges.push({
        fromAddr,
        fromThread: threadId,
        fromSourceIdx: sIdx,
        procAddr,
        sinkAddr,
      });
    });
  });
  return edges;
}

function StreamFlow({
  sources,
  processings,
  sinks,
  referenceProcessings,
  referenceSinks,
}: {
  sources: SourceNodeConfig[];
  processings: ProcessingNodeConfig[];
  sinks: SinkNodeConfig[];
  referenceProcessings: { server_address: string }[];
  referenceSinks: { server_address: string }[];
}) {
  if (sources.length === 0) return null;
  const knownSinks = new Set(sinks.map((s) => s.server_address));
  for (const r of referenceSinks) knownSinks.add(r.server_address);

  const edges = buildFlow(sources, processings, referenceProcessings, referenceSinks);
  if (edges.length === 0) return null;

  return (
    <section className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <h3 className="text-sm font-medium text-white mb-3">
        Stream flow ({edges.length} streams)
      </h3>
      <div className="overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs">
            <tr className="text-[var(--color-muted)] border-b border-[var(--color-border)]">
              <th className="py-2 px-3 font-medium">Source</th>
              <th className="py-2 px-3 font-medium">Thread</th>
              <th className="py-2 px-3 font-medium"></th>
              <th className="py-2 px-3 font-medium">Processing</th>
              <th className="py-2 px-3 font-medium"></th>
              <th className="py-2 px-3 font-medium">Sink</th>
            </tr>
          </thead>
          <tbody>
            {edges.map((e, i) => (
              <tr key={i} className="border-b border-[var(--color-border)] last:border-0 font-mono">
                <td className="py-1.5 px-3 text-white">{e.fromAddr}</td>
                <td className="py-1.5 px-3 text-[var(--color-muted)]">t{e.fromThread}</td>
                <td className="py-1.5 px-3 text-[var(--color-muted)]">
                  <ArrowRight size={12} />
                </td>
                <td className="py-1.5 px-3 text-white">{e.procAddr}</td>
                <td className="py-1.5 px-3 text-[var(--color-muted)]">
                  <ArrowRight size={12} />
                </td>
                <td
                  className={`py-1.5 px-3 ${
                    e.sinkAddr === "?" ? "text-[var(--color-warn)]" : "text-white"
                  }`}
                >
                  {e.sinkAddr}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[var(--color-muted)] mt-3">
        One row per source-thread → processing → sink path. The forwarding mapping comes from{" "}
        <code>processing_nodes[i].forward_node</code> when a cluster config is loaded; otherwise
        positional from the benchmark <code>cluster_nodes</code>.
      </p>
    </section>
  );
}

function ExperimentMatrix({ benchmark }: { benchmark: BenchmarkConfig }) {
  const exps = benchmark.source_nodes_experiments;
  return (
    <section className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <h3 className="text-sm font-medium text-white mb-3">
        Benchmark experiments ({exps.length})
      </h3>
      <div className="overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-left">
            <tr className="text-[var(--color-muted)] border-b border-[var(--color-border)]">
              <th className="py-2 px-3 font-medium">Name</th>
              <th className="py-2 px-3 font-medium">Sources</th>
              <th className="py-2 px-3 font-medium">Iterations</th>
              <th className="py-2 px-3 font-medium">bps</th>
              <th className="py-2 px-3 font-medium">Buffered</th>
              <th className="py-2 px-3 font-medium">Compression</th>
              <th className="py-2 px-3 font-medium">Dict encoding</th>
              <th className="py-2 px-3 font-medium">Opt mode</th>
            </tr>
          </thead>
          <tbody>
            {exps.map((e, i) => {
              const p = e.overridden_params?.[0] ?? {};
              return (
                <tr key={i} className="border-b border-[var(--color-border)] last:border-0">
                  <td className="py-2 px-3 text-white">{e.name}</td>
                  <td className="py-2 px-3 text-[var(--color-muted)]">
                    {e.included_nodes?.join(",") ?? "—"}
                  </td>
                  <td className="py-2 px-3">{e.iterations}</td>
                  <td className="py-2 px-3">{p.batches_per_second ?? "max"}</td>
                  <td className="py-2 px-3">{p.use_buffering ? "yes" : "no"}</td>
                  <td className="py-2 px-3">{p.use_compression ? "yes" : "no"}</td>
                  <td className="py-2 px-3">{p.use_dictionary_encoding ? "yes" : "no"}</td>
                  <td className="py-2 px-3 text-[var(--color-accent)]">{deriveOptMode(p)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div className="text-xs uppercase tracking-wide text-[var(--color-muted)]">{title}</div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

function ArrowCol() {
  return (
    <div className="hidden md:flex items-center justify-center text-[var(--color-muted)] pt-8">
      <ArrowRight size={18} />
    </div>
  );
}

function NodeCard({ address, children }: { address: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] p-3">
      <div className="text-sm font-mono text-white truncate" title={address}>
        {address}
      </div>
      <div className="flex flex-col gap-0.5 mt-1">{children}</div>
    </div>
  );
}

function KV({ k, v, mono = false }: { k: string; v: string | number; mono?: boolean }) {
  return (
    <div className="flex gap-2 text-xs min-w-0">
      <span className="text-[var(--color-muted)] shrink-0">{k}:</span>
      <span
        className={`${mono ? "font-mono" : ""} text-[var(--color-text)] truncate`}
        title={String(v)}
      >
        {v}
      </span>
    </div>
  );
}

function Empty() {
  return <div className="text-xs text-[var(--color-muted)]">none</div>;
}
