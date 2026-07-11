import { useState } from "react";
import { Link } from "react-router-dom";
import { useNotifications, useReadNotifications } from "@/api/hooks";
import type { Notification } from "@shared/types";

function label(n: Notification): string {
  const p = n.payload ?? {};
  switch (n.type) {
    case "challenge_received":
      return "You've been challenged";
    case "challenge_accepted":
      return "Your challenge was accepted";
    case "challenge_declined":
      return "Your challenge was declined";
    case "result_submitted":
      return "Opponent submitted a result — submit yours";
    case "match_completed":
      return `Match complete (${(p as { won?: boolean }).won ? "WIN" : "LOSS"}, ${
        (p as { rating_delta?: number }).rating_delta ?? 0
      } rating)`;
    case "match_disputed":
      return "A match was disputed";
    case "team_invite":
      return `Team invite: ${(p as { team_name?: string }).team_name ?? ""}`;
    case "kicked_from_team":
      return "You were removed from a team";
    default:
      return n.type;
  }
}

function linkFor(n: Notification): string {
  const p = (n.payload ?? {}) as { match_id?: number };
  if (p.match_id) return `/matches/${p.match_id}`;
  if (n.type === "team_invite") return "/dashboard";
  return "/dashboard";
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { data } = useNotifications();
  const read = useReadNotifications();
  const unread = data?.unread ?? 0;

  return (
    <div className="relative">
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
