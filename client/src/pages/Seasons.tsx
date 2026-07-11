import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useSeasons, useSeasonRecords } from "@/api/hooks";
import { SectionLabel, Skeleton, Th } from "@/components/primitives";
import type { SeasonRecord } from "@shared/types";

export default function Seasons() {
  const { data: seasons, isLoading } = useSeasons();
  const [selected, setSelected] = useState<number | null>(null);

  const activeId = seasons?.find((s) => s.is_active)?.id ?? null;
  const seasonId = selected ?? activeId ?? seasons?.[0]?.id ?? 0;
  const { data: records } = useSeasonRecords(seasonId);

  // Group records by ladder for display.
  const byLadder = useMemo(() => {
    const map = new Map<number, { name: string; rows: SeasonRecord[] }>();
    for (const r of records ?? []) {
      const entry = map.get(r.ladder_id) ?? { name: r.ladder_name ?? "Ladder", rows: [] };
      entry.rows.push(r);
      map.set(r.ladder_id, entry);
    }
    return [...map.values()];
  }, [records]);

  if (isLoading) return <Skeleton className="h-64" />;

  return (
    <div>
      <div className="label mb-1">// Season Archive</div>
      <h1 className="mb-6 font-mono text-3xl font-bold uppercase tracking-tight text-paper">
        Seasons
      </h1>

      <div className="mb-6 flex flex-wrap gap-2">
        {(seasons ?? []).map((s) => (
          <button
            key={s.id}
            onClick={() => setSelected(s.id)}
            className={`border-2 px-3 py-2 text-left font-mono text-xs uppercase tracking-wider transition-colors ${
              s.id === seasonId
                ? "border-accent text-accent"
                : "border-line text-muted hover:border-accent/50"
            }`}
          >
            <div className="font-bold">{s.name}</div>
            <div className="mt-0.5 text-[10px] text-muted">
              {s.is_active ? "● CURRENT" : new Date(s.ends_at).getFullYear()}
            </div>
          </button>
        ))}
      </div>

      {byLadder.length === 0 ? (
        <div className="border border-line bg-surface px-4 py-10 text-center font-mono text-xs text-muted">
          No finalized records for this season yet. Records are written when a
          season ends.
        </div>
      ) : (
        byLadder.map((ladder) => (
          <div key={ladder.name} className="mb-8">
            <SectionLabel>{ladder.name}</SectionLabel>
            <div className="overflow-x-auto border border-line">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-surface text-left">
                    <Th className="w-16">Rank</Th>
                    <Th>Team</Th>
                    <Th className="w-12 text-center">W</Th>
                    <Th className="w-12 text-center">L</Th>
                    <Th className="w-20 text-right">Rating</Th>
                    <Th className="w-20 text-right">Peak</Th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {ladder.rows.map((r, i) => (
                    <tr
                      key={r.team_id}
                      className={`${i % 2 === 0 ? "bg-ink" : "bg-surfaceAlt"} hover:bg-accent/10`}
                    >
                      <td className="px-3 py-2 text-muted">
                        {r.final_rank === 1 ? (
                          <span className="text-accent">★ 1</span>
                        ) : (
                          (r.final_rank ?? i + 1)
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Link to={`/teams/${r.team_id}`} className="hover:text-accent">
                          <span className="text-accent">[{r.team_tag}]</span>{" "}
                          <span className="font-sans text-paper">{r.team_name}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-center text-status-completed">{r.wins}</td>
                      <td className="px-3 py-2 text-center text-status-disputed">{r.losses}</td>
                      <td className="px-3 py-2 text-right font-bold text-paper">{r.rating}</td>
                      <td className="px-3 py-2 text-right text-muted">{r.peak_rating}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
