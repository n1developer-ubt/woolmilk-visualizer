import { NavLink, Outlet } from "react-router-dom";
import { BarChart3, FolderOpen, ListTree, Network, RefreshCw } from "lucide-react";
import { useExperimentStore } from "../store/experiments";

const linkBase =
  "flex items-center gap-2 px-3 py-2 rounded-md text-sm hover:bg-[var(--color-surface-2)] transition-colors";

export function Layout() {
  const loading = useExperimentStore((s) => s.loading);
  const expCount = useExperimentStore((s) => s.experiments.length);
  const reset = useExperimentStore((s) => s.reset);

  return (
    <div className="flex min-h-screen w-full">
      <aside className="w-64 shrink-0 border-r border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col">
        <div className="px-4 py-5 border-b border-[var(--color-border)]">
          <div className="text-lg font-semibold text-white">WoolMilk</div>
          <div className="text-xs text-[var(--color-muted)]">experiment visualizer</div>
        </div>

        <nav className="px-2 py-4 flex flex-col gap-1">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `${linkBase} ${isActive ? "bg-[var(--color-accent-soft)] text-white" : "text-[var(--color-muted)]"}`
            }
          >
            <FolderOpen size={16} /> Open folder
          </NavLink>
          <NavLink
            to="/experiments"
            className={({ isActive }) =>
              `${linkBase} ${isActive ? "bg-[var(--color-accent-soft)] text-white" : "text-[var(--color-muted)]"}`
            }
          >
            <ListTree size={16} /> Experiments {expCount > 0 && <span className="ml-auto text-xs opacity-70">{expCount}</span>}
          </NavLink>
          <NavLink
            to="/charts"
            className={({ isActive }) =>
              `${linkBase} ${isActive ? "bg-[var(--color-accent-soft)] text-white" : "text-[var(--color-muted)]"}`
            }
          >
            <BarChart3 size={16} /> Throughput charts
          </NavLink>
          <NavLink
            to="/config"
            className={({ isActive }) =>
              `${linkBase} ${isActive ? "bg-[var(--color-accent-soft)] text-white" : "text-[var(--color-muted)]"}`
            }
          >
            <Network size={16} /> Config creator
          </NavLink>
        </nav>

        <div className="mt-auto p-3 border-t border-[var(--color-border)] text-xs text-[var(--color-muted)] flex flex-col gap-2">
          {loading.rootName ? (
            <div>
              <div className="truncate text-[var(--color-text)]" title={loading.rootName}>
                {loading.rootName}
              </div>
              <div className="opacity-70">phase: {loading.phase}</div>
            </div>
          ) : (
            <div>No folder loaded</div>
          )}
          {loading.phase === "done" && (
            <button
              onClick={reset}
              className="flex items-center gap-1 text-xs text-[var(--color-muted)] hover:text-white"
            >
              <RefreshCw size={12} /> Clear
            </button>
          )}
        </div>
      </aside>

      <main className="flex-1 min-w-0 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}
