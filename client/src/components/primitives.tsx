import type { MatchStatus } from "@shared/types";

const STATUS_COLOR: Record<MatchStatus, string> = {
  pending: "bg-status-pending text-ink",
  accepted: "bg-status-accepted text-ink",
  in_progress: "bg-status-active text-ink",
  awaiting_results: "bg-status-pending text-ink",
  completed: "bg-status-completed text-ink",
  disputed: "bg-status-disputed text-ink",
  declined: "bg-status-declined text-ink",
  cancelled: "bg-status-cancelled text-ink",
};

export function StatusBadge({ status }: { status: MatchStatus }) {
  return (
    <span
      className={`relative inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] ${STATUS_COLOR[status]}`}
    >
      <span className="text-ink/70">▮</span>
      {status.replace(/_/g, " ")}
    </span>
  );
}

/** +12 in acid-green / -8 in orange, with a ▲ / ▼ glyph. */
export function RatingDelta({ delta }: { delta: number }) {
  if (delta === 0) return <span className="font-mono text-xs text-muted">—</span>;
  const up = delta > 0;
  return (
    <span
      className={`font-mono text-xs font-bold tracking-wider ${
        up ? "text-status-completed" : "text-status-disputed"
      }`}
    >
      {up ? "▲" : "▼"} {up ? "+" : ""}
      {delta}
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton border-2 border-line ${className}`} />;
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="text-accent">//</span>
      <span className="label">{children}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** Shared table-header cell (mono system-readout label). */
export function Th({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      className={`border-b-2 border-line px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.2em] text-muted ${className}`}
    >
      {children}
    </th>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 border-2 border-orange bg-orange/10 px-3 py-2 font-mono text-xs font-medium uppercase tracking-wider text-orange">
      <span aria-hidden>⚠</span>
      <span>{message}</span>
    </div>
  );
}

/**
 * Labelled form/info group. A div, not a <label>: some fields wrap groups of
 * buttons, and a label forwards clicks on its caption to the first button.
 */
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">{label}</div>
      {children}
    </div>
  );
}

/** Bordered "nothing here yet" panel. Pass padding/grid classes via className. */
export function EmptyState({
  children,
  className = "py-10",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`border border-line bg-surface px-4 text-center font-mono text-xs text-muted ${className}`}
    >
      {children}
    </div>
  );
}
