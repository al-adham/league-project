import { Link, useParams } from "react-router-dom";
import { useBanMap, useMatch, useMe, useVeto } from "@/api/hooks";
import { useAuth } from "@/store/auth";
import { errMessage } from "@/api/client";
import { useState } from "react";
import { ErrorNote, SectionLabel, Skeleton } from "@/components/primitives";
import { canManageTeam } from "@/lib/teams";

export default function VetoRoom() {
  const { id } = useParams();
  const matchId = Number(id);
  const user = useAuth((s) => s.user);
  const { data: match } = useMatch(matchId);
  const { data: veto, isLoading, isError } = useVeto(matchId, true);
  const { data: me } = useMe(!!user);
  const ban = useBanMap(matchId);
  const [err, setErr] = useState("");

  if (isError) return <div className="font-mono text-muted">Match not found.</div>;
  if (isLoading || !veto) return <Skeleton className="h-64" />;

  const myTeamIds = new Set((me?.teams ?? []).filter(canManageTeam).map((t) => t.id));
  const inMatch = match
    ? [match.challenger_team_id, match.challenged_team_id].filter((t) => myTeamIds.has(t))
    : [];
  const myTeamId = inMatch[0];
  const isMyTurn = veto.state === "in_progress" && myTeamId === veto.turn_team_id;
  const bannedSet = new Set(veto.banned.map((b) => b.map_name.toLowerCase()));

  const doBan = async (mapName: string) => {
    setErr("");
    if (!myTeamId) return;
    try {
      await ban.mutateAsync({ teamId: myTeamId, mapName });
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  return (
    <div>
      <div className="label mb-1">// Map Veto</div>
      <h1 className="mb-2 font-mono text-3xl font-bold uppercase tracking-tight text-paper">
        Veto Room
      </h1>
      <Link
        to={`/matches/${matchId}`}
        className="font-mono text-xs uppercase tracking-wider text-muted hover:text-accent"
      >
        ← Back to match #{matchId}
      </Link>

      <div className="my-6">
        {veto.state === "complete" ? (
          <div className="border-2 border-accent bg-accent/10 px-4 py-3 font-mono text-sm font-bold uppercase tracking-[0.2em] text-accent">
            ✓ Veto complete — Map set: {veto.map_set?.join(" · ")}
          </div>
        ) : isMyTurn ? (
          <div className="border-2 border-accent bg-accent/10 px-4 py-3 font-mono text-sm font-bold uppercase tracking-[0.2em] text-accent animate-pulse">
            ▮ YOUR TURN TO BAN — pick a map to remove
          </div>
        ) : veto.state === "in_progress" ? (
          <div className="border-2 border-line bg-surface px-4 py-3 font-mono text-sm uppercase tracking-[0.2em] text-muted">
            Opponent's turn to ban…
          </div>
        ) : (
          <div className="border-2 border-line bg-surface px-4 py-3 font-mono text-sm uppercase tracking-[0.2em] text-muted">
            No veto in progress for this match.
          </div>
        )}
      </div>

      {err && <div className="mb-4"><ErrorNote message={err} /></div>}

      <SectionLabel>Map Pool</SectionLabel>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {veto.pool.map((m) => {
          const isBanned = bannedSet.has(m.toLowerCase());
          const inFinal = veto.map_set?.includes(m);
          return (
            <button
              key={m}
              disabled={isBanned || !isMyTurn || ban.isPending}
              onClick={() => doBan(m)}
              className={`relative border-2 px-3 py-6 text-center font-mono text-sm uppercase tracking-wider transition-colors ${
                isBanned
                  ? "border-line bg-surface text-muted line-through opacity-50"
                  : inFinal
                    ? "border-accent bg-accent/15 text-accent"
                    : isMyTurn
                      ? "border-line text-paper hover:border-accent hover:text-accent"
                      : "border-line text-muted"
              }`}
            >
              {isBanned && (
                <span className="absolute right-1 top-1 text-orange" aria-hidden>
                  ✕
                </span>
              )}
              {m}
            </button>
          );
        })}
      </div>

      {veto.banned.length > 0 && (
        <div className="mt-6">
          <SectionLabel>Veto Order</SectionLabel>
          <ol className="space-y-1 font-mono text-xs text-muted">
            {veto.banned.map((b) => (
              <li key={b.veto_order}>
                <span className="text-orange">#{b.veto_order}</span> BAN{" "}
                <span className="text-paper">{b.map_name}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
