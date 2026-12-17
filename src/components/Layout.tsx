import { useEffect } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  BarChart3,
  FolderOpen,
  ListTree,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  X,
  type LucideIcon,
} from "lucide-react";
import { useExperimentStore } from "../store/experiments";
import { useUi } from "../store/ui";
import { SidebarFolders } from "./SavedFolders";
import { Logo } from "./Logo";
import { folderTitle } from "../lib/savedFolders";

const linkBase = "flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors";

export function Layout() {
  const loading = useExperimentStore((s) => s.loading);
  const expCount = useExperimentStore((s) => s.experiments.length);
  const reset = useExperimentStore((s) => s.reset);
  const { sidebarCollapsed: collapsed, toggleSidebar, theme, toggleTheme } = useUi();
  const restore = useExperimentStore((s) => s.restore);
  const activeFolder = useExperimentStore((s) => s.savedFolders.find((f) => f.id === s.activeFolderId));
  const shownName = activeFolder ? folderTitle(activeFolder) : loading.rootName;
  const loaded = expCount > 0;

  // reopen the last folder from browser storage once on startup.
  useEffect(() => {
    void restore();
  }, [restore]);

  return (
    <div className="flex min-h-screen w-full">
      <aside
        className={`${collapsed ? "w-14" : "w-64"} shrink-0 border-r border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col transition-[width] duration-150 sticky top-0 h-screen`}
      >
        <div
          className={`flex items-center border-b border-[var(--color-border)] ${collapsed ? "justify-center py-4" : "justify-between px-4 py-4"}`}
        >
          {!collapsed && (
            <div className="min-w-0 flex items-center gap-2.5">
              <Logo size={32} />
              <div className="min-w-0">
                <div className="text-lg font-semibold leading-tight text-[var(--color-heading)]">WoolMilk</div>
                <div className="text-xs text-[var(--color-muted)]">experiment visualizer</div>
              </div>
            </div>
          )}
          <IconButton
            onClick={toggleSidebar}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            icon={collapsed ? PanelLeftOpen : PanelLeftClose}
          />
        </div>

        <nav className="px-2 py-4 flex flex-col gap-1 shrink-0">
          <NavItem to="/" end icon={FolderOpen} label="Open folder" collapsed={collapsed} />
          <NavItem
            to="/experiments"
            icon={ListTree}
            label="Experiments"
            collapsed={collapsed}
            disabled={!loaded}
            badge={loaded ? expCount : undefined}
          />
          <NavItem
            to="/charts"
            icon={BarChart3}
            label="Throughput charts"
            collapsed={collapsed}
            disabled={!loaded}
          />
        </nav>

        <SidebarFolders collapsed={collapsed} />

        <div
          className={`mt-auto shrink-0 p-3 border-t border-[var(--color-border)] text-xs text-[var(--color-muted)] flex flex-col gap-2 ${collapsed ? "items-center" : ""}`}
        >
          {loading.phase === "done" &&
            shownName &&
            (collapsed ? (
              <IconButton onClick={reset} title={`Close ${shownName}`} icon={X} />
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate text-[var(--color-text)]" title={shownName}>
                  Showing {shownName}
                </span>
                <button
                  onClick={reset}
                  title="Close folder"
                  className="ml-auto shrink-0 inline-flex items-center gap-1 hover:text-[var(--color-heading)]"
                >
                  <X size={12} /> Close
                </button>
              </div>
            ))}
          <IconButton
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            icon={theme === "dark" ? Sun : Moon}
            label={collapsed ? undefined : theme === "dark" ? "Light mode" : "Dark mode"}
          />
        </div>
      </aside>

      <main className="flex-1 min-w-0 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}

function NavItem({
  to,
  end,
  icon: Icon,
  label,
  collapsed,
  disabled,
  badge,
}: {
  to: string;
  end?: boolean;
  icon: LucideIcon;
  label: string;
  collapsed: boolean;
  disabled?: boolean;
  badge?: number;
}) {
  const layout = collapsed ? "justify-center" : "";
  if (disabled) {
    return (
      <span
        className={`${linkBase} ${layout} text-[var(--color-muted)] opacity-40 cursor-not-allowed`}
        title={`${label} — open a folder first`}
        aria-disabled="true"
      >
        <Icon size={16} />
        {!collapsed && label}
      </span>
    );
  }
  return (
    <NavLink
      to={to}
      end={end}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `${linkBase} ${layout} hover:bg-[var(--color-surface-2)] ${
          isActive ? "bg-[var(--color-accent-soft)] text-[var(--color-heading)]" : "text-[var(--color-muted)]"
        }`
      }
    >
      <Icon size={16} />
      {!collapsed && label}
      {!collapsed && badge !== undefined && <span className="ml-auto text-xs opacity-70">{badge}</span>}
    </NavLink>
  );
}

function IconButton({
  onClick,
  title,
  icon: Icon,
  label,
}: {
  onClick: () => void;
  title: string;
  icon: LucideIcon;
  label?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      className="inline-flex items-center gap-2 p-1.5 rounded-md text-[var(--color-muted)] hover:text-[var(--color-heading)] hover:bg-[var(--color-surface-2)]"
    >
      <Icon size={16} />
      {label && <span className="text-xs">{label}</span>}
    </button>
  );
}
