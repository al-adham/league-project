import { useEffect, useRef, useState } from "react";
import { useAnalyzeScoreboard, useSubmitResult } from "@/api/hooks";
import { errMessage } from "@/api/client";
import { ErrorNote } from "./primitives";
import type { Match } from "@shared/types";

export function ResultSubmitForm({ match }: { match: Match }) {
  const submit = useSubmitResult(match.id);
  const analyze = useAnalyzeScoreboard(match.id);
  const fileInput = useRef<HTMLInputElement>(null);

  const [winner, setWinner] = useState<number | "">("");
  const [scoreC, setScoreC] = useState("");
  const [scoreD, setScoreD] = useState("");
  const [proof, setProof] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<{ confidence: string; reasoning: string } | null>(null);

  // Release the previous preview blob whenever it's replaced or we unmount.
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  async function onPickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset so picking the same file again still fires onChange.
    e.target.value = "";
    if (!file) return;
    setError("");
    setAiNote(null);
    setPreview(URL.createObjectURL(file));
    try {
      const result = await analyze.mutateAsync(file);
      setProof(result.proof_url);
      if (result.score_challenger) setScoreC(result.score_challenger);
      if (result.score_challenged) setScoreD(result.score_challenged);
      // Only trust an AI-picked winner that is actually one of the two teams.
      if (
        result.winner_team_id === match.challenger_team_id ||
        result.winner_team_id === match.challenged_team_id
      )
        setWinner(result.winner_team_id);
      setAiNote({ confidence: result.confidence, reasoning: result.reasoning });
    } catch (e) {
      setError(errMessage(e));
    }
  }

  async function onSubmit() {
    setError("");
    if (!winner) {
      setError("Select the winning team");
      return;
    }
    try {
      await submit.mutateAsync({
        winner_team_id: Number(winner),
        score_challenger: scoreC || undefined,
        score_challenged: scoreD || undefined,
        proof_url: proof || undefined,
        notes: notes || undefined,
      });
      setDone(true);
    } catch (e) {
      setError(errMessage(e));
    }
  }

  if (done) {
    return (
      <div className="border border-status-completed bg-status-completed/10 px-4 py-3 font-mono text-xs text-status-completed">
        Result submitted. Waiting on the opponent (or auto-resolved if you both agree).
      </div>
    );
  }

  return (
    <div className="card p-4">
      <h3 className="label mb-3">Submit Result</h3>
      {error && <div className="mb-3"><ErrorNote message={error} /></div>}

      <label className="mb-4 block">
        <span className="label mb-1 block">Scoreboard photo</span>
        <div className="flex items-start gap-3">
          {preview && (
            <img
              src={preview}
              alt="Scoreboard preview"
              className="h-16 w-24 shrink-0 border border-line object-cover"
            />
          )}
          <div className="flex-1">
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={onPickPhoto}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={analyze.isPending}
              className="btn btn-ghost btn-sm"
            >
              {analyze.isPending
                ? "Analyzing…"
                : preview
                  ? "Upload a different photo"
                  : "Upload end-game screenshot"}
            </button>
            <p className="mt-1 font-mono text-[10px] leading-relaxed text-muted">
              AI reads the scoreboard and fills in the score + winner below — always double-check
              before submitting.
            </p>
            {aiNote && (
              <p
                className={`mt-1 font-mono text-[10px] uppercase tracking-wide ${
                  aiNote.confidence === "high"
                    ? "text-status-completed"
                    : aiNote.confidence === "medium"
                      ? "text-yellow"
                      : "text-orange"
                }`}
              >
                AI ({aiNote.confidence} confidence): {aiNote.reasoning || "Could not read a clear result."}
              </p>
            )}
          </div>
        </div>
      </label>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <WinnerBtn
          active={winner === match.challenger_team_id}
          onClick={() => setWinner(match.challenger_team_id)}
          label={`[${match.challenger_tag}] ${match.challenger_name}`}
        />
        <WinnerBtn
          active={winner === match.challenged_team_id}
          onClick={() => setWinner(match.challenged_team_id)}
          label={`[${match.challenged_tag}] ${match.challenged_name}`}
        />
      </div>

      <div className="mb-3 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label mb-1 block">Score (challenger)</span>
          <input className="input" value={scoreC} onChange={(e) => setScoreC(e.target.value)} placeholder="2" />
        </label>
        <label className="block">
          <span className="label mb-1 block">Score (challenged)</span>
          <input className="input" value={scoreD} onChange={(e) => setScoreD(e.target.value)} placeholder="1" />
        </label>
      </div>

      <label className="mb-3 block">
        <span className="label mb-1 block">Proof URL</span>
        <input
          className="input"
          value={proof}
          onChange={(e) => setProof(e.target.value)}
          placeholder="https://imgur.com/screenshot"
        />
      </label>

      <label className="mb-4 block">
        <span className="label mb-1 block">Notes</span>
        <textarea
          className="input min-h-[64px]"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      <button onClick={onSubmit} disabled={submit.isPending} className="btn btn-accent w-full">
        {submit.isPending ? "Submitting…" : "Submit Result"}
      </button>
    </div>
  );
}

function WinnerBtn({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`border px-3 py-2 text-left font-mono text-xs uppercase tracking-wide ${
        active ? "border-accent bg-accent text-ink" : "border-line text-paper hover:border-accent"
      }`}
    >
      {label}
    </button>
  );
}
