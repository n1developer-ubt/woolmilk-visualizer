import { useLocation, useNavigate } from "react-router-dom";
import { Folder, Loader2, Pencil, RefreshCw, X } from "lucide-react";
import { useExperimentStore } from "../store/experiments";
import { folderTitle, type SavedFolder } from "../lib/savedFolders";

/** stay on the charts page when switching folders; anything else (home, a run's detail) goes to the list. */
function pageAfterSwitch(pathname: string): string {
  return pathname === "/charts" ? "/charts" : "/experiments";
}

/** open / refresh / rename / forget, shared by the sidebar and the home page. */
function useFolderActions() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const openSaved = useExperimentStore((s) => s.openSaved);
  const refreshSaved = useExperimentStore((s) => s.refreshSaved);
  const removeSaved = useExperimentStore((s) => s.removeSaved);
  const renameSaved = useExperimentStore((s) => s.renameSaved);

  return {
    open: async (f: SavedFolder) => {
      if (await openSaved(f.id)) navigate(pageAfterSwitch(pathname));
    },
    refresh: async (f: SavedFolder) => {
      if (!f.handle) return;
      if (await refreshSaved(f.id)) navigate(pageAfterSwitch(pathname));
      else window.alert(`Could not read “${f.name}”. Allow access when the browser asks, or open the folder again.`);
    },
    rename: async (f: SavedFolder) => {
      const label = window.prompt("Name shown for this folder", folderTitle(f));
      if (label !== null) await renameSaved(f.id, label);
    },
    remove: async (f: SavedFolder) => {
      if (window.confirm(`Remove “${folderTitle(f)}” from this list? Files on disk are not touched.`))
        await removeSaved(f.id);
    },
  };
}

function useBusyName() {
  const loading = useExperimentStore((s) => s.loading);
  return loading.phase === "reading" || loading.phase === "parsing" ? loading.rootName : null;
}

function ActionButton({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="p-1 rounded text-[var(--color-muted)] hover:text-[var(--color-heading)] hover:bg-[var(--color-surface-2)]"
    >
      {children}
    </button>
  );
}

/** saved-folder list in the sidebar; icons with tooltips when collapsed. */
export function SidebarFolders({ collapsed }: { collapsed: boolean }) {
  const folders = useExperimentStore((s) => s.savedFolders);
  const activeId = useExperimentStore((s) => s.activeFolderId);
  const busyName = useBusyName();
  const actions = useFolderActions();

  if (folders.length === 0) return null;

  return (
    <div className="px-2 pb-2 flex flex-col gap-1 min-h-0">
      {collapsed ? (
        <div className="mx-2 mb-1 border-t border-[var(--color-border)]" />
      ) : (
        <div className="px-3 pt-1 pb-1 text-xs font-medium text-[var(--color-muted)]">Saved folders</div>
      )}
      <div className="flex flex-col gap-0.5 overflow-y-auto">
        {folders.map((f) => {
          const active = f.id === activeId;
          const busy = busyName === f.name;
          const Icon = busy ? Loader2 : Folder;
          return (
            <div
              key={f.id}
              role="button"
              tabIndex={0}
              onClick={() => actions.open(f)}
              onKeyDown={(e) => e.key === "Enter" && actions.open(f)}
              title={collapsed ? `${folderTitle(f)} · ${f.experimentCount} runs` : undefined}
              className={`group flex items-center gap-2 rounded-md text-sm cursor-pointer transition-colors ${
                collapsed ? "justify-center py-2" : "px-3 py-1.5"
              } ${
                active
                  ? "bg-[var(--color-accent-soft)] text-[var(--color-heading)]"
                  : "text-[var(--color-muted)] hover:bg-[var(--color-surface-2)]"
              }`}
            >
              <Icon size={16} className={`shrink-0 ${busy ? "animate-spin" : ""}`} />
              {!collapsed && (
                <>
                  <div className="min-w-0 flex-1">
                    <div className="truncate" title={f.label ? `${f.label} (${f.name})` : f.name}>
                      {folderTitle(f)}
                    </div>
                    <div className="text-xs opacity-70 truncate">
                      {f.experimentCount} runs
                    </div>
                  </div>
                  <div className="hidden group-hover:flex items-center">
                    <ActionButton title="Rename" onClick={() => actions.rename(f)}>
                      <Pencil size={12} />
                    </ActionButton>
                    {f.handle && (
                      <ActionButton title="Re-read from disk" onClick={() => actions.refresh(f)}>
                        <RefreshCw size={12} />
                      </ActionButton>
                    )}
                    <ActionButton title="Remove from list" onClick={() => actions.remove(f)}>
                      <X size={12} />
                    </ActionButton>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** cards under the drop zone on the home page. */
export function RecentFolders() {
  const folders = useExperimentStore((s) => s.savedFolders);
  const activeId = useExperimentStore((s) => s.activeFolderId);
  const busyName = useBusyName();
  const actions = useFolderActions();

  if (folders.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium text-[var(--color-muted)]">Recent folders</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {folders.map((f) => {
          const busy = busyName === f.name;
          return (
            <div
              key={f.id}
              role="button"
              tabIndex={0}
              onClick={() => actions.open(f)}
              onKeyDown={(e) => e.key === "Enter" && actions.open(f)}
              className={`group rounded-xl border p-4 flex items-start gap-3 cursor-pointer transition-colors bg-[var(--color-surface)] ${
                f.id === activeId
                  ? "border-[var(--color-accent)]"
                  : "border-[var(--color-border)] hover:border-[var(--color-accent)]"
              }`}
            >
              <div className="h-10 w-10 shrink-0 rounded-lg bg-[var(--color-accent-soft)] flex items-center justify-center">
                {busy ? (
                  <Loader2 size={18} className="animate-spin text-[var(--color-accent)]" />
                ) : (
                  <Folder size={18} className="text-[var(--color-accent)]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-medium text-[var(--color-heading)] truncate">{folderTitle(f)}</div>
                {f.label && <div className="text-xs text-[var(--color-muted)] truncate">{f.name}</div>}
                <div className="text-xs text-[var(--color-muted)] mt-1">
                  {f.experimentCount} runs · {f.iterationCount} iterations
                </div>
              </div>
              <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                <ActionButton title="Rename" onClick={() => actions.rename(f)}>
                  <Pencil size={14} />
                </ActionButton>
                {f.handle && (
                  <ActionButton title="Re-read from disk" onClick={() => actions.refresh(f)}>
                    <RefreshCw size={14} />
                  </ActionButton>
                )}
                <ActionButton title="Remove from list" onClick={() => actions.remove(f)}>
                  <X size={14} />
                </ActionButton>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
