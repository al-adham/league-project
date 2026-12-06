import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useDispute, useMatch, useMatchAction, useMe } from "@/api/hooks";
import { errMessage } from "@/api/client";
import { useAuth } from "@/store/auth";
import { ResultSubmitForm } from "@/components/ResultSubmitForm";
import { GameIcon } from "@/components/GameIcon";
import { ErrorNote, SectionLabel, Skeleton, StatusBadge } from "@/components/primitives";
import { canManageTeam } from "@/lib/teams";
import type { MatchPlayer, MatchStatus } from "@shared/types";
import { fmtDateTime, regionLabel } from "@/lib/format";

const TIMELINE: { status: MatchStatus; label: string }[] = [
  { status: "pending", label: "Challenged" },
  { status: "in_progress", label: "Accepted" },
  { status: "awaiting_results", label: "Results" },
  { status: "completed", label: "Completed" },
];

// Statuses that aren't steps of their own map onto the step they sit at, so
// the timeline still shows how far the match got.
const TIMELINE_STEP: Partial<Record<MatchStatus, MatchStatus>> = {
  accepted: "in_progress",
  disputed: "awaiting_results",
};

const fmtStart = (iso: string | null) => (iso ? fmtDateTime(iso) : "TBD");

export default function MatchDetail() {
  const { id } = useParams();
  const matchId = Number(id);
  const { data: match, isLoading } = useMatch(matchId);
  const user = useAuth((s) => s.user);
  // Public page: only ask for "me" when signed in (avoids 401 + refresh noise).
  const { data: me } = useMe(!!user);
  const action = useMatchAction(matchId);
  const dispute = useDispute(matchId);
  const [error, setError] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [showDispute, setShowDispute] = useState(false);
  const [showReport, setShowReport] = useState(false);

  const myTeamIds = useMemo(() => new Set((me?.teams ?? []).map((t) => t.id)), [me]);
  // Accept/decline/cancel need owner/captain on that team (server-enforced).
  const myManagedTeamIds = useMemo(
    () => new Set((me?.teams ?? []).filter(canManageTeam).map((t) => t.id)),
    [me]
  );

  if (isLoading) return <Skeleton className="h-64" />;
  if (!match) return <div className="font-mono text-muted">Match not found.</div>;

  const onChallenger = myTeamIds.has(match.challenger_team_id);
  const onChallenged = myTeamIds.has(match.challenged_team_id);
  const onEitherTeam = onChallenger || onChallenged;
  const managesChallenger = myManagedTeamIds.has(match.challenger_team_id);
  const managesChallenged = myManagedTeamIds.has(match.challenged_team_id);
  const mySubmitted = (match.results ?? []).some((r) =>
    myTeamIds.has(r.submitting_team_id)
  );

  async function run(act: "accept" | "decline" | "cancel") {
    setError("");
    try {
      await action.mutateAsync(act);
    } catch (e) {
      setError(errMessage(e));
    }
  }

  async function fileDispute() {
    setError("");
    try {
      await dispute.mutateAsync({ reason: disputeReason });
      setShowDispute(false);
      setDisputeReason("");
    } catch (e) {
      setError(errMessage(e));
    }
  }

  const timelineStatus = TIMELINE_STEP[match.status] ?? match.status;
  const activeIdx = TIMELINE.findIndex((t) => t.status === timelineStatus);
  const bestOf = `BEST OF ${match.best_of}`;
  const modeLabel = match.game_mode || match.format || match.mode || `BO${match.best_of}`;
  const resultsOpen = ["in_progress", "awaiting_results"].includes(match.status);
  // The server rejects results before the scheduled start.
  const notStartedYet =
    !!match.scheduled_at && new Date(match.scheduled_at).getTime() > Date.now();
  const canReport = onEitherTeam && resultsOpen && !mySubmitted && !notStartedYet;
  // Mirrors the server: only a live match (not yet completed) can be disputed,
  // and only one dispute can be open at a time (filing flips it to "disputed").
  const canDispute = onEitherTeam && resultsOpen;

  // Map a team id to its clan tag for human-readable result rows.
  const teamLabel = (teamId: number) =>
    teamId === match.challenger_team_id
      ? match.challenger_tag ?? match.challenger_name ?? `#${teamId}`
      : teamId === match.challenged_team_id
        ? match.challenged_tag ?? match.challenged_name ?? `#${teamId}`
        : `#${teamId}`;

  return (
    <div className="space-y-4">
      {error && <ErrorNote message={error} />}

      {/* ---- Header banner ---- */}
      <div className="card flex flex-col gap-4 p-0 sm:flex-row">
        <div className="relative shrink-0">
          {match.game ? (
            <GameIcon game={match.game} className="h-full min-h-[150px] w-full object-cover sm:w-52" />
          ) : (
            <div className="h-full min-h-[150px] w-full bg-surfaceAlt sm:w-52" />
          )}
          {match.region && (
            <span className="absolute bottom-2 left-2 border border-line bg-ink/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-paper">
              {regionLabel(match.region)}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="font-display text-xl font-bold uppercase tracking-tight text-paper">
                {modeLabel} · {match.mode} · {match.platform} LADDER {bestOf}
              </h1>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
                <span>{match.game}</span>
                <span>· {match.platform}</span>
                {match.region && <span>· {regionLabel(match.region)}</span>}
              </div>
            </div>
            <StatusBadge status={match.status} />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <InfoChip label="Match Start" value={fmtStart(match.scheduled_at)} />
            <InfoChip
              label="Clan Tags"
              value={`${match.challenger_tag ?? "?"} vs ${match.challenged_tag ?? "?"}`}
            />
            <InfoChip label="Format" value={modeLabel} />
          </div>
        </div>
      </div>

      {/* ---- Action bar ---- */}
      <div className="flex flex-wrap items-center gap-2">
        {canReport && (
          <button className="btn btn-accent" onClick={() => setShowReport((v) => !v)}>
            <span>Report Score</span>
          </button>
        )}
        {canDispute && (
          <button className="btn btn-ghost" onClick={() => setShowDispute((v) => !v)}>
            <span>Dispute</span>
          </button>
        )}
        <Link to={`/ladders/${match.ladder_id}`} className="btn btn-ghost">
          <span>Rules</span>
        </Link>
        <Link to={`/ladders/${match.ladder_id}/finder`} className="btn btn-ghost">
          <span>Matchfinder</span>
        </Link>
        <Link to="/leaderboards" className="btn btn-ghost">
          <span>Leaderboard</span>
        </Link>

        {match.status === "pending" && managesChallenged && (
          <>
            <button
              className="btn btn-accent"
              disabled={action.isPending}
              onClick={() => run("accept")}
            >
              <span>Accept</span>
            </button>
            <button
              className="btn btn-ghost"
              disabled={action.isPending}
              onClick={() => run("decline")}
            >
              <span>Decline</span>
            </button>
          </>
        )}
        {match.status === "pending" && managesChallenger && (
          <button
            className="btn btn-ghost ml-auto text-status-disputed"
            disabled={action.isPending}
            onClick={() => run("cancel")}
          >
            <span>Cancel Challenge</span>
          </button>
        )}
      </div>

      {onEitherTeam && resultsOpen && !mySubmitted && notStartedYet && (
        <div className="font-mono text-xs text-muted">
          Results open at the scheduled start ({fmtStart(match.scheduled_at)}).
        </div>
      )}

      {/* ---- Report score form (toggled) ---- */}
      {canReport && showReport && <ResultSubmitForm match={match} />}

      {/* ---- Dispute form (toggled) ---- */}
      {canDispute && showDispute && (
        <div className="card p-4">
          <h3 className="label mb-2">File Dispute</h3>
          <textarea
            className="input mb-3 min-h-[80px]"
            placeholder="Explain the issue…"
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              className="btn btn-accent"
              onClick={fileDispute}
              disabled={dispute.isPending || disputeReason.trim().length < 3}
            >
              <span>Submit Dispute</span>
            </button>
            <button className="btn btn-ghost" onClick={() => setShowDispute(false)}>
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}

      {/* ---- Map strip ---- */}
      {match.map_set && match.map_set.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-3">
          {match.map_set.map((m, i) => {
            // Host alternates between the two teams by map order (standard convention).
            const hostTag = i % 2 === 0 ? match.challenger_tag : match.challenged_tag;
            const hostName = i % 2 === 0 ? match.challenger_name : match.challenged_name;
            return (
              <div key={i} className="card p-4">
                <div className="label mb-1 text-accent">Map {i + 1}</div>
                <div className="font-mono text-sm text-paper">
                  {modeLabel} : {m}
                </div>
                <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                  Host: {hostName ?? "?"} <span className="text-accent">[{hostTag ?? "?"}]</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ---- Map veto (if active) ---- */}
      {match.veto_state !== "none" && (
        <Link
          to={`/matches/${matchId}/veto`}
          className={`inline-flex items-center gap-2 border px-4 py-2 font-mono text-xs uppercase tracking-[0.2em] ${
            match.veto_state === "in_progress"
              ? "border-accent text-accent animate-pulse"
              : "border-line text-muted hover:border-accent"
          }`}
        >
          {match.veto_state === "in_progress" ? "Veto in progress — enter room" : "View veto room"}
        </Link>
      )}

      {/* ---- Team panels ---- */}
      <TeamPanel
        teamId={match.challenger_team_id}
        name={match.challenger_name}
        tag={match.challenger_tag}
        rating={match.challenger_rating}
        wins={match.challenger_wins}
        losses={match.challenger_losses}
        players={(match.players ?? []).filter((p) => p.team_id === match.challenger_team_id)}
      />
      <div className="text-center font-display text-lg font-bold tracking-[0.3em] text-accent">
        VS
      </div>
      <TeamPanel
        teamId={match.challenged_team_id}
        name={match.challenged_name}
        tag={match.challenged_tag}
        rating={match.challenged_rating}
        wins={match.challenged_wins}
        losses={match.challenged_losses}
        players={(match.players ?? []).filter((p) => p.team_id === match.challenged_team_id)}
      />

      {/* ---- Status timeline ---- */}
      <div>
        <SectionLabel>Status</SectionLabel>
        <div className="flex items-center gap-2">
          {TIMELINE.map((t, i) => (
            <div
              key={t.status}
              className={`flex-1 border px-2 py-2 text-center font-mono text-[10px] uppercase tracking-widest ${
                i <= activeIdx ? "border-accent bg-accent/10 text-accent" : "border-line text-muted"
              }`}
            >
              {t.label}
            </div>
          ))}
        </div>
        {(match.status === "disputed" || match.status === "declined" || match.status === "cancelled") && (
          <div className="mt-2 font-mono text-xs uppercase text-status-disputed">→ {match.status}</div>
        )}
      </div>

      {/* ---- Submitted results ---- */}
      {(match.results ?? []).length > 0 && (
        <div>
          <SectionLabel>Submitted Results</SectionLabel>
          <div className="grid gap-3 md:grid-cols-2">
            {match.results.map((r) => (
              <div key={r.id} className="card p-4">
                <div className="label mb-2">Submitted by [{teamLabel(r.submitting_team_id)}]</div>
                <div className="font-mono text-sm text-paper">
                  Winner: <span className="text-accent">[{teamLabel(r.winner_team_id)}]</span>
                </div>
                <div className="font-mono text-xs text-muted">
                  Score: {r.score_challenger ?? "?"} – {r.score_challenged ?? "?"}
                </div>
                {r.proof_url && (
                  <a
                    href={r.proof_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block font-mono text-xs text-accent underline"
                  >
                    View proof
                  </a>
                )}
                {r.notes && <p className="mt-2 text-xs text-muted">{r.notes}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---- Dispute tickets ---- */}
      {((match.disputes as { id: number; ticket_number?: string; status?: string }[]) ?? []).length > 0 && (
        <div>
          <SectionLabel>Dispute Tickets</SectionLabel>
          <div className="space-y-2">
            {(match.disputes as { id: number; ticket_number?: string; status?: string }[]).map((d) => (
              <Link
                key={d.id}
                to={`/disputes/${d.id}`}
                className="flex items-center justify-between border border-line px-4 py-2 font-mono text-xs uppercase tracking-wider hover:border-accent"
              >
                <span className="text-paper">{d.ticket_number ?? `Dispute #${d.id}`}</span>
                <span className="text-muted">{d.status} →</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function InfoChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-line px-3 py-2">
      <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">{label}</div>
      <div className="mt-0.5 font-mono text-xs text-paper">{value}</div>
    </div>
  );
}

function TeamPanel({
  teamId,
  name,
  tag,
  rating,
  wins,
  losses,
  players,
}: {
  teamId: number;
  name?: string;
  tag?: string;
  rating?: number;
  wins?: number;
  losses?: number;
  players: MatchPlayer[];
}) {
  return (
    <div className="card overflow-hidden p-0">
      {/* Team header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <Link to={`/teams/${teamId}`} className="group">
          <div className="font-mono text-xs text-accent">[{tag ?? "?"}]</div>
          <div className="font-display text-lg font-bold uppercase tracking-tight text-paper group-hover:text-accent">
            {name ?? "Unknown"}
          </div>
        </Link>
        <div className="flex gap-4 font-mono text-xs uppercase tracking-[0.1em] text-muted">
          <span>
            Rating: <span className="text-paper">{rating ?? "N/A"}</span>
          </span>
          <span>
            <span className="text-paper">{wins ?? 0}</span>W ·{" "}
            <span className="text-paper">{losses ?? 0}</span>L
          </span>
        </div>
      </div>

      {/* Player table */}
      {players.length === 0 ? (
        <div className="px-4 py-6 text-center font-mono text-xs text-muted">
          Lineup not set.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-line text-[9px] uppercase tracking-[0.12em] text-muted">
                <th className="px-4 py-2 font-normal">User</th>
                <th className="px-4 py-2 font-normal">Gamertag</th>
                <th className="px-4 py-2 font-normal">Skill Level</th>
                <th className="px-4 py-2 text-center font-normal">Win/Loss</th>
                <th className="px-4 py-2 text-center font-normal">Elite</th>
                <th className="px-4 py-2 text-center font-normal">Gold</th>
              </tr>
            </thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.user_id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">
                    <Link to={`/profile/${p.user_id}`} className="text-paper hover:text-accent">
                      {p.username}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {p.gamertag ? (
                      <span className="border border-line px-2 py-0.5 text-paper">{p.gamertag}</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span style={p.tier_color ? { color: p.tier_color } : undefined} className="text-paper">
                      {p.tier_name ?? "Unranked"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center text-paper">
                    {p.total_wins ?? 0}-{p.total_losses ?? 0}
                  </td>
                  <td className="px-4 py-3 text-center text-paper">{p.elite_trophies ?? 0}</td>
                  <td className="px-4 py-3 text-center text-paper">{p.gold_trophies ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
