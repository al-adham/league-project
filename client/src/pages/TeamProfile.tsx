import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  useInviteToTeam,
  useKickMember,
  useMe,
  useResetRecord,
  useTeam,
  useTeamHistory,
} from "@/api/hooks";
import { RecordTimeline } from "@/components/chartsLazy";
import { useAuth } from "@/store/auth";
import { errMessage } from "@/api/client";
import { EmptyState, ErrorNote, SectionLabel, Skeleton, Th } from "@/components/primitives";
import { MatchCard } from "@/components/MatchCard";
import type { Match } from "@shared/types";

export default function TeamProfile() {
  const { id } = useParams();
  const teamId = Number(id);
  const { data: team, isLoading } = useTeam(teamId);
  const user = useAuth((s) => s.user);
  const { data: me } = useMe(!!user);
  const invite = useInviteToTeam(teamId);
  const kick = useKickMember(teamId);
  const resetRecord = useResetRecord();
  const { data: history } = useTeamHistory(teamId);

  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (isLoading) return <Skeleton className="h-64" />;
  if (!team) return <div className="font-mono text-muted">Team not found.</div>;

  const myRole = team.members.find((m) => m.user_id === me?.id)?.role;
  const canManage = myRole === "owner" || myRole === "captain";

  async function sendInvite() {
    setError("");
    setNotice("");
    const name = username.trim();
    if (!name) return;
    try {
      await invite.mutateAsync(name);
      setNotice(`Invited ${name}`);
      setUsername("");
    } catch (e) {
      setError(errMessage(e));
    }
  }

  return (
    <div>
      {/* Banner */}
      <div className="card mb-6 flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          {team.logo_url && (
            <img
              src={team.logo_url}
              alt=""
              onError={(e) => e.currentTarget.remove()}
              className="h-16 w-16 border border-line object-cover"
            />
          )}
          <div>
            <div className="font-mono text-accent">[{team.tag}]</div>
            <h1 className="font-mono text-3xl font-bold uppercase tracking-tight text-paper">
              {team.name}
            </h1>
          </div>
        </div>
        <div className="text-right font-mono">
          <div className="text-2xl font-bold text-paper">{team.rating}</div>
          <div className="label">Rating</div>
          <div className="mt-1 text-xs">
            <span className="text-status-completed">{team.wins}W</span> —{" "}
            <span className="text-status-disputed">{team.losses}L</span>
          </div>
          {myRole === "owner" && (
            <button
              className="btn btn-danger btn-sm mt-3"
              disabled={resetRecord.isPending}
              onClick={() => {
                setError("");
                setNotice("");
                if (!confirm("Reset this season's W/L record? Costs 100 credits. ELO is untouched.")) return;
                resetRecord
                  .mutateAsync(teamId)
                  .then(() => setNotice("Season record reset (−100 credits)"))
                  .catch((e) => setError(errMessage(e)));
              }}
            >
              <span>Reset Record</span>
            </button>
          )}
        </div>
      </div>

      {/* Roster */}
      <SectionLabel>Roster</SectionLabel>
      <div className="mb-6 overflow-x-auto border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface">
            <tr>
              <Th>User</Th>
              <Th>Gamertag</Th>
              <Th>Role</Th>
              {canManage && <Th className="text-right">Action</Th>}
            </tr>
          </thead>
          <tbody className="font-mono">
            {team.members.map((m, i) => (
              <tr key={m.user_id} className={i % 2 ? "bg-surfaceAlt" : "bg-ink"}>
                <td className="px-3 py-2">
                  <Link to={`/profile/${m.user_id}`} className="text-paper hover:text-accent">
                    {m.username}
                  </Link>
                </td>
                <td className="px-3 py-2 text-muted">{m.gamertag ?? "—"}</td>
                <td className="px-3 py-2">
                  <span className="bg-line px-2 py-0.5 text-[10px] uppercase text-paper">
                    {m.role}
                  </span>
                </td>
                {canManage && (
                  <td className="px-3 py-2 text-right">
                    {m.role !== "owner" && m.user_id !== me?.id && (
                      <button
                        disabled={kick.isPending}
                        onClick={() => {
                          if (!confirm(`Remove ${m.username} from ${team.name}?`)) return;
                          setError("");
                          setNotice("");
                          kick
                            .mutateAsync(m.user_id)
                            .then(() => setNotice(`Removed ${m.username}`))
                            .catch((e) => setError(errMessage(e)));
                        }}
                        className="font-mono text-[10px] uppercase text-status-disputed hover:underline"
                      >
                        Kick
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Invite */}
      {canManage && (
        <div className="mb-6">
          <SectionLabel>Invite Player</SectionLabel>
          {error && <div className="mb-2"><ErrorNote message={error} /></div>}
          {notice && (
            <div className="mb-2 border border-status-completed bg-status-completed/10 px-3 py-2 font-mono text-xs text-status-completed">
              {notice}
            </div>
          )}
          <div className="flex gap-2">
            <input
              className="input max-w-xs"
              placeholder="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <button className="btn btn-accent" onClick={sendInvite} disabled={invite.isPending}>
              Invite
            </button>
          </div>
        </div>
      )}

      {/* Ladders */}
      {team.ladders && (team.ladders as unknown[]).length > 0 && (
        <div className="mb-6">
          <SectionLabel>Ladder Enrollments</SectionLabel>
          <div className="grid gap-2 md:grid-cols-2">
            {(team.ladders as { id: number; name: string; rank?: number; rating: number }[]).map((l) => (
              <Link key={l.id} to={`/ladders/${l.id}`} className="card flex justify-between p-3 hover:border-accent">
                <span className="text-paper">{l.name}</span>
                <span className="font-mono text-xs text-muted">
                  #{l.rank ?? "—"} · {l.rating}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Performance timeline */}
      {(history?.length ?? 0) >= 2 && (
        <div className="mb-6">
          <SectionLabel>Performance</SectionLabel>
          <RecordTimeline history={history!} />
        </div>
      )}

      {/* Recent matches */}
      <SectionLabel>Recent Matches</SectionLabel>
      <div className="grid gap-3 md:grid-cols-2">
        {(team.recentMatches as Match[])?.map((m) => (
          <MatchCard key={m.id} match={m} />
        ))}
        {(team.recentMatches as Match[])?.length === 0 && (
          <EmptyState className="md:col-span-2 py-8">
            No matches yet.
          </EmptyState>
        )}
      </div>
    </div>
  );
}
