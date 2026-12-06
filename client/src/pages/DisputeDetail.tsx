import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useDisputeTicket, useDisputeActions, useMe } from "@/api/hooks";
import { useAuth } from "@/store/auth";
import { errMessage } from "@/api/client";
import { ErrorNote, SectionLabel, Skeleton } from "@/components/primitives";

export default function DisputeDetail() {
  const { id } = useParams();
  const disputeId = Number(id);
  const user = useAuth((s) => s.user);
  const { data: dispute, isLoading, isError } = useDisputeTicket(disputeId);
  const { data: me } = useMe(!!user);
  const { vote, respond } = useDisputeActions(disputeId);
  const [err, setErr] = useState("");
  const [response, setResponse] = useState("");
  const [proof, setProof] = useState("");

  if (isError && !dispute) return <div className="font-mono text-muted">Dispute not found.</div>;
  if (isLoading || !dispute) return <Skeleton className="h-64" />;

  const tally = dispute.tally;
  const myTeamIds = new Set((me?.teams ?? []).map((t) => t.id));
  const inMatch =
    myTeamIds.has(dispute.challenger_team_id ?? -1) ||
    myTeamIds.has(dispute.challenged_team_id ?? -1);
  const isOpponent =
    inMatch && !myTeamIds.has(dispute.filed_by_team_id);
  const votingOpen = dispute.status === "voting";
  const resolved = dispute.status === "resolved";

  const doVote = (teamId: number) => async () => {
    setErr("");
    try {
      await vote.mutateAsync(teamId);
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  const submitResponse = async () => {
    setErr("");
    try {
      await respond.mutateAsync({ response, proof_url: proof || undefined });
      setResponse("");
      setProof("");
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  const pct = (n: number) => (tally.total ? Math.round((n / tally.total) * 100) : 0);

  return (
    <div>
      <div className="label mb-1">// Dispute {dispute.ticket_number}</div>
      <h1 className="mb-1 font-mono text-3xl font-bold uppercase tracking-tight text-paper">
        {dispute.challenger_name} vs {dispute.challenged_name}
      </h1>
      <div className="mb-6 flex items-center gap-3 font-mono text-xs uppercase tracking-wider">
        <span className={dispute.priority === "premium" ? "text-accent" : "text-muted"}>
          {dispute.priority === "premium" ? "♛ Premium queue" : "Community vote"}
        </span>
        <span className="text-muted">· {dispute.status}</span>
        <Link to={`/matches/${dispute.match_id}`} className="text-muted hover:text-accent">
          → match #{dispute.match_id}
        </Link>
      </div>

      {err && <div className="mb-4"><ErrorNote message={err} /></div>}

      {/* Side-by-side proofs */}
      <div className="grid gap-4 md:grid-cols-2">
        <ProofCard
          title={`Filed by ${dispute.filed_by_team_id === dispute.challenger_team_id ? dispute.challenger_name : dispute.challenged_name}`}
          reason={dispute.reason}
          proof={dispute.proof_url}
        />
        <ProofCard
          title="Opponent response"
          reason={dispute.opponent_response ?? "No response submitted yet."}
          proof={dispute.opponent_proof_url}
        />
      </div>

      {/* Opponent response form */}
      {isOpponent && !dispute.opponent_response && !resolved && (
        <div className="card mt-6 p-5">
          <SectionLabel>Submit your response</SectionLabel>
          <textarea
            className="input mb-3 min-h-[80px]"
            placeholder="Explain your side…"
            value={response}
            onChange={(e) => setResponse(e.target.value)}
          />
          <input
            className="input mb-3"
            placeholder="Proof URL (screenshot / clip)"
            value={proof}
            onChange={(e) => setProof(e.target.value)}
          />
          <button
            className="btn btn-accent"
            disabled={response.trim().length < 3 || respond.isPending}
            onClick={submitResponse}
          >
            {respond.isPending ? "Submitting…" : "Submit Response"}
          </button>
        </div>
      )}

      {/* Community voting */}
      {votingOpen && (
        <div className="mt-6">
          <SectionLabel>Community Vote</SectionLabel>
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between font-mono text-xs uppercase tracking-wider">
              <span className="text-paper">{dispute.challenger_name}</span>
              <span className="text-muted">{tally.total} votes</span>
              <span className="text-paper">{dispute.challenged_name}</span>
            </div>
            <div className="mb-4 flex h-3 overflow-hidden border border-line">
              <div className="bg-accent" style={{ width: `${pct(tally.challenger_votes)}%` }} />
              <div className="bg-orange" style={{ width: `${pct(tally.challenged_votes)}%` }} />
            </div>
            {inMatch ? (
              <p className="font-mono text-xs text-muted">You can't vote on your own match.</p>
            ) : tally.can_vote ? (
              <div className="flex gap-2">
                <button
                  className={`btn btn-sm flex-1 ${tally.my_vote === dispute.challenger_team_id ? "btn-accent" : "btn-ghost"}`}
                  disabled={vote.isPending}
                  onClick={doVote(dispute.challenger_team_id!)}
                >
                  <span>Vote {dispute.challenger_name}</span>
                </button>
                <button
                  className={`btn btn-sm flex-1 ${tally.my_vote === dispute.challenged_team_id ? "btn-accent" : "btn-ghost"}`}
                  disabled={vote.isPending}
                  onClick={doVote(dispute.challenged_team_id!)}
                >
                  <span>Vote {dispute.challenged_name}</span>
                </button>
              </div>
            ) : (
              <p className="font-mono text-xs text-muted">
                Only trusted voters (10+ matches, &lt;3 disputes) can vote.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ProofCard({ title, reason, proof }: { title: string; reason: string; proof?: string | null }) {
  return (
    <div className="card p-5">
      <div className="label mb-2">{title}</div>
      <p className="mb-3 font-mono text-sm text-paper">{reason}</p>
      {proof && (
        <a href={proof} target="_blank" rel="noreferrer" className="font-mono text-xs text-accent underline">
          View proof ↗
        </a>
      )}
    </div>
  );
}
