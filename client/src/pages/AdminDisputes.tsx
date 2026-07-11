import { useState } from "react";
import { Link } from "react-router-dom";
import { useAdminDisputes, useResolveDispute } from "@/api/hooks";
import { useAuth } from "@/store/auth";
import { errMessage } from "@/api/client";
import { ErrorNote, SectionLabel, Skeleton } from "@/components/primitives";
import type { Dispute } from "@shared/types";

export default function AdminDisputes() {
  const user = useAuth((s) => s.user);
  const { data: disputes, isLoading } = useAdminDisputes();
  const resolve = useResolveDispute();
  const [err, setErr] = useState("");

  if (!user?.is_admin)
    return <div className="font-mono text-sm text-muted">Admin access required.</div>;

  return (
    <div>
      <div className="label mb-1">// Admin</div>
      <h1 className="mb-6 font-mono text-3xl font-bold uppercase tracking-tight text-paper">
        Dispute Queue
      </h1>
      {err && <div className="mb-4"><ErrorNote message={err} /></div>}

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : (disputes ?? []).length === 0 ? (
        <div className="border border-line bg-surface px-4 py-10 text-center font-mono text-xs text-muted">
          No open disputes. Nice and quiet.
        </div>
      ) : (
        <div className="space-y-4">
          {(disputes ?? []).map((d) => (
            <DisputeRow key={d.id} dispute={d} onError={setErr} resolve={resolve} />
          ))}
        </div>
      )}
    </div>
  );
}

function DisputeRow({
  dispute,
  onError,
  resolve,
}: {
  dispute: Dispute;
  onError: (s: string) => void;
  resolve: ReturnType<typeof useResolveDispute>;
}) {
  const [resolution, setResolution] = useState("");
  const [notes, setNotes] = useState("");

  const doResolve = (winnerTeamId: number) => async () => {
    onError("");
    if (!resolution) {
      onError("Add a resolution note before resolving");
      return;
    }
    try {
      await resolve.mutateAsync({ id: dispute.id, winnerTeamId, resolution, staffNotes: notes || undefined });
    } catch (e) {
      onError(errMessage(e));
    }
  };

  return (
    <div className={`card p-5 ${dispute.priority === "premium" ? "border-accent" : ""}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono text-xs text-muted">{dispute.ticket_number}</span>{" "}
          <Link to={`/disputes/${dispute.id}`} className="font-mono text-sm font-bold text-paper hover:text-accent">
            {dispute.challenger_name} vs {dispute.challenged_name}
          </Link>
        </div>
        <span className={`font-mono text-[10px] uppercase tracking-widest ${dispute.priority === "premium" ? "text-accent" : "text-muted"}`}>
          {dispute.priority === "premium" ? "♛ Premium" : dispute.status}
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="border border-line p-3">
          <div className="label mb-1">Filing reason</div>
          <p className="font-mono text-xs text-paper">{dispute.reason}</p>
          {dispute.proof_url && (
            <a href={dispute.proof_url} target="_blank" rel="noreferrer" className="mt-1 inline-block font-mono text-[10px] text-accent underline">
              proof ↗
            </a>
          )}
        </div>
        <div className="border border-line p-3">
          <div className="label mb-1">Opponent response</div>
          <p className="font-mono text-xs text-paper">{dispute.opponent_response ?? "—"}</p>
          {dispute.opponent_proof_url && (
            <a href={dispute.opponent_proof_url} target="_blank" rel="noreferrer" className="mt-1 inline-block font-mono text-[10px] text-accent underline">
              proof ↗
            </a>
          )}
        </div>
      </div>

      <textarea
        className="input mt-3 min-h-[60px]"
        placeholder="Resolution note (required)…"
        value={resolution}
        onChange={(e) => setResolution(e.target.value)}
      />
      <input
        className="input mt-2"
        placeholder="Staff notes (internal, optional)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <div className="mt-3 flex gap-2">
        <button className="btn btn-accent btn-sm" disabled={resolve.isPending} onClick={doResolve(dispute.challenger_team_id!)}>
          <span>Award {dispute.challenger_name}</span>
        </button>
        <button className="btn btn-accent btn-sm" disabled={resolve.isPending} onClick={doResolve(dispute.challenged_team_id!)}>
          <span>Award {dispute.challenged_name}</span>
        </button>
      </div>
    </div>
  );
}
