import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  useLadder,
  useMe,
  useOpenChallenges,
  useOpenChallengeActions,
} from "@/api/hooks";
import { useAuth } from "@/store/auth";
import { errMessage } from "@/api/client";
import { EmptyState, ErrorNote, SectionLabel, Skeleton, Th } from "@/components/primitives";
import { canManageTeam } from "@/lib/teams";
import type { OpenChallenge } from "@shared/types";
import { fmtDateTime } from "@/lib/format";

// Competitive game modes a poster can pick for a match-finder challenge.
export const GAME_MODES = [
  "Search & Destroy",
  "Hardpoint",
  "Control",
  "Domination",
  "Capture the Flag",
  "Kill Confirmed",
];

export default function MatchFinder() {
  const { id } = useParams();
  const ladderId = Number(id);
  const navigate = useNavigate();
  const user = useAuth((s) => s.user);
  const { data: ladder } = useLadder(ladderId);
  const { data: challenges, isLoading } = useOpenChallenges(ladderId);
  const { data: me } = useMe(!!user);
  const { post, accept, cancel } = useOpenChallengeActions(ladderId);

  const myTeams = me?.teams ?? [];
  const myTeamIds = new Set(myTeams.map((t) => t.id));
  const [showPost, setShowPost] = useState(false);
  const [err, setErr] = useState("");

  // Empty input = no bound (instead of snapping to a default mid-typing).
  const [minRating, setMinRating] = useState("");
  const [maxRating, setMaxRating] = useState("");
  const filtered = useMemo(() => {
    const lo = minRating === "" ? -Infinity : Number(minRating);
    const hi = maxRating === "" ? Infinity : Number(maxRating);
    return (challenges ?? []).filter(
      (c) => (c.team_rating ?? 1000) >= lo && (c.team_rating ?? 1000) <= hi
    );
  }, [challenges, minRating, maxRating]);

  // Only a team enrolled on this ladder, where the user is owner/captain, can
  // post or accept here — the server rejects anything else.
  const enrolledIds = new Set((ladder?.standings ?? []).map((s) => s.team_id));
  const eligibleTeams = myTeams.filter((t) => enrolledIds.has(t.id) && canManageTeam(t));
  const [pickedTeamId, setPickedTeamId] = useState<number | null>(null);
  const accptTeam = eligibleTeams.find((t) => t.id === pickedTeamId) ?? eligibleTeams[0];

  const doAccept = async (c: OpenChallenge) => {
    setErr("");
    if (!accptTeam) {
      setErr("You need to captain a team enrolled in this ladder to accept challenges");
      return;
    }
    try {
      const { match_id } = await accept.mutateAsync({ id: c.id, teamId: accptTeam.id });
      navigate(`/matches/${match_id}`);
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="label">// Match Finder</div>
          <h1 className="font-mono text-3xl font-bold uppercase tracking-tight text-paper">
            {ladder?.name ?? "Ladder"}
          </h1>
        </div>
        {accptTeam ? (
          <div className="flex items-center gap-2">
            {eligibleTeams.length > 1 && (
              <select
                className="input w-auto"
                value={accptTeam.id}
                onChange={(e) => setPickedTeamId(Number(e.target.value))}
                aria-label="Act as team"
              >
                {eligibleTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.tag}] {t.name}
                  </option>
                ))}
              </select>
            )}
            <button className="btn btn-accent" onClick={() => setShowPost((v) => !v)}>
              {showPost ? "Close" : "Post Availability"}
            </button>
          </div>
        ) : myTeams.length > 0 ? (
          // Has a team, but none that's enrolled here and captained by this user.
          <Link to={`/ladders/${ladderId}`} className="btn btn-ghost">
            <span>Enroll a Team to Post</span>
          </Link>
        ) : user ? (
          // Posting (and accepting) requires a team — send team-less users to create one.
          <Link to="/teams/create" className="btn btn-accent">
            <span>Create a Team to Post</span>
          </Link>
        ) : (
          <Link to="/login" className="btn btn-ghost">
            <span>Login to Post</span>
          </Link>
        )}
      </div>

      {err && <div className="mb-4"><ErrorNote message={err} /></div>}

      {showPost && accptTeam && (
        <PostForm
          ladderId={ladderId}
          teamId={accptTeam.id}
          mapPool={ladder?.map_pool ?? []}
          defaultMode={ladder?.format ?? GAME_MODES[0]}
          onClose={() => setShowPost(false)}
          onSubmit={async (body) => {
            setErr("");
            try {
              await post.mutateAsync(body);
              setShowPost(false);
            } catch (e) {
              setErr(errMessage(e));
            }
          }}
          pending={post.isPending}
        />
      )}

      <div className="mb-3 mt-6 flex flex-wrap items-end gap-3">
        <SectionLabel>Open Challenges</SectionLabel>
      </div>

      <div className="mb-4 flex flex-wrap gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
        <label className="flex items-center gap-2">
          Min rating
          <input
            type="number"
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="w-24 border-2 border-line bg-ink px-2 py-1 text-paper focus:border-accent focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-2">
          Max rating
          <input
            type="number"
            value={maxRating}
            onChange={(e) => setMaxRating(e.target.value)}
            className="w-24 border-2 border-line bg-ink px-2 py-1 text-paper focus:border-accent focus:outline-none"
          />
        </label>
      </div>

      {isLoading ? (
        <Skeleton className="h-40" />
      ) : filtered.length === 0 ? (
        <EmptyState>
          No open challenges. Post your availability to get matches.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-surface text-left">
                <Th>Team</Th>
                <Th className="w-20 text-right">Rating</Th>
                <Th className="w-16 text-center">Bo</Th>
                <Th className="w-36">Mode</Th>
                <Th>Maps</Th>
                <Th className="w-24">Scheduled</Th>
                <Th className="w-28 text-right">Action</Th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {filtered.map((c) => {
                const mine = myTeamIds.has(c.team_id);
                const canCancel = myTeams.some((t) => t.id === c.team_id && canManageTeam(t));
                return (
                  <tr
                    key={c.id}
                    className={`border-t border-line ${mine ? "bg-accent/10" : "hover:bg-accent/5"}`}
                  >
                    <td className="px-3 py-2">
                      <span className="text-accent">[{c.team_tag}]</span>{" "}
                      <span className="font-sans text-paper">{c.team_name}</span>
                      {mine && <span className="ml-2 text-[10px] text-accent">// YOU</span>}
                    </td>
                    <td className="px-3 py-2 text-right text-paper">{c.team_rating ?? "—"}</td>
                    <td className="px-3 py-2 text-center">{c.best_of}</td>
                    <td className="px-3 py-2 text-[11px] text-paper">
                      {c.game_mode ?? <span className="text-muted">default</span>}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-muted">
                      {c.map_set?.length ? c.map_set.join(", ") : "veto"}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-muted">
                      {c.scheduled_at ? fmtDateTime(c.scheduled_at) : "ASAP"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {mine ? (
                        canCancel && (
                        <button
                          className="btn btn-danger btn-sm"
                          disabled={cancel.isPending}
                          onClick={() => cancel.mutate(c.id)}
                        >
                          <span>Cancel</span>
                        </button>
                        )
                      ) : (
                        <button
                          className="btn btn-accent btn-sm"
                          disabled={accept.isPending || !accptTeam}
                          onClick={() => doAccept(c)}
                        >
                          <span>Accept</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function PostForm({
  ladderId,
  teamId,
  mapPool,
  defaultMode,
  onSubmit,
  onClose,
  pending,
}: {
  ladderId: number;
  teamId: number;
  mapPool: string[];
  defaultMode: string;
  onSubmit: (body: {
    ladder_id: number;
    team_id: number;
    best_of: number;
    game_mode?: string;
    map_set?: string[];
    scheduled_at?: string;
    ttl_minutes: number;
  }) => void;
  onClose: () => void;
  pending: boolean;
}) {
  const [bestOf, setBestOf] = useState(1);
  const [gameMode, setGameMode] = useState(defaultMode);
  const [maps, setMaps] = useState<string[]>([]);
  const [scheduled, setScheduled] = useState("");
  const [ttl, setTtl] = useState(30);

  // Ensure the ladder's default mode is offered even if not in the base list.
  const modeOptions = GAME_MODES.includes(defaultMode)
    ? GAME_MODES
    : [defaultMode, ...GAME_MODES];

  const toggleMap = (m: string) =>
    setMaps((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));

  return (
    <div className="card grid gap-4 p-5">
      <div className="grid gap-4 md:grid-cols-4">
        <label className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          Best of
          <select
            value={bestOf}
            onChange={(e) => setBestOf(Number(e.target.value))}
            className="input mt-1"
          >
            <option value={1}>1</option>
            <option value={3}>3</option>
            <option value={5}>5</option>
          </select>
        </label>
        <label className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          Game mode
          <select
            value={gameMode}
            onChange={(e) => setGameMode(e.target.value)}
            className="input mt-1"
          >
            {modeOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          Schedule (blank = ASAP)
          <input
            type="datetime-local"
            value={scheduled}
            onChange={(e) => setScheduled(e.target.value)}
            className="input mt-1"
          />
        </label>
        <label className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          Expires in (min)
          <input
            type="number"
            value={ttl}
            min={5}
            max={180}
            onChange={(e) => setTtl(Number(e.target.value))}
            className="input mt-1"
          />
        </label>
      </div>

      {mapPool.length > 0 && bestOf === 1 && (
        <div>
          <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
            Maps (optional — leave empty for veto)
          </div>
          <div className="flex flex-wrap gap-2">
            {mapPool.map((m) => (
              <button
                key={m}
                onClick={() => toggleMap(m)}
                className={`border-2 px-2 py-1 font-mono text-[10px] uppercase tracking-wider ${
                  maps.includes(m) ? "border-accent text-accent" : "border-line text-muted"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>
          <span>Cancel</span>
        </button>
        <button
          className="btn btn-accent"
          disabled={pending}
          onClick={() =>
            onSubmit({
              ladder_id: ladderId,
              team_id: teamId,
              best_of: bestOf,
              game_mode: gameMode || undefined,
              map_set: maps.length ? maps : undefined,
              scheduled_at: scheduled ? new Date(scheduled).toISOString() : undefined,
              // Server accepts 5–180 minutes.
              ttl_minutes: Math.min(180, Math.max(5, Math.round(ttl) || 30)),
            })
          }
        >
          {pending ? "Posting…" : "Post"}
        </button>
      </div>
    </div>
  );
}
