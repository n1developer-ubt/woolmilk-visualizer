import { Plus, Trash2 } from "lucide-react";
import type { RemoteServerConfig } from "../../types/configs";

interface Props {
  servers: Record<string, RemoteServerConfig>;
  onChange: (next: Record<string, RemoteServerConfig>) => void;
}

const inputCls =
  "rounded bg-[var(--color-surface-2)] border border-[var(--color-border)] px-2 py-1 text-xs text-white focus:border-[var(--color-accent)] outline-none";

// sensible defaults matching woolmilk picocluster deployments
const DEFAULT_SERVER: RemoteServerConfig = {
  username: "picocluster",
  base_dir: "/home/picocluster/woolmilk/woolmilk",
  python_env: "/home/picocluster/woolmilk/venv",
  ssh_port: 22,
};

export function RemoteServersPanel({ servers, onChange }: Props) {
  const entries = Object.entries(servers);

  const add = () => {
    let host = "host";
    let n = 1;
    while (servers[host]) host = `host${n++}`;
    onChange({ ...servers, [host]: { ...DEFAULT_SERVER } });
  };

  const remove = (host: string) => {
    const next = { ...servers };
    delete next[host];
    onChange(next);
  };

  const rename = (oldHost: string, newHost: string) => {
    if (!newHost || newHost === oldHost || servers[newHost]) return;
    const next: Record<string, RemoteServerConfig> = {};
    for (const [k, v] of Object.entries(servers)) next[k === oldHost ? newHost : k] = v;
    onChange(next);
  };

  const setField = (host: string, patch: Partial<RemoteServerConfig>) =>
    onChange({ ...servers, [host]: { ...servers[host], ...patch } });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-white">Remote servers ({entries.length})</h3>
        <button onClick={add} className="text-[var(--color-accent)] hover:opacity-80 flex items-center gap-1 text-xs">
          <Plus size={13} /> add server
        </button>
      </div>

      {entries.length === 0 && (
        <p className="text-xs text-[var(--color-muted)]">Optional. Exported under <code>config.remote_servers</code> for remote deployments.</p>
      )}

      {entries.map(([host, cfg]) => (
        <div key={host} className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-3 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <input
              defaultValue={host}
              onBlur={(e) => rename(host, e.target.value.trim())}
              className={inputCls + " flex-1 font-mono"}
              title="hostname / key (blur to apply)"
            />
            <button onClick={() => remove(host)} className="text-[var(--color-muted)] hover:text-[var(--color-bad)]">
              <Trash2 size={14} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="username" value={cfg.username} onChange={(v) => setField(host, { username: v })} />
            <Field label="python_env" value={cfg.python_env} onChange={(v) => setField(host, { python_env: v })} />
            <Field label="base_dir" value={cfg.base_dir} onChange={(v) => setField(host, { base_dir: v })} />
            <Field label="ssh_host (opt)" value={cfg.ssh_host ?? ""} onChange={(v) => setField(host, { ssh_host: v || undefined })} />
            <Field label="ssh_port (opt)" value={cfg.ssh_port?.toString() ?? ""} onChange={(v) => setField(host, { ssh_port: v ? Number(v) : undefined })} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 min-w-0">
      <span className="text-xs text-[var(--color-muted)]">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    </label>
  );
}
