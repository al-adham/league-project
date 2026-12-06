import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMatches, useOpenChallengeActions, useTeam } from "@/api/hooks";
import { errMessage } from "@/api/client";
import { GAME_MODES } from "@/pages/MatchFinder";
import type { Ladder } from "@shared/types";
import { Field } from "@/components/primitives";
import { parseRuleset, regionLabel } from "@/lib/format";

type Step = 1 | 2 | 3;

const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "Match Settings" },
  { n: 2, label: "Pickup Roster" },
  { n: 3, label: "Entry" },
];

/**
 * GameBattles-style 3-step "Create Match" flow. Collects match settings and a
 * lineup, then posts an open challenge (availability) other teams can accept.
 */
export function CreateMatchWizard({
  ladder,
  teamId,
  teamTag,
  onClose,
}: {
  ladder: Ladder;
  teamId: number;
  teamTag: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { data: team } = useTeam(teamId);
  const { post } = useOpenChallengeActions(ladder.id);

  // The server blocks a new challenge while the team has a live match on this
  // ladder; surface that up front instead of only failing on Enroll.
  const { data: teamMatches } = useMatches({ ladder_id: ladder.id, team_id: teamId });
  const hasActiveMatch = (teamMatches ?? []).some((m) =>
    ["in_progress", "awaiting_results", "disputed"].includes(m.status)
  );

  const [step, setStep] = useState<Step>(1);
  const [err, setErr] = useState("");

  // Step 1 — settings
  const [startMode, setStartMode] = useState<"now" | "scheduled">("now");
  const [ttl, setTtl] = useState(30);
  const [scheduled, setScheduled] = useState("");
  const [bestOf, setBestOf] = useState(1);
  const [gameMode, setGameMode] = useState(ladder.format ?? GAME_MODES[0]);
  const [maps, setMaps] = useState<string[]>([]);

  // Step 2 — roster
  const teamSize = Math.max(1, parseInt(ladder.mode, 10) || 1);
  const [lineup, setLineup] = useState<number[]>([]);

  const modeOptions = GAME_MODES.includes(gameMode) ? GAME_MODES : [gameMode, ...GAME_MODES];
  const mapPool = ladder.map_pool ?? [];

  const ruleset = parseRuleset(ladder);
  const scoreLimit = ruleset?.rounds_to_win ? `${ruleset.rounds_to_win} rounds` : "Ladder default";

  const toggleMap = (m: string) =>
    setMaps((c) => (c.includes(m) ? c.filter((x) => x !== m) : [...c, m]));
  const togglePlayer = (uid: number) =>
    setLineup((c) => (c.includes(uid) ? c.filter((x) => x !== uid) : [...c, uid]));

  const rosterValid = lineup.length >= 1 && lineup.length <= teamSize;
  // "Scheduled" needs an actual future time; otherwise it silently posted as
  // an unscheduled challenge with a 3h expiry.
  const scheduleValid =
    startMode === "now" || (!!scheduled && new Date(scheduled).getTime() > Date.now());
  const ttlMinutes = Math.min(180, Math.max(5, Math.round(ttl) || 30));

  const enroll = async () => {
    setErr("");
    try {
      await post.mutateAsync({
        ladder_id: ladder.id,
        team_id: teamId,
        best_of: bestOf,
        game_mode: gameMode || undefined,
        lineup,
        map_set: maps.length ? maps : undefined,
        scheduled_at:
          startMode === "scheduled" && scheduled ? new Date(scheduled).toISOString() : undefined,
        ttl_minutes: startMode === "now" ? ttlMinutes : 180,
      });
      onClose();
      navigate(`/ladders/${ladder.id}/finder`);
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/80 p-4 backdrop-blur">
      <div className="card mt-10 w-full max-w-2xl p-0">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="font-display text-xl font-bold uppercase tracking-tight text-paper">
            Create Match
          </h2>
          <button
            onClick={onClose}
            className="font-mono text-xs uppercase tracking-[0.12em] text-muted hover:text-paper"
          >
            Close ✕
          </button>
        </div>

        {/* Stepper */}
        <div className="flex gap-4 border-b border-line px-6 py-3">
          {STEPS.map((s) => (
            <div key={s.n} className="flex items-center gap-2">
              <span
                className={`grid h-6 w-6 place-items-center rounded-full border text-[11px] ${
                  step === s.n
                    ? "border-accent bg-accent text-ink"
                    : step > s.n
                      ? "border-accent text-accent"
                      : "border-line text-muted"
                }`}
              >
                {step > s.n ? "✓" : s.n}
              </span>
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.14em] ${
                  step === s.n ? "text-paper" : "text-muted"
                }`}
              >
                {s.label}
              </span>
            </div>
          ))}
        </div>

        <div className="p-6">
          {err && (
            <div className="mb-4 border border-status-disputed px-3 py-2 font-mono text-xs text-status-disputed">
              {err}
            </div>
          )}

          {/* ---- Step 1: Match Settings ---- */}
          {step === 1 && (
            <div className="space-y-4">
              {hasActiveMatch && (
                <div className="border border-status-disputed px-3 py-2 font-mono text-xs text-status-disputed">
                  Your team has a live match on this ladder. Resolve it before creating a new one.
                </div>
              )}
              <Field label="Start time">
                <select
                  value={startMode}
                  onChange={(e) => setStartMode(e.target.value as "now" | "scheduled")}
                  className="input"
                >
                  <option value="now">Available now</option>
                  <option value="scheduled">Scheduled</option>
                </select>
                {startMode === "now" ? (
                  <p className="mt-1 font-mono text-[10px] text-muted">
                    Stays active for{" "}
                    <input
                      type="number"
                      value={ttl}
                      min={5}
                      max={180}
                      onChange={(e) => setTtl(Number(e.target.value))}
                      className="mx-1 w-16 border border-line bg-ink px-1 text-paper"
                    />{" "}
                    minutes or until accepted.
                  </p>
                ) : (
                  <>
                    <input
                      type="datetime-local"
                      value={scheduled}
                      onChange={(e) => setScheduled(e.target.value)}
                      className="input mt-2"
                    />
                    {!scheduleValid && (
                      <p className="mt-1 font-mono text-[10px] text-status-disputed">
                        Pick a start time in the future.
                      </p>
                    )}
                  </>
                )}
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Best of">
                  <select
                    value={bestOf}
                    onChange={(e) => setBestOf(Number(e.target.value))}
                    className="input"
                  >
                    <option value={1}>1</option>
                    <option value={3}>3</option>
                    <option value={5}>5</option>
                  </select>
                </Field>
                <Field label="Game mode">
                  <select
                    value={gameMode}
                    onChange={(e) => setGameMode(e.target.value)}
                    className="input"
                  >
                    {modeOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              {/* Ladder-fixed rules, shown for context (not editable per match). */}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Region">
                  <div className="input flex items-center text-muted">{regionLabel(ladder.region)}</div>
                </Field>
                <Field label="Score limit">
                  <div className="input flex items-center text-muted">{scoreLimit}</div>
                </Field>
              </div>

              {mapPool.length > 0 && bestOf === 1 && (
                <Field label="Maps (optional — empty = veto)">
                  <div className="flex flex-wrap gap-2">
                    {mapPool.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleMap(m)}
                        className={`border px-2 py-1 font-mono text-[10px] uppercase tracking-wider ${
                          maps.includes(m) ? "border-accent text-accent" : "border-line text-muted"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </Field>
              )}
            </div>
          )}

          {/* ---- Step 2: Pickup Roster ---- */}
          {step === 2 && (
            <div className="space-y-3">
              <p className="font-mono text-xs text-muted">
                Pick who plays for <span className="text-accent">[{teamTag}]</span>. Up to {teamSize}{" "}
                {teamSize === 1 ? "player" : "players"} for {ladder.mode}.
              </p>
              <div className="divide-y divide-line border border-line">
                {(team?.members ?? []).map((m) => {
                  const on = lineup.includes(m.user_id);
                  const full = !on && lineup.length >= teamSize;
                  return (
                    <label
                      key={m.user_id}
                      className={`flex items-center justify-between px-4 py-3 ${
                        full ? "opacity-40" : "cursor-pointer hover:bg-surfaceAlt"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={full}
                          onChange={() => togglePlayer(m.user_id)}
                          className="h-4 w-4 accent-[color:var(--tw-accent,#000)]"
                        />
                        <div>
                          <div className="font-mono text-sm text-paper">{m.username}</div>
                          {m.gamertag && (
                            <div className="font-mono text-[10px] text-muted">{m.gamertag}</div>
                          )}
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                          on ? "text-acid" : "text-muted"
                        }`}
                      >
                        {on ? "Eligible" : "—"}
                      </span>
                    </label>
                  );
                })}
                {(team?.members ?? []).length === 0 && (
                  <div className="px-4 py-6 text-center font-mono text-xs text-muted">
                    Loading roster…
                  </div>
                )}
              </div>
              <p className="font-mono text-[10px] text-muted">
                Team must have at least 1 player in the roster. Ensure gamertags are correct.
              </p>
            </div>
          )}

          {/* ---- Step 3: Entry ---- */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3 font-mono text-sm">
                <span className="text-muted">My Entry Fee</span>
                <span className="text-paper">FREE</span>
              </div>
              <div className="flex items-center justify-between font-mono text-sm">
                <span className="text-muted">Total</span>
                <span className="font-bold text-paper">FREE</span>
              </div>
              <p className="font-mono text-[10px] text-muted">
                Posts an open challenge on {ladder.name}. Your lineup ({lineup.length}) is attached
                and appears as “who’s playing” once a team accepts.
              </p>
            </div>
          )}
        </div>

        {/* Footer nav */}
        <div className="flex items-center justify-between border-t border-line px-6 py-4">
          <button
            className="btn btn-ghost"
            onClick={() => (step === 1 ? onClose() : setStep((step - 1) as Step))}
          >
            <span>{step === 1 ? "Cancel" : "Back"}</span>
          </button>
          {step < 3 ? (
            <button
              className="btn btn-accent"
              disabled={
                hasActiveMatch ||
                (step === 1 && !scheduleValid) ||
                (step === 2 && !rosterValid)
              }
              onClick={() => setStep((step + 1) as Step)}
            >
              <span>Continue</span>
            </button>
          ) : (
            <button
              className="btn btn-accent"
              disabled={post.isPending || hasActiveMatch || !scheduleValid || !rosterValid}
              onClick={enroll}
            >
              <span>{post.isPending ? "Enrolling…" : "Enroll"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
