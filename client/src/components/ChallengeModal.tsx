import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUI } from "@/store/ui";
import { useChallenge, useLadder } from "@/api/hooks";
import { errMessage } from "@/api/client";
import { ErrorNote } from "./primitives";

export function ChallengeModal() {
  const { modalProps, closeModal } = useUI();
  const ladderId = Number(modalProps.ladderId);
  const myTeamId = Number(modalProps.teamId);
  const navigate = useNavigate();

  const { data: ladder } = useLadder(ladderId);
  const challenge = useChallenge();

  const [opponent, setOpponent] = useState<number | "">("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [bestOf, setBestOf] = useState(3);
  const [maps, setMaps] = useState("");
  const [error, setError] = useState("");

  const opponents = (ladder?.standings ?? []).filter((s) => s.team_id !== myTeamId);

  async function submit() {
    setError("");
    if (!opponent) {
      setError("Pick an opponent team");
      return;
    }
    try {
      const match = await challenge.mutateAsync({
        ladder_id: ladderId,
        challenger_team_id: myTeamId,
        challenged_team_id: Number(opponent),
        scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
        best_of: bestOf,
        map_set: maps
          ? maps.split(",").map((m) => m.trim()).filter(Boolean)
          : undefined,
      });
      closeModal();
      navigate(`/matches/${match.id}`);
    } catch (e) {
      setError(errMessage(e));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4"
      onClick={closeModal}
    >
      <div
        className="w-full max-w-md border border-line bg-surface p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-mono text-sm uppercase tracking-widest text-accent">
            Post a Challenge
          </h2>
          <button onClick={closeModal} className="font-mono text-xs text-muted hover:text-paper">
            ✕
          </button>
        </div>

        {error && <div className="mb-3"><ErrorNote message={error} /></div>}

        <div className="space-y-4">
          <Field label="Opponent">
            <select
              className="input"
              value={opponent}
              onChange={(e) => setOpponent(e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">Select team…</option>
              {opponents.map((o) => (
                <option key={o.team_id} value={o.team_id}>
                  [{o.team_tag}] {o.team_name} — {o.rating}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Schedule (optional)">
            <input
              type="datetime-local"
              className="input"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </Field>

          <Field label="Best of">
            <select
              className="input"
              value={bestOf}
              onChange={(e) => setBestOf(Number(e.target.value))}
            >
              {[1, 3, 5, 7].map((n) => (
                <option key={n} value={n}>
                  BO{n}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Map set (comma separated)">
            <input
              className="input"
              placeholder="Raid, Standoff, Slums"
              value={maps}
              onChange={(e) => setMaps(e.target.value)}
            />
          </Field>

          <button
            onClick={submit}
            disabled={challenge.isPending}
            className="btn btn-accent w-full"
          >
            {challenge.isPending ? "Posting…" : "Send Challenge"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label mb-1 block">{label}</span>
      {children}
    </label>
  );
}
