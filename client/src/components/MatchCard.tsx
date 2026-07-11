import { Link } from "react-router-dom";
import type { Match, MatchStatus } from "@shared/types";
import { StatusBadge } from "./primitives";

const STATUS_BORDER: Record<MatchStatus, string> = {
  pending: "border-l-status-pending",
  accepted: "border-l-status-accepted",
  in_progress: "border-l-status-active",
  awaiting_results: "border-l-status-pending",
  completed: "border-l-status-completed",
  disputed: "border-l-status-disputed",
  declined: "border-l-status-declined",
  cancelled: "border-l-status-cancelled",
};

export function MatchCard({ match }: { match: Match }) {
  return (
    <Link
      to={`/matches/${match.id}`}
      className={`block border border-line border-l-4 bg-surface p-4 hover:border-accent ${
        STATUS_BORDER[match.status]
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="label">{match.ladder_name ?? `Ladder #${match.ladder_id}`}</span>
        <StatusBadge status={match.status} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <TeamSide tag={match.challenger_tag} name={match.challenger_name} />
        <span className="font-mono text-xs text-muted">VS</span>
        <TeamSide tag={match.challenged_tag} name={match.challenged_name} alignRight />
      </div>
      <div className="mt-3 flex items-center justify-between font-mono text-[10px] uppercase text-muted">
        <span>BO{match.best_of}</span>
        <span>
          {match.scheduled_at
            ? new Date(match.scheduled_at).toLocaleString()
            : "Unscheduled"}
        </span>
      </div>
    </Link>
  );
}

function TeamSide({
  tag,
  name,
  alignRight,
}: {
  tag?: string;
  name?: string;
  alignRight?: boolean;
}) {
  return (
    <div className={`flex-1 ${alignRight ? "text-right" : ""}`}>
      <div className="font-mono text-xs text-accent">[{tag ?? "?"}]</div>
      <div className="truncate text-sm font-medium text-paper">{name ?? "Unknown"}</div>
    </div>
  );
}
