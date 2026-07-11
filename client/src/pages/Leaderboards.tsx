import { useState } from "react";
import { Link } from "react-router-dom";
import { useLeaderboard, usePotw } from "@/api/hooks";
import { SeasonPicker } from "@/components/SeasonPicker";
import { LeaderboardBars } from "@/components/chartsLazy";
import { SectionLabel, Skeleton, Th } from "@/components/primitives";

const TABS = [
  { key: "wins", label: "Most Wins", valueLabel: "Wins", secondaryLabel: "Losses" },
  { key: "rating", label: "Highest Rated", valueLabel: "Rating", secondaryLabel: "Wins" },
  { key: "xp", label: "Top XP", valueLabel: "XP", secondaryLabel: "Wins" },
  { key: "matches", label: "Most Matches", valueLabel: "Played", secondaryLabel: "" },
  { key: "potw", label: "Player of the Week", valueLabel: "", secondaryLabel: "" },
] as const;

export default function Leaderboards() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("wins");
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const meta = TABS.find((t) => t.key === tab)!;

  return (
    <div>
      <div className="label mb-1">// Leaderboards</div>
      <h1 className="mb-6 font-mono text-3xl font-bold uppercase tracking-tight text-paper">
        Leaderboards
      </h1>

      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`border-2 px-3 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
              tab === t.key ? "border-accent text-accent" : "border-line text-muted hover:border-accent/50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "rating" && (
        <div className="mb-4">
          <SeasonPicker value={seasonId} onChange={setSeasonId} />
        </div>
      )}

      {tab === "potw" ? <PotwTable /> : <BoardTable tab={tab} seasonId={seasonId} meta={meta} />}
    </div>
  );
}

function BoardTable({
  tab,
  seasonId,
  meta,
}: {
  tab: string;
  seasonId: number | null;
  meta: { valueLabel: string; secondaryLabel: string };
}) {
  const { data, isLoading } = useLeaderboard(tab, tab === "rating" ? seasonId : null);
  if (isLoading) return <Skeleton className="h-64" />;
  const rows = data?.rows ?? [];
  if (rows.length === 0)
    return (
      <div className="border border-line bg-surface px-4 py-10 text-center font-mono text-xs text-muted">
        No data yet.
      </div>
    );

  return (
    <div>
      <LeaderboardBars rows={rows} valueLabel={meta.valueLabel} />
      <div className="overflow-x-auto border border-line">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-surface text-left">
            <Th className="w-12">#</Th>
            <Th>{tab === "xp" ? "Player" : "Team"}</Th>
            <Th className="w-24 text-right">{meta.valueLabel}</Th>
            {meta.secondaryLabel && <Th className="w-24 text-right">{meta.secondaryLabel}</Th>}
          </tr>
        </thead>
        <tbody className="font-mono">
          {rows.map((r) => (
            <tr key={`${r.team_id ?? r.user_id}`} className="border-t border-line hover:bg-accent/5">
              <td className="px-3 py-2 text-muted">
                {r.rank === 1 ? <span className="text-accent">★ 1</span> : r.rank}
              </td>
              <td className="px-3 py-2">
                {r.user_id ? (
                  <Link to={`/profile/${r.user_id}`} className="hover:text-accent">
                    <span className="font-sans text-paper">{r.name}</span>
                  </Link>
                ) : (
                  <Link to={`/teams/${r.team_id}`} className="hover:text-accent">
                    <span className="text-accent">[{r.tag}]</span>{" "}
                    <span className="font-sans text-paper">{r.name}</span>
                  </Link>
                )}
              </td>
              <td className="px-3 py-2 text-right font-bold text-paper">{r.value}</td>
              {meta.secondaryLabel && (
                <td className="px-3 py-2 text-right text-muted">{r.secondary ?? "—"}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

function PotwTable() {
  const { data, isLoading } = usePotw();
  if (isLoading) return <Skeleton className="h-64" />;
  const rows = data ?? [];
  if (rows.length === 0)
    return (
      <div className="border border-line bg-surface px-4 py-10 text-center font-mono text-xs text-muted">
        No Player of the Week has been crowned yet. Winners are picked every Monday.
      </div>
    );
  const [current, ...past] = rows;

  return (
    <div>
      <div className="card mb-6 flex items-center gap-4 border-2 border-accent p-6">
        <div className="text-4xl text-accent">★</div>
        <div>
          <div className="label mb-1">Current Player of the Week</div>
          <Link
            to={`/profile/${current.user_id}`}
            className="font-mono text-2xl font-bold text-paper hover:text-accent"
          >
            {current.username}
          </Link>
          <div className="font-mono text-xs text-muted">
            {current.stat_wins} wins · week of {current.week_start}
          </div>
        </div>
      </div>
      {past.length > 0 && (
        <>
          <SectionLabel>Past Winners</SectionLabel>
          <ul className="space-y-1 font-mono text-sm">
            {past.map((p) => (
              <li key={p.id} className="flex justify-between border-b border-line py-2">
                <Link to={`/profile/${p.user_id}`} className="text-paper hover:text-accent">
                  {p.username}
                </Link>
                <span className="text-muted">
                  {p.stat_wins} wins · {p.week_start}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
