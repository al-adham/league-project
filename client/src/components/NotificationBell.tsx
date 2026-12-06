import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useNotifications, useReadNotifications } from "@/api/hooks";
import type { Notification } from "@shared/types";

function label(n: Notification): string {
  const p = (n.payload ?? {}) as {
    won?: boolean;
    rating_delta?: number;
    warning?: string;
    resolved?: boolean;
    forfeited?: boolean;
    double_no_show?: boolean;
    team_name?: string;
  };
  switch (n.type) {
    case "challenge_received":
      return "You've been challenged";
    case "challenge_accepted":
      return "Your challenge was accepted";
    case "challenge_declined":
      return "Your challenge was declined";
    case "result_submitted":
      // The scheduler reuses this type for the "submit or forfeit" warning.
      return p.warning ?? "Opponent submitted a result — submit yours";
    case "match_completed": {
      const delta = p.rating_delta ?? 0;
      return `Match complete (${p.won ? "WIN" : "LOSS"}, ${delta > 0 ? "+" : ""}${delta} rating)`;
    }
    case "match_disputed":
      return p.resolved
        ? `Dispute resolved — ${p.won ? "ruled in your favour" : "ruled against you"}`
        : "A match was disputed";
    case "match_forfeited":
      return p.double_no_show
        ? "Match cancelled — neither team reported"
        : p.forfeited
          ? "Your team forfeited a match"
          : "Opponent forfeited — you win";
    case "open_challenge_accepted":
      return "Your open challenge was accepted";
    case "veto_your_turn":
      return "Your turn to ban a map";
    case "team_invite":
      return `Team invite: ${p.team_name ?? ""}`;
    case "kicked_from_team":
      return "You were removed from a team";
    default:
      return n.type;
  }
}

function linkFor(n: Notification): string {
  const p = (n.payload ?? {}) as { match_id?: number };
  if (p.match_id && n.type === "veto_your_turn") return `/matches/${p.match_id}/veto`;
  if (p.match_id) return `/matches/${p.match_id}`;
  if (n.type === "team_invite") return "/dashboard";
  return "/dashboard";
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { data } = useNotifications();
  const read = useReadNotifications();
  const unread = data?.unread ?? 0;

  // Close the dropdown on an outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative grid h-9 w-9 place-items-center text-paper hover:text-muted"
        aria-label="Notifications"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute right-0 top-0 min-w-[16px] bg-accent px-1 py-px text-center font-mono text-[9px] font-bold leading-tight text-ink">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <span className="label">Notifications</span>
            <button
              onClick={() => read.mutate(undefined)}
              className="font-mono text-[10px] uppercase text-muted hover:text-accent"
            >
              Mark all read
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {(data?.notifications ?? []).length === 0 && (
              <div className="px-3 py-6 text-center font-mono text-xs text-muted">
                No notifications
              </div>
            )}
            {data?.notifications.map((n) => (
              <Link
                key={n.id}
                to={linkFor(n)}
                onClick={() => {
                  if (!n.is_read) read.mutate(n.id);
                  setOpen(false);
                }}
                className={`block border-b border-line px-3 py-2 text-sm hover:bg-surfaceAlt ${
                  n.is_read ? "text-muted" : "text-paper"
                }`}
              >
                <div>{label(n)}</div>
                <div className="font-mono text-[10px] text-muted">
                  {new Date(n.created_at).toLocaleString()}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
