/** rounded toggle pill shared by the list filters and the chart controls. */
export function FilterPill({
  active,
  onClick,
  children,
  count,
  title,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  count?: number;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-sm transition-colors ${
        active
          ? "bg-[var(--color-accent)] border-[var(--color-accent)] text-white"
          : "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-accent)]"
      }`}
    >
      {children}
      {count !== undefined && (
        <span className={`text-xs tabular-nums ${active ? "text-white/75" : "text-[var(--color-muted)]"}`}>
          {count}
        </span>
      )}
    </button>
  );
}

/** small heading above a row of pills. */
export function PillGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-[var(--color-muted)]">{label}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
